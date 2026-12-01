#!/usr/bin/env node
// The product's code and docs in other repositories (config "repos"): clones them into <work>/repos/ and keeps
// them current, so Plan, Draft and Refresh read them like local folders. Full history (Refresh compares commit
// dates) but file contents only on demand (--filter=blob:none), so a big repo stays a small download.
//
// usage:
//   repos.mjs            status: each repo, cloned or not, its branch and last commit
//   repos.mjs sync       clone what's missing, update the rest (run before Plan and Refresh)
//
// Sources in a cloned repo are written `owner/name:path/to/file` in the plan and the front matter.
// A local folder ({"path": "../app"}) is read where it is: never cloned, fetched or checked out (it's the user's own
// working copy); its sources are written `local/<folder>:path/to/file`.
// Private repos: the user's git credentials, or the GitHub CLI (`gh auth login`) when it's installed. A failure says
// what to do next in plain steps (install the CLI, sign in, check the name); `status` says whether the CLI is signed in.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { die, loadConfig } from './config.mjs'

const args = process.argv.slice(2)
let cfg
try {
  cfg = loadConfig(args)
} catch (e) {
  die('repos', e.message)
}
const roles = (r) =>
  ['code', 'docs']
    .filter((k) => r[k].length)
    .map((k) => `${k}: ${r[k].map((x) => relative(r.dir, x) || '(all)').join(', ')}`)
    .join(' · ')
const cmd = args.find((a) => !a.startsWith('--')) || 'status'

const run = (bin, a, opts = {}) =>
  execFileSync(bin, a, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' }, // never hang on a password prompt
    ...opts
  }).trim()
const git = (dir, ...a) => run('git', ['-C', dir, ...a])
const has = (bin) => {
  try {
    run(bin, ['--version'])
    return true
  } catch {
    return false
  }
}
const errText = (e) => {
  const lines = String(e.stderr || e.message || e)
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
  return (lines.find((l) => /^(fatal|error):/i.test(l)) || lines.pop() || 'unknown error').replace(
    /\.+$/,
    ''
  )
}

function describe(r) {
  if (r.local) {
    if (!existsSync(r.dir)) return `local folder not found: ${r.dir}`
    if (!existsSync(join(r.dir, '.git')))
      return `local folder ${r.dir} (not a git repository: Refresh uses file dates)`
    try {
      const branch = git(r.dir, 'rev-parse', '--abbrev-ref', 'HEAD')
      const [date, commit, subject] = git(r.dir, 'log', '-1', '--format=%cI%x09%h%x09%s').split(
        '\t'
      )
      return `local folder ${r.dir}, ${branch} @ ${commit} ${date.slice(0, 10)} "${subject}"`
    } catch {
      return `local folder ${r.dir} (git has no commits there yet: Refresh uses file dates)`
    }
  }
  if (!existsSync(join(r.dir, '.git'))) return 'not cloned yet (repos.mjs sync)'
  try {
    const branch = git(r.dir, 'rev-parse', '--abbrev-ref', 'HEAD')
    const [date, commit, subject] = git(r.dir, 'log', '-1', '--format=%cI%x09%h%x09%s').split('\t')
    return `${branch} @ ${commit} ${date.slice(0, 10)} "${subject}"`
  } catch (e) {
    return `broken clone (${errText(e)}): delete ${relative(cfg.project, r.dir)} and sync again`
  }
}

const isGitHub = (r) => /github\.com/.test(r.url || '')
const ghSignedIn = () => {
  try {
    run('gh', ['auth', 'status', '--hostname', 'github.com'])
    return true
  } catch {
    return false
  }
}
// The GitHub CLI's login, lent to one git command (what `gh auth setup-git` would save for good). A repo cloned
// with `gh repo clone` needs it to fetch when the user said no to "Authenticate Git" in `gh auth login`.
const GH_CREDENTIALS = [
  '-c',
  'credential.https://github.com.helper=',
  '-c',
  'credential.https://github.com.helper=!gh auth git-credential'
]

// What to do when a repo can't be read, in steps someone who never set up GitHub access can follow.
function accessHint(r) {
  if (!isGitHub(r)) {
    const host = (String(r.url).match(/^(?:[\w+]+:\/\/)?(?:[^@/]+@)?([^/:]+)/) || [])[1]
    return `Private repo? Give git access to ${host || 'its host'} (an SSH key or a credential helper, see the host's docs), then sync again`
  }
  if (!has('gh'))
    return 'Private repo? Sign in to GitHub once: install the GitHub CLI (https://cli.github.com; Mac: `brew install gh`, Windows: `winget install --id GitHub.cli`), run `gh auth login` in a terminal and press Enter at each question, then sync again'
  if (!ghSignedIn())
    return 'Private repo? Sign in to GitHub once: run `gh auth login` in a terminal and press Enter at each question, then sync again'
  return `You're signed in to GitHub, so check the name is right and that your account can open https://github.com/${r.repo} in the browser (GitHub says "not found" for a private repo you can't see)`
}

function githubAccess() {
  if (!has('gh'))
    return 'GitHub: public repos need nothing; a private one needs the GitHub CLI (https://cli.github.com, then `gh auth login`) or your own git credentials'
  return ghSignedIn()
    ? 'GitHub: signed in with the GitHub CLI, private repos your account can open work'
    : 'GitHub: public repos need nothing; for a private one run `gh auth login` in a terminal and press Enter at each question'
}

function clone(r) {
  mkdirSync(dirname(r.dir), { recursive: true })
  const branch = r.branch ? ['--branch', r.branch] : []
  let err
  try {
    run('git', ['clone', '--quiet', '--filter=blob:none', ...branch, r.url, r.dir])
    return
  } catch (e) {
    err = e
  }
  // a private GitHub repo: the GitHub CLI has its own login (signed out, it can only fail with a less useful error)
  if (isGitHub(r) && has('gh') && ghSignedIn()) {
    try {
      run('gh', ['repo', 'clone', r.repo, r.dir, '--', '--quiet', '--filter=blob:none', ...branch])
      return
    } catch (e) {
      err = e
    }
  }
  throw new Error(`${errText(err)}. ${accessHint(r)}`)
}

function update(r) {
  // the clone is ours (inside the work folder): follow the remote exactly, local edits are not expected
  const branch = r.branch || git(r.dir, 'rev-parse', '--abbrev-ref', 'HEAD')
  const fetch = (auth = []) =>
    run('git', [...auth, '-C', r.dir, 'fetch', '--quiet', '--filter=blob:none', 'origin', branch])
  try {
    fetch()
  } catch (e) {
    if (!isGitHub(r) || !has('gh')) throw new Error(`${errText(e)}. ${accessHint(r)}`)
    try {
      fetch(GH_CREDENTIALS)
    } catch (e2) {
      throw new Error(`${errText(e2)}. ${accessHint(r)}`)
    }
  }
  git(r.dir, 'checkout', '--quiet', '-B', branch, 'FETCH_HEAD')
}

if (!cfg.repos.length) {
  console.log(
    'no repos in the config: the product is read from paths.code and paths.docs.\nTo read another repository, add e.g. "repos": ["owner/app", {"repo": "owner/docs", "as": "docs"}] and run repos.mjs sync, or a folder on this computer: "repos": [{"path": "../app"}].'
  )
  process.exit(0)
}

if (cmd === 'status') {
  for (const r of cfg.repos) console.log(`${r.repo}  [${roles(r)}]  ${describe(r)}`)
  if (cfg.repos.some(isGitHub)) console.log(githubAccess())
  process.exit(0)
}

if (cmd === 'sync') {
  if (!has('git')) die('repos', 'git is not installed (https://git-scm.com/downloads)')
  let failed = 0
  for (const r of cfg.repos) {
    if (r.local) {
      // the user's own checkout: report it, never change it
      if (!existsSync(r.dir)) {
        failed++
        console.error(
          `couldn't find ${r.repo}: ${r.dir} doesn't exist (check "path" in the config)`
        )
      } else console.log(`local   ${r.repo}: ${describe(r)} (read in place, not updated)`)
      continue
    }
    const fresh = !existsSync(join(r.dir, '.git'))
    try {
      if (fresh) clone(r)
      else update(r)
      const missing = [...r.code, ...r.docs].filter((x) => !existsSync(x))
      console.log(`${fresh ? 'cloned ' : 'updated'} ${r.repo}: ${describe(r)}`)
      if (missing.length)
        console.warn(
          `  warning: not in the repo: ${missing.map((x) => relative(r.dir, x)).join(', ')} (check "paths")`
        )
    } catch (e) {
      failed++
      console.error(`couldn't ${fresh ? 'clone' : 'update'} ${r.repo}: ${e.message || errText(e)}`)
    }
  }
  if (failed) {
    console.error(
      `${failed} repo(s) not available: Plan and Refresh carry on without them and say so`
    )
    process.exit(2)
  }
  process.exit(0)
}

die('repos', 'usage: repos.mjs [status | sync]')
