// Signs in with Google and reads the numbers of the apps and of their links. Who can read them is decided by
// scripts/firebase/firestore.rules, not here: the key below only identifies the project.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js'
import {
  getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut
} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js'
import { drawAccessories } from '/metricas/acessorios.js'
import { drawAds } from '/metricas/anuncios.js'
import { drawSubscriptions } from '/metricas/assinaturas.js'
import { el, periodName, unused } from '/metricas/comum.js'
import { drawReports } from '/metricas/denuncias.js'
import { active, applyFilters, drawFilters, mark } from '/metricas/filtros.js'
import { drawJourneys, drawToday } from '/metricas/jornadas.js'
import { drawLinks } from '/metricas/links.js'
import { drawFeedback } from '/metricas/opinioes.js'
import { drawRegions } from '/metricas/regioes.js'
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
const chosen = { view: 'uso', app: 'piano-cascade', range: 7, day: '', use: '', payer: '', sessions: '' }
// The views that can be split by day, by use, by who pays and by sessions.
const filtered = ['uso', 'jornadas', 'regioes', 'acessorios']

async function read(path) {
  const headers = { Authorization: 'Bearer ' + await auth.currentUser.getIdToken() }
  const answer = await fetch(base + path, { headers })
  if (!answer.ok) throw Object.assign(new Error('HTTP ' + answer.status), { status: answer.status })
  return answer.json()
}

/** Reports of nicknames. Who may see and rename is decided there, in functions/conta/painel.js of the Piano. */
const reviews = {
  'piano-cascade': async (data) => {
    const answer = await fetch('https://southamerica-east1-piano-cascade.cloudfunctions.net/revisarDenuncias', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + await auth.currentUser.getIdToken(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ data })
    })
    if (!answer.ok) throw new Error('HTTP ' + answer.status)
    return (await answer.json()).result
  }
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

const today = () => chosen.range === 1 && !chosen.day

/** Who goes on the map: always from the journeys, which know who was where. */
function mapped(paths) {
  if (!paths) return null
  // Nobody has a journey today: the map goes with what the Analytics counts.
  if (today()) return { users: [], label: periodName(1) }
  const { usuarios: users, rotulo: label } = applyFilters(paths, chosen).paths.data
  return { users, label }
}

function draw(data) {
  // Today cannot be split: see drawFilters.
  if (today()) Object.assign(chosen, { use: '', payer: '', sessions: '' })
  const filters = filtered.includes(chosen.view) && uses(chosen.view, data.app)
  // The filters come from the journeys: without them, there is nothing to split.
  const { usage, paths, range, now } = filters && data.paths && active(chosen)
    ? applyFilters(data.paths, chosen, data.usage?.data.moeda) : { usage: data.usage, paths: data.paths, range: chosen.range }
  const pick = (options, field) => options.map(([value, name]) => el('button', {
    'aria-pressed': String(chosen[field] === value && !(field === 'range' && filters && chosen.day)),
    class: field === 'view' && !uses(value, data.app) ? 'sem-uso' : null,
    // A chosen day is its own period.
    on: { click: () => { chosen[field] = value; if (field === 'range') chosen.day = ''; draw(data) } }
  }, name))
  panel.replaceChildren(
    el('header', { class: 'topo' }, el('h1', {}, 'Métricas'),
      el('select', { 'aria-label': 'App', on: { change: (event) => show(event.target.value) } },
        ...data.apps.map((app) => el('option', { value: app, selected: app === data.app }, appNames[app] || app))),
      el('button', { on: { click: () => show(data.app) } }, 'Atualizar'), el('button', { on: { click: () => signOut(auth) } }, 'Sair')),
    el('p', { class: 'nota', role: 'status', 'data-erro': '' }),
    el('nav', { class: 'escolhas', 'aria-label': 'O que ver' },
      el('div', {}, ...pick([['uso', 'Uso do app'], ['jornadas', 'Jornadas'], ['regioes', 'Regiões'], ['links', 'Cliques nos links'], ...Object.entries(modules).map(([view, { name }]) => [view, name])], 'view')),
      el('div', {}, ...pick([[1, 'Hoje'], [7, '7 dias'], [30, '30 dias'], [90, '90 dias']], 'range'))),
    ...(filters ? drawFilters(data.paths, chosen, (values) => { Object.assign(chosen, values); draw(data) }) : []),
    ...(!uses(chosen.view, data.app) ? unused(modules[chosen.view].name)
      : chosen.view === 'uso' ? drawUsage(data.app, usage, range)
      : chosen.view === 'jornadas' && today() ? drawToday(usage, data.places?.data.aparelhos)
      : chosen.view === 'jornadas' ? drawJourneys(data.app, paths, range, data.links.days, now)
      : chosen.view === 'regioes' ? drawRegions(usage, range, mapped(data.paths), data.places?.data.aparelhos)
      : chosen.view === 'assinaturas' ? drawSubscriptions(data.subscriptions, chosen.range)
      : chosen.view === 'anuncios' ? drawAds(data.app, data.ads, chosen.range, appNames, data.usage)
      : chosen.view === 'acessorios' ? drawAccessories(usage, range, paths)
      : chosen.view === 'links' ? drawLinks(data.links, chosen.range)
      : chosen.view === 'denuncias' ? drawReports(reviews[data.app]) : drawFeedback(data.messages, chosen.range, data.usage?.data)))
}

function ask(message) {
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
    if (app !== chosen.app) Object.assign(chosen, { day: '', use: '', payer: '', sessions: '' })
    chosen.app = app
    document.getElementById('entrada').hidden = true
    panel.hidden = false
    draw(data)
  } catch (error) {
    if (error.status === 403) {
      await signOut(auth)
      // After the sign-out message, so this one stays.
      setTimeout(() => ask('Esta conta não tem acesso aos números.'))
    } else if (panel.hidden) {
      ask('Não deu para carregar os números. Tente de novo.')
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
    ask(error.code === 'auth/popup-blocked'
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
    ask('Só para quem tem acesso.')
  }
})
