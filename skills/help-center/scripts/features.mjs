#!/usr/bin/env node
// The features sheet (paths.features, help-features.csv): what the product can do, read from its code and docs
// (local folders and the repos in the config), one row per feature with its use cases and the files it lives in.
// Plan turns use cases into articles; `sync` records which plan rows cover each feature, `gaps` lists the rest.
//
// usage:
//   features.mjs                      summary: features per area, covered or not
//   features.mjs init                 create the sheet with its header
//   features.mjs add '<json array>'   add features (or JSONL); skips a feature already in the sheet
//   features.mjs set <id> key=value   change cells
//   features.mjs sync                 fill covered_by from the plan rows and articles whose sources overlap
//   features.mjs gaps [--json]        features no article covers yet, with their use cases (plan candidates)
//   features.mjs check                ids, files that no longer exist, covered_by slugs not in the plan
//
// files: paths as in the plan's `sources` (project-relative, or owner/name:path in a cloned repo); a folder covers
// everything inside it.
import { existsSync, mkdirSync } from 'node:fs'
import { dirname, relative, sep } from 'node:path'
import { listArticles } from './articles.mjs'
import { die, loadConfig, resolveSource } from './config.mjs'
import { readCsv, writeCsv } from './csv.mjs'
import { loadPlan } from './plan.mjs'

export const FEATURE_COLUMNS = [
  'id',
  'feature',
  'area',
  'use_cases',
  'files',
  'docs',
  'covered_by',
  'notes'
]
const split = (v) =>
  String(v || '')
    .split(/[;\n]+/)
    .map((x) => x.trim())
    .filter(Boolean)
const join = (a) => [...new Set(a)].join('; ')

export function loadFeatures(cfg) {
  const path = cfg.dirs.features
  let header = [...FEATURE_COLUMNS]
  let rows = []
  let eol = '\n'
  if (existsSync(path)) ({ header, rows, eol } = readCsv(path))
  const get = (r, k) => String(r[k] ?? '').trim()
  const set = (r, k, v) => {
    if (!header.includes(k)) header.push(k)
    r[k] = v == null ? '' : String(v)
  }
  return {
    path,
    exists: existsSync(path),
    header,
    rows,
    get,
    set,
    find: (key) =>
      rows.find(
        (r) => get(r, 'id') === key || get(r, 'feature').toLowerCase() === String(key).toLowerCase()
      ),
    nextId: () =>
      `f-${String(rows.map((r) => Number((get(r, 'id').match(/(\d+)$/) || [])[1] || 0)).reduce((a, b) => Math.max(a, b), 0) + 1).padStart(3, '0')}`,
    save: () => {
      mkdirSync(dirname(path), { recursive: true })
      writeCsv(path, header, rows, eol)
    }
  }
}

/** Do two source lists touch the same files? A folder in either list covers what's inside it. */
function overlaps(cfg, a, b) {
  const A = a.map((s) => resolveSource(cfg, s))
  const B = b.map((s) => resolveSource(cfg, s))
  const within = (x, y) => x === y || x.startsWith(y + sep)
  return A.some((x) => B.some((y) => within(x, y) || within(y, x)))
}

// ---------- CLI ----------
const args = process.argv
  .slice(2)
  .filter((a, i, all) => a !== '--config' && all[i - 1] !== '--config')
const cmd = args[0] && !args[0].startsWith('--') ? args[0] : 'summary'
let cfg
try {
  cfg = loadConfig()
} catch (e) {
  die('features', e.message)
}
const F = loadFeatures(cfg)
const rel = relative(cfg.project, F.path)
const need = () => {
  if (!F.exists) die('features', `no features sheet at ${rel}: run \`features.mjs init\``)
}

if (cmd === 'init') {
  if (F.exists) die('features', `${rel} already exists`)
  F.save()
  console.log(`created ${rel} with columns: ${F.header.join(', ')}`)
} else if (cmd === 'summary') {
  need()
  const areas = new Map()
  for (const r of F.rows) {
    const k = F.get(r, 'area') || '(no area)'
    const a = areas.get(k) || { n: 0, covered: 0 }
    a.n++
    if (F.get(r, 'covered_by')) a.covered++
    areas.set(k, a)
  }
  const covered = F.rows.filter((r) => F.get(r, 'covered_by')).length
  console.log(`${rel}: ${F.rows.length} features, ${covered} covered by an article or plan row`)
  for (const [k, a] of areas) console.log(`  ${k}: ${a.covered}/${a.n} covered`)
  if (F.rows.length > covered)
    console.log('`features.mjs gaps` lists the rest with their use cases')
} else if (cmd === 'add') {
  const text = args.slice(1).join(' ').trim()
  let items
  try {
    items = text.startsWith('[')
      ? JSON.parse(text)
      : text
          .split(/\n+/)
          .filter(Boolean)
          .map((l) => JSON.parse(l))
  } catch (e) {
    die('features', `not JSON: ${e.message}`)
  }
  let added = 0
  for (const it of items) {
    if (!it.feature) {
      console.warn('skipped an item without "feature"')
      continue
    }
    if (F.find(it.feature)) {
      console.warn(`skipped "${it.feature}": already in the sheet`)
      continue
    }
    const row = {}
    F.set(row, 'id', it.id || F.nextId())
    for (const k of FEATURE_COLUMNS.slice(1))
      if (it[k] != null) F.set(row, k, Array.isArray(it[k]) ? join(it[k]) : it[k])
    for (const [k, v] of Object.entries(it)) if (!FEATURE_COLUMNS.includes(k)) F.set(row, k, v)
    F.rows.push(row)
    added++
  }
  F.save()
  console.log(`added ${added} feature(s) to ${rel} (${F.rows.length} in all)`)
} else if (cmd === 'set') {
  need()
  const r = F.find(args[1])
  if (!r) die('features', `no feature "${args[1]}"`)
  for (const kv of args.slice(2)) {
    const i = kv.indexOf('=')
    if (i < 1) die('features', `"${kv}" is not key=value`)
    F.set(r, kv.slice(0, i), kv.slice(i + 1))
  }
  F.save()
  console.log(`${F.get(r, 'id')}: ${args.slice(2).join(' ')}`)
} else if (cmd === 'sync') {
  need()
  const plan = loadPlan(cfg)
  const covers = [] // [{slug, sources}]
  if (plan.exists)
    for (const r of plan.rows)
      if (plan.get(r, 'status') !== 'to ignore')
        covers.push({ slug: plan.slugOf(r), sources: split(plan.get(r, 'sources')) })
  for (const a of listArticles(cfg))
    covers.push({ slug: a.slug, sources: [].concat(a.data.sources || []).filter(Boolean) })
  let changed = 0
  for (const r of F.rows) {
    const files = split(F.get(r, 'files'))
    if (!files.length) continue
    const found = covers.filter((c) => c.sources.length && overlaps(cfg, files, c.sources))
    const next = join([...split(F.get(r, 'covered_by')), ...found.map((c) => c.slug)])
    if (next !== F.get(r, 'covered_by')) {
      F.set(r, 'covered_by', next)
      changed++
    }
  }
  F.save()
  const left = F.rows.filter((r) => !F.get(r, 'covered_by')).length
  console.log(
    `synced ${rel}: ${changed} feature(s) changed; ${left} of ${F.rows.length} not covered yet`
  )
} else if (cmd === 'gaps') {
  need()
  const gaps = F.rows
    .filter((r) => !F.get(r, 'covered_by'))
    .map((r) => ({
      id: F.get(r, 'id'),
      feature: F.get(r, 'feature'),
      area: F.get(r, 'area'),
      use_cases: split(F.get(r, 'use_cases')),
      files: split(F.get(r, 'files'))
    }))
  if (args.includes('--json')) console.log(JSON.stringify(gaps, null, 2))
  else if (!gaps.length) console.log('every feature is covered by an article or a plan row')
  else {
    console.log(`${gaps.length} feature(s) no article covers yet:`)
    for (const g of gaps) {
      console.log(`  ${g.id}  ${g.feature}${g.area ? `  [${g.area}]` : ''}`)
      g.use_cases.forEach((u) => console.log(`      · ${u}`))
    }
    console.log(
      '\nEach use case a reader needs is a plan row (demand 0 unless conversations ask for it), with these files as its sources.'
    )
  }
} else if (cmd === 'check') {
  need()
  const problems = []
  const ids = new Set()
  const plan = loadPlan(cfg)
  const slugs = new Set([
    ...(plan.exists ? plan.rows.map((r) => plan.slugOf(r)) : []),
    ...listArticles(cfg).map((a) => a.slug)
  ])
  for (const r of F.rows) {
    const id = F.get(r, 'id')
    if (!F.get(r, 'feature')) problems.push(`${id || '(no id)'}: no feature name`)
    if (ids.has(id)) problems.push(`${id}: duplicate id`)
    ids.add(id)
    for (const f of split(F.get(r, 'files')))
      if (!existsSync(resolveSource(cfg, f)))
        problems.push(`${id}: ${f} not found (moved, removed, or a repo not synced)`)
    for (const s of split(F.get(r, 'covered_by')))
      if (!slugs.has(s)) problems.push(`${id}: covered_by "${s}" is not in the plan`)
  }
  if (problems.length) {
    console.log(`${rel}: ${problems.length} problem(s)`)
    problems.forEach((p) => console.log('  ' + p))
    process.exit(1)
  }
  console.log(`${rel}: ok (${F.rows.length} features)`)
} else die('features', `unknown command "${cmd}" (summary, init, add, set, sync, gaps, check)`)
