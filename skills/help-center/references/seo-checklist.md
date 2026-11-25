# SEO / GEO checklist (100 points)

Search engines and AI answer engines (ChatGPT, Perplexity, Google's AI answers) both favour pages that answer one question clearly, in the reader's words, with structure they can quote. `check-article.mjs` scores the measurable rows; the judgement rows are yours.

| Points | Check                                                                                                       | Measured |
| ------ | ----------------------------------------------------------------------------------------------------------- | -------- |
| 15     | Unique how-to `title` for one job; `slug` matches it; `question` holds the reader's words                   | yes      |
| 15     | `seoTitle` ~50–60 characters including `seo.titleSuffix`, search intent, main phrase first, no suffix typed | yes      |
| 15     | `seoDescription` 120–160 characters, the outcome, main phrase early, no stuffing                            | yes      |
| 10     | `excerpt` useful on the index cards (≤ 160), may differ from `seoDescription`                               | yes      |
| 10     | `faq` 2–5 items when the article answers problems (full points for a linear how-to that needs none)         | yes      |
| 10     | `related` up to 5 existing slugs when the category has siblings                                             | yes      |
| 10     | Every picture exists, has alt text describing what's on screen, and matches the current UI; no placeholder  | partly   |
| 5      | `category` and `order` set                                                                                  | yes      |
| 5      | Open Graph picture 1200×630 with alt (a crop of a real screenshot, not generated art)                       | yes      |
| 5      | Reader voice: no internals, no pasted JSON-LD or schema, UI labels in bold as the app shows them            | partly   |

## The judgement part

Read the article against these before trusting the number:

- **The first sentence answers the question** in `question`. An AI engine quotes the first clear answer it finds.
- **The main phrase** (what a reader types) appears naturally in the title, the first sentence and one heading. Never a keyword list.
- **Steps match the UI today**: labels in bold exist in the code or the translation files; screenshots show the same labels.
- **One job**: if the article answers two questions, propose splitting it (and a plan row for the second).
- **Facts are checkable**: limits, plan names, prices and times match the product or the docs; anything unconfirmed is a question for the user.

## Output

Reply with `SEO/GEO score: N/100`, the failing rows, and the exact patch for each (the new front matter value or the replacement sentence). Apply them only after the user agrees. JSON-LD (TechArticle, BreadcrumbList, FAQPage) comes from the site or the CMS template, never from the article.

If a live article's slug changes, say so: the old URL needs a redirect (the CMS's redirect document, or the host's redirect rules for the static site).
