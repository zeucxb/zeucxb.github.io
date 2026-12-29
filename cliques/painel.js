// Draws the numbers of one app. Text always goes in as text, never as HTML: the source
// names come from links anyone can write.
const devices = [['iphone', 'iPhone'], ['android', 'Android'], ['computador', 'Computador']]
const buttons = [['botao_app_store', 'App Store'], ['botao_google_play', 'Google Play']]
const appNames = { 'piano-cascade': 'Piano Cascade', calculadora: 'Calculadora Renda Fixa', teste: 'Testes' }
// Meta fills these by itself in ads.
const sourceNames = { 'sem-origem': 'Sem origem no link', fb: 'Facebook (fb)', ig: 'Instagram (ig)' }
const number = new Intl.NumberFormat('pt-BR')
let range = 7

function el(tag, options = {}, ...children) {
  const { on = {}, ...attributes } = options
  const svg = ['svg', 'g', 'path', 'line', 'text', 'rect', 'circle'].includes(tag)
  const node = svg ? document.createElementNS('http://www.w3.org/2000/svg', tag) : document.createElement(tag)
  for (const [name, value] of Object.entries(attributes)) {
    if (value !== false && value != null) node.setAttribute(name, value === true ? '' : value)
  }
  for (const [name, action] of Object.entries(on)) node.addEventListener(name, action)
  node.append(...children)
  return node
}

const count = (values, field) => values?.[field] || 0
const shortDay = (day) => day.slice(8) + '/' + day.slice(5, 7)

/** The last [size] days in São Paulo, with zeros where nobody clicked. */
export function lastDays(days, size, now = Date.now()) {
  return Array.from({ length: size }, (_, i) => {
    const day = new Date(now - 3 * 36e5 - (size - 1 - i) * 864e5).toISOString().slice(0, 10)
    return { day, total: count(days[day], 'total'), people: count(days[day], 'pessoas') }
  })
}

function scale(top) {
  if (top <= 4) return [4, 1]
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

function daily(box, points) {
  const width = Math.max(260, box.clientWidth), height = 230
  const left = 36, bottom = 24, top = 10
  const [max, step] = scale(Math.max(...points.map((p) => p.total)))
  const band = (width - left) / points.length
  const y = (value) => top + (height - top - bottom) * (1 - value / max)
  const x = (i) => left + band * (i + 0.5)
  const svg = el('svg', { viewBox: `0 0 ${width} ${height}`, height, role: 'group', 'aria-label': 'Aberturas e pessoas por dia' })
  for (let value = 0; value <= max; value += step) {
    svg.append(
      el('line', { class: 'grade', x1: left, x2: width, y1: y(value), y2: y(value) }),
      el('text', { x: left - 8, y: y(value) + 4, 'text-anchor': 'end' }, number.format(value)))
  }
  const series = [['total', 'var(--series-1)'], ['people', 'var(--series-2)']]
  if (points.length > 31) {
    for (const [field, color] of series) {
      svg.append(el('path', {
        fill: 'none', stroke: color, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round',
        d: points.map((p, i) => (i ? 'L' : 'M') + x(i) + ' ' + y(p[field])).join('')
      }))
    }
  } else {
    const wide = Math.min(24, Math.max(2, (band * 0.76 - 2) / 2))
    points.forEach((p, i) => {
      series.forEach(([field, color], k) => {
        if (p[field]) svg.append(column(x(i) + (k ? 1 : -wide - 1), y(p[field]), wide, y(0) - y(p[field]), color))
      })
    })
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
    const show = () => {
      tip.replaceChildren(el('b', {}, shortDay(p.day)),
        `${number.format(p.total)} aberturas`, el('br'), `${number.format(p.people)} pessoas`)
      tip.hidden = false
      tip.style.left = Math.max(0, Math.min(box.clientWidth - tip.offsetWidth, x(i) / width * box.clientWidth - tip.offsetWidth / 2)) + 'px'
    }
    svg.append(el('rect', {
      class: 'alvo', x: left + band * i, y: top, width: band, height: height - top - bottom, tabindex: 0, role: 'img',
      'aria-label': `${shortDay(p.day)}: ${p.total} aberturas, ${p.people} pessoas`,
      on: { pointerenter: show, pointerdown: show, focus: show, pointerleave: hide, blur: hide }
    }))
  })
  box.replaceChildren(svg, tip)
}

function bars(rows) {
  const top = Math.max(1, ...rows.map(([, value]) => value))
  return el('ul', { class: 'barras' }, ...rows.map(([name, value]) =>
    el('li', {}, el('span', {}, name), el('div', {},
      value ? el('i', { style: `width:calc((100% - 64px) * ${value / top})` }) : '', el('b', {}, number.format(value))))))
}

function table(head, rows) {
  return el('div', { class: 'tabela' }, el('table', {},
    el('thead', {}, el('tr', {}, ...head.map((text) => el('th', { scope: 'col' }, text)))),
    el('tbody', {}, ...rows.map((row) => el('tr', {}, ...row.map((cell) =>
      el('td', {}, typeof cell === 'number' ? number.format(cell) : cell)))))))
}

const card = (title, note, ...content) => el('section', { class: 'cartao' },
  el('h2', {}, title), note ? el('p', { class: 'nota' }, note) : '', ...content)

function sourceCards(sources) {
  const all = Object.entries(sources).map(([id, values]) => {
    const [source, campaign] = id.split('_')
    return { source: Object.hasOwn(sourceNames, source) ? sourceNames[source] : source, campaign, values }
  }).sort((a, b) => count(b.values, 'total') - count(a.values, 'total'))
  const rows = (list, name) => list.slice(0, 10).map((row) => [name(row), count(row.values, 'total')])
  const bySource = all.filter((row) => !row.campaign)
  const byCampaign = all.filter((row) => row.campaign)
  const empty = (text) => el('p', { class: 'nota' }, text)
  return [
    el('div', { class: 'dupla' },
      card('Origem', 'Aberturas, desde o início', bySource.length ? bars(rows(bySource, (row) => row.source)) : empty('Nenhum clique ainda.')),
      card('Campanha', 'Aberturas, desde o início', byCampaign.length
        ? bars(rows(byCampaign, (row) => `${row.source} · ${row.campaign}`))
        : empty('Nenhuma ainda. Ponha utm_campaign no link.'))),
    card('Detalhe por origem e campanha', '', el('div', { class: 'origens' }, table(
      ['Origem', 'Campanha', 'Aberturas', 'Pessoas', ...devices.map((d) => d[1]), ...buttons.map((b) => b[1])],
      all.map(({ source, campaign, values }) => [source, campaign || '—',
        ...['total', 'pessoas', ...devices.map((d) => d[0]), ...buttons.map((b) => b[0])].map((field) => count(values, field))]))))
  ]
}

export function draw(panel, data, { choose, leave }) {
  const { total } = data
  const chart = el('div', { class: 'grafico' })
  const dayTable = el('div')
  const ranges = [7, 30, 90].map((size) => el('button', {
    'aria-pressed': String(size === range),
    on: {
      click: (event) => {
        range = size
        ranges.forEach((button) => button.setAttribute('aria-pressed', String(button === event.target)))
        drawDays()
      }
    }
  }, `${size} dias`))
  function drawDays() {
    const points = lastDays(data.days, range)
    daily(chart, points)
    dayTable.replaceChildren(table(['Dia', 'Aberturas', 'Pessoas'],
      points.filter((p) => p.total).reverse().map((p) => [shortDay(p.day), p.total, p.people])))
  }
  const picker = el('select', { 'aria-label': 'Projeto', on: { change: (event) => choose(event.target.value) } },
    ...data.apps.map((app) => el('option', { value: app, selected: app === data.app }, appNames[app] || app)))

  panel.replaceChildren(
    el('header', { class: 'topo' }, el('h1', {}, 'Cliques nos links'), picker,
      el('button', { on: { click: () => choose(data.app) } }, 'Atualizar'), el('button', { on: { click: leave } }, 'Sair')),
    el('p', { class: 'nota', role: 'status', 'data-erro': '' }),
    el('section', { class: 'numeros', 'aria-label': 'Desde o início' },
      ...[['Aberturas do link', 'total'], ['Pessoas', 'pessoas'], ['Toques na App Store', 'botao_app_store'], ['Toques no Google Play', 'botao_google_play']]
        .map(([name, field]) => el('div', { class: 'numero' }, el('span', {}, name), el('b', {}, number.format(count(total, field)))))),
    el('section', { class: 'cartao' },
      el('div', { class: 'titulo' }, el('h2', {}, 'Por dia'), ...ranges),
      el('div', { class: 'legenda' },
        el('span', {}, el('i', { style: 'background:var(--series-1)' }), 'Aberturas'),
        el('span', {}, el('i', { style: 'background:var(--series-2)' }), 'Pessoas')),
      chart, el('details', {}, el('summary', {}, 'Ver em tabela'), dayTable)),
    el('div', { class: 'dupla' },
      card('Aparelhos', 'Aberturas, desde o início', bars(devices.map(([field, name]) => [name, count(total, field)]))),
      card('Botões das lojas', 'Toques na página. iPhone e Android vão direto para a loja, sem tocar no botão.',
        bars(buttons.map(([field, name]) => [name, count(total, field)])))),
    ...sourceCards(data.sources),
    el('p', { class: 'nota' }, 'Uma pessoa é um navegador: quem abre pelo Instagram e depois pelo Safari conta duas vezes. Origens contam desde 29/12/2026, às 17:07.'))
  drawDays()
  panel.resize?.disconnect()
  let seen = chart.clientWidth
  panel.resize = new ResizeObserver(() => {
    if (chart.clientWidth === seen) return
    seen = chart.clientWidth
    drawDays()
  })
  panel.resize.observe(chart)
}
