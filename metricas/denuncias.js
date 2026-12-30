// Nicknames reported in the apps, waiting for review. They come from anyone, so they only go in as text.
import { card, el, number } from '/metricas/comum.js'

const when = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' })
const count = ({ total, ultima }) => `${number.format(total)} ${total === 1 ? 'denúncia' : 'denúncias'}`
  + (ultima ? `, a última em ${when.format(ultima)}` : '')
const note = (text) => el('p', { class: 'nota', role: 'status' }, text)

/**
 * call(data) asks the server, which decides who may use this. Without it, the app has no
 * nicknames. The list is read when the tab opens, so it does not slow down the others.
 */
export function drawReports(call) {
  if (!call) return [card('Denúncias', '', note('Nenhuma denúncia.'))]
  const box = el('div', {}, note('Carregando…'))

  async function load(message = '') {
    try {
      const { denuncias } = await call({ acao: 'listar' })
      box.replaceChildren(message ? note(message) : '', denuncias.length
        ? el('ul', { class: 'denuncias' }, ...denuncias.map((report) => el('li', {},
          el('div', {}, el('b', {}, report.apelido), el('small', {}, count(report))), choices(report))))
        : note('Nenhuma denúncia esperando revisão.'))
    } catch (error) {
      box.replaceChildren(note('Não deu para carregar as denúncias.'), el('button', { on: { click: () => load() } }, 'Tentar de novo'))
    }
  }

  function choices({ uid, apelido }) {
    const cell = el('div', { class: 'acoes' })
    const act = async (acao, done) => {
      cell.replaceChildren('Salvando…')
      try {
        await load(done(await call({ acao, uid })))
      } catch (error) {
        cell.replaceChildren('Não deu certo. ', el('button', { on: { click: start } }, 'Voltar'))
      }
    }
    const start = () => cell.replaceChildren(
      el('button', { on: { click: () => act('manter', () => `“${apelido}” foi mantido.`) } }, 'Manter'),
      el('button', { on: { click: sure } }, 'Trocar nome'))
    // It cannot be undone, so it asks first.
    const sure = () => cell.replaceChildren('Vira “pianista” e não volta. ',
      el('button', { on: { click: () => act('trocar', (answer) => `“${apelido}” agora é “${answer.apelido}”.`) } }, 'Trocar'),
      el('button', { on: { click: start } }, 'Cancelar'))
    start()
    return cell
  }

  load()
  return [card('Denúncias', 'Apelidos denunciados que esperam revisão. Um apelido mantido só volta à lista se alguém mais denunciar.', box)]
}
