import { appSeries, daily, historySeries, samples } from './series.mjs'
// Discover public photo and video posts and keep raw provider responses out of the feed.
import sharp from 'sharp'
import { normalize, reconcile, discover } from './readings.mjs'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'farm-'))
const json = (file) => JSON.parse(fs.readFileSync(file, 'utf8'))
const data = json('data.json'),
  old = data.rows,
  past = json('history.json')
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
const readApp = (key) =>
  fs.existsSync('.rise/' + key + '.json') ? json('.rise/' + key + '.json') : null
async function cacheCover(id, src) {
  try {
    const url = new URL(src)
    if (
      url.protocol !== 'https:' ||
      !/(^|\.)tiktokcdn(-[a-z]+)?\.com$/.test(url.hostname) ||
      url.port
    )
      return false
    const res = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(8000) })
    if (!res.ok || !res.headers.get('content-type')?.startsWith('image/')) return false
    const image = await sharp(Buffer.from(await res.arrayBuffer()), { limitInputPixels: 25000000 })
      .rotate()
      .resize(580, 980, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 85 })
      .toBuffer()
    fs.writeFileSync(id + '.webp', image)
    return true
  } catch {
    return false
  }
}
async function refresh(handle) {
  const covers = new Map()
  if (!/^[\w.-]+$/.test(handle)) throw Error('Account name invalid')
  async function read(provider, args) {
    try {
      const file = path.join(dir, provider + '-' + handle + '.json')
      await cli(['run', '-p', provider, ...args, '-w', '70', '-o', file])
      const raw = json(file)
      const rows = normalize(raw, handle)
      if (provider === 'crawl4ai')
        for (const row of raw.rows ?? []) covers.set(row.post_id, row.cover)
      return rows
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
  const needCheck =
    cross || prior.some((p) => !primary.some((x) => x.id === p.id && x.views >= p.views))
  const secondary = needCheck
    ? await read('sft', ['-e', '/free/tiktok/videos', '-i', JSON.stringify({ handle })])
    : []
  if (primary.length) full++
  if (primary.length || secondary.length) received++
  const now = Date.now()
  const merged = reconcile(Object.fromEntries(prior.map((p) => [p.id, p])), primary, secondary, now)
  // Older posts come from the same readings, at no extra cost.
  const older = past.rows.filter((p) => p.handle === handle)
  const checked = reconcile(Object.fromEntries(older.map((p) => [p.id, p])), primary, secondary, now)
  for (const p of older) {
    const m = checked[p.id]
    for (const k of ['views', 'likes', 'saves', 'comments', 'shares', 'observed', 'via'])
      p[k] = m[k]
    p.conflict = m.conflict
    p.alternateViews = m.alternateViews
    p.carried = m.carried
    p.stale = m.observed !== now
    p.series = daily(samples(p, p.series))
  }
  for (const p of [...prior, ...discover(primary, prior, now)]) {
    if (!p.cover && covers.has(p.id) && (await cacheCover(p.id, covers.get(p.id)))) {
      p.cover = true
      p.slides = 1
    }
    const m = merged[p.id]
    const stale = m.observed !== now
    const priorCounts = { at: p.observed }
    for (const k of ['views', 'likes', 'saves', 'comments', 'shares'])
      if (!m.carried?.[k] && !p.carried?.[k] && p[k] != null) priorCounts[k] = p[k]
    const { views, likes, saves, comments, shares, observed, via, conflict, carried } = m
    next.set(p.id, {
      ...p,
      series: samples({ ...p, observed, views }, p.series),
      views,
      likes,
      saves,
      comments,
      shares,
      observed,
      via,
      conflict,
      alternateViews: m.alternateViews,
      carried,
      stale,
      prior: !p.observed || stale || conflict || p.stale || p.conflict ? undefined : priorCounts,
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
if (old.some((p) => !next.has(p.id))) throw Error('Data integrity check failed')
data.rows = [...next.values()].sort((a, b) => a.at - b.at)
data.expected = data.rows.length
data.baseline = data.asOf
data.asOf = Math.max(...data.rows.map((p) => p.observed))
data.full = full
data.accounts = handles.length
Object.assign(
  data.app,
  appSeries(readApp, data.from),
)
Object.assign(past.app, historySeries(readApp, past.from))
const stale = data.rows.filter((p) => p.stale).length
console.log(
  'Full feeds',
  full,
  'of',
  handles.length,
  '| updated',
  data.rows.length - stale,
  'of',
  data.rows.length,
  '| cross-check',
  cross,
)
if (stale || full !== handles.length)
  console.warn('::warning::Partial refresh. Review coverage on the dashboard.')
fs.writeFileSync('data.json', JSON.stringify(data))
fs.writeFileSync('history.json', JSON.stringify(past))
