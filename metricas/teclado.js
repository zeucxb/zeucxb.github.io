// Who plays with a keyboard connected and who plays on the screen. The server adds it up into metricas/<app>,
// with the events each app says in functions/metricas/copiar.js of the Piano. The same for every app.
import { bars, card, el, number, table, tile } from '/metricas/comum.js'

const percent = (part, all) => `${number.format(Math.round(part / all * 100))}%`

export function drawKeyboard(saved, range) {
  const keyboard = saved?.data.teclado
  if (!keyboard) return [card('Teclado', '', el('p', { class: 'nota' }, 'Os números do teclado ainda não chegaram.'))]
  const rows = keyboard.periodos[range]
  const total = (i) => rows.reduce((all, row) => all + row[i], 0)
  const played = total(1), connected = total(2)
  return [
    Date.now() - saved.updated > 4 * 36e5
      ? el('p', { class: 'alerta', role: 'status' }, 'A cópia do Analytics está atrasada. Os números abaixo podem estar velhos.') : '',
    el('section', { class: 'numeros', 'aria-label': `Teclado, últimos ${range} dias` },
      tile('Tocaram', played, 'aparelhos'),
      tile('Com teclado', connected, played ? percent(connected, played) + ' de quem tocou' : ''),
      tile('Só na tela', played - connected, played ? percent(played - connected, played) + ' de quem tocou' : ''),
      tile('Já conectaram um teclado', keyboard.conectaram, 'aparelhos, desde que o app conta')),
    el('div', { class: 'dupla' },
      card('Com ou sem teclado', `Aparelhos que tocaram nos últimos ${range} dias`, played
        ? bars([['Com teclado', connected], ['Só na tela', played - connected]]) : el('p', { class: 'nota' }, 'Ninguém tocou no período.')),
      card('Por plataforma', '', played
        ? table(['Plataforma', 'Tocaram', 'Com teclado'], rows)
        : el('p', { class: 'nota' }, 'Ninguém tocou no período.'))),
    el('p', { class: 'nota' }, 'Conta aparelhos, não contas: o Google Analytics não sabe de quem é cada um. Quem tocou dos dois jeitos entra em Com teclado. '
      + 'Versões antigas do app, que não diziam como a pessoa tocou, ficam de fora. '
      + `Copiado do Google Analytics em ${new Date(saved.updated).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}.`)
  ]
}
