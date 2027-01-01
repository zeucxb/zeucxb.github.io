// How many people use the app with something plugged into the device, like a keyboard. The same for every app.
import { bars, card, daily, el, number, tile } from '/metricas/comum.js'

// The events each app sends when one is plugged in and out.
const events = { 'piano-cascade': ['midi_connected', 'midi_disconnected'] }
const blue = 'var(--series-1)', orange = 'var(--series-2)'

export function drawAccessories(app, saved, range) {
  const period = saved?.data.periodos[range]
  if (!period?.acessorio) return [card('Acessórios', '', el('p', { class: 'nota' }, 'Os números dos acessórios ainda não chegaram.'))]
  const { data, updated } = saved
  const { total: [people, times], com: [peopleWith, timesWith] } = period.acessorio
  const share = (part, all) => all ? `${number.format(Math.round(part / all * 100))}% ` : ''
  const [plugged, unplugged] = events[app] || []
  const start = data.dias.length - range
  const points = data.dias.slice(-range).map((day, i) => ({
    day, values: [plugged, unplugged].map((code) => data.eventos[code]?.[start + i] || 0)
  }))
  const connected = period.eventos.find(([code]) => code === plugged)?.[2] || 0
  return [
    Date.now() - updated > 4 * 36e5
      ? el('p', { class: 'alerta', role: 'status' }, 'A cópia do Analytics está atrasada. Os números abaixo podem estar velhos.') : '',
    el('section', { class: 'numeros', 'aria-label': `Últimos ${range} dias` },
      tile('Usaram com acessório', peopleWith, `${share(peopleWith, people)}de ${number.format(people)} pessoas`),
      tile('Só sem acessório', people - peopleWith, 'pessoas'),
      tile('Usos com acessório', timesWith, `${share(timesWith, times)}de ${number.format(times)} usos`),
      tile('Conectaram um', connected, 'pessoas, mesmo sem usar depois')),
    el('div', { class: 'dupla' },
      card('Pessoas', 'Quem usou dos dois jeitos conta em Com acessório', bars([['Com acessório', peopleWith], ['Só sem acessório', people - peopleWith]])),
      card('Usos', '', bars([['Com acessório', timesWith], ['Sem acessório', times - timesWith]]))),
    card('Conexões por dia', 'Abrir o app com o acessório já ligado também conta como conexão',
      daily(points, [['Conectou', blue], ['Desconectou', orange]], 'Conexões por dia')),
    el('p', { class: 'nota' }, 'Acessório é o que a pessoa liga ao aparelho para usar o app. Cada pessoa é uma instalação do app. '
      + 'Só entram as versões que já informam isso, e os testes ficam fora, como em Uso do app.')
  ]
}
