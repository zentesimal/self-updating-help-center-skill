#!/usr/bin/env node
// The measurable part of the SEO/GEO score (help-article-seo): lengths, slug, alt texts, FAQ, related links,
// category, order, Open Graph picture, leftover placeholders. The skill adds the judgement part (voice, one job,
// steps that match the UI) and proposes the fixes.
//
// usage:
//   check-article.mjs <slug> [--json]
//   check-article.mjs --all                     one line per article, lowest score first
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { imagesIn, listArticles } from './articles.mjs'
import { die, loadConfig, slugify } from './config.mjs'

const args = process.argv.slice(2)
let cfg
try {
  cfg = loadConfig(args)
} catch (e) {
  die('check-article', e.message)
}
const all = listArticles(cfg)
const slugs = new Set(all.map((a) => a.slug))
const len = (s) => [...String(s || '')].length

/** [{points, max, ok, check, fix}] for one article. */
export function score(a) {
  const d = a.data
  const seo = cfg.seo
  const suffix = seo.titleSuffix || ''
  const rows = []
  const row = (max, ok, check, fix, partial) =>
    rows.push({ max, points: ok ? max : (partial ?? 0), ok, check, fix })

  const titleOk =
    !!d.title && a.slug === slugify(d.title).slice(0, a.slug.length) && /^[a-z0-9-]+$/.test(a.slug)
  row(
    15,
    titleOk && !!d.question,
    'Title is one job, slug matches it, question set',
    !d.title
      ? 'add a title'
      : !d.question
        ? 'add `question`: the words a reader types'
        : 'make the slug the title in lowercase-hyphens (add a redirect if it was live)',
    d.title ? 8 : 0
  )

  const [tmin, tmax] = seo.titleLength
  const tl = len(d.seoTitle) + len(suffix)
  const st = d.seoTitle || ''
  row(
    15,
    !!st && tl >= tmin - 5 && tl <= tmax + 3 && (!suffix || !st.endsWith(suffix.trim())),
    `seoTitle ${tmin}–${tmax} characters${suffix ? ` with "${suffix}"` : ''}`,
    !st
      ? 'write seoTitle: search intent, main phrase first'
      : suffix && st.endsWith(suffix.trim())
        ? `remove "${suffix.trim()}": the site adds it`
        : `seoTitle is ${tl} characters with the suffix; aim for ${tmin}–${tmax}`,
    st ? 8 : 0
  )

  const [dmin, dmax] = seo.descriptionLength
  const dl = len(d.seoDescription)
  row(
    15,
    dl >= dmin && dl <= dmax,
    `seoDescription ${dmin}–${dmax} characters`,
    dl
      ? `seoDescription is ${dl} characters; aim for ${dmin}–${dmax}`
      : 'write seoDescription: the outcome, main phrase early',
    dl ? 8 : 0
  )

  const el = len(d.excerpt)
  row(
    10,
    el > 30 && el <= seo.excerptMax,
    `excerpt up to ${seo.excerptMax} characters`,
    el ? `excerpt is ${el} characters` : 'write an excerpt for the index cards',
    el ? 5 : 0
  )

  const faq = (d.faq || []).filter((q) => q?.q && q?.a)
  const troubleshooting =
    /troubleshoot|not working|why|can't|cannot|error|fix|problem|no funciona|por qué|error/i.test(
      `${d.title} ${d.question} ${a.body}`
    )
  row(
    10,
    faq.length >= 2 ? faq.length <= 5 : !troubleshooting,
    'FAQ (2–5) when the article answers problems',
    faq.length > 5
      ? 'keep at most 5 FAQ items'
      : 'add 2–5 FAQ items with the follow-up questions readers ask',
    faq.length ? 5 : 0
  )

  const rel = [].concat(d.related || [])
  // pulled from Sanity, related slugs come from live references; otherwise they must be articles here
  const missingRel = rel.filter((s) => !slugs.has(s) && !d.sanityRefs?.[`article:${s}`])
  const siblings = all.filter(
    (x) =>
      x.slug !== a.slug &&
      (x.data.category_slug || x.data.category) === (d.category_slug || d.category)
  ).length
  row(
    10,
    rel.length ? rel.length <= 5 && !missingRel.length : siblings === 0,
    'related articles (max 5) when siblings exist',
    missingRel.length
      ? `related slugs not found: ${missingRel.join(', ')}`
      : rel.length > 5
        ? 'keep at most 5 related'
        : `link up to 5 related articles (${siblings} in the same category)`,
    rel.length ? 5 : 0
  )

  const imgs = imagesIn(a.body)
  const noAlt = imgs.filter((i) => !i.alt.trim())
  // a picture counts when the file is here or Sanity holds it (a pull without --images keeps them there)
  const has = (src) =>
    /^https?:/.test(src) || existsSync(join(a.dir, src)) || !!a.data.sanityAssets?.[src]
  const missing = imgs.filter((i) => !has(i.src))
  const placeholders = (a.body.match(/<!--\s*screenshot:/gi) || []).length
  row(
    10,
    !noAlt.length && !missing.length && !placeholders,
    'every picture exists and has alt text; no placeholder left',
    [
      noAlt.length && `${noAlt.length} picture(s) without alt`,
      missing.length && `missing files: ${missing.map((i) => i.src).join(', ')}`,
      placeholders && `${placeholders} screenshot placeholder(s): run help-article-screenshots`
    ]
      .filter(Boolean)
      .join('; ')
  )

  row(
    5,
    !!(d.category || d.category_slug) && Number.isFinite(Number(d.order)),
    'category and order set',
    'set category, category_slug and order (tens: 10, 20, 30)'
  )

  const ogOk = d.ogImage?.src ? has(d.ogImage.src) && !!d.ogImage.alt : false
  row(
    5,
    ogOk,
    'Open Graph picture (1200×630) with alt',
    d.ogImage?.src
      ? 'og picture missing or without alt'
      : 'capture one with capture-screens.mjs --og <shot id> (the site default is used otherwise)',
    2
  )

  const jargon =
    a.body.match(
      /\b(endpoint|webhook payload|microservice|lambda|cron job|queue|kubernetes|tenant|JSON-LD)\b/gi
    ) || []
  row(
    5,
    !jargon.length && !/<script/i.test(a.body),
    'reader voice: no internals, no pasted schema',
    `internal words: ${[...new Set(jargon)].join(', ')} (keep only if the reader needs them)`
  )
  return rows
}

const show = (a) => {
  const rows = score(a)
  const total = rows.reduce((s, r) => s + r.points, 0)
  return { slug: a.slug, total, rows }
}
if (args.includes('--all')) {
  for (const r of all.map(show).sort((x, y) => x.total - y.total))
    console.log(
      `${String(r.total).padStart(3)}/100  ${r.slug}  ${r.rows
        .filter((x) => !x.ok)
        .map((x) => x.check.split(' ')[0])
        .join(', ')}`
    )
} else {
  const a = all.find((x) => x.slug === args[0])
  if (!a)
    die(
      'check-article',
      args[0] ? `no article "${args[0]}"` : 'usage: check-article.mjs <slug> | --all'
    )
  const r = show(a)
  if (args.includes('--json')) console.log(JSON.stringify(r, null, 2))
  else {
    console.log(`${a.slug}: measurable score ${r.total}/100`)
    for (const x of r.rows)
      console.log(
        `  ${x.ok ? '✓' : '✗'} ${String(x.points).padStart(2)}/${x.max}  ${x.check}${x.ok ? '' : `  → ${x.fix}`}`
      )
  }
}
