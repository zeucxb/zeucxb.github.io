// The way from opening the app to paying, in order, from the journeys of each device. It follows the days and the
// filters chosen. The same for every app: here, only what counts as having used each one.
import { bars, card, el, number, table } from '/metricas/comum.js'

// uso: the event of each use that reached the end. passos: how to call the first and the second one.
const apps = {
  'piano-cascade': {
    uso: ['game_finished', 'sheet_mode_finished'], passos: ['Concluiu a 1ª música', 'Concluiu a 2ª música'],
    nota: 'Conta cada vez que uma música chega ao fim, mesmo que seja a mesma.'
  },
  calculadora: { uso: ['simulate_investment'], passos: ['Fez a 1ª simulação', 'Fez a 2ª simulação'] }
}
const opened = ['session_start', 'first_open', 'screen_view']
const offers = {
  full_version_offer_shown: 'Versão completa', subscription_offer_shown: 'Assinatura', remove_ads_offer_shown: 'Sem anúncios'
}
const sales = ['purchase', 'in_app_purchase']
// An origin without a name here still shows, with its code.
const origins = {
  second_song: 'Fim da 2ª música', free_limit: 'Limite grátis', free_counter: 'Contador de grátis', listen_limit: 'Limite de ouvir',
  shared_limit: 'Partitura recebida, sem vaga', promotion_banner: 'Banner', banner: 'Banner', gift: 'Presente', about: 'Sobre',
  library: 'Acervo', connections: 'Conexões', account: 'Conta', profile: 'Perfil', people_search: 'Procurar pessoas',
  follow: 'Seguir', ranking: 'Ranking', unknown: 'Não informada'
}
const modes = { touch: 'Tela', midi: 'Teclado', mic: 'Microfone' }
const nameIn = (names, code) => Object.hasOwn(names, code) ? names[code] : code

/** Shown to who can still buy it: the same window also opens for who already has it. */
const isOffer = ([, code, details = {}]) => Object.hasOwn(offers, code) && details.owned !== 'yes' && details.active !== 'yes'

/** The moments of a purchase. A subscription only counts after the person began it: a restored one answers the same. */
function purchases(events) {
  let began = false
  return events.filter(([, code, details = {}]) => {
    if (code === 'subscription_purchase_started') began = true
    if (code !== 'subscription_answer') return sales.includes(code)
    const bought = began && details.outcome === 'owned'
    // A pending one is answered again later.
    if (details.outcome !== 'pending') began = false
    return bought
  }).map(([at]) => at)
}

/** How the person used the app. With the accessory once is with it, as in the view of the accessories. */
function modeOf(events, setup) {
  const found = new Set(events.filter(([, code]) => setup?.usou.includes(code)).map(([, , details]) => details?.[setup.campo]))
  return [setup?.com, ...[...found].filter((mode) => mode !== setup?.sem), setup?.sem].find((mode) => mode && found.has(mode))
}

/** How far one device went: { steps, mode, offers, sold }. Each step only counts after the one before it. */
export function sellingPath(events, { uso }, setup) {
  const shown = events.filter(isOffer), sold = purchases(events)
  const uses = events.filter(([, code]) => uso.includes(code)).map(([at]) => at)
  const began = uses.length || shown.length || events.some(([, code]) => opened.includes(code))
  const offer = uses.length > 1 ? shown.find(([at]) => at >= uses[1]) : undefined
  const steps = [began, uses.length > 0, uses.length > 1, offer, offer && sold.some((at) => at >= offer[0])].map(Boolean)
  return { steps, mode: modeOf(events, setup), offers: shown, sold }
}

const share = (part, all) => all ? ` (${number.format(Math.round(part / all * 100))}%)` : ''

/** By the window that was open last before the purchase. */
function originsTable(paths) {
  const found = new Map()
  const keyOf = ([, code, details]) => JSON.stringify([code, details?.source || 'unknown'])
  for (const { offers: shown, sold } of paths) {
    for (const key of new Set(shown.map(keyOf))) found.set(key, [(found.get(key)?.[0] || 0) + 1, found.get(key)?.[1] || 0])
    const last = sold.length ? shown.findLast(([at]) => at <= sold[0]) : undefined
    if (last) found.get(keyOf(last))[1]++
  }
  return found.size ? table(['De onde veio a oferta', 'Viram', 'Compraram'], [...found].sort((a, b) => b[1][0] - a[1][0]).map(([key, [saw, bought]]) => {
    const [code, source] = JSON.parse(key)
    return [el('span', {}, nameIn(origins, source), el('small', {}, offers[code])), saw, bought]
  })) : el('p', { class: 'nota' }, 'Nenhuma oferta vista no período.')
}

/** paths: the journeys of the days chosen, from applyFilters, or null when the daily copy does not have them. */
export function drawSelling(app, paths) {
  const title = 'Funil de venda'
  const setup = Object.hasOwn(apps, app) ? apps[app] : null
  if (!setup) return card(title, '', el('p', { class: 'nota' }, 'Este app ainda não usa este funil.'))
  if (!paths) {
    return card(title, '', el('p', { class: 'nota' }, 'Ainda não há jornadas deste período. Elas vêm da cópia diária, e cada dia entra nela no dia seguinte.'))
  }
  const { usuarios: users, acessorio: accessory, rotulo: label } = paths.data
  const all = users.map((user) => sellingPath(user.eventos, setup, accessory)).filter(({ steps: [began] }) => began)
  const names = ['Abriu o app', ...setup.passos, 'Viu a oferta', 'Comprou ou assinou']
  const count = (list, i) => list.filter(({ steps }) => steps[i]).length
  const cell = (list, i) => number.format(count(list, i)) + (i ? share(count(list, i), list.length) : '')
  // Another way of using the app only takes a column when someone used it.
  const groups = accessory ? [...new Set([accessory.sem, accessory.com, ...all.map(({ mode }) => mode).filter(Boolean)])]
    .map((mode) => [nameIn(modes, mode), all.filter((path) => path.mode === mode)]) : []
  const saw = all.filter(({ offers: shown }) => shown.length).length, bought = all.filter(({ sold }) => sold.length).length
  return card(title, `Aparelhos, ${label}. Cada passo só conta depois do anterior.`,
    bars(names.map((name, i) => [name + (i ? share(count(all, i), all.length) : ''), count(all, i)])),
    groups.length ? el('div', { class: 'eventos' }, table(['Passo', ...groups.map(([name]) => name)],
      names.map((name, i) => [name, ...groups.map(([, list]) => cell(list, i))]))) : '',
    el('p', { class: 'nota' }, `Em qualquer ordem, ${number.format(saw)} viram uma oferta e ${number.format(bought)} compraram ou assinaram.`),
    el('div', { class: 'eventos' }, originsTable(all)),
    el('p', { class: 'nota' }, [setup.nota, 'Só vale o que houve dentro do período: o que a pessoa fez antes dele não conta como passo.',
      groups.length ? 'Quem usou dos dois jeitos entra em ' + nameIn(modes, accessory.com) + '. Quem só abriu o app, ou usa uma versão que não diz o jeito, aparece só nas barras.' : '',
      'Assinar com teste grátis conta como assinar.'].filter(Boolean).join(' ')))
}
