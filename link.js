// Counts clicks on the store link pages, with no cookies and no personal data: only
// "+1" on a counter in Firestore (project piano-cascade, collection "links").
//
// To use it on another page: <script src="/link.js" data-app="calculadora" defer></script>
// and data-store="app_store" or "google_play" on each store button. The app must be in
// scripts/firebase/firestore.rules.
(function () {
  var app = document.currentScript.getAttribute('data-app')
  // Anything outside the real site goes to the test counter.
  if (location.hostname !== 'cxb.app' || /[?&]teste\b/.test(location.search)) app = 'teste'
  var root = 'projects/piano-cascade/databases/(default)/documents'
  var url = 'https://firestore.googleapis.com/v1/' + root + ':commit'

  function day() {
    var now = new Date(Date.now() - 3 * 60 * 60 * 1000) // São Paulo
    return now.toISOString().slice(0, 10)
  }

  function add(fields) {
    try {
      var plus = fields.map(function (field) {
        return { fieldPath: field, increment: { integerValue: '1' } }
      })
      var page = root + '/links/' + app
      var body = JSON.stringify({
        writes: [page, page + '/dias/' + day()].map(function (doc) {
          return { transform: { document: doc, fieldTransforms: plus } }
        })
      })
      // A beacon is still delivered after the page leaves for the store.
      if (navigator.sendBeacon && navigator.sendBeacon(url, body)) return
      fetch(url, { method: 'POST', body: body, keepalive: true }).catch(function () {})
    } catch (e) {}
  }

  var ua = navigator.userAgent || ''
  // Previews made by apps and search engines are not people.
  if (/bot\b|crawl|spider|preview|facebookexternalhit|headless/i.test(ua)) return
  var iphone = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)
  var entry = performance.getEntriesByType && performance.getEntriesByType('navigation')[0]
  // Coming back from the store or reloading is not another click.
  if (!entry || entry.type === 'navigate' || entry.type === 'prerender') {
    add(['total', iphone ? 'iphone' : /Android/i.test(ua) ? 'android' : 'computador'])
  }
  document.addEventListener('click', function (event) {
    var button = event.target.closest && event.target.closest('[data-store]')
    if (button) add(['botao_' + button.getAttribute('data-store')])
  })
})()
