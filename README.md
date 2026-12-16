# Self-Updating Help Center: an AI knowledge base writer for Claude Code

[![skills.sh](https://skills.sh/b/zentesimal/self-updating-help-center-skill)](https://skills.sh/zentesimal/self-updating-help-center-skill)

**Open-source Claude Code skills that plan, write and maintain your product's help center (knowledge base).** They read your support tickets to decide which articles to write first, write each one from your real product with real screenshots, check it for search and AI answers, publish it to Sanity or a static help-center site, and after every release tell you which articles went stale.

Built and used by [Zentesimal](https://zentesimal.com/?utm_source=github&utm_medium=oss&utm_campaign=self-updating-help-center-skill) for our own help center. Free and MIT-licensed.

[Quickstart](#quickstart) · [Use cases](#use-cases) · [Alternatives](#how-it-compares-with-document360-gitbook-mintlify-and-intercom) · [FAQ](#faq) · [Requirements](#requirements)

![A plan sheet built from 47 support tickets, an article with redacted screenshots, and the generated help center with search](docs/preview.png)

## Quickstart

1. **Install the skills** in Claude Code:

   ```
   /plugin marketplace add zentesimal/self-updating-help-center-skill
   /plugin install self-updating-help-center@self-updating-help-center
   ```

   Or with the [skills CLI](https://skills.sh/docs):

   ```bash
   npx skills add zentesimal/self-updating-help-center-skill
   ```

   Or copy the four folders in `skills/` into your project's `.claude/skills/` (or `~/.claude/skills/` for every project), then `npm install --prefix .claude/skills/help-center`.

2. **For screenshots** (optional), once: `npx playwright install chromium`. Node 18+ is the only other requirement. Keys are optional too: [`.env.example`](.env.example) lists them, and setup adds the names your config needs to your `.env`.

3. **Ask** in your product's repository:

   ```
   Plan our help center from tickets/export.csv
   ```

   The first time, it asks four questions: where to learn about your product (this folder, a GitHub repository, a folder on your computer or its public website), where your customers' questions come from, what kind of help center you want (a simple static website, a website that reads from Sanity, or pages for your docs site) and who reads it. It saves the answers in `help-center.config.json`, builds the plan, shows you the most-asked jobs, and writes the first article when you say so.

   No website that reads from Sanity yet? [launch-site-skill](https://github.com/zentesimal/launch-site-skill) makes you one (Next.js on your Vercel account, in your own Sanity project) with its own Studio that already has this skill's schema.

   In a hurry? Skip setup and ask for one article as a Markdown or HTML file. Without setup it can't see your customers' questions, check the names on your screens or take screenshots, so expect a generic draft.

Try it without your own data: `cd examples/acme-bookings` (an invented booking app with 47 invented tickets and a mock app to screenshot) and ask the same.

## What you get

- `help-plan.csv`: one row per article your users need, with **how many asked** and the paraphrased pattern behind it ("10 of 47: owners look for a reschedule button, then cancel and rebook"), its category, status and the source files it's written from. Open it in any spreadsheet.
- `help-features.csv`: what the product can do, read from its code and docs (in this repo or others you name): each feature with its use cases, the files it lives in, and the articles that cover it, so the gaps show even before anyone asks.
- `help-center/<slug>/index.md`: each article in Markdown with front matter (title, SEO title and description, FAQ, related articles, Open Graph picture), and its screenshots in `images/`. Or, with `"store": "sanity"`, no files to keep: every draft is written straight to Sanity, and Studio edits are never overwritten.
- `help-site/`: a static help center (search, categories, table of contents, FAQ, JSON-LD, sitemap, `llms.txt`, dark mode) for any static host. Or drafts in your Sanity project.
- On every refresh: the articles a product change made stale (with the commit), the screenshots to retake, and the changes no article covers yet.

## What it does

- **Plans from demand**: reads ticket or chat exports from any helpdesk (CSV, JSON, JSONL), strips emails, phone numbers, names, long numbers and private links before reading them, groups the questions into jobs and counts them. Also reads a connected helpdesk, or your product's routes, settings and translation files for jobs nobody asked about yet.
- **Never invents your UI**: every label and step comes from your code, your translation files, your docs or the live app; open questions come back to you instead of guesses.
- **Updates instead of duplicating**: an existing article is updated in place (pulled from Sanity first, so edits made in Studio are kept).
- **Real screenshots, redacted**: walks the article's steps in your app with Playwright (or the agent's browser tools), signs in once with a demo account, replaces the account name, blurs every email and phone number, highlights the control the step names, and crops the 1200×630 Open Graph picture.
- **SEO and GEO check**: a 100-point score for search engines and AI answer engines, with the exact fixes, applied only when you agree.
- **Publishes where you want**: a static site, Sanity (drafts; publishing is always your call), or Markdown for Docusaurus, Mintlify, Astro or Next.js.
- **Keeps itself up to date**: each article lists the files it was written from; `stale.mjs` compares them with git history and flags what changed, and finds new features no article covers.

## Use cases

- **Start a help center from support tickets:** export tickets or chats from your helpdesk and get the jobs people ask about most, counted and ranked, then the articles.
- **Write the articles behind repeated tickets:** each one from your real UI labels and steps, never invented.
- **Keep docs in step with releases:** after each release it lists the articles a code change made stale and the features no article covers.
- **Real, redacted screenshots:** taken in your app, with emails and phone numbers blurred and the right control highlighted.
- **Publish where you already are:** a static help-center site, Sanity, or Markdown for Docusaurus, Mintlify, Astro or Next.js.
- **Help articles ready for AI answers:** FAQ, JSON-LD and `llms.txt`, with a 100-point SEO/GEO check.

## How it compares with Document360, GitBook, Mintlify and Intercom

| Option                                           | What it is                                                                                                                             | Best when                                                                                                                                               |
| ------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Document360](https://document360.com)           | Hosted knowledge base platform; its Eddy AI writing agent turns a prompt, video or audio into an article with screenshots              | You want a full knowledge base platform with editor, search and chatbot                                                                                 |
| [GitBook](https://www.gitbook.com)               | Hosted docs platform with Git Sync; GitBook Agent flags content that no longer matches the product                                     | You want a hosted docs editor and site with your docs in Git                                                                                            |
| [Mintlify](https://www.mintlify.com)             | Hosted docs platform on Markdown/MDX in Git; on paid plans an agent proposes doc updates through pull requests                         | Developer docs and API references                                                                                                                       |
| [Intercom](https://www.intercom.com/help-center) | Help center inside the Intercom helpdesk; its knowledge hub feeds Fin and suggests missing content                                     | You already run support in Intercom                                                                                                                     |
| BookStack, Outline, Wiki.js                      | Self-hosted open-source wikis                                                                                                          | You want to host and write internal docs yourself                                                                                                       |
| **This repo**                                    | Claude Code skills that decide what to write from tickets and code, write with real screenshots, check SEO/GEO and flag stale articles | You want the help content written and kept current from your own tickets and code, then published as a static site, in Sanity or in your docs framework |

It writes the content; it doesn't host a help center or answer customers. Its Markdown can go into Mintlify or Docusaurus. Reviewed in December 2026 from each product's own page.

## The four skills

| Skill                      | Ask it to…                                                                   |
| -------------------------- | ---------------------------------------------------------------------------- |
| `help-center`              | plan the help center, write the next article, publish, "what's out of date?" |
| `help-article-draft`       | write or update one article                                                  |
| `help-article-screenshots` | capture or retake an article's screenshots                                   |
| `help-article-seo`         | score an article (or all of them) and fix what's missing                     |

`help-center` runs the whole flow and calls the other three in order. The scripts (`skills/help-center/scripts/`) also run from a plain terminal, so other agents and CI can use them.

### The flow

```mermaid
flowchart TD
    ASK(["Plan our help center"]) --> CFG{"help-center.config.json?"}
    CFG -- "No: set it up" --> SETUP["<b>Setup</b> (first run only)<br/>4 questions → config + help-kit/voice.md"]
    CFG -- "No: just one article" --> ONE["One Markdown or HTML file<br/>generic, steps unconfirmed"]
    CFG -- "Yes" --> PLAN
    SETUP --> PLAN["<b>Plan</b><br/>tickets + code, docs, repos, website<br/>→ help-plan.csv ranked by how many asked"]
    PLAN --> NEXT["plan.mjs next<br/>the most-asked row"]

    subgraph ARTICLE ["For each article"]
        DRAFT["<b>help-article-draft</b><br/>write or update from the real product"]
        SHOTS["<b>help-article-screenshots</b><br/>real app, redacted, Open Graph crop"]
        SEO["<b>help-article-seo</b><br/>0–100 score, fixes you approve"]
        DRAFT --> SHOTS --> SEO
    end

    NEXT --> DRAFT
    SEO --> REVIEW{"Your review"}
    REVIEW -- "next article" --> NEXT
    REVIEW -- "publish it" --> PUB["<b>Publish</b> (only when you ask)<br/>static site · Sanity draft · Markdown"]

    PUB -. "after a release or monthly" .-> REFRESH["<b>Refresh</b>: stale.mjs<br/>stale articles, old screenshots,<br/>changes no article covers"]
    REFRESH -- "needs update" --> DRAFT
    REFRESH -- "new features or questions" --> PLAN
```

With `"store": "sanity"`, each article starts with `sanity.mjs pull <slug>` and ends with `sanity.mjs push <slug>`. Screenshots are uploaded to Sanity on that push.

## Configuration

`help-center.config.json` in your project root (or `.claude/help-center.config.json`). Every key has a default; the file holds only what you change. Documented example: [`skills/help-center/references/help-center.config.example.json`](skills/help-center/references/help-center.config.example.json).

| Key                      | Default                                                                                              | What it sets                                                                                                                                                                                                                     |
| ------------------------ | ---------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `product.name`, `appUrl` | `My Product`, none                                                                                   | the product, and where screenshots are taken                                                                                                                                                                                     |
| `product.siteUrl`        | none                                                                                                 | the public website, read when planning for features and the product's own words                                                                                                                                                  |
| `identity.audience`      | people who use the product                                                                           | who the articles are written for                                                                                                                                                                                                 |
| `language`               | `en`                                                                                                 | the articles' language and the site's labels (en, es, fr, de, pt)                                                                                                                                                                |
| `paths.*`                | `./help-plan.csv`, `./help-features.csv`, `./help-center`, `./tickets`, `./docs`, `.`, `./help-site` | plan, features, articles, exports, docs, code, built site                                                                                                                                                                        |
| `repos`                  | `[]`                                                                                                 | the product's code and docs in other repositories: `"acme/app"`, or `{"repo": "acme/app", "code": ["src"], "docs": ["docs"]}`; cloned into `.help-center/repos/`. A folder on your computer: `{"path": "../app"}`, read in place |
| `plan.columns`           | `{}`                                                                                                 | your sheet's own column names (`{"question": "target"}`)                                                                                                                                                                         |
| `seo.titleSuffix`        | none                                                                                                 | what your site template appends to titles (counted, never typed)                                                                                                                                                                 |
| `screenshots.redact`     | `[]`                                                                                                 | in-page replacements before every screenshot (account name → "Demo Account")                                                                                                                                                     |
| `store`                  | `markdown`                                                                                           | where articles live: Markdown files, or `sanity` (drafts written straight there)                                                                                                                                                 |
| `publish.target`         | `markdown`                                                                                           | `site`, `sanity` or `markdown` (always `sanity` when `store` is `sanity`)                                                                                                                                                        |
| `publish.sanity`         | `helpArticle` schema                                                                                 | project, dataset, field names and the Studio folder (`studio`, found on its own when it is in the project)                                                                                                                       |
| `site.*`                 | neutral colours                                                                                      | title, base URL, logo, every colour for light and dark, font, header links                                                                                                                                                       |
| `credit`                 | `true`                                                                                               | the one-line credit in the site footer                                                                                                                                                                                           |

### Your kit

`help-kit/` in your project: `voice.md` (who reads the help center, how you sound, words you use and avoid; setup writes it from a template, and every article follows it) and `logo.svg` or `logo.png` for the site.

## Requirements

### Required

| What     | Why                        | Install / check                                                    |
| -------- | -------------------------- | ------------------------------------------------------------------ |
| Node 18+ | runs the scripts           | `node -v`                                                          |
| npm deps | Markdown, YAML, Playwright | `npm install --prefix skills/help-center` (or where you copied it) |
| Git      | Refresh reads your history | optional outside a repo: it falls back to file dates               |

Planning, writing, checking and building the site need no network and no account.

### Optional

| What                                                   | Turns on                                                     | Notes                                                                                              |
| ------------------------------------------------------ | ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| Chromium (`npx playwright install chromium`) or Chrome | screenshots, Open Graph crops                                | calls only the app URLs in your shot lists                                                         |
| A demo account in your app                             | screenshots behind a login                                   | the saved session stays in `.help-center/auth/` (gitignored)                                       |
| `SANITY_API_TOKEN` (Viewer to pull, Editor to push)    | push drafts to Sanity, pull existing ones                    | calls `<project>.api.sanity.io` and `cdn.sanity.io`; without it, use the Sanity MCP with `--emit`  |
| A helpdesk connector or MCP                            | questions straight from your helpdesk                        | instead of an export file                                                                          |
| GitHub (or any git host) repos in `repos`              | read a product whose code or docs live in other repositories | `git` clones them from the host you name; private ones use your git credentials or `gh auth login` |

No account, no telemetry. The scripts contact nothing except the app, Sanity, the repos and the pages you point them at.

## Set up (each part optional)

The first run asks what it needs and writes the config; this section is for doing it by hand, or adding a part later. You can ask in Claude Code ("connect Sanity", "read our app repo too") and the skill does these steps with you. To run a script yourself, `<hc>` below is the `skills/help-center` folder (where you copied it, or the plugin's folder).

### 1. Your `.env` and `.gitignore`

```bash
node <hc>/scripts/setup.mjs
```

- Adds the variable **names** your config needs to the project's `.env` (creates it), never a value: you paste your own. [`.env.example`](.env.example) documents each one.
- Adds to `.gitignore` what must never be committed: `.env`, `.help-center/` (redacted tickets, saved logins, Sanity copies, cloned repos), the raw ticket exports, and the built site (`--commit-site` keeps it in git).
- Commit `help-plan.csv` and `help-features.csv`: they're the backlog. Samples: [`help-plan.example.csv`](skills/help-center/references/help-plan.example.csv), [`help-features.example.csv`](skills/help-center/references/help-features.example.csv).

Safe to run again: it only adds what's missing.

### 2. Support tickets (what people ask)

1. Export conversations from your helpdesk as CSV, JSON or JSONL (Zendesk, Intercom, Crisp, Freshdesk, HubSpot, Help Scout, a chat widget…), a few months is plenty.
2. Put the file in `tickets/` (gitignored by setup: raw exports hold personal data).
3. Ask "plan our help center from tickets/export.csv", or run `node <hc>/scripts/tickets.mjs` to see what it reads.

It strips emails, phone numbers, long numbers, IBANs, tokenised links and greeting/sign-off names before anything is read, and the plan keeps only counts and paraphrases. Columns are found by name; `--map subject=Title,body=Description` when yours differ. No export? A helpdesk connector or MCP already in your session works too, and so does planning from the product alone.

### 3. Your product's code and docs elsewhere (a GitHub repo, a folder on your computer, your website)

When the help center lives in a different repo than the app (a docs or marketing repo), name the product's repos in the config:

```json
"repos": [
  "your-org/app",
  { "repo": "your-org/docs", "docs": ["content"] },
  { "repo": "git@gitlab.com:your-org/mobile.git", "branch": "main", "code": ["src", "locales"] }
]
```

```bash
node <hc>/scripts/repos.mjs sync     # clone what's missing, update the rest
node <hc>/scripts/repos.mjs          # what's cloned, branch and last commit
```

- `owner/name` means GitHub; any git URL works for other hosts. `code` and `docs` pick folders (default: the whole repo as code).
- Clones go to `.help-center/repos/` (gitignored), with full history but file contents only when read, so big repos stay small. Plan reads them for features and labels; Refresh follows their commits.
- **Private repos** use the credentials git already has (SSH key, credential helper), or the GitHub CLI: `gh auth login` once (see [No GitHub access yet?](#no-github-access-yet)). No token goes in the config or `.env`.
- Sources inside a cloned repo are written `owner/name:path` in the plan and the articles (`your-org/app:src/settings/Reminders.tsx`).
- **A folder on your computer** (a checkout you already have): `"repos": [{"path": "../app", "code": ["src"], "docs": ["docs"]}]` (or just `"../app"`, `"~/code/app"`). It's read where it is and never cloned, pulled or changed; its sources are written `local/app:path`, and Refresh follows its git history (file dates when it isn't a git repo).
- **Your public website**: `"product": {"siteUrl": "https://example.com"}`. Planning reads its home, features, pricing, docs and changelog pages for features and your own words; the steps in each article still come from the code, the docs or the live app.

Then `features.mjs` keeps `help-features.csv`, what the product can do, and `features.mjs gaps` lists the features no article covers yet.

#### No GitHub access yet?

A public repo needs nothing. For a private one, sign in to GitHub once with the GitHub CLI:

1. Install it: [cli.github.com](https://cli.github.com) (Mac: `brew install gh`, Windows: `winget install --id GitHub.cli`).
2. In a terminal, run `gh auth login` and press Enter at each question (GitHub.com, HTTPS, yes to "Authenticate Git", log in with a web browser). It shows a one-time code and opens github.com: paste the code and approve.
3. Sync again: `node <hc>/scripts/repos.mjs sync`, or ask Claude to "sync the repos".

`node <hc>/scripts/repos.mjs` (no argument) says whether you're signed in. Still "Repository not found"? Check the `owner/name`, and that your GitHub account can open the repo in the browser: GitHub says "not found" for a private repo you can't see. Already use an SSH key or another git login? That works too, no CLI needed.

### 4. Screenshots

1. Once: `npx playwright install chromium` (or set `CHROMIUM_PATH` in `.env` to an installed Chrome).
2. Set `product.appUrl` to a **staging or demo** environment, and use a demo account with invented data.
3. If the app needs a login: `node <hc>/scripts/capture-screens.mjs --login app https://app.example.com` opens a window, you sign in once, and the session is saved in `.help-center/auth/app.json` (gitignored; it holds your login, never share it). `--logout app` deletes it.
4. Redaction rules in the config replace what's specific to your account before every picture, for example:

   ```json
   "screenshots": { "redact": [{ "host": "app.example.com", "selector": ".account-name", "text": "Demo Account" }] }
   ```

   Emails and phone numbers on screen are blurred anyway.

### 5. Sanity

**Choose where articles live** (`store`):

| You want                                                     | Config                                                        |
| ------------------------------------------------------------ | ------------------------------------------------------------- |
| Sanity holds the articles; drafts are written straight there | `"store": "sanity"` (the local folder is only a working copy) |
| Markdown in git is the source, pushed to Sanity as drafts    | `"store": "markdown"`, `"publish": {"target": "sanity"}`      |

**Then:**

1. **Project and dataset** in the config:

   ```json
   "publish": { "sanity": { "projectId": "abc123xy", "dataset": "production" } }
   ```

2. **Schema.** Already have help articles? Map your field names in `publish.sanity.fields` (and `documentType`, `categoryType`, `faqItem`). Starting fresh? Ask "set up Sanity" in Claude Code: it creates the project and a Studio in `studio/`, adds the help-center types and deploys them ([sanity-setup.md](skills/help-center/references/sanity-setup.md)). By hand:

   ```bash
   npx sanity@latest login
   npx sanity@latest projects create "My Help Center" --dataset production --dataset-visibility public
   npx sanity@latest init -y --project <id> --dataset production --template clean --typescript --output-path ./studio --no-git
   node <hc>/scripts/sanity-schema.mjs        # writes studio/schemaTypes/helpCenter.ts and registers it
   cd studio && npx sanity schemas deploy
   ```

   After the plan is built, `node <hc>/scripts/sanity.mjs categories --create` creates its categories in Sanity.

3. **Access**, one of:
   - **A token**: sanity.io/manage → your project → API → Tokens → Add API token. **Viewer** is enough to pull articles; **Editor** to save drafts. Paste it as `SANITY_API_TOKEN=` in `.env`.
   - **No token**: connect the Sanity MCP in Claude Code. The scripts then print the GROQ query to run and write the document to save (`push --emit`); slower for a whole help center, but nothing to store.
4. **Check**: `node <hc>/scripts/sanity.mjs status` shows the project, whether a token is set and whether the Studio has the help types; with a token it also checks access and lists your categories.
5. **Existing articles**: `node <hc>/scripts/sanity.mjs pull --all` brings them in, so the plan marks what's already covered and nothing is written twice.

Every write is a **draft**. Publishing happens only when you ask for a given article, and a push never overwrites an article someone edited in Studio after it was pulled. Body mapping (callouts, quotes, tables, images): [publish-sanity.md](skills/help-center/references/publish-sanity.md).

### 6. The static site

```json
"publish": { "target": "site" },
"site": { "title": "Acme Help", "baseUrl": "https://help.example.com", "colors": { "accent": "#0f8b6f" } }
```

`node <hc>/scripts/build-site.mjs --open` builds `help-site/` (add `--drafts` to preview drafts). Deploy the folder to any static host: GitHub Pages, Netlify, Vercel, Cloudflare Pages, S3. With `baseUrl` set it also writes `sitemap.xml` and `llms.txt`. Put `logo.svg` or `logo.png` in `help-kit/`; `"credit": false` removes the footer credit. More: [publish-site.md](skills/help-center/references/publish-site.md).

### 7. Keeping it up to date

After a release, or monthly, ask "what's out of date?". It runs `repos.mjs sync` (when you have `repos`) and `stale.mjs`: articles whose source files changed, with the commit; screenshots to retake; changes no article covers yet. You decide what to update, and `stale.mjs --mark` records the refresh so the next one starts there. In CI, `node <hc>/scripts/stale.mjs --json` gives the same report as data.

## FAQ

**Which helpdesks does it read?**
Any helpdesk that exports tickets or chats as CSV, JSON or JSONL, or one connected to Claude as a connector or MCP.

**Is it free?**
The skills are MIT-licensed and run in Claude Code, which needs a Claude plan. Planning, writing, checking and building the site need no network and no account.

**Does it send my support tickets anywhere?**
It strips emails, phone numbers, names, long numbers and private links before reading them. The scripts contact only your app, Sanity, your repos and the pages you point them at. No telemetry.

**Can it update the articles I already have?**
Yes. Existing articles are updated in place; from Sanity, the latest version is pulled first so edits made in Studio are kept.

**Does it host the help center?**
No. It builds a static site for any host, writes drafts to Sanity, or writes Markdown for your docs framework.

## License

MIT for code and docs ([LICENSE](LICENSE)). Dependencies keep their own licences ([THIRD_PARTY.md](THIRD_PARTY.md)). The example's names, tickets and app are invented.
The Zentesimal name and logo are trademarks and aren't covered by the MIT licence.
