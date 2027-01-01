// Signs in with Google and reads the numbers of the apps and of their links. Who can read them is decided by
// scripts/firebase/firestore.rules, not here: the key below only identifies the project.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js'
import {
  getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut
} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js'
import { drawAccessories } from '/metricas/acessorios.js'
import { drawAds } from '/metricas/anuncios.js'
import { drawSubscriptions } from '/metricas/assinaturas.js'
import { drawCalendar } from '/metricas/calendario.js'
import { dayIn, daysBetween, el, periodName, plusDays, setPeriod, unused } from '/metricas/comum.js'
import { drawReports } from '/metricas/denuncias.js'
import { active, applyFilters, copyDays, drawFilters, mark } from '/metricas/filtros.js'
import { drawJourneys, drawWithoutJourneys } from '/metricas/jornadas.js'
import { drawLinks } from '/metricas/links.js'
import { drawFeedback } from '/metricas/opinioes.js'
import { drawRegions, within } from '/metricas/regioes.js'
import { drawUsage } from '/metricas/uso.js'

const auth = getAuth(initializeApp({
  apiKey: 'AIzaSyAZ2bS31hidjTZSGMC9JF6tLqnzhxLBRr8',
  authDomain: 'piano-cascade.firebaseapp.com',
  projectId: 'piano-cascade',
  appId: '1:74499531548:web:152f0b1567516e6497d0d9'
}))
const base = 'https://firestore.googleapis.com/v1/projects/piano-cascade/databases/(default)/documents/'
const notice = document.getElementById('aviso')
const enter = document.getElementById('entrar')
const panel = document.getElementById('painel')
const appNames = { 'piano-cascade': 'Piano Cascade', calculadora: 'Calculadora Renda Fixa', teste: 'Testes' }
// Every module is there for every app. Here, the apps that already have the ones that depend on the app itself;
// in the others, they are empty.
const modules = {
  assinaturas: { name: 'Assinaturas', apps: ['piano-cascade'] },
  anuncios: { name: 'Anúncios', apps: ['piano-cascade', 'calculadora'] },
  opinioes: { name: 'Opiniões', apps: ['piano-cascade', 'teste'] },
  denuncias: { name: 'Denúncias', apps: ['piano-cascade'] },
  acessorios: { name: 'Acessórios', apps: ['piano-cascade'] }
}
const uses = (view, app) => !modules[view] || modules[view].apps.includes(app)
const chosen = { view: 'uso', app: 'piano-cascade', range: 7, from: '', to: '', use: '', payer: '', sessions: '' }
// The views that can be split by use, by who pays and by sessions.
const filtered = ['uso', 'jornadas', 'regioes', 'acessorios']

async function read(path) {
  const headers = { Authorization: 'Bearer ' + await auth.currentUser.getIdToken() }
  const answer = await fetch(base + path, { headers })
  if (!answer.ok) throw Object.assign(new Error('HTTP ' + answer.status), { status: answer.status })
  return answer.json()
}

/** Asks a function of the Piano server, which decides who may use it. */
async function ask(name, data) {
  const answer = await fetch('https://southamerica-east1-piano-cascade.cloudfunctions.net/' + name, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + await auth.currentUser.getIdToken(), 'Content-Type': 'application/json' },
    body: JSON.stringify({ data })
  })
  if (!answer.ok) throw new Error('HTTP ' + answer.status)
  return (await answer.json()).result
}

/** Reports of nicknames. Who may see and rename is decided there, in functions/conta/painel.js of the Piano. */
const reviews = { 'piano-cascade': (data) => ask('revisarDenuncias', data) }

// The days chosen in the calendar, already read: the copy only has the ready periods, and who used the app on two
// days counts once. Read again with each update.
const periods = new Map()
const longest = 366

/** { usage, devices } of the days chosen, or what to show meanwhile. */
function readPeriod(data, { from, to, size }, redraw) {
  const note = (...text) => ({ wait: [el('p', { class: 'nota', role: 'status' }, ...text)] })
  if (size > longest) return note(`Escolha no máximo ${longest} dias.`)
  const key = [data.app, from, to].join()
  const known = periods.get(key)
  if (known?.failed) return note('Não deu para ler este período. ', el('button', { on: { click: () => { periods.delete(key); redraw() } } }, 'Tentar de novo'))
  if (known?.usage) return known
  if (!known) {
    periods.set(key, {})
    ask('consultarMetricas', { app: data.app, de: from, ate: to }).then(({ dados: usage }) => {
      const people = new Map(usage.pessoas.map(([country, state, city, code, platform, total]) => [[country, state, city, code, platform.toUpperCase()].join('|'), total]))
      periods.set(key, {
        usage: { data: usage, updated: Date.now() },
        devices: (data.places?.data.aparelhos || []).map((device) => ({ ...device, pessoas: { [size]: people.get([...device.lugar, device.codigo, device.plataforma].join('|')) } }))
      })
    }, () => periods.set(key, { failed: true })).then(redraw)
  }
  return note('Lendo o período no Google Analytics. Leva alguns segundos…')
}

async function documentsOf(path) {
  const all = []
  let page = ''
  do {
    const { documents = [], nextPageToken = '' } = await read(path + '?pageSize=300&pageToken=' + encodeURIComponent(page))
    all.push(...documents)
    page = nextPageToken
  } while (page)
  return all
}

async function list(path) {
  return Object.fromEntries((await documentsOf(path)).map(({ name, fields = {} }) => [
    name.split('/').pop(),
    Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, Number(value.integerValue ?? value.doubleValue ?? 0)]))
  ]))
}

async function usage(app) {
  try {
    const { fields } = await read('metricas/' + app)
    return { data: JSON.parse(fields.dados.stringValue), updated: Date.parse(fields.atualizado.timestampValue) }
  } catch (error) {
    if (error.status === 404) return null
    throw error
  }
}

async function feedback(app) {
  return (await documentsOf('feedback/' + app + '/mensagens')).map(({ fields, createTime }) => ({
    score: Number(fields.nota.integerValue),
    text: fields.texto.stringValue,
    version: fields.versao.stringValue,
    system: fields.sistema.stringValue,
    language: fields.idioma.stringValue,
    at: Date.parse(createTime)
  })).sort((a, b) => b.at - a.at)
}

async function load(app) {
  const [apps, saved, paths, places, subscriptions, days, sources, messages, ...ads] = await Promise.all(
    [list('links'), usage(app), usage(app + '-jornadas').then(mark), usage(app + '-lugares'), usage(app + '-assinaturas'), list('links/' + app + '/dias'), list('links/' + app + '/origens'), feedback(app),
      ...modules.anuncios.apps.map((name) => usage(name + '-anuncios'))])
  // Always here, even before their first click.
  const names = [...new Set(['piano-cascade', 'calculadora', ...Object.keys(apps)])]
  return { apps: names, app, usage: saved, paths, places, subscriptions, messages, ads: Object.fromEntries(modules.anuncios.apps.map((name, i) => [name, ads[i]])), links: { total: apps[app] || {}, days, sources } }
}

let drawn
function draw(data) {
  drawn = data
  const last = data.usage?.data.dias.at(-1) || dayIn(Date.now())
  // Today alone is the ready period, which does not have to be read.
  if (chosen.from === last && chosen.to === last) Object.assign(chosen, { range: 1, from: '', to: '' })
  const { from, to } = chosen
  const range = from ? daysBetween(from, to) : chosen.range
  setPeriod({ size: range, from, to })
  // The days to take from the daily copy, which has neither today nor the days before the export.
  const dates = from ? { from, to } : range === 1 ? { from: last, to: last } : null
  const copy = copyDays(data.paths)
  const covered = Boolean(copy) && (!dates || (dates.from <= copy.to && dates.to >= copy.from))
  if (!covered) Object.assign(chosen, { use: '', payer: '', sessions: '' })
  const filters = filtered.includes(chosen.view) && uses(chosen.view, data.app)
  // The filters come from the journeys: without them, there is nothing to split.
  const journeys = data.paths && applyFilters(data.paths, { ...chosen, range, ...dates }, data.usage?.data.moeda)
  const split = filters && data.paths && active(chosen)
  const read = filters && !split && from ? readPeriod(data, { from, to, size: range }, () => { if (drawn === data) draw(data) }) : {}
  const usage = split ? journeys.usage : read.usage || data.usage
  const devices = read.devices || data.places?.data.aparelhos
  const paths = split || (dates && covered) ? journeys.paths : data.paths
  // Of the days chosen, the ones after the copy.
  const waiting = () => split || !from || to <= copy.to || !read.usage ? [] : within(devices, range, usage.data)
    .map((device) => ({ ...device, people: 1, uso: device.uso.filter(([at]) => dayIn(at) > copy.to), eventos: device.eventos.filter(([at]) => dayIn(at) > copy.to) }))
    .filter((device) => device.eventos.length)
  const change = (values) => { Object.assign(chosen, values); draw(data) }
  const pick = (options, field) => options.map(([value, name]) => el('button', {
    'aria-pressed': String(chosen[field] === value && !(field === 'range' && from)),
    class: field === 'view' && !uses(value, data.app) ? 'sem-uso' : null,
    on: { click: () => change({ [field]: value, ...(field === 'range' && { from: '', to: '' }) }) }
  }, name))
  const yesterday = plusDays(last, -1)
  const [today, ...others] = pick([[1, 'Hoje'], [7, '7 dias'], [30, '30 dias'], [90, '90 dias']], 'range')
  const date = (label, value, action) => el('label', {}, label, el('input', { type: 'date', value, min: '2020-01-01', max: last,
    on: { change: ({ target }) => { if (target.validity.valid) change(target.value ? action(target.value) : { from: '', to: '' }) } } }))
  const body = () => !uses(chosen.view, data.app) ? unused(modules[chosen.view].name)
    : read.wait ? read.wait
    : chosen.view === 'uso' ? drawUsage(data.app, usage, range)
    : chosen.view === 'jornadas' && data.paths && !covered ? drawWithoutJourneys(usage, range, devices, data.paths)
    : chosen.view === 'jornadas' ? drawJourneys(data.app, paths, range, data.links.days, split || dates ? journeys?.now : undefined, waiting())
    : chosen.view === 'regioes' ? drawRegions(usage, range, journeys && { users: journeys.paths.data.usuarios, label: dates ? periodName() : journeys.paths.data.rotulo }, devices)
    : chosen.view === 'assinaturas' ? drawSubscriptions(data.subscriptions, range)
    : chosen.view === 'anuncios' ? drawAds(data.app, data.ads, range, appNames, data.usage)
    : chosen.view === 'acessorios' ? drawAccessories(usage, range, covered ? paths : null)
    : chosen.view === 'links' ? drawLinks(data.links, range)
    : chosen.view === 'denuncias' ? drawReports(reviews[data.app]) : drawFeedback(data.messages, range, data.usage?.data)
  panel.replaceChildren(
    el('header', { class: 'topo' }, el('h1', {}, 'Métricas'),
      el('select', { 'aria-label': 'App', on: { change: (event) => show(event.target.value) } },
        ...data.apps.map((app) => el('option', { value: app, selected: app === data.app }, appNames[app] || app))),
      el('button', { on: { click: () => show(data.app) } }, 'Atualizar'), el('button', { on: { click: () => signOut(auth) } }, 'Sair')),
    el('p', { class: 'nota', role: 'status', 'data-erro': '' }),
    el('nav', { class: 'escolhas', 'aria-label': 'O que ver' },
      el('div', {}, ...pick([['uso', 'Uso do app'], ['jornadas', 'Jornadas'], ['regioes', 'Regiões'], ['links', 'Cliques nos links'], ...Object.entries(modules).map(([view, { name }]) => [view, name])], 'view')),
      el('div', {}, today, el('button', { 'aria-pressed': String(from === yesterday && to === yesterday), on: { click: () => change({ from: yesterday, to: yesterday }) } }, 'Ontem'), ...others)),
    el('div', { class: 'periodo' }, drawCalendar({ from: from || plusDays(last, 1 - range), to: to || last, last }, (start, end) => change({ from: start, to: end })),
      el('div', { class: 'filtros', role: 'group', 'aria-label': 'Datas do período' },
      // One date alone is one day. The other one then makes it longer.
      date('De', from, (day) => ({ from: day, to: !to || from === to || to < day ? day : to })),
      date('Até', to, (day) => ({ from: !from || from > day ? day : from, to: day })),
      el('p', { class: 'nota' }, 'Toque em um dia ou arraste para o lado sobre vários. Para um período de mais de um mês, use De e Até.'))),
    ...(filters ? drawFilters(data.paths, chosen, covered, change) : []),
    ...body())
}

function welcome(message) {
  panel.hidden = true
  document.getElementById('entrada').hidden = false
  notice.textContent = message
  enter.hidden = false
  enter.disabled = false
}

async function show(app = chosen.app) {
  try {
    const data = await load(app)
    // What one app has to filter by, another may not have.
    if (app !== chosen.app) Object.assign(chosen, { use: '', payer: '', sessions: '' })
    chosen.app = app
    periods.clear()
    document.getElementById('entrada').hidden = true
    panel.hidden = false
    draw(data)
  } catch (error) {
    if (error.status === 403) {
      await signOut(auth)
      // After the sign-out message, so this one stays.
      setTimeout(() => welcome('Esta conta não tem acesso aos números.'))
    } else if (panel.hidden) {
      welcome('Não deu para carregar os números. Tente de novo.')
    } else {
      panel.querySelector('[data-erro]').textContent = 'Não deu para atualizar. Tente de novo.'
    }
  }
}

enter.addEventListener('click', async () => {
  enter.disabled = true
  try {
    if (auth.currentUser) await show()
    else await signInWithPopup(auth, new GoogleAuthProvider())
  } catch (error) {
    welcome(error.code === 'auth/popup-blocked'
      ? 'O navegador bloqueou a janela do Google. Permita e tente de novo.'
      : 'O login não terminou. Tente de novo.')
  }
})

onAuthStateChanged(auth, (user) => {
  if (user) {
    notice.textContent = 'Carregando os números…'
    enter.hidden = true
    show()
  } else {
    welcome('Só para quem tem acesso.')
  }
})
