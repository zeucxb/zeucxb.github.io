// The month where the period is chosen: a tap is one day, and dragging over the days is all of them.
import { daysBetween, datesName, el, fullDay, plusDays } from '/metricas/comum.js'

const monthName = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const first = '2020-01'
// Stays where it was left, until the period changes somewhere else.
let month, seen

const monthsFrom = (from, count) => {
  const [year, number] = from.split('-').map(Number)
  return new Date(Date.UTC(year, number - 1 + count, 1)).toISOString().slice(0, 7)
}

/** from, to: the days lit, also the ones of a ready period; last: the last day there is. */
export function drawCalendar({ from, to, last }, choose) {
  if (seen !== from + to) [month, seen] = [to.slice(0, 7), from + to]
  const box = el('section', { class: 'calendario', 'aria-label': 'Calendário' })
  const label = el('p', { class: 'nota', role: 'status' })

  const draw = () => {
    const start = month + '-01'
    const count = daysBetween(start, monthsFrom(month, 1) + '-01') - 1
    // Whole weeks, with the days of the months beside it: a week that crosses the month is one drag too.
    const before = new Date(start).getUTCDay()
    const days = Array.from({ length: Math.ceil((before + count) / 7) * 7 }, (_, i) => plusDays(start, i - before))
    const cells = new Map(days.map((day) => [day, el('button', { type: 'button', 'data-dia': day, class: day.startsWith(month) ? '' : 'vizinho', disabled: day > last, 'aria-label': fullDay(day),
      // The pointer is dealt with below. This is the keyboard and the screen reader.
      on: { click: (event) => { if (!event.detail) choose(day, day) } } }, String(Number(day.slice(8))))]))
    const light = (a, b) => {
      for (const [day, cell] of cells) {
        cell.setAttribute('aria-pressed', String(day >= a && day <= b))
        cell.classList.toggle('ponta', day === a || day === b)
      }
      label.textContent = datesName(a, b) + (a === b ? '' : ` · ${daysBetween(a, b)} dias`)
    }
    const grid = el('div', { class: 'dias' }, ...days.map((day) => cells.get(day)))

    let held = null, reached = null
    const under = ({ clientX, clientY }) => {
      const cell = document.elementFromPoint(clientX, clientY)?.closest('[data-dia]')
      return cell && grid.contains(cell) && !cell.disabled ? cell.dataset.dia : null
    }
    const sorted = () => held < reached ? [held, reached] : [reached, held]
    grid.addEventListener('pointerdown', (event) => {
      if (held || event.button) return
      held = reached = under(event)
      if (!held) return
      grid.setPointerCapture(event.pointerId)
      light(held, held)
    })
    grid.addEventListener('pointermove', (event) => {
      const day = held && under(event)
      if (!day || day === reached) return
      reached = day
      light(...sorted())
    })
    grid.addEventListener('pointerup', () => {
      if (!held) return
      const chosen = sorted()
      held = null
      // The month on screen has the days just chosen, so it stays.
      seen = chosen.join('')
      choose(...chosen)
    })
    // A finger that goes up or down is scrolling the page (touch-action), and the choice stays as it was.
    grid.addEventListener('pointercancel', () => { held = null; light(from, to) })

    const turn = (text, name, step, off) => el('button', { type: 'button', 'aria-label': name, disabled: off, on: { click: () => { month = monthsFrom(month, step); draw() } } }, text)
    box.replaceChildren(
      el('div', { class: 'mes' }, turn('‹', 'Mês anterior', -1, month <= first), el('b', {}, monthName.format(new Date(start))),
        turn('›', 'Próximo mês', 1, month >= last.slice(0, 7))),
      el('div', { class: 'dias semana', 'aria-hidden': 'true' }, ...'DSTQQSS'.split('').map((letter) => el('span', {}, letter))), grid, label)
    light(from, to)
  }
  draw()
  return box
}
