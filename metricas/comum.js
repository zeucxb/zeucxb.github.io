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

/** How to call the period. Today comes with its date, [day], when who copied it may be behind. */
export const periodName = (range, day) => range === 1 ? 'Hoje' + (day ? ', ' + shortDay(day) : '') : `Últimos ${range} dias`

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
    const lines = series.map(([name], k) => `${show.format(p.values[k])} ${name.toLowerCase()}`)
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

/** Chart by day with its legend and its table. It follows the width of the page. One day alone is only its numbers. */
export function daily(points, series, label, money) {
  if (points.length === 1) {
    return el('div', { class: 'numeros' }, ...series.map(([name], k) => tile(name, money ? money.format(points[0].values[k]) : points[0].values[k])))
  }
  const box = el('div', { class: 'grafico' })
  let seen = 0
  new ResizeObserver(() => {
    if (box.clientWidth === seen || !box.clientWidth) return
    seen = box.clientWidth
    plot(box, points, series, label, money)
  }).observe(box)
  return el('div', {},
    series.length > 1 ? el('div', { class: 'legenda' }, ...series.map(([name, color]) =>
      el('span', {}, el('i', { style: 'background:' + color }), name))) : '',
    box, el('details', {}, el('summary', {}, 'Ver em tabela'), table(['Dia', ...series.map(([name]) => name)],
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
