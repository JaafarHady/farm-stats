const $ = (q) => document.querySelector(q),
  $$ = (q) => [...document.querySelectorAll(q)]
const icons = {
  app: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  trend: 'M3 16 10 9l4 4 7-9M5 19v2m5-6v6m5-4v4m5-10v10',
  layers: 'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
  users: 'M14 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M2 21v-2q0-5 8-5t8 5v2M17 4q6 4 0 8m2 3q3 1 3 6',
  info: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v5m0-9v.3',
  calendar: 'M4 5h16v16H4zM4 10h16M8 3v4m8-4v4',
  down: 'm6 9 6 6 6-6',
  refresh: 'M20 11a8 8 0 1 0-2 6M20 5v6h-6',
  phone: 'M8 2h8q3 0 3 3v14q0 3-3 3H8q-3 0-3-3V5q0-3 3-3M10 18h4',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6',
  download: 'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
  up: 'M6 18 18 6M6 6h12v12',
  x: 'M6 6l12 12M6 18 18 6',
  right: 'm9 6 6 6-6 6',
  view: 'M2 12Q12-3 22 12 12 27 2 12M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  heart: 'M12 21 3 12C-2 4 8 0 12 7c4-7 14-3 9 5Z',
  save: 'M5 3h14v18l-7-5-7 5z',
  share: 'M3 19q0-12 11-12V3l8 8-8 7v-4Q7 13 3 19Z',
}
const ico = (k) =>
  '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" aria-hidden="true"><path d="' +
  icons[k] +
  '"/></svg>'
$$('[data-icon]').forEach((e) => (e.outerHTML = ico(e.dataset.icon)))
const esc = (s) =>
  String(s ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
const num = (n) => (n == null ? '—' : n.toLocaleString('en-US', { maximumFractionDigits: 1 }))
const pct = (n) => (n == null ? '—' : (100 * n).toFixed(1) + '%')
const day = (t) => new Date(t).toISOString().slice(0, 10)
const date = (t, time = false) =>
  new Date(t).toLocaleString('en-US', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
    ...(time ? { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' } : {}),
  })
const pretty = (s) => s[0].toUpperCase() + s.slice(1).toLowerCase().replaceAll('-', ' ')
const fmt = (s) =>
  ({
    'not-to-do-pro-tip': 'Pro tip',
    'roast-study': 'Roast + study',
    'healthy-snack-inspo': 'Snack inspo',
    'habit-grid': 'Habit grid',
  })[s] || pretty(s)
const sum = (a, k) => a.reduce((s, p) => s + (p[k] ?? 0), 0)
const metric = (a, k) => (a.length && a.every((p) => p[k] != null) ? sum(a, k) : null)
const med = (a) => {
  const v = a.map((p) => p.views).sort((a, b) => a - b)
  return v.length ? (v[Math.floor(v.length / 2)] + v[Math.ceil(v.length / 2) - 1]) / 2 : null
}
const rate = (a) =>
  sum(a, 'views') && a.every((p) => [p.likes, p.comments, p.shares].every((x) => x != null))
    ? (sum(a, 'likes') + sum(a, 'comments') + sum(a, 'shares')) / sum(a, 'views')
    : null
const group = (a, k) => {
  const groups = new Map()
  for (const item of a) {
    if (!groups.has(item[k])) groups.set(item[k], [])
    groups.get(item[k]).push(item)
  }
  return [...groups]
}
const phoneTag = (p) => '<span class="phone ' + p + '"><b></b>' + pretty(p) + '</span>'
let data,
  tab = 'Posts',
  sort = 'views',
  dir = -1,
  limit = 8,
  filter = null,
  csv = [],
  metricKey = 'views'
let current = [],
  scope = []
const keys = {
  views: ['Views', 'view'],
  likes: ['Likes', 'heart'],
  saves: ['Saves', 'save'],
  comments: ['Comments', 'heart'],
  shares: ['Shares', 'share'],
  rate: ['Engagement', 'trend'],
  count: ['Posts', 'layers'],
}
function delta(a, k) {
  if (!a.length || k === 'count' || a.some((p) => !p.prior || p.stale || p.conflict)) return ''
  const prior = value(
      a.map((p) => p.prior),
      k,
    ),
    now = value(a, k)
  if (prior == null || now == null) return ''
  const diff = now - prior
  if (Math.abs(diff) < (k === 'rate' ? 0.00005 : 0.00001)) return ''
  const text = k === 'rate' ? (Math.abs(diff) * 100).toFixed(2) + ' pt' : num(Math.abs(diff))
  return (
    '<em class="' +
    (diff > 0 ? 'positive' : 'negative') +
    '" title="Change since previous check">' +
    (diff > 0 ? '+' : '−') +
    text +
    '</em>'
  )
}
const source = (p) =>
  p.conflict
    ? 'Counters differ'
    : p.stale
      ? 'Last known'
      : p.via === 'both'
        ? 'Both providers'
        : p.via === 'sft'
          ? 'Free provider only'
          : 'Full provider only'
const cover = (p) =>
  p.cover
    ? '<img loading="lazy" alt="" src="' + p.id + '.webp">'
    : '<div class="placeholder">' + ico('phone') + '</div>'
const title = (p) => p.hook || fmt(p.format)
function render() {
  const days = +$('#period').value,
    today = Date.parse(day(Date.now())),
    start = days === -1 ? today - 86400000 : days ? today - (days - 1) * 86400000 : 0
  scope = data.rows.filter(
    (p) =>
      p.at >= start && (days !== -1 || p.at < today) &&
      ['device', 'account', 'format'].every(
        (id, i) => !$('#' + id).value || $('#' + id).value === p[['phone', 'handle', 'format'][i]],
      ),
  )
  const ago = Date.now() - data.asOf
  $('#fresh').textContent =
    (ago > 10800000 ? 'Snapshot · ' : 'Updated ') + date(data.asOf, true) + ' UTC'
  $('.dot').classList.toggle('old', ago > 10800000)
  $('#summary').textContent = scope.length
    ? plural(group(scope, 'phone').length, 'iPhone') +
      ' · ' +
      plural(group(scope, 'handle').length, 'TikTok account') +
      ' · ' +
      plural(scope.length, 'published post')
    : 'No tracked posts published in this period.'
  const stale = scope.filter((p) => p.stale || p.conflict).length,
    missing = data.expected - data.rows.length
  const older = scope.filter((p) => Object.keys(p.carried ?? {}).length).length
  const warnings = [
    older ? plural(older, 'post') + ' with older individual counters' : '',
    data.full < data.accounts
      ? 'Full feeds available for ' + data.full + ' of ' + data.accounts + ' accounts'
      : '',
    missing ? missing + ' logged posts awaiting a match' : '',
    stale ? stale + ' posts with older or conflicting counts' : '',
    ago > 10800000 ? 'Last snapshot is over 3 hours old' : '',
  ].filter(Boolean)
  $('#warning').hidden = !warnings.length
  $('#warning').textContent = warnings.join(' · ')
  $('#kpis').innerHTML = Object.entries(keys)
    .map(
      ([k, [label, icon]]) =>
        '<button data-metric="' +
        k +
        '" aria-pressed="' +
        (k === metricKey) +
        '"><small>' +
        label +
        '</small><strong>' +
        display(scope, k) +
        delta(scope, k) +
        '</strong></button>',
    )
    .join('')
  $$('[data-metric]').forEach(
    (b) =>
      (b.onclick = () => {
        metricKey = b.dataset.metric
        render()
      }),
  )
  drawChart()
  highlights()
  drawTable()
}
function drawChart() {
  const k = metricKey
  const c = $('#chart')
  $('#summary').title = 'Posts by publication date in UTC'
  $('#comparison').textContent = data.baseline
    ? 'Changes since ' + date(data.baseline, true) + ' UTC'
    : ''
  const mode = $('#chartMode').value
  c.classList.toggle('curve', mode === 'curve')
  const figures = $('#figures')
  figures.innerHTML =
    '<div><small>' +
    keys[k][0] +
    '</small><strong>' +
    display(scope, k) +
    '</strong></div><div><small>Median views</small><strong>' +
    num(med(scope)) +
    '</strong></div><div><small>Posts at 1K+</small><strong>' +
    scope.filter((p) => p.views >= 1000).length +
    ' / ' +
    scope.length +
    '</strong></div>'
  if (mode === 'curve') return curve(k)

  const max = Math.max(...scope.map((p) => value([p], k) || 0), 0) || 1
  const top = ceiling(max),
    gap = top / 4
  const a = scope.slice(-70)
  $('#chart').innerHTML = a.length
    ? '<div class="grid">' +
      [4, 3, 2, 1, 0].map((i) => '<div><span>' + tick(gap * i, k) + '</span></div>').join('') +
      '</div><div class="bars">' +
      a
        .map(
          (p) =>
            '<button class="bar ' +
            p.phone +
            '" data-id="' +
            p.id +
            '" aria-label="@' +
            esc(p.handle) +
            ' ' +
            display([p], k) +
            ' ' +
            k +
            '"><span style="height:' +
            (value([p], k) == null ? 0 : (value([p], k) * 100) / top) +
            '%"></span></button>',
        )
        .join('') +
      '</div><div class="dates">' +
      group(
        a.map((p) => ({ ...p, day: day(p.at) })),
        'day',
      )
        .map(
          ([d, g]) =>
            '<span style="flex:' +
            g.length +
            '">' +
            (g.length / a.length > 0.1 || a.length < 6 ? date(d) : '') +
            '</span>',
        )
        .join('') +
      '</div>'
    : '<p>No posts in this window</p>'
  $('#chart-caption').innerHTML =
    phoneTag('BRAVO') +
    phoneTag('CHARLIE') +
    '<span>' +
    keys[k][0] +
    ' by post · ' +
    (a.length < scope.length ? 'latest 70' : 'oldest first') +
    '</span>'
  $$('.bar').forEach((b) => {
    const p = a.find((x) => x.id === b.dataset.id)
    b.onfocus = b.onmouseenter = () => {
      const r = b.getBoundingClientRect(),
        t = $('#tip')
      t.innerHTML =
        '<strong>@' +
        esc(p.handle) +
        '</strong><br>' +
        date(p.at, true) +
        ' UTC<br>' +
        display([p], k) +
        ' ' +
        k
      t.style.left = Math.min(innerWidth - 190, Math.max(8, r.left - 72)) + 'px'
      t.style.top = Math.max(6, r.top - 76) + 'px'
      t.hidden = false
    }
    b.onblur = b.onmouseleave = () => ($('#tip').hidden = true)
    b.onclick = () => showPost(p)
  })
}
function setTab(name) {
  tab = name
  filter = null
  limit = 8
  dir = -1
  sort = 'views'
  $('#search').value = ''
  drawTable()
}
function drawTable() {
  $$('#tabs button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.tab === tab))
  const q = $('#search').value.toLowerCase().trim().replace(/^@/, '')
  current = scope.filter(
    (p) =>
      (!$('#device').value || p.phone === $('#device').value) &&
      (!filter || p[filter.key] === filter.val) &&
      [p.handle, title(p), fmt(p.format)].some((x) => x.toLowerCase().includes(q)),
  )
  $('#filter').innerHTML = filter
    ? '<button id="reset">' +
      esc(filter.key === 'format' ? fmt(filter.val) : '@' + filter.val) +
      ' ' +
      ico('x') +
      '</button>'
    : ''
  if (filter)
    $('#reset').onclick = () => {
      filter = null
      drawTable()
    }
  const single = tab === 'Posts',
    key = tab === 'Accounts' ? 'handle' : 'format'
  const items = (single ? current.map((p) => [p.id, [p]]) : group(current, key)).map(([name, a]) => ({
    name,
    a,
    views: sum(a, 'views'),
    median: med(a),
    count: a.length,
    likes: metric(a, 'likes'),
    saves: metric(a, 'saves'),
    comments: metric(a, 'comments'),
    shares: metric(a, 'shares'),
    rate: rate(a),
    at: Math.max(...a.map((p) => p.at)),
  }))
  items.sort((x, y) => (x[sort] == null ? 1 : y[sort] == null ? -1 : dir * (x[sort] - y[sort])))
  $('#resultcount').textContent = items.length
  const cols = single
    ? {
        at: 'Posted',
        views: 'Views',
        likes: 'Likes',
        saves: 'Saves',
        comments: 'Comments',
        shares: 'Shares',
        rate: 'Eng. rate',
      }
    : {
        count: 'Posts',
        views: 'Views',
        median: 'Median',
        likes: 'Likes',
        saves: 'Saves',
        rate: 'Eng. rate',
      }
  const max = Math.max(1, ...items.map((x) => x.views))
  const cell = (o, k) => (k === 'rate' ? pct(o[k]) : k === 'at' ? date(o[k]) : num(o[k]))
  csv = [
    ['Group', 'Account', 'Format', 'Phone', 'TikTok ID', ...Object.values(cols)],
    ...items.map((o) => [
      single ? title(o.a[0]) : o.name,
      single ? o.a[0].handle : '',
      single ? fmt(o.a[0].format) : '',
      single ? o.a[0].phone : '',
      single ? o.name : '',
      ...Object.keys(cols).map((k) =>
        k === 'at' ? new Date(o[k]).toISOString() : k === 'rate' ? pct(o.rate) : o[k],
      ),
    ]),
  ]
  $('#table').innerHTML = items.length
    ? '<table><thead><tr><th>' +
      tab.slice(0, -1) +
      '</th>' +
      Object.entries(cols)
        .map(
          ([k, v]) =>
            '<th class="col-' +
            k +
            '"><button data-key="' +
            k +
            '">' +
            v +
            (sort === k ? (dir < 0 ? ' ↓' : ' ↑') : '') +
            '</button></th>',
        )
        .join('') +
      '<th></th></tr></thead><tbody>' +
      items
        .slice(0, limit)
        .map((o, i) => {
          const p = o.a[0]
          const heading = single ? title(p) : key === 'format' ? fmt(o.name) : '@' + o.name
          const sub = single
            ? '@' + p.handle + ' · ' + fmt(p.format)
            : key === 'handle'
              ? pretty(p.phone)
              : plural(group(o.a, 'handle').length, 'account')
          return (
            '<tr data-index="' +
            i +
            '"><td><button class="entry">' +
            (single ? cover(p) : '<span class="rank">' + String(i + 1).padStart(2, '0') + '</span>') +
            '<span><strong>' +
            esc(heading) +
            '</strong><small>' +
            esc(sub) +
            (o.a.some((x) => x.stale || x.conflict) ? ' · Check data' : '') +
            '</small></span></button></td>' +
            Object.keys(cols)
              .map(
                (k) =>
                  '<td class="col-' +
                  k +
                  '">' +
                  cell(o, k) +
                  (k === 'views' ? delta(o.a, k) : '') +
                  (k === 'views'
                    ? '<div class="meter"><span style="width:' +
                      (100 * o.views) / max +
                      '%"></span></div>'
                    : '') +
                  '</td>',
              )
              .join('') +
            '<td>' +
            ico('right') +
            '</td></tr>'
          )
        })
        .join('') +
      '</tbody></table>'
    : '<p class="empty">No matches. Try a different date, device or search.</p>'
  $$('[data-key]').forEach(
    (b) =>
      (b.onclick = () => {
        dir = sort === b.dataset.key ? -dir : -1
        sort = b.dataset.key
        drawTable()
      }),
  )
  $$('[data-index]').forEach(
    (tr) =>
      (tr.onclick = () => {
        const o = items[+tr.dataset.index]
        if (single) return showPost(o.a[0])
        filter = { key, val: o.name }
        tab = 'Posts'
        sort = 'views'
        dir = -1
        limit = 8
        drawTable()
      }),
  )
  $('#more').innerHTML =
    items.length > limit
      ? '<button>Show ' +
        Math.min(10, items.length - limit) +
        ' more ' +
        tab.toLowerCase() +
        ' ' +
        ico('down') +
        '</button>'
      : ''
  if ($('#more button'))
    $('#more button').onclick = () => {
      limit += 10
      drawTable()
    }
}
function dialog(content) {
  $('#tip').hidden = true
  const el = $('#detail')
  el.innerHTML = '<button id="close" aria-label="Close">' + ico('x') + '</button>' + content
  $('#close').onclick = () => el.close()
  el.showModal()
  el.scrollTop = 0
  el.onclick = (e) => {
    const r = el.getBoundingClientRect()
    if (
      e.target === el &&
      (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
    )
      el.close()
  }
}
function showPost(p) {
  const m = [
    ['Views', num(p.views)],
    ['Likes', num(p.likes)],
    ['Saves', num(p.saves)],
    ['Comments', num(p.comments)],
    ['Shares', num(p.shares)],
    ['Engagement', pct(rate([p]))],
  ]
  dialog(
    '<div class="detailhead">' +
      phoneTag(p.phone) +
      ' · ' +
      date(p.at, true) +
      ' UTC</div><h2>' +
      esc(title(p)) +
      '</h2><p>@' +
      esc(p.handle) +
      ' · ' +
      esc(fmt(p.format)) +
      '</p><div class="detailbody">' +
      (p.cover ? cover(p) : '') +
      '<div>' +
      m
        .map(([label, n]) => '<div><small>' + label + '</small><strong>' + n + '</strong></div>')
        .join('') +
      '</div></div><p>' +
      source(p) +
      ' · ' +
      date(p.observed, true) +
      ' UTC</p>' +
      (Object.keys(p.carried ?? {}).length
        ? '<p>Older counts · ' +
          Object.entries(p.carried)
            .map(([k, t]) => esc(k) + ' ' + date(t, true))
            .join(', ') +
          ' UTC</p>'
        : '') +
      '<a class="cta" target="_blank" rel="noopener noreferrer" href="https://www.tiktok.com/@' +
      encodeURIComponent(p.handle) +
      '/photo/' +
      p.id +
      '">See original on TikTok ' +
      ico('up') +
      '</a>',
  )
}
function about() {
  const r = data.rows
  dialog(
    '<h2>About the data</h2><p>The first verified phone post went live December 10, 2026 at 13:19 UTC. The ten posts on December 10 and the next eighteen on December 14–15 are counted by their actual publication date. Only posts matched to a phone run by TikTok ID or a unique publication time within ten minutes count. Older account traffic stays out.</p><h3>Coverage</h3><p>' +
      r.length +
      ' of ' +
      data.expected +
      ' logged posts matched. ' +
      r.filter((p) => p.via === 'both' && !p.stale).length +
      ' appeared in both Monid feeds on the last check. ' +
      r.filter((p) => p.stale).length +
      ' use older readings. ' +
      r.filter((p) => p.conflict).length +
      ' have a counter discrepancy.</p><p>Hourly checks use Crawl4AI for up to 100 posts per account. SFT cross-checks recent posts every other hour and when a check misses a post. Both run on Monid. Each TikTok ID counts once. We prefer the full feed. If a post disappears, we keep its previous reading and mark it. Older counters are flagged. Unknown values stay blank. Changes compare the same posts against the previous complete reading. A change is hidden if a comparable reading is missing.</p><h3>Reading the chart</h3><p>The blue line adds current totals in order of publication. It shows how much each release contributed to the current total, not when views arrived. In the per-post chart, each bar is one post, ordered by publication time in UTC. Select a bar to inspect it. Date filters select posts by publication date. Counts are cumulative as of the latest reading, so older posts have had more time to grow.</p><p>Engagement is likes, comments and shares divided by views. Median is the middle post by views. Views are plays, not unique viewers. Device share is each phone’s fraction of views.</p><h3>App activity</h3><p>PostHog counts distinct people who started production onboarding and later reached a paywall. RevenueCat reports app-wide revenue when available. These numbers include every acquisition channel. Revenue is after refunds, before fees and taxes. The latest day is provisional.</p>',
  )
}
function outcomes() {
  const { onboarding: a, revenue: r } = data.app
  $('#outcomes').innerHTML =
    '<div><h2>App activity</h2><p>All channels since Dec 10, 2026 · independent of the post filters</p></div><article>' +
    (a
      ? '<div><small>Started onboarding</small><strong>' +
        num(a.starts) +
        '</strong><small>PostHog · ' +
        date(a.at, true) +
        ' UTC</small></div><div><small>Reached paywall</small><strong>' +
        num(a.reached) +
        '</strong><small>' +
        pct(a.starts ? a.reached / a.starts : null) +
        ' of starters</small></div>'
      : '') +
    (r
      ? '<div><small>Revenue · USD</small><strong>$' +
        r.usd.toFixed(2) +
        '</strong><small>RevenueCat · ' +
        date(r.at, true) +
        ' UTC</small></div>'
      : '') +
    '</article>'
}
function toast(text) {
  $('#toast').textContent = text
  $('#toast').hidden = false
  setTimeout(() => ($('#toast').hidden = true), 3600)
}
async function fetchData(silent = false) {
  try {
    const r = await fetch('data.json?v=' + Date.now(), { cache: 'no-store' })
    if (!r.ok) throw Error()
    const next = await r.json(),
      last = data?.asOf
    if (!Array.isArray(next.rows) || !next.rows.length) throw Error()
    if (last && next.asOf < last) return
    data = next
    configure()
    render()
    outcomes()
    if (last && !silent)
      toast(last === data.asOf ? 'Already showing the latest published snapshot' : 'Snapshot updated')
  } catch {
    if (data) toast('Could not refresh. Showing saved readings.')
    else $('#summary').textContent = 'Could not load data. Please retry.'
  }
}
$('#method').onclick = $('#info').onclick = about
$$('.controls select').forEach(
  (el) =>
    (el.onchange = () => {
      setTab('Posts')
      render()
    }),
)
$('#refresh').onclick = () => {
  dialog(
    '<h2>Refresh data</h2><p>GitHub checks TikTok every hour. The last public snapshot is from ' +
      (data ? date(data.asOf, true) + ' UTC' : 'an unknown time') +
      '.</p><button class="cta" id="reload">Load latest snapshot ' +
      ico('refresh') +
      '</button><h3>Owner controls</h3><p>To request a fresh check, sign in to GitHub and select Run workflow on main. Only maintainers can start a paid refresh.</p><a class="cta" target="_blank" rel="noopener noreferrer" href="https://github.com/JaafarHady/farm-stats/actions/workflows/refresh.yml">Run on GitHub ' +
      ico('up') +
      '</a>',
  )
  $('#reload').onclick = () => {
    $('#detail').close()
    fetchData()
  }
}
$('#search').oninput = () => {
  limit = 8
  drawTable()
}
$$('[data-tab]').forEach((b) => (b.onclick = () => setTab(b.dataset.tab)))
$('#export').onclick = () => {
  const quote = (x) =>
    '"' +
    String(x ?? '')
      .replace(/^[=+@-]/, "'$&")
      .replaceAll('"', '""') +
    '"'
  const link = document.createElement('a')
  link.href = URL.createObjectURL(
    new Blob([csv.map((row) => row.map(quote).join(',')).join('\r\n')], { type: 'text/csv' }),
  )
  link.download = 'farm-' + tab.toLowerCase() + '.csv'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
const plural = (n, s) => n + ' ' + s + (n === 1 ? '' : 's')
const value = (a, k) => (k === 'rate' ? rate(a) : k === 'count' ? a.length : metric(a, k))
const tick = (v, k) => (k === 'rate' ? pct(v) : num(v))
const display = (a, k) => tick(value(a, k), k)
const ceiling = (m) => {
  const step = 10 ** Math.floor(Math.log10((m || 1) / 4))
  return Math.ceil((m || 1) / 4 / step) * step * 4
}
function configure() {
  for (const [id, k] of [
    ['account', 'handle'],
    ['format', 'format'],
  ]) {
    const el = $('#' + id),
      was = el.value
    el.length = 1
    group(data.rows, k)
      .map((x) => x[0])
      .sort()
      .forEach((s) => el.add(new Option(k === 'format' ? fmt(s) : '@' + s, s)))
    el.value = was
  }
  const share = new URLSearchParams(location.search)
  for (const id of ['device', 'format', 'account', 'period', 'chartMode']) {
    const el = $('#' + id)
    if ([...el.options].some((x) => x.value === share.get(id))) el.value = share.get(id)
  }
  if (Object.hasOwn(keys, share.get('metric'))) metricKey = share.get('metric')
}
function curve(k) {
  const el = $('#chart'),
    footer = $('#chart-caption')
  const rows = scope.filter((p) => value([p], k) != null)
  const points = rows.map((p, i) => ({ p, v: value(rows.slice(0, i + 1), k) }))
  if (!points.length) {
    el.innerHTML = '<p>No readings for this selection</p>'
    footer.innerHTML = ''
    return
  }
  const max = ceiling(Math.max(...points.map((o) => o.v)))
  const width = Math.max(240, el.clientWidth),
    height = el.clientHeight
  const px = (i) => ((i + 1) * width) / points.length,
    py = (v) => height - ((height - 4) * v) / max
  const line = points.map(({ v }, i) => px(i) + ',' + py(v)).join(' ')
  el.innerHTML =
    '<div class="grid">' +
    [4, 3, 2, 1, 0].map((i) => '<div><span>' + tick((max * i) / 4, k) + '</span></div>').join('') +
    '</div><svg class="plot" viewBox="0 0 ' +
    width +
    ' ' +
    height +
    '" preserveAspectRatio="none"><defs><linearGradient id="wash" x2="0" y2="1"><stop stop-color="#2b7aff" stop-opacity=".17"/><stop offset="1" stop-color="#5190fc" stop-opacity=".015"/></linearGradient></defs><polygon fill="url(#wash)" points="0,' +
    height +
    ' ' +
    line +
    ' ' +
    width +
    ',' +
    height +
    '"/><polyline fill="none" stroke="#216efa" stroke-width="2.3" stroke-linejoin="round" points="0,' +
    height +
    ' ' +
    line +
    '"/>' +
    points
      .map(
        ({ v }, i) =>
          '<circle cx="' +
          px(i) +
          '" cy="' +
          py(v) +
          '" r="' +
          (i === points.length - 1 ? 4.6 : 2.4) +
          '" fill="#196cf6" stroke="' +
          (i === points.length - 1 ? 'white' : 'none') +
          '" stroke-width="2"/>',
      )
      .join('') +
    '</svg><div class="bars">' +
    points
      .map(
        ({ p, v }) =>
          '<button data-id="' +
          p.id +
          '" aria-label="' +
          esc(p.handle) +
          ' · ' +
          tick(v, k) +
          ' cumulative"></button>',
      )
      .join('') +
    '</div><div class="dates">' +
    group(
      rows.map((p) => ({ ...p, date: day(p.at) })),
      'date',
    )
      .map(
        ([d, a]) =>
          '<span style="flex:' +
          a.length +
          '">' +
          (a.length / rows.length > 0.105 || rows.length <= 5 ? date(d) : '') +
          '</span>',
      )
      .join('') +
    '</div>'
  footer.innerHTML =
    '<span class="swatch"></span>' +
    keys[k][0] +
    ' to date, added in publishing order' +
    (rows.length !== scope.length ? ' · ' + rows.length + ' of ' + scope.length + ' measured' : '')
  $$('#chart button').forEach((b, i) => {
    const { p, v } = points[i]
    b.onmouseenter = b.onfocus = () => {
      const r = b.getBoundingClientRect(),
        t = $('#tip')
      t.innerHTML =
        esc('@' + p.handle) +
        ' · ' +
        date(p.at) +
        '<br>' +
        display([p], k) +
        ' on this post<br><strong>' +
        tick(v, k) +
        ' cumulative</strong>'
      t.style.left = Math.max(8, Math.min(innerWidth - 220, r.left - 95)) + 'px'
      t.style.top = Math.max(5, r.top + py(v) - 93) + 'px'
      t.hidden = false
    }
    b.onmouseleave = b.onblur = () => ($('#tip').hidden = true)
    b.onclick = () => showPost(p)
  })
}
function highlights() {
  const params = new URLSearchParams()
  for (const id of ['device', 'format', 'account', 'period', 'chartMode']) {
    const v = $('#' + id).value
    if (v && v !== '0' && v !== 'curve') params.set(id, v)
  }
  if (metricKey !== 'views') params.set('metric', metricKey)
  history.replaceState(null, '', location.pathname + (params.size ? '?' + params : '') + location.hash)
  const k = metricKey
  const groups = group(scope, 'handle').sort((a, b) => value(b[1], k) - value(a[1], k))
  const best = groups.length ? value(groups[0][1], k) || 1 : 1
  $('#leaderrows').innerHTML =
    groups
      .slice(0, 6)
      .map(
        ([h, r]) =>
          '<button data-handle="' +
          esc(h) +
          '"><div><span class="initial">' +
          esc(h.slice(0, 2).toUpperCase()) +
          '</span>@' +
          esc(h) +
          '<strong>' +
          display(r, k) +
          delta(r, k) +
          '</strong><small>' +
          plural(r.length, 'post') +
          '</small></div><div class="rail"><span style="width:' +
          (value(r, k) / best) * 100 +
          '%"></span></div></button>',
      )
      .join('') || '<p>No accounts in this selection.</p>'
  $$('[data-handle]').forEach(
    (b) =>
      (b.onclick = () => {
        $('#account').value = b.dataset.handle
        setTab('Posts')
        render()
      }),
  )
  const phones = ['BRAVO', 'CHARLIE']
  const stats = phones.map((h) => scope.filter((x) => x.phone === h))
  const total = sum(scope, 'views')
  $('.split').innerHTML =
    '<div class="shareline">' +
    stats.map((a) => '<span>' + pct(total ? sum(a, 'views') / total : null) + '</span>').join('') +
    '</div><div class="track">' +
    stats
      .map(
        (a, i) =>
          '<span class="' +
          phones[i] +
          '" style="width:' +
          (total ? (100 * sum(a, 'views')) / total : 0) +
          '%"></span>',
      )
      .join('') +
    '</div><small>Share of total views</small>'
  $('#deviceDetails').innerHTML = stats
    .map(
      (a, i) =>
        '<button data-ph="' +
        phones[i] +
        '"><div class="deviceicon ' +
        phones[i] +
        '">' +
        ico('phone') +
        '</div><div><strong>' +
        pretty(phones[i]) +
        '</strong><small>' +
        plural(a.length, 'post') +
        ' · ' +
        plural(group(a, 'handle').length, 'account') +
        '</small></div><div class="devicevalue"><strong>' +
        num(sum(a, 'views')) +
        '</strong><small>' +
        num(med(a)) +
        ' median</small></div>' +
        ico('right') +
        '</button>',
    )
    .join('')
  $$('[data-ph]').forEach(
    (b) =>
      (b.onclick = () => {
        $('#device').value = b.dataset.ph
        $('#account').value = ''
        setTab('Accounts')
        render()
        $('#explore').scrollIntoView()
      }),
  )
  const rank = k === 'count' ? 'views' : k
  $('#subtitle').textContent = keys[rank][0] + ' to date · selected posts'
  const top = scope
    .filter((p) => value([p], rank) != null)
    .sort((a, b) => value([b], rank) - value([a], rank))
    .slice(0, 4)
  $('#toprows').innerHTML =
    top
      .map(
        (p, i) =>
          '<button class="entry" data-top="' +
          i +
          '"><small>' +
          (i + 1) +
          '</small>' +
          cover(p) +
          '<span><strong>' +
          esc(title(p)) +
          '</strong><small>@' +
          esc(p.handle) +
          ' · ' +
          date(p.at) +
          '</small></span><b>' +
          display([p], rank) +
          '</b>' +
          ico('right') +
          '</button>',
      )
      .join('') || '<p>No measured posts yet.</p>'
  $$('[data-top]').forEach((b) => (b.onclick = () => showPost(top[b.dataset.top])))
  const parts = ['likes', 'comments', 'shares']
  $('#mix').innerHTML =
    '<h2>Engagement</h2><div class="callout">Rate <b>' +
    pct(rate(scope)) +
    '</b></div><div class="blocks">' +
    parts.map((s) => '<span style="flex:' + sum(scope, s) + '"></span>').join('') +
    '</div><div class="parts">' +
    parts
      .map(
        (s) => '<div><small>' + keys[s][0] + '</small><strong>' + display(scope, s) + '</strong></div>',
      )
      .join('') +
    '</div>'
  const formats = group(scope, 'format').sort((a, b) => med(b[1]) - med(a[1]))
  $('#patterns').innerHTML =
    '<div class="devicehead"><div><h2>What’s working</h2><small>Median views by format · at least two posts</small></div><button class="go" id="seeformats" aria-label="See all formats">' +
    ico('up') +
    '</button></div>' +
    (formats
      .filter(([, r]) => r.length >= 2)
      .slice(0, 4)
      .map(
        ([f, r]) =>
          '<button data-fmt="' +
          esc(f) +
          '"><strong>' +
          esc(fmt(f)) +
          '</strong><small>' +
          plural(r.length, 'post') +
          '</small><div class="rail"><span style="width:' +
          (med(r) / med(formats.find((x) => x[1].length >= 2)[1])) * 100 +
          '%"></span></div><b>' +
          num(med(r)) +
          '</b></button>',
      )
      .join('') || '<p>Too few posts to compare formats yet.</p>')
  $$('[data-fmt]').forEach(
    (b) =>
      (b.onclick = () => {
        $('#format').value = b.dataset.fmt
        setTab('Posts')
        render()
        $('#explore').scrollIntoView()
      }),
  )
  $('#seeformats').onclick = () => {
    setTab('Formats')
    sort = 'median'
    drawTable()
    $('#explore').scrollIntoView()
  }
  $('#allaccounts').onclick = () => {
    setTab('Accounts')
    $('#explore').scrollIntoView()
  }
  $('#showall').onclick = () => {
    setTab('Posts')
    sort = rank
    drawTable()
  }
}
setInterval(() => {
  if (document.visibilityState === 'visible' && !$('#detail').open) fetchData(true)
}, 600000)
$('#chartMode').onchange = render
$$('.navlinks a').forEach(
  (a) =>
    (a.onclick = () => {
      $$('.navlinks a').forEach((x) => x.classList.toggle('active', x === a))
    }),
)
addEventListener('resize', () => {
  if (data) drawChart()
})
fetchData()
