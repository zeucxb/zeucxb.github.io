// The map of the regions: a point for each city, and its journeys on a click. The outlines and the cities are from IBGE,
// made by scripts/mapa.py. Outside Brazil there are no outlines, so each country is a button. The same for every app.
import { card, el, number } from '/metricas/comum.js'
import { countryCode, journey } from '/metricas/jornadas.js'
import { stateName } from '/metricas/regioes.js'

const countries = new Intl.DisplayNames('pt-BR', { type: 'region' })
let loading
/** Only when someone opens the map. A failure is not kept, so the next time tries again. */
const load = () => loading ??= fetch('/metricas/mapa.json').then((answer) => {
  if (!answer.ok) throw new Error('HTTP ' + answer.status)
  return answer.json()
}).catch((error) => { loading = null; throw error })

/** The same as plain() in scripts/mapa.py. */
const plain = (text) => (text || '').toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '')
const people = (total) => `${number.format(total)} ${total === 1 ? 'aparelho' : 'aparelhos'}`

/** Each user in the smallest place that is known: the city, the state or the country. */
function places(users, map) {
  const points = new Map(), states = new Map(), outside = new Map()
  const add = (found, key, more, user) => found.set(key, { ...more, users: [...(found.get(key)?.users || []), user] })
  for (const user of users) {
    const country = countryCode(user.pais)
    const code = plain(stateName('BR', user.estado))
    const state = country === 'BR' && Object.hasOwn(map.estados, code) ? map.estados[code] : null
    if (!state) {
      const name = country ? country === 'BR' ? 'Brasil, sem estado' : countries.of(country) : 'Sem lugar identificado'
      add(outside, name, { name }, user)
      continue
    }
    add(states, code, { name: state[0], x: state[2], y: state[3] }, user)
    const city = Object.hasOwn(map.cidades[code], plain(user.cidade)) ? map.cidades[code][plain(user.cidade)] : null
    if (city) add(points, `${code}/${plain(user.cidade)}`, { name: `${city[0]}, ${state[0]}`, x: city[1], y: city[2] }, user)
    else add(points, code, { name: `${state[0]}, sem cidade`, x: state[2], y: state[3], vague: true }, user)
  }
  return { points, states, outside }
}

function build(users, map) {
  const { points, states, outside } = places(users, map)
  // With room for the points of the coast.
  const whole = [-20, -10, 1060, map.altura + 20]
  const list = el('div', { class: 'jornadas' })
  const title = el('h3', { role: 'status', tabindex: -1 }, '')
  const svg = el('svg', { role: 'group', 'aria-label': 'Mapa do Brasil', viewBox: whole.join(' ') })
  const back = el('button', { hidden: true, on: { click: () => { zoom(whole); pick(null) } } }, 'Ver o Brasil todo')
  const dots = []
  let box = whole
  /** The points have the same size on any screen, near or far. */
  const resize = () => {
    if (!svg.clientWidth) return
    const unit = Math.max(box[2] / svg.clientWidth, box[3] / svg.clientHeight)
    for (const [dot, size] of dots) dot.setAttribute('r', size * unit)
  }
  const zoom = (next) => {
    box = next
    svg.setAttribute('viewBox', box.join(' '))
    back.hidden = box === whole
    resize()
  }
  const pick = (place, from) => {
    for (const node of svg.querySelectorAll('.escolhido')) node.classList.remove('escolhido')
    from?.classList.add('escolhido')
    title.textContent = place ? `${place.name}: ${people(place.users.length)}` : ''
    const found = (place?.users || []).map((user) => journey({ ...user, events: user.eventos }))
    list.replaceChildren(...found)
    if (found.length === 1) found[0].open = true
    if (place) title.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }
  const button = (node, label, action) => {
    for (const [name, value] of Object.entries({ tabindex: 0, role: 'button', 'aria-label': label })) node.setAttribute(name, value)
    node.append(el('title', {}, label))
    node.addEventListener('click', action)
    node.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); action() }
    })
    return node
  }
  const shapes = Object.entries(map.estados).map(([code, [name, path]]) => {
    const state = states.get(code)
    const shape = el('path', { d: path, class: state ? 'estado usado' : 'estado' })
    return state ? button(shape, `${name}: ${people(state.users.length)}`, () => {
      const { x, y, width, height } = shape.getBBox()
      const side = Math.max(width, height) * 1.15
      zoom([x + width / 2 - side / 2, y + height / 2 - side / 2, side, side])
      pick(state, shape)
    }) : shape
  })
  // The smaller ones on top, so none is hidden.
  const sorted = [...points.values()].sort((a, b) => b.users.length - a.users.length)
  const circles = sorted.map((place) => {
    const dot = el('circle', { cx: place.x, cy: place.y, class: place.vague ? 'ponto vago' : 'ponto' })
    dots.push([dot, Math.min(18, 6 + 2 * Math.sqrt(place.users.length))])
    return button(dot, `${place.name}: ${people(place.users.length)}`, () => pick(place, dot))
  })
  svg.append(...shapes, ...circles)
  zoom(whole)
  new ResizeObserver(resize).observe(svg)
  return [
    el('div', { class: 'mapa' }, svg, back),
    outside.size ? el('div', { class: 'fora' }, el('span', { class: 'nota' }, 'Fora do mapa:'), ...[...outside.values()].sort((a, b) => b.users.length - a.users.length)
      .map((place) => el('button', { on: { click: () => pick(place) } }, `${place.name} (${number.format(place.users.length)})`))) : '',
    title, list
  ]
}

/** mapped: { users, label }, from the journeys, or null before they arrive. */
export function drawMap(mapped) {
  if (!mapped) return card('Mapa', '', el('p', { class: 'nota' }, 'As jornadas deste app ainda não chegaram.'))
  const { users, label } = mapped
  const box = el('div', {}, el('p', { class: 'nota' }, users.length ? 'Carregando o mapa…' : 'Ninguém no período.'))
  if (users.length) {
    load().then((map) => box.replaceChildren(...build(users, map)))
      .catch(() => box.replaceChildren(el('p', { class: 'nota' }, 'Não deu para carregar o mapa. Recarregue a página.')))
  }
  return card('Mapa', `${people(users.length)}. ${label}. Toque em um ponto para abrir as jornadas de lá, ou em um estado para chegar mais perto. `
    + 'Cada aparelho fica no último lugar em que apareceu, e o ponto marca o município, não o endereço.', box)
}
