#!/usr/bin/env node
// Captures an article's screenshots from <article>/shots.json into <article>/images/, with personal data redacted
// in the page before every picture (nothing is saved to the app).
//
// usage:
//   capture-screens.mjs <slug> [--only id,id]           capture the shots listed in <articles>/<slug>/shots.json
//   capture-screens.mjs <slug> --og <id>                also make images/og.png (1200×630) from that shot
//   capture-screens.mjs --login <name> <url> [--until <url part>]
//                         sign in once in a visible window; the session is saved to <work>/auth/<name>.json (it
//                         holds your login: it's gitignored, never share it). Shots with "login": "<name>" use it.
//   capture-screens.mjs --logout <name>
//
// shots.json:
//   {"redact": [...], "shots": [
//     {"id": "step-2", "url": "https://app.example.com/settings", "login": "app", "viewport": [1440, 900],
//      "wait": "text=Notifications", "crop": "main", "hide": ["#chat-widget"],
//      "do": [{"click": "text=Notifications"}, {"wait": "role=dialog"}],
//      "highlight": "role=button[name='Save']",
//      "redact": [{"selector": ".account-name", "text": "Demo Account"}, {"selector": ".avatar", "blur": true},
//                 {"find": "Jane Cooper", "replace": "Alex Doe"}]}
//   ]}
// `do` steps: click · hover · fill [selector, text] · press "Enter" · scroll selector · wait (selector or ms) ·
// goto url · eval "js". Selectors are Playwright selectors (text=…, role=button[name='…'], CSS).
// Before every picture: the config's screenshots.redact rules (a rule with "host" only applies on that host),
// the file's and the shot's "redact", then emails and phone numbers in the visible text and inputs are blurred
// (unless "pii": false). Exit code 2 = a selector or step didn't resolve; the message lists what the page offers.
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { die, flag, launchBrowser, loadConfig } from './config.mjs'

const args = process.argv.slice(2)
const stop = (m, code = 1) => die('capture-screens', m, code)
let cfg
try {
  cfg = loadConfig(args)
} catch (e) {
  stop(e.message)
}
const authDir = join(cfg.dirs.work, 'auth')
const authPath = (name) => join(authDir, String(name).replace(/[^\w.-]/g, '_') + '.json')
const RULES = cfg.screenshots.redact || []

if (args.includes('--logout')) {
  rmSync(authPath(flag(args, '--logout')), { force: true })
  console.log(`deleted the saved session "${flag(args, '--logout')}"`)
  process.exit(0)
}
if (args.includes('--login')) {
  const i = args.indexOf('--login')
  const [name, url] = [args[i + 1], args[i + 2]]
  if (!name || !url || url.startsWith('--'))
    stop('usage: capture-screens.mjs --login <name> <url> [--until <url part>]')
  const until = flag(args, '--until')
  const browser = await launchBrowser({ headless: false }, cfg.project).catch((e) =>
    stop(e.message)
  )
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const page = await ctx.newPage()
  await page.goto(url).catch(() => {})
  console.log(
    `Sign in in the Chrome window${until ? ` (saved as soon as the address contains "${until}")` : ''}, then close it. Waiting up to 10 minutes…`
  )
  let closed = false
  page.on('close', () => (closed = true))
  const t0 = Date.now()
  while (!closed && Date.now() - t0 < 600_000) {
    if (until && page.url().includes(until)) {
      await page.waitForTimeout(2500)
      break
    }
    await new Promise((r) => setTimeout(r, 1000))
  }
  mkdirSync(authDir, { recursive: true })
  await ctx.storageState({ path: authPath(name) })
  await browser.close()
  console.log(
    `saved the session "${name}" to ${relative(cfg.project, authPath(name))} (keep it out of git; --logout ${name} deletes it)`
  )
  process.exit(0)
}

const target = args[0] && !args[0].startsWith('--') ? args[0] : null
if (!target) stop('usage: capture-screens.mjs <slug> [--only id,id] [--og id]')
const dir = existsSync(resolve(target, 'shots.json'))
  ? resolve(target)
  : join(cfg.dirs.articles, target)
const listPath = join(dir, 'shots.json')
if (!existsSync(listPath))
  stop(`no shot list: write ${relative(cfg.project, listPath)} (see the header of this script)`)
let list
try {
  list = JSON.parse(readFileSync(listPath, 'utf8'))
} catch (e) {
  stop(`${listPath} is not valid JSON: ${e.message}`)
}
const only = flag(args, '--only')
  ?.split(',')
  .map((x) => x.trim())
const shots = (list.shots || []).filter((s) => !only || only.includes(s.id))
if (!shots.length) stop(only ? `no shot with id ${only.join(', ')}` : 'shots.json has no shots')
for (const s of shots)
  if (!s.id || !/^[\w-]+$/.test(s.id)) stop(`shot id "${s.id}" must be letters, digits, - or _`)
const outDir = join(dir, 'images')
mkdirSync(outDir, { recursive: true })

const problems = []
const browser = await launchBrowser({}, cfg.project).catch((e) => stop(e.message))
for (const shot of shots) {
  try {
    await capture(shot)
  } catch (e) {
    problems.push(`[${shot.id}] ${e.message.split('\n')[0]}`)
  }
}
const og = flag(args, '--og')
if (og) {
  const src = join(outDir, `${og}.png`)
  if (!existsSync(src)) problems.push(`--og ${og}: images/${og}.png wasn't captured`)
  else {
    const [w, h] = cfg.screenshots.ogSize
    const ctx = await browser.newContext({ viewport: { width: w, height: h } })
    const page = await ctx.newPage()
    const data = readFileSync(src).toString('base64')
    await page.setContent(
      `<body style="margin:0"><img src="data:image/png;base64,${data}" style="width:${w}px;height:${h}px;object-fit:cover;object-position:${list.ogPosition || 'top left'}"></body>`
    )
    await page.waitForTimeout(200)
    await page.screenshot({ path: join(outDir, 'og.png') })
    await ctx.close()
    console.log(`og: images/og.png (${w}×${h}) from ${og}`)
  }
}
await browser.close()
if (problems.length) {
  problems.forEach((p) => console.error('PROBLEM ' + p))
  process.exit(2)
}

async function capture(shot) {
  if (!shot.url) throw new Error('needs "url"')
  const [vw, vh] = shot.viewport || list.viewport || cfg.screenshots.viewport
  let storageState
  if (shot.login) {
    if (!existsSync(authPath(shot.login)))
      throw new Error(
        `no saved session "${shot.login}": run capture-screens.mjs --login ${shot.login} <sign-in url> first`
      )
    storageState = authPath(shot.login)
  }
  const ctx = await browser.newContext({
    viewport: { width: vw, height: vh },
    deviceScaleFactor: shot.scale ?? list.scale ?? cfg.screenshots.scale,
    storageState,
    colorScheme: shot.dark ? 'dark' : 'light',
    locale: shot.locale || list.locale || cfg.language,
    reducedMotion: 'reduce'
  })
  const page = await ctx.newPage()
  try {
    // a URL, or a file path relative to the project (a local prototype or a built page)
    const url = /^[a-z][a-z0-9+.-]*:/i.test(shot.url)
      ? shot.url
      : pathToFileURL(cfg.at(shot.url.split('#')[0])).href +
        (shot.url.includes('#') ? '#' + shot.url.split('#')[1] : '')
    await page.goto(url, { waitUntil: 'load', timeout: 45_000 })
    await page.waitForLoadState('networkidle', { timeout: 12_000 }).catch(() => {})
    if (shot.wait) await waitFor(page, shot, shot.wait)
    for (const step of shot.do || []) await runStep(page, shot, step)
    await page.waitForTimeout(shot.settle ?? 500)
    await page.evaluate(() => document.fonts.ready)
    const redacted = await prepare(page, shot)
    if (shot.highlight) {
      const h = page.locator(shot.highlight).first()
      if (!(await h.count()))
        throw new Error(`highlight "${shot.highlight}" not found${await offer(page)}`)
      await h.evaluate(
        (e, color) => {
          e.style.outline = `3px solid ${color}`
          e.style.outlineOffset = '3px'
          e.style.borderRadius = e.style.borderRadius || '6px'
        },
        shot.highlightColor || list.highlightColor || '#ff3b6b'
      )
    }
    const path = join(outDir, `${shot.id}.png`)
    if (shot.crop) {
      const c = page.locator(shot.crop).first()
      if (!(await c.count())) throw new Error(`crop "${shot.crop}" not found${await offer(page)}`)
      await c.scrollIntoViewIfNeeded({ timeout: 5000 }).catch(() => {})
      await c.screenshot({ path, animations: 'disabled' })
    } else await page.screenshot({ path, animations: 'disabled' })
    console.log(
      `${shot.id}: images/${shot.id}.png${redacted.length ? ` (redacted: ${redacted.join(', ')})` : ''}`
    )
  } finally {
    await ctx.close()
  }
}

async function waitFor(page, shot, what) {
  if (typeof what === 'number') return page.waitForTimeout(what)
  try {
    await page.locator(what).first().waitFor({ timeout: 20_000 })
  } catch {
    const signedOut =
      /log ?in|sign ?in|password|iniciar sesi/i.test(await page.title().catch(() => '')) ||
      /login|signin|auth/i.test(page.url())
    throw new Error(
      `"${what}" never appeared on ${page.url()}` +
        (signedOut
          ? `: the page looks signed out; run capture-screens.mjs --login ${shot.login || '<name>'} <sign-in url> and set "login" on the shot`
          : await offer(page))
    )
  }
}
async function runStep(page, shot, step) {
  const [k] = Object.keys(step)
  const v = step[k]
  const loc = (s) => page.locator(s).first()
  try {
    if (k === 'click') await loc(v).click({ timeout: 8000 })
    else if (k === 'hover') await loc(v).hover({ timeout: 8000 })
    else if (k === 'fill') await loc(v[0]).fill(String(v[1]), { timeout: 8000 })
    else if (k === 'press') await page.keyboard.press(v)
    else if (k === 'scroll') await loc(v).scrollIntoViewIfNeeded({ timeout: 8000 })
    else if (k === 'wait') await waitFor(page, shot, v)
    else if (k === 'goto') {
      await page.goto(v, { waitUntil: 'load', timeout: 45_000 })
      await page.waitForLoadState('networkidle', { timeout: 12_000 }).catch(() => {})
    } else if (k === 'eval') await page.evaluate(v)
    else
      throw new Error(`unknown step "${k}" (click, hover, fill, press, scroll, wait, goto, eval)`)
  } catch (e) {
    throw new Error(
      `step ${JSON.stringify(step)} failed: ${e.message.split('\n')[0]}${await offer(page)}`
    )
  }
}
// what the page offers to point at when a selector misses: visible buttons, links, headings, labels
async function offer(page) {
  const seen = await page
    .evaluate(() => {
      const out = []
      for (const e of document.querySelectorAll(
        'button, a, [role=button], [role=tab], h1, h2, h3, label'
      )) {
        const r = e.getBoundingClientRect()
        const t = (e.innerText || e.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ')
        if (t && t.length < 40 && r.width && r.height && r.bottom > 0 && r.top < innerHeight)
          out.push(t)
      }
      return [...new Set(out)].slice(0, 25)
    })
    .catch(() => [])
  return seen.length ? `. On screen: ${seen.map((x) => JSON.stringify(x)).join(', ')}` : ''
}

// before every picture: hide what shouldn't show, redact, blur personal data. Returns what it changed.
async function prepare(page, shot) {
  let host = ''
  try {
    host = new URL(page.url()).host
  } catch {}
  const rules = [
    ...RULES.filter((r) => !r.host || r.host === host),
    ...(list.redact || []),
    ...(shot.redact || [])
  ]
  return page.evaluate(
    ({ hide, rules, pii }) => {
      const done = []
      // no focus ring or text cursor in the picture
      if (document.activeElement && document.activeElement !== document.body)
        document.activeElement.blur()
      if (hide.length) {
        const st =
          document.getElementById('__cap_css') ||
          document.head.appendChild(document.createElement('style'))
        st.id = '__cap_css'
        st.textContent = hide.map((h) => `${h}{visibility:hidden!important}`).join('')
      }
      const blur = (e) => {
        e.style.filter = 'blur(7px)'
      }
      for (const r of rules) {
        if (r.selector) {
          let els = []
          try {
            els = [...document.querySelectorAll(r.selector)]
          } catch {}
          for (const e of els) {
            if (r.blur) blur(e)
            else if (r.text != null && e.textContent !== r.text) e.textContent = r.text
          }
          if (els.length) done.push(r.label || (r.blur ? 'blurred ' : '') + r.selector.slice(0, 40))
        } else if (r.find != null) {
          const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
          let n
          let hit = 0
          while ((n = w.nextNode()))
            if (n.nodeValue.includes(r.find)) {
              n.nodeValue = n.nodeValue.split(r.find).join(r.replace ?? '•••')
              hit++
            }
          if (hit) done.push(`"${r.find.slice(0, 20)}" ×${hit}`)
        }
      }
      if (pii) {
        const EMAIL = /[\w.+-]+@[\w-]+\.[\w.-]+/
        const PHONE = /(?:\+\d{1,3}[\s.-]?)?(?:\(?\d{2,4}\)?[\s.-]?){2,4}\d{2,4}/
        const isPhone = (t) => {
          const m = t.match(PHONE)
          return m && m[0].replace(/\D/g, '').length >= 9
        }
        const hits = new Set()
        const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
        let t
        while ((t = w.nextNode())) {
          const v = t.nodeValue
          if (
            v &&
            (EMAIL.test(v) || isPhone(v)) &&
            t.parentElement &&
            !t.parentElement.closest('script,style')
          )
            hits.add(t.parentElement)
        }
        for (const i of document.querySelectorAll('input, textarea'))
          if (EMAIL.test(i.value || '') || isPhone(i.value || '')) hits.add(i)
        hits.forEach(blur)
        if (hits.size) done.push(`${hits.size} emails/phones blurred`)
      }
      return done
    },
    { hide: [...(list.hide || []), ...(shot.hide || [])], rules, pii: shot.pii ?? list.pii ?? true }
  )
}
