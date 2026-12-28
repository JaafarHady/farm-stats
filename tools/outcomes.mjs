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
// First post. The main page still starts on December 10.
const start = '2026-09-28',
  end = new Date().toISOString().slice(0, 10)
const rc = (endpoint) =>
  JSON.parse(
    execFileSync(
      process.env.CI ? './cloud/node_modules/.bin/rc' : path.join(root, 'node_modules/.bin/rc'),
      ['api', 'GET', '/projects/projf8fe6ad5/charts/' + endpoint, '--json', '--no-input'],
      { encoding: 'utf8', timeout: 30000, stdio: ['ignore', 'pipe', 'pipe'] },
    ),
  )
const charts = [
  ['revenue', 'revenue', 'Revenue', true],
  ['trials', 'trials_new', 'New Trials', false],
  ['paid', 'actives_new', 'Total Paid Subscriptions', false],
  ['mrr', 'mrr', 'MRR', true],
]
function readChart(key, endpoint, label, currency) {
  const options = rc(endpoint + '/options?realtime=true')
  const daily = options.resolutions.find((r) => r.display_name === 'day')
  if (!daily || (key === 'revenue' && options.user_selectors.revenue_type.default !== 'revenue'))
    throw Error('Check chart options')
  const chart = rc(
    endpoint +
      '?' +
      new URLSearchParams({
        realtime: 'true',
        start_date: start,
        end_date: end,
        resolution: daily.id,
        ...(currency ? { currency: 'USD' } : {}),
      }),
  )
  const measure = chart.measures.findIndex((m) => m.display_name === label)
  if (
    measure < 0 ||
    (currency && chart.yaxis_currency !== 'USD') ||
    chart.start_date * 1000 !== Date.parse(start) ||
    chart.end_date * 1000 !== Date.parse(end)
  )
    throw Error('Unexpected revenue response')
  const rows = chart.values
    .filter((x) => x.measure === measure)
    .map((x) => [new Date(x.cohort * 1000).toISOString().slice(0, 10), x.value])
  if (
    rows.length !== (Date.parse(end) - Date.parse(start)) / 86400000 + 1 ||
    rows.some(
      ([d, n], i) => !Number.isFinite(n) || Date.parse(d) !== Date.parse(start) + 86400000 * i,
    )
  )
    throw Error('Incomplete daily revenue')
  write(path.join(dataDir, key + '.json'), { at: new Date(), start, end, rows })
  console.log('RevenueCat', label, start, end, rows.length, 'days')
}
function saveCohorts(rows) {
  if (
    !Array.isArray(rows) ||
    rows.length >= 50000 ||
    rows.some(
      ([t, n, ...steps]) =>
        (steps.length !== 6 && steps.length !== 0) ||
        steps.some((x) => !Number.isSafeInteger(x) || x < 0 || x > n) ||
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
  write(path.join(dataDir, 'posthog.json'), { at: new Date(), start, rows })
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
  for (const args of charts) {
    try {
      readChart(...args)
    } catch {
      console.warn('RevenueCat unavailable for', args[0], 'Keeping previous date and numbers.')
      process.exitCode = 1
    }
  }
}
try {
  await posthog()
} catch {
  console.warn('PostHog unavailable. Keeping previous date and numbers.')
  process.exitCode = 1
}
