# Changelog

## 0.3.0 (2026-12-01)

- **Sanity setup for people without Sanity**: choosing "A website that reads from Sanity" when none is found no longer asks for a project ID. The skill signs you in, creates the project and a Studio in `studio/`, adds the help-center schema and deploys it ([sanity-setup.md](skills/help-center/references/sanity-setup.md)). With an existing project, it adds the types to your Studio.
- **`sanity-schema.mjs`**: writes the whole help-center schema into your Studio: the article, the category, the FAQ item, and the callout, quote and table blocks the articles use. It's generated from `publish.sanity` in the config, so the field names always match what `push` writes. It never touches a Studio that already has its own article type.
- **`sanity.mjs categories`**: lists the plan's categories and which ones Sanity is missing; `--create` makes them (token), `--emit` for the Sanity MCP.
- **`sanity.mjs status`** also says whether the Studio has the help types. `setup.mjs` keeps the Studio's `node_modules/` and build output out of git.

## 0.2.2 (2026-12-01)

- **Help with GitHub access**: when a repo in `repos` can't be cloned or updated, `repos.mjs` says what to do next in plain steps (install the GitHub CLI, run `gh auth login`, or check the repo name when you're already signed in), and `repos.mjs status` says whether the GitHub CLI is signed in. The README has a short "No GitHub access yet?" section.
- **Updates of repos cloned with the GitHub CLI** no longer fail when git itself has no GitHub login: the fetch borrows the CLI's login for that one command.

## 0.2.1 (2026-12-01)

- **"Skip for now"** in setup's "Where do your customers' questions come from?": start from what the product does without choosing a question source; after the plan, one line says a ticket export or a connected helpdesk re-ranks it by what customers ask.

## 0.2.0 (2026-12-01)

- **Setup comes first**: with no `help-center.config.json`, the skill asks whether to set up (recommended) or write just one article as a Markdown or HTML file, with a clear warning that without setup the article is a generic, unconfirmed draft. It never works on the bundled example instead.
- **Plainer setup questions**: "Where can I learn about your product?" (this folder, a GitHub repository, a folder on this computer, its public website), "What kind of help center do you want?" (a simple website, a website that reads from Sanity, pages for my docs site), and one follow-up only for what wasn't found. The skill works out the config keys.
- **A folder on your computer** as a product source: `"repos": [{"path": "../app"}]` is read in place (never cloned or changed), its sources are written `local/<folder>:path`, and Refresh follows its git history.
- **The public website** as a product source: `product.siteUrl`, read when planning for features and the product's own words.

## 0.1.0 (2026-11-25)

First public release.

- **`help-center` skill**: first-run setup (product, question source, target, audience) writes `help-center.config.json` and `help-kit/voice.md`; Plan builds `help-plan.csv` from ticket or chat exports, a helpdesk connector, or the product's code and docs, ranked by how many people asked; runs Write → Illustrate → Check for each row; publishes; Refresh.
- **`help-article-draft`**: writes or updates one article from its plan row, grounded in the code, translation files, docs or live app; never invents UI; updates instead of duplicating (pulls from Sanity first).
- **`help-article-screenshots`**: shot lists per article, sign-in once with a saved session, in-page redaction (account names, any text, every email and phone number), highlights, crops and the 1200×630 Open Graph picture.
- **`help-article-seo`**: a 100-point SEO/GEO score (`check-article.mjs` measures, the skill judges) with exact fixes.
- **Where articles live** (`store`): Markdown files you keep in git and publish anywhere, or `sanity`, where every draft is written straight to Sanity and the local folder is only a working copy. Pushes never overwrite an article edited in Studio after it was pulled.
- **Product repos** (`repos`): read code and docs from other repositories (GitHub or any git host, private ones through your git credentials or the GitHub CLI); `repos.mjs` clones and updates them, and Refresh follows their history.
- **Features sheet** (`help-features.csv`): each feature with its use cases and files, which articles cover it, and the gaps (`features.mjs`).
- **Setup files**: `setup.mjs` adds the variable names the config needs to `.env` (never values) and the `.gitignore` lines for secrets and personal data; `.env.example`, `help-plan.example.csv` and `help-features.example.csv` as samples.
- **Scripts**: `tickets.mjs` (CSV/JSON/JSONL exports, redaction), `plan.mjs`, `articles.mjs`, `check-article.mjs`, `capture-screens.mjs`, `build-site.mjs` (static help center with search, categories, FAQ, JSON-LD, sitemap, llms.txt, dark mode; labels in en, es, fr, de, pt), `sanity.mjs` (drafts through the API or the Sanity MCP, Portable Text both ways), `stale.mjs` (stale articles, old screenshots, uncovered changes).
- **Example**: an invented booking app with 47 invented tickets, a mock app to screenshot, its plan and three articles.
