#!/usr/bin/env node
// Sanity target: push a Markdown article as a draft, or pull an existing Sanity article into Markdown first (so
// edits made in Studio are kept). Never publishes unless --publish is passed, and the skill only passes it when the
// user asked to publish that article.
//
// usage:
//   sanity.mjs status                                     can the script reach Sanity (project, dataset, token)?
//                                                         is there a local Studio, and does it have the help types?
//   sanity.mjs categories [--create | --emit]             the plan's categories and which are missing in Sanity;
//                                                         --create makes the missing ones (token), --emit writes
//                                                         them for the Sanity MCP. Categories are created published:
//                                                         an article draft can only reference a published category
//   sanity.mjs pull <slug> [--from doc.json] [--no-images] [--category-slug s]
//                                                         Sanity → <articles>/<slug>/index.md (+ images/)
//   sanity.mjs pull --all [--from docs.json] [--images]   every article (pictures stay in Sanity unless --images);
//                                                         without a token it prints the query for the Sanity MCP
//   sanity.mjs push <slug> [--publish] [--force]          Markdown → a draft in Sanity (token needed); refuses when
//                                                         the article changed in Sanity after the pull (--force)
//   sanity.mjs push <slug> --emit [--refs refs.json] [--out doc.json]
//                                                         no token: write the document as JSON for the Sanity MCP
//                                                         (create_documents / patch_documents). It lists the ids
//                                                         it needs (category, related articles, uploaded pictures);
//                                                         put them in refs.json and run it again with --refs.
//
// Token: SANITY_API_TOKEN (Editor role) in the environment or the project's .env. Project and dataset:
// publish.sanity.projectId / dataset in the config. Field names follow publish.sanity.fields, so another schema
// works by renaming them (references/publish-sanity.md).
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { extname, join, relative, resolve } from 'node:path'
import { articlePath, imagesIn, listArticles, readArticle, writeArticle } from './articles.mjs'
import { die, env, flag, isDir, loadConfig, slugify, today } from './config.mjs'
import { loadPlan } from './plan.mjs'
import { key, toMarkdown, toPortableText } from './portable-text.mjs'
import { findStudio, studioTypes } from './sanity-schema.mjs'

const args = process.argv.slice(2)
const cmd = args[0]
let cfg
try {
  cfg = loadConfig(args)
} catch (e) {
  die('sanity', e.message)
}
const S = cfg.publish.sanity || {}
const F = S.fields
const token = env('SANITY_API_TOKEN', cfg.project)
const api = (path) => `https://${S.projectId}.api.sanity.io/v${S.apiVersion}${path}`

async function call(path, init = {}) {
  const r = await fetch(api(path), {
    ...init,
    headers: { Authorization: `Bearer ${token}`, ...(init.headers || {}) }
  })
  const text = await r.text()
  let body
  try {
    body = JSON.parse(text)
  } catch {
    body = { message: text.slice(0, 200) }
  }
  if (!r.ok) {
    const hint =
      r.status === 401
        ? ' (the token was rejected)'
        : r.status === 403
          ? ' (the token needs the Editor role on this project)'
          : ''
    throw new Error(
      `Sanity ${r.status}${hint}: ${body.error?.description || body.message || body.error || ''}`
    )
  }
  return body
}
const query = async (q, params = {}) => {
  const qs = new URLSearchParams({ query: q, perspective: 'raw' })
  for (const [k, v] of Object.entries(params)) qs.set(`$${k}`, JSON.stringify(v))
  return (await call(`/data/query/${S.dataset}?${qs}`)).result
}
const mutate = (mutations) =>
  call(`/data/mutate/${S.dataset}?returnIds=true`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mutations })
  })

const needProject = () => {
  if (!S.projectId) die('sanity', 'set publish.sanity.projectId (and dataset) in the config')
}
const needToken = (what) => {
  if (!token)
    die(
      'sanity',
      `${what} needs SANITY_API_TOKEN (Editor role) in the environment or .env; without one, use --emit and the Sanity MCP`
    )
}
const hashOf = (file) => createHash('sha1').update(readFileSync(file)).digest('hex').slice(0, 12)
// sanityAssets in the front matter: {"images/01.png": {"ref": "image-…", "hash": "<sha1 of the file>"}}, so a
// picture is uploaded again only when the file changed (a retaken screenshot)
const assetEntry = (v) => (typeof v === 'string' ? { ref: v } : v || {})
const baseId = (id) => String(id || '').replace(/^drafts\./, '')
const cdnUrl = (ref) => {
  const m = String(ref).match(/^image-([a-f0-9]+)-(\d+x\d+)-(\w+)$/)
  return m
    ? `https://cdn.sanity.io/images/${S.projectId}/${S.dataset}/${m[1]}-${m[2]}.${m[3]}`
    : null
}

// ---------- status ----------
if (cmd === 'status') {
  needProject()
  console.log(
    `project ${S.projectId} · dataset ${S.dataset} · type ${S.documentType} · token ${token ? 'set' : 'missing (use --emit with the Sanity MCP)'}`
  )
  const studio = findStudio(cfg)
  if (!studio)
    console.log(
      `studio: none found in this project (fine if your Studio lives elsewhere; to create one, see references/sanity-setup.md)`
    )
  else {
    const types = studioTypes(studio)
    const missing = [S.documentType, S.categoryType].filter((t) => !types[t])
    console.log(
      `studio: ${relative(cfg.project, studio) || '.'} · ${missing.length ? `missing type(s) ${missing.join(', ')}: run \`sanity-schema.mjs\`, then \`npx sanity schemas deploy\` in the Studio` : `has ${S.documentType} and ${S.categoryType}`}`
    )
  }
  if (token) {
    try {
      const n = await query(`count(*[_type == $t])`, { t: S.documentType })
      const c = await query(`*[_type == $t]{title, "slug": slug.current}`, { t: S.categoryType })
      console.log(
        `reachable: ${n} ${S.documentType} document(s); categories: ${c.map((x) => x.slug).join(', ') || 'none'}`
      )
    } catch (e) {
      die('sanity', e.message)
    }
  }
  process.exit(0)
}

// ---------- categories ----------
if (cmd === 'categories') {
  needProject()
  const plan = loadPlan(cfg)
  if (!plan.exists || !plan.rows.length)
    die('sanity', `no plan rows in ${relative(cfg.project, plan.path)}: run Plan first`)
  // one category per slug, in the order the plan first uses it
  const cats = new Map()
  for (const r of plan.rows) {
    if (plan.get(r, 'status') === 'to ignore') continue
    const title = plan.get(r, 'category')
    const slug = plan.get(r, 'category_slug') || slugify(title)
    if (title && slug && !cats.has(slug))
      cats.set(slug, { title, slug, order: (cats.size + 1) * 10 })
  }
  if (!cats.size) die('sanity', 'the plan has no categories yet: fill the category column first')
  const emit = args.includes('--emit')
  const create = args.includes('--create')
  if (create && !emit) needToken('categories --create')
  const groq = `*[_type == "${S.categoryType}"]{_id, title, "slug": slug.current}`
  let have = null
  if (token) have = new Set((await query(groq)).map((c) => c.slug))
  else if (flag(args, '--from')) have = new Set(readDocs(flag(args, '--from')).map((c) => c.slug))
  const missing = [...cats.values()].filter((c) => !have?.has(c.slug))
  for (const c of cats.values())
    console.log(
      `${have ? (have.has(c.slug) ? '  in Sanity ' : '  missing   ') : '  '}${c.title} (${c.slug})`
    )
  if (!have)
    console.log(
      `\nno SANITY_API_TOKEN: to see which exist, run this with the Sanity MCP (query_documents, project ${S.projectId}, dataset ${S.dataset}), save the result as JSON and run again with --from <file>:\n\n${groq}`
    )
  if (have && !missing.length) {
    console.log('every category in the plan is in Sanity')
    process.exit(0)
  }
  const docs = missing.map((c) => ({
    _id: `help-category-${c.slug}`,
    _type: S.categoryType,
    title: c.title,
    slug: { _type: 'slug', current: c.slug },
    language: cfg.language,
    order: c.order
  }))
  if (emit) {
    const out = join(cfg.dirs.work, 'sanity', 'categories.json')
    mkdirSync(join(out, '..'), { recursive: true })
    writeFileSync(out, JSON.stringify(docs, null, 2) + '\n')
    console.log(
      `wrote ${relative(cfg.project, out)} (${docs.length} categor${docs.length === 1 ? 'y' : 'ies'}${have ? '' : ', not checked against Sanity: pass --from to leave out the ones that exist'}): create them with the Sanity MCP (create_documents), then publish_documents on ${docs.map((d) => d._id).join(', ')}. Categories are published so article drafts can reference them; nothing shows on the site until an article in them is published`
    )
    process.exit(0)
  }
  if (!create) {
    console.log(
      `\n${missing.length} to create: \`sanity.mjs categories --create\` (token) or \`--emit\` (Sanity MCP)`
    )
    process.exit(0)
  }
  await mutate(docs.map((d) => ({ createIfNotExists: d })))
  console.log(
    `created ${docs.length} categor${docs.length === 1 ? 'y' : 'ies'} in Sanity (${S.dataset}): ${docs.map((d) => d.slug.current).join(', ')}`
  )
  process.exit(0)
}

// ---------- pull ----------
const PROJECTION = `{..., "_categorySlug": ${F.category}->slug.current, "_categoryTitle": ${F.category}->title, "_related": ${F.related}[]->slug.current}`
const groqFor = (slug) =>
  `*[_type == "${S.documentType}"${slug ? ` && ${F.slug}.current == "${slug}"` : ''}]${PROJECTION}`
// one document per slug: the draft when there is one (it holds the latest edits)
function latestBySlug(docs) {
  const by = new Map()
  for (const d of docs) {
    const s = d?.[F.slug]?.current
    if (s && (!by.has(s) || String(d._id).startsWith('drafts.'))) by.set(s, d)
  }
  return by
}
// --from: one JSON file, or a folder of them (the MCP's batches); each a document, an array, or {result}
function readDocs(from) {
  const path = resolve(from)
  const files = isDir(path)
    ? readdirSync(path)
        .filter((f) => f.endsWith('.json'))
        .sort()
        .map((f) => join(path, f))
    : [path]
  return files.flatMap((f) => {
    let doc = JSON.parse(readFileSync(f, 'utf8'))
    if (doc && !Array.isArray(doc) && 'result' in doc) doc = doc.result
    return [].concat(doc).filter(Boolean)
  })
}
async function download(ref, dest) {
  const u = cdnUrl(ref)
  if (!u) return false
  const r = await fetch(u)
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  writeFileSync(dest, Buffer.from(await r.arrayBuffer()))
  return true
}

let plan
/** Writes one Sanity document as <articles>/<slug>/index.md; pictures are downloaded only with `images`. */
async function pullDoc(doc, slug, { images }) {
  const path = articlePath(cfg, slug)
  const dir = join(path, '..')
  const old = existsSync(path) ? readArticle(path).data : {}
  // what Sanity has no field for (the reader's question, the source files) comes from the plan row
  plan ??= loadPlan(cfg)
  const row = plan.exists ? plan.find(slug)?.row : null
  const fromPlan = (col) => (row ? plan.get(row, col) : '')
  const oldAssets = old.sanityAssets || {}
  const assets = {}
  const refs = []
  const fileFor = (ref, name) =>
    `images/${name}.${(String(ref).match(/-(\w+)$/) || [])[1] || 'png'}`
  const body = toMarkdown(doc[F.body] || [], {
    image: (b, n) => {
      const ref = b.asset?._ref
      if (!ref) return null
      const file = fileFor(ref, String(n).padStart(2, '0'))
      refs.push({ file, ref })
      return file
    }
  })
  const og = doc[F.ogImage]
  if (og?.asset?._ref) refs.push({ file: fileFor(og.asset._ref, 'og'), ref: og.asset._ref })
  let got = 0
  if (images && refs.length) mkdirSync(join(dir, 'images'), { recursive: true })
  for (const { file, ref } of refs) {
    const same = assetEntry(oldAssets[file]).ref === ref
    assets[file] = same ? oldAssets[file] : { ref }
    if (!images || (same && existsSync(join(dir, file)))) continue
    try {
      if (await download(ref, join(dir, file))) {
        assets[file] = { ref, hash: hashOf(join(dir, file)) }
        got++
      }
    } catch (e) {
      console.warn(
        `warning: couldn't download ${slug}/${file} (${e.message}); the picture stays in Sanity and is kept on push`
      )
    }
  }
  const data = {
    ...old,
    title: doc[F.title],
    slug,
    category: doc._categoryTitle || old.category,
    category_slug: doc._categorySlug || flag(args, '--category-slug') || old.category_slug,
    order: doc[F.order],
    language: doc[F.language] || cfg.language,
    status: String(doc._id).startsWith('drafts.') ? 'draft' : 'published',
    excerpt: doc[F.excerpt],
    seoTitle: doc[F.seoTitle],
    seoDescription: doc[F.seoDescription],
    ogImage: og?.asset?._ref
      ? { src: refs.find((r) => r.ref === og.asset._ref)?.file, alt: og.alt || '' }
      : old.ogImage,
    faq: (doc[F.faq] || []).map((q) => ({ q: q[S.faqItem.question], a: q[S.faqItem.answer] })),
    related: doc._related?.filter(Boolean) || old.related,
    question: old.question || fromPlan('question') || undefined,
    sources: old.sources?.length
      ? old.sources
      : fromPlan('sources')
          .split(/[;\n]+/)
          .map((x) => x.trim())
          .filter(Boolean),
    publishedAt: doc[F.publishedAt],
    updated: old.updated || String(doc._updatedAt || '').slice(0, 10) || today(),
    sanityId: baseId(doc._id),
    sanityUpdatedAt: doc._updatedAt,
    sanityAssets: assets
  }
  if (!data.category_slug && doc[F.category]?._ref) data.sanityCategoryId = doc[F.category]._ref
  // the ids Sanity already gave us, so a push doesn't have to look them up (or ask for them) again
  const known = {}
  if (doc._categorySlug && doc[F.category]?._ref)
    known[`category:${doc._categorySlug}`] = doc[F.category]._ref
  ;(doc[F.related] || []).forEach((r, i) => {
    if (r?._ref && doc._related?.[i]) known[`article:${doc._related[i]}`] = baseId(r._ref)
  })
  if (Object.keys(known).length) data.sanityRefs = { ...(old.sanityRefs || {}), ...known }
  writeArticle({ path, data, body })
  return { path, pictures: refs.length, got, status: data.status }
}

if (cmd === 'pull') {
  needProject()
  const all = args[1] === '--all'
  const slug = all ? null : args[1]
  if (!all && (!slug || slug.startsWith('--')))
    die(
      'sanity',
      'usage: sanity.mjs pull <slug> | --all [--from docs.json] [--images | --no-images]'
    )
  const images = all ? args.includes('--images') : !args.includes('--no-images')
  let docs
  const from = flag(args, '--from')
  if (from) docs = readDocs(from)
  else if (!token) {
    const where = `project ${S.projectId}, dataset ${S.dataset}, perspective "raw" so drafts are included`
    if (all)
      console.log(
        `no SANITY_API_TOKEN: fetch the articles with the Sanity MCP (query_documents, ${where}) in batches (its results stop at 64 KiB). Save each result as a JSON file in one folder, then run \`sanity.mjs pull --all --from <folder>\`. First batch with "after" = "", then the last _id of the previous batch, until it comes back empty:\n\n${groqFor(null).replace(']{', ' && _id > $after] | order(_id asc)[0...8]{')}\n\n(A token makes this one call: SANITY_API_TOKEN in .env, Viewer role is enough for pulls.)`
      )
    else
      console.log(
        `no SANITY_API_TOKEN: run this query with the Sanity MCP (query_documents, ${where}), save the result as JSON, then run \`sanity.mjs pull ${slug} --from <file>\`:\n\n${groqFor(slug)}`
      )
    process.exit(3)
  } else docs = await query(groqFor(slug))
  const bySlug = latestBySlug(docs)
  if (!all) {
    const doc = bySlug.get(slug) || (docs.length === 1 ? docs[0] : null)
    if (!doc)
      die(
        'sanity',
        `no ${S.documentType} with slug "${slug}" in ${S.dataset}: write it as a new article`
      )
    const r = await pullDoc(doc, slug, { images })
    console.log(
      `pulled ${slug} → ${relative(cfg.project, r.path)} (${r.pictures} pictures, ${r.got} downloaded; ${r.status})`
    )
    process.exit(0)
  }
  let pics = 0
  for (const [s, doc] of bySlug) pics += (await pullDoc(doc, s, { images })).pictures
  const gone = listArticles(cfg).filter((x) => x.data.sanityId && !bySlug.has(x.slug))
  console.log(
    `pulled ${bySlug.size} article(s) into ${relative(cfg.project, cfg.dirs.articles)} (${pics} pictures${images ? '' : ', kept in Sanity; pull one article to download its pictures'})`
  )
  if (gone.length)
    console.log(
      `not in Sanity any more (deleted or renamed there): ${gone.map((x) => x.slug).join(', ')}`
    )
  process.exit(0)
}

// ---------- push ----------
if (cmd === 'push') {
  needProject()
  const slug = args[1]
  if (!slug || slug.startsWith('--'))
    die('sanity', 'usage: sanity.mjs push <slug> [--emit] [--publish]')
  const a = listArticles(cfg).find((x) => x.slug === slug)
  if (!a) die('sanity', `no article "${slug}" in ${relative(cfg.project, cfg.dirs.articles)}`)
  const emit = args.includes('--emit')
  if (!emit) needToken('push')
  const refs = flag(args, '--refs')
    ? JSON.parse(readFileSync(resolve(flag(args, '--refs')), 'utf8'))
    : {}
  const needs = new Set()
  const warnings = []
  const known = { ...(a.data.sanityAssets || {}) }

  const left = (a.body.match(/<!--\s*screenshot:/gi) || []).length
  if (left)
    warnings.push(
      `${left} screenshot placeholder(s) left: run help-article-screenshots first, or they're dropped`
    )

  // pictures: reuse the asset a pull or an earlier push recorded, upload new ones (token), or ask for ids (--emit)
  async function assetFor(src) {
    if (/^https?:/.test(src)) {
      warnings.push(`remote picture ${src}: download it into images/ first`)
      return null
    }
    const file = resolve(a.dir, src)
    if (`image:${src}` in refs) {
      if (!refs[`image:${src}`])
        warnings.push(`no asset id for ${src} in --refs: the picture is left out`)
      return refs[`image:${src}`] || null
    }
    const k = assetEntry(known[src])
    if (k.ref && (!existsSync(file) || !k.hash || k.hash === hashOf(file))) return k.ref
    if (!existsSync(file)) {
      warnings.push(`picture not found: ${src}`)
      return null
    }
    if (emit) {
      needs.add(`image:${src}`)
      return `<image:${src}>`
    }
    const type =
      {
        '.png': 'image/png',
        '.jpg': 'image/jpeg',
        '.jpeg': 'image/jpeg',
        '.webp': 'image/webp',
        '.gif': 'image/gif'
      }[extname(file).toLowerCase()] || 'application/octet-stream'
    const res = await call(
      `/assets/images/${S.dataset}?filename=${encodeURIComponent(`${slug}-${src.split('/').pop()}`)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': type },
        body: readFileSync(file)
      }
    )
    known[src] = { ref: res.document._id, hash: hashOf(file) }
    console.log(`uploaded ${src}`)
    return res.document._id
  }

  const pics = imagesIn(a.body)
  const ids = {}
  for (const p of pics) ids[p.src] = await assetFor(p.src)
  const body = toPortableText(a.body, {
    image: (src, alt) => {
      if (!alt) warnings.push(`picture without alt text: ${src}`)
      return ids[src]
        ? { _type: 'image', asset: { _type: 'reference', _ref: ids[src] }, alt }
        : {
            _type: 'block',
            style: 'normal',
            markDefs: [],
            children: [{ _type: 'span', _key: key(), text: `[missing picture: ${src}]`, marks: [] }]
          }
    },
    warn: (m) => warnings.push(m)
  })

  // category and related articles by slug
  async function idOf(kind, s, type) {
    const k = `${kind}:${s}`
    if (a.data.sanityRefs?.[k] && !(k in refs)) return a.data.sanityRefs[k]
    if (k in refs) {
      if (!refs[k]) warnings.push(`no id for ${k} in --refs: left out`)
      return refs[k] || null
    }
    if (emit) {
      needs.add(k)
      return `<${k}>`
    }
    const found = await query(
      `*[_type == $t && slug.current == $s && !(_id in path("drafts.**"))][0]._id`,
      { t: type, s }
    )
    const draft =
      found || (await query(`*[_type == $t && slug.current == $s][0]._id`, { t: type, s }))
    if (!draft) warnings.push(`${kind} "${s}" not found in Sanity`)
    return draft ? baseId(draft) : null
  }
  const catSlug = a.data.category_slug
  const category =
    a.data.sanityCategoryId || (catSlug ? await idOf('category', catSlug, S.categoryType) : null)
  if (!category) warnings.push('no category: set category_slug in the front matter')
  const related = []
  for (const r of [].concat(a.data.related || []).slice(0, 5)) {
    const id = await idOf('article', r, S.documentType)
    if (id) related.push({ _type: 'reference', _key: key(), _ref: id })
  }
  const ogSrc = a.data.ogImage?.src
  const ogId = ogSrc ? await assetFor(ogSrc) : null

  const id = a.data.sanityId || `help-${slug}`
  const fields = {
    [F.title]: a.data.title,
    [F.slug]: { _type: 'slug', current: slug },
    [F.language]: a.data.language || cfg.language,
    [F.excerpt]: a.data.excerpt,
    [F.seoTitle]: a.data.seoTitle,
    [F.seoDescription]: a.data.seoDescription,
    [F.order]: a.data.order ?? 10,
    [F.publishedAt]: a.data.publishedAt || new Date().toISOString(),
    [F.body]: body,
    [F.faq]: (a.data.faq || []).map((q) => ({
      _type: S.faqItem.type,
      _key: key(),
      [S.faqItem.question]: q.q,
      [S.faqItem.answer]: q.a
    })),
    [F.related]: related
  }
  if (category) fields[F.category] = { _type: 'reference', _ref: category }
  if (ogId)
    fields[F.ogImage] = {
      _type: 'image',
      asset: { _type: 'reference', _ref: ogId },
      alt: a.data.ogImage.alt || ''
    }
  for (const k of Object.keys(fields))
    if (fields[k] === undefined || fields[k] === '') delete fields[k]

  warnings.forEach((w) => console.warn('warning: ' + w))
  if (emit) {
    const out = resolve(flag(args, '--out', join(cfg.dirs.work, 'sanity', `${slug}.json`)))
    mkdirSync(join(out, '..'), { recursive: true })
    const doc = { _id: `drafts.${id}`, _type: S.documentType, ...fields }
    writeFileSync(out, JSON.stringify(doc, null, 2) + '\n')
    if (needs.size) {
      const tpl = Object.fromEntries([...needs].map((k) => [k, '']))
      const refsOut = out.replace(/\.json$/, '.refs.json')
      writeFileSync(refsOut, JSON.stringify({ ...refs, ...tpl }, null, 2) + '\n')
      console.log(
        `needs ${needs.size} id(s) before it can go to Sanity; fill ${relative(cfg.project, refsOut)}:`
      )
      for (const k of needs) {
        const [kind, v] = [k.slice(0, k.indexOf(':')), k.slice(k.indexOf(':') + 1)]
        if (kind === 'image')
          console.log(
            `  ${k}: upload ${relative(cfg.project, resolve(a.dir, v))} (MCP upload or \`sanity\` CLI) and paste the asset _id (image-…)`
          )
        else
          console.log(
            `  ${k}: the _id of the ${kind === 'category' ? S.categoryType : S.documentType} with slug "${v}" (query it with the MCP)`
          )
      }
      console.log(`then: sanity.mjs push ${slug} --emit --refs ${relative(cfg.project, refsOut)}`)
      process.exit(3)
    }
    console.log(
      `wrote ${relative(cfg.project, out)}: create or patch it as a draft with the Sanity MCP (id drafts.${id}); never publish unless asked`
    )
    if (!a.data.sanityId) writeArticle({ ...a, data: { ...a.data, sanityId: id } })
    process.exit(0)
  }

  // merge onto what's there, so fields this skill doesn't manage are kept
  const existing = (await query(`*[_id in [$d, $p]]`, { d: `drafts.${id}`, p: id })) || []
  const base =
    existing.find((d) => d._id.startsWith('drafts.')) || existing.find((d) => d._id === id) || {}
  if (!a.data.sanityId && cfg.store === 'sanity' && !base._id) {
    const other = await query(`*[_type == $t && ${F.slug}.current == $s][0]._id`, {
      t: S.documentType,
      s: slug
    })
    if (other)
      die(
        'sanity',
        `"${slug}" already exists in Sanity (${baseId(other)}): \`sanity.mjs pull ${slug}\` first, then edit that copy`
      )
  }
  if (base._updatedAt && !args.includes('--force')) {
    const pull = `\`sanity.mjs pull ${slug}\``
    if (!a.data.sanityUpdatedAt && cfg.store === 'sanity')
      die(
        'sanity',
        `"${slug}" already exists in Sanity and this copy wasn't pulled from it: ${pull} first, then edit that copy (--force overwrites it)`
      )
    if (a.data.sanityUpdatedAt && base._updatedAt > a.data.sanityUpdatedAt)
      die(
        'sanity',
        `"${slug}" changed in Sanity (${base._updatedAt}) after this copy was pulled (${a.data.sanityUpdatedAt}): ${pull}, redo the change on the fresh copy and push again (--force overwrites the Sanity edits)`
      )
  }
  const { _rev, _createdAt, _updatedAt, ...keep } = base
  const draft = { ...keep, ...fields, _id: `drafts.${id}`, _type: S.documentType }
  const mutations = [{ createOrReplace: draft }]
  if (args.includes('--publish')) {
    mutations.push({ createOrReplace: { ...draft, _id: id } }, { delete: { id: `drafts.${id}` } })
  }
  await mutate(mutations)
  const saved = await query(`*[_id == $d][0]._updatedAt`, {
    d: args.includes('--publish') ? id : `drafts.${id}`
  })
  const data = {
    ...a.data,
    sanityId: id,
    sanityAssets: known,
    sanityUpdatedAt: saved || a.data.sanityUpdatedAt,
    updated: today()
  }
  if (args.includes('--publish')) data.status = 'published'
  writeArticle({ ...a, data })
  console.log(
    `${args.includes('--publish') ? 'published' : 'saved draft'} ${slug} in Sanity (${S.dataset}, id ${id})${warnings.length ? `, ${warnings.length} warning(s)` : ''}`
  )
  process.exit(0)
}

die(
  'sanity',
  `usage: sanity.mjs status | categories [--create | --emit] | pull <slug> | pull --all | push <slug> [--emit] [--publish]`
)
