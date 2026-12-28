// UTC sampling times are observation times. Keep unchanged observations too:
// a measured zero change is different from an interval without a check.
export function samples(post, ...sets) {
  const byTime = new Map()
  for (const series of [...sets, [[post.observed, post.views]]]) {
    for (const [t, v] of series ?? []) {
      if (Number.isSafeInteger(t) && t >= post.at && Number.isSafeInteger(v) && v >= 0)
        byTime.set(t, v)
    }
  }
  return [...byTime].sort(([a], [b]) => a - b)
}

// History keeps one reading per day, the last one, so the file stays small.
export function daily(series) {
  return [...new Map(series.map((x) => [Math.floor(x[0] / 86400000), x])).values()]
}

// The history page: skip sources read from a later start, and mark when app
// tracking began so earlier days show no reading instead of zero.
export function historySeries(read, from) {
  const app = appSeries((key) => {
    const input = read(key)
    return input?.start && input.start <= from ? input : null
  }, from)
  if (app.downloads?.rows.length) {
    const since = Math.floor(app.downloads.rows[0][0] / 86400000) * 86400000
    app.downloads.since = since
    if (app.funnel) app.funnel.since = since
  }
  return app
}

export function appSeries(read, from) {
  const app = {}
  for (const key of ['revenue', 'mrr', 'trials', 'paid', 'posthog']) {
    const input = read(key)
    if (!input?.rows || !Number.isFinite(Date.parse(input.at))) continue
    if (key === 'posthog') {
      if (
        !input.rows.every(
          ([ts, n]) =>
            Number.isSafeInteger(ts) && ts % 300 === 0 && Number.isSafeInteger(n) && n > 0,
        )
      )
        continue
      app.downloads = {
        at: Date.parse(input.at),
        rows: input.rows
          .filter(([ts]) => ts * 1000 >= Date.parse(from))
          .map(([ts, n]) => [ts * 1000, n]),
      }
      // Only day-level counts leave the build for the seven conversion milestones.
      if (
        input.rows.every(
          (row) =>
            row.length === 8 &&
            row.slice(2).every((x) => Number.isSafeInteger(x) && x >= 0 && x <= row[1]),
        )
      ) {
        const byDay = new Map()
        for (const [t, ...counts] of input.rows) {
          if (t * 1000 < Date.parse(from)) continue
          const day = new Date(t * 1000).toISOString().slice(0, 10)
          const totals = byDay.get(day) ?? Array(7).fill(0)
          counts.forEach((n, i) => (totals[i] += n))
          byDay.set(day, totals)
        }
        app.funnel = {
          at: Date.parse(input.at),
          rows: [...byDay].map(([day, counts]) => [day, ...counts]),
        }
      }
      continue
    }
    const rows = input.rows.filter(([d]) => d >= from).map(([day, n]) => [day, n])
    if (
      rows.some(([d, n]) => !/^\d{4}-\d\d-\d\d$/.test(d) || !Number.isFinite(n)) ||
      new Set(rows.map(([day]) => day)).size !== rows.length
    )
      throw Error('Invalid daily series')
    if (!rows.length) continue
    app[key] = { at: Date.parse(input.at), rows }
  }
  return app
}
