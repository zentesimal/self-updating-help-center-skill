// A small RFC 4180 CSV reader and writer (quotes, commas and newlines inside quoted fields, a UTF-8 BOM).
// Rows are objects keyed by header; the header order (including columns the scripts don't know) is kept on write.
import { readFileSync, writeFileSync } from 'node:fs'

const QUOTED = Symbol('quoted')

/** Parses CSV text into {header: string[], rows: object[]}. */
export function parseCsv(text) {
  text = text.replace(/^﻿/, '')
  const records = []
  const quotedCells = [] // per record, the indexes of cells that were quoted (kept on write, so diffs stay small)
  let rec = []
  let recQuoted = new Set()
  let field = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"'
          i++
        } else quoted = false
      } else field += c
    } else if (c === '"' && field === '') {
      quoted = true
      recQuoted.add(rec.length)
    } else if (c === ',') {
      rec.push(field)
      field = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++
      rec.push(field)
      records.push(rec)
      quotedCells.push(recQuoted)
      rec = []
      recQuoted = new Set()
      field = ''
    } else field += c
  }
  if (field !== '' || rec.length) {
    rec.push(field)
    records.push(rec)
    quotedCells.push(recQuoted)
  }
  const keep = records.map((r, i) => i).filter((i) => records[i].some((v) => v.trim() !== ''))
  const eol = text.includes('\r\n') ? '\r\n' : '\n' // a sheet saved with Windows line endings keeps them
  if (!keep.length) return { header: [], rows: [], eol }
  const header = records[keep[0]].map((h) => h.trim())
  const rows = keep.slice(1).map((i) => {
    const row = Object.fromEntries(header.map((h, j) => [h, records[i][j] ?? '']))
    const q = new Set([...quotedCells[i]].map((j) => header[j]))
    Object.defineProperty(row, QUOTED, { value: q, enumerable: false })
    return row
  })
  return { header, rows, eol }
}

const cell = (v, force) => {
  const s = v == null ? '' : String(v)
  return force || /[",\r\n]/.test(s) || /^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** Serialises rows with the given header (plus any new keys found in rows, appended in order). */
export function toCsv(header, rows, eol = '\n') {
  const cols = [...header]
  for (const r of rows) for (const k of Object.keys(r)) if (!cols.includes(k)) cols.push(k)
  const head = cols.map((c) => cell(c)).join(',')
  return (
    [head, ...rows.map((r) => cols.map((c) => cell(r[c], r[QUOTED]?.has(c))).join(','))].join(eol) +
    eol
  )
}

export const readCsv = (path) => parseCsv(readFileSync(path, 'utf8'))
export const writeCsv = (path, header, rows, eol) => writeFileSync(path, toCsv(header, rows, eol))
