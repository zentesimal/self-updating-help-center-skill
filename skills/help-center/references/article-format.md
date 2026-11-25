# Article format

One folder per article: `<paths.articles>/<slug>/index.md`, its pictures in `images/`, its shot list in `shots.json`. Markdown with YAML front matter, readable in any editor and any docs framework.

## Front matter

```yaml
---
title: Reschedule a booking # how-to shaped, one job; the page's only h1
slug: reschedule-a-booking # lowercase-hyphens of the title; changing a live one needs a redirect
category: Bookings
category_slug: bookings
order: 10 # position in its category, in tens
language: en
status: draft # draft | published
question: How do I move a booking to another time?
excerpt: Move a booking to a new date or time from Bookings, and let the app tell the client. # ≤ 160 chars
seoTitle: How to reschedule a booking in Acme Bookings (3 steps) # ~50–60 chars with seo.titleSuffix; don't add the suffix yourself
seoDescription: Reschedule a booking in three steps, keep the client's details, and send them the new time automatically. # 120–160 chars
ogImage:
  src: images/og.png # 1200×630 crop of a real screenshot (capture-screens.mjs --og)
  alt: Bookings table with the Reschedule button highlighted
faq: # 2–5 when the article answers problems
  - q: Do I have to cancel and book again?
    a: No. Rescheduling keeps the client, the service and any deposit.
related: [fix-sms-reminders-that-are-not-sent] # up to 5 slugs
sources: [src/bookings/RescheduleDialog.tsx, locales/en.json] # what Refresh watches
updated: 2026-11-25 # last checked against the sources
---
```

Quote a value that holds ": " or starts with a special character (`"…"`). Written by the scripts, leave as they are: `publishedAt`, `sanityId`, `sanityAssets`, `sanityCategoryId`, `sanityUpdatedAt`, `sanityRefs`.

## Body

1. **One sentence** with the outcome ("You can move a booking to another date or time without cancelling it.").
2. `## Steps` (or a heading named after the job) with a numbered list. One action per step, the UI label in **bold**, exactly as the app shows it.
3. A screenshot after each step that changes the screen. Until it's captured, a placeholder: `<!-- screenshot: <shot id> | what it shows -->`.
4. Callouts for what can go wrong or what to know first:
   ```markdown
   > [!NOTE] (info) > [!TIP] (success) > [!WARNING] (warning)
   > Text of the callout.
   > → https://optional.link
   ```
5. Tables (GFM) when a grid helps: plans compared, what changes and what stays.
6. Optional: `## Troubleshooting` before the FAQ when the job fails in known ways. The FAQ itself lives in the front matter, not the body.

Headings: `##` and `###` only. Links to other articles: `../<slug>/` (the site turns them into page links; Sanity keeps them as written).

## Voice

Read `help-kit/voice.md` first; it wins over this list.

- Second person, present tense, short sentences. Sound like a teammate walking someone through the screen.
- Name things as the UI does, in bold. Never a label you haven't seen in the code, a translation file or the live app.
- The reader's job, not the system: no internal service names, queues, database tables or architecture.
- No marketing ("unlock", "seamless", "powerful"); no "simply" or "just".
- Numbers and limits exactly as the product enforces them; if unsure, ask the user.
- Write in `language`. For another language, write the article natively in it (not a word-for-word translation) with the UI labels of that language's translation file.
