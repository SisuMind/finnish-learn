/* Share-card preview UI and its optional thumbnail bundle. Keeping this
   workflow out of main.js also keeps the 9 MB thumbnail script off startup. */
(function () {
  const FI = (window.FI = window.FI || {})
  const THUMBS_URL = new URL('card-thumbs.js', document.currentScript.src)
  let thumbsPromise = null
  let generation = 0

  function loadThumbs() {
    if (window.FI_CARD_THUMBS) return Promise.resolve(window.FI_CARD_THUMBS)
    if (thumbsPromise) return thumbsPromise
    thumbsPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script')
      script.src = THUMBS_URL.href
      script.onload = () => window.FI_CARD_THUMBS
        ? resolve(window.FI_CARD_THUMBS)
        : reject(new Error('thumbnail bundle did not initialize'))
      script.onerror = () => reject(new Error('thumbnail bundle failed to load'))
      document.head.appendChild(script)
    }).catch(error => { thumbsPromise = null; throw error })
    return thumbsPromise
  }

  // Prepare the File during preview so the share call itself runs directly
  // in the user gesture, as required by mobile browsers.
  async function shareFile(canvas, name) {
    if (!navigator.share || !navigator.canShare || !window.File || !canvas.toBlob) return null
    try {
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'))
      if (!blob) return null
      const file = new File([blob], name, { type: 'image/png' })
      return navigator.canShare({ files: [file] }) ? file : null
    } catch { return null }
  }

  function open(data, ui) {
    if (!FI.ShareCard?.available) { ui.toast(ui.t('share.failed')); return }
    const { t, th } = ui
    const show = { stars: !!data.max, streak: true, accuracy: false }
    const options = [['stars', 'share.stars'], ['streak', 'share.streak'], ['accuracy', 'round.first']]
      .filter(([key]) => key === 'stars' ? data.max : key !== 'accuracy' || data.accuracy != null)
    const dialog = ui.showModal(`<div class="info-head"><h3>${th('share.title')}</h3>
        <button class="info-close" data-modal="cancel" aria-label="${th('common.close')}">${FI.icon('close')}</button></div>
      <div class="share-templates">
        ${['trip', 'knowledge', 'award'].map(name => `<button data-template="${name}" aria-pressed="${name === 'trip'}"${name === 'award' && !data.achievement ? ' disabled' : ''}>${th('share.' + name)}</button>`).join('')}
      </div>
      ${!data.achievement ? `<small class="share-note">${th('share.locked')}</small>` : ''}
      <div class="share-preview"><button type="button" aria-label="${th('share.details')}" aria-pressed="false" hidden></button></div>
      <div class="share-fields" role="group" aria-label="${th('share.stats')}">
        ${options.map(([key, label]) => `<label><input type="checkbox" data-field="${key}"${show[key] ? ' checked' : ''}>${th(label)}</label>`).join('')}
      </div>
      <p class="share-note" role="status"></p>
      <div class="actions">
        <button class="btn primary" data-modal="share-native" hidden>${FI.icon('share')}${th('share.native')}</button>
        <button class="btn primary" data-modal="share-download" disabled>${FI.icon('download')}${th('share.download')}</button>
      </div>`, 'share-dialog')
    const message = dialog.querySelector('[role=status]')
    const preview = dialog.querySelector('.share-preview button')
    const download = dialog.querySelector('[data-modal=share-download]')
    const native = dialog.querySelector('[data-modal=share-native]')
    const tabs = dialog.querySelectorAll('[data-template]')
    let template = 'trip'
    let ready = null

    async function paint() {
      const id = ++generation
      ready = null
      download.disabled = native.disabled = true
      preview.hidden = true
      preview.setAttribute('aria-pressed', 'false')
      preview.replaceChildren()
      message.textContent = t('share.generating')
      const card = { ...data, show: { ...show }, template }
      let missing = false
      try {
        if (template === 'knowledge' && card.kind === 'word') {
          const thumbs = await loadThumbs().catch(() => null)
          if (generation !== id) return
          missing = !thumbs
          card.items = data.items.map(item => ({ ...item, imageSrc: thumbs?.[item.id] }))
        }
        const built = await FI.ShareCard.build(card, t)
        if (generation !== id) return
        if (!built?.dataUrl) throw new Error('share canvas unavailable')
        const name = FI.ShareCard.fileName(card)
        const file = await shareFile(built.canvas, name)
        if (generation !== id) return
        ready = { name, url: built.dataUrl, file }
        const image = new Image()
        image.alt = t('share.previewAlt')
        image.src = ready.url
        preview.replaceChildren(image)
        preview.hidden = false
        native.hidden = !file
        native.disabled = !file
        download.classList.toggle('primary', !file)
        download.disabled = false
        message.textContent = missing ? t('share.atlasFailed') : ''
      } catch {
        if (generation === id) message.textContent = t('share.failed')
      }
    }

    for (const tab of tabs) tab.onclick = () => {
      template = tab.dataset.template
      for (const other of tabs) other.setAttribute('aria-pressed', String(tab === other))
      paint()
    }
    for (const field of dialog.querySelectorAll('[data-field]')) field.onchange = () => {
      show[field.dataset.field] = field.checked
      paint()
    }
    preview.onclick = () => {
      preview.setAttribute('aria-pressed', String(preview.getAttribute('aria-pressed') !== 'true'))
    }
    download.onclick = () => {
      if (!ready) return
      const a = document.createElement('a')
      a.href = ready.url
      a.download = ready.name
      document.body.appendChild(a)
      a.click()
      a.remove()
      ui.toast(t('share.saved'))
    }
    native.onclick = async () => {
      if (!ready?.file) return
      const id = generation
      native.disabled = true
      try {
        await navigator.share({ files: [ready.file], title: t('share.subject') })
      } catch (error) {
        if (generation === id && error.name !== 'AbortError') message.textContent = t('share.fallback')
      } finally {
        if (generation === id) native.disabled = false
      }
    }
    return paint()
  }

  function reset() { generation++ }
  FI.SharePreview = { open, reset }
})()
