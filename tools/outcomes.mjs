import { execFileSync } from 'node:child_process'
import { parseEnv } from 'node:util'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const root = fileURLToPath(new URL('../', import.meta.url))
const dataDir = path.join(root, '.rise')
const write = (file, obj) => {
  fs.mkdirSync(dataDir, { recursive: true })
  fs.writeFileSync(file, JSON.stringify(obj), { mode: 0o600 })
}
const config = {
  ...(fs.existsSync(path.join(root, '.env'))
    ? parseEnv(fs.readFileSync(path.join(root, '.env'), 'utf8'))
    : {}),
  ...process.env,
}
const start = '2026-12-10',
  end = new Date().toISOString().slice(0, 10)
const rc = (endpoint) =>
  JSON.parse(
    execFileSync(
      process.env.CI ? './cloud/node_modules/.bin/rc' : path.join(root, 'node_modules/.bin/rc'),
      ['api', 'GET', '/projects/projf8fe6ad5/charts/' + endpoint, '--json', '--no-input'],
      { encoding: 'utf8', timeout: 30000, stdio: ['ignore', 'pipe', 'pipe'] },
    ),
  )
function revenue() {
  const options = rc('revenue/options?realtime=true')
  const daily = options.resolutions.find((r) => r.display_name === 'day')
  if (!daily || options.user_selectors.revenue_type.default !== 'revenue')
    throw Error('Check chart options')
  const chart = rc(
    'revenue?' +
      new URLSearchParams({
        realtime: 'true',
        start_date: start,
        end_date: end,
        resolution: daily.id,
        currency: 'USD',
      }),
  )
  const usd = chart.summary?.total?.Revenue
  if (
    !Number.isFinite(usd) ||
    chart.yaxis_currency !== 'USD' ||
    chart.start_date * 1000 !== Date.parse(start) ||
    chart.end_date * 1000 !== Date.parse(end)
  )
    throw Error('Unexpected revenue response')
  const rows = chart.values
    .filter((x) => x.measure === 0)
    .map((x) => [new Date(x.cohort * 1000).toISOString().slice(0, 10), x.value])
  if (
    chart.measures[0].display_name !== 'Revenue' ||
    rows.length !== (Date.parse(end) - Date.parse(start)) / 86400000 + 1 ||
    rows.some(
      ([d, n], i) => !Number.isFinite(n) || Date.parse(d) !== Date.parse(start) + 86400000 * i,
    )
  )
    throw Error('Incomplete daily revenue')
  write(path.join(dataDir, 'revenue.json'), { at: new Date(), start, end, usd, rows })
  console.log('RevenueCat', start, end, usd, 'USD')
}
function saveCohorts(rows) {
  if (
    !Array.isArray(rows) ||
    rows.length >= 5000 ||
    rows.some(
      ([t, n]) =>
        !Number.isSafeInteger(t) ||
        t % 300 !== 0 ||
        t * 1000 < Date.parse(start) ||
        t * 1000 > Date.now() ||
        !Number.isSafeInteger(n) ||
        n <= 0,
    ) ||
    new Set(rows.map((r) => r[0])).size !== rows.length
  )
    throw Error('Invalid PostHog response')
  write(path.join(dataDir, 'posthog.json'), { at: new Date(), rows })
  console.log(
    'PostHog onboarding starts',
    rows.reduce((s, r) => s + r[1], 0),
  )
}
async function posthog() {
  if (process.argv.includes('--import-posthog'))
    return saveCohorts(JSON.parse(fs.readFileSync(0, 'utf8')))
  if (!config.POSTHOG_PERSONAL_API_KEY) {
    console.log('Retaining PostHog connector snapshot')
    return
  }
  const query = fs.readFileSync(path.join(root, 'tools/onboarding.sql'), 'utf8')
  const response = await fetch('https://us.posthog.com/api/projects/645314/query/', {
    method: 'POST',
    redirect: 'error',
    headers: {
      Authorization: 'Bearer ' + config.POSTHOG_PERSONAL_API_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ query: { kind: 'HogQLQuery', query } }),
    signal: AbortSignal.timeout(45000),
  })
  if (!response.ok) throw Error('Query failed')
  saveCohorts((await response.json()).results)
}
if (!process.argv.includes('--import-posthog') && (!process.env.CI || config.RC_API_KEY)) {
  try {
    revenue()
  } catch {
    console.warn('RevenueCat unavailable. Keeping previous date and numbers.')
    process.exitCode = 1
  }
}
try {
  await posthog()
} catch {
  console.warn('PostHog unavailable. Keeping previous date and numbers.')
  process.exitCode = 1
}
