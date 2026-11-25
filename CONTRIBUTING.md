# Contributing

Maintained by [Zentesimal](https://zentesimal.com/?utm_source=github&utm_medium=oss&utm_campaign=self-updating-help-center-skill). Issues and pull requests are welcome; we read every one, usually within a week.

## Run it locally

```bash
npm install --prefix skills/help-center
npx playwright install chromium           # for screenshots
cd examples/acme-bookings
node ../../skills/help-center/scripts/tickets.mjs
node ../../skills/help-center/scripts/plan.mjs
node ../../skills/help-center/scripts/capture-screens.mjs reschedule-a-booking --og bookings-list
node ../../skills/help-center/scripts/check-article.mjs --all
node ../../skills/help-center/scripts/build-site.mjs --open
```

## Pull requests

- One change per PR, with a before/after (a page screenshot, a script's output) when it changes what users see.
- Keep it generic: anything specific to one product goes in the config or the kit, not the code.
- A new publishing target (Zendesk Guide, Intercom Articles, Docusaurus, …) is a new `scripts/<target>.mjs` with `pull` and `push` like `sanity.mjs`, and a `references/publish-<target>.md`. Drafts only; publishing stays the user's call.
- Never weaken redaction, and no new network calls without listing them in the README's Requirements. Nothing phones home.
- Examples use invented data only.
