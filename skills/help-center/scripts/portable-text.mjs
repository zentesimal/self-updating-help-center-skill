// Markdown ⇄ Portable Text (Sanity's rich text), for the article body.
//
// Markdown            Portable Text
// ## / ###            block style h2 / h3 (a # heading becomes h2, #### and deeper h3)
// paragraph           block style normal; **strong**, *em*, [links](…) as marks and markDefs
// - / 1. lists        blocks with listItem bullet / number and level (nested lists: level + 1)
// ![alt](src)         image block {asset, alt} (alone in its paragraph)
// > [!NOTE] text      callout {tone: info}; [!TIP] → success; [!WARNING] / [!CAUTION] / [!IMPORTANT] → warning;
//                     a last line "→ https://…" becomes the callout's href
// > text              quote {text}; a last line "— Name" becomes attribution
// | table |           table {headerRows: 1, rows: [{cells: [{value: [block]}]}]}
// ```sanity {…}```    any other object (cta, embed, …) kept verbatim as JSON, so pull → push never loses a block
// <!-- … -->          dropped (screenshot placeholders and notes)
import { randomBytes } from 'node:crypto'
import { need } from './config.mjs'

const { marked } = await need('marked')

export const key = () => randomBytes(6).toString('hex')

const TONES = {
  NOTE: 'info',
  INFO: 'info',
  TIP: 'success',
  SUCCESS: 'success',
  WARNING: 'warning',
  CAUTION: 'warning',
  IMPORTANT: 'warning'
}
const TONE_TAG = { info: 'NOTE', success: 'TIP', warning: 'WARNING' }

const decode = (s) =>
  String(s)
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")

/** Inline tokens → {children, markDefs, images}. */
function inline(tokens, marks = [], ctx = { markDefs: [], images: [] }, out = []) {
  for (const t of tokens || []) {
    if (t.type === 'text' || t.type === 'escape') {
      if (t.tokens?.length && t.type === 'text') inline(t.tokens, marks, ctx, out)
      else out.push({ _type: 'span', _key: key(), text: decode(t.text), marks: [...marks] })
    } else if (t.type === 'strong') inline(t.tokens, [...marks, 'strong'], ctx, out)
    else if (t.type === 'em') inline(t.tokens, [...marks, 'em'], ctx, out)
    else if (t.type === 'del') inline(t.tokens, marks, ctx, out)
    else if (t.type === 'codespan')
      out.push({ _type: 'span', _key: key(), text: decode(t.text), marks: [...marks] })
    else if (t.type === 'br')
      out.push({ _type: 'span', _key: key(), text: '\n', marks: [...marks] })
    else if (t.type === 'link') {
      const k = key()
      ctx.markDefs.push({ _type: 'link', _key: k, href: t.href })
      inline(t.tokens, [...marks, k], ctx, out)
    } else if (t.type === 'image') ctx.images.push({ src: t.href, alt: t.text || '' })
    else if (t.type === 'html') continue
    else if (t.raw) out.push({ _type: 'span', _key: key(), text: decode(t.raw), marks: [...marks] })
  }
  return { children: out, ...ctx }
}

function textBlock(tokens, extra = {}) {
  const { children, markDefs, images } = inline(tokens)
  const merged = children.filter((c) => c.text !== '')
  const block = merged.length
    ? { _type: 'block', _key: key(), style: 'normal', markDefs, children: merged, ...extra }
    : null
  return { block, images }
}

const plainText = (tokens) =>
  inline(tokens)
    .children.map((c) => c.text)
    .join('')

/**
 * Markdown → Portable Text blocks. `image(src, alt)` returns the image object for a picture (e.g. with an asset
 * reference); `warn(msg)` collects what couldn't be converted.
 */
export function toPortableText(md, { image, warn = () => {} }) {
  const blocks = []
  const pushImages = (imgs) =>
    imgs.forEach((i) => blocks.push({ _key: key(), ...image(i.src, i.alt) }))
  const list = (tok, level) => {
    for (const item of tok.items) {
      const [first, ...rest] = item.tokens
      const head =
        first?.type === 'text' || first?.type === 'paragraph'
          ? first.tokens || [{ type: 'text', text: first.text }]
          : []
      const { block, images } = textBlock(head, {
        listItem: tok.ordered ? 'number' : 'bullet',
        level
      })
      if (block) blocks.push(block)
      pushImages(images)
      for (const sub of first && !head.length ? item.tokens : rest) {
        if (sub.type === 'list') list(sub, level + 1)
        else if (sub.type === 'text' || sub.type === 'paragraph') {
          const r = textBlock(sub.tokens || [{ type: 'text', text: sub.text }], {
            listItem: tok.ordered ? 'number' : 'bullet',
            level
          })
          if (r.block) blocks.push(r.block)
          pushImages(r.images)
        } else if (sub.type !== 'space') walk([sub])
      }
    }
  }
  const walk = (tokens) => {
    for (const t of tokens) {
      if (t.type === 'space' || t.type === 'hr' || t.type === 'def') continue
      if (t.type === 'html') {
        if (!/^\s*<!--[\s\S]*-->\s*$/.test(t.raw))
          warn(`raw HTML dropped: ${t.raw.trim().slice(0, 60)}`)
        continue
      }
      if (t.type === 'heading') {
        const style = t.depth <= 2 ? 'h2' : 'h3'
        if (t.depth === 1) warn(`"# ${t.text}" became an h2 (the title is the page's only h1)`)
        const { block } = textBlock(t.tokens, { style })
        if (block) blocks.push({ ...block, style })
      } else if (t.type === 'paragraph') {
        const { block, images } = textBlock(t.tokens)
        if (block && block.children.some((c) => c.text.trim())) blocks.push(block)
        pushImages(images)
      } else if (t.type === 'list') list(t, 1)
      else if (t.type === 'blockquote') {
        const raw = t.text.trim()
        const m = raw.match(/^\[!(\w+)\]\s*\n?([\s\S]*)$/)
        if (m) {
          let text = m[2].trim()
          let href
          const h = text.match(/\n?→\s*(\S+)\s*$/)
          if (h) {
            href = h[1]
            text = text.slice(0, h.index).trim()
          }
          blocks.push({
            _type: 'callout',
            _key: key(),
            tone: TONES[m[1].toUpperCase()] || 'info',
            text: stripMd(text),
            ...(href ? { href } : {})
          })
        } else {
          let text = raw
          let attribution
          const a = text.match(/\n+\s*(?:—|--)\s*(.+)$/)
          if (a) {
            attribution = a[1].trim()
            text = text.slice(0, a.index).trim()
          }
          blocks.push({
            _type: 'quote',
            _key: key(),
            text: stripMd(text),
            ...(attribution ? { attribution } : {})
          })
        }
      } else if (t.type === 'table') {
        const cellOf = (c) => ({
          _type: 'cell',
          _key: key(),
          value: [
            textBlock(c.tokens).block || {
              _type: 'block',
              _key: key(),
              style: 'normal',
              markDefs: [],
              children: [{ _type: 'span', _key: key(), text: '', marks: [] }]
            }
          ]
        })
        blocks.push({
          _type: 'table',
          _key: key(),
          headerRows: 1,
          rows: [t.header, ...t.rows].map((r) => ({
            _type: 'row',
            _key: key(),
            cells: r.map(cellOf)
          }))
        })
      } else if (t.type === 'code') {
        if (t.lang === 'sanity') {
          try {
            const obj = JSON.parse(t.text)
            blocks.push({ _key: key(), ...obj })
          } catch (e) {
            warn(`a sanity block isn't valid JSON: ${e.message}`)
          }
        } else {
          warn('a code block became a plain paragraph (the schema has no code block)')
          blocks.push({
            _type: 'block',
            _key: key(),
            style: 'normal',
            markDefs: [],
            children: [{ _type: 'span', _key: key(), text: t.text, marks: [] }]
          })
        }
      } else warn(`unsupported Markdown (${t.type}) dropped`)
    }
  }
  walk(marked.lexer(md))
  return blocks
}

const stripMd = (s) =>
  s
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/(^|\W)\*(.+?)\*(?=\W|$)/g, '$1$2')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1 ($2)')

/** Portable Text spans → Markdown inline text. */
function spans(block) {
  const defs = Object.fromEntries((block.markDefs || []).map((d) => [d._key, d]))
  let out = ''
  for (const c of block.children || []) {
    let t = String(c.text || '').replace(/([*_`[\]])/g, '\\$1')
    if (!t.trim()) {
      out += t
      continue
    }
    const marks = c.marks || []
    const lead = t.match(/^\s*/)[0]
    const trail = t.match(/\s*$/)[0]
    t = t.trim()
    if (marks.includes('em')) t = `*${t}*`
    if (marks.includes('strong')) t = `**${t}**`
    if (marks.includes('code')) t = `\`${t}\``
    for (const m of marks) if (defs[m]?.href) t = `[${t}](${defs[m].href})`
    out += lead + t + trail
  }
  return out
}

/**
 * Portable Text → Markdown. `image(block, n)` returns the picture's src (e.g. after downloading it), or null.
 */
export function toMarkdown(blocks, { image = () => null } = {}) {
  const out = []
  let n = 0
  let prevList = false
  const counters = []
  for (const b of blocks || []) {
    const isList = b._type === 'block' && b.listItem
    if (prevList && !isList) out.push('')
    if (b._type === 'block') {
      if (b.listItem) {
        const level = b.level || 1
        counters.length = level
        counters[level - 1] = (counters[level - 1] || 0) + 1
        const marker = b.listItem === 'number' ? `${counters[level - 1]}.` : '-'
        out.push(`${'   '.repeat(level - 1)}${marker} ${spans(b)}`)
      } else {
        counters.length = 0
        const s = spans(b)
        if (b.style === 'h2') out.push(`## ${s}`, '')
        else if (b.style === 'h3') out.push(`### ${s}`, '')
        else if (b.style === 'h4' || b.style === 'h5' || b.style === 'h6') out.push(`### ${s}`, '')
        else if (b.style === 'blockquote') out.push(`> ${s}`, '')
        else if (s.trim()) out.push(s, '')
      }
    } else if (b._type === 'image') {
      n++
      const src = image(b, n)
      if (src) out.push(`![${(b.alt || '').replace(/[[\]]/g, '')}](${src})`, '')
      else out.push('```sanity', JSON.stringify(withoutKeys(b)), '```', '')
    } else if (b._type === 'callout') {
      out.push(
        `> [!${TONE_TAG[b.tone] || 'NOTE'}]`,
        ...String(b.text || '')
          .split('\n')
          .map((l) => `> ${l}`)
      )
      if (b.href) out.push(`> → ${b.href}`)
      out.push('')
    } else if (b._type === 'quote') {
      out.push(
        ...String(b.text || '')
          .split('\n')
          .map((l) => `> ${l}`)
      )
      if (b.attribution) out.push('>', `> — ${b.attribution}`)
      out.push('')
    } else if (b._type === 'table') {
      const rows = (b.rows || []).map((r) =>
        (r.cells || []).map((c) =>
          (c.value || []).map(spans).join(' ').replace(/\|/g, '\\|').replace(/\n/g, ' ')
        )
      )
      if (rows.length) {
        const w = Math.max(...rows.map((r) => r.length))
        const pad = (r) => [...r, ...Array(w - r.length).fill('')]
        out.push(
          `| ${pad(rows[0]).join(' | ')} |`,
          `| ${Array(w).fill('---').join(' | ')} |`,
          ...rows.slice(1).map((r) => `| ${pad(r).join(' | ')} |`),
          ''
        )
      }
    } else out.push('```sanity', JSON.stringify(withoutKeys(b)), '```', '')
    prevList = isList
  }
  return (
    out
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim() + '\n'
  )
}

// the block without its own _key (a new one is made on push); nested keys stay, Sanity needs them in arrays
function withoutKeys(o) {
  const { _key, ...rest } = o
  return rest
}
