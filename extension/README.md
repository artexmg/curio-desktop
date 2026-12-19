# Mimati Clipper with a review popup

This version for Chrome and Edge lets you write a reason or select a passage before opening a draft. For one-click desktop capture, use [the toolbar clipper](../extension-preview/README.md) instead. Enable only one at a time.

## Install

1. Keep this `extension` directory on your computer. Open your installed copy of Mimati once so it can receive links.
2. Open `chrome://extensions` or `edge://extensions` and enable **Developer mode**.
3. Choose **Load unpacked**, select this directory and pin Mimati Clipper to the toolbar.

## Save a page

Click Mimati Clipper and write whatever you want to remember in **Notes**. If you selected a passage on the page, choose **Add selected text** to append it to the same note. Select **Open in desktop app**. Allow the browser to open Mimati, choose a collection and review the draft before saving.

The clipper uses `activeTab` and `scripting` when you invoke it. It reads selected text only when requested. Some browser pages block capture. The desktop link carries the clipping in its URL, so avoid clipping secrets. Notes are limited to 6,000 characters. Add screenshots in Mimati after opening the draft.

## Optional web destination

The clipper starts in desktop-only mode. To enable **Open in web app** for your own Mimati installation, set `WEB_APP` in [capture.mjs](capture.mjs) to its HTTPS address without credentials, a query or a fragment. Then reload the extension. Only use an installation you trust. Its scripts can read the clipping from the URL fragment, and the URL may remain in browser history. Desktop and browser libraries are separate.

## Developer notes

- The popup sends one `notes` value. The older `why` field remains empty for compatibility.
- Desktop handoff uses `curio://save?url=...&title=...&why=...&notes=...` with `URLSearchParams`. The packaged app registers this protocol.
- Web handoff appends `#capture=` and the result of `encodeURIComponent(JSON.stringify({url,title,why,notes}))` to the configured destination.
- Run `node --test extension/capture.test.mjs` from the repository root to verify URL validation, destination checks and text encoding.

## License

Choose [MIT](LICENSE-MIT) or [Apache 2.0](LICENSE-APACHE) for the clipper code. See [NOTICE](NOTICE) for use of the Mimati name and Colibrí icon.
