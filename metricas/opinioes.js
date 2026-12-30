// What people wrote inside the app. The text comes from anyone, so it only goes in as text.
import { bars, card, el, table, tile } from '/metricas/comum.js'

const systems = { ios: 'iPhone', android: 'Android' }
const when = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' })
const average = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 })

/** messages: [{ score, text, version, system, language, at }], newest first. */
export function drawFeedback(messages, range, now = Date.now()) {
  if (!messages.length) return [card('Opiniões', '', el('p', { class: 'nota' }, 'Nenhuma opinião ainda. O app pergunta no fim de uma música, no lugar de um anúncio.'))]
  const recent = messages.filter((message) => now - message.at < range * 864e5)
  const period = `nos últimos ${range} dias`
  const scores = recent.map((message) => message.score)
  const total = scores.reduce((sum, score) => sum + score, 0)
  return [
    el('section', { class: 'numeros', 'aria-label': `Últimos ${range} dias` },
      tile('Respostas', recent.length, period),
      tile('Nota média', recent.length ? average.format(total / recent.length) : '—', 'de 0 a 10'),
      tile('Com texto', recent.filter((message) => message.text).length, period)),
    card('Notas', `Quantas respostas de cada nota ${period}`,
      bars(Array.from({ length: 11 }, (_, i) => [String(10 - i), scores.filter((score) => score === 10 - i).length]))),
    card('O que escreveram', '', recent.length
      ? el('div', { class: 'opinioes' }, table(['Data', 'Nota', 'Opinião', 'Aparelho', 'Versão', 'Idioma'], recent.map((message) =>
        [when.format(message.at), message.score, message.text || '—', systems[message.system] || message.system, message.version, message.language])))
      : el('p', { class: 'nota' }, `Nenhuma ${period}.`))
  ]
}
