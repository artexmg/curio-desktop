# Working on Mimati

Mimati is a local-first personal library by Artlabs. Make it easy to save a link, remember why it mattered and share a selection without exposing the rest of the library.

## Start with the repository

1. Check the working tree, branch and recent commits. Preserve unrelated work. The upstream repository is [artexmg/mimati](https://github.com/artexmg/mimati).
2. Use the [product vision](docs/vision.md) for design intent and the [decision log](docs/decisions.md) for tradeoffs. Check the [user guide](docs/guide.md) and [development guide](docs/development.md) for the workflow you are changing.
3. Read the relevant implementation and tests before proposing a replacement. Check related issues, pull requests and branches for work in progress. For questions about what users have, check the [published release](https://github.com/artexmg/mimati/releases/latest) and its tag. Flag any gaps in what you could verify.

## Work safely

- Edit the tracked HTML, CSS and JavaScript in `dist/` directly. It is the frontend source. See the [directory map](docs/development.md#where-to-look) for Electron, the two clippers and the standalone sharing tool.
- Use disposable profiles, temporary sync folders and fictional data. A plain `npm start` can open the installed Curio library. Keep real libraries, exports, private links, credentials and signing material out of commits, screenshots and logs.
- Preserve Curio identifiers and file formats unless a migration is explicitly planned. For data changes, test old input, round trips and the effect on other devices. A rename must never leave someone looking at an empty library.
- Keep the renderer sandboxed and context isolation on. Expose narrow operations through the preload bridge. Treat incoming links, metadata, imports and sync files as untrusted.
- For sharing changes, inspect both the preview and the actual HTML or JSON. Test that unselected cards and excluded fields stay out. Check the standalone tool when formats change.

## Verify the change

Use Node.js 24 and `npm ci` for a fresh development install. Run commands from the repository root.

| Change | Checks |
| --- | --- |
| Documentation | Check relative links, headings, commands and claims against the target branch. |
| Application code | Add or update relevant tests. Run `npm test` and `npm run check`. |
| Desktop interaction | Also run `npm run test:desktop` on a graphical desktop. Verify platform-specific behavior on the affected platform. |
| Visible UI | Inspect Colibrí and Amate, keyboard focus, readable contrast and representative empty and populated states. |

Update the guide and [walkthrough images](docs/development.md#regenerate-the-walkthrough) when the experience changes. Record durable decisions and their consequences in the decision log. Keep proposed work distinct from implemented, tested and released behavior.

## Hand off

Summarize the change, checks run and anything still unverified. Use a GitHub `noreply` address for public commits. Push, merge or publish only within the authorization given for the task.

Changes to `releases/v*.md` on `main` trigger the [installer and publication workflow](.github/workflows/installers.yml). Keep release preparation separate from ordinary documentation changes. Follow the [release procedure](docs/development.md#release-a-version) for authorized releases.
