// Who uses the app with something plugged into the device, and who does not. The server adds it up into metricas/<app>,
// with the events each app says in functions/metricas/copiar.js of the Piano. The same for every app.
import { bars, card, daily, el, number, table, tile } from '/metricas/comum.js'

const blue = 'var(--series-1)', orange = 'var(--series-2)'
const share = (part, all, of) => all ? `${number.format(Math.round(part / all * 100))}% ${of}` : ''

export function drawAccessories(saved, range) {
  const accessory = saved?.data.acessorio
  if (!accessory) return [card('Acessórios', '', el('p', { class: 'nota' }, 'Os números dos acessórios ainda não chegaram.'))]
  const { dias, eventos } = saved.data
  const { aparelhos, usos: [uses, usesWith] } = accessory.periodos[range]
  const total = (i) => aparelhos.reduce((all, row) => all + row[i], 0)
  const people = total(1), peopleWith = total(2)
  const nobody = () => el('p', { class: 'nota' }, 'Nenhum uso no período.')
  const points = dias.slice(-range).map((day, i) => ({
    day, values: accessory.conexoes.map((code) => eventos[code]?.[dias.length - range + i] || 0)
  }))
  return [
    Date.now() - saved.updated > 4 * 36e5
      ? el('p', { class: 'alerta', role: 'status' }, 'A cópia do Analytics está atrasada. Os números abaixo podem estar velhos.') : '',
    el('p', { class: 'nota' }, accessory.neste),
    el('section', { class: 'numeros', 'aria-label': `Acessórios, últimos ${range} dias` },
      tile('Usaram', people, 'aparelhos'),
      tile('Com acessório', peopleWith, share(peopleWith, people, 'dos aparelhos')),
      tile('Só sem acessório', people - peopleWith, share(people - peopleWith, people, 'dos aparelhos')),
      tile('Usos com acessório', usesWith, share(usesWith, uses, `de ${number.format(uses)} usos`)),
      tile('Já conectaram um', accessory.conectaram, 'aparelhos, desde que o app conta')),
    el('div', { class: 'dupla' },
      card('Aparelhos', `Últimos ${range} dias`, people
        ? bars([['Com acessório', peopleWith], ['Só sem acessório', people - peopleWith]]) : nobody()),
      card('Usos', `Últimos ${range} dias`, uses
        ? bars([['Com acessório', usesWith], ['Sem acessório', uses - usesWith]]) : nobody()),
      card('Por plataforma', 'Aparelhos', people ? table(['Plataforma', 'Usaram', 'Com acessório'], aparelhos) : nobody())),
    card('Conexões por dia', 'Abrir o app com o acessório já ligado também conta como conexão.',
      points.some((p) => p.values.some(Boolean)) ? daily(points, [['Conectou', blue], ['Desconectou', orange]], 'Conexões por dia')
        : el('p', { class: 'nota' }, 'Nenhuma conexão registrada no período.')),
    el('p', { class: 'nota' }, 'Conta aparelhos, não contas: o Google Analytics não sabe de quem é cada um. Quem usou dos dois jeitos entra em Com acessório. '
      + 'Versões antigas do app, que não informavam isso, ficam de fora. '
      + `Copiado do Google Analytics em ${new Date(saved.updated).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}.`)
  ]
}
