---
name: help-article-seo
description: >-
  Scores a help-center article 0–100 for search engines and AI answer engines (SEO/GEO) before it's published:
  title, slug, SEO title and description, excerpt, FAQ, related articles, picture alts, Open Graph image, voice,
  and whether the first sentence answers the reader's question; then proposes the exact fixes and applies them
  when the user agrees. Use before publishing a help article, or when someone asks to check, score, review, audit
  or improve help articles for SEO, GEO or AI search, one article or the whole help center.
---

# Help article: SEO / GEO check

Part of the help-center flow (`help-center` skill, a sibling of this one); scripts in `../help-center/scripts/` (`<hc>/scripts/` below). Runs after **help-article-screenshots**, before publishing. The checklist: [`../help-center/references/seo-checklist.md`](../help-center/references/seo-checklist.md). No config yet (`node <hc>/scripts/config.mjs` exits 4)? `check-article.mjs` needs setup: say so and offer the help-center skill's setup. A one-off file written without setup can only be read against the checklist by hand. Never use the bundled example instead.

**`store: sanity`** (Sanity holds the articles): `node <hc>/scripts/sanity.mjs pull <slug>` before measuring, so you score what's in Sanity (`pull --all` before `--all`), and `sanity.mjs push <slug>` after applying the patches.

## Workflow

```
- [ ] 1. Measure: node <hc>/scripts/check-article.mjs <slug>   (or --all for the whole help center)
- [ ] 2. Judge: first sentence, main phrase, steps vs UI, one job, checkable facts
- [ ] 3. Reply: "SEO/GEO score: N/100", the failing rows, the exact patch for each
- [ ] 4. Apply the patches the user agrees to; re-run step 1
- [ ] 5. Publish only if the user asks
```

1. `check-article.mjs` scores the measurable rows (lengths with `seo.titleSuffix`, slug, FAQ, related slugs that exist, pictures with alt and no placeholder left, category and order, Open Graph picture, internal words).
2. The judgement rows are yours (seo-checklist.md › The judgement part). Lower the score when they fail and say why.
3. Each fix is concrete: the new `seoTitle` with its length, the rewritten first sentence, the FAQ items to add, the slugs to link. Never a vague "improve the description".
4. Apply only what the user accepts, in the article's front matter or body. With Sanity, `sanity.mjs push <slug>` (draft) afterwards; the static site rebuilds from the files.
5. Publishing is the user's call, per article: then `sanity.mjs push <slug> --publish`, or `status: published` and `build-site.mjs`. If the slug of a live article changed, the old URL needs a redirect: say where (the CMS's redirect document, or the host's redirect rules).

For the whole help center: `check-article.mjs --all` lists every article, lowest first; offer to fix the lowest five, one at a time.
