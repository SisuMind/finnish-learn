// Per-chapter opt-in. No personal records are written to the asset cache.
;(function (FI) {
  const root = new URL('../',document.currentScript.src).href
  const supported = location.href.startsWith(root) && window.isSecureContext &&
    'serviceWorker' in navigator && 'caches' in window && /^https?:/.test(location.protocol)
  const standalone = window.matchMedia?.('(display-mode: standalone)')?.matches || navigator.standalone === true
  let registration, registering, notify, applying = false, changed = false
  let timeout, lastCheck = 0
  const sw = supported && navigator.serviceWorker

  // A waiting worker has already cached the entire release. Never offer an
  // installing worker, a failed download, or the site's first installation.
  function ready() {
    return changed || Boolean(sw.controller && registration?.waiting)
  }
  // Request metadata directly from the candidate, including while offline.
  // A pre-versioning worker may ignore the message. Never block its update.
  function candidate() {
    return registration?.waiting || (changed ? sw.controller : null)
  }
  function nextRelease() {
    const worker = candidate()
    if (!worker || !window.MessageChannel) return Promise.resolve(null)
    return new Promise(resolve => {
      const {port1,port2} = new MessageChannel()
      const timer = setTimeout(()=>finish(null),1200)
      function finish(data) {
        clearTimeout(timer)
        port1.close()
        resolve(worker===candidate() && data?.version && Array.isArray(data.zh) && Array.isArray(data.en) ? data : null)
      }
      port1.onmessage = event => finish(event.data)
      try { worker.postMessage('release',[port2]) }
      catch { finish(null) }
    })
  }
  // The online release describes the server, not necessarily the snapshot
  // installed locally. Never use it as permission to activate a worker.
  let online, checking, onStatus, offered
  const status = {state:'', version:''}
  function report(state) {
    status.state = state
    status.version = online?.version || ''
    onStatus?.()
    return state
  }
  function announce() {
    if (!ready() || registration?.installing) return
    report('ready')
    if (offered === candidate()) return
    offered = candidate()
    notify?.()
  }
  async function readRelease() {
    if (!FI.Shell?.release?.revision) return null
    const abort = new AbortController()
    const timer = setTimeout(()=>abort.abort(),8000)
    try {
      const response = await fetch(new URL('version.json',root),{cache:'no-store',signal:abort.signal})
      if (!response.ok) return null
      const data = await response.json()
      return data?.revision && /^\d+\.\d+\.\d+$/.test(data.version) ? data : null
    } catch { return null }
    finally { clearTimeout(timer) }
  }
  const observed = new WeakSet()
  function observe(worker) {
    if (!worker || observed.has(worker)) return
    observed.add(worker)
    let installed = false
    report('pending')
    worker.addEventListener('statechange', () => {
      if (worker.state === 'installed') {
        installed = true
        announce()
      }
      if (worker.state === 'activated' && !changed) report('')
      // Replacing a previously waiting worker also makes it redundant.
      // Only an unfinished install is a download failure.
      if (worker.state === 'redundant' && !installed && !registration.installing) report('incomplete')
    })
  }
  function register() {
    if (!registering) {
      registering = sw.register(new URL('sw.js',root), {scope:root, updateViaCache:'none'}).then(reg => {
        registration = reg
        reg.addEventListener('updatefound', () => observe(reg.installing))
        observe(reg.installing)
        return reg
      }).catch(error => {
        registering = null
        throw error
      })
    }
    return registering
  }
  // Share one probe across focus, visibility, network and button events.
  // Even a waiting snapshot can be several releases behind the server.
  function check() {
    if (!checking) checking = probe().finally(()=>{ checking = null })
    return checking
  }
  async function probe() {
    lastCheck = Date.now()
    online = null
    report('checking')
    try {
      const reg = await register()
      const metadata = readRelease()
      const updated = !!reg.installing || await reg.update().then(()=>true,()=>false)
      online = await metadata
      if (reg.installing) return report('pending')
      if (ready()) {
        // A failed download may leave an older candidate intact. Do not
        // advertise that candidate as the server release we just checked.
        const next = online && await nextRelease()
        if (reg.installing) return report('pending')
        if (next?.revision && next.revision !== online.revision) return report('incomplete')
        announce()
        return 'ready'
      }
      if (!updated || (FI.Shell?.release?.revision && !online)) return report('unreachable')
      if (online && online.revision !== FI.Shell.release.revision) return report('incomplete')
      return report('current')
    } catch {
      return report('unreachable')
    }
  }
  function startUpdates(onReady, onFailure, refreshStatus) {
    if (!supported) return
    notify = onReady
    onStatus = refreshStatus
    let controlled = Boolean(sw.controller)
    sw.addEventListener('controllerchange', () => {
      if (!controlled) { controlled = true; return }
      changed = true
      // Other tabs may have an unfinished lesson. Only the tab that explicitly
      // requested activation can reload without another user gesture.
      if (applying) {
        clearTimeout(timeout)
        location.reload()
      } else announce()
    })
    const warm = () => {
      lastCheck = Date.now()
      check()
    }
    if (document.readyState === 'complete') warm()
    else window.addEventListener('load',warm,{once:true})
    const resume = () => {
      if (!document.hidden && navigator.onLine && Date.now()-lastCheck >= 60000) check().catch(()=>{})
    }
    document.addEventListener('visibilitychange',resume)
    // A Dock window may regain focus without a visibility transition.
    window.addEventListener('focus',resume)
    window.addEventListener('pageshow',event=>{ if (event.persisted) resume() })
    window.addEventListener('online',()=>check().catch(()=>{}))
    // Also cover a desktop tab left open throughout a release.
    setInterval(resume, 30*60*1000)
    function fail() {
      applying = false
      onFailure()
    }
    return () => {
      if (applying) return
      if (pending.size) return onFailure('download')
      if (changed && !registration?.waiting) return location.reload()
      const worker = registration?.waiting
      if (!worker) return fail()
      applying = true
      timeout = setTimeout(fail,15000)
      try { worker.postMessage('activate') }
      catch { clearTimeout(timeout); fail() }
    }
  }
  const key = id => 'fi-learn:' + root + 'audio:' + id
  const pending = new Set()
  function files(text) {
    return [...new Set(text.lines.flatMap(line => [line.audio,line.spokenAudio])
      .filter(Boolean).map(clip => new URL(clip.path,root).href))]
  }
  async function available(text) {
    if (!(await caches.has(key(text.id))) || !(await navigator.serviceWorker.getRegistration(root))?.active) return false
    const urls = new Set((await (await caches.open(key(text.id))).keys()).map(r => r.url))
    return files(text).every(url => urls.has(url))
  }
  async function save(text) {
    const registration = await register()
    if (!registration.active) {
      const worker = registration.installing || registration.waiting
      if (!worker) throw new Error('No offline worker')
      await new Promise((resolve,reject) => {
        const check = () => {
          if (worker.state === 'activated') resolve()
          if (worker.state === 'redundant') reject(new Error('Installation failed'))
        }
        worker.addEventListener('statechange',check)
        check()
      })
    }
    // A first-time download can activate the worker after the header has
    // already loaded. Warm the optional illustration once control is ready.
    if (document.documentElement.dataset.holiday && navigator.serviceWorker.controller) {
      fetch(new URL('assets/ui/joulu.webp',root)).catch(()=>{})
    }
    // A user may download from the contents page before opening the book.
    // Populate this shared cache once, even when the first worker is still
    // claiming the current tab. Use the same scope key as the worker.
    const art = await caches.open('fi-learn:' + root + 'book-art')
    const images = ['assets/kuppi.jpg','assets/kuppi-cast.jpg']
    for (const path of images) {
      const url = new URL(path,root)
      if (!await art.match(url)) await art.add(url)
    }
    const cache = await caches.open(key(text.id))
    const urls = files(text)
    // addAll commits the complete set or rejects without saving a partial batch.
    await cache.addAll(urls)
    for (const old of await cache.keys()) if (!urls.includes(old.url)) await cache.delete(old)
  }
  function bind(panel, texts, lang, toast) {
    if (!supported) return
    const pick = (zh,en) => lang === 'zh' ? zh : en
    // Count complete chapters only. The estimate covers audio payloads,
    // excluding browser cache metadata and the shared application shell.
    const size = bytes => (bytes/1e6).toFixed(1) + ' MB'
    const summary = panel.querySelector('[data-offline-summary]')
    async function updateSummary() {
      if (!summary) return
      try {
        const saved = (await Promise.all(texts.map(async t=>await available(t) ? t : null))).filter(Boolean)
        const total = saved.reduce((sum,t)=>sum+(t.audioBytes || 0),0)
        summary.textContent = pick('已下载音频 '+saved.length+' 章','Downloaded audio · '+saved.length+' / '+texts.length) + ' · ' + size(total)
        summary.hidden = false
      } catch { summary.hidden = true }
    }
    updateSummary()
    for (const button of panel.querySelectorAll('[data-offline]')) {
      const text = texts.find(t => t.id === button.dataset.offline)
      if (!text) continue
      async function refresh() {
        button.hidden = false
        button.disabled = true
        button.textContent = pick('正在准备…','Preparing…')
        if (pending.has(text.id)) return
        try {
          const saved = await available(text)
          button.dataset.saved = String(saved)
          button.textContent = saved ? pick('移除本章离线音频','Remove downloaded audio') : pick('下载本章供离线阅读和收听','Save chapter for offline reading and audio')
          if (text.audioBytes) button.textContent += ' · ' + size(text.audioBytes)
          button.disabled = false
        } catch { button.textContent = pick('离线存储不可用','Offline storage unavailable') }
      }
      refresh()
      button.onclick = async () => {
        if (pending.has(text.id)) return
        pending.add(text.id)
        const remove = button.dataset.saved === 'true'
        refresh()
        try {
          if (remove) await caches.delete(key(text.id))
          else await save(text)
          toast(remove ? pick('已移除离线音频','Downloaded audio removed') : pick('本章已可离线使用','Chapter ready offline'))
        } catch {
          toast(pick('操作失败，请检查网络和存储空间后重试','Check your connection and storage, then retry'))
        } finally {
          pending.delete(text.id)
          updateSummary()
          document.querySelectorAll('[data-offline]').forEach(b => {
            if (b.dataset.offline === text.id) b.refreshStatus()
          })
        }
      }
      button.refreshStatus = refresh
    }
  }
  FI.Offline = { bind, standalone, supported, startUpdates, check, ready, nextRelease, status, candidate }
})(window.FI)
