---
name: help-article-draft
description: >-
  Writes or updates one help-center article from a plan row, a topic or a product change, grounded in the real
  product (UI labels from the code, translation files, docs or the live app), with steps, screenshot placeholders,
  FAQ, related articles and a full SEO pack, as Markdown with front matter. Updates the existing article when one
  covers the job instead of writing a duplicate. Use when someone asks to write, draft, update or fix a help
  article, document a feature for users, or turn a support question into an article.
---

# Help article: draft or update

Part of the help-center flow (`help-center` skill, a sibling of this one). Its scripts are in `../help-center/scripts/` (called `<hc>/scripts/` below). After this skill: **help-article-screenshots**, then **help-article-seo**. Never publish from here.

Read first: `help-kit/voice.md` (the voice wins over everything else), [`../help-center/references/article-format.md`](../help-center/references/article-format.md). No config yet (`node <hc>/scripts/config.mjs` exits 4)? Stop and follow the help-center skill's §1: the user picks setup (recommended) or one article without setup, written as a single Markdown or HTML file with its warning. Never use the bundled example instead.

## Workflow

```
- [ ] 1. Pick the job: the plan row (id, slug or "next"), or the user's topic matched to a row
- [ ] 2. Update or create? Find the existing article; pull it from the CMS first
- [ ] 3. Find the product truth: sources in code, translations, docs; the live app if needed
- [ ] 4. Write (or patch) the article, with screenshot placeholders and sources
- [ ] 5. SEO pack in the front matter; show it in the reply
- [ ] 6. Update the plan row; hand over to help-article-screenshots
```

### 1. The job

- "Write the next article" → `node <hc>/scripts/plan.mjs next 1`.
- A row id or slug → `plan.mjs show <id>`: title, question, evidence, sources.
- A topic or a feature change that isn't in the plan → add a row first (`plan.mjs add`), with demand 0 unless conversations show otherwise.

One article answers one job. If the topic holds two, write the first and add a plan row for the second.

### 2. Update, don't duplicate

- `node <hc>/scripts/articles.mjs list` and the plan: does an article cover this job (same flow, similar title)?
- With Sanity (`store: sanity`, or `publish.target: sanity`): query Sanity for the slug or similar titles, and **pull** the existing one before editing (`sanity.mjs pull <slug>`; without a token it prints the query to run with the MCP, then `--from` the saved result), so edits made in Studio are kept.
- **Update mode**: change only the steps, labels, screenshots-to-retake (turn them back into placeholders) and FAQ the change affects; keep the rest word for word. Set `updated` to today.
- **Create mode**: `node <hc>/scripts/articles.mjs new <slug> --title "…" --category "…" --question "…"`.

### 3. Product truth

Never write a label, menu path, limit or behaviour you haven't confirmed. In order:

1. The row's `sources`; else search the code for the feature: the route or page, the component that renders the screen, the **translation file** with the exact labels (in the article's language).
2. `paths.docs` and the changelog for intent, limits and plans.
3. The live app (`product.appUrl`) through browser tools, when the code isn't available or a flow depends on data.
4. Still unsure → ask the user in your reply; never guess in the article.

Record what you used in `sources` (paths relative to the project, or `owner/name:path` for a repo in `repos`, cloned under `.help-center/repos/`): Refresh watches them.

### 4. Write

Follow article-format.md: the outcome in one sentence, numbered steps with the UI labels in **bold**, a placeholder `<!-- screenshot: <id> | what it shows -->` after each step that changes the screen, callouts for warnings, a table when a grid helps, `## Troubleshooting` when the job fails in known ways. Write for `identity.audience`, in `language`. The `evidence` in the plan tells you what readers got wrong: answer that first.

No internals (services, queues, tables), no marketing, no customer names or quotes from tickets.

### 5. SEO pack

Fill the front matter and show it in the reply as a table:

| Field          | Rule                                                                                  |
| -------------- | ------------------------------------------------------------------------------------- |
| Main phrase    | what a reader types (from `question`); 3–6 related phrases in the reply, not the file |
| title          | how-to shaped, unique, main phrase in naturally                                       |
| slug           | lowercase-hyphens of the title (don't change a live one without a redirect)           |
| excerpt        | ≤ 160 characters, the outcome, for index cards                                        |
| seoTitle       | always; ~50–60 characters including `seo.titleSuffix`; never type the suffix          |
| seoDescription | always; 120–160 characters; outcome; main phrase early                                |
| ogImage.alt    | one sentence describing the picture; the screenshots skill makes the picture          |
| faq            | 2–5 Q&As when the article answers problems                                            |
| related        | up to 5 existing slugs (the next click)                                               |
| category/order | from the plan; order in tens among siblings                                           |

### 6. Hand over

**`store: sanity`** (Sanity holds the articles): save it now with `node <hc>/scripts/sanity.mjs push <slug>` (or `--emit` and the MCP, [publish-sanity.md](../help-center/references/publish-sanity.md)); the draft lives in Sanity from here on.

`node <hc>/scripts/plan.mjs set <id> status=draft slug=<slug> updated=<today>` (or `plan.mjs sync`). Tell the user the article's path, the open questions, and that **help-article-screenshots** comes next, then **help-article-seo**.
