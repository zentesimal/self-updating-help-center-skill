# Setup (first run)

Runs once, when `node <skill>/scripts/config.mjs` finds no config. Look around the project before asking anything, so the questions come pre-filled:

- **Product name**: `package.json` name or description, the README title, the app's `<title>`.
- **App URL**: env files' `*_URL` values that aren't API hosts, the README, a `public/` manifest. Prefer a staging or demo URL for screenshots.
- **Existing help center**: a `help.`, `support.` or `docs.` host in the README or the marketing site.
- **Ticket exports**: CSV/JSON files in a `tickets/`, `exports/` or `support/` folder.
- **Docs and code**: `docs/`, `doc/`, the app's source folder (`src/`, `app/`, `web/`), translation files (`locales/`, `i18n/`, `messages/`). When they aren't in this folder (a docs-only or marketing repo), look for the product's repositories: the README's links, `package.json` `repository`, `git remote -v`, sibling folders.
- **Targets**: a Sanity project (`sanity.config.*`, `SANITY_PROJECT_ID`), a docs framework (Docusaurus, Mintlify, Astro, Next.js `content/`).

## The questions

One `AskUserQuestion`, up to four questions, the recommended answer first, each with "Other" for a typed answer:

1. **Product**: "<name found> at <URL found>, code here" (recommended when the code is in this folder) · "<name> at <URL>, code in <owner/repo found>" (recommended when it isn't: becomes `repos`) · "No app to screenshot (docs only)". Other: type the repos, e.g. `acme/app, acme/docs`.
2. **Where do the questions come from?** "A ticket or chat export" (recommended when a file was found: name it) · "My helpdesk connector" (only when one is connected) · "Only the code and docs".
3. **Where do the articles live?** "A static help-center site" (recommended when nothing else was found: `store: markdown`, `publish.target: site`) · "Drafts straight in Sanity" (recommended when a Sanity project was found: `store: sanity`; Sanity holds every article, nothing is kept as files) · "Markdown in this repo, pushed to Sanity" (`store: markdown`, `publish.target: sanity`: the files are the source, reviewed in git) · "Markdown files for my docs site" (`store: markdown`, `publish.target: markdown`).
4. **Who reads them?** "Admins setting the product up" · "End users of the product" · "Developers (API, integrations)" · write the audience in one line.

## What setup writes

1. `help-center.config.json` in the project root, from [`help-center.config.example.json`](help-center.config.example.json): only the keys that differ from the defaults (product, identity, paths that exist, `store` and `publish.target`, Sanity project and dataset when chosen, `site.title` and `site.baseUrl` when known). Show it to the user in one line.
2. `help-kit/voice.md` from [`voice.example.md`](voice.example.md), with the audience and product filled in. The user can edit it any time; the draft skill reads it before every article. Put a `logo.png` or `logo.svg` in `help-kit/` for the site.
3. `node <skill>/scripts/setup.mjs`: adds to `.env` the variable names the config needs (`SANITY_API_TOKEN` for Sanity, a commented `CHROMIUM_PATH`), never a value, and to `.gitignore` the lines that keep secrets and personal data out of git: `.env`, `.help-center/` (redacted tickets, saved logins, Sanity copies, cloned repos), the tickets folder (raw exports), and the built site unless the user wants it in git (`--commit-site`). Tell the user where to paste the token; [`.env.example`](../../../.env.example) documents every variable.
4. `help-plan.csv` with the header (`plan.mjs init`), unless a plan already exists: then map its column names in `plan.columns` instead of renaming them. [`help-plan.example.csv`](help-plan.example.csv) shows a filled one (every status, demand from tickets and from the product). Both sheets are committed: they're the backlog. Then `help-features.csv` (`features.mjs init`; sample: [`help-features.example.csv`](help-features.example.csv)).
5. With `repos`: `node <skill>/scripts/repos.mjs sync`. A private repo needs the user's git credentials or `gh auth login`; if it fails, say so and carry on with what's local.
6. For Sanity: check `node <skill>/scripts/sanity.mjs status`. Without `SANITY_API_TOKEN` (Editor role, in `.env`), say that pulls and pushes will go through the Sanity MCP (`pull` prints the query, `push --emit` writes the document). With `store: sanity` and articles already in Sanity, run `sanity.mjs pull --all` so the plan can mark what's covered.

Then continue with what the user asked (usually Plan).

## Reset

"Reset my setup" → ask the questions again with the current values pre-filled, and rewrite the config. Never delete the plan, the articles or the kit.
