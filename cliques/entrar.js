// Signs in with Google and reads the click counters. Who can read them is decided by
// scripts/firebase/firestore.rules, not here: the key below only identifies the project.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js'
import {
  getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut
} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js'
import { draw } from '/cliques/painel.js'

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

async function list(path) {
  const headers = { Authorization: 'Bearer ' + await auth.currentUser.getIdToken() }
  const found = {}
  let page = ''
  do {
    const answer = await fetch(base + path + '?pageSize=300&pageToken=' + encodeURIComponent(page), { headers })
    if (!answer.ok) throw Object.assign(new Error('HTTP ' + answer.status), { status: answer.status })
    const { documents = [], nextPageToken = '' } = await answer.json()
    for (const { name, fields = {} } of documents) {
      found[name.split('/').pop()] = Object.fromEntries(
        Object.entries(fields).map(([key, value]) => [key, Number(value.integerValue ?? value.doubleValue ?? 0)]))
    }
    page = nextPageToken
  } while (page)
  return found
}

async function load(app) {
  const apps = await list('links')
  const names = Object.keys(apps).filter((name) => name !== 'teste').concat('teste' in apps ? 'teste' : [])
  const chosen = names.includes(app) ? app : names[0]
  const [days, sources] = chosen
    ? await Promise.all([list('links/' + chosen + '/dias'), list('links/' + chosen + '/origens')])
    : [{}, {}]
  return { apps: names, app: chosen, total: apps[chosen] || {}, days, sources }
}

function ask(message) {
  panel.hidden = true
  document.getElementById('entrada').hidden = false
  notice.textContent = message
  enter.hidden = false
  enter.disabled = false
}

async function show(app) {
  try {
    const data = await load(app)
    document.getElementById('entrada').hidden = true
    panel.hidden = false
    draw(panel, data, { choose: show, leave: () => signOut(auth) })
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
