// Subscriptions, already added up by the server of each app into metricas/<app>-assinaturas. The same for every app.
import { bars, card, daily, el, number, periodName, table, tile } from '/metricas/comum.js'

const blue = 'var(--series-1)', orange = 'var(--series-2)'
const plans = { mensal: 'Mensal', anual: 'Anual', semanal: 'Semanal' }
const stores = { apple: 'App Store', google: 'Google Play' }

const sum = (values) => values.reduce((all, value) => all + value, 0)
const nameIn = (names, code) => Object.hasOwn(names, code) ? names[code] : code || 'Não identificado'
const count = (value, one, many) => `${number.format(value)} ${value === 1 ? one : many}`

/** Only when the period before is also in the copy. */
function change(list, range, money) {
  if (list.length < 2 * range) return ''
  const before = sum(list.slice(-2 * range, -range))
  // Today is not over yet: a percentage against a whole day would mislead.
  if (range === 1) return `ontem, o dia todo: ${money.format(before)}`
  if (!before) return ''
  const percent = Math.round((sum(list.slice(-range)) / before - 1) * 100)
  return `${percent > 0 ? '+' : ''}${number.format(percent)}% contra os ${range} dias anteriores`
}

export function drawSubscriptions(saved, range) {
  if (!saved) return [card('Assinaturas', '', el('p', { class: 'nota' }, 'Os números das assinaturas ainda não chegaram.'))]
  const { data, updated } = saved
  const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: data.moeda })
  const last = (list) => sum(list.slice(-range))
  const start = data.dias.length - range
  const points = (...lists) => data.dias.slice(-range).map((day, i) => ({ day, values: lists.map((list) => list[start + i]) }))
  const refunded = last(data.devolvido)
  const { pagantes, gratis, saindo } = data.agora
  const { assinaturas, cobrancas } = data.testes
  return [
    Date.now() - updated > 4 * 36e5
      ? el('p', { class: 'alerta', role: 'status' }, 'A soma das assinaturas está atrasada. Os números abaixo podem estar velhos.') : '',
    data.semCambio.length ? el('p', { class: 'alerta', role: 'status' }, 'Fora da receita, por falta de câmbio: '
      + data.semCambio.map(([currency, value]) => `${number.format(value)} ${currency}`).join(', ') + '.') : '',
    el('section', { class: 'numeros', 'aria-label': 'Assinaturas. ' + periodName(range) },
      tile('Receita', money.format(last(data.receita)), refunded ? `já sem ${money.format(refunded)} devolvidos` : change(data.receita, range, money)),
      tile('Pagando agora', pagantes, 'assinaturas ativas, fora do teste grátis'),
      tile('Em teste grátis', gratis, 'ainda sem cobrança'),
      tile('Cancelamentos', last(data.cancelamentos), saindo ? count(saindo, 'ainda usa até o fim do período', 'ainda usam até o fim do período') : '')),
    el('div', { class: 'dupla' },
      range === 1 ? '' : card('Receita por dia', '', daily(points(data.receita), [['Receita', blue]], 'Receita de assinaturas por dia', money)),
      card('Cobranças e cancelamentos ' + (range === 1 ? 'de hoje' : 'por dia'), '', daily(points(data.cobrancas, data.cancelamentos),
        [['Cobranças', blue], ['Cancelamentos', orange]], 'Cobranças e cancelamentos por dia'))),
    el('div', { class: 'dupla' },
      card('Plano', 'Assinaturas valendo agora, com as do teste grátis', data.planos.length
        ? bars(data.planos.map(([code, total]) => [nameIn(plans, code), total])) : el('p', { class: 'nota' }, 'Nenhuma ainda.')),
      card('Loja', 'Assinaturas valendo agora, com as do teste grátis', data.lojas.length
        ? bars(data.lojas.map(([code, total]) => [nameIn(stores, code), total])) : el('p', { class: 'nota' }, 'Nenhuma ainda.'))),
    card('Testes fora dos números', 'TestFlight e contas de teste das lojas, nos últimos 90 dias',
      table(['O quê', 'Quantas'], [['Assinaturas', assinaturas], ['Cobranças', cobrancas]])),
    el('p', { class: 'nota' }, `Somado em ${new Date(updated).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}, com o que as lojas avisam na hora. `
      + 'A receita é o que as pessoas pagaram, com as renovações, antes da comissão da loja e dos impostos. O que veio em outra moeda está convertido pelo câmbio do dia. '
      + 'É contada à parte da Receita de Uso do app, que vem do Google Analytics.')
  ]
}
