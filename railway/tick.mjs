// Railway cron: ask GitHub to run the dashboard refresh. GitHub's own
// schedule drops most events; workflow_dispatch runs reliably.
// GITHUB_TOKEN: fine-grained token, farm-stats only, Actions read and write.
const token = process.env.GITHUB_TOKEN
if (!token) throw Error('GITHUB_TOKEN is not set')
const res = await fetch(
  'https://api.github.com/repos/JaafarHady/farm-stats/actions/workflows/refresh.yml/dispatches',
  {
    method: 'POST',
    headers: {
      authorization: 'Bearer ' + token,
      accept: 'application/vnd.github+json',
      'x-github-api-version': '2022-11-28',
      'user-agent': 'farm-stats-clock',
    },
    body: JSON.stringify({ ref: 'main', inputs: { scheduled: 'true' } }),
    signal: AbortSignal.timeout(20000),
  },
)
if (res.status !== 204) throw Error('GitHub answered ' + res.status + ' ' + (await res.text()))
console.log('Refresh requested', new Date().toISOString())
