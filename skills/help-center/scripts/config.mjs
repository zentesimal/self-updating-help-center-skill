// Shared by every script: the project config, the .env, paths, and small helpers.
//
// The config, help-center.config.json, lives in the user's project. It's found in this order:
//   1. --config <file> on the command line, or the HELP_CENTER_CONFIG environment variable
//   2. help-center.config.json in the current folder or any folder above it
//   3. .claude/help-center.config.json in the current folder or any folder above it
// The documented example is ../references/help-center.config.example.json. Every key has a default below, so the
// file only holds what the user changed. Relative paths in it are relative to the project folder: the folder that
// holds the config (for .claude/help-center.config.json, the folder that holds .claude/).
//
// Keys come from the environment first, then <project>/.env. Nothing here prints a value.
import { existsSync, readFileSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
/** The help-center skill folder (scripts, references). */
export const skill = resolve(here, '..')
export const CONFIG_FILE = 'help-center.config.json'

export const DEFAULTS = {
  // appUrl: where screenshots are taken; helpUrl: the current help center; siteUrl: the public website, read in Plan
  // for features and the product's own words (UI steps still come from the code, docs or the live app)
  product: { name: 'My Product', appUrl: null, helpUrl: null, siteUrl: null },
  identity: {
    company: null,
    audience: 'people who set up and use the product',
    voice: 'second person, short sentences, numbered steps'
  },
  language: 'en',
  languages: ['en'],
  // where articles live: "markdown" (files in paths.articles are the articles; publish them anywhere) or "sanity"
  // (Sanity is the source of truth and drafts are written straight there; paths.articles is only a working copy)
  store: 'markdown',
  // the product's code and docs in other repositories, cloned into <work>/repos/ and read like local folders, e.g.
  // ["acme/app", {"repo": "acme/docs", "as": "docs", "branch": "main", "paths": ["content"]}]. A folder on this
  // computer works too, read in place and never cloned or changed: "../app" or {"path": "~/code/app", "code": ["src"]}
  repos: [],
  paths: {
    plan: './help-plan.csv',
    features: './help-features.csv',
    articles: './help-center',
    tickets: './tickets',
    docs: ['./docs'],
    code: ['.'],
    kit: './help-kit',
    site: './help-site',
    work: './.help-center'
  },
  // optional: rename the plan sheet's columns, e.g. {"question": "target"} when your sheet calls it "target"
  plan: { columns: {} },
  seo: { titleSuffix: '', titleLength: [50, 60], descriptionLength: [120, 160], excerptMax: 160 },
  // redactions applied before every screenshot, e.g.
  // {"host": "app.example.com", "selector": ".account-name", "text": "Demo Account"}
  screenshots: { redact: [], viewport: [1440, 900], scale: 2, ogSize: [1200, 630] },
  publish: {
    target: 'markdown',
    sanity: {
      projectId: null,
      dataset: 'production',
      apiVersion: '2024-01-01',
      // the Studio folder in this project, when it isn't found on its own (sanity-schema.mjs writes the schema there)
      studio: null,
      documentType: 'helpArticle',
      categoryType: 'helpCategory',
      fields: {
        title: 'title',
        slug: 'slug',
        language: 'language',
        excerpt: 'excerpt',
        seoTitle: 'seoTitle',
        seoDescription: 'seoDescription',
        ogImage: 'ogImage',
        category: 'category',
        order: 'order',
        publishedAt: 'publishedAt',
        body: 'body',
        faq: 'faq',
        related: 'relatedArticles'
      },
      faqItem: { type: 'faqItem', question: 'question', answer: 'answer' }
    }
  },
  site: {
    title: null,
    baseUrl: null,
    logo: null,
    colors: {
      accent: '#2f6fed',
      ink: '#16181d',
      paper: '#ffffff',
      muted: '#5d6472',
      line: '#e4e7ec',
      soft: '#f5f7fa'
    },
    dark: {
      accent: '#7aa2ff',
      ink: '#eceef2',
      paper: '#121418',
      muted: '#a2a9b6',
      line: '#2a2f38',
      soft: '#1a1d23'
    },
    font: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
    links: [],
    drafts: false
  },
  credit: true
}

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v)
/** Deep merge: objects merge, everything else (arrays included) is replaced. */
export function merge(base, over) {
  if (!isObj(over)) return over === undefined ? base : over
  const out = { ...base }
  for (const [k, v] of Object.entries(over))
    out[k] = isObj(base?.[k]) && isObj(v) ? merge(base[k], v) : v
  return out
}

/** The value after `--name` on the command line, or `d`. */
export function flag(args, name, d = null) {
  const i = args.indexOf(name)
  return i < 0 ? d : (args[i + 1] ?? d)
}

function walkUp(start, rel) {
  let d = resolve(start)
  for (;;) {
    const p = join(d, rel)
    if (existsSync(p)) return p
    const up = dirname(d)
    if (up === d) return null
    d = up
  }
}

export function findConfig(args = process.argv.slice(2)) {
  const explicit = flag(args, '--config') || process.env.HELP_CENTER_CONFIG
  if (explicit) {
    const p = resolve(explicit)
    if (!existsSync(p)) throw new Error(`config not found: ${p}`)
    return p
  }
  return walkUp(process.cwd(), CONFIG_FILE) || walkUp(process.cwd(), join('.claude', CONFIG_FILE))
}

function warnUnknown(obj, base, path = '') {
  for (const k of Object.keys(obj || {})) {
    if (k.startsWith('_') || k.startsWith('$')) continue
    if (!(k in (base || {}))) console.warn(`warning: unknown config key "${path}${k}" (ignored)`)
    else if (isObj(obj[k]) && isObj(base[k]) && !['columns', 'fields'].includes(k))
      warnUnknown(obj[k], base[k], `${path}${k}.`)
  }
}

/**
 * The merged config plus: `file` (or null), `project` (its folder, else the cwd), `at(path)` to resolve a path from
 * the project, and resolved `dirs` (plan, articles, tickets, docs[], code[], kit, site, work).
 */
export function loadConfig(args = process.argv.slice(2)) {
  const file = findConfig(args)
  let raw = {}
  if (file) {
    try {
      raw = JSON.parse(readFileSync(file, 'utf8'))
    } catch (e) {
      throw new Error(`${file} is not valid JSON: ${e.message}`)
    }
    warnUnknown(raw, DEFAULTS)
  }
  const cfg = merge(DEFAULTS, raw)
  if (!['markdown', 'sanity'].includes(cfg.store))
    throw new Error(`"store" is "${cfg.store}": use "markdown" or "sanity"`)
  if (cfg.store === 'sanity') {
    if (!cfg.publish.sanity?.projectId)
      throw new Error(
        '"store" is "sanity": set publish.sanity.projectId (and dataset) in the config'
      )
    if (raw.publish?.target && raw.publish.target !== 'sanity')
      console.warn(
        `warning: "store" is "sanity", so publish.target "${raw.publish.target}" is ignored`
      )
    cfg.publish = { ...cfg.publish, target: 'sanity' }
    // the local copy is scratch space: inside the gitignored work folder unless the user chose a folder
    if (!raw.paths?.articles)
      cfg.paths = { ...cfg.paths, articles: join(cfg.paths.work, 'articles') }
  }
  let project = file ? dirname(file) : process.cwd()
  if (file && basename(project) === '.claude') project = dirname(project)
  const at = (p) => (p ? (isAbsolute(p) ? p : resolve(project, p)) : null)
  const list = (v) => (Array.isArray(v) ? v : v ? [v] : []).map(at)
  const p = cfg.paths
  const repos = normalizeRepos(cfg.repos, at(p.work), at)
  const inRepos = (as) => repos.flatMap((r) => r[as])
  const dirs = {
    plan: at(p.plan),
    features: at(p.features),
    articles: at(p.articles),
    tickets: at(p.tickets),
    docs: [...list(p.docs), ...inRepos('docs')],
    code: [...list(p.code), ...inRepos('code')],
    kit: at(p.kit),
    site: at(p.site),
    work: at(p.work)
  }
  return { ...cfg, repos, file, project, at, dirs }
}

/**
 * repos from the config → [{repo, url, branch, dir, local, code: [abs], docs: [abs]}], one per repository.
 * An entry is "owner/name" (all of it is code), or {repo, branch, code: [paths], docs: [paths]}, or the short
 * {repo, as: "code" | "docs", paths}. Entries naming the same repo are merged.
 * A folder on this computer is {path, code, docs} (or a string starting with ".", "/" or "~"): it's read where it
 * is (`local: true`, never cloned or updated) and named `local/<folder>`, so its sources read `local/app:src/x.ts`.
 */
export function normalizeRepos(list, work, at = (p) => resolve(p)) {
  const byRepo = new Map()
  const isPath = (v) => /^(\.{1,2}([/\\]|$)|[/\\]|~([/\\]|$)|[A-Za-z]:[/\\])/.test(String(v))
  for (const r of [].concat(list || [])) {
    const o = typeof r === 'string' ? (isPath(r) ? { path: r } : { repo: r }) : { ...r }
    if (!o.path && o.repo && isPath(o.repo)) o.path = o.repo
    if (!o.repo && !o.path)
      throw new Error(
        `repos: each entry needs "repo" (owner/name or a git URL) or "path" (a local folder)`
      )
    if (o.as && !['code', 'docs'].includes(o.as))
      throw new Error(`repos: "as" is "code" or "docs" (${o.repo || o.path})`)
    let short, dir, url
    if (o.path) {
      dir = at(String(o.path).replace(/^~(?=$|[/\\])/, homedir()))
      short = `local/${basename(dir).replace(/[^\w.-]/g, '-') || 'folder'}`
      const other = byRepo.get(short)
      if (other && other.dir !== dir)
        throw new Error(
          `repos: two local folders are both named "${basename(dir)}": ${other.dir} and ${dir}`
        )
      url = null
    } else {
      short = String(o.repo)
        .replace(/\.git$/, '')
        .replace(/^.*[/:]([^/:]+\/[^/:]+)$/, '$1')
      if (!/^[\w.-]+\/[\w.-]+$/.test(short))
        throw new Error(`repos: "${o.repo}" is neither owner/name nor a git URL`)
      if (short.startsWith('local/'))
        throw new Error(
          `repos: "local/" is kept for local folders; write {"path": "${o.repo}"} instead`
        )
      dir = join(work, 'repos', short.replace('/', '__'))
      url = /:\/\/|^git@/.test(o.repo) ? o.repo : `https://github.com/${short}.git`
    }
    const cur = byRepo.get(short) || {
      repo: short,
      url,
      branch: null,
      dir,
      local: Boolean(o.path),
      code: [],
      docs: []
    }
    if (o.branch && !cur.local) cur.branch = o.branch
    const roots = (v) => {
      const paths = [].concat(v || [])
      return paths.length ? paths.map((x) => join(dir, x)) : [dir]
    }
    if (o.code || o.docs) {
      if (o.code) cur.code.push(...roots(o.code))
      if (o.docs) cur.docs.push(...roots(o.docs))
    } else cur[o.as || 'code'].push(...roots(o.paths))
    byRepo.set(short, cur)
  }
  return [...byRepo.values()]
}

/** A source as written in a plan row or front matter → an absolute path. `owner/name:path` points into a cloned repo. */
export function resolveSource(cfg, s) {
  const m = String(s).match(/^([\w.-]+\/[\w.-]+):(?!\/)(.+)$/)
  const r = m && cfg.repos?.find((x) => x.repo === m[1])
  return r ? join(r.dir, m[2]) : resolve(cfg.project, s)
}

/** The other way: an absolute path → how to write it as a source. */
export function sourceName(cfg, abs) {
  const r = cfg.repos?.find((x) => abs === x.dir || abs.startsWith(x.dir + sep))
  return r ? `${r.repo}:${relative(r.dir, abs)}` : relative(cfg.project, abs)
}

// ---------- .env ----------
export function parseEnv(text) {
  const out = {}
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line || line.startsWith('#')) continue
    const m = line.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/)
    if (!m) continue
    let v = m[2]
    const q = v[0]
    if ((q === '"' || q === "'") && v.indexOf(q, 1) > 0) v = v.slice(1, v.indexOf(q, 1))
    else v = v.replace(/\s+#.*$/, '').trim()
    out[m[1]] = v
  }
  return out
}
const envCache = new Map()
/** A variable from the environment, else from <project>/.env; undefined when neither has it. */
export function env(name, project = process.cwd()) {
  if (process.env[name]) return process.env[name]
  const path = join(project, '.env')
  if (!envCache.has(path))
    envCache.set(path, existsSync(path) ? parseEnv(readFileSync(path, 'utf8')) : {})
  return envCache.get(path)[name] || undefined
}

// ---------- small helpers ----------
export function slugify(s) {
  return String(s || '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/, '')
}
export const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
export const isDir = (p) => {
  try {
    return statSync(p).isDirectory()
  } catch {
    return false
  }
}
export function die(scriptName, msg, code = 1) {
  console.error(`${scriptName}: ${msg}`)
  process.exit(code)
}

/** Imports an npm dependency, or exits with the install command instead of a stack trace. */
export async function need(pkg) {
  try {
    return await import(pkg)
  } catch (e) {
    if (e?.code !== 'ERR_MODULE_NOT_FOUND') throw e
    console.error(`missing dependency "${pkg}": run \`npm install --prefix "${skill}"\` once`)
    process.exit(5)
  }
}

/** Launches Chromium through Playwright (installed with `npm install` in the skill folder). */
export async function launchBrowser(opts = {}, project) {
  let pw
  try {
    pw = await import('playwright')
  } catch {
    throw new Error(
      `Playwright isn't installed: run \`npm install --prefix "${skill}"\` and \`npx playwright install chromium\``
    )
  }
  const chromium = env('CHROMIUM_PATH', project)
  for (const o of chromium ? [{ executablePath: chromium }] : [{}, { channel: 'chrome' }]) {
    try {
      return await pw.chromium.launch({ ...o, ...opts })
    } catch {}
  }
  throw new Error(
    'cannot start Chrome: run `npx playwright install chromium`, install Google Chrome, or set CHROMIUM_PATH'
  )
}

// ---------- CLI: `node config.mjs` prints which config is used and the merged values ----------
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const c = loadConfig()
    if (!c.file) {
      console.log(
        'no help-center.config.json found (looked in this folder and above, and in .claude/): run Setup'
      )
      process.exit(4)
    }
    const { at, dirs, ...shown } = c
    console.log(`config: ${c.file}\nproject: ${c.project}`)
    console.log(JSON.stringify(shown, null, 2))
  } catch (e) {
    die('config', e.message)
  }
}
