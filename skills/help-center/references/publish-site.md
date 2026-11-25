# Publish as a static site

`build-site.mjs` turns the Markdown articles into a complete help center: plain HTML and CSS with no framework and no server, so it works on any static host and from disk.

```bash
node <skill>/scripts/build-site.mjs --drafts --open   # preview everything, drafts badged
node <skill>/scripts/build-site.mjs                   # only published articles: the folder to deploy
```

## What you get (`paths.site`, default `./help-site/`)

- `index.html`: a search box and a card per category, in the plan sheet's order.
- `category/<slug>/`: the category's articles with their excerpts.
- `<slug>/`: the article with breadcrumb, table of contents (two or more sections), FAQ, related articles, and JSON-LD (TechArticle, BreadcrumbList, FAQPage).
- `assets/`: the stylesheet, the search script and its index (search works from `file://` too).
- `sitemap.xml` and `llms.txt` when `site.baseUrl` is set.

The folder is rebuilt from scratch on every run; edit the articles, never the HTML. The script refuses to build into a folder it didn't create.

## Your look

```json
"site": {
  "title": "Acme Bookings Help",
  "baseUrl": "https://help.example.com",
  "logo": "help-kit/logo.svg",
  "colors": { "accent": "#0f8b6f", "ink": "#16181d", "paper": "#ffffff", "muted": "#5d6472", "line": "#e4e7ec", "soft": "#f5f7fa" },
  "dark": { "accent": "#4fd1b0", "ink": "#eceef2", "paper": "#121418", "muted": "#a2a9b6", "line": "#2a2f38", "soft": "#1a1d23" },
  "font": "Inter, system-ui, sans-serif",
  "links": [{ "label": "Back to app", "url": "https://app.example.com" }]
}
```

Every colour is set directly (no colour is derived from another), for light and dark. The logo is found in `help-kit/logo.*` when `site.logo` is empty. A web font named in `font` must be loaded by you (or use the system stack, the default). Labels the site writes itself follow `language` (en, es, fr, de, pt; add a language in `T` at the top of the script).

## Deploy

Any static host: GitHub Pages (push the folder to a `gh-pages` branch, or build it in an Action), Netlify or Vercel (output directory = the site folder), Cloudflare Pages, S3. Point `help.<your domain>` at it and set `site.baseUrl` to that address for the sitemap and canonical links.

## Credit

The footer has one line, "Made with Self-Updating Help Center (open source)", linking to the project. `"credit": false` removes it.
