'use strict'
const $ = (s) => document.querySelector(s)
const icons = {
  refresh: 'M20 10a8 8 0 1 0-.7 6M20 4v6h-6',
  calendar:
    'M4 5h16a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1ZM7 3v4m10-4v4M3 10h18',
  down: 'm6 9 6 6 6-6',
  left: 'm15 6-6 6 6 6',
  right: 'm9 6 6 6-6 6',
  close: 'm6 6 12 12M6 18 18 6',
  views: 'M2 12Q12-3 22 12 12 27 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  downloads: 'M12 3v12m-5-5 5 5 5-5M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4',
  revenue: 'M12 2v20m5-15c-1-4-10-4-10 1s10 3 10 8-9 5-11 1',
}
const icon = (k) =>
  '<svg aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.85" viewBox="0 0 24 24"><path d="' +
  icons[k] +
  '"/></svg>'
document.querySelectorAll('i[data-icon]').forEach((el) => (el.innerHTML = icon(el.dataset.icon)))
const H = 3600000,
  D = 24 * H,
  day = (t) => Math.floor(t / D) * D,
  iso = (t) => new Date(t).toISOString().slice(0, 10)
const fmt = (t, opts) => new Date(t).toLocaleString('en-US', { timeZone: 'UTC', ...opts })
const md = (t) => fmt(t, { month: 'short', day: 'numeric' })
const hm = (t) => fmt(t, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
const stamp = (t) => md(t) + ', ' + new Date(t).getUTCFullYear() + ' · ' + hm(t) + ' UTC'
const num = (n) => n.toLocaleString('en-US', { maximumFractionDigits: 2 })
const compact = (n) => n.toLocaleString('en-US', { notation: 'compact', maximumFractionDigits: 1 })
const amount = (k, v) =>
  v == null
    ? '—'
    : k === 'revenue'
      ? v.toLocaleString('en-US', { style: 'currency', currency: 'USD' })
      : num(v)
const labels = { views: 'Views', downloads: 'Downloads', revenue: 'Revenue' }
const palette = {
  views: ['#2064ef', '#eff5ff'],
  downloads: ['#7645d6', '#f5f0ff'],
  revenue: ['#038561', '#eaf9f4'],
}
const presets = {
  all: 'No date range override',
  today: 'Today',
  yesterday: 'Yesterday',
  hour: 'Last hour',
  day: 'Last 24 hours',
  d7: 'Last 7 days',
  d14: 'Last 14 days',
  d30: 'Last 30 days',
  d90: 'Last 90 days',
  d180: 'Last 180 days',
  week: 'Last week',
}
let data,
  choice = 'all',
  metric = 'views',
  mode = 'total',
  start,
  end,
  selection,
  points,
  ranked,
  post,
  index,
  focusPoint
let customStart, customEnd
const menu = $('#menu')
$('#presets').innerHTML = Object.entries(presets)
  .map(([k, v]) => '<button data-choice="' + k + '">' + v + '</button>')
  .join('')
function showMenu(open) {
  menu.hidden = !open
  $('#dates').setAttribute('aria-expanded', open)
  if (open)
    menu
      .querySelectorAll('button')
      .forEach((b) => b.setAttribute('aria-current', b.dataset.choice === choice))
}
$('#dates').onclick = () => showMenu(menu.hidden)
document.addEventListener('click', (e) => {
  if (!e.target.closest('.picker')) showMenu(false)
})
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !menu.hidden) {
    showMenu(false)
    $('#dates').focus()
  }
  if ($('#viewer').open && ['ArrowLeft', 'ArrowRight'].includes(e.key))
    move(e.key === 'ArrowRight' ? 1 : -1)
})
menu.onclick = (e) => {
  const key = e.target.dataset.choice
  if (!key) return
  showMenu(false)
  if (key === 'since' || key === 'fixed') {
    const fixed = key === 'fixed'
    $('#custom h2').textContent = fixed ? 'Custom fixed date range' : 'From date until now'
    $('#endLabel').hidden = !fixed
    $('#from').max = $('#through').max = iso(Date.now())
    $('#from').value = iso(start)
    $('#through').value = iso(end - 1)
    $('#through').required = fixed
    $('#through').disabled = !fixed
    $('#from').oninput = () => ($('#through').min = $('#from').value)
    $('#from').oninput()
    $('#custom').showModal()
  } else {
    choice = key
    render()
  }
}
$('#custom form').onsubmit = (e) => {
  e.preventDefault()
  customStart = $('#from').valueAsNumber
  customEnd = $('#through').valueAsNumber + D
  choice = $('#endLabel').hidden ? 'since' : 'fixed'
  $('#custom').close()
  render()
}
function period() {
  const now = Date.now() + 1,
    today = day(now),
    mon = today - ((new Date(today).getUTCDay() + 6) % 7) * D
  const ranges = {
    all: [Date.parse(data.from), now],
    today: [today, now],
    yesterday: [today - D, today],
    hour: [now - H, now],
    day: [now - D, now],
    week: [mon - 7 * D, mon],
    since: [customStart, now],
    fixed: [customStart, Math.min(customEnd, now)],
  }
  const [lo, hi] = ranges[choice] || [today - (Number(choice.slice(1)) - 1) * D, now]
  start = Math.max(Date.parse(data.from), lo)
  end = hi
  const title =
    choice === 'all'
      ? 'All time'
      : presets[choice] || (choice === 'since' ? 'Since ' + md(lo) : md(lo) + ' – ' + md(hi - 1))
  $('#period').textContent = title
  $('#dates').title = iso(lo) + ' — ' + iso(hi - 1) + ' UTC'
  $('#interval').textContent =
    end <= start
      ? 'Before tracking'
      : choice === 'hour'
        ? hm(start) + ' – ' + hm(end) + ' UTC'
        : day(start) === day(end - 1)
          ? md(start) + ' · UTC'
          : md(start) + ' – ' + md(end - 1) + ' · UTC'
}
// Each delta belongs to the interval when we first observed it. Never
// distribute a late check across hours or days without a measurement.
function summarize() {
  const unit = choice === 'hour' ? 5 * 60000 : end - start <= 2 * D ? H : D
  points = []
  const base = Math.floor(start / unit) * unit
  for (let t = base; t < end; t += unit)
    points.push({ t, until: Math.min(end, t + unit), views: null, posts: 0 })
  ranked = []
  let sum = 0,
    observed = false
  for (const p of data.rows) {
    if (p.at >= end || end <= start) continue
    if (p.at >= start) points[Math.floor((p.at - base) / unit)].posts++
    let previous = 0,
      delta = 0,
      measured = false
    for (const [t, v] of p.series) {
      if (t >= end) break
      if (t >= start) {
        const bucket = points[Math.floor((t - base) / unit)]
        bucket.views = (bucket.views ?? 0) + v - previous
        delta += v - previous
        measured = true
      }
      previous = v
    }
    if (measured) {
      sum += delta
      observed = true
    }
    if (measured || p.at >= start) ranked.push({ ...p, gain: measured ? delta : null })
  }
  selection = { views: observed ? sum : null }
  const downloads = data.app.downloads
  selection.downloads = null
  if (downloads && start <= downloads.at && end > start) {
    selection.downloads = 0
    for (const b of points) if (b.t <= downloads.at) b.downloads = 0
    for (const [ts, n] of downloads.rows) {
      if (ts < start || ts >= end) continue
      points[Math.floor((ts - base) / unit)].downloads += n
      selection.downloads += n
    }
    if (end - downloads.at > 2 * H) selection.downloadsNote = 'Through ' + md(downloads.at)
  }
  for (const key of ['revenue']) {
    const app = data.app[key]
    const days = new Map(app?.rows ?? [])
    let total = null,
      last,
      missing = 0
    if (app && start % D === 0 && (end % D === 0 || end >= Date.now() - 10000)) {
      for (let t = start; t < end; t += D) {
        const v = days.get(iso(t)) ?? null
        if (unit === D) points[(t - start) / D][key] = v
        if (v == null) {
          missing++
          continue
        }
        total = (total ?? 0) + v
        last = t
      }
    }
    selection[key] = total
    selection[key + 'Note'] = !app
      ? 'Pending'
      : start % D !== 0
        ? 'Daily only'
        : total === null
          ? 'No report'
          : missing
            ? day(end - 1) - last === missing * D
              ? 'Through ' + md(last)
              : 'Partial'
            : ''
  }
  selection.unit = unit
  const totals = {}
  for (const b of points)
    for (const k of Object.keys(labels)) {
      if (b[k] != null) totals[k] = (totals[k] ?? 0) + b[k]
      b[k + 'Total'] = b[k] != null ? totals[k] : null
    }
}
function render() {
  if (!data) return
  period()
  summarize()
  if (!menu.hidden) showMenu(false)
  $('#metrics').innerHTML = Object.entries(labels)
    .map(([k, label]) => {
      const note =
        selection[k + 'Note'] ||
        (k === 'views' && data.rows.some((p) => p.stale || p.conflict) ? 'Partial' : '')
      const [color, tint] = palette[k]
      return (
        '<button class="metric" data-key="' +
        k +
        '" aria-pressed="' +
        (k === metric) +
        '" style="--accent:' +
        color +
        ';--tone:' +
        tint +
        '"><span><i>' +
        icon(k) +
        '</i>' +
        label +
        '</span><strong>' +
        amount(k, selection[k]) +
        '</strong>' +
        (note ? '<small>' + note + '</small>' : '') +
        '</button>'
      )
    })
    .join('')
  $('#message').hidden = true
  $('#age').textContent = age()
  draw()
  gallery()
}
$('#metrics').onclick = (e) => {
  const button = e.target.closest('button')
  if (button) {
    metric = button.dataset.key
    render()
  }
}
$('#mode').onclick = (e) => {
  if (e.target.dataset.mode) {
    mode = e.target.dataset.mode
    draw()
  }
}
const plot = $('#plot'),
  tip = $('#tooltip')
function hide() {
  tip.hidden = true
  $('#cursor')?.setAttribute('visibility', 'hidden')
}
function draw() {
  if (!selection) return
  hide()
  const unit = metric === 'revenue' ? D : selection.unit
  $('[data-mode="change"]').textContent = unit === D ? 'Daily' : unit === H ? 'Hourly' : '5 min'
  document
    .querySelectorAll('#mode button')
    .forEach((el) => el.setAttribute('aria-pressed', el.dataset.mode === mode))
  if (selection[metric] == null) {
    plot.innerText =
      end <= start
        ? 'Tracking started ' + md(Date.parse(data.from)) + ' 2026.'
        : metric === 'views'
          ? 'No checks in this range.'
          : selection[metric + 'Note'] === 'Daily only'
            ? 'Choose calendar days for ' + labels[metric].toLowerCase() + '.'
            : metric === 'downloads'
              ? 'No onboarding data for this period.'
              : 'No revenue report in this range.'
    plot.onpointerdown = plot.onpointermove = plot.onkeydown = null
    return
  }
  const series =
    unit !== selection.unit
      ? [...new Set(points.map((b) => day(b.t)))].map((t) => ({
          t,
          until: Math.min(end, t + D),
          [metric]: new Map(data.app[metric].rows).get(iso(t)),
        }))
      : points
  if (series !== points) {
    let sum = 0
    for (const b of series) if (b[metric] != null) b[metric + 'Total'] = sum += b[metric]
  }
  const total = mode === 'total',
    key = metric + (total ? 'Total' : '')
  const samples = series.map((b) => b[key])
  const w = plot.clientWidth,
    h = plot.clientHeight,
    left = w < 550 ? 40 : 56,
    right = w - 19,
    top = 16,
    bottom = h - 32
  const min = Math.min(0, ...samples),
    max = Math.max(0, ...samples)
  const raw = (max - min || 4) / 5,
    mag = 10 ** Math.floor(Math.log10(raw))
  const step = Math.max(
    metric === 'revenue' ? 0.01 : 1,
    mag * [1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((v) => v * mag >= raw),
  )
  const low = Math.floor(min / step) * step,
    high = Math.max(low + step, Math.ceil(max / step) * step, max === 0 && min === 0 ? 4 : 0)
  const stride = (right - left) / series.length,
    x = (i) => left + (i + (total ? 1 : 0.5)) * stride,
    y = (v) => top + ((high - v) / (high - low)) * (bottom - top)
  const c = palette[metric][0]
  let svg =
    '<svg width="' +
    w +
    '" height="' +
    h +
    '" aria-hidden="true"><defs><linearGradient id="fill" x2="0" y2="1"><stop stop-color="' +
    c +
    '" stop-opacity=".19"/><stop offset="1" stop-color="' +
    c +
    '" stop-opacity=".012"/></linearGradient></defs>'
  for (let v = low; v <= high + step / 100; v += step) {
    const label = (metric === 'revenue' ? '$' : '') + compact(v)
    svg +=
      '<text x="' +
      (left - 11) +
      '" y="' +
      (y(v) + 4) +
      '" text-anchor="end">' +
      label +
      '</text><path stroke="#e6ecf4" stroke-dasharray="4 4" d="M' +
      left +
      ' ' +
      y(v) +
      'H' +
      right +
      '"/>'
  }
  const gap = Math.ceil(series.length / Math.max(2, Math.floor((right - left) / 76)))
  const labelAt = (t) => (unit === D ? md(t) : hm(t))
  series.forEach((b, i) => {
    if ((series.length - 1 - i) % gap === 0)
      svg +=
        '<text x="' +
        Math.min(right - 6, Math.max(left + 5, x(i))) +
        '" y="' +
        (h - 5) +
        '" text-anchor="middle">' +
        labelAt(b.t) +
        '</text>'
  })
  let last,
    curve = '',
    dots = ''
  function flush() {
    if (!curve) return
    svg +=
      '<path fill="url(#fill)" d="' +
      curve +
      'V' +
      y(0) +
      'H' +
      last.begin +
      'Z"/><path fill="none" stroke="' +
      c +
      '" stroke-linejoin="round" stroke-width="3" stroke-linecap="round" d="' +
      curve +
      '"/>'
    curve = ''
  }
  for (const [i, v] of samples.entries()) {
    if (v == null) {
      flush()
      last = null
      continue
    }
    const X = x(i),
      Y = y(v)
    if (!total) {
      const bw = Math.min(70, stride * 0.65)
      svg +=
        '<rect x="' +
        (X - bw / 2) +
        '" y="' +
        Math.min(y(0) - 1, Y) +
        '" width="' +
        bw +
        '" height="' +
        Math.max(2, Math.abs(y(0) - Y)) +
        '" fill="' +
        c +
        '" rx="' +
        Math.min(6, bw / 4) +
        '"/>'
      continue
    }
    if (i === 0) {
      last = { x: left, y: y(0), begin: left }
      curve = 'M' + left + ' ' + last.y
    }
    if (!last) curve = 'M' + X + ' ' + Y
    else {
      const dx = (X - last.x) * 0.39
      curve += ' C' + (last.x + dx) + ' ' + last.y + ' ' + (X - dx) + ' ' + Y + ' ' + X + ' ' + Y
    }
    if (series.length <= 14 || !last || samples[i + 1] == null)
      dots +=
        '<circle cx="' +
        X +
        '" cy="' +
        Y +
        '" r="4.6" stroke="white" stroke-width="2" fill="' +
        c +
        '"/>'
    last = { x: X, y: Y, begin: last?.begin ?? X }
  }
  flush()
  plot.innerHTML =
    svg +
    dots +
    '<g id="cursor" visibility="hidden"><path d="M0 ' +
    top +
    'V' +
    bottom +
    '" stroke="' +
    c +
    '" stroke-dasharray="4 3"/><circle r="6" fill="' +
    c +
    '" stroke="white" stroke-width="2"/></g></svg>'
  focusPoint = series.length - 1
  function inspect(i) {
    focusPoint = Math.max(0, Math.min(series.length - 1, i))
    const b = series[focusPoint],
      X = x(focusPoint),
      cursor = $('#cursor')
    cursor.setAttribute('visibility', 'visible')
    cursor.setAttribute('transform', 'translate(' + X + ' 0)')
    cursor.lastChild.setAttribute('cy', y(b[key] ?? 0))
    cursor.lastChild.style.display = b[key] == null ? 'none' : ''
    let html = '<b>' + md(b.t) + (unit < D ? ' · ' + hm(b.t) + ' UTC' : '') + '</b>'
    const line = (name, v) => (html += '<p>' + name + '<b>' + v + '</b></p>')
    if (total) line('Cumulative', amount(metric, b[key]))
    for (const k of Object.keys(labels))
      if (k === metric || (unit === D && series === points)) line(labels[k], amount(k, b[k]))
    if (b.posts) line('Published', b.posts)
    tip.innerHTML = html
    tip.hidden = false
    tip.style.top = plot.offsetTop + 4 + 'px'
    tip.style.left =
      Math.max(
        4,
        Math.min(
          $('#panel').clientWidth - tip.offsetWidth - 5,
          plot.offsetLeft + X + (X > w / 2 ? -tip.offsetWidth - 12 : 12),
        ),
      ) + 'px'
  }
  plot.onpointermove = plot.onpointerdown = (e) =>
    inspect(
      Math.round(
        (e.clientX - plot.getBoundingClientRect().left - left) / stride - (total ? 1 : 0.5),
      ),
    )
  plot.onpointerleave = (e) => {
    if (e.pointerType === 'mouse') hide()
  }
  plot.onblur = hide
  plot.onkeydown = (e) => {
    if (e.key === 'Escape') hide()
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault()
      inspect(focusPoint + (e.key === 'ArrowLeft' ? -1 : 1))
    }
  }
}
new ResizeObserver(draw).observe(plot)
document.addEventListener('pointerdown', (e) => {
  if (!plot.contains(e.target)) hide()
})
function gallery() {
  const cards = $('#gallery'),
    order = $('#sort').value
  cards.replaceChildren()
  $('#posts h2').textContent = order === 'views' ? 'Top posts' : 'Posts'
  const sorted = ranked
    .slice()
    .sort((a, b) =>
      order === 'oldest'
        ? a.at - b.at
        : order === 'latest'
          ? b.at - a.at
          : (b.gain ?? -Infinity) - (a.gain ?? -Infinity) || b.at - a.at,
    )
  for (const p of sorted) {
    const card = document.createElement('button')
    card.className = 'post'
    card.innerHTML =
      '<span class="cover"><span class="back"></span><img></span><span class="caption"><b></b><span class="views">' +
      icon('views') +
      amount('views', p.gain) +
      '</span></span><time></time>'
    card.querySelector('b').textContent = '@' + p.handle
    card.querySelector('time').dateTime = new Date(p.at).toISOString()
    card.querySelector('time').textContent = stamp(p.at)
    const img = card.querySelector('img')
    if (cards.children.length > 3) img.loading = 'lazy'
    img.src = p.id + '.webp'
    img.alt = p.hook || 'TikTok post'
    card.querySelector('.back').style.backgroundImage = 'url(' + p.id + '.webp)'
    card.title =
      amount('views', p.gain) + ' views recorded in range · ' + num(p.views) + ' lifetime'
    card.onclick = () => {
      post = p
      index = 0
      move(0)
      $('#viewer').showModal()
    }
    cards.append(card)
  }
  if (!sorted.length) cards.innerHTML = '<p>No post readings for this period.</p>'
}
$('#sort').onchange = gallery
function move(by) {
  index = Math.max(0, Math.min(post.slides - 1, index + by))
  $('#slide').src = post.id + (index ? '-' + index : '') + '.webp'
  $('#slide').alt = (post.hook || 'TikTok post') + ' · Slide ' + (index + 1)
  $('#prev').disabled = index === 0
  $('#next').disabled = index === post.slides - 1
  $('#slideNav').hidden = post.slides < 2
  $('#count').textContent = index + 1 + ' / ' + post.slides
  $('#author').textContent = '@' + post.handle + ' · ' + num(post.views) + ' lifetime views'
  $('#stamp').textContent = stamp(post.at)
  $('#link').href = 'https://www.tiktok.com/@' + post.handle + '/photo/' + post.id
}
$('#prev').onclick = () => move(-1)
$('#next').onclick = () => move(1)
let origin
$('#slide').ontouchstart = (e) => (origin = e.touches[0].clientX)
$('#slide').ontouchend = (e) => {
  const delta = e.changedTouches[0].clientX - origin
  if (Math.abs(delta) > 38) move(delta < 0 ? 1 : -1)
}
document
  .querySelectorAll('[data-close]')
  .forEach((el) => (el.onclick = () => el.closest('dialog').close()))
document.querySelectorAll('dialog').forEach(
  (el) =>
    (el.onclick = (e) => {
      const r = el.getBoundingClientRect()
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
        el.close()
    }),
)
function age() {
  const n = Math.max(0, Math.floor((Date.now() - data.asOf) / 60000))
  return (
    'Updated ' +
    (n < 1
      ? 'just now'
      : n < 60
        ? n + 'm ago'
        : n < 1440
          ? Math.floor(n / 60) + 'h ago'
          : Math.floor(n / 1440) + 'd ago')
  )
}
$('#refresh').onclick = () => {
  if (!data) return load()
  const app = data.app
  const updated = (key) => (app[key] ? stamp(app[key].at) : 'Awaiting first report')
  const checked = data.rows.filter((p) => !p.stale && !p.conflict).length
  $('#sources').innerHTML =
    '<b>Monid · ' +
    stamp(data.asOf) +
    '</b><p>' +
    checked +
    ' of ' +
    data.expected +
    ' posts checked. Views count changes when recorded, including earlier posts. Gaps indicate missing checks. Tracking began ' +
    stamp(Math.min(...data.rows.map((p) => p.at))) +
    '.</p>' +
    '<b>PostHog · ' +
    updated('downloads') +
    '</b><p>Downloads count distinct onboarding attempts started, as defined in Rise Conversion v2.</p>' +
    '<b>RevenueCat · ' +
    updated('revenue') +
    '</b><p>Daily revenue in USD after refunds.</p>' +
    '<p>App totals include every channel. TikTok attribution is unknown.</p>' +
    '<p>Hourly checks run on GitHub. Only maintainers can request a full refresh.</p>'
  $('#details').showModal()
}
$('#reload').onclick = async () => {
  $('#details').close()
  await load()
}
async function load() {
  try {
    const res = await fetch('data.json?at=' + Date.now(), { cache: 'no-store' })
    if (!res.ok) throw Error()
    const next = await res.json()
    if (
      !next.rows?.length ||
      !next.rows.every((p) => /^\d+$/.test(p.id) && Array.isArray(p.series))
    )
      throw Error()
    data = next
    render()
  } catch (err) {
    $('#message').hidden = false
    $('#message').textContent = data
      ? 'Refresh failed. Showing the last snapshot.'
      : 'Unable to load the dashboard. Try refresh.'
    console.error(err)
  }
}
load()
setInterval(() => {
  if (data) $('#age').textContent = age()
}, 60000)
setInterval(() => {
  if (!document.hidden && !$('dialog[open]')) load()
}, 300000)
