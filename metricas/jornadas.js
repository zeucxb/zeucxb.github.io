// What each anonymous user did, in order. Copied from the daily Analytics export by the
// private repository of Piano Cascade. Names and details come from outside: only as text.
import { bars, card, el, number, tile } from '/metricas/comum.js'
import { eventName } from '/metricas/uso.js'

const zone = { timeZone: 'America/Sao_Paulo' }
const dayOf = new Intl.DateTimeFormat('pt-BR', { ...zone, weekday: 'short', day: '2-digit', month: '2-digit' })
const hourOf = new Intl.DateTimeFormat('pt-BR', { ...zone, hour: '2-digit', minute: '2-digit', second: '2-digit' })
const momentOf = new Intl.DateTimeFormat('pt-BR', { ...zone, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
const systems = { IOS: 'iPhone ou iPad', ANDROID: 'Android' }
const offers = ['full_version_offer_shown', 'remove_ads_offer_shown']
const starts = ['full_version_purchase_started', 'remove_ads_purchase_started']
const sales = ['purchase', 'in_app_purchase']
// These happen by themselves, so they do not tell where someone stopped.
const automatic = ['session_start', 'screen_view', 'app_remove', 'app_update', 'os_update', 'app_clear_data', 'first_open', 'firebase_campaign',
  'ad_query', 'ad_impression', 'ad_load_failed', 'ad_reward', 'notification_receive', 'notification_dismiss']
const page = 30
const chosen = { filter: 'todos', shown: page }

const did = (user, codes) => user.events.some(([, code]) => codes.includes(code))
const filters = {
  todos: ['Todos', () => true],
  oferta: ['Viram a oferta e não compraram', (user) => did(user, offers) && !did(user, sales)],
  desistiu: ['Começaram a compra e não terminaram', (user) => did(user, starts) && !did(user, sales)],
  comprou: ['Compraram', (user) => did(user, sales)],
  novos: ['Abriram pela primeira vez', (user) => did(user, ['first_open'])],
  removeu: ['Desinstalaram (Android)', (user) => did(user, ['app_remove'])]
}

let countryCodes
/** The export brings the country in English. */
function country(name) {
  if (!name) return 'País não identificado'
  if (!countryCodes) {
    const english = new Intl.DisplayNames('en', { type: 'region', fallback: 'none' })
    const letters = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ']
    countryCodes = new Map(letters.flatMap((a) => letters.map((b) => [english.of(a + b), a + b])))
  }
  const code = countryCodes.get(name)
  return code ? new Intl.DisplayNames('pt-BR', { type: 'region' }).of(code) : name
}

/** The same event many times in a row becomes one line. */
export function steps(events) {
  const list = []
  for (const [at, code, details = {}] of events) {
    const last = list.at(-1)
    const key = code + JSON.stringify(details)
    if (last?.key === key && dayOf.format(last.at) === dayOf.format(at)) last.times++
    else list.push({ at, code, details, key, times: 1 })
  }
  return list
}

export const stoppedAt = (events) => (events.findLast(([, code]) => !automatic.includes(code)) || events.at(-1))[1]

function line(events) {
  const days = new Map()
  for (const step of steps(events)) {
    const day = dayOf.format(step.at)
    days.set(day, [...(days.get(day) || []), step])
  }
  return [...days].map(([day, list]) => el('section', {}, el('h3', {}, day), el('ol', { class: 'linha' }, ...list.map((step) => {
    const details = Object.entries(step.details).map(([name, value]) => `${name}: ${value}`).join(' · ')
    return el('li', { class: step.code === 'session_start' ? 'abriu' : sales.includes(step.code) ? 'comprou' : false },
      el('time', {}, hourOf.format(step.at)),
      el('div', {}, eventName(step.code), step.times > 1 ? ` (${number.format(step.times)} vezes)` : '', details ? el('small', {}, details) : ''))
  }))))
}

function journey(user) {
  const last = user.events.at(-1)[0]
  const box = el('details', { class: 'jornada' }, el('summary', {},
    el('b', {}, [user.aparelho, systems[user.plataforma] || user.plataforma].filter(Boolean)[0] || 'Aparelho não identificado'),
    el('span', {}, [country(user.pais), user.versao && 'versão ' + user.versao, 'código ' + user.id.slice(0, 6)].filter(Boolean).join(' · ')),
    el('span', {}, `Visto em ${momentOf.format(last)} · parou em: ${eventName(stoppedAt(user.events))}`)))
  // Drawn only when opened: there can be thousands of lines.
  box.addEventListener('toggle', () => {
    if (box.open && box.children.length === 1) box.append(...line(user.events))
  })
  return box
}

export function drawJourneys(saved, range, now = Date.now()) {
  if (!saved) {
    return [card('Jornadas', '', el('p', { class: 'nota' }, 'As jornadas deste app ainda não chegaram. '
      + 'O Google Analytics manda os eventos uma vez por dia, a partir do dia em que a exportação foi ligada.'))]
  }
  const { data, updated } = saved
  const users = data.usuarios.map((user) => ({ ...user, events: user.eventos.filter(([at]) => now - at < range * 864e5) }))
    .filter((user) => user.events.length)
  const count = (test) => users.filter(test).length
  const stops = new Map()
  for (const user of users) {
    const name = eventName(stoppedAt(user.events))
    stops.set(name, (stops.get(name) || 0) + 1)
  }
  const list = el('div', { class: 'jornadas' })
  const more = el('button', { on: { click: () => { chosen.shown += page; fill() } } }, 'Ver mais')
  const result = el('p', { class: 'nota', role: 'status' })
  const fill = () => {
    const found = users.filter(filters[chosen.filter][1])
    result.textContent = `${number.format(found.length)} de ${number.format(users.length)} usuários. Toque em um para ver a linha do tempo.`
    list.replaceChildren(...found.slice(0, chosen.shown).map(journey))
    more.hidden = found.length <= chosen.shown
  }
  const picker = el('select', { 'aria-label': 'Quem mostrar', on: { change: (event) => { chosen.filter = event.target.value; chosen.shown = page; fill() } } },
    ...Object.entries(filters).map(([code, [name]]) => el('option', { value: code, selected: code === chosen.filter }, name)))
  chosen.shown = page
  fill()
  const late = now - Date.parse(data.ate + 'T00:00:00-03:00') > 4 * 864e5
  return [
    late ? el('p', { class: 'alerta', role: 'status' }, 'O Google Analytics não manda dias novos há algum tempo. Confira a exportação para o BigQuery.') : '',
    el('section', { class: 'numeros', 'aria-label': `Últimos ${range} dias` },
      tile('Usuários', users.length), tile('Viram a oferta', count((user) => did(user, offers))),
      tile('Começaram a compra', count((user) => did(user, starts))), tile('Compraram', count((user) => did(user, sales)))),
    card('Onde pararam', 'A última coisa que cada usuário fez no período',
      bars([...stops].sort((a, b) => b[1] - a[1]).slice(0, 10))),
    el('section', { class: 'cartao' }, el('div', { class: 'titulo' }, el('h2', {}, 'Linha do tempo por usuário'), picker), result, list, more),
    el('p', { class: 'nota' }, `Dados até ${data.ate.split('-').reverse().join('/')}, copiados em ${momentOf.format(updated)}. O dia de hoje só aparece amanhã, `
      + 'e o histórico guarda até 60 dias. Um usuário é uma instalação do app, sem nome nem e-mail: quem reinstala conta de novo. '
      + `Testes fora daqui: ${number.format(data.testes)}.`
      + (data.cortados ? ` Os ${number.format(data.cortados)} usuários vistos há mais tempo não couberam na cópia.` : ''))
  ]
}
