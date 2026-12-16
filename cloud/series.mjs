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

export function appSeries(read, from) {
  const app = {}
  for (const key of ['revenue', 'posthog']) {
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
