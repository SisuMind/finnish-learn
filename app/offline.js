// Per-chapter opt-in. No personal records are written to the asset cache.
;(function (FI) {
  const root = new URL('../',document.currentScript.src).href
  const supported = location.href.startsWith(root) && window.isSecureContext &&
    'serviceWorker' in navigator && 'caches' in window && /^https?:/.test(location.protocol)
  // Prepare the next home-screen launch after the first page has loaded.
  // The offline reader uses the same worker and retains chapter-level opt-in.
  const standalone = window.matchMedia?.('(display-mode: standalone)')?.matches || navigator.standalone === true
  if (supported && standalone) {
    const warm = () => navigator.serviceWorker.register(new URL('sw.js',root), {scope:root}).catch(()=>{})
    if (document.readyState === 'complete') warm()
    else window.addEventListener('load',warm,{once:true})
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
    const registration = await navigator.serviceWorker.register(new URL('sw.js',root), {scope:root})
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
  FI.Offline = { bind, standalone }
})(window.FI)
