<div align="center">
  <img src="dist/assets/icon.png" width="76" alt="">
  <h1>Mimati</h1>
  <p>Made with curiosity by <strong>Artlabs</strong></p>
  <p><strong>Save the link. Remember why.</strong></p>
  <p>A visual library for the articles, videos, recipes and projects you want to come back to.<br>Keep notes and screenshots beside each link, right on your computer.</p>
  <p><a href="#license">Open source.</a> Runs locally. No login. No nonsense.</p>
  <p>
    <strong><a href="https://github.com/artexmg/mimati/releases/latest/download/Curio-Windows-x64.zip">Windows x64 ZIP</a></strong>
    &nbsp; · &nbsp;
    <strong><a href="https://github.com/artexmg/mimati/releases/latest/download/Curio-Mac-Apple-Silicon.dmg">Download for Mac with Apple silicon</a></strong>
  </p>
  <p><em>On Windows, extract the whole ZIP and open Curio.exe. No GitHub account required.</em></p>
  <p><a href="docs/guide.md">Getting started</a> &nbsp; · &nbsp; <a href="extension-preview/README.md">Chrome &amp; Edge clipper</a> &nbsp; · &nbsp; <a href="https://github.com/artexmg/mimati/releases/latest">Release notes and checksums</a></p>
</div>

**Curio is now Mimati.** If you already use Curio, download Mimati once from this page and quit Curio before opening it. Mimati uses your existing library and sync folder. The downloads and Windows executable keep their original Curio filenames.

**Already using Curio on Windows?** [Read the migration steps](docs/guide.md#moving-from-an-early-build) before switching. Windows updates now use notifications and a ZIP.

![Mimati’s card grid with illustrated covers for a film project, a programming toolkit, a recipe, guitar lessons, an archive and Blender.](docs/images/library.png)

Choose **On this device → Theme** to switch between **Colibrí** (teal and mint, shown above) and [**Amate**](docs/images/amate.png) (clay and cream). Under **Appearance**, select **Light**, [**Dark**](docs/images/dark.png) or **System**. HTML pages keep the chosen theme in its light colors.

Choose **Manual order** in the sort menu to drag cards by their six-dot grips. Click a grip to enter a position. Choose **Last edited** to find a note you just changed.

Open a card to visit the original in your browser. Choose **Edit** to read your notes. If you feel like browsing, **Rediscover** picks a card at random.

Use **Small thumbnails** for a wall of covers, or **Text only** to scan titles and tags. Select **Types** by the filters to rename a type or add one such as *Podcast*. [Customize your library](docs/guide.md#make-the-types-your-own)

| Small thumbnails | Text only |
| --- | --- |
| [![Small cover cards with titles and tags](docs/images/thumbnails.png)](docs/images/thumbnails.png) | [![Six links in a text list with tags and collections](docs/images/text-list.png)](docs/images/text-list.png) |

## From a saved link to a short film

Imagine the final shot of a film. The street has gone blue, but one kitchen window is still warm. You find a color grading reference and a lighting guide. A month from now, will you remember what you wanted to try?

### 1. Write down the idea

Drag a link from your browser into Mimati. Write the idea and what you want to try next in **Notes**. The opening lines appear on your card. Paste a still from the scene alongside it.

<p align="center">
  <img src="docs/images/editor.png" width="590" alt="A DaVinci Resolve card with a reminder about the first five minutes after sunset and a note to try a cool blue grade while keeping the kitchen window warm.">
</p>

### 2. Find both references with one tag

Give the Resolve and Blender cards the same **Short film** tag. Each can carry another tag, like **Color** or **Lighting**. Click **Short film** to see both together, or search for a detail you remember, like “kitchen.”

![Mimati’s film collection in list view, filtered to the two cards tagged Short film.](docs/images/collection.png)

### 3. Send the idea to a friend

Choose **Share results** and name the selection *Light after dusk*. Add a name under **Curated by** and a short message for your friend. Review the cards and choose whether to include notes, tags and clippings. Titles and full URLs always travel with the file.

Have a chat open? Grab **Drag to share** or the reader preview and drop it into WhatsApp, Telegram, Slack or another app that accepts HTML documents. Your friend gets one complete page. You can skip saving it first.

![The sharing dialog with two selected cards and a personal message in the reader preview.](docs/images/sharing.png)

Choose **Email** for a [preview your friend can read in the message](docs/images/email.png). The first three finds are clickable and the full collection travels as an HTML attachment. Open a draft on Mac or in classic Outlook on Windows. For Gmail and other mail apps, choose **Copy preview**, paste it into the message and drag in the attachment.

**Share…** opens your computer’s usual share menu. **Save a copy** keeps the same file on your computer. [See all sharing options](docs/guide.md#share-a-copy).

### One file, two ways to enjoy it

Your friend can **open the page in a browser** to read it offline, even without Mimati. The original links open when they’re online. The **Get Mimati** button at the bottom brings them here.

They can also **drop the page into Mimati** and choose **Add to my library**. The new collection keeps your arrangement, byline, message and the details you chose to share. If they already saved a link, their own notes stay on their original card. Dropping the same page again opens the existing collection after confirmation.

<p align="center">
  <img src="docs/images/receive.png" width="530" alt="A preview of Light after dusk with its two cards, curator, dedication and Add to my library button.">
</p>

Try [light-after-dusk.html](docs/examples/light-after-dusk.html). Choose **Download raw file** on GitHub, then open it in a browser or drop it into Mimati 0.4.0 or later. You can also [see the finished page](docs/images/reader.png).

## A few other ways to use Mimati

| Save | Leave yourself a clue | Find it later |
| --- | --- | --- |
| A guitar lesson | “At 6:40, slow the right hand down and watch the thumb.” | Search `thumb` during practice. |
| A recipe | “Roast the tomatoes first. Half the lemon was plenty.” | Filter your food collection by `Make again`. |
| A GitHub project | “Try this review workflow on the next small pull request.” | Filter by **Repositories** or star it for **Favorites**. |

## Where your library lives

Mimati works locally without a Mimati account. Notes and saved images are available offline. Links still point to the original sites. Export a JSON backup whenever you like.

**If you use sync, update all connected computers to 0.4.0 or later before importing shared pages.** Earlier versions cannot sync the new collection details.

For a second computer, choose **Sync devices** and connect a private OneDrive, Dropbox or network folder. Use the same folder on your other Mac or PC. Everyone with access to that folder can read the whole library, including archived cards. Send a share file when you only want someone to see a selection.

[Set up sync and backups](docs/guide.md#sync-devices) · [Install and update](docs/guide.md#install-and-open) · [Run from source](docs/development.md)

The Windows app is unsigned and the Mac build is ad hoc signed without notarization. Your computer may show a warning on first launch.

## License

Use Mimati’s code under your choice of [MIT](LICENSE-MIT) or [Apache 2.0](LICENSE-APACHE). This includes the desktop app, both browser clippers and the sharing tools.

Your notes and collections stay yours. Feel free to share the HTML pages with the hummingbird included. Artlabs reserves the Mimati name and Colibrí logo for the project. See [NOTICE](NOTICE) for details on branding, shared pages and third-party content.
