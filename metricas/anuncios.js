// The AdMob numbers, copied to Firestore every hour by the private repository of Piano Cascade.
import { card, daily, el, number, periodName, table, tile } from '/metricas/comum.js'

const blue = 'var(--series-1)'
const systems = { iOS: 'iPhone', Android: 'Android' }
const formats = {
  banner: 'Banner', interstitial: 'Tela cheia', rewarded: 'Com recompensa', rewarded_interstitial: 'Tela cheia com recompensa',
  native: 'Nativo', app_open: 'Ao abrir o app'
}
const fields = ['receita', 'impressoes', 'cliques', 'pedidos']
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

function change(now, before, range, format) {
  // Today is not over yet: a percentage against a whole day would mislead.
  if (range === 1) return `ontem, o dia todo: ${format.format(before)}`
  if (!before) return ''
  const difference = Math.round((now / before - 1) * 100)
  return `${difference > 0 ? '+' : ''}${number.format(difference)}% contra os ${range} dias anteriores`
}

/** ads: { app: what was saved for it, or null }. */
export function drawAds(app, ads, range, appNames, usage) {
  const saved = ads[app]
  if (!saved) {
    return [card('Anúncios', '', el('p', { class: 'nota' }, 'Os números do AdMob ainda não chegaram. Falta autorizar a leitura com a conta do AdMob.'))]
  }
  const { data, updated } = saved
  const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: data.moeda })
  const row = (name, found) => [name, money.format(found.receita), found.impressoes, found.cliques,
    found.ecpm == null ? '—' : money.format(found.ecpm), found.pedidos]
  const head = ['Receita', 'Impressões', 'Cliques', 'eCPM', 'Pedidos']
  const now = totals(data.blocos, range), before = totals(data.blocos, range, range)
  const start = data.dias.length - range
  const period = range === 1 ? 'hoje' : `nos últimos ${range} dias`
  const points = (field) => data.dias.slice(-range).map((day, i) => ({ day, values: [sum(data.blocos.map((unit) => unit[field][start + i]))] }))
  const units = data.blocos.map((unit) => ({ unit, found: totals([unit], range) }))
    .filter(({ found }) => fields.some((field) => found[field]))
    .sort((a, b) => b.found.receita - a.found.receita || b.found.impressoes - a.found.impressoes)
  const everyApp = Object.entries(ads).filter(([, other]) => other)
  const stores = everyApp.flatMap(([name, other]) => ['Android', 'iOS'].map((system) => row(
    `${appNames[name] || name} · ${systems[system]}`, totals(other.data.blocos.filter((unit) => unit.plataforma === system), range))))
  const all = totals(everyApp.flatMap(([, other]) => other.data.blocos), range)
  const seen = sum((usage?.data.receita?.ad_impression || []).slice(-range))
  return [
    // GitHub skips most of the hours of this copy.
    Date.now() - updated > 12 * 36e5
      ? el('p', { class: 'alerta', role: 'status' }, 'A cópia do AdMob está atrasada. Os números abaixo podem estar velhos.') : '',
    el('section', { class: 'numeros', 'aria-label': periodName(range, data.dias.at(-1)) },
      tile('Receita estimada', money.format(now.receita), change(now.receita, before.receita, range, money)),
      tile('Impressões', now.impressoes, change(now.impressoes, before.impressoes, range, number)),
      tile('Cliques', now.cliques, now.impressoes ? percent.format(now.cliques / now.impressoes) + ' das impressões' : ''),
      tile('eCPM', now.ecpm == null ? '—' : money.format(now.ecpm), 'receita por mil impressões')),
    // The numbers above already say it when it is one day.
    range === 1 ? '' : el('div', { class: 'dupla' },
      card('Receita por dia', '', daily(points('receita'), [['Receita', blue]], 'Receita de anúncios por dia', money)),
      card('Impressões por dia', '', daily(points('impressoes'), [['Impressões', blue]], 'Impressões por dia'))),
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
