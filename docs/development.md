# Developing Mimati

[Product tour](../README.md) · [User guide](guide.md)

Mimati is an Electron desktop app with a buildless HTML, CSS and JavaScript frontend. Use Node.js 24 and run the following from the repository root.

```sh
npm ci
npm start
```

The first install downloads Electron. Use a test library when developing. Running the app from source can use the same Curio profile as the installed app. The automated Electron checks use disposable profiles.

## Where to look

| Location | Responsibility |
| --- | --- |
| [dist](../dist/) | Maintained frontend source, including the library model, editor, tag filters, drag and drop, sharing and sync controls |
| [desktop](../desktop/) | Electron main process, preload bridge, storage, metadata fetching, sync and updates |
| [mac-mail](../mac-mail/), [windows-mail](../windows-mail/), [windows-share](../windows-share/) | Native email drafts and the Windows share menu |
| [extension-preview](../extension-preview/) | One-click capture for Chrome and Edge |
| [extension](../extension/) | Alternate review popup and optional self-hosted web destination |
| [share](../share/) | Standalone browser tool for creating share files from an exported backup |
| [tests](../tests/) | Model, capture and sharing tests. Desktop and popup tests also live beside their modules. |

The browser preview uses IndexedDB and the same frontend. Its library is independent of the desktop profile. Keep `dist/` tracked. Keep personal libraries, exports, signing material and access tokens out of version control.

## Licensing and distribution

Mimati’s original code is available under [MIT](../LICENSE-MIT) or [Apache 2.0](../LICENSE-APACHE). Read [NOTICE](../NOTICE) for the separate branding terms and permission to share generated pages.

Each unpacked clipper carries copies of all three files. Keep them identical to the root files when making changes. The desktop builds copy the root files to `Contents/Resources/licenses/mimati/` on Mac and `resources/licenses/mimati/` on Windows. The installer checks compare the packaged files with the originals. Keep Electron and Chromium notices with the app.

## Test changes

```sh
npm test
npm run check
npm run test:desktop
```

The Electron test uses a disposable profile and a graphical desktop. It exercises the library views, ordering, editing, deletion, types, appearance, folder sync, About, bookmark imports and browser handoffs. It intercepts native sharing before any attachment reaches another app. It reopens the actual saved HTML offline and checks dropped files, preview cancellation, import order, URL overlap, duplicate detection and the file picker.

The test also reads the real staged files at the drag and draft handoffs and compares them with the saved page. It intercepts clipboard writes and simulates an unavailable mail client. For a manual check, use a fictional collection, drag it into a chat that accepts documents and inspect an unsent draft. Check the greeting, links, optional notes and attached page. Discard the draft. Formatting and attachment policies depend on the receiving app.

### Regenerate the walkthrough

After changing the bundled illustrations in `dist/assets/`, run `node scripts/build-share-art.cjs` to refresh the offline reader artwork before taking screenshots.

```sh
npx electron scripts/readme-screens.cjs
```

The [capture script](../scripts/readme-screens.cjs) creates a temporary profile with bundled illustrations and fictional notes. It exports the [sample HTML](examples/light-after-dusk.html), opens the same file offline and previews its import. Review the resulting [screenshots](images/) before committing. The [README screenshots workflow](../.github/workflows/readme-screens.yml) also produces a downloadable artifact on a Mac runner.

### Change the theme or icon

The two palettes live in `dist/themes.css`. A small script in `dist/theme.js` reads the device preference before the first paint. Both the reader styles in `dist/share.js` and the standalone sharing utility have self-contained palettes so offline HTML files need no app assets.

After editing the primary SVG, run `node scripts/build-icons.cjs` with Inkscape on your path. It regenerates the Mac, Windows and browser icons. Use the Amate SVG for in-app surfaces only.

## Sharing and import

[The app](../dist/share.js) and [standalone tool](../share/Curio-Share.html) emit a script-free page with `data-mimati-collection="1"` and a card count on the main element. The visible title, signature, cards, notes, tags, covers and clippings carry field markers. The page contains no second copy of a backup. Do not serialize original library records. Preserve the order of checked cards.

[Delivery](../dist/delivery.js) stages the full selection after the covers settle. Each content edit invalidates the previous drag immediately. The renderer receives a window-bound token, while [the main process](../desktop/share-system.cjs) owns the path, drag icon and temporary files in the profile’s `share-drafts` directory. Unused copies are discarded on cancellation. Used files have a five-minute grace period after a drag or handoff. Cleanup also runs at shutdown and on the next launch.

[The email formatter](../dist/mail-preview.js) renders the selected title, byline, dedication, count and up to three cards as escaped HTML and plain text. The main process regenerates both from these fields for the clipboard and [draft helper](../desktop/mail.cjs). It passes the subject, preview and staged HTML path over standard input to a fixed executable with `--draft`. The helpers never set recipients or send mail. Mac uses AppKit’s compose-email service with an attributed string and a file URL. Windows opens a classic Outlook draft with an HTML body and a by-value attachment. The manual fallback copies the preview on request and leaves the file ready to drag.

[The importer](../dist/collection-page.js) reads an inert template. It extracts bounded text, HTTP(S) destinations, bundled art identifiers and embedded raster images. It never inserts the sender’s markup into the app. The two older v0.3.0 layouts are recognized separately. A generic bookmark file is accepted only through the picker.

After confirmation, a received collection gets fresh local IDs and independent cards even when the recipient already saved the URL. Its optional `shared` field stores author, message and a SHA-256 fingerprint of the parsed fields in order. The fingerprint identifies duplicate imports regardless of filename or theme. It does not authenticate the sender. Initial save times preserve the sequence, then the local manual order can be changed. Sync groups received collections by fingerprint and normal collections by name. Update all devices to 0.4.0 or later before syncing received collections because earlier clients reject the extra collection fields.

## Data and capture

A version 1 export contains `collections`, `items` and `settings`. Cards can retain URLs, titles, descriptions, reasons, notes, tags, collection membership, favorite and archive flags, timestamps, covers and embedded clippings. A share file deliberately includes fewer fields. Import validates and merges records. The main process serializes saves, writes a temporary file before replacing the active library, and drains pending local writes on quit.

Customized libraries include an ordered `settings.types` array of up to eight ID and label pairs. Built-in IDs support URL inference. The required `other` ID handles unmatched items. Sync stores an optional type list with a logical counter and device ID for deterministic ties. Clients through 0.1.7 reject this extra field. Appearance, theme, layout, sort mode, manual order and HTML author are device preferences. The manual order contains only item IDs. It never changes backup or sync data. The editor displays earlier `why` and `notes` fields together. Editing that text stores one `notes` value and clears `why`. Unrelated edits preserve both original fields.

Mimati keeps the Curio app ID, library and session paths, existing sync folder, Windows executable, release asset names and capture scheme for compatibility. The packaged app registers the following protocol on first launch.

```text
curio://save?url=<encoded-https-url>&title=<encoded-title>&why=<encoded-context>&notes=<encoded-notes>
```

Capture opens an editable draft. The main process accepts HTTP(S) source links and bounds text fields. Keep private data out of protocol links and logs.

The renderer runs in a sandbox with context isolation and Node integration disabled. The preload bridge exposes specific operations. External websites open in the system browser. Metadata requests resolve and pin DNS addresses, reject private network targets, recheck redirects and enforce size and time limits. The preview parser does not run remote page scripts.

## Build desktop packages

Run the appropriate commands on the target operating system.

| Target | Installer | Portable ZIP |
| --- | --- | --- |
| Apple silicon | `npm run desktop:mac:installer` | `npm run desktop:mac` |
| Windows x64 | ZIP only | `npm run desktop:windows` |

For email drafts when running from source on Apple silicon, run `node mac-mail/build.cjs` with the Swift compiler and macOS SDK available through `xcrun`. Both Mac package commands build and sign `Contents/MacOS/MimatiMail` automatically. Its self-test checks a formatted link and the file URL.

Windows builds need the Visual Studio **Desktop development with C++** workload, Windows SDK and .NET Framework 4.x compiler. For a source run, build both helpers with `node windows-share/build.cjs` and `node windows-mail/build.cjs`. The ZIP build runs both automatically and packages `resources/MimatiShare.exe` and `resources/MimatiMail.exe`. The mail self-test uses a fake Outlook object. The workflows run the packaged helpers’ self-tests without contacting a mail app.

Electron’s ShareMenu on Mac and the WinRT helper on Windows receive a single temporary HTML attachment. Windows passes only `--file` on the command line and the file path over standard input. Mimati removes temporary copies five minutes after the picker closes, at shutdown or on the next launch. Picker success means the system opened the menu. Delivery to a particular service depends on the installed apps and their accepted attachment types.

Builds appear under `release/`. Keep the complete extracted Windows folder together. On Mac, move Mimati.app to Applications. The [Desktop builds workflow](../.github/workflows/desktop-build.yml) can also build ZIPs manually without publishing a release.

## Release a version

1. Update the version in `package.json`, both top-level package entries in `package-lock.json` and the browser fallback in `dist/app.js`. The desktop About panel and update settings read the running version from Electron.
2. Add a matching notes file under [releases](../releases/), such as `releases/v0.1.6.md`. Use a fresh version for each release.
3. Push the versioned notes to `main`. The [installer workflow](../.github/workflows/installers.yml) builds on both platforms, runs tests, launches both apps and publishes the ZIP, disk image and checksums after both jobs pass. It can also be run manually on `main` for an unpublished version.

The [download check](../.github/workflows/check-downloads.yml) runs after public releases and can also run manually. It verifies both packages without credentials. On Windows the updater only checks metadata. The test downloads and hashes the ZIP separately. Never attach a Windows setup executable to this release channel. Earlier clients could run it silently on quit. Source builds link to the releases page and cannot install updates.

The update client trusts the configured repository and release workflow. Changing distribution targets requires reviewing the repository, uploader and file checks in the desktop updater. Windows builds lack a publisher certificate. Mac builds use an ad hoc signature without notarization.

[Electron security guidance](https://www.electronjs.org/docs/latest/tutorial/security/) · [electron-builder platform guidance](https://www.electron.build/v26/docs/features/multi-platform-build/)
