// Only daily first-time downloads for Rise leave this process. Keep Apple's
// raw reports, signed links, and team credentials out of the publication.
import { execFileSync } from 'node:child_process'
import { gunzipSync } from 'node:zlib'
import { createHash, sign } from 'node:crypto'
import fs from 'node:fs'
import { pathToFileURL } from 'node:url'
const id = '6809223673',
  start = '2026-12-10'
const date = (d) => /^\d{4}-\d\d-\d\d$/.test(d) && Number.isFinite(Date.parse(d))
export function parseReport(tsv, sales = false) {
  const lines = tsv
    .replace(/^\uFEFF/, '')
    .trimEnd()
    .split(/\r?\n/)
  const cols = lines
    .shift()
    .split('\t')
    .map((s) => s.trim())
  const required = sales
    ? ['Begin Date', 'Apple Identifier', 'Product Type Identifier', 'Units']
    : ['Date', 'App Apple Identifier', 'Download Type', 'Counts']
  const indices = required.map((k) => cols.indexOf(k))
  if (indices.includes(-1)) throw Error('Unknown Apple report format')
  const days = new Map()
  for (const line of lines) {
    if (!line.trim()) continue
    const fields = line.split('\t')
    let [d, app, type, units] = indices.map((i) => fields[i]?.trim())
    if (sales) d = d?.replace(/^(\d\d)\/(\d\d)\/(\d{4})$/, '$3-$1-$2')
    if (!date(d) || !app || !type || !units || !Number.isSafeInteger(+units))
      throw Error('Invalid Apple data')
    if (d < start) continue
    if (!sales && app !== id) throw Error('Wrong app')
    if (!days.has(d)) days.set(d, 0)
    const first = sales
      ? /^1[FT]?$/.test(type)
      : /^first[- ]time download$/i.test(type.replace(/\s+/g, ' '))
    if (app === id && first && +units > 0) days.set(d, days.get(d) + Number(units))
  }
  return days
}
function jwt() {
  if (!process.env.CI)
    return execFileSync('asc', ['auth', 'token', '--confirm'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim()
  const json = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url')
  const iat = Math.floor(Date.now() / 1000)
  const encoded =
    json({ alg: 'ES256', kid: process.env.ASC_KEY_ID, typ: 'JWT' }) +
    '.' +
    json({ iss: process.env.ASC_ISSUER_ID, iat, exp: iat + 600, aud: 'appstoreconnect-v1' })
  return (
    encoded +
    '.' +
    sign('sha256', Buffer.from(encoded), {
      key: process.env.ASC_PRIVATE_KEY,
      dsaEncoding: 'ieee-p1363',
    }).toString('base64url')
  )
}
const api = 'https://api.appstoreconnect.apple.com/v1/'
async function download() {
  if (process.env.CI && !process.env.ASC_PRIVATE_KEY) return
  const token = jwt()
  const request = async (path, raw = false) => {
    const url = new URL(path, api)
    if (!url.href.startsWith(api)) throw Error('Unexpected Apple URL')
    const res = await fetch(url, {
      headers: {
        Authorization: 'Bearer ' + token,
        Accept: raw ? 'application/a-gzip' : 'application/json',
      },
      redirect: 'error',
      signal: AbortSignal.timeout(30000),
    })
    if (raw && res.status === 404) return null
    if (!res.ok) throw Error('Apple status ' + res.status)
    return raw ? Buffer.from(await res.arrayBuffer()) : res.json()
  }
  async function list(path) {
    const rows = []
    for (let url = path; url; ) {
      const { data, links } = await request(url)
      rows.push(...data)
      url = links?.next
    }
    return rows
  }
  const file = '.rise/downloads.json'
  const previous = fs.existsSync(file)
    ? JSON.parse(fs.readFileSync(file))
    : JSON.parse(fs.readFileSync(process.env.CI ? 'data.json' : '.rise/site/data.json')).app
        .downloads
  const days = new Map(previous?.rows || [])
  const vendor = process.env.ASC_VENDOR_NUMBER
  let fresh = false
  if (vendor) {
    for (
      let t = Date.parse(start);
      t < Math.floor(Date.now() / 86400000) * 86400000;
      t += 86400000
    ) {
      const key = new Date(t).toISOString().slice(0, 10)
      if (days.has(key) && Date.now() - t > 4 * 86400000) continue
      const params = new URLSearchParams({
        'filter[frequency]': 'DAILY',
        'filter[reportType]': 'SALES',
        'filter[reportSubType]': 'SUMMARY',
        'filter[reportDate]': key,
        'filter[vendorNumber]': vendor,
        'filter[version]': '1_0',
      })
      const b = await request('salesReports?' + params, true)
      if (!b) continue
      const rows = parseReport(gunzipSync(b).toString(), true)
      if (rows.size !== 1 || !rows.has(key)) throw Error('Unexpected sales dates')
      days.set(key, rows.get(key))
      fresh = true
    }
  } else {
    const requests = await list('apps/' + id + '/analyticsReportRequests')
    const instances = []
    for (const r of requests) {
      if (r.attributes.stoppedDueToInactivity) continue
      const reports = await list(
        'analyticsReportRequests/' + r.id + '/reports?filter[category]=COMMERCE&limit=200',
      )
      const report = reports.find((x) => x.attributes.name === 'App Downloads Standard')
      if (!report) continue
      for (const item of await list(
        'analyticsReports/' + report.id + '/instances?filter[granularity]=DAILY&limit=200',
      )) {
        if (item.attributes.processingDate >= start) instances.push(item)
      }
    }
    for (const item of instances.sort((a, b) =>
      a.attributes.processingDate.localeCompare(b.attributes.processingDate),
    )) {
      const dateKey = item.attributes.processingDate
      if (days.has(dateKey) && Date.now() - Date.parse(dateKey) > 5 * 86400000) continue
      const batch = new Map()
      for (const segment of await list('analyticsReportInstances/' + item.id + '/segments')) {
        const { url, checksum, sizeInBytes } = segment.attributes
        if (new URL(url).protocol !== 'https:') throw Error('Invalid segment URL')
        const result = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(30000) })
        if (!result.ok) throw Error('Segment unavailable')
        const bytes = Buffer.from(await result.arrayBuffer())
        if (sizeInBytes && Number(sizeInBytes) !== bytes.length) throw Error('Incomplete segment')
        if (
          checksum &&
          /^[0-9a-f]{32}$/i.test(checksum) &&
          createHash('md5').update(bytes).digest('hex') !== checksum.toLowerCase()
        )
          throw Error('Checksum mismatch')
        for (const [d, n] of parseReport(gunzipSync(bytes).toString()))
          batch.set(d, (batch.get(d) ?? 0) + n)
      }
      for (const [d, n] of batch) {
        days.set(d, n)
        fresh = true
      }
    }
  }
  if (!fresh) {
    console.log('No new App Store report')
    return
  }
  fs.mkdirSync('.rise', { recursive: true, mode: 0o700 })
  fs.writeFileSync(file, JSON.stringify({ at: new Date(), rows: [...days].sort() }), {
    mode: 0o600,
  })
  console.log('Apple first-time downloads:', days.size, 'reported days')
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  download().catch((e) => {
    console.error(
      'Apple report unavailable. Keeping previous readings.',
      /^Apple status \d+$/.test(e.message) ? e.message : '',
    )
    process.exitCode = 1
  })
