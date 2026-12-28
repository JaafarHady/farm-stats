// All windows are half-open. Views belong to the day a post was published:
// a period's views are the latest lifetime views of the posts published in it.
// Gains recorded during the window stay available per post for All activity.
const analytics = (() => {
  const hour = 3600000,
    day = 24 * hour
  const total = (rows, initial = 0) => rows.reduce((n, [, v]) => n + v, initial)

  function report(data, from, until) {
    const start = Math.max(from, Date.parse(data.from))
    const end = until
    const ticks = { views: [], posts: [], downloads: [] }
    const posts = []
    const values = {}
    for (const p of data.rows) {
      if (p.at >= end || start >= end) continue
      const published = p.at >= start
      const lifetime = Number.isFinite(p.views) ? p.views : (p.series.at(-1)?.[1] ?? null)
      if (published) {
        ticks.posts.push([p.at, 1])
        if (lifetime !== null) ticks.views.push([p.at, lifetime])
      }
      let last = 0,
        gain = null
      for (const [t, n] of p.series) {
        if (t >= end) break
        if (t >= start) gain = (gain ?? 0) + n - last
        last = n
      }
      if (published || gain !== null) posts.push({ ...p, gain, lifetime, published })
    }
    ticks.posts.sort((a, b) => a[0] - b[0])
    ticks.views.sort((a, b) => a[0] - b[0])
    values.views = start < end && start <= data.asOf ? total(ticks.views) : null
    values.posts = start < end && start <= data.asOf ? ticks.posts.length : null
    const app = data.app
    ticks.downloads = (app.downloads?.rows ?? []).filter(([t]) => t >= start && t < end)
    values.downloads = start < end && start <= app.downloads?.at && end > (app.downloads.since ?? 0)
        ? total(ticks.downloads) : null
    for (const k of ['revenue', 'trials', 'mrr', 'paid']) {
      const daily = (app[k]?.rows ?? [])
        .map(([d, v]) => [Date.parse(d), v])
        .filter(([t]) => t >= start && t < end)
      ticks[k] = daily
      values[k] =
        !daily.length || start % day !== 0 ? null : k === 'mrr' ? daily.at(-1)[1] : total(daily)
    }
    return { start, end, posts, values, ticks, since: app.downloads?.since }
  }

  function series(r, key, cumulative = true) {
    if (r.values[key] == null) return []
    const isDaily = !['views', 'posts', 'downloads'].includes(key)
    if (key === 'mrr') return r.ticks.mrr
    const unit =
      isDaily || r.end - r.start > 2 * day ? day : r.end - r.start <= hour ? hour / 12 : hour
    // Intraday cumulative charts retain exact observation times. Connect
    // consecutive checks directly, without manufacturing intermediate data.
    if (cumulative && !isDaily && unit !== day) {
      let n = 0
      const points = []
      for (const [t, v] of r.ticks[key]) {
        n += v
        if (points.at(-1)?.[0] === t) points.at(-1)[1] = n
        else points.push([t, n])
      }
      return points
    }
    const buckets = new Map()
    const first = Math.max(r.start, (key === 'downloads' && r.since) || 0)
    if (key === 'posts' || key === 'downloads') {
      for (let t = Math.floor(first / unit) * unit; t < r.end; t += unit) buckets.set(t, 0)
    }
    for (const [time, delta] of r.ticks[key]) {
      const t = Math.floor(time / unit) * unit
      buckets.set(t, (buckets.get(t) ?? 0) + delta)
    }
    let n = 0
    return [...buckets].map(([t, v]) => [t, cumulative ? (n += v) : v])
  }

  function funnel(source, from, end) {
    if (!source || from > source.at || from >= end || end <= source.since) return null
    const counts = Array(7).fill(0)
    for (const [d, ...row] of source.rows) {
      const t = Date.parse(d)
      if (t < from || t >= end) continue
      row.forEach((v, i) => (counts[i] += v))
    }
    return counts
  }
  function accounts(posts) {
    const by = new Map()
    for (const p of posts)
      if (p.published && p.lifetime !== null)
        by.set(p.handle, [...(by.get(p.handle) ?? []), p.lifetime])
    return [...by]
      .map(([handle, v]) => {
        v.sort((a, b) => a - b)
        const m = v.length >> 1
        return {
          handle,
          posts: v.length,
          median: Math.round(v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2),
          views: v.reduce((a, b) => a + b, 0),
        }
      })
      .sort((a, b) => b.views - a.views)
  }
  return { report, series, funnel, accounts }
})()
if (typeof module !== 'undefined') module.exports = analytics
