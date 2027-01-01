// What people wrote inside the app. The text comes from anyone, so it only goes in as text.
import { bars, card, chosenDates, dayIn, el, inPeriod, isToday, periodName, table, tile } from '/metricas/comum.js'

const systems = { ios: 'iPhone', android: 'Android' }
const when = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' })
const average = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 })

/** The hour as Google Analytics writes it, like 2026122915, in the time zone of the app there. */
function hour(at, timeZone) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23'
  }).formatToParts(at)
  return ['year', 'month', 'day', 'hour'].map((type) => parts.find((part) => part.type === type).value).join('')
}

/**
 * Whether an opinion came from a version not on sale yet: only the makers, the store reviewers and their robots
 * had it. The App Store says when each version came out; for Google Play, it is when the first person used it.
 * Without the copy of the Analytics there is no way to tell, so every opinion counts.
 */
export function isTest({ system, version, at }, usage) {
  if (!usage) return false
  if (system === 'ios') return !(at >= Date.parse(usage.lancamentos?.[version]))
  // A copy made before this existed.
  if (!usage.primeiroUso) return !usage.periodos[90].versoes.some(([name, seen]) => name === 'Android' && seen === version)
  return !(hour(at, usage.fuso) >= usage.primeiroUso[version])
}

const list = (messages) => el('div', { class: 'opinioes' }, table(['Data', 'Nota', 'Opinião', 'Aparelho', 'Versão', 'Idioma'],
  messages.map((message) => [when.format(message.at), message.score, message.text || '—', systems[message.system] || message.system,
    message.version, message.language])))

/** messages: [{ score, text, version, system, language, at }], newest first. usage: the copy of the Analytics, or null. */
export function drawFeedback(messages, range, usage, now = Date.now()) {
  if (!messages.length) return [card('Opiniões', '', el('p', { class: 'nota' }, 'Nenhuma opinião ainda.'))]
  const dates = chosenDates() || (isToday() && { from: dayIn(now), to: dayIn(now) })
  const recent = messages.filter(({ at }) => dates ? dayIn(at) >= dates.from && dayIn(at) <= dates.to : now - at < range * 864e5)
  const tests = recent.filter((message) => isTest(message, usage))
  const real = recent.filter((message) => !tests.includes(message))
  const period = inPeriod()
  const scores = real.map((message) => message.score)
  const total = scores.reduce((sum, score) => sum + score, 0)
  return [
    el('section', { class: 'numeros', 'aria-label': periodName() },
      tile('Respostas', real.length, period),
      tile('Nota média', real.length ? average.format(total / real.length) : '—', 'de 0 a 10'),
      tile('Com texto', real.filter((message) => message.text).length, period),
      tile('De teste', tests.length, 'fora da média')),
    card('Notas', `Quantas respostas de cada nota ${period}`,
      bars(Array.from({ length: 11 }, (_, i) => [String(10 - i), scores.filter((score) => score === 10 - i).length]))),
    card('O que escreveram', '', real.length ? list(real) : el('p', { class: 'nota' }, `Nenhuma ${period}.`)),
    tests.length ? card('Opiniões de teste', 'De versões que ainda não estavam à venda: os nossos aparelhos, a revisão das lojas e os robôs delas. '
      + 'Logo que uma versão sai, uma opinião de verdade pode ficar aqui por algumas horas, até o Analytics contar a primeira pessoa.',
      el('details', {}, el('summary', {}, 'Ver todas'), list(tests))) : ''
  ]
}
