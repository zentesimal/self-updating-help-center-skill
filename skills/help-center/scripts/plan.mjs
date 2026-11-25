#!/usr/bin/env node
// The plan sheet (help-plan.csv): one row per article someone needs, with how many asked and why.
//
// usage:
//   plan.mjs                         summary: rows per status and category, the next articles by demand, what needs an update
//   plan.mjs init                    create the sheet with the standard header (when it doesn't exist)
//   plan.mjs next [n]                the next n "to do" rows, most-asked first (default 5)
//   plan.mjs show <id|slug>          one row as JSON
//   plan.mjs add '<json>' | --file rows.jsonl     append rows (skips a row whose slug or title is already there)
//   plan.mjs set <id|slug> key=value [key=value…]  change cells (e.g. status=draft)
//   plan.mjs check                   problems: duplicate slugs, unknown statuses, rows without a title or question
//   plan.mjs sync                    copy each article's status, slug and date from its front matter into the sheet,
//                                    and list articles the sheet doesn't have
//
// Columns (references/plan.md): id, status, category, category_slug, title, question, excerpt, demand, evidence,
// sources, slug, updated, notes. Extra columns are kept as they are. If your sheet names a column differently,
// map it in the config: "plan": {"columns": {"question": "target"}}.
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname, relative } from 'node:path'
import { pathToFileURL } from 'node:url'
import { listArticles } from './articles.mjs'
import { die, flag, loadConfig, slugify, today } from './config.mjs'
import { readCsv, writeCsv } from './csv.mjs'

export const COLUMNS = [
  'id',
  'status',
  'category',
  'category_slug',
  'title',
  'question',
  'excerpt',
  'demand',
  'evidence',
  'sources',
  'slug',
  'updated',
  'notes'
]
export const STATUSES = ['to do', 'draft', 'published', 'needs update', 'to ignore']

/** The sheet with accessors that honour the config's column names. */
export function loadPlan(cfg) {
  const path = cfg.dirs.plan
  const map = cfg.plan?.columns || {}
  const col = (k) => (k in map ? map[k] : k)
  let header = COLUMNS.map(col)
  let rows = []
  let eol = '\n'
  if (existsSync(path)) ({ header, rows, eol } = readCsv(path))
  const get = (r, k) => (r[col(k)] ?? '').trim()
  const set = (r, k, v) => {
    const c = col(k)
    if (!header.includes(c)) header.push(c)
    r[c] = v == null ? '' : String(v)
  }
  const slugOf = (r) => get(r, 'slug') || slugify(get(r, 'title'))
  const idOf = (r, i) => get(r, 'id') || `#${i + 2}` // a sheet without ids: the spreadsheet row number
  const find = (key) => {
    const i = rows.findIndex(
      (r, j) => idOf(r, j) === key || slugOf(r) === key || get(r, 'id') === key
    )
    return i < 0 ? null : { row: rows[i], index: i }
  }
  const save = () => {
    mkdirSync(dirname(path), { recursive: true })
    writeCsv(path, header, rows, eol)
  }
  const nextId = () => {
    const n = rows
      .map((r) => Number((get(r, 'id').match(/(\d+)$/) || [])[1] || 0))
      .reduce((a, b) => Math.max(a, b), 0)
    return `hc-${String(n + 1).padStart(3, '0')}`
  }
  return {
    path,
    exists: existsSync(path),
    get header() {
      return header
    },
    rows,
    get,
    set,
    slugOf,
    idOf,
    find,
    save,
    nextId,
    col
  }
}

const demandOf = (plan, r) => Number(String(plan.get(r, 'demand')).replace(/[^\d.]/g, '')) || 0

// ---------- CLI ----------
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv
    .slice(2)
    .filter((a, i, all) => a !== '--config' && all[i - 1] !== '--config')
  const cmd = args[0] && !args[0].startsWith('--') ? args[0] : 'summary'
  let cfg
  try {
    cfg = loadConfig()
  } catch (e) {
    die('plan', e.message)
  }
  const plan = loadPlan(cfg)
  const rel = relative(cfg.project, plan.path)
  const need = () => {
    if (!plan.exists)
      die('plan', `no plan sheet at ${rel}: run \`plan.mjs init\`, or Plan mode builds it`)
  }

  if (cmd === 'init') {
    if (plan.exists) die('plan', `${rel} already exists`)
    plan.save()
    console.log(`created ${rel} with columns: ${plan.header.join(', ')}`)
  } else if (cmd === 'summary') {
    need()
    const by = (k) =>
      plan.rows.reduce(
        (m, r) => ((m[plan.get(r, k) || '(empty)'] = (m[plan.get(r, k) || '(empty)'] || 0) + 1), m),
        {}
      )
    console.log(`${rel}: ${plan.rows.length} rows`)
    console.log(
      'status:   ' +
        Object.entries(by('status'))
          .map(([k, v]) => `${k} ${v}`)
          .join(' · ')
    )
    console.log(
      'category: ' +
        Object.entries(by('category'))
          .map(([k, v]) => `${k} ${v}`)
          .join(' · ')
    )
    const todo = plan.rows
      .filter((r) => plan.get(r, 'status') === 'to do')
      .sort((a, b) => demandOf(plan, b) - demandOf(plan, a))
    if (todo.length) {
      console.log(`\nnext to write (${todo.length} to do):`)
      todo
        .slice(0, 5)
        .forEach((r) =>
          console.log(
            `  ${plan.idOf(r, plan.rows.indexOf(r))}  ${plan.get(r, 'title')}  · demand ${plan.get(r, 'demand') || '-'}`
          )
        )
    }
    const upd = plan.rows.filter((r) => plan.get(r, 'status') === 'needs update')
    if (upd.length) {
      console.log(`\nneeds update (${upd.length}):`)
      upd.forEach((r) =>
        console.log(
          `  ${plan.idOf(r, plan.rows.indexOf(r))}  ${plan.get(r, 'title')}  · ${plan.get(r, 'notes')}`
        )
      )
    }
  } else if (cmd === 'next') {
    need()
    const n = Number(args[1]) || 5
    plan.rows
      .map((r, i) => ({ r, i }))
      .filter(({ r }) => plan.get(r, 'status') === 'to do')
      .sort((a, b) => demandOf(plan, b.r) - demandOf(plan, a.r) || a.i - b.i)
      .slice(0, n)
      .forEach(({ r, i }) =>
        console.log(
          JSON.stringify({
            id: plan.idOf(r, i),
            title: plan.get(r, 'title'),
            question: plan.get(r, 'question'),
            category: plan.get(r, 'category'),
            demand: plan.get(r, 'demand'),
            slug: plan.slugOf(r)
          })
        )
      )
  } else if (cmd === 'show') {
    need()
    const f = plan.find(args[1])
    if (!f) die('plan', `no row "${args[1]}"`)
    console.log(
      JSON.stringify({ id: plan.idOf(f.row, f.index), slug: plan.slugOf(f.row), ...f.row }, null, 2)
    )
  } else if (cmd === 'add') {
    const file = flag(args, '--file')
    const text = file ? readFileSync(file, 'utf8') : args.slice(1).join(' ')
    if (!text.trim())
      die('plan', 'usage: plan.mjs add \'{"title": "…", "question": "…"}\' | --file rows.jsonl')
    let items
    try {
      const t = text.trim()
      items = t.startsWith('[')
        ? JSON.parse(t)
        : t
            .split(/\n+/)
            .filter(Boolean)
            .map((l) => JSON.parse(l))
    } catch (e) {
      die('plan', `not JSON: ${e.message}`)
    }
    let added = 0
    for (const it of items) {
      if (!it.title) {
        console.warn('skipped a row without a title')
        continue
      }
      const slug = it.slug || slugify(it.title)
      const dupe = plan.rows.find(
        (r) =>
          plan.slugOf(r) === slug || plan.get(r, 'title').toLowerCase() === it.title.toLowerCase()
      )
      if (dupe) {
        console.warn(`skipped "${it.title}": already in the sheet as "${plan.get(dupe, 'title')}"`)
        continue
      }
      const row = {}
      const hasIds = !plan.exists || plan.header.includes(plan.col('id'))
      if (hasIds) plan.set(row, 'id', it.id || plan.nextId())
      plan.set(row, 'status', it.status || 'to do')
      for (const k of COLUMNS.filter((c) => !['id', 'status'].includes(c)))
        if (it[k] != null) plan.set(row, k, Array.isArray(it[k]) ? it[k].join('; ') : it[k])
      if (it.category && !it.category_slug && plan.header.includes(plan.col('category_slug')))
        plan.set(row, 'category_slug', slugify(it.category))
      for (const [k, v] of Object.entries(it)) if (!COLUMNS.includes(k)) row[k] = v
      plan.rows.push(row)
      added++
    }
    plan.save()
    console.log(`added ${added} row(s) to ${rel} (${plan.rows.length} in all)`)
  } else if (cmd === 'set') {
    need()
    const f = plan.find(args[1])
    if (!f) die('plan', `no row "${args[1]}"`)
    for (const kv of args.slice(2)) {
      const i = kv.indexOf('=')
      if (i < 1) die('plan', `"${kv}" is not key=value`)
      const k = kv.slice(0, i)
      const v = kv.slice(i + 1)
      if (k === 'status' && !STATUSES.includes(v))
        console.warn(`warning: "${v}" isn't one of: ${STATUSES.join(', ')}`)
      plan.set(f.row, k, v)
    }
    plan.save()
    console.log(`${plan.idOf(f.row, f.index)}: ${args.slice(2).join(' ')}`)
  } else if (cmd === 'check') {
    need()
    const problems = []
    const seen = new Map()
    plan.rows.forEach((r, i) => {
      const id = plan.idOf(r, i)
      const st = plan.get(r, 'status')
      if (!plan.get(r, 'title')) problems.push(`${id}: no title`)
      if (st && !STATUSES.includes(st))
        problems.push(`${id}: status "${st}" isn't one of: ${STATUSES.join(', ')}`)
      if (!plan.get(r, 'question') && st !== 'to ignore')
        problems.push(`${id}: no question (the words a reader would type)`)
      const s = plan.slugOf(r)
      if (s && st !== 'to ignore') {
        if (seen.has(s)) problems.push(`${id}: same slug as ${seen.get(s)} (${s})`)
        else seen.set(s, id)
      }
    })
    problems.forEach((p) => console.log('PROBLEM ' + p))
    console.log(
      problems.length
        ? `${problems.length} problem(s) in ${rel}`
        : `${rel}: ok (${plan.rows.length} rows)`
    )
    process.exit(problems.length ? 2 : 0)
  } else if (cmd === 'sync') {
    need()
    const arts = listArticles(cfg)
    let changed = 0
    const orphans = []
    for (const a of arts) {
      const f =
        plan.find(a.slug) ||
        (a.data.title && {
          row: plan.rows.find(
            (r) => plan.get(r, 'title').toLowerCase() === String(a.data.title).toLowerCase()
          )
        })
      if (!f?.row) {
        orphans.push(a.slug)
        continue
      }
      const r = f.row
      const want = {
        status:
          a.data.status === 'published'
            ? 'published'
            : plan.get(r, 'status') === 'needs update'
              ? 'needs update'
              : 'draft',
        slug: a.slug,
        updated: a.data.updated || today()
      }
      for (const [k, v] of Object.entries(want))
        if (plan.header.includes(plan.col(k)) || k === 'slug') {
          if (plan.get(r, k) !== String(v)) {
            plan.set(r, k, v)
            changed++
          }
        }
    }
    plan.save()
    console.log(`synced ${arts.length} article(s) into ${rel}: ${changed} cell(s) changed`)
    if (orphans.length)
      console.log(`articles not in the sheet (add them with plan.mjs add): ${orphans.join(', ')}`)
  } else die('plan', `unknown command "${cmd}" (summary, init, next, show, add, set, check, sync)`)
}
