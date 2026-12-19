# Mimati decision log

The [vision](vision.md) describes what we want people to experience. This log explains the choices that shape the product and what a future change must account for.

**Implemented** means the behavior exists in the referenced code. **Agreed direction** records a product choice with work still open. Check [releases](https://github.com/artexmg/mimati/releases) for what shipped.

## 001 · Keep the library local and sync optional

**Implemented** · [Storage and backups](guide.md#backups-and-storage) · [Sync behavior](guide.md#sync-devices) · [Merge tests](../desktop/sync-merge.test.cjs)

People can keep a library on one computer without creating an account. Those who want another copy can connect a private folder they control. Each device writes its own file so it can work offline. Concurrent edits to a card can produce a conflict copy for the owner to reconcile.

The tradeoff is that the folder contains readable data for the whole library, including archived cards. Anyone with access can read it. Deletions can propagate too. Keep a separate backup and use a selection export when sending material to a friend.

## 002 · Preserve Curio compatibility under the Mimati name

**Implemented** · [Rename release](../releases/v0.2.0.md) · [Profile selection](../desktop/profile.cjs) · [Update source](../desktop/update-source.cjs)

An upgrade should open the same library and keep existing clippers working. Mimati keeps the Curio app ID, profile and session paths, single-instance lock identity, sync folder and `curio://save` protocol. The Windows executable and the release asset names also retain Curio because existing shortcuts and update clients depend on them.

Avoid global name replacements. A future migration needs a way to find old data, handle an older copy running and verify capture and updates on both platforms. Keep the Windows download a ZIP. [Earlier clients could silently run a setup executable](development.md#release-a-version).

## 003 · Share a selected copy

**Implemented** · [What goes into a copy](guide.md#share-a-copy) · [Desktop export](../dist/share.js) · [Share tests](../tests/share.test.cjs)

An offline HTML page lets a friend read a collection without an account or app. A Mimati JSON file lets them import it. Both are snapshots. Later edits stay private unless the owner sends another copy.

Build each export from selected cards and allowed fields. Desktop exports always include titles and full URLs, which can contain private information. Reasons, notes, tags and clippings require an explicit choice. HTML cover thumbnails start on and can include uploaded covers even when clippings are off. Keep those distinctions visible in the preview and test the saved files.

## 004 · Keep appearance on each device

**Implemented** · [Theme selection](../dist/theme.js) · [Theme tests](../tests/theme.test.cjs)

Someone can prefer Colibrí on one computer and Amate on another. Changing the theme leaves backups and synced data untouched. A shared HTML page carries the palette chosen at export so the recipient can see it offline. Check exported pages as well as the desktop when changing palettes.

## 005 · Give each saved item one place to write

**Agreed direction** · [v0.2.0 editor](https://github.com/artexmg/mimati/blob/v0.2.0/dist/app.js) · [Data model](../dist/model.js) · [Capture protocol](development.md#data-and-capture)

Choosing between “Why I saved this” and “My notes” interrupts the thought someone wants to capture. Offer one writing area. A short reminder should be able to grow into a longer note.

The v0.2.0 editor has two fields. How to represent the combined text in storage and how much to show on a card remain open. The model accepts up to 10,000 characters in `why` and 100,000 in `notes`. Simply concatenating both into the existing notes field can lose text.

Before shipping, test older cards with either field alone and both fields filled to their limits. Verify that editing, backup, import and sync preserve the text and that search finds both parts. Test older clipper links separately because the [capture parser](../desktop/library.cjs) has its own limits. An old choice to share a short reason must never silently disclose private notes.

## Maintaining this log

Add an entry when a future contributor would reasonably ask why a choice was made. Give it a stable number, status, rationale, consequences and links to evidence. When a decision changes, mark the old entry as superseded and link to its replacement. Keep task lists and release history in [issues](https://github.com/artexmg/mimati/issues) and [release notes](../releases/).
