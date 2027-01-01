// The filters by use, by who pays and by how many sessions. The totals of the Analytics come already added up and cannot be split,
// so with a filter on, every view is added up here, from the journeys of each device. The same for every app.
import { datesName, daysBetween, el, fullDay } from '/metricas/comum.js'
import { countryCode } from '/metricas/jornadas.js'

const size = 864e5
const sales = ['purchase', 'in_app_purchase']
const platforms = { IOS: 'iOS', ANDROID: 'Android' }
export const free = 'Grátis'
export const active = ({ use, payer, sessions }) => Boolean(use || payer || sessions)
// How many sessions, in the whole copy: [least, most].
const visits = {
  1: ['Só 1', 1, 1], '2+': ['2 ou mais', 2], '3+': ['3 ou mais', 3], '4+': ['4 ou mais', 4], '5+': ['5 ou mais', 5], '10+': ['10 ou mais', 10]
}
const visited = ({ sessoes }, [, least, most = Infinity]) => sessoes >= least && sessoes <= most

// São Paulo has no daylight saving time.
const startOf = (day) => Date.parse(day + 'T00:00:00-03:00')
const dayOf = (at) => new Date(at - 3 * 36e5).toISOString().slice(0, 10)

/** How the device was used in an event: true with the accessory, false without, undefined when it does not say. */
function mode([, code, details], setup) {
  if (!setup?.usou.includes(code)) return undefined
  const value = details?.[setup.campo]
  return value === setup.com ? true : value === setup.sem ? false : undefined
}

/** Marks how many sessions each one had and who already used the accessory, in any day of the copy. */
export function mark(paths) {
  for (const user of paths?.data.usuarios || []) user.sessoes = user.eventos.filter(([, code]) => code === 'session_start').length
  const setup = paths?.data.acessorio
  if (setup) for (const user of paths.data.usuarios) user.comAcessorio = user.eventos.some((event) => event[1] === setup.conectou || mode(event, setup) === true)
  return paths
}

const former = 'Ex-'
const count = (list, keyOf) => {
  const found = new Map()
  for (const item of list) {
    const key = JSON.stringify(keyOf(item))
    found.set(key, (found.get(key) || 0) + 1)
  }
  return [...found].map(([key, total]) => [...JSON.parse(key), total]).sort((a, b) => b.at(-1) - a.at(-1))
}

/** The first and the last day of the daily copy, or null without it. */
export function copyDays(paths) {
  if (!paths) return null
  const { ate: to, usuarios: users } = paths.data
  return { from: users.reduce((day, { eventos: [[at]] }) => dayOf(at) < day ? dayOf(at) : day, to), to }
}

/** chosen: with [from] and [to], those days; without them, the last [range] of the copy.
 * [usage, paths, range, now], in the same shape the views already read, only with who passes the filters. */
export function applyFilters(paths, chosen, currency = 'BRL') {
  const { data, updated } = paths
  const { acessorio: setup } = data
  const end = startOf(chosen.to || data.ate) + size
  const range = chosen.from ? daysBetween(chosen.from, chosen.to) : chosen.range
  const start = end - range * size
  const everyone = data.usuarios.map((user) => ({ ...user, all: user.eventos, eventos: user.eventos.filter(([at]) => at >= start && at < end) }))
  const users = everyone.filter((user) => {
    if (!user.eventos.length || (chosen.sessions && !visited(user, visits[chosen.sessions]))) return false
    const modes = user.eventos.map((event) => mode(event, setup))
    if (chosen.use === 'com' && !modes.includes(true)) return false
    if (chosen.use === 'sem' && (modes.includes(true) || !modes.includes(false))) return false
    return !chosen.payer || (chosen.payer === free ? !user.tipos?.length : user.tipos?.includes(chosen.payer)
      || user.deixou?.some(([kind]) => former + kind === chosen.payer))
  })
  const did = (user, codes) => user.eventos.some(([, code]) => codes.includes(code))
  const connected = (user) => user.eventos.some((event) => mode(event, setup) === true)
  const days = Array.from({ length: range }, (_, i) => dayOf(start + i * size))
  const place = Object.fromEntries(days.map((day, i) => [day, i]))
  const zeros = () => Array(range).fill(0)
  const daily = { usuarios: zeros(), novos: zeros(), sessoes: zeros() }
  const events = {}, people = {}
  for (const user of users) {
    for (const i of new Set(user.eventos.map(([at]) => place[dayOf(at)]))) daily.usuarios[i]++
    for (const [at, code] of user.eventos) {
      const i = place[dayOf(at)]
      ;(events[code] ??= zeros())[i]++
      ;(people[code] ??= new Set()).add(user.id)
    }
  }
  for (const [name, code] of [['novos', 'first_open'], ['sessoes', 'session_start']]) daily[name] = [...(events[code] || zeros())]
  const sum = (list) => list.reduce((all, value) => all + value, 0)
  const code = (user) => countryCode(user.pais) || ''
  const used = setup ? users.filter((user) => user.eventos.some((event) => mode(event, setup) !== undefined)) : []
  const uses = setup ? users.flatMap((user) => user.eventos.filter(([, name]) => name === setup.uso).map((event) => mode(event, setup))).filter((how) => how !== undefined) : []
  const states = count(users, (user) => [code(user), user.estado || ''])
  const cities = count(users.filter((user) => user.cidade), (user) => [code(user), user.estado || '', user.cidade])
  const within = (test, [country, state]) => users.filter((user) => test(user) && code(user) === country && (user.estado || '') === state).length
  const label = !chosen.from ? `${range} dias até ${fullDay(data.ate)}` : datesName(chosen.from, chosen.to) + (chosen.to > data.ate ? `, com dados até ${fullDay(data.ate)}` : '')
  const usage = {
    rotulo: label, moeda: currency, dias: days, diario: daily, eventos: events, receita: null,
    periodos: { [range]: {
      agora: [users.length, people.first_open?.size || 0, sum(daily.sessoes)], antes: [0, 0, 0],
      eventos: Object.entries(events).map(([name, list]) => [name, sum(list), people[name].size]).sort((a, b) => b[1] - a[1]),
      plataformas: count(users, (user) => [platforms[user.plataforma] || user.plataforma || '']),
      versoes: count(users, (user) => [platforms[user.plataforma] || user.plataforma || '', user.versao || '']),
      paises: count(users, (user) => [code(user)]), testes: null
    } },
    regioes: { [range]: {
      estados: states.map((row) => [...row, within((user) => did(user, sales), row), ...(setup ? [within(connected, row)] : [])]),
      cidades: cities, linhas: [states.length, cities.length]
    } },
    ...(setup && { acessorio: {
      neste: setup.neste, conexoes: [setup.conectou, setup.desconectou],
      conectaram: users.filter((user) => user.all.some((event) => event[1] === setup.conectou || mode(event, setup) === true)).length,
      periodos: { [range]: {
        aparelhos: count(used, (user) => [platforms[user.plataforma] || user.plataforma])
          .map(([name, total]) => [name, total, used.filter((user) => connected(user) && (platforms[user.plataforma] || user.plataforma) === name).length]),
        usos: [uses.length, uses.filter(Boolean).length]
      } }
    } })
  }
  const kinds = [...(data.tipos || []), free]
  const payers = data.pagantes && { dias: range, periodos: { [range]: kinds.map((kind) => {
    const list = used.filter((user) => kind === free ? !user.tipos?.length : user.tipos?.includes(kind))
    return [kind, list.length, list.filter(connected).length]
  }) } }
  return {
    usage: { data: usage, updated }, range, now: end - 1,
    paths: { updated, data: {
      ...data, rotulo: label, pagantes: payers, usuarios: users,
      falhas: (data.falhas || []).filter(([at, , , , , , id]) => at >= start && at < end && (!(chosen.use || chosen.payer || chosen.sessions) || users.some((user) => user.id === id)))
    } }
  }
}

/** The filters. What the app does not have yet stays there, off. covered: whether the daily copy has any day of the period. */
export function drawFilters(paths, chosen, covered, change) {
  const data = paths?.data
  const copy = copyDays(paths)
  const from = copy && fullDay(copy.from), to = copy && fullDay(copy.to)
  const select = (field, label, options, all = 'Todos') => el('label', {}, label, el('select', {
    disabled: !covered || !options.length, title: !options.length ? 'Este app ainda não usa este filtro.' : covered ? null : 'Este período não dá para filtrar.',
    on: { change: (event) => change({ [field]: event.target.value }) }
  }, el('option', { value: '' }, all), ...options.map(([value, name]) => el('option', { value, selected: chosen[field] === value }, name))))
  return [
    el('div', { class: 'filtros', role: 'group', 'aria-label': 'Filtros' },
      select('use', 'Uso', data?.acessorio ? [['com', 'Com acessório'], ['sem', 'Só sem acessório']] : []),
      select('payer', 'Quem paga', data?.tipos?.length ? [...data.tipos, ...new Set(data.usuarios.flatMap(({ deixou = [] }) => deixou.map(([kind]) => former + kind))), free].map((kind) => [kind, kind]) : []),
      select('sessions', 'Sessões', data ? Object.entries(visits).map(([value, [name]]) => [value, name]) : [], 'Todas'),
      active(chosen) ? el('button', { on: { click: () => change({ use: '', payer: '', sessions: '' }) } }, 'Limpar filtros') : ''),
    data && !covered ? el('p', { class: 'nota', role: 'status' }, `Este período não dá para filtrar por uso, por quem paga nem por sessões: isso vem da cópia diária, que vai de ${from} a ${to}. Cada dia entra nela no dia seguinte.`) : '',
    active(chosen) ? el('p', { class: 'nota', role: 'status' }, `Com filtro, os números vêm da cópia diária, de ${from} `
      + `a ${to}: o dia de hoje ainda não está nela, e por isso podem diferir dos números sem filtro. Cada pessoa é uma instalação do app. `
      + 'Quem já pagou conta como pagante também no que fez antes.'
      + (chosen.sessions ? ' As sessões são as de todo esse tempo, não só as do período.' : '')) : ''
  ]
}
