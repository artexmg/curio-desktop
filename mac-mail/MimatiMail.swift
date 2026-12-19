import AppKit
import Foundation

private enum DraftError: Error {
    case invalid, unavailable
}

private struct Draft: Codable {
    let subject: String
    let html: String
    let text: String
    let file: String

    static func read() throws -> Draft {
        var data = Data()
        while true {
            let chunk = FileHandle.standardInput.readData(ofLength: 65536)
            if chunk.isEmpty { break }
            guard data.count + chunk.count <= 4 * 1024 * 1024 else { throw DraftError.invalid }
            data.append(chunk)
        }
        return try JSONDecoder().decode(Draft.self, from: data)
    }

    @MainActor func items() throws -> [Any] {
        guard !subject.isEmpty, subject.utf16.count <= 256,
              subject.rangeOfCharacter(from: .newlines) == nil,
              !text.isEmpty, file.hasPrefix("/"), !file.contains("\0") else {
            throw DraftError.invalid
        }
        let attachment = URL(fileURLWithPath: file)
        let folder = attachment.deletingLastPathComponent()
        let root = folder.deletingLastPathComponent()
        guard root.lastPathComponent == "share-drafts",
              folder.lastPathComponent.range(of: "^draft-[a-zA-Z0-9]{6}$", options: .regularExpression) != nil,
              attachment.pathExtension == "html",
              try root.resourceValues(forKeys: [.fileResourceTypeKey]).fileResourceType == .directory,
              try folder.resourceValues(forKeys: [.fileResourceTypeKey]).fileResourceType == .directory,
              try attachment.resourceValues(forKeys: [.fileResourceTypeKey]).fileResourceType == .regular else {
            throw DraftError.invalid
        }

        // Only the short, escaped preview generated in Mimati is formatted here.
        // Pass the complete, importable HTML untouched as a separate file URL.
        let rich = try? NSAttributedString(data: Data(html.utf8), options: [
            .documentType: NSAttributedString.DocumentType.html,
            .characterEncoding: String.Encoding.utf8.rawValue
        ], documentAttributes: nil)
        let body = rich.flatMap { $0.length > 0 ? $0 : nil } ?? NSAttributedString(string: text)
        return [body, attachment]
    }
}

@MainActor private final class Handoff: NSObject, NSSharingServiceDelegate {
    private var accepted: Bool?

    func sharingService(_ service: NSSharingService, didShareItems items: [Any]) {
        accepted = true
    }

    func sharingService(_ service: NSSharingService, didFailToShareItems items: [Any], error: Error) {
        // A cancelled draft was already handed off. Don't prompt to open a second one.
        let failure = error as NSError
        accepted = failure.domain == NSCocoaErrorDomain && failure.code == NSUserCancelledError
    }

    func compose(_ draft: Draft) throws {
        let items = try draft.items()
        guard let service = NSSharingService(named: .composeEmail),
              service.canPerform(withItems: items) else { throw DraftError.unavailable }
        service.subject = draft.subject
        service.delegate = self
        service.perform(withItems: items)

        // Keep AppKit alive for asynchronous handoff errors. Some clients only
        // finish when the user closes the editor. Success means requested, never sent.
        withExtendedLifetime(service) {
            let deadline = Date(timeIntervalSinceNow: 4)
            while accepted == nil && deadline.timeIntervalSinceNow > 0 {
                RunLoop.main.run(until: min(deadline, Date(timeIntervalSinceNow: 0.05)))
            }
            service.delegate = nil
        }
        if accepted == false { throw DraftError.unavailable }
    }
}

@main private struct MimatiMail {
    @MainActor static func main() {
        do {
            let app = NSApplication.shared
            app.setActivationPolicy(.prohibited)
            switch Array(CommandLine.arguments.dropFirst()) {
            case ["--self-test"]:
                try selfTest()
            case ["--draft"]:
                let draft = try Draft.read()
                app.finishLaunching()
                try Handoff().compose(draft)
            default:
                throw DraftError.invalid
            }
        } catch {
            // Never include a title, URL, file path or draft content in logs.
            exit(EXIT_FAILURE)
        }
    }

    @MainActor private static func selfTest() throws {
        let manager = FileManager.default
        let temp = manager.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer { try? manager.removeItem(at: temp) }
        let folder = temp.appendingPathComponent("share-drafts/draft-123ABC")
        try manager.createDirectory(at: folder, withIntermediateDirectories: true)
        let file = folder.appendingPathComponent("Sábado de boleros.html")
        try Data("<html>Full collection</html>".utf8).write(to: file)
        let sample = Draft(subject: "Sábado de boleros",
                           html: "<table><tr><td>Sábado <a href=\"https://example.org/\">Boleros</a></td></tr></table>",
                           text: "Sábado de boleros https://example.org/", file: file.path)
        let draft = try JSONDecoder().decode(Draft.self, from: JSONEncoder().encode(sample))
        let items = try draft.items()
        guard items.count == 2, let body = items.first as? NSAttributedString,
              body.string.contains("Sábado"), let attachment = items.last as? URL,
              attachment.path == file.path else { throw DraftError.invalid }
        let link = (body.string as NSString).range(of: "Boleros")
        guard link.location != NSNotFound,
              body.attribute(.link, at: link.location, effectiveRange: nil) != nil else {
            throw DraftError.invalid
        }
    }
}
