// The Google Analytics numbers, copied to Firestore every hour by the private repository
// of Piano Cascade. Events without a name here still show, with their code.
import { bars, card, daily, el, number, periodName, table, tile } from '/metricas/comum.js'

const eventNames = {
  // Automatic, from Google
  first_open: 'Primeira abertura', session_start: 'Início de sessão', screen_view: 'Tela vista',
  user_engagement: 'Tempo de uso', app_remove: 'App desinstalado (Android)', app_update: 'App atualizado',
  app_clear_data: 'Dados do app apagados', app_exception: 'Falha do app', os_update: 'Sistema atualizado',
  in_app_purchase: 'Compra vista pela loja (automático)', purchase: 'Compra concluída', ad_impression: 'Anúncio exibido',
  ad_click: 'Toque em anúncio', ad_query: 'Pedido de anúncio', ad_reward: 'Recompensa de anúncio', ad_load_failed: 'Anúncio não carregou',
  notification_receive: 'Notificação recebida', notification_open: 'Notificação aberta', notification_dismiss: 'Notificação dispensada',
  notification_foreground: 'Notificação com o app aberto', firebase_campaign: 'Veio de campanha', dynamic_link_app_open: 'Abertura por link',
  // Crashlytics, joined to the journeys
  crash_fatal: 'Falha que fechou o app', crash_anr: 'App travado', crash_non_fatal: 'Erro contornado pelo app',
  // Both apps
  screen_slow: 'Tela lenta',
  // Piano Cascade
  song_started: 'Música iniciada', song_left: 'Saiu no meio da música',
  full_version_offer_shown: 'Oferta da versão completa exibida', full_version_offer_closed: 'Oferta fechada',
  full_version_product_unavailable: 'Produto indisponível na loja', full_version_purchase_started: 'Compra iniciada',
  full_version_purchase_pending: 'Compra pendente', full_version_purchase_canceled: 'Compra cancelada',
  full_version_purchase_failed: 'Compra com erro', full_version_shop_error: 'Erro da loja',
  full_version_restore_started: 'Restauração iniciada', full_version_restored: 'Compra restaurada',
  full_version_nothing_to_restore: 'Nada para restaurar', free_limit_reached: 'Limite grátis atingido',
  song_read: 'Partitura lida', song_read_failed: 'Partitura não lida', song_name_asked: 'Nome da música pedido',
  score_shared: 'Pontuação compartilhada', game_finished: 'Música tocada até o fim', wait_changed: 'Espera alterada',
  metronome_started: 'Metrônomo ligado', sheet_mode_opened: 'Partitura aberta', sheet_mode_closed: 'Partitura fechada',
  sheet_mode_finished: 'Partitura terminada', sheet_mark_jumped: 'Marca da partitura pulou',
  sheet_mode_unavailable: 'Partitura indisponível', promotion_banner_shown: 'Banner exibido', promotion_banner_tapped: 'Banner tocado',
  notification_permission_asked: 'Permissão de notificação pedida', notification_permission: 'Resposta da permissão de notificação',
  notification_sent: 'Notificação enviada', notification_opened: 'Notificação aberta (app)', notification_failed: 'Notificação com erro',
  notification_settings_opened: 'Ajustes de notificação abertos', reminders_changed: 'Lembretes alterados', app_returned: 'Voltou depois de dias',
  review_check: 'Checagem do pedido de avaliação', review_requested: 'Avaliação pedida', review_unavailable: 'Avaliação indisponível',
  ad_skipped: 'Anúncio pulado pela avaliação', feedback_shown: 'Pergunta de opinião exibida', feedback_closed: 'Pergunta de opinião fechada',
  feedback_sent: 'Opinião enviada', feedback_failed: 'Opinião não enviada',
  midi_connected: 'Teclado conectado', midi_disconnected: 'Teclado desconectado', chords_played: 'Acordes tocados',
  // Calculadora
  simulate: 'Simulação', simulate_investment: 'Simulação de investimento',
  investment_type_changed: 'Tipo de investimento alterado', tax_type_changed: 'Tipo de taxa alterado', rate_alert_opened: 'Alerta de taxa aberto',
  remove_ads_offer_shown: 'Oferta sem anúncios exibida', remove_ads_offer_closed: 'Oferta fechada',
  remove_ads_product_unavailable: 'Produto indisponível na loja', remove_ads_store_unavailable: 'Loja indisponível',
  remove_ads_purchase_started: 'Compra iniciada', remove_ads_purchase_pending: 'Compra pendente',
  remove_ads_purchase_canceled: 'Compra cancelada', remove_ads_purchase_failed: 'Compra com erro',
  remove_ads_recover_failed: 'Recuperação com erro', remove_ads_restore_started: 'Restauração iniciada',
  remove_ads_restore_failed: 'Restauração com erro', remove_ads_restored: 'Compra restaurada',
  review_prompt_requested: 'Avaliação pedida', review_prompt_result: 'Resultado do pedido de avaliação',
  ad_skipped_for_review: 'Anúncio pulado pela avaliação', rate_alerts_offer_shown: 'Oferta de alertas exibida',
  rate_alerts_enable_tap: 'Toque em ativar alertas', rate_alerts_permission: 'Permissão dos alertas',
  rate_alerts_declined: 'Alertas recusados', rate_alerts_subscribed: 'Alertas ativados', rate_alerts_subscribe_failed: 'Alertas com erro'
}
const purchasePath = {
  'piano-cascade': ['free_limit_reached', 'full_version_offer_shown', 'full_version_product_unavailable', 'full_version_purchase_started', 'purchase',
    'full_version_purchase_pending', 'full_version_purchase_canceled', 'full_version_purchase_failed', 'full_version_restored'],
  calculadora: ['remove_ads_offer_shown', 'remove_ads_product_unavailable', 'remove_ads_store_unavailable', 'remove_ads_purchase_started', 'purchase',
    'remove_ads_purchase_pending', 'remove_ads_purchase_canceled', 'remove_ads_purchase_failed', 'remove_ads_restored']
}
const reviews = {
  'piano-cascade': ['review_check', 'review_requested', 'review_unavailable', 'ad_skipped'],
  calculadora: ['review_prompt_requested', 'review_prompt_result', 'ad_skipped_for_review']
}
// What the copy leaves out, from the surest sign to the least sure.
const testRules = {
  apple: 'TestFlight e revisão da Apple: iPhone com versão que ainda não estava à venda',
  revisor: 'Revisor da Apple depois da aprovação: iPhone ou iPad na região da sede da Apple',
  compra: 'Compra de teste da App Store',
  emulador: 'Emuladores: celulares simulados no computador',
  google: 'Teste automático do Google Play: modelo OnePlus8Pro'
}
const blue = 'var(--series-1)', orange = 'var(--series-2)'
const chosenEvent = {}

export const eventName = (code) => Object.hasOwn(eventNames, code) ? eventNames[code] : code
const known = (text, other) => !text || text === '(not set)' ? other : text
const sum = (values = []) => values.reduce((all, value) => all + value, 0)

/** Users by country, with everyone the store or the network hides in one row. */
function countries(rows) {
  const names = new Intl.DisplayNames('pt-BR', { type: 'region' })
  const found = new Map()
  for (const [id, people] of rows) {
    const name = /^[A-Z]{2}$/.test(id) ? names.of(id) : 'Não identificado'
    found.set(name, (found.get(name) || 0) + people)
  }
  return [...found].sort((a, b) => b[1] - a[1]).slice(0, 8)
}

function change(now, before, range) {
  // Today is not over yet: a percentage against a whole day would mislead.
  if (range === 1) return `ontem, o dia todo: ${number.format(before)}`
  if (!before) return ''
  const percent = Math.round((now / before - 1) * 100)
  return `${percent > 0 ? '+' : ''}${number.format(percent)}% contra os ${range} dias anteriores`
}

function eventsCard(app, data, period, points, range) {
  const events = period.eventos
  if (!events.length) return card('Eventos', '', el('p', { class: 'nota' }, 'Nenhum evento no período.'))
  const list = el('div', { class: 'eventos' }, table(['Evento', 'Vezes', 'Usuários'], events.map(([code, times, people]) => [
    el('span', {}, eventName(code), eventName(code) === code ? '' : el('small', {}, code)), times, people])))
  // The chart of one day would only repeat the table.
  if (range === 1) return card('Eventos', '', list)
  const codes = events.map(([code]) => code)
  const first = codes.includes(chosenEvent[app]) ? chosenEvent[app] : codes[0]
  const chart = el('div')
  const show = (code) => {
    chosenEvent[app] = code
    chart.replaceChildren(daily(points([data.eventos[code]]), [['Vezes', blue]], eventName(code) + ' por dia'))
  }
  const picker = el('select', { 'aria-label': 'Evento', on: { change: (event) => show(event.target.value) } },
    ...codes.map((code) => el('option', { value: code, selected: code === first }, eventName(code))))
  show(first)
  return el('section', { class: 'cartao' },
    el('div', { class: 'titulo' }, el('h2', {}, 'Eventos'), picker), chart, list)
}

function testsCard(tests, range) {
  if (!tests) return ''
  return card('Testes fora dos números', `O que cada regra tirou ${range === 1 ? 'hoje' : `nos últimos ${range} dias`}. O Google Analytics continua com tudo.`,
    el('div', { class: 'eventos' }, table(['Regra', 'Usuários', 'Eventos'],
      tests.map(([rule, people, events]) => [Object.hasOwn(testRules, rule) ? testRules[rule] : rule, people, events]))),
    el('p', { class: 'nota' }, 'Ainda contam: o seu próprio celular com a versão da loja e as compras com conta de teste do Google Play, '
      + 'que o Analytics não separa.'))
}

/** Which day is today for the Analytics, which may begin it at another hour, and how far it goes. */
export function todayNote({ dias: days, fuso: timeZone }) {
  const hourIn = (zone) => Number(new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', hourCycle: 'h23' }).format(Date.now()))
  const begins = timeZone ? (hourIn('America/Sao_Paulo') - hourIn(timeZone) + 24) % 24 : 0
  return el('p', { class: 'nota' }, `${periodName(1, days.at(-1))}. O Analytics leva algumas horas para mostrar o que acontece, então estes números ainda sobem.`
    + (begins ? ` Nele, o dia deste app começa às ${begins}h de Brasília.` : ''))
}

export function drawUsage(app, saved, range) {
  if (!saved) return [card('Uso do app', '', el('p', { class: 'nota' }, 'Os números do Analytics ainda não chegaram.'))]
  const { data, updated } = saved
  const period = data.periodos[range]
  const days = data.dias.slice(-range)
  const points = (lists) => days.map((day, i) => ({
    day, values: lists.map((list) => list?.[data.dias.length - range + i] || 0)
  }))
  const times = Object.fromEntries(period.eventos.map(([code, count]) => [code, count]))
  // The same sale can come as purchase, from the app, and as in_app_purchase, from Google.
  // Taking the larger of the two each day counts it once.
  const sales = (lists) => sum(points([lists.purchase, lists.in_app_purchase]).map((p) => Math.max(...p.values)))
  times.purchase = sales(data.eventos)
  const steps = (codes) => bars(codes.map((code) => [eventName(code), times[code] || 0]))
  const [users, fresh, sessions] = period.agora
  const [oldUsers, oldFresh, oldSessions] = period.antes
  const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: data.moeda })
  // With a filter, there is no period before.
  const compare = (now, before) => data.rotulo ? '' : change(now, before, range)
  const late = !data.rotulo && Date.now() - updated > 4 * 36e5
  return [
    late ? el('p', { class: 'alerta', role: 'status' }, 'A cópia do Analytics está atrasada. Os números abaixo podem estar velhos.') : '',
    range === 1 && !data.rotulo ? todayNote(data) : '',
    el('section', { class: 'numeros', 'aria-label': data.rotulo || periodName(range, data.dias.at(-1)) },
      tile('Usuários', users, compare(users, oldUsers)),
      tile('Novos usuários', fresh, compare(fresh, oldFresh)),
      tile('Aberturas', sessions, compare(sessions, oldSessions)),
      tile('Compras', times.purchase), tile('Receita', data.receita ? money.format(sales(data.receita)) : '—', data.receita ? '' : 'não dá para separar por filtro')),
    // The numbers above already say it when it is one day.
    range === 1 ? '' : el('div', { class: 'dupla' },
      card('Usuários por dia', '', daily(points([data.diario.usuarios, data.diario.novos]), [['Usuários', blue], ['Novos', orange]], 'Usuários por dia')),
      card('Aberturas por dia', '', daily(points([data.diario.sessoes]), [['Aberturas', blue]], 'Aberturas por dia'))),
    el('div', { class: 'dupla' },
      card('Caminho da compra', 'Quantas vezes cada passo aconteceu', steps(purchasePath[app] || ['purchase'])),
      card('Avaliação', 'As lojas não informam se a janela apareceu nem a nota.', steps(reviews[app] || []))),
    eventsCard(app, data, period, points, range),
    el('div', { class: 'dupla' },
      card('Plataforma', 'Usuários', bars(period.plataformas.map(([name, people]) => [known(name, 'Não identificada'), people]))),
      card('Versão do app', 'Usuários. Quem atualizou no período conta nas duas versões.',
        bars(period.versoes.slice(0, 8).map(([platform, version, people]) => [`${known(version, 'Não identificada')} · ${platform}`, people]))),
      card('País', 'Usuários', bars(countries(period.paises)))),
    testsCard(period.testes, range),
    data.rotulo ? '' : el('p', { class: 'nota' }, `Copiado do Google Analytics em ${new Date(updated).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}. `
      + 'A cópia é de hora em hora, mas o Analytics pode levar um dia ou mais para fechar os números, então hoje e ontem ainda sobem.')
  ]
}
