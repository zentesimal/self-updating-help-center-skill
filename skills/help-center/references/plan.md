# Plan: from questions to a ranked list of articles

The plan sheet is the help center's backlog: what to write next, why, and where each article stands. It's a CSV so anyone can open it in a spreadsheet; the scripts keep its quoting and its extra columns intact.

## Columns

| Column          | What goes in it                                                                                            |
| --------------- | ---------------------------------------------------------------------------------------------------------- |
| `id`            | `hc-001`, … (`plan.mjs add` numbers them)                                                                  |
| `status`        | `to do` · `draft` · `published` · `needs update` · `to ignore`                                             |
| `category`      | the help-center section, in the reader's words (Getting started, Bookings, Billing…)                       |
| `category_slug` | lowercase-hyphens of the category (filled for you)                                                         |
| `title`         | how-to shaped, one job: "Reschedule a booking", "Fix SMS reminders that are not sent"                      |
| `question`      | the words a reader types: "How do I move a booking to another time?"                                       |
| `excerpt`       | one sentence: what the reader gets done (≤ 160 characters)                                                 |
| `demand`        | how many conversations asked this in the period you read (0 for jobs found only in the product)            |
| `evidence`      | the paraphrased pattern and its count: "10 of 47: look for a reschedule button, cancel and rebook instead" |
| `sources`       | the files the article will be written from, `;`-separated (component, route, translation file, doc)        |
| `slug`          | URL part; filled from the title when empty                                                                 |
| `updated`       | last date the article was checked against its sources                                                      |
| `notes`         | anything for the writer or reviewer; Refresh writes why a row needs an update                              |

A sheet that names columns differently keeps its names: map them in the config, e.g. `"plan": {"columns": {"question": "target", "status": "state"}}`.

## Reading the questions

- Read the redacted copy (`.help-center/tickets.redacted.jsonl`) in chunks of ~200 lines. Note each conversation's **job** (what they were trying to get done), not its wording.
- Skip what isn't a help-center job: bugs and outages (tell the user they exist, in aggregate), sales, billing disputes about one account, thank-yous.
- The words and pairs `tickets.mjs` prints are a hint for where the clusters are, not the clusters.

## Grouping (keep it simple)

1. Give each conversation one job label in plain words ("move a booking", "SMS reminders not arriving").
2. Merge labels that are the same job; split a label when two different answers would be needed.
3. Count conversations per job: that's `demand`. Ten small, specific articles beat one long one.
4. A job with several symptoms ("not sent", "sent late", "wrong sender name") is one troubleshooting article with an FAQ, unless the fixes live in different screens.

## Reading the product

- **Navigation and routes**: the app's router or pages folder gives the screens; the sidebar or menu component gives their names.
- **Translation files**: the exact labels users see, in every language.
- **Settings and forms**: each setting a user must understand is a candidate ("Choose when reminders go out").
- **Docs and changelog**: features and their limits; recent releases are the first to need articles.
- **The public website** (`product.siteUrl`): the home, features, pricing, docs and changelog pages say what the product does, for whom, and in which words. Use it for features, use cases and wording, never for steps: a feature known only from the site still gets a plan row, and its steps are checked in the code, the docs or the live app, or asked. A page you read can go in `docs` in the features sheet.

Record the files you'd write each article from in `sources`: Refresh uses them to tell when an article goes stale. A file in a cloned repo is written `owner/name:path` (`acme/app:src/staff/WorkingHours.tsx`); in a local folder from `repos`, `local/<folder>:path` (`local/app:src/staff/WorkingHours.tsx`).

## The features sheet

`help-features.csv` is the product side of the plan: one row per feature, read from the code and docs (local and in `repos`), so the help center can be checked against everything the product does, not only what people asked.

| Column       | What goes in it                                                               |
| ------------ | ----------------------------------------------------------------------------- |
| `id`         | `f-001`, … (`features.mjs add` numbers them)                                  |
| `feature`    | the feature in the reader's words ("Working hours", "Export bookings")        |
| `area`       | where it lives in the product, usually the plan's category                    |
| `use_cases`  | what a user does with it, `;`-separated ("Block a day off; Set weekly hours") |
| `files`      | where it lives, `;`-separated; a folder covers everything inside              |
| `docs`       | the doc pages that describe it                                                |
| `covered_by` | plan slugs whose `sources` overlap `files` (`features.mjs sync` fills it)     |
| `notes`      | anything else: "new in 4.2", "admin only"                                     |

```bash
node <skill>/scripts/features.mjs add '[{"feature": "Working hours", "area": "Team", "use_cases": ["Block a day off"], "files": ["acme/app:src/staff/"]}]'
node <skill>/scripts/features.mjs sync     # covered_by from the plan rows and articles
node <skill>/scripts/features.mjs gaps     # features no article covers, with their use cases
```

Each use case a reader needs from a gap becomes a plan row (`demand` 0 until someone asks), with the feature's files as `sources`. Sample: [`help-features.example.csv`](help-features.example.csv).

## Existing help center

Fetch the current help center's sitemap or index (`product.helpUrl`), or list the CMS documents. Mark covered jobs `published` with the existing slug, so the plan shows coverage and Refresh can watch them. Don't plan a second article for a covered job: plan an update to the existing one (`needs update`, with the reason in `notes`).

## Categories

5–10 categories, named after what readers do (Getting started, Bookings, Payments, Team, Integrations, Account), not after internal teams or code modules. Keep the order the reader meets them; the site follows the order of first appearance in the sheet.

## Writing rows

```bash
node <skill>/scripts/plan.mjs add '[{"title": "Reschedule a booking", "question": "How do I move a booking to another time?", "category": "Bookings", "demand": 10, "evidence": "10 of 47: …", "sources": "src/bookings/RescheduleDialog.tsx; locales/en.json"}]'
node <skill>/scripts/plan.mjs check
node <skill>/scripts/plan.mjs          # summary + the next five by demand
```

`add` skips a row whose slug or title is already there. `set <id> key=value` changes a cell. Show the user the summary and the top rows; they curate (`to ignore` for rows they don't want).
