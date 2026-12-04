# Set up Sanity (no project or no help-center schema yet)

Runs when the user chose **"A website that reads from Sanity"** in setup and the look-around found no Sanity: no `sanity.config.*` or `sanity.cli.*` in the project, and no `SANITY_PROJECT_ID` or `SANITY_STUDIO_PROJECT_ID` in its env files. Also runs later, when `sanity.mjs status` says the Studio is missing the help types, or when the user asks to "set up Sanity". Do it **before** writing `help-center.config.json`: `store: sanity` needs a project ID.

At the end there's a Sanity project, a Studio in `./studio` with the help-center types, a config that points at both, and (after Plan) the categories. Each step says what it does before it runs, in one line.

## 1. One question

**"Do you already have a Sanity project for this?"**

- **"No, create one for me (recommended)"**: "A free Sanity project, plus a Studio in a `studio/` folder where your team edits the articles. Takes about two minutes and one sign-in."
- **"Yes, use mine"**: "I add the help-center article types to it." List the projects to choose from with the Sanity MCP's `list_projects` when it's connected, or with `npx sanity@latest projects list` after the sign-in; otherwise the user types the project ID in Other.

## 2. Sign in

`npx sanity@latest whoami` shows whether the CLI is signed in. If it isn't, the user runs `! npx sanity@latest login` (it opens the browser, so Claude can't do it for them). Wait for them to say it worked.

## 3. The project and the Studio

**New project:**

```bash
npx sanity@latest projects create "<Product> Help Center" --dataset production --dataset-visibility public --json -y
```

Read the project ID from its output. If it asks for an organization: `npx sanity@latest organizations list`, ask which one when there are several, and run it again with `--organization <id>`.

A **public** dataset lets your website read _published_ articles without a token. Drafts are never public. Choose `private` only if the website will read with a token.

**The Studio** (new project, or an existing project with no Studio anywhere):

```bash
npx sanity@latest init -y --project <id> --dataset production --template clean --typescript --output-path ./studio --no-git --no-mcp --no-skills
```

- `--no-git`: the Studio is a folder of this repository, not a repository of its own.
- `--no-mcp --no-skills`: don't change the user's editor settings without asking.
- A `studio/` folder already there: use `./help-studio`.

**Existing project whose Studio lives elsewhere** (another repo, a monorepo package): ask where. For a folder on this computer, set `publish.sanity.studio` to its path. Otherwise run `sanity-schema.mjs --print`: the user adds that file to their Studio by hand (two lines to register it, printed in step 4).

## 4. Config and schema

1. Write `help-center.config.json` (setup.md, "What setup writes") with `store: sanity` and `publish.sanity.projectId` and `dataset`. Add `publish.sanity.studio` only when the Studio isn't under the project (it's found on its own up to three folders down).
2. `node <skill>/scripts/sanity-schema.mjs` writes `studio/schemaTypes/helpCenter.ts` and registers it in `schemaTypes/index.ts`. It covers the article, the category, the FAQ item, and the body blocks the scripts write: callout, quote, and table with rows and cells. It stops when the Studio already has an article type: map those field names in `publish.sanity.fields` instead (publish-sanity.md).
3. `cd studio && npx sanity schemas deploy`, so the Sanity MCP and the API know the types.
4. `node <skill>/scripts/setup.mjs`: the `.env` names and `.gitignore` lines, including the Studio's `node_modules/` and `dist/`.

## 5. Access

Ask whether they want a token. It's faster, and the scripts do every step themselves:

- **A token**: give the link `https://www.sanity.io/manage/project/<id>/api#tokens` → **Add API token**, role **Editor**, and say to paste it after `SANITY_API_TOKEN=` in `.env`. Never ask for the token in the chat, and never print it.
- **No token**: everything goes through the Sanity MCP (`pull` prints the query, `push --emit` writes the document). Check it's connected.

Then `node <skill>/scripts/sanity.mjs status`: project, token, and Studio types all reported.

## 6. Categories (after Plan)

A new project has no categories, and every article needs one. Once the plan has rows:

1. `node <skill>/scripts/sanity.mjs categories` lists the plan's categories and which are missing in Sanity.
2. Show the list and confirm with the user.
3. `categories --create` (token), or `categories --emit` and the MCP's `create_documents` then `publish_documents`.

Categories are created **published**: an article draft can only reference a published category, and an empty category shows nothing on the site.

## 7. Opening the Studio (offer in one line)

- **On this computer**: `cd studio && npm run dev`, then http://localhost:3333.
- **Online for the team**: ask for a name, then `cd studio && npx sanity deploy --url <name> -y` → `https://<name>.sanity.studio`. Invite teammates with `npx sanity users invite` or at sanity.io/manage.

The website side (pages, routes, sitemap) stays the user's. No website yet? [launch-site-skill](https://github.com/zentesimal/launch-site-skill) creates a site, in the person's own Sanity project, with its own Studio that already has the help-center types (that site's `schemaTypes/helpCenter.ts` is this skill's file, so `sanity-schema.mjs` reports it up to date): set `publish.sanity.studio` to `.` and skip step 4.2. If it fetches from the browser, its domain needs a CORS origin: `npx sanity cors add https://<site>`.
