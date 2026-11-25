#!/usr/bin/env node
// Reads ticket or chat exports, strips personal data, and writes one redacted line per conversation for the agent
// to read and group into article ideas. The raw export never leaves the tickets folder.
//
// usage:
//   tickets.mjs [file|folder …] [--map subject=Title,body=Description,date=Created,tags=Tags] [--since 2026-01-01]
//               [--max-chars 1200] [--out <file>]
//
// Input: CSV, JSON (an array, or {tickets|conversations|data|results: […]}) or JSONL, from any helpdesk (Zendesk,
// Intercom, Crisp, Freshdesk, HubSpot, Help Scout, a chat widget…). With no file, it reads every export in the
// config's paths.tickets folder. Columns are found by name (subject/title, body/description/message/text/content,
// created/date, tags/labels); --map names them when they're called something else. A JSON message list
// (messages/parts/conversation_parts) is joined into one text, customer side first.
//
// Output: <work>/tickets.redacted.jsonl ({n, date, subject, text, tags}) and a summary on stdout: how many, the
// date range, and the most common words and pairs of words, as a first hint for grouping.
//
// Redaction (before anything is written): emails, phone numbers, URLs with query strings or tokens, long numbers
// (orders, cards, ids), IBANs, and the name after a greeting or before a sign-off ("Hi Anna," / "Thanks,\nAnna").
// It's a best effort: the skill still never quotes a ticket, it paraphrases and counts.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { extname, join, relative, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { die, flag, isDir, loadConfig } from './config.mjs'
import { parseCsv } from './csv.mjs'

const NAMES = {
  subject: ['subject', 'title', 'summary', 'topic', 'asunto', 'titulo', 'título'],
  body: [
    'body',
    'description',
    'message',
    'text',
    'content',
    'first_message',
    'comment',
    'question',
    'descripcion',
    'descripción',
    'mensaje'
  ],
  date: [
    'created_at',
    'created',
    'date',
    'createdat',
    'created_date',
    'timestamp',
    'fecha',
    'creado'
  ],
  tags: ['tags', 'labels', 'tag', 'segments', 'categories', 'etiquetas']
}

const GREETING =
  /\b(hi|hello|hey|dear|hola|buenas|buenos días|estimad[oa]|bonjour|hallo|ciao|olá)[ ,]+([A-ZÁÉÍÓÚÑÄÖÜ][\p{L}'-]+)(\s+[A-ZÁÉÍÓÚÑÄÖÜ][\p{L}'-]+)?/giu
const SIGNOFF =
  /\b(thanks|thank you|regards|best|cheers|saludos|gracias|un saludo|atentamente|cordialement|grüße|merci)([,!.]?\s*\n+\s*)([A-ZÁÉÍÓÚÑÄÖÜ][\p{L}'-]+(?:\s+[A-ZÁÉÍÓÚÑÄÖÜ][\p{L}'-]+)?)/giu

const NOT_NAMES = new Set(
  'there team all everyone support guys folks again again, sir madam i we you it this the equipo todos soporte'.split(
    ' '
  )
)
// the greeting regexes ignore case to catch "hi"/"Hi"; the name itself must start with a capital letter
const isName = (w) => /^\p{Lu}/u.test(w || '') && !NOT_NAMES.has(String(w).toLowerCase())

/** Removes personal data from a text. */
export function redact(text) {
  return String(text || '')
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[email]')
    .replace(/\bhttps?:\/\/[^\s)>\]]+/g, (u) => {
      try {
        const x = new URL(u)
        return x.search || /[A-Za-z0-9_-]{24,}/.test(x.pathname)
          ? `[link to ${x.host}]`
          : `${x.host}${x.pathname === '/' ? '' : x.pathname}`
      } catch {
        return '[link]'
      }
    })
    .replace(/\b[A-Z]{2}\d{2}(?:\s?[A-Z0-9]{4}){3,7}\b/g, '[iban]')
    .replace(/(?:\+\d{1,3}[\s.-]?)?(?:\(?\d{2,4}\)?[\s.-]?){2,4}\d{2,4}/g, (m) =>
      m.replace(/\D/g, '').length >= 9 ? '[phone]' : m
    )
    .replace(/\b\d{6,}\b/g, '[number]')
    .replace(GREETING, (m, g, name) => (isName(name) ? `${g} [name]` : m))
    .replace(SIGNOFF, (m, s, gap, name) => (isName(name) ? `${s}${gap}[name]` : m))
}

const lower = (o) =>
  Object.fromEntries(
    Object.entries(o).map(([k, v]) => [k.toLowerCase().replace(/[\s-]+/g, '_'), v])
  )
function pick(rec, key, map) {
  if (map[key]) return rec[map[key]] ?? lower(rec)[map[key].toLowerCase()]
  const l = lower(rec)
  for (const n of NAMES[key]) if (l[n] != null && l[n] !== '') return l[n]
  return undefined
}
function messagesText(rec) {
  const list =
    rec.messages ||
    rec.parts ||
    rec.conversation_parts?.conversation_parts ||
    rec.conversation_parts ||
    rec.comments
  if (!Array.isArray(list)) return undefined
  const fromCustomer = (m) =>
    /user|customer|contact|lead|visitor|requester|end-user/i.test(
      String(m.from || m.author?.type || m.role || m.sender || m.author_type || '')
    )
  const txt = (m) =>
    String(m.body || m.text || m.content || m.message || m.plain_body || '').replace(
      /<[^>]+>/g,
      ' '
    )
  const ordered = [...list.filter(fromCustomer), ...list.filter((m) => !fromCustomer(m))]
  return ordered.map(txt).filter(Boolean).join('\n---\n')
}

function loadFile(path) {
  const text = readFileSync(path, 'utf8')
  const ext = extname(path).toLowerCase()
  if (ext === '.csv') return parseCsv(text).rows
  if (ext === '.jsonl' || ext === '.ndjson')
    return text
      .split(/\n+/)
      .filter((l) => l.trim())
      .map((l) => JSON.parse(l))
  if (ext === '.json') {
    const j = JSON.parse(text)
    if (Array.isArray(j)) return j
    for (const k of ['tickets', 'conversations', 'data', 'results', 'items', 'records'])
      if (Array.isArray(j[k])) return j[k]
    throw new Error(
      `${path}: no list of tickets found (expected an array, or tickets / conversations / data: […])`
    )
  }
  return []
}

const STOP = new Set(
  'cheers regards best ref a an the and or but if to of in on at for from with by is are was were be been being it its this that these those i you we they he she me my our your their them us do does did not no yes can could would should will just so as how what when where why which who there here have has had get got am please hi hello thanks thank regards also any all some more one about into out up down than then too very need want like use using been [name] [email] [phone] [number] [link] el la los las un una y o de del en con por para que es no si se lo al como mi su sus me te le hola gracias pero muy ya hay está esta este'.split(
    ' '
  )
)
function topTerms(texts, n = 25) {
  const words = new Map()
  const pairs = new Map()
  for (const t of texts) {
    const toks =
      t
        .toLowerCase()
        .replace(/\[[a-z ]+\]/g, ' ')
        .match(/[\p{L}\d][\p{L}\d'-]{2,}/gu) || []
    const seenW = new Set()
    const seenP = new Set()
    toks.forEach((w, i) => {
      if (STOP.has(w) || /^\d+$/.test(w)) return
      if (!seenW.has(w)) (words.set(w, (words.get(w) || 0) + 1), seenW.add(w))
      const nx = toks[i + 1]
      if (nx && !STOP.has(nx)) {
        const p = `${w} ${nx}`
        if (!seenP.has(p)) (pairs.set(p, (pairs.get(p) || 0) + 1), seenP.add(p))
      }
    })
  }
  const top = (m) =>
    [...m]
      .filter(([, c]) => c > 1)
      .sort((a, b) => b[1] - a[1])
      .slice(0, n)
  return { words: top(words), pairs: top(pairs) }
}

// ---------- CLI ----------
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2)
  let cfg
  try {
    cfg = loadConfig(args)
  } catch (e) {
    die('tickets', e.message)
  }
  const skipNext = new Set(['--map', '--since', '--max-chars', '--out', '--config'])
  const inputs = args.filter((a, i) => !a.startsWith('--') && !skipNext.has(args[i - 1]))
  const sources = inputs.length ? inputs.map((p) => resolve(p)) : [cfg.dirs.tickets]
  const files = []
  for (const s of sources) {
    if (!existsSync(s))
      die(
        'tickets',
        `not found: ${s}${inputs.length ? '' : ' (put your helpdesk export there, or pass a file)'}`
      )
    if (isDir(s))
      for (const f of readdirSync(s).sort()) {
        if (/\.(csv|json|jsonl|ndjson)$/i.test(f) && !f.includes('redacted')) files.push(join(s, f))
      }
    else files.push(s)
  }
  if (!files.length)
    die(
      'tickets',
      `no CSV, JSON or JSONL export in ${sources.map((s) => relative(cfg.project, s)).join(', ')}`
    )
  const map = Object.fromEntries(
    (flag(args, '--map', '') || '')
      .split(',')
      .filter(Boolean)
      .map((kv) => kv.split('=').map((x) => x.trim()))
  )
  const since = flag(args, '--since')
  const maxChars = Number(flag(args, '--max-chars', 1200))
  const out = resolve(flag(args, '--out', join(cfg.dirs.work, 'tickets.redacted.jsonl')))

  const lines = []
  let skipped = 0
  for (const f of files) {
    let recs
    try {
      recs = loadFile(f)
    } catch (e) {
      die('tickets', e.message)
    }
    for (const rec of recs) {
      const subject = pick(rec, 'subject', map)
      let body = pick(rec, 'body', map)
      if (typeof body !== 'string')
        body = messagesText(rec) ?? (body == null ? '' : JSON.stringify(body))
      const dateRaw = pick(rec, 'date', map)
      const d = dateRaw
        ? new Date(typeof dateRaw === 'number' && dateRaw < 1e12 ? dateRaw * 1000 : dateRaw)
        : null
      const date = d && !isNaN(d) ? d.toISOString().slice(0, 10) : ''
      if (since && date && date < since) continue
      const text = redact(
        String(body)
          .replace(/<[^>]+>/g, ' ')
          .replace(/[ \t]+/g, ' ')
          .trim()
      ).slice(0, maxChars)
      if (!text && !subject) {
        skipped++
        continue
      }
      let tags = pick(rec, 'tags', map)
      if (Array.isArray(tags))
        tags = tags
          .map((t) => (typeof t === 'string' ? t : t?.name || ''))
          .filter(Boolean)
          .join('; ')
      lines.push({
        n: lines.length + 1,
        date,
        subject: redact(subject || ''),
        text,
        tags: tags ? redact(String(tags)) : ''
      })
    }
  }
  if (!lines.length)
    die(
      'tickets',
      `no conversations with text found${Object.keys(map).length ? '' : ': name the columns with --map subject=…,body=…'}`
    )
  mkdirSync(join(out, '..'), { recursive: true })
  writeFileSync(out, lines.map((l) => JSON.stringify(l)).join('\n') + '\n')

  const dates = lines
    .map((l) => l.date)
    .filter(Boolean)
    .sort()
  const { words, pairs } = topTerms(lines.map((l) => `${l.subject} ${l.text}`))
  console.log(
    `read ${files.length} file(s): ${lines.length} conversations${skipped ? ` (${skipped} empty skipped)` : ''}${dates.length ? `, ${dates[0]} → ${dates.at(-1)}` : ''}`
  )
  console.log(
    `redacted copy: ${relative(cfg.project, out)} (read it in chunks; never quote it in an article)`
  )
  if (!Object.keys(map).length && !lines.some((l) => l.subject))
    console.log('note: no subject column found (use --map subject=<column> if there is one)')
  console.log('\nmost common words: ' + words.map(([w, c]) => `${w} ${c}`).join(' · '))
  console.log('most common pairs: ' + pairs.map(([w, c]) => `${w} ${c}`).join(' · '))
}
