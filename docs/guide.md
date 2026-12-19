# Using Mimati

[Back to Mimati](../README.md) · [Download the latest release](https://github.com/artexmg/mimati/releases/latest) · [Developer guide](development.md)

## Install and open

Mimati was previously called Curio. The library folder, Windows executable, clipper links and download filenames still use the original name. If you use Curio, download Mimati manually the first time. The old app may no longer find updates after the repository rename. Mimati opens your existing library. Each download includes Electron. If you have an earlier version, see [Moving from an early build](#moving-from-an-early-build) first.

| Computer | Download | First launch |
| --- | --- | --- |
| Windows x64 | [Curio-Windows-x64.zip](https://github.com/artexmg/mimati/releases/latest/download/Curio-Windows-x64.zip) | Choose **Extract All** into a new folder you plan to keep. Open **Curio.exe** in that folder. Keep the whole folder together. |
| Mac with Apple silicon | [Curio-Mac-Apple-Silicon.dmg](https://github.com/artexmg/mimati/releases/latest/download/Curio-Mac-Apple-Silicon.dmg) | Open the disk image, drag Mimati to Applications and launch it there. |

The Windows app is unsigned. The Mac build has an ad hoc signature and lacks Apple notarization. You may see an operating system warning. The [release page](https://github.com/artexmg/mimati/releases/latest) includes SHA-256 checksums.

Mimati opens with six examples. **Start my collection** removes untouched example cards after confirmation. Your own cards and edited examples stay. If you previously used the browser preview, export a JSON backup there and import it here.

Choose **On this device → About Mimati** to check your version, see the Artlabs credit and open the [official GitHub repository](https://github.com/artexmg/mimati), this guide or the latest release. On Mac, you can also choose **Mimati → About Mimati**. On Windows, press **Alt** to show the menu bar, then choose **Help → About Mimati**.

Select **Open source** in About to read the [license options](../README.md#license). You keep the rights to your own notes and can forward a shared HTML page with its Mimati logo. Check that you have permission to share any clippings you include.

![About Mimati with the Artlabs credit, version and links to GitHub, licensing, the guide and the latest release.](images/about.png)

## Choose a theme

Open **On this device → Theme**. Choose **Colibrí** for teal and mint, or [**Amate**](images/amate.png) for terracotta and cream. The library, editor and hummingbird icon change immediately. The Dock, Windows app icon and browser clippers always use Colibrí.

Under **Appearance**, choose **Light**, **Dark** or **System**. Both themes support all three choices. Light is the default. System follows your computer, including changes while Mimati is open.

Each computer remembers its own choice. The reader preview and exported HTML use the light version of your theme, even when opened offline. Switching themes leaves earlier pages, synced collections and JSON backups unchanged.

![The two theme options with Amate selected](images/theme.png)

## Save a link

Drag a link, a selected web address or a Windows `.url` shortcut onto the collection where you want to keep it. Alternatively, choose **Save something** and paste the URL. Mimati opens a draft for review. If you drop a link you have already saved, Mimati opens the existing card.

- **Get details** asks the destination site for a title and cover. If the site blocks previews, enter a title and add a cover yourself.
- **Notes** holds your reason for saving the link, ideas, timestamps and extra links. Earlier saves show both old fields in order, separated by a blank line. Use the first few lines for a reminder you want to see on the card.
- **Image clippings** accepts a pasted screenshot or an image you drop or select. The cover is separate.
- Choose a collection, add comma-separated tags and select **Save to my collection**.

In an open draft, dropping a link fills an empty link field. If the card already has a destination, the extra link goes into the notes.

The [Chrome and Edge clipper](../extension-preview/README.md) also opens desktop drafts. Install only one clipper at a time. The [alternate popup](../extension/README.md) lets you write a note before opening Mimati.

## Find something again

Click a card to open the original in your default browser. Use **Edit** to read or change your notes. Star a card for **Favorites**, choose **Rediscover** for a random active save, or move a card to **Archive** to hide it from regular views.

Use the four buttons next to the sort menu to change views. Mimati remembers your choice on this device. Your search, sort order and filters stay in place.

| View | Best for |
| --- | --- |
| Large cards | Recognizing a cover and reading why you saved it |
| Small thumbnails | Seeing more covers, titles and tags at once |
| Detailed list | Comparing cards with a picture beside each description |
| Text only | Scanning titles, websites, types and tags without loading cover images |

Search matches words across titles, links, descriptions, tags, reasons and notes. Tag counts inside a collection reflect the active search and type. You’ll see up to twelve tag filters in **Small thumbnails** and **Text only**, and six in the other views. Use the menu for more, or **All tags** to clear the tag filter. Select a **+** count on a card to expand its remaining tags.

## Arrange and remove saves

Choose **Manual order** from the sort menu beside the four view buttons. Drag the six-dot grip to another card, or click the grip and enter a position. With the grip focused, use the arrow keys to move one place, or **Home** and **End** to go to the first or last position.

There is one manual order on this device across all four layouts. Moving a card in a collection or filtered view keeps hidden cards in their slots. New arrivals appear first. Switching to another sort and back restores your positions. Your other computer can have a different order.

![Dark Colibrí with drag grips and last-edited dates](images/dark.png)

Each card shows its latest edit date. Hover over it for the time or choose **Edit** to see the original save and last edit together. Sort by **Last edited** to put recent changes first. Reordering or starring a card leaves its edit date alone.

To delete directly, click the trash icon beside **Edit**. Check the displayed title before you confirm. Deletion removes the whole save, including notes and clippings, and syncs to connected devices. Use **Archive** in the editor to keep the card for later.

## Make the types your own

Choose **Types** beside the filters or **Manage types** when editing a card. Mimati starts with seven types. Choose **Add type**, enter a name like *Podcast*, and select **Save types**. You can have up to eight types. Choose one in the card editor to override the automatic suggestion. When you save something while a type filter is active, Mimati starts the draft with that type.

Renaming a type changes its label everywhere. Removing one moves its cards to the default type, initially called **Link**. You’ll see how many cards will move before you save. You can rename the default but it must stay in the list. **Cancel** leaves all types and cards unchanged.

[See the type editor with Podcast added](images/types.png)

**If you sync, update every connected computer to 0.1.8 or later before changing types.** Older versions cannot read customized type lists. Edit the list on one computer at a time and let it sync. If two devices edit the list offline, one complete list wins. Saves with a missing type use the default.

| Shortcut | Action |
| --- | --- |
| `N` | Open a new draft while browsing |
| `/` | Focus search while browsing |
| `Ctrl + Enter` or `⌘ + Enter` | Save an open draft |
| `Esc` | Close the dialog or review unsaved changes |

## Share a copy

Choose **Share** on one card, **Share collection** in a collection, or **Share results** after filtering. Review the checked cards, give the copy a title and inspect the reader preview.

For an HTML page, enter a name or nickname under **Curated by**. Add a **Personal message** such as *For your curiosity.* Both appear just below the title in the preview. Mimati remembers the last name you used with **Save HTML page** on this device. Clear the name and save an HTML page to forget it. Messages start blank each time. Neither field goes into a Mimati JSON file.

**Card titles and full URLs always go with the file.** Check for private addresses and access codes. Notes, tags and image clippings are opt-in. **Notes** includes both parts of an older save.

**HTML cover previews** starts on. It embeds a thumbnail of each card cover, including covers you uploaded. Uncheck it for a text-only layout. Mimati may retrieve a linked cover from its image host. To request missing images from the selected sites, choose **Find website previews** in the desktop app. Review the result before saving. The lookup leaves your original library unchanged.

Mimati uses built-in illustrations for missing or blocked images and when the 32 MB thumbnail budget runs out. Your friend can view the images offline. Re-export older HTML files to add previews. The **Image clippings** option also includes original saved covers in Mimati JSON. Original files can contain embedded metadata.

- **Save HTML page** creates a standalone page with no scripts. Your friend can read it offline. **Get Mimati on GitHub** at the bottom opens the official repository with Mac and Windows downloads. Export an older page again to include this link.
- **Save Mimati JSON** creates a collection your friend can add through **On this device → Import a collection**. Mimati skips links already in the receiving library.

### Send directly from Mimati

Choose **Share…** at the bottom of the preview. Select how much to share.

- **Share link…** or **Share links…** opens the Mac or Windows share menu with only the selected URLs. Choose Messages or another installed app where available. You choose the recipient and decide when to send.
- **WhatsApp** and **Mail** open a draft in the corresponding app on your computer. If an app is missing or the list is too long, use **Copy links** and paste them into your message.
- **HTML page** and **Mimati JSON** open the system menu with a file using your selections above. Some apps only accept links or certain file types. If your preferred app is missing, save the file and attach it yourself.

[See the desktop sharing options](images/send.png)

The browser preview offers system sharing where the browser supports it. Your later edits stay in your library. To share a revised version, send another copy.

[See an example page with a personal message and the GitHub link](images/reader.png)

## Sync devices

You can keep a library entirely on one computer. For multiple computers, connect the desktop apps to the same private OneDrive, Dropbox or network folder.

1. On the first computer, choose **Sync devices → Choose sync folder**. Pick a private folder you control. Review the exact path in the confirmation. Mimati creates **Curio Sync** there or uses the selected folder if it already has that name.
2. Wait until that folder and its device file appear on the other computer. Keep the folder available offline. Open **Sync devices** there, choose the same **Curio Sync** folder and confirm the merge.
3. Repeat on any other computers. Choose **Sync now** to check the folder immediately.

Mimati checks the local folder at launch, after saves, when you return and every 30 seconds while the library is open. It waits for an open editor to close before applying changes. The checked time tells you when Mimati read the folder. Your cloud app controls when files reach the next device.

**Keep the sync folder private.** It holds readable JSON for the whole library, including archived cards, personal notes and images. Anyone with read access can see those files. Anyone with write access can change or delete data. Use a share file for friends. Keep your active desktop library in its original location.

### Edits, conflicts and disconnection

Each computer writes its own device file and can keep working offline. Changes and deletions propagate. Independent edits to the same card are kept as separate versions. Look for **[Conflict copy]**, compare the notes and remove the extra card once you have what you need. A concurrent edit survives a deletion. Competing collection renames resolve to one name. Same-name collections and equivalent imported cards appear together.

Mimati saves a recovery copy named `curio-before-sync-*.json` beside the local library before connecting. **Disconnect** keeps the library on that computer and leaves the files in the folder. To retire a sync folder, disconnect all devices first. Avoid editing device files by hand.

## Backups and storage

Choose **On this device → Export my collection** to save a complete portable JSON backup. Make a separate backup periodically, especially before a large import. Synced deletions reach your other computers too.

**Import a collection** accepts Mimati and Curio JSON and browser bookmark HTML. Import merges new URLs and keeps existing saves unchanged. If you need to recover older versions of existing cards, preserve the original backup before comparing them.

| Platform | Local library |
| --- | --- |
| macOS | `~/Library/Application Support/Curio/curio-library.json` |
| Windows | `%APPDATA%\Curio\curio-library.json` |

Saved links refer to original pages. Mimati keeps your own text and image clippings locally. Videos, websites and Git repositories still live at their sources. Fetching details, displaying remote covers and opening links may contact other sites. The browser preview stores a separate library in IndexedDB. Clearing site storage removes that copy.

The interface supports 20,000 cards and 500 collections within 180 MB. Desktop storage and each sync file, including history, have a 200 MB limit. A sync folder accepts up to 64 device files, including disconnected copies. Individual images may be up to 8 MB. The import picker accepts backups up to 250 MB, subject to the library limits.

## Updates

On Windows, choose **On this device → Update notifications → Turn on notifications**. Mimati checks GitHub for new releases and links to the [download page](https://github.com/artexmg/mimati/releases/latest). Download the ZIP yourself. Close Mimati, extract the new version to a fresh folder and open **Curio.exe** from there. Update any shortcuts you made. Quitting this version never starts an installer.

On Mac, choose **On this device → Automatic updates → Turn on automatic updates**. Mimati downloads the new disk image and verifies its size and SHA-256 digest. Choose **Open installer**, quit Mimati and drag the new copy into Applications.

Both options check for stable releases when enabled, on startup and every six hours. **Check now** checks immediately. Neither requires a GitHub account. If security software flags a file, stop and review the alert. Keep protection enabled and leave quarantined files in quarantine.

### Moving from an early build

Windows versions through 0.1.6 can start a previously downloaded installer when exiting. These versions expect a setup executable, so the old updater may report a release error when it sees a ZIP. Use the release page for the new format.

1. If Curio is open and responding, turn off **Automatic updates** before quitting. Export a JSON backup. If the app is already closed, leave it closed and copy `%APPDATA%\Curio\curio-library.json` to a separate backup location. Never share your library or updater settings to report an error.
2. If an update was blocked, leave the blocked file alone. With Curio fully stopped, rename `%APPDATA%\Curio\update-source.json` to `update-source.json.disabled` if present to prevent the old updater from checking again. Keep your library file in place. Resolve any security alert or storage issue before using the app again.
3. On a healthy system, follow [Install and open](#install-and-open). Use a fresh Windows folder. There is no need to run the old installer or uninstaller. Open the new copy, check your collection and replace any old shortcuts. Both versions use the same local library folder.

On Mac, back up your library and quit Curio before moving **Mimati.app** into Applications. Launch Mimati and check your collection before removing the older app. If your earlier build required GitHub credentials, enable updates again in the new app.
