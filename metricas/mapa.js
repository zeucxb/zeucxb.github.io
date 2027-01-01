// The world map of the regions. From far, one point for each country; near, its states and a point for each city. A click
// on any of them opens its journeys. The outlines and the cities come from scripts/mapa.py. The same for every app.
import { card, el, number } from '/metricas/comum.js'
import { countryCode, journey, summary } from '/metricas/jornadas.js'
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
/** How many have a journey to open, and how many only the Analytics saw. */
const size = ({ users, waiting = 0 }) => [users.length || !waiting ? `${people(users.length)} com jornada` : '',
  waiting ? `${users.length ? number.format(waiting) : people(waiting)} só no Analytics` : ''].filter(Boolean).join(' e ')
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
    return { key: 'c' + city.slice(0, 4), city: city[0], name: [city[0], inside !== city[0] || code === 'BR' ? inside : ''].filter(Boolean).join(', '), x: city[2], y: city[3], state: city[1] }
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
// Nearer than this, in units of the map for each pixel, the borders of the cities appear.
const fine = 0.9
// From here on, the states and the cities take the place of the countries.
const near = 2600

/** What the totals say of each country: [{ estado, cidade, total }], with the states that have no city. */
function placesOf({ estados: states, cidades: cities }) {
  const rows = cities.map(([code, estado, cidade, total]) => ({ code, estado, cidade, total }))
  const known = new Set(rows.map(({ code, estado }) => code + estado))
  return group([...rows, ...states.filter(([code, estado]) => !known.has(code + estado)).map(([code, estado, total]) => ({ code, estado, cidade: '', total }))]
    .filter(({ code }) => code), ({ code }) => code)
}

/** One { user, code, estado, cidade } for each place where the device was in the period, as the Analytics counts them. */
export function visits(user) {
  const first = user.eventos[0][0], last = user.eventos.at(-1)[0]
  const seen = (user.lugares || []).filter(([, , , from, to]) => from <= last && to >= first)
    .map(([pais, estado, cidade]) => ({ user, code: countryCode(pais) || '', estado, cidade }))
  const all = seen.length ? seen : [{ user, code: countryCode(user.pais) || '', estado: user.estado, cidade: user.cidade }]
  // An event without the city says nothing more when another one in the same state has it.
  return all.filter((one) => one.cidade || !all.some((other) => other !== one && other.code === one.code && (one.estado ? other.estado === one.estado && other.cidade : other.estado)))
}
/** Of the devices of a place, the ones with fewer journeys there than the Analytics counts: [[device, how many are missing]]. */
export function missing(devices, users) {
  const have = new Map()
  for (const { codigo: code } of users) have.set(code, (have.get(code) || 0) + 1)
  return devices.map((device) => {
    const known = Math.min(device.people, have.get(device.codigo) || 0)
    // The same model in two cities of the place: each journey covers only one.
    have.set(device.codigo, (have.get(device.codigo) || 0) - known)
    return [device, device.people - known]
  }).filter(([, left]) => left > 0)
}
const unique = (list) => [...new Set(list.map(({ user }) => user))]
const sum = (list = []) => list.reduce((all, { total }) => all + total, 0)

/** From a file with the borders of a state: the outline of each city, all of them together, and the border of the state. */
function outlines({ linhas: lines, cidades: cities }) {
  const points = lines.map((line) => {
    let x = 0, y = 0
    return Array.from({ length: line.length / 2 }, (_, i) => [x += line[2 * i], y += line[2 * i + 1]])
  })
  const uses = lines.map(() => 0)
  const path = (list) => 'M' + list.map(([x, y]) => `${x / 100} ${y / 100}`).join('L')
  const all = cities.map(([name, x, y, rings]) => {
    let left = Infinity, right = -Infinity
    const d = rings.map((ring) => path(ring.flatMap((id) => {
      const line = id < 0 ? ~id : id
      uses[line]++
      for (const [at] of points[line]) { left = Math.min(left, at); right = Math.max(right, at) }
      return id < 0 ? points[line].toReversed() : points[line]
    })) + 'Z').join('')
    return { name, x, y, d, width: (right - left) / 100 }
  })
  return { cities: all, whole: all.map(({ d }) => d).join(''), border: points.filter((_, i) => uses[i] === 1).map(path).join('') }
}

function build(users, world, totalsOf) {
  const list = el('div', { class: 'jornadas' })
  const title = el('h3', { role: 'status' }, '')
  const old = el('span', { hidden: true }, ' O Analytics apaga esse detalhe depois de alguns meses: os mais antigos só entram no número.')
  const why = el('p', { class: 'nota', hidden: true }, 'Os de borda amarela ainda não têm jornada. Deles, o Analytics só conta o que cada modelo de aparelho fez em cada cidade, sem dizer quem é quem: dois iguais ficam somados, e no mesmo minuto a ordem pode não ser a real. '
    + 'O dia de hoje chega na cópia de amanhã e aí fica verde. O uso de antes de a cópia diária ser ligada continua amarelo.', old)
  const svg = el('svg', { role: 'group', 'aria-label': 'Mapa-múndi' })
  const far = el('g'), close = el('g', { class: 'perto-de' }), dots = el('g'), totals = el('g'), labels = el('g', { class: 'nomes' })
  const sized = [], without = [], details = []
  let joined = 0, closeMarks = []
  const states = []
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
    const all = unit >= Math.max(whole.w / width, whole.h / height) * 0.99
    back.hidden = all
    svg.classList.toggle('perto', !all)
    if (!isFar && Math.abs(joined / unit - 1) > 0.02) join()
    for (const [dot, size, text, x, aside] of isFar ? sized : closeMarks) {
      dot.setAttribute('r', size * unit)
      dot.setAttribute('cx', x + aside * unit)
      text.setAttribute('x', x + aside * unit)
      text.setAttribute('font-size', 12 * unit)
    }
    showCities(!isFar && unit < fine)
  }
  /** The cities of the states in sight, with the name of each one where it fits. */
  function showCities(isFine) {
    const shown = []
    for (const state of states) {
      const { shape } = state
      if (isFine) state.box ??= shape.getBBox()
      const { x, y, width, height } = state.box || {}
      const inSight = isFine && x < view.x + view.w && x + width > view.x && y < view.y + view.h && y + height > view.y
      if (inSight && !state.asked) {
        state.asked = true
        load(state.file).then((file) => { drawCities(state, outlines(file)); show() }).catch(() => { state.asked = false })
      }
      if (!state.near) continue
      state.near.classList.toggle('fora-de-vista', !inSight)
      shape.classList.toggle('fora-de-vista', inSight)
      if (!inSight) continue
      for (const city of state.cities) {
        if (city.x < view.x || city.x > view.x + view.w || city.y < view.y || city.y > view.y + view.h) continue
        if (city.width < (city.name.length * 6 + 6) * unit) continue
        shown.push(el('text', { x: city.x, y: city.y + (city.used ? 21 * unit : 0), 'font-size': 11 * unit, 'text-anchor': 'middle', dy: '.35em' }, city.name))
      }
    }
    labels.replaceChildren(...shown)
  }
  function drawCities(state, { cities, whole, border }) {
    const area = el('path', { d: whole, class: state.lit ? 'estado usado' : 'estado vizinho' })
    const label = `${state.name}: ${size(state.found)}`
    state.cities = cities
    state.near = el('g', {}, state.lit ? button(area, label, () => pick(state.found, area)) : area)
    for (const found of state.spots) {
      const city = cities.find(({ name }) => name === found.spot.city)
      if (!city) continue
      city.used = true
      const node = el('path', { d: city.d, class: 'estado usado cidade' })
      state.near.append(button(node, `${found.name}: ${size(found)}`, () => pick(found, node, true)))
    }
    state.near.append(el('path', { d: border, class: 'divisa' }))
    close.append(state.near)
  }
  /** The cities that would cover each other at this distance become one dot, with the sum. They part as one gets nearer. */
  function join() {
    joined = unit
    closeMarks = []
    const groups = []
    for (const spot of details) {
      const close = groups.find(([{ spot: { x, y } }]) => Math.hypot(x - spot.spot.x, y - spot.spot.y) < 32 * unit)
      if (close) close.push(spot)
      else groups.push([spot])
    }
    dots.replaceChildren(...groups.reverse().map((those) => {
      const [{ spot, name }] = those
      const found = those.length === 1 ? those[0] : {
        name: `${name} e mais ${those.length - 1} ${those.length === 2 ? 'lugar' : 'lugares'} perto`,
        users: [...new Set(those.flatMap(({ users }) => users))], waiting: those.reduce((all, { waiting }) => all + waiting, 0),
        devices: those.flatMap(({ devices }) => devices)
      }
      const mark = el('g', { class: 'total' }, ...marks(found, spot.x, spot.y, those.every((one) => one.spot.vague), closeMarks))
      return button(mark, `${found.name}: ${size(found)}`, () => {
        pick(found, mark, those.length === 1)
        if (those.length === 1) return
        const xs = those.map((one) => one.spot.x), ys = those.map((one) => one.spot.y)
        const x = Math.min(...xs), y = Math.min(...ys), width = Math.max(...xs) - x, height = Math.max(...ys) - y
        // Always nearer than before, with room around for the dots.
        const w = Math.min(Math.max(width, height * svg.clientWidth / svg.clientHeight) * 1.6, view.w / 2)
        view = { x: x + width / 2 - w / 2, y: y + height / 2 - w * view.h / view.w / 2, w, h: w * view.h / view.w }
        show()
      })
    }))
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
  /** A country can have hundreds: the rest comes when asked for. */
  const fill = (all) => {
    const more = all.length > 50 ? el('button', { on: { click: () => { more.remove(); list.append(...all.slice(50)) } } }, `Ver mais ${number.format(all.length - 50)}`) : ''
    list.replaceChildren(...all.slice(0, 50), more)
  }
  /** open: on the full screen, straight to the journeys. Countries and states only say how many, to not cover the map. */
  const pick = (place, from, open) => {
    for (const node of svg.querySelectorAll('.escolhido')) node.classList.remove('escolhido')
    from?.classList.add('escolhido')
    title.textContent = place ? `${place.name}: ${size(place)}` : ''
    why.hidden = !place?.waiting
    const found = (place?.users || []).map((user) => journey({ ...user, events: user.eventos }))
    const rest = place?.waiting ? missing(place.devices || [], place.users).map(([device, left]) => summary(device, left, device.people)) : []
    old.hidden = !place || rest.length >= place.waiting
    fill([...found, ...rest])
    if (found.length + rest.length === 1) list.firstElementChild.open = true
    see.hidden = !list.childElementCount
    see.textContent = found.length ? 'Ver jornadas' : 'Ver aparelhos'
    if (!place) return hide()
    sheet.classList.remove('vazia')
    sheet.scrollTop = 0
    if (!isFull()) title.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    else if (open && list.childElementCount) lift()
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
  const totalOf = new Map(totalsOf?.paises)
  const devicesIn = group(totalsOf?.aparelhos || [], ({ lugar: [code] }) => code)
  const countries = group(users.flatMap(visits), ({ code }) => code)
  const nowhere = countries.get('')
  countries.delete('')
  for (const code of counted.keys()) if (!countries.has(code)) countries.set(code, [])
  for (const code of Object.keys(world)) if (!countries.has(code)) far.append(el('path', { d: world[code][0], class: 'estado' }))
  /** The green dot of the journeys and, beside it, the yellow one of what still has none, each with how many it stands for. */
  const marks = ({ users: those, waiting }, x, y, vague, into = sized) => {
    const radius = (total) => Math.min(20, 8 + 1.5 * Math.sqrt(total) + 2 * (String(total).length - 1))
    const shown = [[those.length, vague ? 'ponto vago' : 'ponto'], [waiting, 'ponto espera']].filter(([total]) => total)
    let edge = 0
    return shown.flatMap(([total, kind], i) => {
      const r = radius(total), dx = i ? edge + r - 2 : 0
      edge = dx + r
      const dot = el('circle', { cy: y, class: kind })
      const text = el('text', { y, 'text-anchor': 'middle', dy: '.35em' }, number.format(total))
      into.push([dot, r, text, x, dx])
      return [dot, text]
    })
  }
  const places = [...countries].map(([code, those]) => {
    const list = unique(those)
    return { code, name: names.of(code), those, users: list, devices: devicesIn.get(code) || [], waiting: Math.max(0, (totalOf.get(code) ?? sum(counted.get(code))) - list.length) }
  })
  for (const place of places.sort((a, b) => b.users.length + b.waiting - a.users.length - a.waiting)) {
    const outline = own(world, place.code)
    if (!outline) { // Not even a tiny country is missing today; if one is, its journeys still open.
      without.push(place)
      continue
    }
    const label = `${place.name}: ${size(place)}`
    const shape = el('path', { d: outline[0], class: 'estado usado' })
    const open = () => { fit(mainland(shape, outline), 60); pick(place, shape) }
    far.append(button(shape, label, open))
    totals.append(button(el('g', { class: 'total' }, ...marks(place, outline[1], outline[2])), label, open))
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
    const at = (one) => spotOf({ estado: one.estado, cidade: one.cidade }, place.code, country, outline)
    const seen = place.those.map((one) => ({ ...one, spot: at(one) }))
    const rows = (counted.get(place.code) || []).map((row) => ({ ...row, spot: at(row) }))
    const stateRows = (totalsOf?.estados || []).filter(([code, estado]) => code === place.code && estado)
      .map(([, estado, total]) => ({ estado, total, state: at({ estado }).state }))
    const bySpot = group(seen, ({ spot }) => spot.key), byState = group(seen, ({ spot }) => spot.state)
    const devices = place.devices.map((device) => ({ device, spot: at({ estado: device.lugar[1], cidade: device.lugar[2] }) }))
    const devicesOf = (test) => devices.filter(({ spot }) => test(spot)).map(({ device }) => device)
    const rowsBySpot = group(rows, ({ spot }) => spot.key)
    const spots = [...new Set([...bySpot.keys(), ...rowsBySpot.keys()])].map((key) => {
      const those = bySpot.get(key) || [], counts = rowsBySpot.get(key) || []
      const spot = (those[0] || counts[0]).spot
      // Without the city, whoever is already in another city of the state is not missing.
      const known = spot.vague && spot.state ? unique(byState.get(spot.state) || []) : unique(those)
      return { spot, name: spot.name, users: unique(those), devices: devicesOf((one) => one.key === key), waiting: Math.max(0, sum(counts) - known.length) }
    }).filter((found) => found.users.length || found.waiting)
    for (const [key, [name, path]] of Object.entries(country.estados)) {
      const counts = stateRows.filter(({ state }) => state === key)
      // A city can be drawn in another state than the one the Analytics says, like Quezon City and Manila.
      const named = (estado) => counts.some((row) => row.estado === estado)
      const those = unique(seen.filter((one) => one.spot.state === key || named(one.estado)))
      const waiting = counts.length ? Math.max(0, sum(counts) - those.length)
        : spots.filter(({ spot }) => spot.state === key).reduce((all, found) => all + found.waiting, 0)
      const found = { name, users: those, waiting, devices: devices.filter(({ device, spot }) => spot.state === key || named(device.lugar[1])).map(({ device }) => device) }
      const lit = those.length || waiting || counts.length
      const shape = el('path', { d: path, class: lit ? 'estado usado' : 'estado vizinho' })
      close.append(lit ? button(shape, `${name}: ${size(found)}`, () => { fit(mainland(shape, [path]), 30); pick(found, shape) }) : shape)
      if (country.divisas) states.push({ file: `${place.code}-${key}`, name, found, lit, shape, spots: spots.filter(({ spot }) => spot.state === key && spot.city) })
    }
    // The larger first: they give the name when dots join.
    details.push(...spots)
    details.sort((a, b) => b.users.length + b.waiting - a.users.length - a.waiting)
    joined = 0
    show()
  }

  // The wheel only holds the page while there is something to bring nearer or take away.
  svg.addEventListener('wheel', (event) => { if (zoom(Math.exp(Math.max(-60, Math.min(60, event.deltaY)) * (event.ctrlKey ? 0.02 : 0.005)), { x: event.clientX, y: event.clientY })) event.preventDefault() }, { passive: false })
  // Two fingers are always for the map, even while one still scrolls the page.
  for (const name of ['touchstart', 'touchmove']) svg.addEventListener(name, (event) => { if (event.touches.length > 1) event.preventDefault() }, { passive: false })
  const fingers = new Map()
  // Safari on the Mac tells the pinch of the trackpad in its own way.
  let scale = 1
  svg.addEventListener('gesturestart', (event) => { event.preventDefault(); scale = 1 })
  svg.addEventListener('gesturechange', (event) => {
    event.preventDefault()
    if (!fingers.size) zoom(scale / event.scale, { x: event.clientX, y: event.clientY })
    scale = event.scale
  })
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

  svg.append(far, close, labels, dots, totals)
  // In another size, the same place at the same distance.
  new ResizeObserver(() => {
    const { clientWidth: width, clientHeight: height } = svg
    if (back.hidden) view = whole
    else view = { x: view.x + (view.w - unit * width) / 2, y: view.y + (view.h - unit * height) / 2, w: unit * width, h: unit * height }
    show()
  }).observe(svg)
  const note = el('p', { class: 'nota', role: 'status' }, '')
  const loose = [...without, ...(nowhere ? [{ name: 'Sem lugar identificado', users: unique(nowhere) }] : [])]
  // Not the full screen of the browser, which the iPhone does not have: the map covers the page, and the journeys of a place
  // cover the map, which stays as it was underneath. The back button closes one at a time.
  const isFull = () => screen.classList.contains('cheia')
  const isOpen = () => sheet.classList.contains('aberta')
  const step = () => history.pushState({ mapa: true }, '')
  const lift = () => {
    if (isOpen()) return
    sheet.classList.add('aberta')
    step()
    shut.focus({ preventScroll: true })
  }
  /** back: false when it was the back button that asked. */
  const hide = (back = true) => {
    sheet.classList.add('vazia')
    if (!isOpen()) return
    sheet.classList.remove('aberta')
    if (!back) return
    skip++
    history.back()
  }
  let skip = 0
  const returned = () => {
    if (skip) skip--
    else if (isOpen()) hide(false)
    else leave()
  }
  const leave = () => {
    screen.classList.remove('cheia')
    sheet.classList.remove('aberta')
    document.documentElement.classList.remove('com-mapa-cheio')
    expand.textContent = 'Tela cheia'
    window.removeEventListener('popstate', returned)
    window.removeEventListener('keydown', escape)
    screen.scrollIntoView({ block: 'nearest' })
  }
  const exit = () => {
    const steps = isOpen() ? 2 : 1
    leave()
    history.go(-steps)
  }
  const escape = (event) => { if (event.key === 'Escape') isOpen() ? hide() : exit() }
  const expand = el('button', { on: { click: () => {
    if (isFull()) return exit()
    const fromFar = back.hidden
    skip = 0
    screen.classList.add('cheia')
    document.documentElement.classList.add('com-mapa-cheio')
    expand.textContent = 'Reduzir'
    step()
    window.addEventListener('popstate', returned)
    window.addEventListener('keydown', escape)
    // On a phone upright, the whole world would still be small: starts with the height full, at whoever has more use.
    const { clientWidth: width, clientHeight: height } = svg, most = own(world, places[0]?.code)
    if (fromFar && most && height > width) {
      unit = whole.h / height
      view = { x: most[1] - unit * width / 2, y: whole.y, w: unit * width, h: whole.h }
      show()
    }
  } } }, 'Tela cheia')
  const see = el('button', { class: 'ver', on: { click: () => lift() } }, 'Ver jornadas')
  const shut = el('button', { 'aria-label': 'Fechar jornadas', on: { click: () => hide() } }, '×')
  const sheet = el('section', { class: 'lugar vazia', 'aria-label': 'Jornadas do lugar' }, el('div', { class: 'lugar-topo' }, title, see, shut), why, list)
  const screen = el('div', { class: 'tela' },
    el('p', { class: 'cores' }, el('span', { class: 'verde' }, `Com jornada (${number.format(users.length)})`),
      totalsOf ? el('span', { class: 'amarela' }, `Só no Analytics, com um resumo por aparelho (${number.format(places.reduce((all, { waiting }) => all + waiting, 0))})`) : ''),
    el('div', { class: 'mapa' }, svg, el('div', { class: 'zoom' }, back, expand,
      el('button', { 'aria-label': 'Aproximar', on: { click: () => zoom(0.5) } }, '+'), el('button', { 'aria-label': 'Afastar', on: { click: () => zoom(2) } }, '−'))),
    note,
    loose.length ? el('div', { class: 'fora' }, el('span', { class: 'nota' }, 'Fora do mapa:'),
      ...loose.map((place) => el('button', { on: { click: () => pick(place) } }, `${place.name} (${number.format(place.users.length)})`))) : '',
    sheet,
    el('p', { class: 'nota fonte' }, 'Mapa: IBGE, Natural Earth e GeoNames.'))
  return screen
}

/** mapped: { users, label }, from the journeys, or null before they arrive. totals: the regions of the Analytics, without filters. */
export function drawMap(mapped, totals) {
  if (!mapped) return card('Mapa', '', el('p', { class: 'nota' }, 'As jornadas deste app ainda não chegaram.'))
  const { users, label } = mapped
  const box = el('div', {}, el('p', { class: 'nota' }, users.length || totals ? 'Carregando o mapa…' : 'Ninguém no período.'))
  if (users.length || totals) {
    load('mundo').then((world) => box.replaceChildren(build(users, world, totals)))
      .catch(() => box.replaceChildren(el('p', { class: 'nota' }, 'Não deu para carregar o mapa. Recarregue a página.')))
  }
  return card('Mapa', `${label}. Toque em um país aceso, em um estado ou em um ponto para ver as jornadas de lá. `
    + 'Aproxime com a roda do mouse, com dois dedos ou com o botão +. O número é de aparelhos, e quem usou em dois lugares aparece nos dois. O ponto marca a cidade, não o endereço. '
    + 'De perto, no Brasil, aparecem as divisas dos municípios.'
    + (totals ? '' : ' Com filtro, só entram as jornadas.'), box)
}
