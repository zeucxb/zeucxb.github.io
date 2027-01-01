// The clicks on the store links. The source names come from links anyone can write.
import { bars, card, chosenDates, daily, el, periodName, sourceNames, table, tile } from '/metricas/comum.js'

const devices = [['iphone', 'iPhone'], ['android', 'Android'], ['computador', 'Computador']]
const buttons = [['botao_app_store', 'App Store'], ['botao_google_play', 'Google Play']]

const count = (values, field) => values?.[field] || 0

/** The last [size] days in São Paulo, with zeros where nobody clicked. */
export function lastDays(days, size, now = Date.now()) {
  return Array.from({ length: size }, (_, i) => {
    const day = new Date(now - 3 * 36e5 - (size - 1 - i) * 864e5).toISOString().slice(0, 10)
    return { day, values: [count(days[day], 'total'), count(days[day], 'pessoas')] }
  })
}

function sourceCards(sources) {
  const all = Object.entries(sources).map(([id, values]) => {
    const [source, campaign] = id.split('_')
    return { source: Object.hasOwn(sourceNames, source) ? sourceNames[source] : source, campaign, values }
  }).sort((a, b) => count(b.values, 'total') - count(a.values, 'total'))
  const rows = (list, name) => list.slice(0, 10).map((row) => [name(row), count(row.values, 'total')])
  const bySource = all.filter((row) => !row.campaign)
  const byCampaign = all.filter((row) => row.campaign)
  const empty = (text) => el('p', { class: 'nota' }, text)
  return [
    el('div', { class: 'dupla' },
      card('Origem', 'Aberturas, desde o início', bySource.length ? bars(rows(bySource, (row) => row.source)) : empty('Nenhum clique ainda.')),
      card('Campanha', 'Aberturas, desde o início', byCampaign.length
        ? bars(rows(byCampaign, (row) => `${row.source} · ${row.campaign}`))
        : empty('Nenhuma ainda. Ponha utm_campaign no link.'))),
    card('Detalhe por origem e campanha', '', el('div', { class: 'origens' }, table(
      ['Origem', 'Campanha', 'Aberturas', 'Pessoas', ...devices.map((d) => d[1]), ...buttons.map((b) => b[1])],
      all.map(({ source, campaign, values }) => [source, campaign || '—',
        ...['total', 'pessoas', ...devices.map((d) => d[0]), ...buttons.map((b) => b[0])].map((field) => count(values, field))]))))
  ]
}

export function drawLinks({ total, days, sources }, range) {
  const last = chosenDates() ? Date.parse(chosenDates().to + 'T12:00:00-03:00') : Date.now()
  return [
    el('section', { class: 'numeros', 'aria-label': 'Desde o início' },
      ...[['Aberturas do link', 'total'], ['Pessoas', 'pessoas'], ['Toques na App Store', 'botao_app_store'], ['Toques no Google Play', 'botao_google_play']]
        .map(([name, field]) => tile(name, count(total, field), 'desde o início'))),
    card(range === 1 ? periodName() : 'Por dia', '', daily(lastDays(days, range, last), [['Aberturas', 'var(--series-1)'], ['Pessoas', 'var(--series-2)']], 'Aberturas e pessoas por dia')),
    el('div', { class: 'dupla' },
      card('Aparelhos', 'Aberturas, desde o início', bars(devices.map(([field, name]) => [name, count(total, field)]))),
      card('Botões das lojas', 'Toques na página. iPhone e Android vão direto para a loja, sem tocar no botão.',
        bars(buttons.map(([field, name]) => [name, count(total, field)])))),
    ...sourceCards(sources),
    el('p', { class: 'nota' }, 'Uma pessoa é um navegador: quem abre pelo Instagram e depois pelo Safari conta duas vezes. Origens contam desde 29/12/2026, às 17:07. '
      + 'Sem origem no link, vale o app ou site que abriu a página, quando ele se identifica (desde 30/12/2026).'),
    el('p', { class: 'nota' }, `Robôs fora destes números: ${count(total, 'robos')}, contados desde 30/12/2026. São os que se identificam no navegador, `
      + 'como buscadores e prévias de link. Antes disso eles já não entravam, mas ninguém contava quantos eram.')
  ]
}
