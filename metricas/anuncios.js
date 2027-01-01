// The AdMob numbers, copied to Firestore every hour by the private repository of Piano Cascade.
import { beforeCopy, card, change, chart, daily, el, fullDay, inPeriod, number, periodName, shortDay, table, tile, untilChosen } from '/metricas/comum.js'

const blue = 'var(--series-1)'
const systems = { iOS: 'iPhone', Android: 'Android' }
const formats = {
  banner: 'Banner', interstitial: 'Tela cheia', rewarded: 'Com recompensa', rewarded_interstitial: 'Tela cheia com recompensa',
  native: 'Nativo', app_open: 'Ao abrir o app'
}
const fields = ['receita', 'impressoes', 'cliques', 'pedidos', 'atendidos']
const percent = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 1 })

const sum = (values) => values.reduce((all, value) => all + value, 0)
const formatName = (code) => {
  const key = code.toLowerCase().replaceAll(' ', '_')
  return Object.hasOwn(formats, key) ? formats[key] : code
}

/** Totals of some ad units in the [range] days that end [skip] days before the last one. */
export function totals(units, range, skip = 0) {
  const result = Object.fromEntries(fields.map((field) => [field, sum(units.map((unit) =>
    sum(unit[field].slice(unit[field].length - range - skip, unit[field].length - skip))))]))
  // Revenue for each thousand ads shown. Without any, there is no such number.
  result.ecpm = result.impressoes ? result.receita / result.impressoes * 1000 : null
  return result
}

// Stays as chosen from one draw to the next.
let platform = ''

/** Users beside what the ads did, day by day, to tell which of them moved the revenue. */
function crossed(units, days, usage, range, money) {
  const box = el('div')
  const decimal = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 })
  const systemsHere = Object.keys(systems)
  const fill = () => {
    const mine = units.filter((unit) => !platform || unit.plataforma === platform)
    const perDay = (field) => days.map((_, i) => sum(mine.map((unit) => unit[field][i])))
    const [revenue, shown, asked, matched] = ['receita', 'impressoes', 'pedidos', 'atendidos'].map(perDay)
    // With both platforms, whoever used the two counts once, so they are not added up.
    const people = new Map((usage?.dias || []).map((day, i) => [day, platform ? usage.plataformas?.[platform]?.[i] || 0 : usage.diario.usuarios[i]]))
    const users = days.map((day) => people.get(day) ?? null)
    const ratio = (part, all, times = 1) => all ? part / all * times : null
    const period = (list, skip) => list.slice(Math.max(0, list.length - range - skip), list.length - skip)
    const total = (list) => (skip) => sum(period(list, skip))
    const average = (skip) => {
      const found = period(users, skip).filter((value) => value != null)
      return found.length === range ? sum(found) / range : null
    }
    const rows = [
      ['Usuários', 'média por dia', users, average, decimal, null],
      ['Pedidos de anúncio', '', asked, total(asked), number, null],
      ['Preenchimento', 'pedidos que receberam anúncio', asked.map((all, i) => ratio(matched[i], all)), (skip) => ratio(total(matched)(skip), total(asked)(skip)), percent, percent],
      ['Impressões', '', shown, total(shown), number, null],
      ['eCPM', 'receita por mil impressões', shown.map((all, i) => ratio(revenue[i], all, 1000)), (skip) => ratio(total(revenue)(skip), total(shown)(skip), 1000), money, money],
      ['Receita', '', revenue, total(revenue), money, money]
    ]
    const last = days.slice(-range)
    box.replaceChildren(
      el('div', { class: 'cruzados' }, ...rows.map(([name, note, list, value, format, axis]) => {
        const now = value(0), before = value(range)
        return el('section', {}, el('h3', {}, name), el('b', {}, now == null ? '—' : format.format(now)),
          el('small', {}, [note, now == null || before == null ? '' : change(now, before, format)].filter(Boolean).join(' · ')),
          range === 1 ? '' : chart(last.map((day, i) => ({ day, values: [list.slice(-range)[i]] })), [[name, blue]], name + ' por dia', axis))
      })),
      el('details', {}, el('summary', {}, 'Ver em tabela'), table(['Dia', ...rows.map(([name]) => name)],
        last.map((day, i) => [shortDay(day), ...rows.map(([, , list, , format]) => {
          const value = list.slice(-range)[i]
          return value == null ? '—' : format.format(value)
        })]).reverse())))
  }
  const picker = el('select', { 'aria-label': 'Plataforma', on: { change: (event) => { platform = event.target.value; fill() } } },
    el('option', { value: '' }, 'Todas as plataformas'), ...systemsHere.map((code) => el('option', { value: code, selected: code === platform }, systems[code])))
  fill()
  const first = usage?.dias[0]
  return el('section', { class: 'cartao' }, el('div', { class: 'titulo' }, el('h2', {}, 'Usuários e anúncios, dia a dia'), picker),
    el('p', { class: 'nota' }, 'Para ver o que mexeu na receita: menos gente, menos pedidos, menos preenchimento ou anúncio mais barato. Os usuários vêm do Google Analytics, sem os testes'
      + (first && first > days.at(-range) ? `, e só a partir de ${fullDay(first)}` : '') + '. Os anúncios vêm do AdMob, com os testes.'), box)
}

/** ads: { app: what was saved for it, or null }. */
export function drawAds(app, ads, range, appNames, usage) {
  const saved = ads[app]
  if (!saved) {
    return [card('Anúncios', '', el('p', { class: 'nota' }, 'Os números do AdMob ainda não chegaram. Falta autorizar a leitura com a conta do AdMob.'))]
  }
  const { updated } = saved
  const chosen = (data) => ({ ...untilChosen(data, []), blocos: data.blocos.map((unit) => untilChosen({ ...unit, dias: data.dias }, fields)) })
  const data = chosen(saved.data)
  const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: data.moeda })
  const row = (name, found) => [name, money.format(found.receita), found.impressoes, found.cliques,
    found.ecpm == null ? '—' : money.format(found.ecpm), found.pedidos]
  const head = ['Receita', 'Impressões', 'Cliques', 'eCPM', 'Pedidos']
  const now = totals(data.blocos, range), before = totals(data.blocos, range, range)
  const start = data.dias.length - range
  const period = inPeriod()
  const points = (field) => data.dias.slice(-range).map((day, i) => ({ day, values: [sum(data.blocos.map((unit) => unit[field][start + i]))] }))
  const units = data.blocos.map((unit) => ({ unit, found: totals([unit], range) }))
    .filter(({ found }) => fields.some((field) => found[field]))
    .sort((a, b) => b.found.receita - a.found.receita || b.found.impressoes - a.found.impressoes)
  const everyApp = Object.entries(ads).filter(([, other]) => other).map(([name, other]) => [name, chosen(other.data)])
  const stores = everyApp.flatMap(([name, other]) => ['Android', 'iOS'].map((system) => row(
    `${appNames[name] || name} · ${systems[system]}`, totals(other.blocos.filter((unit) => unit.plataforma === system), range))))
  const all = totals(everyApp.flatMap(([, other]) => other.blocos), range)
  const counted = usage && untilChosen({ dias: usage.data.dias, ad_impression: usage.data.receita?.ad_impression || [] }, ['ad_impression'])
  const seen = sum((counted?.ad_impression || []).slice(-range))
  return [
    // GitHub skips most of the hours of this copy.
    Date.now() - updated > 12 * 36e5
      ? el('p', { class: 'alerta', role: 'status' }, 'A cópia do AdMob está atrasada. Os números abaixo podem estar velhos.') : '',
    beforeCopy(saved.data.dias[0]),
    el('section', { class: 'numeros', 'aria-label': periodName(data.dias.at(-1)) },
      tile('Receita estimada', money.format(now.receita), change(now.receita, before.receita, money)),
      tile('Impressões', now.impressoes, change(now.impressoes, before.impressoes)),
      tile('Cliques', now.cliques, now.impressoes ? percent.format(now.cliques / now.impressoes) + ' das impressões' : ''),
      tile('eCPM', now.ecpm == null ? '—' : money.format(now.ecpm), 'receita por mil impressões')),
    // The numbers above already say it when it is one day.
    range === 1 ? '' : el('div', { class: 'dupla' },
      card('Receita por dia', '', daily(points('receita'), [['Receita', blue]], 'Receita de anúncios por dia', money)),
      card('Impressões por dia', '', daily(points('impressoes'), [['Impressões', blue]], 'Impressões por dia'))),
    crossed(data.blocos, data.dias, usage?.data, range, money),
    card('Por bloco', `Os blocos com movimento ${period}`, units.length
      ? el('div', { class: 'eventos' }, table(['Bloco', ...head], units.map(({ unit, found }) => row(
        el('span', {}, unit.nome, el('small', {}, [systems[unit.plataforma], formatName(unit.formato)].filter(Boolean).join(' · '))), found))))
      : el('p', { class: 'nota' }, 'Nenhum pedido de anúncio no período.')),
    card('Por app', `Todos os apps, ${period}`, el('div', { class: 'eventos' }, table(['App', ...head], [...stores, row('Total', all)]))),
    el('p', { class: 'nota' }, `Copiado do AdMob em ${new Date(updated).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}. `
      + 'A receita é a estimativa do AdMob, em reais, e pode mudar até o fechamento do mês. Aqui os testes não ficam de fora: '
      + 'o AdMob não diz de quem foi cada anúncio. '
      + (seen ? `No Google Analytics, sem os testes, a receita de anúncios do período foi ${money.format(seen)}.`
        : 'O Google Analytics ainda não registrou receita de anúncios neste período.'))
  ]
}
