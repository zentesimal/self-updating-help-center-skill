#!/usr/bin/env node
// The files setup touches besides the config, done the same way every time and safe to run again:
//
//   setup.mjs [env] [gitignore] [--commit-site]
//
// env        adds the variable names the config needs to the project's .env (creates it), never a value: the
//            user pastes their own token. Names already there are left alone.
// gitignore  adds the lines that keep personal data and secrets out of git: .env, the work folder (redacted
//            tickets, saved logins, Sanity copies, cloned repos), the raw ticket exports, and the built site
//            (unless --commit-site). With a Sanity Studio in the project: its node_modules and build
//            output. The plan and features sheets stay committed: they're the backlog.
// Both run when no command is given.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { die, loadConfig } from './config.mjs'
import { findStudio } from './sanity-schema.mjs'

const args = process.argv.slice(2)
let cfg
try {
  cfg = loadConfig(args)
} catch (e) {
  die('setup', e.message)
}
const cmds = args.filter((a) => ['env', 'gitignore'].includes(a))
const todo = cmds.length ? cmds : ['env', 'gitignore']

const read = (p) => (existsSync(p) ? readFileSync(p, 'utf8') : '')
function append(path, lines) {
  const text = read(path)
  const gap = !text ? '' : text.endsWith('\n') ? '\n' : '\n\n'
  writeFileSync(path, text + gap + lines.join('\n') + '\n')
}

if (todo.includes('env')) {
  const sanity = cfg.store === 'sanity' || cfg.publish.target === 'sanity'
  const vars = [
    sanity && {
      name: 'SANITY_API_TOKEN',
      lines: [
        '# Sanity token (sanity.io/manage → your project → API → Tokens): Viewer to pull, Editor to push drafts.',
        '# Leave it empty to go through the Sanity MCP instead.',
        'SANITY_API_TOKEN='
      ]
    },
    {
      name: 'CHROMIUM_PATH',
      lines: [
        '# Screenshots: a Chrome or Chromium binary, when `npx playwright install chromium` is not an option.',
        '# CHROMIUM_PATH='
      ]
    }
  ].filter(Boolean)
  const path = join(cfg.project, '.env')
  const text = read(path)
  const missing = vars.filter(
    (v) => !new RegExp(`^\\s*#?\\s*(export\\s+)?${v.name}\\s*=`, 'm').test(text)
  )
  if (missing.length) {
    append(path, ['# help-center skills', ...missing.flatMap((v) => v.lines)])
    console.log(
      `${text ? 'added to' : 'created'} .env: ${missing.map((v) => v.name).join(', ')} (names only: paste your own values)`
    )
  } else console.log('.env: nothing to add')
}

if (todo.includes('gitignore')) {
  const rel = (p) => {
    const r = relative(cfg.project, p)
    return r && !r.startsWith('..') ? r.split('\\').join('/') : null
  }
  const dir = (p) => (rel(p) ? `${rel(p)}/` : null)
  const sanity = cfg.store === 'sanity' || cfg.publish.target === 'sanity'
  const studio = sanity ? findStudio(cfg) : null
  const inStudio = (sub) => (studio && rel(studio) ? `${rel(studio)}/${sub}` : null)
  const wanted = [
    '.env',
    dir(cfg.dirs.work),
    dir(cfg.dirs.tickets),
    !args.includes('--commit-site') && cfg.publish.target === 'site' && dir(cfg.dirs.site),
    // a Studio made by `sanity init` keeps its own .gitignore; these cover one without it
    inStudio('node_modules/'),
    inStudio('dist/'),
    inStudio('.sanity/')
  ].filter(Boolean)
  const path = join(cfg.project, '.gitignore')
  const have = new Set(
    read(path)
      .split(/\r?\n/)
      .map((l) => l.trim().replace(/^\//, '').replace(/\/$/, ''))
      .filter((l) => l && !l.startsWith('#'))
  )
  const missing = wanted.filter((w) => !have.has(w.replace(/\/$/, '')))
  if (missing.length) {
    append(path, ['# help-center skills: secrets, personal data and generated files', ...missing])
    console.log(`.gitignore: added ${missing.join(', ')}`)
  } else console.log('.gitignore: nothing to add')
}
