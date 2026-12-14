/* Share-card preview UI and its optional thumbnail bundle. Keeping this
   workflow out of main.js also keeps the 9 MB thumbnail script off startup. */
(function () {
  const FI = (window.FI = window.FI || {})
  const THUMBS_URL = new URL('card-thumbs.js', document.currentScript.src)
  let thumbsPromise = null
  let previewUrl = null
  let previewName = ''

  function loadThumbs() {
    if (window.FI_CARD_THUMBS) return Promise.resolve(window.FI_CARD_THUMBS)
    if (thumbsPromise) return thumbsPromise
    thumbsPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script')
      script.src = THUMBS_URL.href
      script.onload = () => window.FI_CARD_THUMBS
        ? resolve(window.FI_CARD_THUMBS)
        : reject(new Error('thumbnail bundle did not initialize'))
      script.onerror = () => { thumbsPromise = null; reject(new Error('thumbnail bundle failed to load')) }
      document.head.appendChild(script)
    })
    return thumbsPromise
  }

  async function open(data, ui) {
    if (!FI.ShareCard?.available) { ui.toast(ui.t('share.failed')); return }
    ui.showModal(`<div class="share-preview"><h3>${ui.th('share.title')}</h3><p class="tip">${ui.th('share.generating')}</p></div>`)
    try {
      const thumbs = await loadThumbs()
      data.items = data.items.map((item) => ({ ...item, imageSrc: thumbs[item.id] ?? null }))
      const built = await FI.ShareCard.build(data, ui.t)
      if (!built?.dataUrl) throw new Error('share canvas unavailable')
      previewUrl = built.dataUrl
      previewName = FI.ShareCard.fileName(data)
      ui.setModal(`<div class="modal-mask"><div class="modal" role="dialog" aria-modal="true">
        <h3>${ui.th('share.title')}</h3>
        <div class="share-preview"><img src="${previewUrl}" alt="${ui.esc(ui.t('share.previewAlt'))}"></div>
        <div class="actions">
          <button class="btn primary" data-modal="share-download">${FI.icon('download')}${ui.th('share.download')}</button>
          <button class="btn ghost" data-modal="cancel">${ui.th('common.cancel')}</button>
        </div>
      </div></div>`)
    } catch {
      previewUrl = null
      ui.setModal(`<div class="modal-mask"><div class="modal" role="dialog" aria-modal="true">
        <h3>${ui.th('share.title')}</h3><p class="tip">${ui.th('share.failed')}</p>
        <div class="actions"><button class="btn primary" data-modal="cancel">${ui.th('common.ok')}</button></div>
      </div></div>`)
    }
  }

  function download(toast) {
    if (!previewUrl) return
    const a = document.createElement('a')
    a.href = previewUrl
    a.download = previewName
    document.body.appendChild(a); a.click(); a.remove()
    toast()
  }

  function reset() { previewUrl = null; previewName = '' }
  FI.SharePreview = { open, download, reset }
})()
