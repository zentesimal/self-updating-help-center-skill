#!/usr/bin/env node
// Articles on disk: one folder per article, <articles>/<slug>/index.md (Markdown with YAML front matter) and its
// pictures in <articles>/<slug>/images/. A flat <articles>/<slug>.md also works (no pictures then).
//
// usage:
//   articles.mjs list [--json]                       every article: slug, status, category, title, images
//   articles.mjs new <slug> --title "…" [--category "…"] [--question "…"]   scaffold from the template
//   articles.mjs show <slug>                         the front matter as JSON
//
// Front matter keys (references/article-format.md has the full list and rules):
//   title, slug, category, category_slug, order, language, status (draft | published), question, excerpt,
//   seoTitle, seoDescription, ogImage {src, alt}, faq [{q, a}], related [slug], sources [path], updated,
//   publishedAt, sanityId
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { pathToFileURL } from 'node:url'
import { die, flag, isDir, loadConfig, need, slugify, today } from './config.mjs'

const { default: YAML } = await need('yaml')

const FM = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/

/** {data, body} from Markdown with front matter. */
export function parseArticle(text) {
  const m = text.match(FM)
  if (!m) return { data: {}, body: text }
  let data
  try {
    data = YAML.parse(m[1]) || {}
  } catch (e) {
    throw new Error(`front matter is not valid YAML: ${e.message.split('\n')[0]}`)
  }
  return { data, body: text.slice(m[0].length) }
}

export function stringifyArticle(data, body) {
  const clean = Object.fromEntries(
    Object.entries(data).filter(
      ([, v]) => v !== undefined && v !== null && !(Array.isArray(v) && !v.length)
    )
  )
  return `---\n${YAML.stringify(clean, { lineWidth: 0 }).trimEnd()}\n---\n\n${body.replace(/^\n+/, '')}`
}

export function readArticle(path) {
  let parsed
  try {
    parsed = parseArticle(readFileSync(path, 'utf8'))
  } catch (e) {
    throw new Error(
      `${path}: ${e.message} (quote a value that holds ": " or starts with a special character)`
    )
  }
  const { data, body } = parsed
  const flat = !path.endsWith('index.md')
  const slug =
    data.slug ||
    (flat ? path.split('/').pop().replace(/\.md$/, '') : dirname(path).split('/').pop())
  return { path, dir: dirname(path), slug, data, body }
}

export function writeArticle(a) {
  mkdirSync(dirname(a.path), { recursive: true })
  writeFileSync(a.path, stringifyArticle(a.data, a.body))
}

/** Every article under the articles folder (one level of category folders is allowed too). */
export function listArticles(cfg) {
  const root = cfg.dirs.articles
  if (!isDir(root)) return []
  const out = []
  // a broken article is reported and skipped, so one typo doesn't stop every script
  const tryRead = (p) => {
    try {
      out.push(readArticle(p))
    } catch (e) {
      console.warn(`warning: skipped ${e.message}`)
    }
  }
  const visit = (dir, depth) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (e.name.startsWith('.') || e.name === 'images' || e.name === 'node_modules') continue
      const p = join(dir, e.name)
      if (e.isDirectory()) {
        if (existsSync(join(p, 'index.md'))) tryRead(join(p, 'index.md'))
        else if (depth < 1) visit(p, depth + 1)
      } else if (e.name.endsWith('.md') && e.name !== 'README.md' && e.name !== 'index.md')
        tryRead(p)
    }
  }
  visit(root, 0)
  return out.sort((a, b) => a.slug.localeCompare(b.slug))
}

export const articlePath = (cfg, slug) => join(cfg.dirs.articles, slug, 'index.md')

/** Image references in the body: [{alt, src}]. */
export function imagesIn(body) {
  return [...body.matchAll(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)].map((m) => ({
    alt: m[1],
    src: m[2]
  }))
}

// ---------- CLI ----------
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2)
  const cmd = args[0] || 'list'
  let cfg
  try {
    cfg = loadConfig(args)
  } catch (e) {
    die('articles', e.message)
  }
  if (cmd === 'list') {
    const all = listArticles(cfg)
    if (args.includes('--json')) {
      console.log(
        JSON.stringify(
          all.map((a) => ({ slug: a.slug, path: relative(cfg.project, a.path), ...a.data })),
          null,
          2
        )
      )
    } else if (!all.length)
      console.log(
        cfg.store === 'sanity'
          ? `no working copies in ${relative(cfg.project, cfg.dirs.articles)}: \`sanity.mjs pull --all\` fetches them from Sanity`
          : `no articles yet in ${relative(cfg.project, cfg.dirs.articles) || '.'}`
      )
    else
      for (const a of all)
        console.log(
          `${a.slug}  [${a.data.status || 'draft'}]  ${a.data.category || '-'}  ${a.data.title || '(no title)'}  · ${imagesIn(a.body).length} images`
        )
  } else if (cmd === 'new') {
    const slug = slugify(args[1] && !args[1].startsWith('--') ? args[1] : flag(args, '--title'))
    if (!slug) die('articles', 'usage: articles.mjs new <slug> --title "…" [--category "…"]')
    const path = articlePath(cfg, slug)
    if (existsSync(path))
      die('articles', `${relative(cfg.project, path)} already exists: update it instead`)
    const title = flag(args, '--title', slug.replace(/-/g, ' '))
    const category = flag(args, '--category', '')
    writeArticle({
      path,
      body: '<!-- One sentence: what the reader gets done. -->\n\n## Steps\n\n1. \n',
      data: {
        title,
        slug,
        category: category || undefined,
        category_slug: category ? slugify(category) : undefined,
        order: 10,
        language: cfg.language,
        status: 'draft',
        question: flag(args, '--question', undefined),
        excerpt: '',
        seoTitle: '',
        seoDescription: '',
        sources: [],
        updated: today()
      }
    })
    console.log(`created ${relative(cfg.project, path)}`)
    if (cfg.store === 'sanity')
      console.log(
        `this is a working copy: save it to Sanity with \`sanity.mjs push ${slug}\` as soon as it's drafted`
      )
  } else if (cmd === 'show') {
    const a = listArticles(cfg).find((x) => x.slug === args[1])
    if (!a) die('articles', `no article "${args[1]}"`)
    console.log(JSON.stringify({ path: relative(cfg.project, a.path), ...a.data }, null, 2))
  } else die('articles', `unknown command "${cmd}" (list, new, show)`)
}
