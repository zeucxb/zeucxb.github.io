// What each anonymous user did, in order. Copied from the daily Analytics export by the
// private repository of Piano Cascade. Names and details come from outside: only as text.
import { bars, card, dayIn, el, fullDay, isToday, number, periodName, sourceNames, table, tile } from '/metricas/comum.js'
import { lastDays } from '/metricas/links.js'
import { stateName, within } from '/metricas/regioes.js'
import { eventName, todayNote } from '/metricas/uso.js'

const zone = { timeZone: 'America/Sao_Paulo' }
const dayOf = new Intl.DateTimeFormat('pt-BR', { ...zone, weekday: 'short', day: '2-digit', month: '2-digit' })
const hourOf = new Intl.DateTimeFormat('pt-BR', { ...zone, hour: '2-digit', minute: '2-digit', second: '2-digit' })
const minuteOf = new Intl.DateTimeFormat('pt-BR', { ...zone, hour: '2-digit', minute: '2-digit' })
const dateOf = new Intl.DateTimeFormat('pt-BR', { ...zone, day: '2-digit', month: '2-digit' })
const momentOf = new Intl.DateTimeFormat('pt-BR', { ...zone, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
const systems = { IOS: 'iPhone ou iPad', ANDROID: 'Android' }
const offers = ['full_version_offer_shown', 'remove_ads_offer_shown']
const starts = ['full_version_purchase_started', 'remove_ads_purchase_started']
const sales = ['purchase', 'in_app_purchase']
const crashes = ['crash_fatal', 'crash_anr', 'app_exception']
// What it means to have used each app, until the purchase.
const uses = {
  'piano-cascade': [['Tocaram uma música', ['song_started', 'sheet_mode_opened', 'game_finished']],
    ['Chegaram ao fim de uma', ['game_finished', 'sheet_mode_finished']]],
  calculadora: [['Fizeram uma simulação', ['simulate', 'simulate_investment']]]
}
// These happen by themselves, so they do not tell where someone stopped.
const automatic = ['session_start', 'screen_view', 'app_remove', 'app_update', 'os_update', 'app_clear_data', 'first_open', 'firebase_campaign',
  'crash_non_fatal', 'screen_slow', 'ad_query', 'ad_impression', 'ad_load_failed', 'ad_reward', 'notification_receive', 'notification_dismiss']
const page = 30
const chosen = { filter: 'todos', shown: page }

const did = (user, codes) => user.events.some(([, code]) => codes.includes(code))
const filters = {
  todos: ['Todos', () => true],
  oferta: ['Viram a oferta e não compraram', (user) => did(user, offers) && !did(user, sales)],
  desistiu: ['Começaram a compra e não terminaram', (user) => did(user, starts) && !did(user, sales)],
  comprou: ['Compraram', (user) => did(user, sales)],
  novos: ['Abriram pela primeira vez', (user) => did(user, ['first_open'])],
  falhou: ['Tiveram falha', (user) => did(user, crashes)],
  lenta: ['Tiveram tela lenta', (user) => did(user, ['screen_slow'])],
  removeu: ['Desinstalaram (Android)', (user) => did(user, ['app_remove'])]
}

let countryCodes
/** The export brings the country in English. */
export function countryCode(name) {
  if (!countryCodes) {
    const english = new Intl.DisplayNames('en', { type: 'region', fallback: 'none' })
    const letters = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ']
    countryCodes = new Map(letters.flatMap((a) => letters.map((b) => [english.of(a + b), a + b])))
  }
  return countryCodes.get(name)
}

function country(name) {
  if (!name) return 'País não identificado'
  const code = countryCode(name)
  return code ? new Intl.DisplayNames('pt-BR', { type: 'region' }).of(code) : name
}

/** Where the installation came from. Only Google Play tells it person by person. */
export function channel({ origem: [source, medium, campaign] = [], plataforma }) {
  if (!source || source === '(direct)' || source === '(not set)') {
    return plataforma === 'IOS' ? 'App Store, que não informa a origem' : 'Sem origem informada'
  }
  if (source === 'google-play') return 'Google Play, pela própria loja'
  const name = Object.hasOwn(sourceNames, source) ? sourceNames[source] : source
  return name + (campaign && !campaign.startsWith('(') ? ' · ' + campaign : '') + (medium === 'cpc' ? ' (anúncio)' : '')
}

/** Of who arrived in the period, how many did each thing, in any order. */
function funnel(app, users, days, range, now) {
  const fresh = users.filter((user) => did(user, ['first_open']))
  const steps = [...(uses[app] || []), ['Viram a oferta', offers], ['Começaram a compra', starts], ['Compraram', sales]]
  const percent = (count) => fresh.length ? ` (${Math.round(count / fresh.length * 100)}%)` : ''
  const clicks = lastDays(days, range, now).reduce((all, { values }) => all + values[1], 0)
  return card('Funil de quem chegou no período', 'Quantos usuários novos fizeram cada coisa, em qualquer ordem. '
    + 'As pessoas no link não são as mesmas: muitos não instalam, e outros chegam direto pela loja.',
  bars([['Pessoas no link da loja', clicks], ['Abriram o app pela primeira vez', fresh.length], ...steps.map(([name, codes]) => {
    const count = fresh.filter((user) => did(user, codes)).length
    return [name + percent(count), count]
  })]))
}

function channels(app, users) {
  const found = new Map()
  for (const user of users) found.set(channel(user), [...(found.get(channel(user)) || []), user])
  const steps = [...(uses[app] || []).slice(0, 1), ['Viram a oferta', offers], ['Compraram', sales]]
  return card('De onde vieram', 'O canal da instalação. No iPhone, a Apple só mostra totais, no App Store Connect.',
    el('div', { class: 'eventos' }, table(['Canal', 'Usuários', ...steps.map(([name]) => name)], [...found].sort((a, b) => b[1].length - a[1].length)
      .map(([name, list]) => [name, list.length, ...steps.map(([, codes]) => list.filter((user) => did(user, codes)).length)]))))
}

/** Every failure, also those that cannot be tied to one user. */
function failures(rows, known) {
  const found = new Map()
  for (const [, code, title, where, platform, version, id] of rows) {
    const key = JSON.stringify([code, title, where])
    const row = found.get(key) || { code, title, where, times: 0, users: new Set(), versions: new Set() }
    row.times++
    if (id && known.has(id)) row.users.add(id)
    row.versions.add([systems[platform] || platform, version].filter(Boolean).join(' '))
    found.set(key, row)
  }
  return card('Falhas', 'Do Crashlytics. "Com jornada" são os usuários que dá para achar na lista abaixo.', rows.length
    ? el('div', { class: 'eventos' }, table(['Falha', 'Vezes', 'Com jornada', 'Versões'], [...found.values()].sort((a, b) => b.times - a.times).slice(0, 15)
      .map((row) => [el('span', {}, row.title || 'Sem título', el('small', {}, [eventName(row.code), row.where].filter(Boolean).join(' · '))),
        row.times, row.users.size, [...row.versions].join(', ')])))
    : el('p', { class: 'nota' }, 'Nenhuma no período.'))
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

/**
 * [name, details] of a step. Firebase records a screen by itself when the app opens, without its name,
 * and marks it with "entrances".
 */
export function named({ code, details: { entrances, ...details } }) {
  return [code === 'screen_view' && entrances && !details.tela ? 'Abertura' : eventName(code), details]
}

/** Without a name and out of the opening, a screen tells nothing: it stays out of the timeline. */
export const tells = ([, code, details = {}]) => code !== 'screen_view' || Boolean(details.tela || details.entrances)

// Stays as chosen from one journey to the next.
let newestFirst = false

/** clock: how to write the time, which the Analytics only tells to the minute. */
function line(events, clock = hourOf) {
  const days = new Map()
  const all = steps(events.filter(tells))
  for (const step of newestFirst ? all.reverse() : all) {
    const day = dayOf.format(step.at)
    days.set(day, [...(days.get(day) || []), step])
  }
  if (!days.size) return [el('p', { class: 'nota' }, 'Só telas sem nome no período.')]
  return [...days].map(([day, list]) => el('section', {}, el('h3', {}, day), el('ol', { class: 'linha' }, ...list.map((step) => {
    const [name, found] = named(step)
    const details = Object.entries(found).map(([detail, value]) => `${detail}: ${value}`).join(' · ')
    return el('li', { class: step.code === 'session_start' ? 'abriu' : crashes.includes(step.code) ? 'falhou' : sales.includes(step.code) ? 'comprou' : false },
      el('time', {}, clock.format(step.at)),
      el('div', {}, name, step.times > 1 ? ` (${number.format(step.times)} vezes)` : '', details ? el('small', {}, details) : ''))
  }))))
}

/** What goes beside the place: who pays, who no longer does and who already used the accessory. */
const kindsOf = (user) => [...(user.tipos || []), ...(user.deixou || []).map(([kind, at]) => `Ex-${kind} desde ${dateOf.format(at)}`),
  user.comAcessorio && 'Com acessório']

/** One line that opens the timeline of the events. */
function opening(events, lines, clock) {
  const box = el('details', { class: 'jornada' }, el('summary', {}, ...lines))
  // Drawn only when opened: there can be thousands of lines.
  box.addEventListener('toggle', () => {
    if (!box.open) return
    const order = el('select', { 'aria-label': 'Ordem dos eventos', on: { change: (event) => { newestFirst = event.target.value === 'novos'; fill() } } },
      el('option', { value: 'antigos' }, 'Mais antigos primeiro'), el('option', { value: 'novos', selected: newestFirst }, 'Mais recentes primeiro'))
    const body = el('div')
    const fill = () => body.replaceChildren(...line(events, clock))
    fill()
    box.replaceChildren(box.firstElementChild, el('div', { class: 'ordem' }, order), body)
  })
  return box
}

const sessionsIn = (count) => `${number.format(count)} ${count === 1 ? 'sessão' : 'sessões'}`

/** All of the copy and, when they are not the same, how many of them are in the period. */
function visits({ sessoes: all, events }) {
  if (!all) return 'Nenhuma sessão na cópia'
  const here = events.filter(([, code]) => code === 'session_start').length
  return sessionsIn(all) + (here < all ? `, ${here ? number.format(here) : 'nenhuma'} no período` : '')
}

/** position: the place in the ranking, when it is there. */
export function journey(user, position) {
  const last = user.events.at(-1)[0]
  return opening(user.events, [
    el('b', {}, (position ? position + 'º · ' : '') + ([user.aparelho, systems[user.plataforma] || user.plataforma].filter(Boolean)[0] || 'Aparelho não identificado')),
    el('span', {}, [[user.cidade, stateName(countryCode(user.pais), user.estado), country(user.pais)].filter(Boolean).join(', '), ...kindsOf(user), user.versao && 'versão ' + user.versao, 'código ' + user.id.slice(0, 6)].filter(Boolean).join(' · ')),
    el('span', {}, el('strong', {}, visits(user)), ' · Veio de: ' + channel(user)),
    el('span', {}, `Visto em ${momentOf.format(last)} · parou em: ${eventName(stoppedAt(user.events))}`)])
}

/** Who came back the most. The same number of sessions is the same place, the most recent first. */
function ranking(users) {
  const back = users.filter(({ sessoes }) => sessoes > 1).sort((a, b) => b.sessoes - a.sessoes)
  const lines = back.map((user) => [user, back.findIndex(({ sessoes }) => sessoes === user.sessoes) + 1])
  const list = el('div', { class: 'jornadas' })
  const more = el('button', { on: { click: () => fill(list.childElementCount + page) } }, 'Ver mais')
  const fill = (shown) => {
    list.append(...lines.slice(list.childElementCount, shown).map(([user, position]) => journey(user, position)))
    more.hidden = lines.length <= shown
  }
  fill(10)
  return card('Quem tem mais sessões', 'De quem usou no período, com as sessões de toda a cópia, de até 60 dias. Entra quem usou 2 vezes ou mais. Toque em um para ver a linha do tempo.',
    lines.length ? list : el('p', { class: 'nota' }, 'Ninguém com mais de uma sessão.'), more)
}

const duration = (seconds) => seconds < 60 ? `${Math.round(seconds)} s` : seconds < 3600 ? `${Math.round(seconds / 60)} min`
  : `${Math.floor(seconds / 3600)} h ${Math.round(seconds % 3600 / 60)} min`

/**
 * What the Analytics tells of one model of device in one city, while its journey is not there.
 * missing: how many of them have no journey; people: all of them.
 */
export function summary(device, missing, people) {
  const { lugar: [code, state, city], eventos: events } = device
  const sessions = events.reduce((all, [, name, times]) => name === 'session_start' ? all + times : all, 0)
  const used = device.uso.reduce((all, [, seconds]) => all + seconds, 0)
  const last = Math.max(...device.uso.map(([at]) => at), ...events.map(([at]) => at))
  const from = [...new Set(device.origens.map((origem) => channel({ origem, plataforma: device.plataforma })))]
  const box = opening(events.flatMap(([at, name, times]) => Array(Math.min(times, 999)).fill([at, name])), [
    el('b', {}, device.nome || systems[device.plataforma] || 'Aparelho não identificado'),
    el('span', {}, [[city, stateName(code, state), code && new Intl.DisplayNames('pt-BR', { type: 'region' }).of(code)].filter(Boolean).join(', '),
      device.versao && 'versão ' + device.versao, 'só no Analytics'].filter(Boolean).join(' · ')),
    people > 1 ? el('span', {}, people > missing ? `${number.format(people)} aparelhos iguais aqui, somados: ${number.format(people - missing)} já com jornada`
      : `${number.format(people)} aparelhos iguais aqui, somados`) : '',
    el('span', {}, 'Veio de: ' + (from.join(' ou ') || channel(device))),
    el('span', {}, [sessions && sessionsIn(sessions), used && duration(used) + ' de uso',
      Number.isFinite(last) && 'visto em ' + dateOf.format(last)].filter(Boolean).join(' · '))], minuteOf)
  box.classList.add('resumo')
  return box
}

/** One by model of device in each city, the most recent first. */
function unnamed(title, devices, note = '') {
  const lastOf = ({ eventos }) => Math.max(0, ...eventos.map(([at]) => at))
  const sorted = [...devices].sort((a, b) => lastOf(b) - lastOf(a))
  const list = el('div', { class: 'jornadas' })
  const more = el('button', { on: { click: () => fill(list.childElementCount + page) } }, 'Ver mais')
  const fill = (shown) => {
    list.append(...sorted.slice(list.childElementCount, shown).map((device) => summary(device, device.people, device.people)))
    more.hidden = sorted.length <= shown
  }
  fill(page)
  return card(title, note + 'Um por modelo de aparelho em cada cidade: o Analytics não diz quem é quem, e dois iguais ficam somados. Quem usou em dois lugares aparece nos dois. Toque em um para ver a linha do tempo.',
    sorted.length ? list : el('p', { class: 'nota' }, 'Ninguém.'), more)
}

const copied = ({ data: { ate, usuarios: users } }) => users.length
  ? `que vai de ${fullDay(dayIn(Math.min(...users.map(({ eventos: [[at]] }) => at))))} a ${fullDay(ate)}. Cada dia entra nela no dia seguinte.` : 'que ainda não chegou.'

/** Of days without journeys, today among them, the Analytics tells what each model of device did in each city. */
export function drawWithoutJourneys(saved, range, devices = [], paths) {
  if (!saved) return [card('Jornadas', '', el('p', { class: 'nota' }, 'Os números do Analytics ainda não chegaram.'))]
  const { data } = saved
  const { agora: [users, fresh], eventos: events } = data.periodos[range]
  // The same sale can come with two names, so the larger one counts.
  const people = (codes) => Math.max(0, ...events.filter(([code]) => codes.includes(code)).map(([, , count]) => count))
  return [
    isToday() ? todayNote(data) : '',
    el('section', { class: 'numeros', 'aria-label': periodName(data.dias.at(-1)) },
      tile('Usuários', users), tile('Novos usuários', fresh), tile('Viram a oferta', people(offers)),
      tile('Começaram a compra', people(starts)), tile('Compraram', people(sales))),
    unnamed('Quem usou', within(devices, range, data)),
    el('p', { class: 'nota' }, 'O funil, os canais, o ranking e a jornada de cada pessoa usam a cópia diária, ' + (paths ? copied(paths) : 'que ainda não chegou.'))
  ]
}

/** waiting: the devices of the days chosen that are not in the daily copy yet. */
export function drawJourneys(app, saved, range, days, now = Date.now(), waiting = []) {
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
    list.replaceChildren(...found.slice(0, chosen.shown).map((user) => journey(user)))
    more.hidden = found.length <= chosen.shown
  }
  const picker = el('select', { 'aria-label': 'Quem mostrar', on: { change: (event) => { chosen.filter = event.target.value; chosen.shown = page; fill() } } },
    ...Object.entries(filters).map(([code, [name]]) => el('option', { value: code, selected: code === chosen.filter }, name)))
  chosen.shown = page
  fill()
  const late = now - Date.parse(data.ate + 'T00:00:00-03:00') > 4 * 864e5
  return [
    late ? el('p', { class: 'alerta', role: 'status' }, 'O Google Analytics não manda dias novos há algum tempo. Confira a exportação para o BigQuery.') : '',
    el('section', { class: 'numeros', 'aria-label': data.rotulo || periodName() },
      tile('Usuários', users.length), tile('Viram a oferta', count((user) => did(user, offers))),
      tile('Começaram a compra', count((user) => did(user, starts))), tile('Compraram', count((user) => did(user, sales)))),
    funnel(app, users, days, range, now),
    channels(app, users),
    card('Onde pararam', 'A última coisa que cada usuário fez no período',
      bars([...stops].sort((a, b) => b[1] - a[1]).slice(0, 10))),
    ranking(users),
    failures((data.falhas || []).filter(([at]) => now - at < range * 864e5), new Set(users.map((user) => user.id))),
    el('section', { class: 'cartao' }, el('div', { class: 'titulo' }, el('h2', {}, 'Linha do tempo por usuário'), picker), result, list, more),
    waiting.length ? unnamed('Ainda sem jornada', waiting, `O que houve depois de ${fullDay(data.ate)}, fora dos números acima. `) : '',
    el('p', { class: 'nota' }, `Dados até ${data.ate.split('-').reverse().join('/')}, copiados em ${momentOf.format(updated)}. O dia de hoje só aparece amanhã, `
      + 'e o histórico guarda até 60 dias. Um usuário é uma instalação do app, sem nome nem e-mail: quem reinstala conta de novo. A cidade vem do endereço de internet e pode errar. '
      + 'Uma sessão é cada vez que o app é aberto, ou retomado depois de 30 minutos parado. '
      + `Testes fora daqui: ${number.format(data.testes)}.`
      + (data.cortados ? ` Os ${number.format(data.cortados)} usuários vistos há mais tempo não couberam na cópia.` : ''))
  ]
}
