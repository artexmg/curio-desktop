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

1. Choose **Share** on a card, **Share collection** in a collection or **Share results** after filtering. Cards appear in the order you see. Use **Manual order** to arrange them first.
2. Review the checked cards. Give the page a title and optionally add your name and a **Personal message**. Mimati remembers the last name you shared or saved on this device. Clear it to omit your byline. The message starts blank each time.
3. Choose what to include and check the [reader preview](images/sharing.png).
4. Choose how to send the HTML page. You can start with an open chat, a new email or the system share menu.

| Where it’s going | How to share |
| --- | --- |
| WhatsApp, Telegram, Slack or another chat | Once the page is ready, drag **Drag to share** or the reader preview into the conversation. Drop it as a document and review it before sending. Even if the preview spans several pages, you get one file with all checked cards. |
| Email with an inline preview | Choose **Email**, review the message and click **Open draft** on Mac or **Open in Outlook** for classic Outlook on Windows. Check that the message and attachment appear, add recipients and send from your mail app. |
| Gmail, new Outlook or another mail app | In **Email**, choose **Copy preview** and paste into the message body. Drag the filename below the preview into the same draft to attach the collection. If dragging is unavailable, choose **Save a copy** and attach the saved page. |
| A system share target | Click **Share…** and choose a recipient in an available app. Apps decide which file types they accept. If Mail opens with just the attachment, go back and use Mimati’s **Email** button. |

The [email preview](images/email.png) includes your byline and message when provided, plus up to three clickable finds. If selected, a short note and up to three tags appear per find. The complete notes, tags, covers and clippings you chose travel in the attached page. Your mail app may change the formatting or restrict HTML attachments. **Copy preview** puts the message on your clipboard. You still need to attach the file.

**Titles and full URLs always travel with your page.** Check for private addresses or access codes. **Notes**, **Tags** and **Image clippings** start off. Notes includes both parts of an older save. Image files can contain metadata such as location.

**Cover previews** starts on. The page includes small copies of available covers, including uploaded images. Mimati may retrieve a linked cover from its image host. **Find website previews** contacts selected sites with missing covers. Missing or blocked images and covers beyond the 32 MB thumbnail budget get built-in illustrations. Uncheck **Cover previews** to omit them all.

The [finished page](images/reader.png) has no scripts and opens offline in a browser. Your friend needs an internet connection to visit the original sites. The page is a snapshot. Future changes stay in your library unless you share another copy.

Mimati prepares a temporary HTML file on your device. Keep Mimati open until the receiving app finishes attaching it. If you need the file later, choose **Save a copy**.

## Receive a shared page

**If you use sync, update all connected computers to 0.4.0 or later before adding a shared page.** Older versions cannot read the new details in the sync folder.

1. Save the received HTML attachment to your computer. Drag it onto the Mimati library, or choose **On this device → Import a collection** and select the file.
2. Review the collection title, curator, message and counts. Image counts refer to clippings, separate from the cover thumbnails. **Cancel** leaves the library untouched.
3. Choose **Add to my library**. The collection opens in **Manual order** with the sender’s arrangement. The byline and message stay with it.

[See the import preview](images/receive.png) · [Try the sample page](examples/light-after-dusk.html)

If you already have one of the links, Mimati gives the received card its own copy. Your notes and favorites stay on your original. A second collection with the same title gets a suffix like “(2)”. If you add the very same page again, even under a different filename, choose **Open collection** to return to the existing copy with your edits intact.

Mimati can also read pages created by v0.3.0. Only details actually present on the page can be recovered. Use the file picker for browser bookmark exports or older JSON files.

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

**Import a collection** accepts shared Mimati pages, Mimati and Curio JSON backups, and browser bookmark HTML. Ordinary bookmark and backup imports merge new URLs and keep existing saves unchanged. Restoring a backup also preserves the independent cards in received collections. If you need to recover older versions of existing cards, preserve the original backup before comparing them.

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
