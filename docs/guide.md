# Using Curio

[Back to Curio](../README.md) · [Download the latest release](https://github.com/artexmg/curio-desktop/releases/latest) · [Developer guide](development.md)

## Install and open

Quit any running copy of Curio before installing. Each download already includes Electron.

| Computer | Download | First launch |
| --- | --- | --- |
| Windows x64 | [Curio-Windows-x64-Setup.exe](https://github.com/artexmg/curio-desktop/releases/latest/download/Curio-Windows-x64-Setup.exe) | Run the installer, then find Curio in the Start menu. |
| Mac with Apple silicon | [Curio-Mac-Apple-Silicon.dmg](https://github.com/artexmg/curio-desktop/releases/latest/download/Curio-Mac-Apple-Silicon.dmg) | Open the disk image, drag Curio to Applications and launch it there. |

The Windows installer is unsigned. The Mac build has an ad hoc signature and lacks Apple notarization. You may see an operating system warning. The [release page](https://github.com/artexmg/curio-desktop/releases/latest) includes SHA-256 checksums.

Curio opens with six examples. **Start my collection** removes untouched example cards after confirmation. Your own cards and edited examples stay. If you previously used the browser preview, export a JSON backup there and import it here.

## Save a link

Drag a link, a selected web address or a Windows `.url` shortcut onto the collection where you want to keep it. Alternatively, choose **Save something** and paste the URL. Curio opens a draft for review. If you drop a link you have already saved, Curio opens the existing card.

- **Get details** asks the destination site for a title and cover. If the site blocks previews, enter a title and add a cover yourself.
- **Why I saved this** is the short reminder shown on the card. Use **My notes** for longer thoughts, timestamps or extra links. Both are optional.
- **Image clippings** accepts a pasted screenshot or an image you drop or select. The cover is separate.
- Choose a collection, add comma-separated tags and select **Save to my collection**.

In an open draft, dropping a link fills an empty link field. If the card already has a destination, the extra link goes into the notes.

The [Chrome and Edge clipper](../extension-preview/README.md) also opens desktop drafts. Install only one clipper at a time. The [alternate popup](../extension/README.md) lets you write a note before opening Curio.

## Find something again

Click a card to open the original in your default browser. Use **Edit** to read or change your notes. Star a card for **Favorites**, choose **Rediscover** for a random active save, or move a card to **Archive** to hide it from regular views.

Search matches words across titles, links, descriptions, tags, reasons and notes. Tag counts inside a collection reflect the active search and type. Up to six tags appear above the cards. Use the menu for more, or **All tags** to clear the tag filter. Search and type filters stay active.

| Shortcut | Action |
| --- | --- |
| `N` | Open a new draft while browsing |
| `/` | Focus search while browsing |
| `Ctrl + Enter` or `⌘ + Enter` | Save an open draft |
| `Esc` | Close the dialog or review unsaved changes |

## Share a copy

Choose **Share** on one card, **Share collection** in a collection, or **Share results** after filtering. Review the checked cards, give the copy a title and inspect the reader preview.

**Card titles and full URLs always go with the file.** Check for private addresses and access codes. Reasons, notes, tags and image clippings are opt-in.

**HTML cover previews** starts on. It embeds a thumbnail of each card cover, including covers you uploaded. Uncheck it for a text-only layout. Curio may retrieve a linked cover from its image host. To request missing images from the selected sites, choose **Find website previews** in the desktop app. Review the result before saving. The lookup leaves your original library unchanged.

Curio uses built-in illustrations for missing or blocked images and when the 32 MB thumbnail budget runs out. Your friend can view the images offline. Re-export older HTML files to add previews. The **Image clippings** option also includes original saved covers in Curio JSON. Original files can contain embedded metadata.

- **Save HTML page** creates a standalone page with no scripts. Your friend can read the page offline and follow the links in a browser.
- **Save Curio JSON** creates a collection your friend can add through **On this device → Import a collection**. Curio skips links already in the receiving library.

Send the saved file yourself. Your later edits stay in your library. To share a revised version, send another copy.

## Sync devices

You can keep a library entirely on one computer. For multiple computers, connect the desktop apps to the same private OneDrive, Dropbox or network folder.

1. On the first computer, choose **Sync devices → Choose sync folder**. Pick a private folder you control. Review the exact path in the confirmation. Curio creates **Curio Sync** there or uses the selected folder if it already has that name.
2. Wait until that folder and its device file appear on the other computer. Keep the folder available offline. Open **Sync devices** there, choose the same **Curio Sync** folder and confirm the merge.
3. Repeat on any other computers. Choose **Sync now** to check the folder immediately.

Curio checks the local folder at launch, after saves, when you return and every 30 seconds while the library is open. It waits for an open editor to close before applying changes. The checked time tells you when Curio read the folder. Your cloud app controls when files reach the next device.

**Keep the sync folder private.** It holds readable JSON for the whole library, including archived cards, personal notes and images. Anyone with read access can see those files. Anyone with write access can change or delete data. Use a share file for friends. Keep your active desktop library in its original location.

### Edits, conflicts and disconnection

Each computer writes its own device file and can keep working offline. Changes and deletions propagate. Independent edits to the same card are kept as separate versions. Look for **[Conflict copy]**, compare the notes and remove the extra card once you have what you need. A concurrent edit survives a deletion. Competing collection renames resolve to one name. Same-name collections and equivalent imported cards appear together.

Curio saves a recovery copy named `curio-before-sync-*.json` beside the local library before connecting. **Disconnect** keeps the library on that computer and leaves the files in the folder. To retire a sync folder, disconnect all devices first. Avoid editing device files by hand.

## Backups and storage

Choose **On this device → Export my collection** to save a complete portable JSON backup. Make a separate backup periodically, especially before a large import. Synced deletions reach your other computers too.

**Import a collection** accepts Curio JSON and browser bookmark HTML. Import merges new URLs and keeps existing saves unchanged. If you need to recover older versions of existing cards, preserve the original backup before comparing them.

| Platform | Local library |
| --- | --- |
| macOS | `~/Library/Application Support/Curio/curio-library.json` |
| Windows | `%APPDATA%\Curio\curio-library.json` |

Saved links refer to original pages. Curio keeps your own text and image clippings locally. Videos, websites and Git repositories still live at their sources. Fetching details, displaying remote covers and opening links may contact other sites. The browser preview stores a separate library in IndexedDB. Clearing site storage removes that copy.

The interface supports 20,000 cards and 500 collections within 180 MB. Desktop storage and each sync file, including history, have a 200 MB limit. A sync folder accepts up to 64 device files, including disconnected copies. Individual images may be up to 8 MB. The import picker accepts backups up to 250 MB, subject to the library limits.

## Updates

Choose **On this device → Automatic updates → Turn on automatic updates** on each computer. Curio checks the [public releases](https://github.com/artexmg/curio-desktop/releases/latest) immediately, on startup and every six hours while running. Choose **Check now** for an immediate check. Downloads work without a GitHub account.

Curio accepts stable releases from this repository's GitHub Actions workflow. It checks the publisher and uploader, filename, size and SHA-256 digest and rechecks the file before opening it. **Turn off updates** stops checks and clears downloaded installers.

On Windows the installer runs when you quit normally, or you can choose **Restart and install**. On Mac choose **Open installer**, quit Curio and drag the new copy into Applications. The Mac build requires this last manual step.

### Moving from an early build

If your version asks for a GitHub account to update, export a JSON backup and turn off the previous updater before quitting. Remove the previous Windows installation while keeping your app data, or replace Curio in Applications on Mac. Install the public release once using the links above. Check your library before enabling updates. The public app uses the same local library folder and ignores older update credentials.
