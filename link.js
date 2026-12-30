// Counts clicks on the store link pages: only "+1" on counters in Firestore (project
// piano-cascade, collection "links"). Nothing about the person is sent; the browser just
// remembers that it was already counted, to tell people from clicks.
//
// The source comes from the link: ?utm_source=instagram&utm_campaign=natal, or ?src=grupo-x.
// Without it, the app or site that opened the page tells (Instagram, Facebook...).
// Google Play receives the source and the campaign too, so Analytics knows where each
// installation came from. The App Store has nothing like it.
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

  function clean(tag) {
    return (tag || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '')
  }

  var ua = navigator.userAgent || ''

  function opener() {
    if (/Instagram/i.test(ua)) return 'instagram'
    if (/FBAN|FBAV|FB_IAB/.test(ua)) return 'facebook'
    if (/TikTok|musical_ly|BytedanceWebview/i.test(ua)) return 'tiktok'
    var host = (/^(?:https?|android-app):\/\/([^/]+)/.exec(document.referrer) || [])[1] || ''
    var sites = {
      instagram: /(^|\.)instagram\.com$|^com\.instagram\./, facebook: /(^|\.)facebook\.com$|^com\.facebook\./,
      tiktok: /(^|\.)tiktok\.com$/, youtube: /(^|\.)youtube\.com$|^com\.google\.android\.youtube$/,
      whatsapp: /(^|\.)whatsapp\.com$|^com\.whatsapp/, x: /^t\.co$|(^|\.)(x|twitter)\.com$/,
      reddit: /(^|\.)reddit\.com$/, linkedin: /(^|\.)linkedin\.com$|^lnkd\.in$/, google: /(^|\.)google\.[a-z.]+$/
    }
    for (var name in sites) if (sites[name].test(host)) return name
    return ''
  }

  var query = new URLSearchParams(location.search)
  var source = clean(query.get('utm_source') || query.get('src')) || opener()
  var campaign = clean(query.get('utm_campaign'))
  var pages = ['', '/dias/' + day(), '/origens/' + (source || 'sem-origem')]
  if (campaign) pages.push('/origens/' + (source || 'sem-origem') + '_' + campaign)

  // Also used by the page when it goes to the store by itself.
  window.storeLink = function (store) {
    if (store.indexOf('https://play.google.com/') !== 0) return store
    var from = 'utm_source=' + (source || 'cxb-app') + '&utm_medium=link' + (campaign ? '&utm_campaign=' + campaign : '')
    return store + '&referrer=' + encodeURIComponent(from)
  }
  document.querySelectorAll('a[data-store="google_play"]').forEach(function (button) {
    button.href = window.storeLink(button.href)
  })

  // True only the first time this browser is counted on that page of numbers.
  function first(page) {
    try {
      var key = 'link:' + app + page
      if (localStorage.getItem(key)) return false
      localStorage.setItem(key, '1')
      return true
    } catch (e) {
      return false
    }
  }

  function add(fields) {
    try {
      var body = JSON.stringify({
        writes: pages.map(function (page) {
          var person = fields[0] === 'total' && first(page) ? ['pessoas'] : []
          return {
            transform: {
              document: root + '/links/' + app + page,
              fieldTransforms: fields.concat(person).map(function (field) {
                return { fieldPath: field, increment: { integerValue: '1' } }
              })
            }
          }
        })
      })
      // A beacon is still delivered after the page leaves for the store.
      if (navigator.sendBeacon && navigator.sendBeacon(url, body)) return
      fetch(url, { method: 'POST', body: body, keepalive: true }).catch(function () {})
    } catch (e) {}
  }

  // Previews made by apps, search engines and automated browsers are not people. They go to a
  // counter of their own. "Cubot" is a phone brand.
  var robots = /bot\b|crawl|spider|preview|facebookexternalhit|facebookcatalog|meta-external|headless|lighthouse|googleother|google-inspectiontool|mediapartners|phantomjs|puppeteer|playwright|python|curl\//i
  if (navigator.webdriver || robots.test(ua.replace(/cubot/ig, ''))) {
    pages = pages.slice(0, 2)
    add(['robos'])
    return
  }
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
