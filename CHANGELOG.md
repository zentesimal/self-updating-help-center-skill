# Changelog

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
