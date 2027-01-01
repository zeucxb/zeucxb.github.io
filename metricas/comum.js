// The pieces both views share. Text always goes in as text, never as HTML: names of
// sources and events come from outside.
export const number = new Intl.NumberFormat('pt-BR')

export function el(tag, options = {}, ...children) {
  const { on = {}, ...attributes } = options
  const svg = ['svg', 'g', 'path', 'line', 'text', 'rect', 'circle', 'title'].includes(tag)
  const node = svg ? document.createElementNS('http://www.w3.org/2000/svg', tag) : document.createElement(tag)
  for (const [name, value] of Object.entries(attributes)) {
    if (value !== false && value != null) node.setAttribute(name, value === true ? '' : value)
  }
  for (const [name, action] of Object.entries(on)) node.addEventListener(name, action)
  node.append(...children)
  return node
}

/** Meta fills "fb" and "ig" by itself in ads. "cxb-app" is what link.js sends without a source. */
export const sourceNames = {
  'sem-origem': 'Sem origem no link', fb: 'Facebook (fb)', ig: 'Instagram (ig)', instagram: 'Instagram', facebook: 'Facebook',
  tiktok: 'TikTok', youtube: 'YouTube', whatsapp: 'WhatsApp', x: 'X (Twitter)', reddit: 'Reddit', linkedin: 'LinkedIn', google: 'Google',
  'cxb-app': 'Link cxb.app, sem origem'
}

export const shortDay = (day) => day.slice(8) + '/' + day.slice(5, 7)

const DAY = 864e5
export const fullDay = (day) => day.split('-').reverse().join('/')
export const plusDays = (day, count) => new Date(Date.parse(day) + count * DAY).toISOString().slice(0, 10)
export const daysBetween = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / DAY) + 1

// What every view shows: the last [size] days or, when there is [from], the days chosen in the calendar.
let period = { size: 7 }
export const setPeriod = (chosen) => { period = chosen }
/** { size, from, to }, or null when it is one of the ready ones. */
export const chosenDates = () => period.from ? period : null
export const isToday = () => period.size === 1 && !period.from
export const datesName = (from, to) => from === to ? fullDay(from) : `${fullDay(from)} a ${fullDay(to)}`

/** How to call the period. Today comes with its date, [day], when who copied it may be behind. */
export const periodName = (day) => period.from ? datesName(period.from, period.to)
  : period.size === 1 ? 'Hoje' + (day ? ', ' + shortDay(day) : '') : `Últimos ${period.size} dias`

/** The same, in the middle of a sentence. */
export const inPeriod = () => period.from ? (period.size === 1 ? 'em ' : 'de ') + datesName(period.from, period.to)
  : period.size === 1 ? 'hoje' : `nos últimos ${period.size} dias`

/** Against the period before, of the same size. */
export function change(now, before, format = number) {
  // Today is not over yet: a percentage against a whole day would mislead.
  if (isToday()) return `ontem, o dia todo: ${format.format(before)}`
  if (!before) return ''
  const percent = Math.round((now / before - 1) * 100)
  return `${percent > 0 ? '+' : ''}${number.format(percent)}% contra ${period.size === 1 ? 'o dia anterior' : `os ${period.size} dias anteriores`}`
}

/** The numbers by day of a copy, [names], from the period before to the last day chosen. A day out of the copy is zero. */
export function untilChosen(data, names) {
  if (!period.from) return data
  const days = Array.from({ length: 2 * period.size }, (_, i) => plusDays(period.to, i + 1 - 2 * period.size))
  const place = new Map(data.dias.map((day, i) => [day, i]))
  return { ...data, dias: days, ...Object.fromEntries(names.map((name) => [name, days.map((day) => data[name][place.get(day)] || 0)])) }
}

/** When the days chosen begin before the copy. */
export const beforeCopy = (first) => period.from && period.from < first
  ? el('p', { class: 'nota' }, `Estes números só existem a partir de ${fullDay(first)}: antes disso, ficam em zero.`) : ''

/** The day of a moment there, like 2027-01-31. */
export const dayIn = (at, timeZone = 'America/Sao_Paulo') => new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at)

/** The top of the axis and its step. Money can have steps smaller than one. */
function scale(top, whole) {
  if (whole ? top <= 4 : !top) return [4, 1]
  const power = 10 ** Math.floor(Math.log10(top / 4))
  const step = [1, 2, 5, 10].map((n) => n * power).find((n) => n * 4 >= top)
  return [Math.ceil(top / step) * step, step]
}

/** Column with only the top rounded: it stands on the baseline. */
function column(x, y, width, height, color) {
  const r = Math.min(4, width / 2, height)
  return el('path', {
    fill: color,
    d: `M${x} ${y + height}V${y + r}q0 ${-r} ${r} ${-r}h${width - 2 * r}q${r} 0 ${r} ${r}V${y + height}Z`
  })
}

/**
 * Draws one chart into [box]. points: [{ day, values }]; series: [[name, color]], in the
 * order of the values. Columns up to a month, lines after that. [money] formats values that
 * are not whole numbers.
 */
function plot(box, points, series, label, money) {
  const show = money || number
  const width = Math.max(260, box.clientWidth), height = 230
  const left = money ? 68 : 36, bottom = 24, top = 10
  const [max, step] = scale(Math.max(...points.flatMap((p) => p.values)), !money)
  const band = (width - left) / points.length
  const y = (value) => top + (height - top - bottom) * (1 - value / max)
  const x = (i) => left + band * (i + 0.5)
  const svg = el('svg', { viewBox: `0 0 ${width} ${height}`, height, role: 'group', 'aria-label': label })
  for (let i = 0; i <= Math.round(max / step); i++) {
    const value = i * step
    svg.append(
      el('line', { class: 'grade', x1: left, x2: width, y1: y(value), y2: y(value) }),
      el('text', { x: left - 8, y: y(value) + 4, 'text-anchor': 'end' }, show.format(value)))
  }
  if (points.length > 31) {
    series.forEach(([, color], k) => svg.append(el('path', {
      fill: 'none', stroke: color, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round',
      d: points.map((p, i) => (i ? 'L' : 'M') + x(i) + ' ' + y(p.values[k])).join('')
    })))
  } else {
    const gap = 2
    const wide = Math.min(24, Math.max(2, (band * 0.76 - gap * (series.length - 1)) / series.length))
    const start = -(wide * series.length + gap * (series.length - 1)) / 2
    points.forEach((p, i) => series.forEach(([, color], k) => {
      if (p.values[k]) svg.append(column(x(i) + start + k * (wide + gap), y(p.values[k]), wide, y(0) - y(p.values[k]), color))
    }))
  }
  // From the last day backwards, as many dates as fit.
  const every = Math.ceil(58 / band)
  points.forEach((p, i) => {
    if ((points.length - 1 - i) % every === 0 && x(i) > left + 14) {
      svg.append(el('text', { x: Math.min(x(i), width - 16), y: height - 4, 'text-anchor': 'middle' }, shortDay(p.day)))
    }
  })
  const tip = el('div', { class: 'dica', hidden: true })
  const hide = () => { tip.hidden = true }
  points.forEach((p, i) => {
    const lines = series.map(([name], k) => `${p.values[k] == null ? '—' : show.format(p.values[k])} ${name.toLowerCase()}`)
    const point = () => {
      tip.replaceChildren(el('b', {}, shortDay(p.day)), ...lines.map((line) => el('div', {}, line)))
      tip.hidden = false
      tip.style.left = Math.max(0, Math.min(box.clientWidth - tip.offsetWidth, x(i) / width * box.clientWidth - tip.offsetWidth / 2)) + 'px'
    }
    svg.append(el('rect', {
      class: 'alvo', x: left + band * i, y: top, width: band, height: height - top - bottom, tabindex: 0, role: 'img',
      'aria-label': `${shortDay(p.day)}: ${lines.join(', ')}`,
      on: { pointerenter: point, pointerdown: point, focus: point, pointerleave: hide, blur: hide }
    }))
  })
  box.replaceChildren(svg, tip)
}

/** Chart by day with its legend. It follows the width of the page. */
export function chart(points, series, label, money) {
  const box = el('div', { class: 'grafico' })
  let seen = 0
  new ResizeObserver(() => {
    if (box.clientWidth === seen || !box.clientWidth) return
    seen = box.clientWidth
    plot(box, points, series, label, money)
  }).observe(box)
  return el('div', {}, series.length > 1 ? el('div', { class: 'legenda' }, ...series.map(([name, color]) =>
    el('span', {}, el('i', { style: 'background:' + color }), name))) : '', box)
}

/** The chart and its table. One day alone is only its numbers. */
export function daily(points, series, label, money) {
  if (points.length === 1) {
    return el('div', { class: 'numeros' }, ...series.map(([name], k) => tile(name, money ? money.format(points[0].values[k]) : points[0].values[k])))
  }
  return el('div', {}, chart(points, series, label, money),
    el('details', {}, el('summary', {}, 'Ver em tabela'), table(['Dia', ...series.map(([name]) => name)],
      points.filter((p) => p.values.some(Boolean)).reverse().map((p) => [shortDay(p.day), ...(money ? p.values.map((value) => money.format(value)) : p.values)]))))
}

export function bars(rows) {
  const top = Math.max(1, ...rows.map(([, value]) => value))
  return el('ul', { class: 'barras' }, ...rows.map(([name, value]) =>
    el('li', {}, el('span', {}, name), el('div', {},
      value ? el('i', { style: `width:calc((100% - 64px) * ${value / top})` }) : '', el('b', {}, number.format(value))))))
}

export function table(head, rows) {
  return el('div', { class: 'tabela' }, el('table', {},
    el('thead', {}, el('tr', {}, ...head.map((text) => el('th', { scope: 'col' }, text)))),
    el('tbody', {}, ...rows.map((row) => el('tr', {}, ...row.map((cell) =>
      el('td', {}, typeof cell === 'number' ? number.format(cell) : cell)))))))
}

export const card = (title, note, ...content) => el('section', { class: 'cartao' },
  el('h2', {}, title), note ? el('p', { class: 'nota' }, note) : '', ...content)


/** What a module shows in an app that does not have it yet. Every module is there for every app. */
export const unused = (title) => [card(title, '', el('p', { class: 'nota' }, 'Este app ainda não usa este módulo.'))]

export const tile = (name, value, note) => el('div', { class: 'numero' },
  el('span', {}, name), el('b', {}, typeof value === 'number' ? number.format(value) : value), note ? el('small', {}, note) : '')
