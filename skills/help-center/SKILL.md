---
name: help-center
description: >-
  Plans, writes and keeps a product's help center up to date: finds the articles people need from support tickets,
  chat exports, the product's code and docs; tracks them in a plan sheet; writes each one with real screenshots and
  an SEO/GEO check; publishes to Sanity or a static help-center site; and on every refresh lists the articles a
  product change made stale and the changes no article covers yet. Use when someone wants to start, plan, grow,
  audit, refresh or publish a help center, knowledge base, help docs or FAQ, turn tickets into help articles, or
  asks "what should we document next?" or "which articles are out of date?", even if they don't say "skill".
---

# Help center (the whole flow)

One help center, four skills. This one runs the flow and owns the plan sheet; the article work goes to:

| Step       | Skill                      | Job                                                                    |
| ---------- | -------------------------- | ---------------------------------------------------------------------- |
| Write      | `help-article-draft`       | write or update one article from its plan row, grounded in the product |
| Illustrate | `help-article-screenshots` | capture the real screens, redact, alt texts, the Open Graph picture    |
| Check      | `help-article-seo`         | score it 0–100 for search and AI answers, propose the fixes            |

`<skill>` below is this skill's folder; the scripts are in `<skill>/scripts/` and need `npm install --prefix <skill>` once (the first command that fails without it says so). Every script finds the project's `help-center.config.json` itself; pass `--config <file>` when it lives elsewhere.

```
Setup (first run) → Plan → for each row: Write → Illustrate → Check → Publish → Refresh (every release / month)
```

### Where articles live (`store`)

- **`markdown`** (default): the files in `paths.articles/<slug>/index.md` (with `images/`) are the articles. Keep them in git; publish them to any target.
- **`sanity`**: Sanity is the source of truth and every draft is written straight there; it needs `publish.sanity` (project, dataset) and a token or the Sanity MCP. The local folder (`.help-center/articles/` by default) is only a working copy: each article step starts with `sanity.mjs pull <slug>` and ends with `sanity.mjs push <slug>`, so nothing stays only on disk and edits made in Studio are never overwritten (push refuses when the article changed in Sanity after the pull). `sanity.mjs pull --all` refreshes every copy for the plan sync, the scores and Refresh.

Ask what the user wants when it isn't clear, then do only that part: "plan my help center", "write the next article", "write <topic>", "check <article>", "publish <article>", "build the site", "what's out of date?".

## 1. Setup (first run)

Run `node <skill>/scripts/config.mjs` first. If it finds no config (exit code 4), nothing else happens until the user picks one of these, in one `AskUserQuestion`:

- **"Set it up first (recommended)"**: about two minutes, then every article is built from the real product, the customers' questions, real screenshots and an SEO check.
- **"Just one article now, as Markdown"** and **"Just one article now, as HTML"**: say plainly in their descriptions that without setup the article is a generic guess (no customer questions, no checked buttons or menu names, no screenshots, no plan), so it will be much worse and may be unusable.

Never offer the bundled example (`examples/acme-bookings`) or any other sample as the help center to work on, and never ask "which help center should I write for?": the example is for people trying the skill by hand. A folder with no product in it (this skill's own repo, an empty folder) gets the same question; setup then asks where the product is.

**Setup**: [`references/setup.md`](references/setup.md). One `AskUserQuestion` in plain words (where to learn about the product: this folder, a GitHub repository, a folder on this computer or its public website; where customers' questions come from; what kind of help center: a simple static website, a website that reads from Sanity, or pages for an existing docs site; who reads it), one follow-up only for what wasn't found, then write `help-center.config.json` and the kit (`help-kit/voice.md`); with Sanity chosen and none found, set Sanity up first ([`references/sanity-setup.md`](references/sanity-setup.md): the project, a Studio and the help-center schema), run `node <skill>/scripts/setup.mjs` (the variable names the config needs in `.env`, never values; the `.gitignore` lines for secrets and personal data), show the config in one line, and continue with what the user asked. "Write the next article" on an empty plan runs Plan first (say so in one line). Never ask again unless they say "reset setup" or a needed key is missing.

**One article without setup** (only when the user picked it):

1. The topic: the one they asked for, else ask for it in one question.
2. Write from what is really there: this folder's code and docs, and what the user typed. Every step, button or menu name you can't confirm is written as unconfirmed ("probably **Settings → Team**, unconfirmed"), never as fact.
3. One file in the current folder: `<slug>.md` (front matter as in [`references/article-format.md`](references/article-format.md)) or `<slug>.html` (one self-contained page with inline CSS, readable on a phone, no external scripts). It opens with a visible notice: "Written without setup: the steps and names on screen are unconfirmed. Set up the help center skill for an article based on your product."
4. The reply repeats the warning in one line and offers setup. Nothing else: no config, plan, `help-kit/`, `.env` or `.gitignore` changes, no screenshots, no publishing.

## 2. Plan

Goal: `help-plan.csv` with one row per job a reader needs done, ranked by how many people asked. Full method: [`references/plan.md`](references/plan.md).

1. **Questions people ask** (demand), any that exist:
   - a ticket or chat export: `node <skill>/scripts/tickets.mjs [file]` strips emails, phones, long numbers, links with tokens and names, writes `.help-center/tickets.redacted.jsonl` and prints the common words. Read the redacted file in chunks, never the raw export.
   - a helpdesk connector or MCP the session already has (Zendesk, Intercom, Crisp, Freshdesk, HubSpot…): read recent conversations through it, keeping only paraphrases and counts.
2. **What the product does** (supply): `paths.code` and `paths.docs`, plus the repositories in `repos` (`node <skill>/scripts/repos.mjs sync` clones or updates them into `.help-center/repos/` first; a local folder is read where it is and never changed), plus the public website in `product.siteUrl` (home, features, pricing, docs and changelog pages: features, use cases and the product's own words; steps and on-screen names still come from the code, docs or the live app). Read routes and navigation labels, settings screens, translation files (the exact UI words), docs and the changelog, and record each feature with its use cases and files in the features sheet (`features.mjs add`, then `features.mjs sync`). `features.mjs gaps` lists the features no plan row covers yet: each use case a reader needs becomes a row.
3. **What already exists**: the current help center (`product.helpUrl`, its sitemap, or the CMS), so rows aren't duplicated.
4. **Group** questions into jobs (one job = one article), count each group (`demand`), write `evidence` as a paraphrase with the count ("12 of 340: can't find how to move a booking"), and the `question` in the reader's words. Add jobs from step 2 nobody asked about yet with demand 0, and mark jobs already covered as `published`.
5. Write rows with `node <skill>/scripts/plan.mjs add '<json array>'` (never hand-edit the CSV in a way that breaks quoting), then `plan.mjs check` and `plan.mjs` for the summary.
6. Show the user the top of the plan (by demand) and the categories; adjust with them. They curate: rows they don't want get `to ignore`. With no question source (they answered "No questions yet" or "Skip for now" in setup), say in one line that the order comes from the product alone and that a ticket export in `paths.tickets` or a connected helpdesk re-ranks it by what customers ask.

## 3. Write, illustrate, check

For each row (`plan.mjs next` picks the most-asked): run **help-article-draft**, then **help-article-screenshots**, then **help-article-seo**, in that order, then `plan.mjs sync` so the sheet shows the article's status. Several articles in one go: finish each one before starting the next, and stop after each for the user's review unless they asked for a batch.

## 4. Publish

With `store: markdown`, publishing sends the files to the target in `publish.target`; with `store: sanity` the target is always Sanity and drafts are already there. Never publish live unless the user asks for that article in this conversation.

- **`site`**: `node <skill>/scripts/build-site.mjs [--drafts] [--open]` builds a static help center in `paths.site` (index with search, categories, articles, FAQ, JSON-LD, sitemap and llms.txt when `site.baseUrl` is set). "Publishing" an article is setting `status: published` in its front matter and rebuilding; deploying the folder is the user's step (any static host). Details: [`references/publish-site.md`](references/publish-site.md).
- **`sanity`**: a new project needs its categories first (`sanity.mjs categories`, then `--create` once the user confirms the list). `node <skill>/scripts/sanity.mjs push <slug>` saves a **draft** (with `SANITY_API_TOKEN`), or `--emit` writes the document for the Sanity MCP when there's no token. Always `pull` an article that already exists in Sanity before editing it, so Studio edits are kept. Details: [`references/publish-sanity.md`](references/publish-sanity.md).
- **`markdown`**: the files are the output (Docusaurus, Mintlify, Astro, Next.js, a GitHub wiki…). Nothing to run.

## 5. Refresh (keep it up to date)

Run after a release, monthly, or when asked "what's out of date?": [`references/refresh.md`](references/refresh.md).

1. `node <skill>/scripts/repos.mjs sync` when the config has `repos`, then `node <skill>/scripts/stale.mjs` lists: articles whose `sources` changed since the article was last updated (with the commit), screenshots older than those changes, and changed code or docs that no article cites.
2. Triage with the user: stale articles → `stale.mjs --apply` marks them `needs update` in the plan; real new features among the uncited changes → new plan rows; the rest is ignored.
3. New questions: run Plan step 1 again on the latest export (or the connector) for the period since the last refresh, and add or re-rank rows.
4. Update the `needs update` rows with help-article-draft (update mode) → screenshots (retake) → seo, then publish.
5. `stale.mjs --mark` records the refresh, so the next one starts here.

## Rules

- **Never invent UI.** Labels, menus and steps come from the code (components, routes, translation files), the docs, or the live app. If you can't confirm a step, say so in the article as a question to the user, not as fact.
- **Customer data stays out.** Tickets are read only through the redacted copy; the plan and articles hold paraphrases and counts. Screenshots use a demo account plus the redaction rules.
- **One job per article**, written for the reader in `identity.audience`, in the voice of `help-kit/voice.md`.
- **Never publish** (Sanity `--publish`, or `status: published` for the site) unless the user asks for that article.
- **Credit**: the static site's footer carries one line crediting this project; `"credit": false` in the config removes it. Articles never carry a credit.
- Paths in the config are relative to the project; write outputs only there.

## Scripts

| Script                | Does                                                                                            |
| --------------------- | ----------------------------------------------------------------------------------------------- |
| `setup.mjs`           | `.env` variable names and `.gitignore` lines (safe to re-run)                                   |
| `repos.mjs`           | clones or updates the product repos in `repos`; reads local folders in place (`status`, `sync`) |
| `features.mjs`        | the features sheet: add, sync coverage, gaps, check                                             |
| `tickets.mjs`         | reads CSV/JSON/JSONL exports, redacts personal data, common words                               |
| `plan.mjs`            | the plan sheet: summary, next, add, set, check, sync, show, init                                |
| `articles.mjs`        | list, scaffold (`new`), show articles                                                           |
| `check-article.mjs`   | the measurable part of the SEO/GEO score                                                        |
| `capture-screens.mjs` | screenshots from `shots.json`, with login sessions and redaction                                |
| `build-site.mjs`      | the static help-center site                                                                     |
| `sanity.mjs`          | `status`, `categories`, `pull` (`--all`), `push` (draft), `--emit` for the MCP                  |
| `sanity-schema.mjs`   | writes the help-center schema into the Studio, from the config's field names                    |
| `stale.mjs`           | Refresh: stale articles, old screenshots, uncovered changes                                     |
