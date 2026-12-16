export function normalize(body, handle) {
  const arr = [
    body.rows,
    body.videos,
    body.data,
    body.items,
    body.itemList,
    body.data?.itemList,
    body,
  ].find(Array.isArray)
  if (!arr?.length) throw Error(body.error_code || 'no posts')
  const posts = []
  for (const v of arr) {
    const author = v.author?.username ?? v.author?.handle ?? v.author?.uniqueId ?? body.handle
    if (typeof author !== 'string' || author.toLowerCase() !== handle.toLowerCase()) continue
    const stats = v.stats ?? v
    const at = v.created_at
      ? Date.parse(v.created_at)
      : v.postedAt
        ? Date.parse(v.postedAt)
        : Number(v.createTime) * 1000
    const id = v.post_id ?? v.id
    const views = stats.plays ?? stats.playCount ?? stats.views
    if (
      !/^\d{15,24}$/.test(id) ||
      typeof id !== 'string' ||
      !Number.isFinite(at) ||
      views == null ||
      !Number.isSafeInteger(+views) ||
      +views < 0 ||
      !String(views).trim()
    )
      continue
    const n = (x) =>
      x == null || !String(x).trim() || !Number.isSafeInteger(+x) || +x < 0 ? null : Number(x)
    posts.push({
      id,
      handle,
      at,
      views: +views,
      likes: n(stats.diggCount ?? stats.likes),
      shares: n(stats.shareCount ?? stats.shares),
      comments: n(stats.commentCount ?? stats.comments),
      saves: n(stats.saves ?? stats.collectCount),
      caption: v.description ?? v.text ?? v.desc ?? '',
      kind: v.duration_s > 0 && v.url?.includes('/video/') ? 'video' : 'photo',
    })
  }
  if (!posts.length) throw Error('no usable posts')
  return posts
}

export function reconcile(old, crawl, free, now) {
  const posts = { ...old }
  const a = new Map(crawl.map((x) => [x.id, x])),
    b = new Map(free.map((x) => [x.id, x]))
  for (const id of new Set([...a.keys(), ...b.keys()])) {
    const p = { ...(a.get(id) ?? b.get(id)) },
      prior = old[id],
      other = b.get(id)
    if (prior && (prior.handle !== p.handle || Math.abs(prior.at - p.at) > 60000)) continue
    const conflict = !!(
      a.has(id) &&
      other &&
      Math.abs(p.views - other.views) > Math.max(25, 0.05 * p.views)
    )
    // A transient zero, clock mismatch or regression must not reset the published series.
    if (prior && prior.views > p.views && !(other && a.has(id) && p.views === other.views)) {
      posts[id] = { ...prior, conflict: true }
      continue
    }
    const carried = {}
    for (const key of ['likes', 'shares', 'comments', 'saves']) {
      p[key] ??= other?.[key] ?? null
      if (p[key] == null && prior?.[key] != null) {
        p[key] = prior[key]
        carried[key] = prior.carried?.[key] ?? prior.observed
      }
    }
    const history = [...(prior?.history ?? [])]
    const sample = [now, p.views, p.likes, p.comments, p.shares, p.saves]
    if (history.at(-1)?.slice(1).join() != sample.slice(1).join()) history.push(sample)
    posts[id] = {
      ...p,
      observed: now,
      history,
      carried,
      conflict,
      alternateViews: conflict ? other.views : undefined,
      via: a.has(id) ? (other ? 'both' : 'crawl') : 'sft',
    }
  }
  return posts
}

// Only the full public feed may introduce IDs. Old account history predates
// this dashboard. Explicit fields keep captions and provider URLs private.
export function discover(primary, known, now) {
  const found = []
  const ids = new Set(known.map((p) => p.id))
  const handles = new Set(known.map((p) => p.handle))
  for (const p of primary) {
    if (
      ids.has(p.id) ||
      !handles.has(p.handle) ||
      p.kind !== 'photo' ||
      !Number.isSafeInteger(p.at) ||
      p.at < Date.parse('2026-12-16') ||
      p.at > now
    )
      continue
    ids.add(p.id)
    found.push({
      id: p.id,
      handle: p.handle,
      at: p.at,
      format: 'other',
      hook: '',
      cover: false,
      slides: 0,
      series: [],
    })
  }
  return found
}
