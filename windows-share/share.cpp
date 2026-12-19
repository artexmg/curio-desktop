// Mimati's Windows Share source. The caller writes a single payload to stdin.
// No private text in the command line, no recipient, and no automatic sending.
#define WIN32_LEAN_AND_MEAN
#define NOMINMAX
#define UNICODE
#define _UNICODE
#include <windows.h>
#include <shobjidl.h>
#include <winrt/Windows.Foundation.h>
#include <winrt/Windows.Foundation.Collections.h>
#include <winrt/Windows.Foundation.Metadata.h>
#include <winrt/Windows.ApplicationModel.DataTransfer.h>
#include <winrt/Windows.Storage.h>
#include <filesystem>
#include <future>
#include <string>
#include <string_view>

using namespace winrt::Windows::ApplicationModel::DataTransfer;
using winrt::Windows::Foundation::Metadata::ApiInformation;
using winrt::Windows::Foundation::Uri;
using winrt::Windows::Storage::StorageFile;
using winrt::Windows::Storage::IStorageItem;
using namespace std::literals;

namespace {
constexpr size_t maxBytes = 1024 * 1024;

std::wstring decode(std::string const& bytes) {
    if (bytes.empty() || bytes.size() > maxBytes || bytes.find('\0') != std::string::npos)
        throw winrt::hresult_invalid_argument();
    auto const length = static_cast<int>(bytes.size());
    std::wstring result(bytes.size(), L'\0');
    int count = MultiByteToWideChar(CP_UTF8, MB_ERR_INVALID_CHARS, bytes.data(), length, result.data(), length);
    if (!count) winrt::throw_last_error();
    result.resize(count);
    return result;
}

std::wstring readInput() {
    std::string bytes;
    char chunk[8192];
    DWORD count;
    while (true) {
        if (!ReadFile(GetStdHandle(STD_INPUT_HANDLE), chunk, sizeof chunk, &count, nullptr)) {
            if (GetLastError() == ERROR_BROKEN_PIPE) break;
            winrt::throw_last_error();
        }
        if (!count) break;
        if (bytes.size() + count > maxBytes) throw winrt::hresult_invalid_argument();
        bytes.append(chunk, count);
    }
    return decode(bytes);
}

bool shareFile(std::filesystem::path const& path) {
    return path.is_absolute() && path.root_name().native().size() == 2 &&
        path.lexically_normal() == path &&
        (path.filename() == L"Mimati-share.html" || path.filename() == L"Mimati-share.json");
}

DataPackage makePackage(std::wstring_view mode, std::wstring const& value) {
    DataPackage data;
    data.Properties().Title(L"Shared from Mimati");
    data.RequestedOperation(DataPackageOperation::Copy);
    if (mode == L"--text") {
        data.SetText(value);
    } else if (mode == L"--url") {
        if (value.size() > 16000 || (!value.starts_with(L"https://") && !value.starts_with(L"http://")))
            throw winrt::hresult_invalid_argument();
        Uri link{value};
        if (link.Host().empty()) throw winrt::hresult_invalid_argument();
        data.SetWebLink(link);
        data.SetText(value);
    } else if (mode == L"--file" && shareFile(value)) {
        // Resolve the app-generated temporary file away from the UI apartment.
        // The share request can then supply its data synchronously.
        auto file = std::async(std::launch::async, [value] {
            winrt::init_apartment(winrt::apartment_type::multi_threaded);
            auto result = StorageFile::GetFileFromPathAsync(value).get();
            winrt::uninit_apartment();
            return result;
        }).get();
        auto items = winrt::single_threaded_vector<IStorageItem>();
        items.Append(file.as<IStorageItem>());
        data.SetStorageItems(items, true);
    } else {
        throw winrt::hresult_invalid_argument();
    }
    return data;
}

// An unpackaged desktop source must own the HWND used by Windows Share.
// Keep its message loop alive until Windows signals completion or cancellation.
LRESULT CALLBACK windowProc(HWND hwnd, UINT msg, WPARAM w, LPARAM l) {
    switch (msg) {
        case WM_PAINT: {
            PAINTSTRUCT paint{};
            HDC dc = BeginPaint(hwnd, &paint);
            RECT rc{};
            GetClientRect(hwnd, &rc);
            auto previous = SelectObject(dc, GetStockObject(DEFAULT_GUI_FONT));
            SetBkMode(dc, TRANSPARENT);
            SetTextColor(dc, GetSysColor(COLOR_WINDOWTEXT));
            DrawTextW(dc, L"Choose an app in Windows Share.", -1, &rc, DT_CENTER | DT_VCENTER | DT_SINGLELINE);
            SelectObject(dc, previous);
            EndPaint(hwnd, &paint);
            return 0;
        }
        case WM_KEYDOWN:
            if (w != VK_ESCAPE) break;
            [[fallthrough]];
        case WM_TIMER:
        case WM_CLOSE:
            DestroyWindow(hwnd);
            return 0;
        case WM_DESTROY:
            PostQuitMessage(0);
            return 0;
    }
    return DefWindowProcW(hwnd, msg, w, l);
}

int present(HINSTANCE instance, DataPackage const& data) {
    WNDCLASSW cls{};
    cls.lpfnWndProc = windowProc;
    cls.hInstance = instance;
    cls.hCursor = LoadCursorW(nullptr, IDC_ARROW);
    cls.hbrBackground = GetSysColorBrush(COLOR_WINDOW);
    cls.lpszClassName = L"MimatiShare";
    winrt::check_bool(RegisterClassW(&cls));
    MONITORINFO monitor{sizeof(MONITORINFO)};
    winrt::check_bool(GetMonitorInfoW(MonitorFromWindow(GetForegroundWindow(), MONITOR_DEFAULTTOPRIMARY), &monitor));
    RECT area = monitor.rcWork;
    auto hwnd = CreateWindowExW(WS_EX_TOOLWINDOW, cls.lpszClassName, L"Mimati",
        WS_CAPTION | WS_SYSMENU, (area.left + area.right - 300) / 2, (area.top + area.bottom - 84) / 2,
        300, 84, nullptr, nullptr, instance, nullptr);
    if (!hwnd) winrt::throw_last_error();

    auto interop = winrt::get_activation_factory<DataTransferManager, IDataTransferManagerInterop>();
    DataTransferManager manager{nullptr};
    winrt::check_hresult(interop->GetForWindow(hwnd, winrt::guid_of<DataTransferManager>(), winrt::put_abi(manager)));
    auto token = manager.DataRequested([data](auto const&, DataRequestedEventArgs const& event) {
        event.Request().Data(data);
    });
    auto close = [hwnd](auto const&, auto const&) { PostMessageW(hwnd, WM_CLOSE, 0, 0); };
    auto const type = L"Windows.ApplicationModel.DataTransfer.DataPackage";
    if (ApiInformation::IsEventPresent(type, L"ShareCompleted")) data.ShareCompleted(close);
    if (ApiInformation::IsEventPresent(type, L"ShareCanceled")) data.ShareCanceled(close);
    // Some older Windows builds and targets never raise an end event.
    if (!SetTimer(hwnd, 1, 120000, nullptr)) winrt::throw_last_error();
    ShowWindow(hwnd, SW_SHOW);
    SetForegroundWindow(hwnd);
    UpdateWindow(hwnd);
    winrt::check_hresult(interop->ShowShareUIForWindow(hwnd));
    DWORD written;
    winrt::check_bool(WriteFile(GetStdHandle(STD_OUTPUT_HANDLE), "opened\n", 7, &written, nullptr));

    MSG msg{};
    int result;
    while ((result = GetMessageW(&msg, nullptr, 0, 0)) > 0) {
        TranslateMessage(&msg);
        DispatchMessageW(&msg);
    }
    manager.DataRequested(token);
    return result == 0 ? 0 : 1;
}

int selfTest() {
    if (decode("Colibrí") != L"Colibrí") return 1;
    if (!shareFile(L"C:\\Temp\\Mimati-share.html") || !shareFile(L"C:\\Temp\\Mimati-share.json") ||
        shareFile(L"..\\Mimati-share.html") || shareFile(L"C:\\Temp\\other.html")) return 1;
    auto text = makePackage(L"--text", L"Colibrí\nAmate").GetView();
    auto link = makePackage(L"--url", L"https://example.org/").GetView();
    if (!text.Contains(StandardDataFormats::Text()) || !link.Contains(StandardDataFormats::WebLink())) return 1;
    try { makePackage(L"--url", L"file:///private"); }
    catch (winrt::hresult_invalid_argument const&) { return 0; }
    return 1;
}
}

int WINAPI wWinMain(HINSTANCE instance, HINSTANCE, PWSTR command, int) {
    try {
        winrt::init_apartment(winrt::apartment_type::single_threaded);
        std::wstring_view mode{command};
        int result = mode == L"--self-test" ? selfTest() : present(instance, makePackage(mode, readInput()));
        winrt::uninit_apartment();
        return result;
    } catch (...) {
        // The app offers its other share actions. Never log the private payload.
        return 1;
    }
}
