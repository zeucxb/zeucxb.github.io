// The world map of the regions. From far, one point for each country; near, its states and a point for each city. A click
// on any of them opens its journeys. The outlines and the cities come from scripts/mapa.py. The same for every app.
import { card, el, number } from '/metricas/comum.js'
import { countryCode, journey } from '/metricas/jornadas.js'
import { stateName } from '/metricas/regioes.js'

const names = new Intl.DisplayNames('pt-BR', { type: 'region' })
const files = new Map()
/** Each file only once. A failure is not kept, so the next time tries again. */
function load(name) {
  if (!files.has(name)) {
    files.set(name, fetch(`/metricas/mapa/${name}.json`).then((answer) => {
      if (!answer.ok) throw new Error('HTTP ' + answer.status)
      return answer.json()
    }).catch((error) => { files.delete(name); throw error }))
  }
  return files.get(name)
}

/** The same as plain() in scripts/mapa.py. */
const plain = (text) => (text || '').toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '')
const people = (total) => `${number.format(total)} ${total === 1 ? 'aparelho' : 'aparelhos'}`
const own = (object, key) => Object.hasOwn(object, key) ? object[key] : undefined
/** How many, with a word when the Analytics counted them but there is no journey to open. */
const size = ({ users, total }) => users.length ? people(users.length) : people(total) + ', sem jornada para abrir'
const group = (list, keyOf) => {
  const found = new Map()
  for (const item of list) {
    const key = keyOf(item)
    found.set(key, [...(found.get(key) || []), item])
  }
  return found
}

/** Where a user is inside the country: { key, name, x, y, state, vague }, with the smallest place that is known. */
export function spotOf(user, code, country, [, x, y]) {
  const region = stateName(code, user.estado)
  // Google writes some with the kind of place, like "Ialomita County".
  const keys = [plain(region), plain(region.replace(/ (county|province|voivodeship|region|prefecture|governorate|district|oblast)$/i, ''))]
  const state = keys.map((key) => own(country.estados, key) ? key : own(country.outros, key)).find(Boolean)
  const found = user.cidade && own(country.cidades, plain(user.cidade))
  const city = found && (found.find((one) => keys.includes(one[4]) || (state && one[1] === state)) || found[0])
  if (city) {
    const inside = own(country.estados, city[1])?.[0]
    return { key: 'c' + city.slice(0, 4), name: [city[0], inside !== city[0] || code === 'BR' ? inside : ''].filter(Boolean).join(', '), x: city[2], y: city[3], state: city[1] }
  }
  if (state) {
    const [name, , a, b] = country.estados[state]
    return { key: 'e' + state, name: name + ', sem cidade', x: a, y: b, state, vague: true }
  }
  const wide = keys.map((key) => own(country.regioes, key)).find(Boolean)
  if (wide) return { key: 'r' + wide[0], name: [user.cidade, wide[0]].filter(Boolean).join(', '), x: wide[1], y: wide[2], vague: true }
  return { key: 'p', name: [user.cidade, region, names.of(code)].filter(Boolean).join(', '), x, y, vague: true }
}

// The part of the world with people in it, and how near one can go.
const whole = { x: 0, y: 1050, w: 10000, h: 5800 }
const nearest = 25
// From here on, the states and the cities take the place of the countries.
const near = 2600

/** What the totals say of each country: [{ estado, cidade, total }], with the states that have no city. */
function placesOf({ estados: states, cidades: cities }) {
  const rows = cities.map(([code, estado, cidade, total]) => ({ code, estado, cidade, total }))
  const known = new Set(rows.map(({ code, estado }) => code + estado))
  return group([...rows, ...states.filter(([code, estado]) => !known.has(code + estado)).map(([code, estado, total]) => ({ code, estado, cidade: '', total }))]
    .filter(({ code }) => code), ({ code }) => code)
}

function build(users, world, totalsOf) {
  const list = el('div', { class: 'jornadas' })
  const title = el('h3', { role: 'status' }, '')
  const why = el('p', { class: 'nota', hidden: true }, 'O Analytics contou o uso, mas a jornada não está na cópia diária: o dia de hoje só chega amanhã, '
    + 'e os dias de antes de a exportação ser ligada não têm jornada.')
  const svg = el('svg', { role: 'group', 'aria-label': 'Mapa-múndi' })
  const far = el('g'), close = el('g', { class: 'perto-de' }), dots = el('g'), totals = el('g')
  const sized = []
  let view = whole, unit = 10, moved = false

  const show = () => {
    const { clientWidth: width, clientHeight: height } = svg
    if (!width) return
    // The view takes the shape of the box, so a pixel is the same both ways.
    unit = Math.max(view.w / width, view.h / height)
    unit = Math.min(Math.max(unit, nearest / width), Math.max(whole.w / width, whole.h / height))
    const w = unit * width, h = unit * height
    const keep = (middle, size, start, all) => size >= all ? start + all / 2 : Math.min(Math.max(middle, start + size / 2), start + all - size / 2)
    const x = keep(view.x + view.w / 2, w, whole.x, whole.w), y = keep(view.y + view.h / 2, h, whole.y, whole.h)
    view = { x: x - w / 2, y: y - h / 2, w, h }
    svg.setAttribute('viewBox', [view.x, view.y, w, h].join(' '))
    const isFar = Math.min(w, h * 1.5) > near
    for (const node of [close, dots]) node.classList.toggle('fora-de-vista', isFar)
    totals.classList.toggle('fora-de-vista', !isFar)
    const all = w >= whole.w * 0.99 || h >= whole.h * 0.99
    back.hidden = all
    svg.classList.toggle('perto', !all)
    for (const [dot, size, text] of sized) {
      dot.setAttribute('r', size * unit)
      if (text) text.setAttribute('font-size', 12 * unit)
    }
  }
  /** Nearer or farther, keeping what is under the finger in place. */
  const zoom = (times, at) => {
    const box = svg.getBoundingClientRect()
    const fx = at ? (at.x - box.left) / box.width : 0.5, fy = at ? (at.y - box.top) / box.height : 0.5
    const before = unit
    const limit = Math.max(whole.w / svg.clientWidth, whole.h / svg.clientHeight)
    const after = Math.min(Math.max(unit * times, nearest / svg.clientWidth), limit)
    if (Math.abs(after - before) < before * 1e-6) return false
    const w = view.w * after / before, h = view.h * after / before
    view = { x: view.x + (view.w - w) * fx, y: view.y + (view.h - h) * fy, w, h }
    show()
    return true
  }
  const fit = (shape, least = 0) => {
    const { x, y, width, height } = shape
    const w = Math.max(width * 1.15, least), h = Math.max(height * 1.15, least)
    view = { x: x + width / 2 - w / 2, y: y + height / 2 - h / 2, w, h }
    show()
  }
  const pick = (place, from) => {
    for (const node of svg.querySelectorAll('.escolhido')) node.classList.remove('escolhido')
    from?.classList.add('escolhido')
    title.textContent = place ? `${place.name}: ${size(place)}` : ''
    why.hidden = !place || place.users.length > 0
    const found = (place?.users || []).map((user) => journey({ ...user, events: user.eventos }))
    list.replaceChildren(...found)
    if (found.length === 1) found[0].open = true
    if (place) title.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }
  const button = (node, label, action) => {
    for (const [name, value] of Object.entries({ tabindex: 0, role: 'button', 'aria-label': label })) node.setAttribute(name, value)
    node.append(el('title', {}, label))
    node.addEventListener('click', () => { if (!moved) action() })
    node.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); action() }
    })
    return node
  }
  const back = el('button', { hidden: true, on: { click: () => { view = whole; show(); pick(null) } } }, 'Ver o mundo todo')

  const counted = totalsOf ? placesOf(totalsOf) : new Map()
  const countries = group(users, (user) => countryCode(user.pais) || '')
  const nowhere = countries.get('')
  countries.delete('')
  for (const code of counted.keys()) if (!countries.has(code)) countries.set(code, [])
  const totalOf = (list = []) => list.reduce((all, { total }) => all + total, 0)
  for (const code of Object.keys(world)) if (!countries.has(code)) far.append(el('path', { d: world[code][0], class: 'estado' }))
  for (const place of [...countries].map(([code, those]) => ({ code, name: names.of(code), users: those, total: those.length || totalOf(counted.get(code)) })).sort((a, b) => b.total - a.total)) {
    const outline = own(world, place.code)
    if (!outline) { // Not even a tiny country is missing today; if one is, its journeys still open.
      (countries.without ??= []).push(place)
      continue
    }
    const label = `${place.name}: ${size(place)}`
    const kind = place.users.length ? 'ponto' : 'ponto sem-jornada'
    const shape = el('path', { d: outline[0], class: 'estado usado' })
    const open = () => { fit(mainland(shape, outline), 60); pick(place, shape) }
    far.append(button(shape, label, open))
    const dot = el('circle', { cx: outline[1], cy: outline[2], class: kind })
    const text = el('text', { x: outline[1], y: outline[2], 'text-anchor': 'middle', dy: '.35em' }, number.format(place.total))
    sized.push([dot, Math.min(20, 9 + 1.5 * Math.sqrt(place.total)), text])
    totals.prepend(button(el('g', { class: 'total' }, dot, text), label, open))
    load(place.code).then((country) => detail(place, country, outline)).catch(() => {
      // The country itself still opens its journeys.
      note.textContent = 'Não deu para carregar as cidades de alguns países. Recarregue a página para tentar de novo.'
    })
  }
  /** Without far islands, like Hawaii or the Azores: the largest piece of the outline. */
  function mainland(shape, [path]) {
    const probe = el('path', { d: path.slice(0, path.indexOf('Z') + 1) })
    shape.after(probe)
    const box = probe.getBBox()
    probe.remove()
    return box
  }
  function detail(place, country, outline) {
    const spots = group(place.users.map((user) => ({ user, spot: spotOf(user, place.code, country, outline) })), ({ spot }) => spot.key)
    const inState = group([...spots.values()].flat(), ({ spot }) => spot.state)
    // The places the totals know and no journey does.
    const empty = group((counted.get(place.code) || []).map((row) => ({ row, spot: spotOf(row, place.code, country, outline) }))
      .filter(({ spot }) => !spots.has(spot.key)), ({ spot }) => spot.key)
    const emptyState = group([...empty.values()].flat(), ({ spot }) => spot.state)
    for (const [key, [name, path]] of Object.entries(country.estados)) {
      const those = (inState.get(key) || []).map(({ user }) => user)
      const found = { name, users: those, total: those.length || totalOf(emptyState.get(key)?.map(({ row }) => row)) }
      const shape = el('path', { d: path, class: found.total ? 'estado usado' : 'estado vizinho' })
      close.append(found.total ? button(shape, `${name}: ${size(found)}`, () => { fit(mainland(shape, [path]), 30); pick(found, shape) }) : shape)
    }
    // The smaller ones on top, so none is hidden, and the ones that open something above the others.
    const all = [...[...empty.values()].map((those) => ({ spot: those[0].spot, users: [], total: totalOf(those.map(({ row }) => row)) })),
      ...[...spots.values()].map((those) => ({ spot: those[0].spot, users: those.map(({ user }) => user), total: those.length }))]
    for (const found of all.sort((a, b) => Boolean(a.users.length) - Boolean(b.users.length) || b.total - a.total)) {
      const { name, x, y, vague } = found.spot
      found.name = name
      const dot = el('circle', { cx: x, cy: y, class: !found.users.length ? 'ponto sem-jornada' : vague ? 'ponto vago' : 'ponto' })
      sized.push([dot, Math.min(18, 6 + 2 * Math.sqrt(found.total))])
      dots.append(button(dot, `${name}: ${size(found)}`, () => pick(found, dot)))
    }
    show()
  }

  // The wheel only holds the page while there is something to bring nearer or take away.
  svg.addEventListener('wheel', (event) => { if (zoom(Math.exp(Math.max(-60, Math.min(60, event.deltaY)) * 0.005), { x: event.clientX, y: event.clientY })) event.preventDefault() }, { passive: false })
  const fingers = new Map()
  svg.addEventListener('pointerdown', (event) => {
    if (!fingers.size) moved = false
    fingers.set(event.pointerId, { x: event.clientX, y: event.clientY, start: { x: event.clientX, y: event.clientY } })
  })
  svg.addEventListener('pointermove', (event) => {
    const finger = fingers.get(event.pointerId)
    if (!finger) return
    if (!moved && Math.hypot(event.clientX - finger.start.x, event.clientY - finger.start.y) < 6) return
    if (!moved) for (const id of fingers.keys()) svg.setPointerCapture(id)
    moved = true
    const middle = () => {
      const all = [...fingers.values()]
      return { x: all.reduce((sum, { x }) => sum + x, 0) / all.length, y: all.reduce((sum, { y }) => sum + y, 0) / all.length,
        apart: all.length > 1 ? Math.hypot(all[0].x - all[1].x, all[0].y - all[1].y) : 0 }
    }
    const before = middle()
    Object.assign(finger, { x: event.clientX, y: event.clientY })
    const after = middle()
    view = { ...view, x: view.x - (after.x - before.x) * unit, y: view.y - (after.y - before.y) * unit }
    if (before.apart && after.apart) zoom(before.apart / after.apart, after)
    show()
  })
  for (const name of ['pointerup', 'pointercancel']) svg.addEventListener(name, (event) => fingers.delete(event.pointerId))
  window.addEventListener('pointerup', (event) => fingers.delete(event.pointerId))

  svg.append(far, close, dots, totals)
  new ResizeObserver(show).observe(svg)
  const note = el('p', { class: 'nota', role: 'status' }, '')
  const loose = [...(countries.without || []), ...(nowhere ? [{ name: 'Sem lugar identificado', users: nowhere }] : [])]
  return [
    el('div', { class: 'mapa' }, svg, el('div', { class: 'zoom' }, back,
      el('button', { 'aria-label': 'Aproximar', on: { click: () => zoom(0.5) } }, '+'), el('button', { 'aria-label': 'Afastar', on: { click: () => zoom(2) } }, '−'))),
    note,
    loose.length ? el('div', { class: 'fora' }, el('span', { class: 'nota' }, 'Fora do mapa:'),
      ...loose.map((place) => el('button', { on: { click: () => pick(place) } }, `${place.name} (${number.format(place.users.length)})`))) : '',
    title, why, list,
    el('p', { class: 'nota' }, 'Mapa: IBGE, Natural Earth e GeoNames.')
  ]
}

/** mapped: { users, label }, from the journeys, or null before they arrive. totals: the regions of the Analytics, without filters. */
export function drawMap(mapped, totals) {
  if (!mapped) return card('Mapa', '', el('p', { class: 'nota' }, 'As jornadas deste app ainda não chegaram.'))
  const { users, label } = mapped
  const box = el('div', {}, el('p', { class: 'nota' }, users.length || totals ? 'Carregando o mapa…' : 'Ninguém no período.'))
  if (users.length || totals) {
    load('mundo').then((world) => box.replaceChildren(...build(users, world, totals)))
      .catch(() => box.replaceChildren(el('p', { class: 'nota' }, 'Não deu para carregar o mapa. Recarregue a página.')))
  }
  return card('Mapa', `${people(users.length)} com jornada. ${label}. Toque em um país aceso, em um estado ou em um ponto para ver as jornadas de lá. `
    + 'Aproxime com a roda do mouse, com dois dedos ou com o botão +. Cada aparelho fica no último lugar em que apareceu, e o ponto marca a cidade, não o endereço.'
    + (totals ? ' Os pontos vazados são lugares que o Analytics contou, mas sem jornada para abrir.' : ''), box)
}
