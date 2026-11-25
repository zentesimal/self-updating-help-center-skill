# Refresh: keeping the help center true

A help center rots in two ways: the product changes under articles that stay the same, and readers start asking new questions. Refresh catches both.

## 1. Product changes

With `repos` in the config, update the clones first (`repos.mjs sync`): Refresh reads their history like the project's. With `store: sanity`, refresh the working copies first (`sanity.mjs pull --all`): each article's baseline is when it was last saved in Sanity, and its sources come from its plan row.

```bash
node <skill>/scripts/stale.mjs            # report
node <skill>/scripts/stale.mjs --json     # the same, for you to read in full
```

It reports:

- **May be out of date**: an article whose `sources` changed after the article was last committed (outside git: after its `updated` date), with the commit that changed them, or whose source file was moved or removed. Plan rows with `sources` and `updated` count too, for articles that live only in a CMS.
- **Old screenshots**: pictures older than the newest change to the article's sources.
- **Changed and cited by no article**: folders under `paths.code` and `paths.docs` changed since the last refresh (or the last 30 days, or `--since <date|commit>`), with their commit messages.
- **Can't be watched**: articles with no `sources`. Add them while you're there.

Then, with the user:

1. For each stale article, read the diff of its sources (`git log -p --since=<updated> -- <sources>`) and decide: a label or step changed (update), a screenshot changed only (retake), or nothing the reader sees (just set `updated` to today).
2. `stale.mjs --apply` marks the stale rows `needs update` with the reason in `notes`.
3. Scan the uncovered changes for new things a user can do or must know (a new setting, a new screen, a changed limit). Each one is a new plan row (`demand` 0 until someone asks), or an addition to an existing article. Most uncovered changes are internal: skip them. New features also go into the features sheet (`features.mjs add`), and `features.mjs sync` + `gaps` shows what's still uncovered.

## 2. New questions

Run Plan step 1 on the conversations since the last refresh (a new export, `tickets.mjs --since <date>`, or the helpdesk connector). For each job:

- already planned or published → add the new count to `demand` and the pattern to `evidence`; a published article whose readers still ask is a sign it's hard to find or unclear (`needs update`, with that reason);
- new → a new row.

## 3. Update and record

Work through `needs update` rows by demand: help-article-draft (update mode, pull first from a CMS), help-article-screenshots (retake what changed), help-article-seo, publish. Then:

```bash
node <skill>/scripts/plan.mjs sync
node <skill>/scripts/stale.mjs --mark      # the next refresh starts from here
```

Summarise for the user: articles updated, screenshots retaken, rows added, and what you skipped and why.

## Running it on a schedule

Refresh is a good recurring task (after each release, or monthly). In CI, `stale.mjs --json` can fail a job or open an issue when articles go stale; the writing still needs a person to review.
