#!/usr/bin/env node
// Site target: builds a static help center from the Markdown articles, ready for any static host (GitHub Pages,
// Netlify, Vercel, S3, your own server) or to open from disk.
//
// usage:
//   build-site.mjs [--drafts] [--out <folder>] [--open]
//
// Pages: an index with search and every category, a page per category, a page per article (breadcrumb, table of
// contents, FAQ, related articles, JSON-LD), plus sitemap.xml and llms.txt when site.baseUrl is set. Search runs in
// the browser from search-index.js (no server, works from file://). Only "published" articles are included;
// --drafts (or site.drafts) adds drafts with a Draft badge, for previews.
//
// Look: site.colors and site.dark (every token can be set: accent, ink, paper, muted, line, soft), site.font,
// site.logo (or <kit>/logo.*), site.title, site.links (header links). Text the site writes itself (search, labels)
// follows the config's language: en, es, fr, de, pt.
// The footer carries one credit line to this project unless "credit": false.
import { execFile } from 'node:child_process'
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import { extname, join, relative, resolve } from 'node:path'
import { listArticles } from './articles.mjs'
import { die, flag, loadConfig, need, slugify } from './config.mjs'
import { loadPlan } from './plan.mjs'

const { Marked } = await need('marked')

const REPO = 'https://github.com/zentesimal/self-updating-help-center-skill'
const T = {
  en: {
    search: 'Search articles',
    hero: 'How can we help?',
    articles: (n) => `${n} article${n === 1 ? '' : 's'}`,
    updated: 'Updated',
    faq: 'Frequently asked questions',
    related: 'Related articles',
    toc: 'On this page',
    none: 'No articles match',
    home: 'Help center',
    draft: 'Draft',
    credit: 'Made with',
    open: 'open source',
    all: 'All categories'
  },
  es: {
    search: 'Buscar artículos',
    hero: '¿Cómo podemos ayudarte?',
    articles: (n) => `${n} artículo${n === 1 ? '' : 's'}`,
    updated: 'Actualizado',
    faq: 'Preguntas frecuentes',
    related: 'Artículos relacionados',
    toc: 'En esta página',
    none: 'Ningún artículo coincide',
    home: 'Centro de ayuda',
    draft: 'Borrador',
    credit: 'Hecho con',
    open: 'código abierto',
    all: 'Todas las categorías'
  },
  fr: {
    search: 'Rechercher un article',
    hero: 'Comment pouvons-nous vous aider ?',
    articles: (n) => `${n} article${n === 1 ? '' : 's'}`,
    updated: 'Mis à jour',
    faq: 'Questions fréquentes',
    related: 'Articles liés',
    toc: 'Sur cette page',
    none: 'Aucun article ne correspond',
    home: "Centre d'aide",
    draft: 'Brouillon',
    credit: 'Fait avec',
    open: 'open source',
    all: 'Toutes les catégories'
  },
  de: {
    search: 'Artikel suchen',
    hero: 'Wie können wir helfen?',
    articles: (n) => `${n} Artikel`,
    updated: 'Aktualisiert',
    faq: 'Häufige Fragen',
    related: 'Verwandte Artikel',
    toc: 'Auf dieser Seite',
    none: 'Keine passenden Artikel',
    home: 'Hilfe-Center',
    draft: 'Entwurf',
    credit: 'Erstellt mit',
    open: 'Open Source',
    all: 'Alle Kategorien'
  },
  pt: {
    search: 'Pesquisar artigos',
    hero: 'Como podemos ajudar?',
    articles: (n) => `${n} artigo${n === 1 ? '' : 's'}`,
    updated: 'Atualizado',
    faq: 'Perguntas frequentes',
    related: 'Artigos relacionados',
    toc: 'Nesta página',
    none: 'Nenhum artigo encontrado',
    home: 'Central de ajuda',
    draft: 'Rascunho',
    credit: 'Feito com',
    open: 'código aberto',
    all: 'Todas as categorias'
  }
}

const args = process.argv.slice(2)
let cfg
try {
  cfg = loadConfig(args)
} catch (e) {
  die('build-site', e.message)
}
const t = T[cfg.language] || T.en
if (!T[cfg.language])
  console.warn(
    `warning: no site strings for "${cfg.language}" yet; using English (add them to T in build-site.mjs)`
  )
const site = cfg.site
const drafts = args.includes('--drafts') || site.drafts
const out = resolve(flag(args, '--out', cfg.dirs.site))
const title = site.title || `${cfg.product.name} ${t.home}`

const all = listArticles(cfg)
const articles = all.filter(
  (a) => a.data.status === 'published' || (drafts && a.data.status !== 'to ignore')
)
if (!articles.length)
  die(
    'build-site',
    all.length
      ? `no published articles (${all.length} drafts): run with --drafts to preview them`
      : `no articles in ${relative(cfg.project, cfg.dirs.articles)}`
  )

// categories, in the order the plan sheet first names them
const plan = loadPlan(cfg)
const order = []
for (const r of plan.rows) {
  const c = plan.get(r, 'category')
  if (c && !order.includes(c)) order.push(c)
}
const cats = new Map()
for (const a of articles) {
  const name = a.data.category || 'General'
  const slug = a.data.category_slug || slugify(name)
  if (!cats.has(slug)) cats.set(slug, { name, slug, items: [] })
  cats.get(slug).items.push(a)
}
const catList = [...cats.values()].sort((x, y) => {
  const i = order.indexOf(x.name)
  const j = order.indexOf(y.name)
  return (i < 0 ? 1e9 : i) - (j < 0 ? 1e9 : j) || x.name.localeCompare(y.name)
})
for (const c of catList)
  c.items.sort(
    (a, b) =>
      (a.data.order ?? 999) - (b.data.order ?? 999) ||
      String(a.data.title).localeCompare(String(b.data.title))
  )
const bySlug = new Map(articles.map((a) => [a.slug, a]))

// ---------- markdown ----------
const esc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
// a screenshot taken at 2× shows at half its pixel width, like it looked in the app
function cssWidth(file) {
  try {
    const b = readFileSync(file)
    if (b.readUInt32BE(0) === 0x89504e47)
      return Math.round(b.readUInt32BE(16) / (cfg.screenshots.scale || 1))
  } catch {}
  return null
}
function renderer(toc, dir) {
  const md = new Marked({ gfm: true })
  const TONE = {
    NOTE: 'info',
    INFO: 'info',
    TIP: 'success',
    SUCCESS: 'success',
    WARNING: 'warning',
    CAUTION: 'warning',
    IMPORTANT: 'warning'
  }
  md.use({
    renderer: {
      heading({ tokens, depth }) {
        const text = this.parser.parseInline(tokens)
        const plain = text.replace(/<[^>]+>/g, '')
        const id = slugify(plain) || `s-${toc.length}`
        const d = Math.min(Math.max(depth, 2), 3)
        toc.push({ id, text: plain, depth: d })
        return `<h${d} id="${id}">${text}</h${d}>\n`
      },
      blockquote({ tokens, text }) {
        const m = text.trim().match(/^\[!(\w+)\]/)
        if (!m) return `<blockquote>${this.parser.parse(tokens)}</blockquote>\n`
        const inner = this.parser
          .parse(tokens)
          .replace(/\[!\w+\]\s*(<br>)?/, '')
          .replace(
            /<p>→\s*(\S+?)<\/p>|→\s*(https?:\/\/\S+?)(?=<\/p>)/g,
            (x, a, b) => `<a class="more" href="${a || b}">${a || b}</a>`
          )
        return `<aside class="callout ${TONE[m[1].toUpperCase()] || 'info'}">${inner}</aside>\n`
      },
      code({ text, lang }) {
        if (lang !== 'sanity') return `<pre><code>${esc(text)}</code></pre>\n`
        try {
          const o = JSON.parse(text)
          if (o._type === 'cta' && o.href)
            return `<p><a class="button" href="${esc(o.href)}">${esc(o.label || o.href)}</a></p>\n`
          if (o._type === 'embed' && o.url)
            return `<p><a class="embed" href="${esc(o.url)}">${esc(o.title || o.url)}</a></p>\n`
        } catch {}
        return ''
      },
      html({ text }) {
        return /^\s*<!--/.test(text) ? '' : text
      },
      image({ href, text }) {
        const w = /^https?:/.test(href) ? null : cssWidth(join(dir, href))
        return `<img src="${esc(href)}" alt="${esc(text)}" loading="lazy"${w ? ` width="${w}"` : ''}>`
      },
      link({ href, tokens }) {
        const inner = this.parser.parseInline(tokens)
        const m = String(href).match(/^(?:\.\.\/)?([a-z0-9-]+)(?:\/(?:index\.md)?)?$/)
        if (m && bySlug.has(m[1])) return `<a href="../${m[1]}/">${inner}</a>`
        return `<a href="${esc(href)}">${inner}</a>`
      }
    }
  })
  return md
}

// ---------- page shell ----------
const C = site.colors
const D = site.dark
const vars = (o) =>
  Object.entries(o)
    .map(([k, v]) => `--${k}:${v}`)
    .join(';')
let logo = site.logo ? cfg.at(site.logo) : null
if (!logo && cfg.dirs.kit && existsSync(cfg.dirs.kit)) {
  const f = readdirSync(cfg.dirs.kit).find((n) => /^logo\.(png|svg|jpe?g|webp)$/i.test(n))
  if (f) logo = join(cfg.dirs.kit, f)
}
const CSS = `:root{${vars(C)};--font:${site.font}}
@media (prefers-color-scheme:dark){:root{${vars(D)}}}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--paper);color:var(--ink);font:16px/1.65 var(--font)}
a{color:var(--accent)}img{max-width:100%;height:auto;border:1px solid var(--line);border-radius:10px;display:block;margin:16px 0}
header.top{border-bottom:1px solid var(--line);background:var(--paper)}
.wrap{max-width:1120px;margin:0 auto;padding:0 16px}
.bar{display:flex;align-items:center;gap:16px;min-height:60px;flex-wrap:wrap}
.brand{display:flex;align-items:center;gap:10px;font-weight:650;color:var(--ink);text-decoration:none}
.brand img{height:28px;width:auto;border:0;margin:0;border-radius:0}
.bar nav{margin-left:auto;display:flex;gap:16px;flex-wrap:wrap}.bar nav a{color:var(--muted);text-decoration:none;font-size:15px}
.hero{background:var(--soft);border-bottom:1px solid var(--line);padding:48px 0 40px;text-align:center}
.hero h1{margin:0 0 20px;font-size:clamp(26px,5vw,36px);line-height:1.2}
.search{position:relative;max-width:620px;margin:0 auto}
.search input{width:100%;font:inherit;padding:13px 16px;border:1px solid var(--line);border-radius:12px;background:var(--paper);color:var(--ink)}
.search input:focus{outline:2px solid var(--accent);outline-offset:1px}
.results{position:absolute;left:0;right:0;top:calc(100% + 6px);background:var(--paper);border:1px solid var(--line);border-radius:12px;text-align:left;z-index:5;max-height:60vh;overflow:auto;box-shadow:0 12px 32px rgba(0,0,0,.12)}
.results a{display:block;padding:10px 16px;text-decoration:none;color:var(--ink);border-bottom:1px solid var(--line)}.results a:last-child{border:0}
.results small{display:block;color:var(--muted)}.results p{margin:0;padding:12px 16px;color:var(--muted)}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:16px;padding-top:32px;padding-bottom:48px}
.card{border:1px solid var(--line);border-radius:14px;padding:20px;background:var(--paper)}
.card h2{margin:0 0 4px;font-size:18px}.card h2 a{color:var(--ink);text-decoration:none}.card .n{color:var(--muted);font-size:14px;margin:0 0 10px}
.card ul{margin:0;padding:0;list-style:none}.card li{padding:4px 0}.card li a{text-decoration:none}
.layout{display:grid;grid-template-columns:220px minmax(0,1fr) 200px;gap:40px;padding-top:32px;padding-bottom:56px}
.side{font-size:14px}.side h3{font-size:12px;text-transform:uppercase;letter-spacing:.06em;color:var(--muted);margin:0 0 8px}
.side ul{list-style:none;margin:0 0 20px;padding:0}.side li{padding:3px 0}.side a{color:var(--muted);text-decoration:none}.side a.on{color:var(--accent);font-weight:600}
.toc{position:sticky;top:16px;align-self:start}
.crumbs{font-size:14px;color:var(--muted);margin-bottom:8px}.crumbs a{color:var(--muted)}
article h1{font-size:clamp(26px,4.5vw,34px);line-height:1.2;margin:0 0 8px}
article .meta{color:var(--muted);font-size:14px;margin:0 0 24px}
article h2{font-size:22px;margin:36px 0 8px}article h3{font-size:18px;margin:28px 0 6px}
article table{border-collapse:collapse;width:100%;display:block;overflow-x:auto;margin:16px 0}article th,article td{border:1px solid var(--line);padding:8px 10px;text-align:left;vertical-align:top}article th{background:var(--soft)}
article pre{background:var(--soft);padding:12px;border-radius:8px;overflow:auto}
blockquote{margin:16px 0;padding:4px 16px;border-left:3px solid var(--line);color:var(--muted)}
.callout{margin:20px 0;padding:12px 16px;border-radius:10px;border:1px solid var(--line);background:var(--soft)}
.callout p{margin:6px 0}.callout.warning{border-color:#e0a100}.callout.success{border-color:#1f9d55}.callout.info{border-color:var(--accent)}
.button{display:inline-block;padding:10px 16px;border-radius:10px;background:var(--accent);color:var(--paper);text-decoration:none;font-weight:600}
.badge{display:inline-block;font-size:12px;padding:2px 8px;border-radius:99px;background:#fff3c4;color:#6b5000;vertical-align:middle;margin-left:8px}
details{border:1px solid var(--line);border-radius:10px;padding:10px 14px;margin:8px 0}summary{cursor:pointer;font-weight:600}
.related ul{padding-left:20px}
footer{border-top:1px solid var(--line);color:var(--muted);font-size:14px;padding:24px 0}
footer .wrap{display:flex;gap:16px;flex-wrap:wrap;justify-content:space-between}
@media (max-width:1000px){.layout{grid-template-columns:200px minmax(0,1fr)}.toc{display:none}}
@media (max-width:720px){.layout{grid-template-columns:minmax(0,1fr);gap:24px}.side{order:2}}`

const SEARCH_JS = `(function(){var i=document.getElementById('q'),r=document.getElementById('r');if(!i||!window.HC)return;var root=i.getAttribute('data-root');
function norm(s){return (s||'').toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g,'')}
i.addEventListener('input',function(){var q=norm(i.value).trim();if(!q){r.hidden=true;r.innerHTML='';return}var w=q.split(/\\s+/);
var hits=HC.items.map(function(a){var t=norm(a.t),s=0;w.forEach(function(x){if(t.indexOf(x)>=0)s+=5;if(norm(a.q).indexOf(x)>=0)s+=3;if(norm(a.x).indexOf(x)>=0)s+=1});return[s,a]}).filter(function(h){return h[0]>0}).sort(function(a,b){return b[0]-a[0]}).slice(0,8);
r.hidden=false;r.innerHTML=hits.length?hits.map(function(h){return '<a href="'+root+h[1].u+'">'+h[1].t.replace(/</g,'&lt;')+'<small>'+h[1].c.replace(/</g,'&lt;')+'</small></a>'}).join(''):'<p>'+HC.none+'</p>'});
document.addEventListener('click',function(e){if(!r.contains(e.target)&&e.target!==i)r.hidden=true})})();`

function page({ depth, title: pageTitle, description, body, jsonld = [], canonical }) {
  const root = depth ? '../'.repeat(depth) : './'
  const links = (site.links || [])
    .map((l) => `<a href="${esc(l.url)}">${esc(l.label)}</a>`)
    .join('')
  const brand = logo ? `<img src="${root}assets/logo${extname(logo)}" alt="">` : ''
  const credit = cfg.credit
    ? `<span>${t.credit} <a href="${REPO}">Self-Updating Help Center</a> (${t.open})</span>`
    : ''
  return `<!doctype html>
<html lang="${esc(cfg.language)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(pageTitle)}</title>
${description ? `<meta name="description" content="${esc(description)}">\n<meta property="og:description" content="${esc(description)}">` : ''}
<meta property="og:title" content="${esc(pageTitle)}">
${canonical ? `<link rel="canonical" href="${esc(canonical)}">` : ''}
<link rel="stylesheet" href="${root}assets/site.css">
${jsonld.map((j) => `<script type="application/ld+json">${JSON.stringify(j).replace(/</g, '\\u003c')}</script>`).join('\n')}
</head>
<body>
<header class="top"><div class="wrap bar"><a class="brand" href="${root}">${brand}<span>${esc(title)}</span></a><nav>${links}</nav></div></header>
${body}
<footer><div class="wrap"><span>© ${new Date().getFullYear()} ${esc(cfg.identity.company || cfg.product.name)}</span>${credit}</div></footer>
<script src="${root}assets/search-index.js"></script>
<script src="${root}assets/search.js"></script>
</body>
</html>
`
}
const searchBox = (root) =>
  `<div class="search"><input id="q" type="search" placeholder="${esc(t.search)}" aria-label="${esc(t.search)}" autocomplete="off" data-root="${root}"><div id="r" class="results" hidden></div></div>`
const abs = (p) => (site.baseUrl ? site.baseUrl.replace(/\/$/, '') + '/' + p : null)
const dateOf = (v) =>
  v instanceof Date ? v.toISOString().slice(0, 10) : v ? String(v).slice(0, 10) : ''

// ---------- build ----------
// only ever empties a folder this script built (it leaves a marker), never the project or the articles
const MARK = '.built-by-help-center'
if (out === cfg.project || cfg.dirs.articles.startsWith(out + '/') || out === cfg.dirs.articles)
  die(
    'build-site',
    `refusing to build into ${out}: it holds your project or articles (set paths.site to its own folder)`
  )
if (existsSync(out) && readdirSync(out).length) {
  if (!existsSync(join(out, MARK)))
    die(
      'build-site',
      `${out} isn't empty and wasn't built by this script: pick another paths.site or --out, or empty it yourself`
    )
  rmSync(out, { recursive: true })
}
mkdirSync(join(out, 'assets'), { recursive: true })
writeFileSync(
  join(out, MARK),
  'Built by build-site.mjs. The whole folder is rebuilt on every run: edit the Markdown articles, not these files.\n'
)
writeFileSync(join(out, 'assets', 'site.css'), CSS)
writeFileSync(join(out, 'assets', 'search.js'), SEARCH_JS)
if (logo) cpSync(logo, join(out, 'assets', `logo${extname(logo)}`))

const index = []
const sidebar = (current, depth) =>
  catList
    .map(
      (c) =>
        `<h3>${esc(c.name)}</h3><ul>${c.items.map((a) => `<li><a ${a.slug === current ? 'class="on" ' : ''}href="${'../'.repeat(depth)}${a.slug}/">${esc(a.data.title)}</a></li>`).join('')}</ul>`
    )
    .join('')

for (const c of catList) {
  for (const a of c.items) {
    const toc = []
    const html = renderer(toc, a.dir).parse(a.body)
    const d = a.data
    const faq = (d.faq || []).filter((q) => q?.q && q?.a)
    const related = []
      .concat(d.related || [])
      .map((s) => bySlug.get(s))
      .filter(Boolean)
    const updated = dateOf(d.updated)
    const jsonld = [
      {
        '@context': 'https://schema.org',
        '@type': 'TechArticle',
        headline: d.title,
        description: d.seoDescription || d.excerpt,
        dateModified: updated || undefined,
        datePublished: dateOf(d.publishedAt) || undefined,
        inLanguage: cfg.language,
        ...(abs(`${a.slug}/`) ? { url: abs(`${a.slug}/`) } : {})
      },
      {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { name: title, item: abs('') },
          { name: c.name, item: abs(`category/${c.slug}/`) },
          { name: d.title, item: abs(`${a.slug}/`) }
        ].map((x, i) => ({
          '@type': 'ListItem',
          position: i + 1,
          name: x.name,
          ...(x.item ? { item: x.item } : {})
        }))
      }
    ]
    if (faq.length)
      jsonld.push({
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: faq.map((q) => ({
          '@type': 'Question',
          name: q.q,
          acceptedAnswer: { '@type': 'Answer', text: q.a }
        }))
      })
    const body = `<main class="wrap layout">
<nav class="side" aria-label="${esc(t.all)}">${sidebar(a.slug, 1)}</nav>
<article>
<div class="crumbs"><a href="../">${esc(t.home)}</a> › <a href="../category/${c.slug}/">${esc(c.name)}</a></div>
<h1>${esc(d.title)}${d.status !== 'published' ? `<span class="badge">${t.draft}</span>` : ''}</h1>
${updated ? `<p class="meta">${t.updated} ${updated}</p>` : ''}
${html}
${faq.length ? `<h2 id="faq">${t.faq}</h2>${faq.map((q) => `<details><summary>${esc(q.q)}</summary><p>${esc(q.a)}</p></details>`).join('')}` : ''}
${related.length ? `<section class="related"><h2>${t.related}</h2><ul>${related.map((r) => `<li><a href="../${r.slug}/">${esc(r.data.title)}</a></li>`).join('')}</ul></section>` : ''}
</article>
<nav class="toc side">${
      toc.filter((h) => h.depth === 2).length > 1
        ? `<h3>${t.toc}</h3><ul>${toc
            .filter((h) => h.depth === 2)
            .map((h) => `<li><a href="#${h.id}">${esc(h.text)}</a></li>`)
            .join('')}</ul>`
        : ''
    }</nav>
</main>`
    const dir = join(out, a.slug)
    mkdirSync(dir, { recursive: true })
    writeFileSync(
      join(dir, 'index.html'),
      page({
        depth: 1,
        title: `${d.seoTitle || d.title}${cfg.seo.titleSuffix || ''}`,
        description: d.seoDescription || d.excerpt,
        body,
        jsonld,
        canonical: abs(`${a.slug}/`)
      })
    )
    if (existsSync(join(a.dir, 'images')) && a.path.endsWith('index.md'))
      cpSync(join(a.dir, 'images'), join(dir, 'images'), { recursive: true })
    index.push({
      t: d.title,
      q: d.question || '',
      x: `${d.excerpt || ''} ${a.body
        .replace(/[#>*`|!\[\]()_-]/g, ' ')
        .replace(/\s+/g, ' ')
        .slice(0, 600)}`,
      c: c.name,
      u: `${a.slug}/`
    })
  }
  const body = `<main class="wrap layout"><nav class="side">${sidebar(null, 2)}</nav><section>
<div class="crumbs"><a href="../../">${esc(t.home)}</a></div><h1>${esc(c.name)}</h1><p class="meta">${t.articles(c.items.length)}</p>
<ul>${c.items.map((a) => `<li><a href="../../${a.slug}/">${esc(a.data.title)}</a>${a.data.excerpt ? `<br><span style="color:var(--muted)">${esc(a.data.excerpt)}</span>` : ''}</li>`).join('')}</ul></section></main>`
  mkdirSync(join(out, 'category', c.slug), { recursive: true })
  writeFileSync(
    join(out, 'category', c.slug, 'index.html'),
    page({ depth: 2, title: `${c.name} · ${title}`, body, canonical: abs(`category/${c.slug}/`) })
  )
}

const home = `<section class="hero"><div class="wrap"><h1>${esc(t.hero)}</h1>${searchBox('./')}</div></section>
<main class="wrap grid">${catList
  .map(
    (c) =>
      `<section class="card"><h2><a href="category/${c.slug}/">${esc(c.name)}</a></h2><p class="n">${t.articles(c.items.length)}</p><ul>${c.items
        .slice(0, 6)
        .map((a) => `<li><a href="${a.slug}/">${esc(a.data.title)}</a></li>`)
        .join('')}</ul></section>`
  )
  .join('')}</main>`
writeFileSync(
  join(out, 'index.html'),
  page({
    depth: 0,
    title,
    description: `${title}: ${t.articles(articles.length)}`,
    body: home,
    canonical: abs('')
  })
)
writeFileSync(
  join(out, 'assets', 'search-index.js'),
  `window.HC=${JSON.stringify({ none: t.none, items: index }).replace(/</g, '\\u003c')};\n`
)

if (site.baseUrl) {
  const urls = [
    '',
    ...catList.map((c) => `category/${c.slug}/`),
    ...articles.map((a) => `${a.slug}/`)
  ]
  writeFileSync(
    join(out, 'sitemap.xml'),
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${esc(abs(u))}</loc></url>`).join('\n')}\n</urlset>\n`
  )
  writeFileSync(
    join(out, 'llms.txt'),
    `# ${title}\n\n${catList.map((c) => `## ${c.name}\n\n${c.items.map((a) => `- [${a.data.title}](${abs(`${a.slug}/`)})${a.data.excerpt ? `: ${a.data.excerpt}` : ''}`).join('\n')}`).join('\n\n')}\n`
  )
}

console.log(
  `built ${relative(cfg.project, out) || out}/: ${articles.length} article(s) in ${catList.length} categor${catList.length === 1 ? 'y' : 'ies'}${drafts ? ' (drafts included)' : ''}${site.baseUrl ? ', sitemap.xml, llms.txt' : ''}`
)
if (args.includes('--open')) {
  const file = join(out, 'index.html')
  execFile(
    process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'explorer' : 'xdg-open',
    [file],
    () => {}
  )
  console.log(`opening ${file}`)
}
