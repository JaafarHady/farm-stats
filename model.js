// All windows are half-open. Snapshot deltas belong to the check that recorded
// them, including changes to posts published before the selected window.
const analytics = (() => {
  const hour = 3600000,
    day = 24 * hour
  const snapshots = ['revenue', 'trials', 'mrr', 'paid']
  const total = (rows, initial = 0) => rows.reduce((n, [, v]) => n + v, initial)

  // Apply the same elapsed time to both days, even if one source is delayed.
  // Through is inclusive so a check at the cutoff belongs to both windows.
  function intraday(data, midnight, until, offset = 0) {
    const cutoff = (at) => Math.min(until - 1, at ?? midnight - 1) - offset
    const through = { views: cutoff(data.asOf), posts: cutoff(data.asOf) }
    for (const key of ['downloads', ...snapshots]) through[key] = cutoff(data.app[key]?.at)
    return report(data, midnight - offset, until - offset, through)
  }

  function report(data, from, until, through = null) {
    const start = Math.max(from, Date.parse(data.from))
    const end = until
    const ticks = { views: [], posts: [], downloads: [] }
    const posts = []
    const values = {}
    const postEnd = through ? through.views + 1 : end
    for (const p of data.rows) {
      if (p.at >= postEnd || start >= postEnd) continue
      const published = p.at >= start
      if (published) ticks.posts.push([p.at, 1])
      let last = 0,
        gain = null
      const hours = new Map()
      for (const [t, n] of p.series) {
        if (t >= postEnd) break
        if (t >= start) {
          ticks.views.push([t, n - last])
          if (through) {
            const bucket = Math.floor(t / hour) * hour
            hours.set(bucket, (hours.get(bucket) ?? 0) + n - last)
          }
          gain = (gain ?? 0) + n - last
        }
        last = n
      }
      if (published || gain !== null) posts.push({ ...p, gain, published, hourly: [...hours] })
    }
    ticks.posts.sort((a, b) => a[0] - b[0])
    ticks.views.sort((a, b) => a[0] - b[0])
    values.views = ticks.views.length ? total(ticks.views) : null
    values.posts = start < postEnd && start <= data.asOf ? ticks.posts.length : null
    const app = data.app
    const downloadEnd = through ? through.downloads + 1 : end
    ticks.downloads = (app.downloads?.rows ?? []).filter(([t]) => t >= start && t < downloadEnd)
    values.downloads =
      start < downloadEnd && start <= app.downloads?.at ? total(ticks.downloads) : null
    for (const k of snapshots) {
      if (through) {
        const readings = (app[k]?.history ?? []).filter(([t]) => t >= start && t <= through[k])
        const last = readings.at(-1)
        ticks[k] = readings
        values[k] = last && through[k] - last[0] < hour ? last[1] : null
        continue
      }
      const daily = (app[k]?.rows ?? [])
        .map(([d, v]) => [Date.parse(d), v])
        .filter(([t]) => t >= start && t < end)
      ticks[k] = daily
      values[k] =
        !daily.length || start % day !== 0 ? null : k === 'mrr' ? daily.at(-1)[1] : total(daily)
    }
    return { start, end, posts, values, ticks, through }
  }

  function series(r, key, cumulative = true) {
    if (r.values[key] == null) return []
    const isDaily = snapshots.includes(key)
    if (r.through && isDaily) {
      // The last reading in each hour is a running total, or a balance for MRR.
      const hourly = new Map()
      for (const [t, value] of r.ticks[key]) hourly.set(Math.floor(t / hour) * hour, value)
      const readings = [...hourly]
      if (cumulative || key === 'mrr') return readings
      return readings.map(([t, n], i) => [t, n - (readings[i - 1]?.[1] ?? 0)])
    }
    if (key === 'mrr') return r.ticks.mrr
    const unit = r.through
      ? hour
      : isDaily || r.end - r.start > 2 * day
        ? day
        : r.end - r.start <= hour
          ? hour / 12
          : hour
    // Intraday cumulative charts retain exact observation times. Connect
    // consecutive checks directly, without manufacturing intermediate data.
    if (cumulative && !r.through && !isDaily && unit !== day) {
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
    if (key === 'posts' || key === 'downloads') {
      const end = r.through ? r.through[key] + 1 : r.end
      for (let t = Math.floor(r.start / unit) * unit; t < end; t += unit) buckets.set(t, 0)
    }
    for (const [time, delta] of r.ticks[key]) {
      const t = Math.floor(time / unit) * unit
      buckets.set(t, (buckets.get(t) ?? 0) + delta)
    }
    let n = 0
    return [...buckets].map(([t, v]) => [t, cumulative ? (n += v) : v])
  }

  function funnel(source, from, end) {
    if (!source || from > source.at || from >= end) return null
    const counts = Array(7).fill(0)
    for (const [d, ...row] of source.rows) {
      const t = Date.parse(d)
      if (t < from || t >= end) continue
      row.forEach((v, i) => (counts[i] += v))
    }
    return counts
  }
  return { report, intraday, series, funnel }
})()
if (typeof module !== 'undefined') module.exports = analytics
