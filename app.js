'use strict'
const $ = (s) => document.querySelector(s)
const icons = {
  compare: 'M3 7h17m-4-4 4 4-4 4M21 17H4m4-4-4 4 4 4',
  trials: 'M8 3h8m-6 0v6L4 19q-1 2 2 2h12q3 0 2-2L14 9V3M8 14h8',
  mrr: 'M3 11a9 9 0 0 1 15-5l2 2m0-5v5h-5M21 13a9 9 0 0 1-15 5l-2-2m0 5v-5h5',
  info: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v5m0-9v.5',
  posts:
    'M8 3h11a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM3 7v12a2 2 0 0 0 2 2h12M6 14l5-5 4 4 2-2 4 4M16 7h.1',
  external: 'M14 4h6v6m0-6L10 14m0-9H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-4',
  search: 'M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 1 1 13 0ZM15.5 15.5 21 21',
  refresh: 'M20 10a8 8 0 1 0-.7 6M20 4v6h-6',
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
const all = (selector) => [...document.querySelectorAll(selector)]
const H = 3600000,
  D = 24 * H,
  day = (t) => Math.floor(t / D) * D,
  iso = (t) => new Date(t).toISOString().slice(0, 10)
const fmt = (t, opts) => new Date(t).toLocaleString('en-US', { timeZone: 'UTC', ...opts })
const md = (t) => fmt(t, { month: 'short', day: 'numeric' })
const hm = (t) => fmt(t, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
const stamp = (t) => md(t) + ', ' + new Date(t).getUTCFullYear() + ' · ' + hm(t) + ' UTC'
const num = (n) => n.toLocaleString('en-US', { maximumFractionDigits: 2 })
const amount = (k, v) =>
  v == null
    ? '—'
    : k === 'revenue' || k === 'mrr'
      ? v.toLocaleString('en-US', { style: 'currency', currency: 'USD' })
      : num(v)
const metrics = {
  views: [
    'Views',
    '#38e690',
    'All views gained in this period, including earlier posts. Each increase is assigned to the check that first recorded it.',
  ],
  downloads: [
    'Downloads',
    '#9873ff',
    'Distinct onboarding attempts started on production App Store builds of Rise, across all sources. PostHog measures starts rather than App Store installs.',
  ],
  revenue: [
    'Revenue',
    '#34e488',
    'Daily revenue after refunds in US dollars, across all channels. RevenueCat can revise the current day.',
  ],
  posts: [
    'Posts',
    '#59acff',
    'Public photo posts published by the tracked TikTok accounts during this period. Times are in UTC.',
  ],
  trials: [
    'New trials',
    '#bb83ff',
    'Free trials that started during this period, as reported by RevenueCat. Trials can unlock the app before a payment occurs.',
  ],
  mrr: [
    'MRR',
    '#3bea97',
    'Monthly recurring revenue at the end of this period, in US dollars. RevenueCat converts active subscriptions to their monthly equivalent.',
  ],
}
const presets = {
  all: 'All time',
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

let data, current, previous, activeMetric, post, index
let choice = 'today',
  scope = 'published',
  mode = 'total',
  customStart,
  customEnd,
  start,
  end
const dateText = (lo, hi) => (day(lo) === day(hi - 1) ? md(lo) : md(lo) + ' – ' + md(hi - 1))
const labelFor = (key) => key.replaceAll('-', ' ').replace(/^./, (c) => c.toUpperCase())
const fmtPct = (a, b) => (b == null || b === 0 ? '—' : num(Math.round((a / b) * 1000) / 10) + '%')
const newEl = (tag, cls, text) => {
  const el = document.createElement(tag)
  if (cls) el.className = cls
  if (text != null) el.textContent = text
  return el
}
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
  if ($('#viewer').open && post.slides && ['ArrowLeft', 'ArrowRight'].includes(e.key))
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
    $('#from').min = data.from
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
    today = day(now - 1),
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
  $('#period').textContent = presets[choice] || (choice === 'since' ? 'Since ' + md(lo) : 'Custom')
  $('#interval').textContent = end <= start ? 'Before tracking' : dateText(start, end)
  $('#earlier').disabled = start <= Date.parse(data.from)
  $('#later').disabled = hi >= now
  const isDay = hi - lo <= D
  if (choice !== 'today')
    $('#comparison').options[0].textContent =
      choice === 'hour' ? 'vs. previous hour' : isDay ? 'vs. previous day' : 'vs. previous period'
  comparisonLabels()
  $('#comparison').options[1].disabled = !isDay
  if (!isDay && $('#comparison').value === 'week') $('#comparison').value = 'previous'
  $('#cohort').options[1].textContent = $('#period').textContent
  current =
    choice === 'today' ? analytics.intraday(data, start, end) : analytics.report(data, start, end)
  const offset =
    $('#comparison').value === 'week'
      ? 7 * D
      : choice === 'hour'
        ? H
        : choice === 'day'
          ? D
          : day(hi - 1) + D - day(lo)
  const priorStart = lo - offset
  previous =
    $('#comparison').value === 'off' || priorStart < Date.parse(data.from) || choice === 'all'
      ? null
      : choice === 'today'
        ? analytics.intraday(data, start, end, offset)
        : analytics.report(
            data,
            priorStart,
            choice === 'hour' || choice === 'day' ? hi - offset : day(hi - 1) + D - offset,
          )
  $('#compareBox').hidden = choice === 'all'
}
function comparisonLabels() {
  const same = choice === 'today' ? ' · same time' : ''
  $('#compareBox').classList.toggle('same-time', !!same)
  if (choice === 'today') $('#comparison').options[0].textContent = 'vs. yesterday' + same
  $('#comparison').options[1].textContent = 'vs. last week' + same
  $('#compareBox').title = choice === 'today' ? 'Compare through the same time of day in UTC' : ''
}
function shift(direction) {
  const span = Math.max(D, day(end - 1) + D - day(start))
  const today = day(Date.now())
  customStart = Math.max(Date.parse(data.from), Math.min(today, day(start) + direction * span))
  customEnd = customStart + span
  choice =
    customStart === today
      ? 'today'
      : customStart === today - D && span === D
        ? 'yesterday'
        : 'fixed'
  render()
}
$('#earlier').onclick = () => shift(-1)
$('#later').onclick = () => shift(1)
$('#comparison').onchange = render

// Draw a path through measured values. The glow and the filled area share
// the same geometry. Markers and hover position use the original timestamps.
let chartId = 0
function graph(
  host,
  points,
  color,
  {
    big = false,
    zero = false,
    bars = false,
    format = num,
    daily = false,
    domain = null,
    hourly = null,
  } = {},
) {
  host.replaceChildren()
  host.onpointermove = host.onpointerdown = host.onkeydown = null
  if (!points.length) {
    if (big) host.append(newEl('span', 'empty', 'No readings for this period.'))
    return
  }
  const id = 'line' + ++chartId
  const w = host.clientWidth || 160,
    h = host.clientHeight || 70
  const left = big ? 11 : 6,
    right = w - (big ? 11 : 7),
    top = big ? 14 : 8,
    bottom = h - (big ? 30 : 9)
  const prior = hourly?.prior ?? []
  const values = [...points, ...prior].map((p) => p[1])
  const min = Math.min(0, ...values),
    max = Math.max(0, ...values)
  const startTime = domain?.[0] ?? points[0][0],
    endTime = domain?.[1] ?? points.at(-1)[0]
  const hours = (endTime - startTime) / H + 1
  const slot = (right - left) / hours
  const x = (t) => {
    if (hourly && bars) return left + ((t - startTime) / H + 0.5) * slot
    if (endTime === startTime) return domain ? (left + right) / 2 : right
    return left + ((t - startTime) / (endTime - startTime)) * (right - left)
  }
  const y = (v) =>
    max === min
      ? bars
        ? bottom
        : (top + bottom) * 0.5
      : bottom - ((v - min) / (max - min)) * (bottom - top)
  const coords = points.map(([t, n]) => [x(t), y(n)])
  const [lastX, lastY] = coords.at(-1)
  const lineWidth = big ? 2.65 : host.classList.contains('tinyChart') ? 1.6 : 2.35
  let path = ''
  if (zero) path = 'M' + left + ' ' + y(0)
  let prev = zero ? [left, y(0)] : null
  for (const [X, Y] of coords) {
    if (!prev) {
      path = 'M' + X + ' ' + Y
      prev = [X, Y]
      continue
    }
    const [a, b] = prev,
      dx = (X - a) * 0.37
    path += ' C' + (a + dx) + ' ' + b + ' ' + (X - dx) + ' ' + Y + ' ' + X + ' ' + Y
    prev = [X, Y]
  }
  const flat = points.length === 1 && !zero
  if (flat && !big && !domain) path = 'M' + left + ' ' + lastY + 'H' + lastX
  const origin = zero || flat ? left : coords[0][0]
  let svg =
    '<svg aria-hidden="true" width="' +
    w +
    '" height="' +
    h +
    '"><defs>' +
    '<linearGradient id="' +
    id +
    '" x2="0" y2="1"><stop stop-color="' +
    color +
    '" stop-opacity=".27"/><stop offset="1" stop-color="' +
    color +
    '" stop-opacity="0"/></linearGradient></defs>'
  if (big) {
    for (const v of [top, (top + bottom) / 2, bottom])
      svg +=
        '<path stroke="#ffffff14" stroke-dasharray="3 5" d="M' +
        left +
        ' ' +
        v +
        'H' +
        right +
        '"/>'
    const tag = (t) => (daily ? md(t) : hm(t))
    if (hourly) {
      const steps = Math.min(hours - 1, Math.max(2, Math.floor((w - 50) / 74)))
      for (let i = 0; i <= steps; i++) {
        const t = startTime + (steps ? Math.round((i * (hours - 1)) / steps) * H : 0)
        const xx = Math.max(19, Math.min(w - 19, x(t)))
        svg += '<text x="' + xx + '" y="' + (h - 5) + '" text-anchor="middle">' + hm(t) + '</text>'
      }
    } else {
      if (endTime !== startTime)
        svg += '<text x="' + left + '" y="' + (h - 5) + '">' + tag(startTime) + '</text>'
      svg +=
        '<text x="' + right + '" y="' + (h - 5) + '" text-anchor="end">' + tag(endTime) + '</text>'
    }
  }
  if (bars) {
    const width = Math.min(
      35,
      hourly ? slot * (prior.length ? 0.34 : 0.62) : ((right - left) / points.length) * 0.6,
    )
    const shift = prior.length ? width * 0.6 : 0
    const drawBars = (series, fill, offset) => {
      for (const [t, v] of series) {
        const X = x(t) + offset,
          Y = y(v)
        svg +=
          '<rect fill="' +
          fill +
          '" x="' +
          Math.min(w - width, Math.max(0, X - width / 2)) +
          '" y="' +
          Math.min(y(0) - 1, Y) +
          '" width="' +
          width +
          '" height="' +
          Math.max(2, Math.abs(Y - y(0))) +
          '" rx="3"/>'
      }
    }
    drawBars(prior, '#81818e', -shift)
    drawBars(points, color, shift)
  } else {
    if (prior.length) {
      const line = prior.map(([t, v]) => x(t) + ',' + y(v)).join(' ')
      svg +=
        '<polyline points="' +
        line +
        '" stroke="#9999a7" stroke-width="2" stroke-dasharray="5 4" fill="none"/>'
      for (const [t, v] of prior)
        svg += '<circle cx="' + x(t) + '" cy="' + y(v) + '" r="2.5" fill="#9999a7"/>'
    }
    if (!flat)
      svg += '<path d="' + path + 'V' + bottom + 'H' + origin + 'Z" fill="url(#' + id + ')"/>'
    svg +=
      '<path d="' +
      path +
      '" fill="none" stroke="' +
      color +
      '" stroke-width="' +
      lineWidth +
      '" stroke-linecap="round" stroke-linejoin="round" style="filter:drop-shadow(0 0 4px ' +
      color +
      '99)"/>'
    svg +=
      '<circle fill="white" cx="' +
      lastX +
      '" cy="' +
      lastY +
      '" r="' +
      (big ? 4.6 : 3.4) +
      '" style="filter:drop-shadow(0 0 4px ' +
      color +
      ') drop-shadow(0 0 4px #ffffff88)"/>'
  }
  host.innerHTML = svg + '</svg>'
  if (!big) return
  const tip = newEl('div', 'tooltip'),
    cursor = newEl('div', 'cursor')
  host.append(tip, cursor)
  tip.hidden = cursor.hidden = true
  // Include unmeasured hours in hit testing so hovering a gap cannot show
  // another hour's value. A measured zero still has a bar and a tooltip.
  const readings = new Map(points),
    other = new Map(prior)
  const times = hourly
    ? Array.from({ length: hours }, (_, i) => startTime + i * H)
    : points.map(([t]) => t)
  let selected = times.length - 1
  const inspect = (i) => {
    selected = Math.max(0, Math.min(i, times.length - 1))
    const t = times[selected],
      n = readings.get(t)
    const X = x(t),
      Y = y(n ?? other.get(t) ?? 0)
    tip.hidden = false
    cursor.hidden = n == null || (hourly && bars)
    cursor.style.left = X + 'px'
    cursor.style.top = Y + 'px'
    if (hourly) {
      const interval = hm(t) + '–' + hm(Math.min(t + H, hourly.through)) + ' UTC'
      tip.replaceChildren(newEl('span', '', interval), newEl('b', '', 'Today  ' + format(n)))
      if (prior.length) tip.append(newEl('span', '', hourly.label + '  ' + format(other.get(t))))
    } else
      tip.replaceChildren(
        newEl('b', '', format(n)),
        newEl('span', '', md(t) + (daily && host.id !== 'postPlot' ? '' : ' · ' + hm(t) + ' UTC')),
      )
    tip.style.left = Math.min(w - tip.offsetWidth, Math.max(0, X - tip.offsetWidth / 2)) + 'px'
    tip.style.top = (Y > 70 ? Y - tip.offsetHeight - 10 : Y + 10) + 'px'
  }
  host.onpointermove = host.onpointerdown = (e) => {
    const mouse = e.clientX - host.getBoundingClientRect().left
    let i = 0
    while (i < times.length - 1 && (x(times[i]) + x(times[i + 1])) / 2 < mouse) i++
    inspect(i)
  }
  host.onblur = host.onpointerleave = () => {
    tip.hidden = cursor.hidden = true
  }
  host.onkeydown = (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault()
      e.stopPropagation()
      inspect(selected + (e.key === 'ArrowRight' ? 1 : -1))
    }
  }
}
function drawCards() {
  const hourly = choice === 'today'
  const rolling = !hourly && end > start && end - start <= 2 * D
  const history = rolling ? analytics.report(data, day(end - 1) - 6 * D, end) : current
  for (const [key, [label, color]] of Object.entries(metrics)) {
    let card = $('[data-key="' + key + '"]')
    if (!card) {
      card = newEl('button', 'metric surface')
      card.dataset.key = key
      card.innerHTML =
        '<span class="number"><span class="label">' +
        icon(key) +
        label +
        '</span><strong></strong><small></small></span><span class="spark"></span>'
      card.onclick = () => {
        activeMetric = key
        mode = choice === 'today' ? 'change' : 'total'
        $('#chart').showModal()
        metricChart()
      }
      $('#metrics').append(card)
    }
    const value = current.values[key],
      old = previous?.values[key]
    card.querySelector('strong').textContent = amount(key, value)
    const delta = card.querySelector('small')
    delta.replaceChildren()
    if (value !== null && old != null) {
      const diff = value - old
      if (diff !== 0)
        delta.append(
          newEl(
            'span',
            diff > 0 ? 'up' : 'down',
            (diff > 0 ? '↑ ' : '↓ ') +
              (old ? fmtPct(Math.abs(diff), Math.abs(old)) : amount(key, Math.abs(diff))),
          ),
        )
      delta.append(newEl('span', '', diff === 0 ? 'No change' : 'vs. ' + amount(key, old)))
    } else if (value === null) {
      delta.textContent =
        start % D !== 0 && ['trials', 'revenue', 'mrr', 'paid'].includes(key)
          ? 'Daily only'
          : 'No reading'
    } else if ((hourly || !previous) && choice !== 'all' && $('#comparison').value !== 'off') {
      delta.textContent = hourly ? 'No prior reading' : 'No earlier data'
    }
    const spark = card.querySelector('.spark')
    const trend = analytics.series(history, key, false)
    graph(spark, trend, color, hourly ? { domain: hourDomain(key) } : {})
    if ((hourly || rolling) && trend.length)
      spark.append(newEl('span', 'spark-window', hourly ? 'Hourly' : '7D'))
    card.title =
      label +
      ' · ' +
      (hourly
        ? 'Hourly today' + (trend.length ? ' through ' + hm(current.through[key]) + ' UTC' : '')
        : rolling
          ? '7-day trend'
          : dateText(start, end)) +
      ' · Open details'
  }
}
function hourDomain(key) {
  return [start, Math.max(start, Math.floor(current.through[key] / H) * H)]
}
function metricChart() {
  const k = activeMetric,
    [title, color, note] = metrics[k]
  const daily = ['mrr', 'revenue', 'trials', 'paid'].includes(k)
  const hourly = choice === 'today'
  const range =
    !hourly && daily && end - start <= D
      ? analytics.report(data, day(end - 1) - 6 * D, end)
      : current
  $('#chartTitle').textContent = title
  $('#chartDates').textContent = dateText(start, end) + ' · UTC'
  $('#chartValue').textContent = amount(k, current.values[k])
  $('#mode').hidden = k === 'mrr' || range !== current
  $('#mode [data-mode="change"]').textContent = hourly
    ? 'Hourly'
    : daily || end - start > 2 * D
      ? 'Daily'
      : end - start <= H
        ? '5 min'
        : 'Hourly'
  for (const el of all('#mode button')) el.setAttribute('aria-pressed', el.dataset.mode === mode)
  const cumulative = mode === 'total' && range === current
  const points = analytics.series(range, k, cumulative)
  $('#metricNote').textContent =
    note +
    (range === current ? '' : ' Chart shows the last seven days.') +
    (k === 'views' && !hourly ? ' Lines connect actual checks.' : '')
  const options = {
    big: true,
    format: (n) => amount(k, n),
    bars: !cumulative && k !== 'mrr',
    daily: !hourly && (daily || end - start > 2 * D),
  }
  const legend = $('#chartLegend')
  legend.hidden = true
  if (hourly) {
    const through = current.through[k]
    const comparing = $('#comparison').value !== 'off'
    const label = $('#comparison').value === 'week' ? 'Last week' : 'Yesterday'
    const prior = previous
      ? analytics.series(previous, k, cumulative).map(([t, n]) => [t + (start - previous.start), n])
      : []
    options.domain = hourDomain(k)
    options.hourly = { through, prior, label }
    if (points.length) {
      $('#chartDates').textContent = md(start) + ' · 00:00–' + hm(through) + ' UTC'
      if (comparing) {
        legend.hidden = false
        legend.style.setProperty('--series', color)
        legend.replaceChildren(
          newEl('span', '', 'Today  ' + amount(k, current.values[k])),
          newEl(
            'span',
            '',
            label + '  ' + (prior.length ? amount(k, previous.values[k]) : '· No matching reading'),
          ),
        )
      }
    }
    if (daily) {
      $('#metricNote').textContent +=
        k === 'mrr'
          ? ' Each hour shows its last recorded balance.'
          : ' Changes appear in the hour the dashboard first recorded them.'
      if (prior.length)
        $('#metricNote').textContent +=
          ' The comparison uses the ' + hm(previous.ticks[k].at(-1)[0]) + ' UTC reading.'
    }
    if (daily || k === 'views')
      $('#metricNote').textContent += ' A dash means no reading was recorded that hour.'
  } else if (!options.daily && cumulative && points.length) {
    options.zero = true
    options.domain = [
      range.start,
      Math.max(
        points.at(-1)[0],
        Math.min(range.end, k === 'downloads' ? data.app.downloads.at : data.asOf),
      ),
    ]
    if (k !== 'views' && options.domain[1] > points.at(-1)[0])
      points.push([options.domain[1], range.values[k]])
  } else if (!points.length && range.values[k] === 0) {
    points.push(
      [range.start, 0],
      [Math.min(range.end, k === 'downloads' ? data.app.downloads.at : data.asOf), 0],
    )
  }
  graph($('#plot'), points, color, options)
}
$('#mode').onclick = (e) => {
  if (!e.target.dataset.mode) return
  mode = e.target.dataset.mode
  metricChart()
}
function renderFunnel() {
  const f = $('#funnel'),
    key = $('#cohort').value
  const from =
    key === 'selected'
      ? day(start)
      : key === 'all'
        ? Date.parse(data.from)
        : day(Date.now()) - (key === 'd7' ? 6 : 29) * D
  const to = key === 'selected' ? end : Date.now()
  if (key === 'selected' && start % D !== 0) {
    f.replaceChildren(
      newEl(
        'p',
        'empty',
        'Funnel counts are available for calendar days. Select a different date range.',
      ),
    )
    return
  }
  const counts = analytics.funnel(data.app.funnel, from, to)
  f.replaceChildren()
  if (!counts) {
    f.append(newEl('p', 'empty', 'No funnel reading for these dates.'))
    return
  }
  const steps = [
    'Downloads',
    'Finished onboarding',
    'Saw paywall',
    'Tapped a plan',
    'Unlocked access',
    'Signed in',
    'Reached the app',
  ]
  const head = newEl('div', 'row funnel-head')
  head.append(newEl('span', '', 'Step'), newEl('span', '', 'Count'), newEl('span', '', 'Of starts'))
  f.append(head)
  for (const [i, name] of steps.entries()) {
    const row = newEl('div', 'funnel-row')
    const scale = newEl('span', 'scale')
    scale.style.width = (counts[0] ? (counts[i] / counts[0]) * 100 : 0) + '%'
    row.append(
      scale,
      newEl('span', 'step', name),
      newEl('b', '', num(counts[i])),
      newEl('span', 'pct', fmtPct(counts[i], counts[0])),
    )
    row.title = i
      ? fmtPct(counts[i], counts[i - 1]) + ' of previous step'
      : 'Distinct onboarding starts'
    f.append(row)
  }
  const paid = analytics.report(data, from, to).values.paid
  const summary = newEl('div', 'row funnel-foot')
  summary.append(
    newEl('span', '', 'Paid subscription starts & changes'),
    newEl('b', '', amount('paid', paid)),
  )
  summary.title = 'RevenueCat · All channels during these dates, independent of onboarding.'
  f.append(summary)
  f.append(
    newEl(
      'p',
      'footnote',
      counts[0]
        ? '7 days to convert · Access includes trials'
        : 'No onboarding starts in this period.',
    ),
  )
}
$('#cohort').onchange = renderFunnel

function gallery() {
  const query = $('#search').value.trim().toLowerCase()
  const sort = $('#sort').value
  const published = scope === 'published'
  const rows = current.posts.filter(
    (p) =>
      (!published || p.published) &&
      (!query ||
        [p.hook, '@' + p.handle, labelFor(p.format)].join(' ').toLowerCase().includes(query)),
  )
  const value = (p) => (sort === 'views' ? p.gain : p[sort])
  rows.sort((a, b) =>
    sort === 'latest'
      ? b.at - a.at
      : sort === 'oldest'
        ? a.at - b.at
        : (value(b) ?? -Infinity) - (value(a) ?? -Infinity) || b.at - a.at,
  )
  const parent = $('#gallery')
  parent.replaceChildren()
  $('#postCount').textContent = rows.length
  for (const btn of all('#scope button'))
    btn.setAttribute('aria-pressed', btn.dataset.scope === scope)
  if (!rows.length) {
    parent.append(
      newEl(
        'p',
        'empty',
        query
          ? 'No posts match your search.'
          : published
            ? 'No new posts in this period.'
            : 'No checks in this period.',
      ),
    )
    if (published && !query && current.posts.length) {
      const link = newEl('button', 'seeAll', 'See views on earlier posts')
      link.onclick = () => selectScope('activity')
      parent.append(link)
    }
    return
  }
  const header = newEl('div', 'feed-head')
  for (const name of ['Post', 'Published · UTC', 'Trend', 'Views'])
    header.append(newEl('span', '', name))
  parent.append(header)
  for (const p of rows) {
    const btn = newEl('button', 'post')
    const thumb = newEl('span', 'thumb')
    if (p.cover) {
      const image = newEl('img')
      image.loading = 'lazy'
      image.alt = ''
      image.src = p.id + '.webp'
      thumb.append(image)
    } else thumb.innerHTML = icon('posts')
    const copy = newEl('span', 'copy')
    const name = p.hook || (p.format === 'other' ? 'TikTok slideshow' : labelFor(p.format))
    copy.append(newEl('b', '', name), newEl('span', 'handle', '@' + p.handle))
    const when = newEl('time')
    when.dateTime = new Date(p.at).toISOString()
    when.title = stamp(p.at)
    when.append(
      newEl('b', '', hm(p.at)),
      newEl('span', '', day(p.at) === day(Date.now()) ? 'Today' : md(p.at)),
    )
    const spark = newEl('span', 'tinyChart')
    const score = newEl('span', 'score')
    score.append(newEl('b', '', amount('views', p.gain)))
    const last = p.series.filter(([t]) => t < end)
    const prev = last.at(-2)
    if (p.gain === null) score.append(newEl('span', 'muted', 'Pending'))
    else if (p.conflict && p.observed < end) {
      const badge = newEl('span', 'disputed', 'Disputed')
      badge.title = 'The two view counts disagree. Open the post for details.'
      score.append(badge)
    } else if (p.stale) score.append(newEl('span', 'muted', 'Last known'))
    else if (sort === 'likes' || sort === 'saves')
      score.append(newEl('span', 'muted', amount(sort, p[sort]) + ' ' + sort))
    else if (prev && last.at(-1)[0] >= start) {
      const gain = last.at(-1)[1] - prev[1]
      const change = newEl(
        'span',
        gain === 0 ? 'muted' : gain > 0 ? 'positive' : 'negative',
        (gain > 0 ? '+' : '') + num(gain),
      )
      change.title = 'Change since ' + stamp(prev[0])
      score.append(change)
    } else score.append(newEl('span', 'muted', 'First check'))
    btn.append(thumb, copy, when, spark, score)
    btn.title = name + ' · ' + stamp(p.at) + ' · ' + num(p.views) + ' lifetime views'
    btn.onclick = () => openPost(p)
    parent.append(btn)
    if (choice === 'today') graph(spark, p.hourly, '#35dd8a', { domain: postDomain(p) })
    else graph(spark, last, '#35dd8a', { zero: true, domain: [p.at, last.at(-1)?.[0] ?? end] })
  }
  parent.append(
    newEl(
      'p',
      'feed-note',
      choice === 'today'
        ? 'Views gained today · Change since the previous check · Hourly trend'
        : 'Views gained in range · Change since the previous check · Lifetime trend',
    ),
  )
}
function selectScope(value) {
  scope = value
  $('#sort').value = scope === 'published' ? 'latest' : 'views'
  gallery()
}
$('#scope').onclick = (e) => {
  if (e.target.dataset.scope) selectScope(e.target.dataset.scope)
}
$('#search').oninput = gallery
$('#sort').onchange = gallery

function postDomain(p) {
  return [Math.max(start, Math.floor(p.at / H) * H), hourDomain('views')[1]]
}
let postHourly
function openPost(p) {
  post = p
  index = 0
  $('#author').textContent = '@' + p.handle
  $('#hook').textContent =
    p.hook || (p.format === 'other' ? 'TikTok slideshow' : labelFor(p.format))
  $('#stamp').textContent = stamp(p.at)
  $('#link').href = 'https://www.tiktok.com/@' + p.handle + '/photo/' + p.id
  postHourly = choice === 'today'
  $('#postRange').hidden = !postHourly
  $('#postDelta').hidden = postHourly
  $('#postDelta').textContent = amount('views', p.gain) + ' in range'
  const stats = $('#postStats')
  stats.replaceChildren()
  for (const key of ['likes', 'comments', 'saves', 'shares']) {
    const item = newEl('div')
    item.append(newEl('span', '', labelFor(key)), newEl('b', '', amount(key, p[key])))
    stats.append(item)
  }
  $('#postInfo small').textContent =
    'Last checked ' +
    stamp(p.observed) +
    (p.conflict && p.alternateViews != null
      ? ' · The primary feed reports ' +
        num(p.views) +
        ' views. A second feed reports ' +
        num(p.alternateViews) +
        '. Totals use the primary count.'
      : p.stale || p.conflict || Object.keys(p.carried ?? {}).length
        ? ' · Some stats use earlier readings.'
        : '')
  $('#frame').hidden = !p.slides
  $('#viewer').classList.toggle('no-image', !p.slides)
  if (p.slides) move(0)
  $('#viewer').showModal()
  postChart()
}
function postChart() {
  $('#postTotal').textContent = amount('views', postHourly ? post.gain : post.views) + ' views'
  for (const button of all('#postRange button'))
    button.setAttribute('aria-pressed', (button.dataset.range === 'hourly') === postHourly)
  const plot = $('#postPlot')
  plot.setAttribute(
    'aria-label',
    (postHourly ? 'Views gained each hour today.' : 'Lifetime views.') +
      ' Use left and right arrows to explore.',
  )
  const legend = $('#postLegend')
  legend.hidden = true
  if (postHourly) {
    const other = previous?.posts.find((p) => p.id === post.id)
    const prior = other ? other.hourly.map(([t, n]) => [t + start - previous.start, n]) : []
    const label = $('#comparison').value === 'week' ? 'Last week' : 'Yesterday'
    if (prior.length) {
      legend.hidden = false
      legend.textContent =
        label +
        ' in gray · ' +
        num(other.gain) +
        ' views through ' +
        hm(current.through.views) +
        ' UTC'
    }
    graph(plot, post.hourly, '#37ea90', {
      big: true,
      bars: true,
      domain: postDomain(post),
      format: (n) => amount('views', n),
      hourly: { through: current.through.views, prior, label },
    })
    return
  }
  graph($('#postPlot'), post.series, '#37ea90', {
    big: true,
    zero: true,
    domain: [post.at, post.observed],
    daily: post.observed - post.at > 24 * H,
  })
}
$('#postRange').onclick = (event) => {
  if (!event.target.dataset.range) return
  postHourly = event.target.dataset.range === 'hourly'
  postChart()
}
function move(by) {
  index = Math.max(0, Math.min(post.slides - 1, index + by))
  $('#slide').src = post.id + (index ? '-' + index : '') + '.webp'
  $('#slide').alt = (post.hook || 'TikTok post') + ' · Slide ' + (index + 1)
  $('#prev').disabled = index === 0
  $('#next').disabled = index === post.slides - 1
  $('#slideNav').hidden = post.slides < 2
  $('#count').textContent = index + 1 + ' / ' + post.slides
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
function render() {
  if (!data) return
  showMenu(false)
  $('#dashboard').hidden = false
  period()
  drawCards()
  gallery()
  renderFunnel()
  updateAge()
}
function updateAge() {
  $('#age').textContent = age()
  $('#refresh').classList.toggle('late', Date.now() - data.asOf > 90 * 60000)
  $('#updated').textContent = 'Updated ' + stamp(data.asOf)
}
function about() {
  if (!data) return load()
  const source = $('#sources')
  source.replaceChildren()
  const entries = [
    [
      'TikTok · ' + stamp(data.asOf),
      data.rows.filter((p) => !p.stale && !p.conflict).length +
        ' of ' +
        data.rows.length +
        ' posts checked. New posts on tracked accounts appear on refresh. Views include gains on earlier posts. Lines join readings and the first check includes all views to date.',
    ],
    [
      'Comparisons',
      'Today starts at midnight UTC. Each metric compares through its latest update, using the same cutoff yesterday or a week ago. Downloads are grouped into five-minute intervals. RevenueCat comparisons use the last reading at or before the cutoff, within one hour. Missing readings appear as dashes.',
    ],
    [
      'PostHog · ' + (data.app.downloads ? stamp(data.app.downloads.at) : 'Pending'),
      metrics.downloads[2] +
        ' The funnel follows each start for seven days. Finishing means reaching step 25. Unlocking means the purchase flow reported an active entitlement, which may include a free trial. Recent cohorts can still change.',
    ],
    [
      'RevenueCat · ' + (data.app.revenue ? stamp(data.app.revenue.at) : 'Pending'),
      'Daily US dollars after refunds. Paid subscription figures include paid product changes. App metrics cover all channels. Individual TikTok posts cannot be credited with specific downloads or purchases.',
    ],
  ]
  for (const [heading, description] of entries)
    source.append(newEl('b', '', heading), newEl('p', '', description))
  $('#details').showModal()
}
for (const button of all('[data-info],#refresh')) button.onclick = about
$('#reload').onclick = () => {
  $('#details').close()
  load()
}
let resizeTimer
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer)
  resizeTimer = setTimeout(() => {
    if (!data) return
    drawCards()
    if ($('#chart').open) metricChart()
    if ($('#viewer').open) postChart()
    else gallery()
  }, 100)
})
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
    $('#message').hidden = true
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
  if (data) {
    updateAge()
    if (choice === 'today' && day(start) !== day(Date.now()) && !$('dialog[open]')) render()
  }
}, 60000)
setInterval(() => {
  if (!document.hidden && !$('dialog[open]')) load()
}, 300000)
