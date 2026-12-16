// Only refresh IDs verified by the farm ledger. Never include raw API responses.
import { normalize, reconcile } from './readings.mjs'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'farm-'))
const json = (file) => JSON.parse(fs.readFileSync(file, 'utf8'))
const data = json('data.json'),
  old = data.rows
const handles = [...new Set(old.map((p) => p.handle))]
const cli = async (args) => {
  try {
    await promisify(execFile)('./cloud/node_modules/.bin/monid', args, {
      timeout: 85000,
      env: { HOME: dir, PATH: process.env.PATH, NO_COLOR: '1' },
    })
  } catch {
    throw Error('Monid request failed')
  }
}
const cross = process.env.CROSS === 'true' || new Date().getUTCHours() % 2 === 0
let full = 0,
  received = 0
const next = new Map()
async function refresh(handle) {
  if (!/^[\w.-]+$/.test(handle)) throw Error('Account name invalid')
  async function read(provider, args) {
    try {
      const file = path.join(dir, provider + '-' + handle + '.json')
      await cli(['run', '-p', provider, ...args, '-w', '70', '-o', file])
      return normalize(json(file), handle)
    } catch {
      return []
    }
  }
  const primary = await read('crawl4ai', [
    '-e',
    '/tiktok/user-videos',
    '-i',
    JSON.stringify({ account: handle, limit: 100 }),
  ])
  const prior = old.filter((p) => p.handle === handle)
  const needCheck = cross || prior.some((p) => !primary.some((x) => x.id === p.id && x.views >= p.views))
  const secondary = needCheck
    ? await read('sft', ['-e', '/free/tiktok/videos', '-i', JSON.stringify({ handle })])
    : []
  if (primary.length) full++
  if (primary.length || secondary.length) received++
  const now = Date.now()
  const merged = reconcile(Object.fromEntries(prior.map((p) => [p.id, p])), primary, secondary, now)
  for (const p of prior) {
    const m = merged[p.id]
    const stale = m.observed !== now
    const priorCounts = { at: p.observed }
    for (const k of ['views', 'likes', 'saves', 'comments', 'shares'])
      if (!m.carried?.[k] && !p.carried?.[k] && p[k] != null) priorCounts[k] = p[k]
    const { views, likes, saves, comments, shares, observed, via, conflict, carried } = m
    next.set(p.id, {
      ...p,
      views,
      likes,
      saves,
      comments,
      shares,
      observed,
      via,
      conflict,
      carried,
      stale,
      prior: stale || conflict || p.stale || p.conflict ? undefined : priorCounts,
    })
  }
}
try {
  if (!process.env.MONID_API_KEY) throw Error('No Monid credential')
  await cli(['keys', 'add', '--label', 'dashboard', '--key', process.env.MONID_API_KEY, '--json'])
  const queue = [...handles]
  await Promise.all(
    Array.from({ length: 3 }, async () => {
      while (queue.length) await refresh(queue.shift())
    }),
  )
} finally {
  fs.rmSync(dir, { force: true, recursive: true })
}
if (!received || !full) throw Error('No full feed. Preserve the previous dashboard.')
data.rows = old.map((p) => next.get(p.id))
if (next.size !== old.length) throw Error('Data integrity check failed')
data.baseline = data.asOf
data.asOf = Math.max(...data.rows.map((p) => p.observed))
data.full = full
data.accounts = handles.length
if (fs.existsSync('.rise/revenue.json')) {
  const { usd, at } = json('.rise/revenue.json')
  if (Number.isFinite(usd)) data.app.revenue = { usd, at: Date.parse(at) }
}
if (fs.existsSync('.rise/posthog.json')) {
  const { rows, at } = json('.rise/posthog.json'),
    a = rows.filter(([d]) => d >= data.from)
  data.app.onboarding = {
    starts: a.reduce((s, r) => s + r[1], 0),
    reached: a.reduce((s, r) => s + r[2], 0),
    at: Date.parse(at),
  }
}
const stale = data.rows.filter((p) => p.stale).length
console.log(
  'Full feeds',
  full,
  'of',
  handles.length,
  '| updated',
  old.length - stale,
  'of',
  old.length,
  '| cross-check',
  cross,
)
if (stale || full !== handles.length)
  console.warn('::warning::Partial refresh. Review coverage on the dashboard.')
fs.writeFileSync('data.json', JSON.stringify(data))
