# Setup (first run)

Runs once, when `node <skill>/scripts/config.mjs` finds no config and the user chose to set up (see the help-center skill's §1). Look around the project before asking anything, so the questions come pre-filled:

- **Product name**: `package.json` name or description, the README title, the app's `<title>`.
- **App URL**: env files' `*_URL` values that aren't API hosts, the README, a `public/` manifest. Prefer a staging or demo URL for screenshots.
- **Public website and existing help center**: the README, `package.json` `homepage`; a `help.`, `support.` or `docs.` host for the help center.
- **Ticket exports**: CSV/JSON files in a `tickets/`, `exports/` or `support/` folder.
- **Code and docs here**: `docs/`, `doc/`, the app's source folder (`src/`, `app/`, `web/`), translation files (`locales/`, `i18n/`, `messages/`).
- **Code and docs elsewhere**: the GitHub repository (`git remote -v`, `package.json` `repository`, README links) and sibling folders that look like the product (`../app`, `../web`).
- **Targets**: a Sanity project (`sanity.config.*`, `sanity.cli.*`, `SANITY_PROJECT_ID` or `SANITY_STUDIO_PROJECT_ID` in env files), a docs framework (Docusaurus, Mintlify, Astro, Next.js `content/`).

## The questions

One `AskUserQuestion`, four questions in plain words (no config names in the labels), the recommended answer first, each with "Other" for a typed answer. The descriptions say what each choice means for the user, not which key it sets.

1. **"Where can I learn about your product?"** (`multiSelect: true`: several can apply; the more, the better the articles)
   - **"This folder"**: "Your app's code or docs are here." Only when code or docs were found here.
   - **"A GitHub repository"**: "I read its code and docs (a private one needs a one-time GitHub sign-in; I'll show you how)." Name the repo found; otherwise "type owner/name in Other".
   - **"A folder on this computer"**: "Another copy of your code, read where it is and never changed." Name the sibling folder found.
   - **"Its public website"**: "I read your site for features and the words you use." Name the URL found.
2. **"Where do your customers' questions come from?"**
   - **"A file exported from my helpdesk"**: name the file found (recommended when there is one).
   - **"My connected helpdesk"**: only when a helpdesk connector or MCP is connected.
   - **"No questions yet"**: "I start from what the product does."
   - **"Skip for now"**: "I start from what the product does. Add a ticket export or connect your helpdesk any time and I'll re-rank the plan by what customers ask." Always offered, last.
3. **"What kind of help center do you want?"**
   - **"A simple website"**: "Ready-made pages you upload to any host (Netlify, Vercel, GitHub Pages). No CMS, no server." Recommended when nothing else was found.
   - **"A website that reads from Sanity"**: "Your team edits articles in Sanity Studio and your site shows them. I save every article there as a draft." Recommended when a Sanity project was found; when none was, add: "No Sanity yet? I create the project, the Studio and the article types with you."
   - **"Pages for my docs site"**: "Markdown files your Docusaurus, Mintlify, Astro or Next.js site already builds." Recommended when a docs framework was found.
4. **"Who reads it?"** "People setting the product up (admins)" · "People using it every day" · "Developers (API, integrations)" · Other: describe them in one line.

Then **one follow-up**, only for what the answers need and the look-around didn't find: the repository (`owner/name`), the folder's path, the website URL, and the app URL for screenshots (a staging or demo one; "none" means no screenshots). Never ask for what was found.

**Sanity chosen but none found**: don't ask for a project ID. Run [`sanity-setup.md`](sanity-setup.md) before writing the config: one question (create a project or use one they have), then it creates the project and a Studio, adds the help-center schema and deploys it.

### From answers to config

| Answer                           | Config                                                                                     |
| -------------------------------- | ------------------------------------------------------------------------------------------ |
| This folder                      | `paths.code` and `paths.docs`: the folders that exist                                      |
| A GitHub repository              | `repos: ["owner/name"]` (or `{"repo", "code", "docs"}` when the folders are clear)         |
| A folder on this computer        | `repos: [{"path": "../app"}]` (with `code`/`docs` when clear); read in place, never cloned |
| Its public website               | `product.siteUrl`                                                                          |
| A file exported from my helpdesk | `paths.tickets`: the folder that holds it                                                  |
| No questions yet, Skip for now   | nothing: no follow-up about questions; Plan works from the product alone                   |
| A simple website                 | `store: markdown`, `publish.target: site`, `site.title`                                    |
| A website that reads from Sanity | `store: sanity`, `publish.sanity.projectId` and `dataset`                                  |
| Pages for my docs site           | `store: markdown`, `publish.target: markdown`, `paths.articles`: its content folder        |
| Who reads it                     | `identity.audience`                                                                        |

Not in the question, for people who ask for it (in Other, or later with "change setup"): Markdown kept in git and pushed to Sanity as drafts, `store: markdown` with `publish.target: sanity`.

## What setup writes

1. `help-center.config.json` in the project root, from [`help-center.config.example.json`](help-center.config.example.json): only the keys that differ from the defaults (product, identity, paths that exist, `store` and `publish.target`, Sanity project and dataset when chosen, `site.title` and `site.baseUrl` when known). Show it to the user in one line.
2. `help-kit/voice.md` from [`voice.example.md`](voice.example.md), with the audience and product filled in. The user can edit it any time; the draft skill reads it before every article. Put a `logo.png` or `logo.svg` in `help-kit/` for the site.
3. `node <skill>/scripts/setup.mjs`: adds to `.env` the variable names the config needs (`SANITY_API_TOKEN` for Sanity, a commented `CHROMIUM_PATH`), never a value, and to `.gitignore` the lines that keep secrets and personal data out of git: `.env`, `.help-center/` (redacted tickets, saved logins, Sanity copies, cloned repos), the tickets folder (raw exports), and the built site unless the user wants it in git (`--commit-site`). Tell the user where to paste the token; [`.env.example`](../../../.env.example) documents every variable.
4. `help-plan.csv` with the header (`plan.mjs init`), unless a plan already exists: then map its column names in `plan.columns` instead of renaming them. [`help-plan.example.csv`](help-plan.example.csv) shows a filled one (every status, demand from tickets and from the product). Both sheets are committed: they're the backlog. Then `help-features.csv` (`features.mjs init`; sample: [`help-features.example.csv`](help-features.example.csv)).
5. With `repos`: `node <skill>/scripts/repos.mjs sync`. If a repo fails, carry on with what's local and pass on the script's next step in plain words, once. For someone who never signed in to GitHub, that's the README's "No GitHub access yet?": install the GitHub CLI (cli.github.com; Mac `brew install gh`, Windows `winget install --id GitHub.cli`), run `gh auth login` in their own terminal and press Enter at each question (it's interactive: don't run it for them), then say "sync the repos". Never ask for a token or put one in the config or `.env`.
6. For Sanity: check `node <skill>/scripts/sanity.mjs status`. A Studio without the help types → `sanity-schema.mjs` and `npx sanity schemas deploy` ([`sanity-setup.md`](sanity-setup.md) §4), unless the user maps their own article type in `publish.sanity.fields`. Without `SANITY_API_TOKEN` (Editor role, in `.env`), say that pulls and pushes will go through the Sanity MCP (`pull` prints the query, `push --emit` writes the document). With `store: sanity` and articles already in Sanity, run `sanity.mjs pull --all` so the plan can mark what's covered. After Plan, `sanity.mjs categories` creates the plan's categories that Sanity doesn't have yet (sanity-setup.md §6).

Then continue with what the user asked (usually Plan).

## Reset

"Reset my setup" or "change setup" → ask the questions again with the current values pre-filled, and rewrite the config. Never delete the plan, the articles or the kit.
