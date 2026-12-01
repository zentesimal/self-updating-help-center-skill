# Publish to Sanity

Articles stay Markdown on disk; `sanity.mjs` converts them to Portable Text and saves them as **drafts**. Nothing goes live until the user asks to publish an article.

## Config

```json
"publish": {
  "target": "sanity",
  "sanity": {
    "projectId": "abc123xy",
    "dataset": "production",
    "documentType": "helpArticle",
    "categoryType": "helpCategory",
    "fields": { "related": "relatedArticles" },
    "faqItem": { "type": "faqItem", "question": "question", "answer": "answer" }
  }
}
```

`fields` maps each article field to your schema's field name (defaults in `scripts/config.mjs`: title, slug, language, excerpt, seoTitle, seoDescription, ogImage, category, order, publishedAt, body, faq, relatedArticles). The category is a reference to a `categoryType` document found by `slug.current`.

## Where the articles live

| `store`              | Source of truth                           | How it works                                                                                                                                                                        |
| -------------------- | ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `markdown` (default) | the Markdown files, reviewed in git       | `push` sends a file to Sanity as a draft whenever you choose                                                                                                                        |
| `sanity`             | Sanity; drafts are written straight there | the local folder (`.help-center/articles/`) is a working copy: each step `pull`s the article, edits it and `push`es it back. Nothing stays only on disk; delete the folder any time |

Either way, `push` refuses to overwrite an article that changed in Sanity after it was pulled (someone edited it in Studio): pull again, redo the change, push. `--force` overwrites on purpose. With `store: sanity` it also refuses to push a local copy over an existing Sanity article it wasn't pulled from.

## Two ways in

**With a token** (`SANITY_API_TOKEN`, Editor role, in `.env`): the script does everything.

```bash
node <skill>/scripts/sanity.mjs status                 # project reachable? categories?
node <skill>/scripts/sanity.mjs pull <slug>            # existing article → Markdown (keeps Studio edits)
node <skill>/scripts/sanity.mjs pull --all             # every article (pictures stay in Sanity; --images downloads them)
node <skill>/scripts/sanity.mjs push <slug>            # Markdown → draft; uploads new or changed pictures
node <skill>/scripts/sanity.mjs push <slug> --publish  # only when the user asked to publish this article
```

**Without a token, through the Sanity MCP**:

1. Existing article: `sanity.mjs pull <slug>` (or `pull --all`) prints the GROQ query to run; run it with the MCP's `query_documents` (perspective `raw`, so drafts come too), save the result as JSON, then `sanity.mjs pull <slug> --from result.json`.
2. `sanity.mjs push <slug> --emit` writes `.help-center/sanity/<slug>.json` and, when it needs ids, a `<slug>.refs.json` to fill: the category's `_id`, related articles' `_id`s (query them with the MCP) and an asset `_id` for each new picture (upload it with the MCP's upload tool or the `sanity` CLI). Leave a value empty to leave that item out.
3. Run it again with `--refs <slug>.refs.json`, then create or patch the draft with the MCP (`create_documents`, or `patch_documents` on `drafts.<id>`). Never `publish_documents` unless asked. With `store: sanity`, pull the article again afterwards so the working copy records the new save time.

Pictures are only uploaded again when the file changed (`sanityAssets` in the front matter records each upload and its hash).

## Body mapping

| Markdown                              | Portable Text                                                           |
| ------------------------------------- | ----------------------------------------------------------------------- |
| `##`, `###`                           | block `h2`, `h3`                                                        |
| paragraph, `**`, `*`, links           | block `normal` with `strong`, `em`, `link` mark definitions             |
| `-` / `1.` lists                      | `listItem` bullet / number with `level`                                 |
| `![alt](images/x.png)`                | `image` with `asset` reference and `alt`                                |
| `> [!NOTE]` / `[!TIP]` / `[!WARNING]` | `callout` with `tone` info / success / warning, `text`, optional `href` |
| `> text` + `— Name`                   | `quote` with `text`, `attribution`                                      |
| GFM table                             | `table` with `headerRows` and `rows[].cells[].value[]`                  |
| ` ```sanity {json}``` `               | any other object (cta, embed…) kept as is                               |

A schema without callouts, quotes or tables: keep to headings, lists, paragraphs and images, or adapt `scripts/portable-text.mjs`.

## The schema

No help-center types in your Studio yet? `node <skill>/scripts/sanity-schema.mjs` writes `schemaTypes/helpCenter.ts` into it and registers it (`--print` shows the file without writing). It's generated from this config, so the field names always match what `push` writes. It defines:

- `helpArticle`: the fields above, in a Content and an SEO tab; `body` takes blocks (h2, h3, lists, bold, italic, links), images with alt text, `callout`, `quote` and `table`.
- `helpCategory`: title, slug, language, order and an optional parent.
- `faqItem` (question, answer), `callout` (tone, text, href), `quote` (text, attribution), `table` → `row` → `cell` (rich text).

Then `npx sanity schemas deploy` in the Studio. Rename a field in `fields` and run `sanity-schema.mjs --force` to regenerate it. If your Studio already has an article type, the script won't touch it: map its names in `fields` instead. No project or Studio at all: [sanity-setup.md](sanity-setup.md).

Every article needs a category. `sanity.mjs categories` lists the plan's categories and which ones Sanity is missing. `--create` makes them (token), and `--emit` writes them for the MCP. They're created published, so article drafts can reference them.

Publishing on the website side (routes, JSON-LD, sitemap) is your site's job; this skill fills the content.
