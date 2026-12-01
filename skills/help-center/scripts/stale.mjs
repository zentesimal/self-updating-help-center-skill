#!/usr/bin/env node
// Refresh: which articles may be out of date, and which product changes no article covers yet.
//
// usage:
//   stale.mjs [--since <date|commit>] [--apply] [--mark] [--json]
//
// 1. Stale articles: every article lists the files it was written from (front matter `sources`: code, docs,
//    translations). When one of them changed after the article's `updated` date (git history, or the file's
//    modification time outside git), the article is listed with the change.
// 2. Uncovered changes: files under paths.code and paths.docs that changed since the last refresh (or --since)
//    and that no article cites, grouped by folder with their commit messages. Some are new features that need an
//    article; most are not. The agent decides, with the user.
// 3. Old pictures: articles whose screenshots are older than the newest change to their sources.
//
// --apply   sets "needs update" (with the reason in notes) on the stale articles' plan rows
// --mark    records now as the last refresh (in <work>/state.json), so the next run starts from here
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { listArticles } from './articles.mjs'
import { die, flag, loadConfig, resolveSource, sourceName, today } from './config.mjs'
import { loadPlan } from './plan.mjs'

const args = process.argv.slice(2)
let cfg
try {
  cfg = loadConfig(args)
} catch (e) {
  die('stale', e.message)
}
const statePath = join(cfg.dirs.work, 'state.json')
const state = existsSync(statePath) ? JSON.parse(readFileSync(statePath, 'utf8')) : {}

const git = (...a) =>
  execFileSync('git', ['-C', cfg.project, ...a], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore']
  }).trim()
let inGit = true
let gitRoot = cfg.project
try {
  gitRoot = git('rev-parse', '--show-toplevel')
} catch {
  inGit = false
}

// a cloned repo (config "repos") answers for the files inside it; the project's own git for the rest
const repoOf = (abs) => cfg.repos.find((r) => abs === r.dir || abs.startsWith(r.dir + sep))
const gitIn = (dir, ...a) =>
  execFileSync('git', ['-C', dir, ...a], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore']
  }).trim()
// repos that can't answer: a remote one not cloned yet, or a local folder that isn't there
const notCloned = cfg.repos.filter((r) =>
  r.local ? !existsSync(r.dir) : !existsSync(join(r.dir, '.git'))
)

/** The newest change to a source (a project path, or owner/name:path in a cloned repo): {date, commit, subject}. */
function lastChange(path) {
  const abs = resolveSource(cfg, path)
  if (!existsSync(abs)) {
    const r = repoOf(abs)
    // a repo that isn't cloned can't say the file is gone
    if (r && notCloned.includes(r)) return { date: null, unknown: true }
    return { date: null, missing: true }
  }
  const r = repoOf(abs)
  if (r || inGit) {
    try {
      const out = r
        ? gitIn(r.dir, 'log', '-1', '--format=%cI%x09%h%x09%s', '--', abs)
        : git('log', '-1', '--format=%cI%x09%h%x09%s', '--', abs)
      if (out) {
        const [date, commit, subject] = out.split('\t')
        return { date, commit, subject }
      }
    } catch {}
  }
  return {
    date: statSync(abs).mtime.toISOString(),
    commit: null,
    subject: 'modified (not in git history)'
  }
}

const articles = listArticles(cfg)
const plan = loadPlan(cfg)
const splitSources = (v) =>
  String(v || '')
    .split(/[;\n]+/)
    .map((x) => x.trim())
    .filter(Boolean)
const stale = []
const cited = new Set()
const missingSources = []
for (const a of articles) {
  // sources from the front matter, else from the article's plan row (a CMS copy has none in its front matter)
  let sources = [].concat(a.data.sources || []).filter(Boolean)
  const row = !sources.length && plan.exists ? plan.find(a.slug) : null
  if (row) sources = splitSources(plan.get(row.row, 'sources'))
  for (const s of sources) cited.add(resolveSource(cfg, s))
  // the article's baseline: its last commit (exact time); outside git, the end of its `updated` day
  const fmDate = a.data.updated
    ? String(a.data.updated instanceof Date ? a.data.updated.toISOString() : a.data.updated).slice(
        0,
        10
      )
    : null
  let baseline = fmDate ? `${fmDate}T23:59:59Z` : null
  // an article that lives in Sanity: the last time it was saved there
  if (a.data.sanityUpdatedAt) baseline = new Date(a.data.sanityUpdatedAt).toISOString()
  else if (inGit) {
    try {
      const c = git('log', '-1', '--format=%cI', '--', a.path)
      if (c) baseline = new Date(c).toISOString()
    } catch {}
  }
  const reasons = []
  let newest = null
  for (const s of sources) {
    const c = lastChange(s)
    if (c.unknown) continue
    if (c.missing) {
      missingSources.push(
        `${a.slug}: source ${s} no longer exists (moved or removed: the feature may have changed)`
      )
      reasons.push(`${s} was removed or moved`)
      continue
    }
    if (!newest || c.date > newest) newest = c.date
    if (baseline && new Date(c.date).toISOString() > baseline)
      reasons.push(
        `${s} changed ${c.date.slice(0, 10)}${c.commit ? ` (${c.commit} ${c.subject})` : ''}`
      )
  }
  if (!sources.length)
    stale.push({
      slug: a.slug,
      title: a.data.title,
      reasons: [],
      note: "no sources listed: Refresh can't tell when it goes stale"
    })
  else if (reasons.length) stale.push({ slug: a.slug, title: a.data.title, reasons })
  // pictures older than the newest source change
  const imgDir = join(a.dir, 'images')
  // (skipped for Sanity copies: a downloaded file's date says nothing about when the picture was taken)
  if (newest && !a.data.sanityUpdatedAt && existsSync(imgDir)) {
    const shots = readdirSync(imgDir).filter((f) => /\.(png|jpe?g|webp)$/i.test(f))
    // a picture's age: its last commit (a fresh clone resets file times), else its file time
    const oldest = shots
      .map((f) => new Date(lastChange(join(imgDir, f)).date).toISOString())
      .sort()[0]
    if (oldest && oldest < new Date(newest).toISOString()) {
      const hit = stale.find((x) => x.slug === a.slug)
      const r = `screenshots are older than the last change to their sources (retake with help-article-screenshots)`
      if (hit) hit.retake = true
      else stale.push({ slug: a.slug, title: a.data.title, reasons: [r], retake: true })
    }
  }
}

// plan rows with sources but no article on disk (e.g. the articles live in a CMS and the folder is a working
// copy): their baseline is the row's `updated` date
if (plan.exists) {
  const onDisk = new Set(articles.map((a) => a.slug))
  for (const r of plan.rows) {
    const slug = plan.slugOf(r)
    const sources = splitSources(plan.get(r, 'sources'))
    if (
      !sources.length ||
      onDisk.has(slug) ||
      ['to do', 'to ignore'].includes(plan.get(r, 'status'))
    )
      continue
    sources.forEach((s) => cited.add(resolveSource(cfg, s)))
    const day = plan.get(r, 'updated').slice(0, 10)
    const reasons = []
    for (const s of sources) {
      const c = lastChange(s)
      if (c.unknown) continue
      if (c.missing) reasons.push(`${s} was removed or moved`)
      else if (day && c.date.slice(0, 10) > day)
        reasons.push(
          `${s} changed ${c.date.slice(0, 10)}${c.commit ? ` (${c.commit} ${c.subject})` : ''}`
        )
    }
    if (!day)
      reasons.length ||
        stale.push({
          slug,
          title: plan.get(r, 'title'),
          reasons: [],
          note: 'no updated date in the plan'
        })
    if (reasons.length) stale.push({ slug, title: plan.get(r, 'title'), reasons })
  }
}

// changes no article cites: in the project's git and in each cloned repo, since the last refresh
const sinceArg = flag(args, '--since')
const since = sinceArg || state.lastRefresh?.commit || state.lastRefresh?.date || null
const uncovered = new Map()
const ignore =
  /(^|\/)(node_modules|dist|build|\.next|coverage|__tests__|test|tests)\/|\.(test|spec)\.|(^|\/)(package-lock\.json|pnpm-lock\.yaml|yarn\.lock)$|\.(png|jpe?g|gif|svg|ico|lock)$/
function changesIn(runGit, top, roots, from) {
  if (!roots.length) return
  const range =
    from && /^[0-9a-f]{6,40}$/i.test(from)
      ? [`${from}..HEAD`]
      : [`--since=${from || '30 days ago'}`]
  let log = ''
  try {
    log = runGit('log', ...range, '--name-only', '--format=@@%h%x09%s', '--', ...roots)
  } catch {}
  let cur = null
  for (const line of log.split('\n')) {
    if (line.startsWith('@@')) {
      cur = line.slice(2).replace('\t', ' ')
      continue
    }
    if (!line.trim() || !cur) continue
    const abs = join(top, line.trim())
    if (
      ignore.test(line) ||
      cited.has(abs) ||
      abs.startsWith(cfg.dirs.articles) ||
      abs.startsWith(cfg.dirs.work + sep + 'articles')
    )
      continue
    const name = sourceName(cfg, abs)
    const folder = name.split('/').slice(0, -1).join('/') || '.'
    if (!uncovered.has(folder)) uncovered.set(folder, { files: new Set(), commits: new Set() })
    uncovered.get(folder).files.add(name)
    uncovered.get(folder).commits.add(cur)
  }
}
const ownRoots = [...cfg.dirs.code, ...cfg.dirs.docs].filter((x) => existsSync(x) && !repoOf(x))
if (inGit) changesIn(git, gitRoot, ownRoots, since)
for (const r of cfg.repos) {
  if (notCloned.includes(r)) continue
  const from = sinceArg || state.repos?.[r.repo]?.commit || state.lastRefresh?.date || null
  changesIn(
    (...a) => gitIn(r.dir, ...a),
    r.dir,
    [...r.code, ...r.docs].filter((x) => existsSync(x)),
    from
  )
}

if (args.includes('--json')) {
  console.log(
    JSON.stringify(
      {
        since: since || '30 days ago',
        notCloned: notCloned.map((r) => r.repo),
        stale,
        missingSources,
        uncovered: [...uncovered].map(([folder, v]) => ({
          folder,
          files: [...v.files],
          commits: [...v.commits]
        }))
      },
      null,
      2
    )
  )
} else {
  console.log(
    `${articles.length} article(s) checked${inGit ? '' : ' (not a git repository: using file dates)'}`
  )
  const notFound = notCloned.filter((r) => r.local)
  const toClone = notCloned.filter((r) => !r.local)
  if (toClone.length)
    console.log(
      `not cloned, so not watched: ${toClone.map((r) => r.repo).join(', ')} (run repos.mjs sync)`
    )
  if (notFound.length)
    console.log(
      `local folder not found, so not watched: ${notFound.map((r) => `${r.repo} (${r.dir})`).join(', ')}`
    )
  const real = stale.filter((s) => s.reasons.length)
  console.log(
    real.length ? `\nmay be out of date (${real.length}):` : '\nno article looks out of date'
  )
  for (const s of real) {
    console.log(`  ${s.slug}  ${s.title || ''}`)
    s.reasons.forEach((r) => console.log(`    · ${r}`))
    if (s.retake && !s.reasons.some((r) => r.startsWith('screenshots')))
      console.log(
        '    · its screenshots are older than this change: retake them (help-article-screenshots)'
      )
  }
  const blind = stale.filter((s) => s.note)
  if (blind.length)
    console.log(
      `\nRefresh can't watch these (add sources to the front matter or the plan, and an updated date): ${blind.map((s) => s.slug).join(', ')}`
    )
  if (uncovered.size) {
    console.log(
      `\nchanged since ${since || '30 days ago'} and cited by no article (${uncovered.size} folders):`
    )
    for (const [folder, v] of [...uncovered]
      .sort((a, b) => b[1].files.size - a[1].files.size)
      .slice(0, 25)) {
      console.log(`  ${folder}/  (${v.files.size} files)`)
      ;[...v.commits].slice(0, 4).forEach((c) => console.log(`    · ${c}`))
    }
  } else if (inGit || cfg.repos.length)
    console.log(`\nno uncited changes since ${since || '30 days ago'}`)
}

if (args.includes('--apply')) {
  if (!plan.exists) console.warn('\n--apply: no plan sheet to update')
  else {
    let n = 0
    for (const s of stale.filter((x) => x.reasons.length)) {
      const f = plan.find(s.slug) || {
        row: plan.rows.find((r) => plan.get(r, 'title') === s.title)
      }
      if (!f?.row) continue
      if (plan.get(f.row, 'status') === 'to ignore') continue
      plan.set(f.row, 'status', 'needs update')
      plan.set(
        f.row,
        'notes',
        `${today()}: ${s.reasons[0]}${s.reasons.length > 1 ? ` (+${s.reasons.length - 1} more)` : ''}`
      )
      n++
    }
    plan.save()
    console.log(`\nmarked ${n} plan row(s) "needs update"`)
  }
}
if (args.includes('--mark')) {
  mkdirSync(cfg.dirs.work, { recursive: true })
  let commit = null
  try {
    commit = inGit ? git('rev-parse', 'HEAD') : null
  } catch {}
  writeFileSync(
    statePath,
    JSON.stringify(
      {
        ...state,
        lastRefresh: { date: new Date().toISOString(), commit },
        repos: Object.fromEntries(
          cfg.repos
            .filter((r) => !notCloned.includes(r))
            .map((r) => {
              try {
                return [r.repo, { commit: gitIn(r.dir, 'rev-parse', 'HEAD') }]
              } catch {
                return [r.repo, {}]
              }
            })
        )
      },
      null,
      2
    ) + '\n'
  )
  console.log(`recorded this refresh in ${relative(cfg.project, statePath)}`)
}
