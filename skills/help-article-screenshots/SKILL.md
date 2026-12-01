---
name: help-article-screenshots
description: >-
  Illustrates a help-center article with real screenshots of the product: walks the article's steps in the app,
  captures one picture per step that changes the screen, redacts account names and personal data in the page
  before each picture, highlights the control the step is about, writes alt texts, and makes the 1200×630 Open
  Graph crop. Also retakes the screenshots a product change made stale. Use after a help article is drafted or
  updated, or when someone asks to screenshot, illustrate or refresh the pictures of a help article.
---

# Help article: screenshots

Part of the help-center flow (`help-center` skill, a sibling of this one); scripts in `../help-center/scripts/` (`<hc>/scripts/` below). Runs after **help-article-draft**, before **help-article-seo**. No config yet (`node <hc>/scripts/config.mjs` exits 4)? There's no app or article to screenshot: say so and offer the help-center skill's setup. Never use the bundled example instead.

**`store: sanity`** (Sanity holds the articles): `node <hc>/scripts/sanity.mjs pull <slug>` first (it downloads the current pictures), and `sanity.mjs push <slug>` at the end (it uploads only new or retaken pictures).

Never invent UI: every picture is the real product. A mock-up, a generated image or a picture from another product never replaces a screenshot.

## Workflow

```
- [ ] 1. List the placeholders (<!-- screenshot: id | what it shows -->) and the step each belongs to
- [ ] 2. Find each screen's URL, the selectors to click and to crop, from the code (not guesses)
- [ ] 3. Write <article>/shots.json
- [ ] 4. Sign in once if the app needs it (--login), with a demo account
- [ ] 5. Capture; look at every picture
- [ ] 6. Replace each placeholder with the image and its alt; set ogImage
- [ ] 7. Hand over to help-article-seo
```

### 2–3. The shot list

`<articles>/<slug>/shots.json`, one shot per placeholder (same id):

```json
{
  "shots": [
    {
      "id": "bookings-list",
      "url": "https://app.example.com/bookings",
      "login": "app",
      "wait": "text=Bookings",
      "highlight": "role=button[name='Reschedule']",
      "crop": "main"
    },
    {
      "id": "reschedule-dialog",
      "url": "https://app.example.com/bookings",
      "login": "app",
      "do": [{ "click": "role=button[name='Reschedule']" }, { "wait": "role=dialog" }],
      "crop": "role=dialog"
    }
  ]
}
```

- **crop** to the panel the step is about (`main`, a card, the dialog), not the whole window, unless the step is about finding something in the navigation.
- **highlight** the one control the step names.
- **do** steps (click, hover, fill, press, scroll, wait, goto, eval) reach states that need interaction: open a dialog, a menu, a tab.
- Selectors: Playwright's `role=button[name='…']` and `text=…` with the labels from the translation files, or stable CSS from the components. When one misses, the error lists what's on screen.
- `url` can also be a file path relative to the project (a local build or prototype).

### 4. Sign in

`node <hc>/scripts/capture-screens.mjs --login app <sign-in url> [--until /dashboard]` opens a visible browser; the user signs in (**a demo or test account**, never a real customer's workspace) and the session is saved in `.help-center/auth/` (gitignored; it holds a login, never share it). Shots with `"login": "app"` use it. If the session expires, the capture says so.

### 5. Capture

```bash
node <hc>/scripts/capture-screens.mjs <slug> --og <shot id>     # all shots, plus images/og.png from one of them
node <hc>/scripts/capture-screens.mjs <slug> --only reschedule-dialog
```

Before every picture, in the page only (nothing is saved to the app): the config's `screenshots.redact` rules (e.g. the account name → "Demo Account"), the shot list's and the shot's `redact` rules (`selector` + `text` or `blur`, or `find` + `replace` for a name anywhere), then every email and phone number on screen is blurred. Add a `find`/`replace` rule for any real person or company name still visible.

**Look at every picture** (open the PNG): the right screen, the highlight on the right control, nothing personal left, no loading spinner, no error toast, labels matching the article's bold words. Fix the shot list and retake rather than explaining a wrong picture.

Without Playwright (or when the user prefers): use the session's browser tools to walk the same steps, apply the same redactions in the page (set the text or a CSS blur through the console) before each capture, and save the PNGs to `images/<id>.png`.

### 6. Into the article

Replace each placeholder with `![<alt>](images/<id>.png)`. Alt text describes what the reader sees, in one sentence, with the label the step names ("Bookings table with the Reschedule button on the first booking highlighted"), never keywords. Set:

```yaml
ogImage:
  src: images/og.png
  alt: <one sentence, title-shaped>
```

### Retakes (Refresh)

For an article marked `needs update` because its screenshots are older than a product change: re-run the same shot list (fix selectors whose labels changed), compare old and new, and keep the article's step text in sync with the new labels. With Sanity, a changed picture is uploaded again on the next push; unchanged ones are reused.

### 7. Hand over

Tell the user what was captured (and anything you couldn't open: a feature flag, a missing permission, data that doesn't exist in the demo account), then run **help-article-seo**.
