/* App shell: sticky top bar, tab navigation, global word search, theme
   cycling, the about/GitHub dialog and the first-run intro.

   The shell owns its own DOM (created here, not declared in index.html) so
   every existing harness page keeps working unchanged: it only needs the
   script tags. main.js stays the owner of learning state and of the views
   inside #app; the shell talks to it through the small `hooks` contract
   passed to init().

   The search box is a persistent element: sync() never rewrites it, so a
   re-render can never steal the caret or break a phone IME mid-composition. */
(function () {
  const FI = (window.FI = window.FI || {})
  const TABS = ['today', 'codex', 'articles', 'games', 'me']
  const REPO = 'https://github.com/SisuMind/finnish-learn'
  const CONTACT = 'eelis.teng@gmail.com'
  const SEARCH_LIMIT = 8

  let hooks = null
  let els = null
  let ui = { active: 'today', mode: 'browse', q: '', sel: -1, matches: [], open: false }
  let intro = null // { kind: 'splash' | 'tour', step, level, timer }

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
  const state = () => hooks.state()
  const pref = () => state().preferences
  const lang = () => pref().uiLang === 'en' ? 'en' : 'zh'
  const t = (key, vars) => FI.tr(lang(), key, vars)
  const th = (key, vars) => FI.trHtml(lang(), key, vars)

  // Read the version bundled with the current document. The active worker
  // can already be newer if another tab has just requested activation.
  const release = JSON.parse(document.getElementById('app-release')?.textContent || 'null')
  function releaseInfo() {
    if (!release) return ''
    const build = release.revision ? ' · '+release.revision.slice(0,7) : ''
    return `<details class="release-info">
      <summary>${th('update.version')} <b>v${esc(release.version)}</b> · ${th('update.notes')}</summary>
      <small>${esc(release.date+build)}</small>
      <ul>${release[lang()].map(note=>`<li>${esc(note)}</li>`).join('')}</ul>
    </details>`
  }

  /** Fold the Finnish vowel letters so "syoda" finds "syödä". */
  function fold(s) {
    return String(s ?? '')
      .toLocaleLowerCase('fi')
      .replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/å/g, 'a')
      .replace(/é/g, 'e').replace(/ü/g, 'u')
      .trim()
  }

  /* ── DOM ──────────────────────────────────────────────────── */
  function build() {
    const top = document.createElement('header')
    top.id = 'shell-top'
    top.className = 'shell-top'
    top.innerHTML = `<div class="shell-inner">
      <button class="brand" data-shell="tab" data-tab="today" title="Finnish Learn">
        <span class="brand-mark">${FI.icon('sparkles')}</span>
        <span class="brand-text"><b>Finnish Learn</b><i id="shell-sub"></i></span>
      </button>
      <nav class="shell-tabs" id="shell-tabs-top"></nav>
      <div class="shell-tools">
        <div class="shell-search">
          <span class="shell-search-ico">${FI.icon('search')}</span>
          <input id="shell-q" type="search" autocomplete="off" spellcheck="false" enterkeyhint="search"
            role="combobox" aria-autocomplete="list" aria-haspopup="listbox" aria-expanded="false" aria-controls="shell-results">
          <div class="shell-pop" id="shell-pop" hidden>
            <div id="shell-results" role="listbox"></div>
            <div id="shell-pop-status" class="pop-empty" role="status" aria-live="polite" hidden></div>
            <div id="shell-pop-footer"></div>
          </div>
        </div>
        <button class="shell-ico" data-shell="bgm" id="shell-bgm" aria-label="Background music">${FI.icon('music')}</button>
        <button class="shell-ico" data-shell="theme" id="shell-theme" aria-label="Theme">${FI.icon('theme')}</button>
        <button class="shell-ico" data-shell="lang" id="shell-lang" aria-label="Interface language">${FI.icon('globe')}</button>
        <button class="shell-ico" data-shell="github" id="shell-github" aria-label="About Finnish Learn">${FI.icon('github')}</button>
      </div>
    </div>`

    const bar = document.createElement('nav')
    bar.id = 'shell-tabs'
    bar.className = 'shell-tabbar'

    const introRoot = window.launchSplash?.root ?? document.createElement('div')
    introRoot.id = 'shell-intro'
    introRoot.className = 'intro-root'
    introRoot.hidden = !introRoot.firstElementChild

    const modalRoot = document.createElement('div')
    modalRoot.id = 'shell-modal'

    document.body.prepend(top)
    document.body.append(bar, modalRoot)
    if (!introRoot.isConnected) document.body.append(introRoot)
    els = {
      top, bar, introRoot, modalRoot,
      sub: top.querySelector('#shell-sub'),
      tabsTop: top.querySelector('#shell-tabs-top'),
      q: top.querySelector('#shell-q'),
      pop: top.querySelector('#shell-pop'),
      results: top.querySelector('#shell-results'),
      popStatus: top.querySelector('#shell-pop-status'),
      popFooter: top.querySelector('#shell-pop-footer'),
      bgm: top.querySelector('#shell-bgm'),
      theme: top.querySelector('#shell-theme'),
      lang: top.querySelector('#shell-lang'),
      github: top.querySelector('#shell-github'),
    }
  }

  // Keep both sets of buttons mounted for focus and selection transitions.
  function syncTabs(nav) {
    if (!nav.childElementCount) {
      nav.innerHTML = TABS.map(id => `<button class="tab" data-shell="tab" data-tab="${id}">
        ${FI.icon(id)}<span></span></button>`).join('')
    }
    nav.setAttribute('aria-label', t('shell.nav.label'))
    for (const button of nav.children) {
      const id = button.dataset.tab
      const active = id === ui.active
      button.classList.toggle('active', active)
      button.setAttribute('aria-current', active ? 'page' : 'false')
      const label = button.querySelector('span')
      const text = t('tab.' + id)
      if (label.textContent !== text) label.textContent = text
    }
  }

  /* ── sync: repaint everything except the search input ─────── */
  function sync() {
    if (!els) return
    const p = pref()
    document.documentElement.lang = lang() === 'en' ? 'en' : 'zh-CN'
    syncTabs(els.tabsTop)
    syncTabs(els.bar)
    els.sub.textContent = t('brand.subtitle')
    els.q.placeholder = t('shell.search.placeholder')
    els.q.setAttribute('aria-label', t('shell.search.label'))
    els.results.setAttribute('aria-label', t('shell.search.results'))
    syncMusic(els.bgm)
    els.theme.title = t('shell.theme.title', { name: themeName(p.theme) })
    els.theme.setAttribute('aria-label', els.theme.title)
    els.lang.title = t('shell.lang.title')
    els.lang.setAttribute('aria-label', t('shell.lang.title'))
    els.github.title = t('shell.github.title')
    els.github.setAttribute('aria-label', els.github.title)
    document.body.classList.toggle('shell-focus', ui.mode === 'focus')
    document.body.classList.toggle('shell-browse', ui.mode !== 'focus')
    document.body.dataset.tab = ui.active
  }

  function trackName(id) {
    return FI.bgmName(id, lang())
  }

  function bgmTitle() {
    const p = pref()
    return t(p.bgm ? 'shell.bgm.mute' : 'shell.bgm.play', { name: trackName(p.bgmTrack) })
  }

  function syncMusic(button) {
    const enabled = pref().bgm === true
    if (button.getAttribute('aria-pressed') !== String(enabled)) {
      button.classList.toggle('on', enabled)
      button.innerHTML = FI.icon(enabled ? 'music' : 'musicOff')
      button.setAttribute('aria-pressed', String(enabled))
    }
    button.title = bgmTitle()
    button.setAttribute('aria-label', button.title)
  }

  // Update the focus bar in place to preserve keyboard focus and word details.
  function toggleBgm(focusButton) {
    const enabled = !pref().bgm
    hooks.setPref('bgm', enabled)
    if (focusButton) syncMusic(focusButton)
    else if (ui.active === 'me') hooks.rerender?.()
    hooks.toast?.(enabled ? t('toast.bgmTrack', { name: trackName(pref().bgmTrack) }) : t('toast.bgmMuted'))
  }

  function themeName(v) {
    const resolved = v === 'system'
      ? (window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
      : v
    return t('theme.' + resolved)
  }

  /* ── global search ────────────────────────────────────────── */
  // Index exact surface forms from the reviewed examples, linked glosses
  // and core dictionary entries. Never guess a lemma by stripping a suffix.
  let forms
  function buildForms() {
    const { words, sentences } = window.FI_DATA.pack
    const senses = new Map()
    const index = new Map()
    function add(w, token, nounCase, verb) {
      const key = fold(token)
      if (!key || token === '—' || key === fold(w.lemma)) return
      if (!index.has(key)) index.set(key, new Map())
      const hits = index.get(key)
      if (!hits.has(w.id) || nounCase || verb) hits.set(w.id, { token, nounCase, verb })
    }
    for (const w of words) {
      for (const sense of w.senses) senses.set(sense.id, w)
      // The extension stores an explicit target token and morphology on
      // each card. Index those forms without changing their review status.
      const extension = w.provenance?.lemmaSource === 'finnish_word_table.csv'
      const example = extension || w.example?.reviewStatus === 'human-reviewed' ? w.example?.token : ''
      add(w, example)
      if (extension && w.number) add(w, w.number.plural)
      const core = extension || w.provenance?.lemmaSource === 'kotus'
      for (const f of w.nominal?.caseForms ?? []) {
        if (core || fold(example) === fold(f.form)) add(w, f.form, f.case)
      }
      for (const key of ['present1sg', 'past3sg', 'nutParticiple']) {
        const token = w.verb?.[key]
        if (core || fold(example) === fold(token)) add(w, token, null, key)
      }
    }
    for (const item of sentences) {
      for (const g of item.gloss ?? []) {
        const w = senses.get(g.senseId)
        if (w) add(w, g.token, g.caseForm)
      }
    }
    return index
  }
  function formHTML(w, q) {
    if (!q) return ''
    const hit = (forms ??= buildForms()).get(fold(q))?.get(w.id)
    if (!hit) return ''
    const label = hit.nounCase ? FI.caseName(hit.nounCase, lang()) : t('codex.' + (hit.verb || 'form'))
    return `<small class="form-source">${esc(hit.token)} &rarr; ${esc(w.lemma)} · ${esc(label)}</small>`
  }

  function searchWords(q) {
    const needle = fold(q)
    if (!needle) return []
    const words = window.FI_DATA?.pack?.words ?? []
    const matches = (forms ??= buildForms()).get(needle)
    const out = []
    for (const w of words) {
      const lemma = fold(w.lemma)
      const senses = w.senses ?? []
      const meaningMatch = senses.some((sense) =>
        fold(sense.zh).includes(needle) || fold(sense.en).includes(needle))
      let rank = -1
      if (lemma === needle) rank = 0
      else if (matches?.has(w.id)) rank = 1
      else if (lemma.startsWith(needle)) rank = 2
      else if (lemma.includes(needle)) rank = 3
      else if (meaningMatch) rank = 4
      if (rank >= 0) out.push({ w, rank })
    }
    out.sort((a, b) => a.rank - b.rank || a.w.lemma.localeCompare(b.w.lemma, 'fi'))
    return out.map((x) => x.w)
  }

  function popHTML() {
    const shown = ui.matches.slice(0, SEARCH_LIMIT)
    if (!shown.length) return ''
    const rows = shown.map((w, i) => {
      const needle = fold(ui.q)
      const s = w.senses?.find((sense) =>
        fold(sense.zh).includes(needle) || fold(sense.en).includes(needle)) ?? w.senses?.[0] ?? {}
      const meaning = pref().meaningLang === 'en' ? s.en : pref().meaningLang === 'zh' ? s.zh : `${s.zh ?? ''} · ${s.en ?? ''}`
      return `<div class="pop-item${i === ui.sel ? ' sel' : ''}" id="shell-result-${i}" role="option" aria-selected="${i === ui.sel}" data-shell="pick" data-id="${esc(w.id)}">
        <b class="fi">${esc(w.lemma)}</b><span>${formHTML(w, ui.q)}${esc(meaning)}</span><em>${esc(w.cefr)}</em></div>`
    }).join('')
    return rows
  }

  function paintPop() {
    const show = ui.open && ui.q.trim().length > 0
    els.pop.hidden = !show
    els.q.setAttribute('aria-expanded', String(show))
    const hasResults = show && ui.matches.length > 0
    els.results.hidden = !hasResults
    els.results.innerHTML = hasResults ? popHTML() : ''
    els.results.querySelectorAll('.fi').forEach((node) => node.setAttribute('lang', 'fi'))
    els.popStatus.hidden = !show || hasResults
    els.popStatus.textContent = show && !hasResults ? t('shell.search.none') : ''
    els.popFooter.innerHTML = show && ui.matches.length > SEARCH_LIMIT
      ? `<button class="pop-all" data-shell="all">${th('shell.search.all', { n: ui.matches.length })}</button>` : ''
    const active = hasResults && ui.sel >= 0 && ui.sel < Math.min(ui.matches.length, SEARCH_LIMIT)
      ? `shell-result-${ui.sel}` : ''
    if (active) els.q.setAttribute('aria-activedescendant', active)
    else els.q.removeAttribute('aria-activedescendant')
  }

  function closePop() {
    ui.open = false
    ui.sel = -1
    paintPop()
  }

  function onSearchInput() {
    ui.q = els.q.value
    ui.open = ui.q.trim().length > 0
    ui.matches = ui.open ? searchWords(ui.q) : []
    ui.sel = ui.matches.length ? 0 : -1
    paintPop()
  }

  function pickWord(id) {
    const pool = ui.matches.map((w) => w.id)
    closePop()
    els.q.blur()
    hooks.openWord(id, pool.length ? pool : [id], ui.q)
  }

  function onSearchKey(e) {
    if (e.key === 'Escape') { closePop(); els.q.blur(); return }
    if (!ui.open || !ui.matches.length) {
      if (e.key === 'Enter' && els.q.value.trim()) { onSearchInput(); e.preventDefault() }
      return
    }
    const max = Math.min(ui.matches.length, SEARCH_LIMIT) - 1
    if (e.key === 'ArrowDown') { ui.sel = Math.min(ui.sel + 1, max); paintPop(); e.preventDefault() }
    else if (e.key === 'ArrowUp') { ui.sel = Math.max(ui.sel - 1, 0); paintPop(); e.preventDefault() }
    else if (e.key === 'Enter') {
      e.preventDefault()
      const w = ui.matches[Math.max(0, ui.sel)]
      if (w) pickWord(w.id)
    }
  }

  /* ── about / GitHub dialog ────────────────────────────────── */
  function showAbout() {
    const returnFocus = document.activeElement
    const words = window.FI_DATA?.pack?.words?.length ?? 0
    const sentences = window.FI_DATA?.pack?.sentences?.length ?? 0
    els.modalRoot.innerHTML = `<div class="modal-mask" data-shell="modal-close"><div class="modal about" role="dialog" aria-modal="true">
      <div class="about-head">
        <span class="brand-mark">${FI.icon('sparkles')}</span>
        <div><h3>${th('about.title')}</h3><p class="tip">${th('about.license')}</p></div>
        <button class="shell-ico" data-shell="modal-close" aria-label="${esc(t('common.close'))}">${FI.icon('close')}</button>
      </div>
      ${releaseInfo()}
      <p>${th('about.desc')}</p>
      <a class="about-repo" href="${REPO}" target="_blank" rel="noopener noreferrer">
        ${FI.icon('github')}<span>${th('about.repo')}</span><em>${REPO.replace('https://', '')}</em>${FI.icon('external')}</a>
      <button type="button" class="about-repo about-support" data-shell="support">
        ${FI.icon('heart')}<span>${th('support.title')}</span>${FI.icon('right')}</button>
      <div class="pref-group">
        <div class="pref-title">${th('about.contact.title')}</div>
        <p class="tip">${th('about.contact.desc')}</p>
        <a class="about-repo" href="mailto:${CONTACT}">
          ${FI.icon('mail')}<span>${th('about.contact.mail')}</span><em>${CONTACT}</em></a>
      </div>
      <div class="pref-group">
        <div class="pref-title">${th('about.download.title')}</div>
        <div class="about-links">
          <a class="btn sm" href="data/words.csv" download>${FI.icon('download')}<span>${th('about.download.words', { n: words })}</span></a>
          <a class="btn sm" href="data/sentences.csv" download>${FI.icon('download')}<span>${th('about.download.sentences', { n: sentences })}</span></a>
          <a class="btn sm" href="app/data.js" download>${FI.icon('download')}<span>${th('about.download.pack')}</span></a>
        </div>
      </div>
      <p class="tip">${th('about.credits')}</p>
      <div class="actions">
        <a class="btn primary" href="${REPO}" target="_blank" rel="noopener noreferrer">${FI.icon('external')}<span>${th('about.open')}</span></a>
        <button class="btn ghost" data-shell="modal-close">${th('common.close')}</button>
      </div>
    </div></div>`
    bindProjectDialog(returnFocus)
  }

  function showSupport() {
    // About and Support share a single modal root. Keep the original
    // launcher's focus target when replacing the About dialog in place.
    const returnFocus = els.aboutReturnFocus || document.activeElement
    // Share the project directory without a query, hash or device file path.
    // The repository is also a safe destination for offline copies.
    const site = /^https?:$/.test(location.protocol) ? new URL('./', location.href).href : REPO
    const shareLabel = navigator.share ? 'support.share' : 'support.copy'
    els.modalRoot.innerHTML = `<div class="modal-mask" data-shell="modal-close">
      <div class="modal support" role="dialog" aria-modal="true">
        <div class="support-head">
          <button type="button" class="shell-ico" data-shell="modal-close" aria-label="${esc(t('common.close'))}">${FI.icon('close')}</button>
          ${FI.icon('heart')}
          <h3>${th('support.title')}</h3>
          <small lang="fi">Kiitos tuestasi!</small>
        </div>
        <div class="support-content">
          <p>${th('support.intro')}</p>
          <div class="support-actions">
            <a class="btn primary" href="${REPO}" target="_blank" rel="noopener noreferrer">${FI.icon('github')}${th('support.star')}${FI.icon('external')}</a>
            ${navigator.share || navigator.clipboard?.writeText ? `<button class="btn" type="button" data-share-site>${FI.icon('share')}${th(shareLabel)}</button>` : ''}
            <a class="btn" href="mailto:${CONTACT}">${FI.icon('mail')}${th('support.contact')}</a>
          </div>
          <output aria-live="polite"></output>
        </div>
      </div>
    </div>`
    bindProjectDialog(returnFocus)
    const dialog = els.modal
    dialog.querySelector('[data-share-site]')?.addEventListener('click', async () => {
      const status = dialog.querySelector('output')
      status.textContent = ''
      try {
        if (navigator.share) await navigator.share({title:'Finnish Learn',url:site})
        else {
          await navigator.clipboard.writeText(site)
          status.textContent = t('support.copied')
        }
      } catch (error) {
        if (error.name !== 'AbortError') status.textContent = t('support.failed')
      }
    })
  }

  function bindProjectDialog(returnFocus) {
    els.aboutReturnFocus = returnFocus
    els.modal = els.modalRoot.querySelector('[role="dialog"]')
    const heading = els.modal.querySelector('h3')
    if (heading) { heading.id = 'about-dialog-title'; els.modal.setAttribute('aria-labelledby', heading.id) }
    els.aboutClose = els.modal.querySelector('[data-shell="modal-close"]')
    els.aboutClose?.focus()
  }
  function closeAbout() {
    els.modalRoot.innerHTML = ''
    els.aboutReturnFocus?.focus?.()
    els.aboutReturnFocus = null
    els.modal = null
  }

  /* ── intro: daily splash + feature tour ──────────────────── */
  const TOUR_STEPS = 5

  function setIntroVisible(visible) {
    els.introRoot.hidden = !visible
    document.body.classList.toggle('intro-open', visible)
    for (const element of [els.top, els.bar, document.getElementById('app')]) element.inert = visible
  }

  function introOpen(html) {
    els.introRoot.innerHTML = html
    setIntroVisible(true)
  }
  function introClose() {
    clearTimeout(intro?.timer)
    els.introRoot.innerHTML = ''
    setIntroVisible(false)
    intro = null
    FI.PalDock?.greet()
  }

  function welcomeBack() {
    const slot = FI.Study.greeting()
    const streak = FI.Streak.streakStats(state()).current
    const stars = FI.Study.availableStars(state())
    // Use the existing dismissible splash, preserving onboarding, reload
    // suppression and session resumption. Never overlay a second dialog.
    const greeting = intro.holiday && FI.Holiday?.greeting(lang())
    return `<div class="splash-brand">${FI.icon('sparkles')} Finnish Learn</div>
      ${greeting ? `<h1 class="holiday-welcome">${greeting}</h1>` : `<h1 lang="fi">${th(`today.greet.fi.${slot}`)}!</h1>
      <p class="splash-tag">${th('intro.splash.welcome', { greeting: t(`today.greet.${slot}`) })}</p>` }
      ${streak || stars ? `<div class="splash-stats">
        ${streak ? `<span>${FI.icon('flame')}${th('today.streak', { n: streak })}</span>` : ''}
        ${stars ? `<span>${FI.icon('star', 'splash-star')}${th('stars.label')} ${stars}</span>` : ''}
      </div>` : ''}`
  }
  function splashHTML() {
    const returning = intro.returning
    return `<div class="intro splash${returning ? ' splash-return' : ''}" data-intro="splash" role="dialog" aria-modal="true" aria-label="Finnish Learn">
      <div class="splash-scene" aria-hidden="true"></div>
      <div class="splash-aurora" aria-hidden="true"><i></i><i></i><i></i></div>
      <div class="splash-body">
        ${returning ? welcomeBack() : `<span class="brand-mark big">${FI.icon('sparkles')}</span>
        <h1>Finnish Learn</h1>
        <p class="splash-tag">${th('intro.splash.tagline')}</p>
        <p class="splash-sub">${th('intro.splash.sub')}</p>`}
      </div>
      <button class="splash-tap">${th('intro.splash.tap')}</button>
    </div>`
  }

  function levelCardsHTML() {
    const levels = window.FI_DATA?.groups?.levels ?? []
    return FI.CEFR.map((l) => {
      const info = levels.find((x) => x.level === l)
      const on = l === intro.level
      return `<button class="lvcard${on ? ' on' : ''}" data-intro="level" data-level="${l}" aria-pressed="${on}">
        <b>${l}</b>
        <span>${FI.isSampleLevel(l) ? th('course.preview') : th('intro.level.words', { n: info?.wordCount ?? 0 })}</span>
        <small>${th('level.' + l + '.desc')}</small>
      </button>`
    }).join('')
  }

  function tourHTML() {
    const step = intro.step
    const dots = Array.from({ length: TOUR_STEPS + 1 }, (_, i) =>
      `<i class="${i === step ? 'on' : ''}"></i>`).join('')
    const isLevel = step >= TOUR_STEPS
    const art = isLevel ? `<div class="lvgrid">${levelCardsHTML()}</div>
      <p class="tour-level-note" aria-live="polite">${th('level.' + intro.level + '.desc')}</p>
      ${hooks.startPicker(intro.level, intro.groupId, 'intro-start-group')}` : (hooks.tourArt?.(step) ?? '')
    const title = isLevel ? t('intro.level.title') : t(`intro.step${step + 1}.title`, { n: window.FI_DATA.pack.words.length })
    const desc = isLevel ? t('intro.level.desc') : t(`intro.step${step + 1}.desc`)
    return `<div class="intro tour" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <div class="tour-top">
        <span class="brand-mark">${FI.icon('sparkles')}</span>
        <div class="dots">${intro.pick ? "" : dots}</div>
        <button class="btn sm ghost" data-intro="skip">${th('intro.skip')}</button>
      </div>
      <div class="tour-body">
        <div class="tour-copy"><h2>${esc(title)}</h2><p>${esc(desc)}</p></div>
        <div class="tour-art${isLevel ? ' wide' : ''}">${art}</div>
      </div>
      <div class="tour-foot">
        <button class="btn ghost" data-intro="back" ${step === 0 ? 'disabled' : ''}>${FI.icon('arrowLeft')}<span>${th('intro.back')}</span></button>
        ${isLevel
          ? `<button class="btn primary lg" data-intro="start">${th('intro.start')}${FI.icon('arrowRight')}</button>`
          : `<button class="btn primary lg" data-intro="next">${th('intro.next')}${FI.icon('arrowRight')}</button>`}
      </div>
    </div>`
  }

  function startWelcome() {
    intro = { kind: 'welcome', direct: true, level: pref().targetLevel, groupId: pref().targetGroupId }
    paintIntro()
  }

  function welcomeHTML() {
    return `<div class="intro tour welcome" role="dialog" aria-modal="true" aria-labelledby="welcome-title">
      <div class="tour-top"><span class="brand-mark">${FI.icon('sparkles')}</span>
        <span class="spacer"></span><button class="btn ghost" data-intro="skip">${th('intro.skip')}</button></div>
      <div class="tour-copy"><h2 id="welcome-title">${th('intro.welcome')}</h2><p>${th('intro.trialNote')}</p></div>
      <button class="btn primary lg" data-intro="trial">${th('intro.trial')}${FI.icon('arrowRight')}</button>
      <button class="btn lg" data-intro="pick">${th('intro.pick')}</button>
      <button class="btn ghost" data-intro="guide">${th('intro.guide')}</button>
    </div>`
  }

  function paintIntro() {
    if (!intro) return
    introOpen(intro.kind === 'splash' ? splashHTML() : intro.kind === 'welcome' ? welcomeHTML() : tourHTML())
    els.introRoot.querySelector('[data-intro="trial"]')?.focus({ preventScroll: true })
  }

  function startSplash(next, returning = false, holiday = false, duration = returning ? 1400 : 3000) {
    clearTimeout(intro?.timer)
    intro = { kind: 'splash', step: 0, level: pref().targetLevel, timer: null, next, returning, holiday }
    if (returning && els.introRoot.querySelector('.splash-return')) {
      // Keep the running scene and its original deadline. Only the personal
      // greeting needs the course data and the translation bundle.
      els.introRoot.querySelector('.splash-body').innerHTML = welcomeBack()
      setIntroVisible(true)
    } else {
      paintIntro()
    }
    intro.timer = setTimeout(finishSplash, duration)
  }
  function finishSplash() {
    if (intro?.kind !== 'splash') return
    clearTimeout(intro.timer)
    intro.next()
  }

  function startTour() {
    intro = { kind: 'tour', step: 0, level: pref().targetLevel, groupId: pref().targetGroupId, timer: null }
    paintIntro()
  }

  function finishIntro(start = false) {
    const launch = start && intro.direct
    const level = intro?.level ?? pref().targetLevel
    const groupId = intro?.groupId
    introClose()
    hooks.setLevel(level, groupId)
    hooks.onboarded()
    if (launch) hooks.start()
    else hooks.navigate('today')
  }

  function onIntroClick(e) {
    const el = e.target.closest('[data-intro]')
    if (!el || !intro) return
    const act = el.dataset.intro
    if (act === 'splash') { finishSplash(); return }
    if (act === 'trial') {
      intro.level = 'A1'
      intro.groupId = 'A1-W-01'
      finishIntro(true)
      return
    }
    if (act === 'pick' || act === 'guide') {
      intro.pick = act === 'pick'
      intro.kind = 'tour'
      intro.step = intro.pick ? TOUR_STEPS : 0
      paintIntro()
      els.introRoot.querySelector('.lvcard.on, [data-intro="next"]')?.focus()
      return
    }
    if (act === 'back' && intro.pick) { startWelcome(); return }
    if (act === 'skip') { finishIntro(); return }
    if (act === 'next') { intro.step = Math.min(intro.step + 1, TOUR_STEPS); paintIntro(); return }
    if (act === 'back') { intro.step = Math.max(intro.step - 1, 0); paintIntro(); return }
    if (act === 'level') {
      if (intro.level !== el.dataset.level) intro.groupId = null
      intro.level = el.dataset.level
      paintIntro()
      els.introRoot.querySelector('.lvcard.on')?.focus()
      return
    }
    if (act === 'start') { finishIntro(true); return }
  }

  function onIntroKey(e) {
    if (!intro) return
    if (e.target?.tagName === 'SELECT') return
    if (intro.kind === 'splash') {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') { e.preventDefault(); finishSplash() }
      return
    }
    if (e.key === 'Enter' && e.target?.tagName === 'BUTTON') return
    if (intro.kind === 'welcome') {
      if (e.key === 'Escape') { e.preventDefault(); finishIntro() }
      return
    }
    if (e.key === 'ArrowRight' || e.key === 'Enter') {
      e.preventDefault()
      if (intro.step >= TOUR_STEPS) finishIntro(true); else { intro.step++; paintIntro() }
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault()
      if (intro.pick) startWelcome()
      else { intro.step = Math.max(intro.step - 1, 0); paintIntro() }
    } else if (e.key === 'Escape') { e.preventDefault(); finishIntro() }
  }

  /* ── events ──────────────────────────────────────────────── */
  function bind() {
    const onTopClick = (e) => {
      const el = e.target.closest('[data-shell]')
      if (!el) return
      const act = el.dataset.shell
      if (act === 'tab') {
        FI.Sfx?.play('tab')
        hooks.navigate(el.dataset.tab)
      } else if (act === 'bgm') {
        FI.Sfx?.play('tap')
        toggleBgm()
      } else if (act === 'theme') {
        const options = FI.themeOptions(state()).filter(name => name !== 'system')
        const cur = options.includes(pref().theme) ? pref().theme : 'light'
        const next = options[(options.indexOf(cur) + 1) % options.length]
        hooks.setPref('theme', next)
        if (ui.active === 'me') hooks.rerender?.()
      } else if (act === 'lang') {
        FI.Sfx?.play('tap')
        hooks.setPref('uiLang', pref().uiLang === 'en' ? 'zh' : 'en')
        hooks.rerender?.()
      } else if (act === 'support') {
        showSupport()
      } else if (act === 'github') {
        FI.Sfx?.play('tap')
        showAbout()
      } else if (act === 'pick') {
        pickWord(el.dataset.id)
      } else if (act === 'all') {
        const q = ui.q
        closePop()
        els.q.blur()
        hooks.searchAll(q)
      } else if (act === 'modal-close') {
        if (e.target === el || el.tagName === 'BUTTON') closeAbout()
      }
    }
    els.top.addEventListener('click', onTopClick)
    els.bar.addEventListener('click', onTopClick)
    els.modalRoot.addEventListener('click', onTopClick)
    els.q.addEventListener('input', onSearchInput)
    els.q.addEventListener('keydown', onSearchKey)
    els.q.addEventListener('focus', () => { if (els.q.value.trim()) { onSearchInput() } })
    // Close on outside click, but only after the click had a chance to land
    // on a candidate (mousedown fires first, click second).
    document.addEventListener('mousedown', (e) => {
      if (ui.open && !els.top.contains(e.target)) closePop()
    })
    els.introRoot.addEventListener('click', onIntroClick)
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && intro?.returning) finishSplash()
    })
    els.introRoot.addEventListener('change', e => {
      if (intro && e.target.id === 'intro-start-group') {
        intro.groupId = e.target.value
        paintIntro()
        document.getElementById('intro-start-group')?.focus()
      }
    })
    document.addEventListener('keydown', (e) => {
      if (intro) { onIntroKey(e); return }
      if (!els.modalRoot.firstChild) return
      if (e.key === 'Escape') { closeAbout(); return }
      if (e.key !== 'Tab' || !els.modal) return
      const focusable = [...els.modal.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])')]
        .filter((el) => el.getClientRects().length)
      if (!focusable.length) { e.preventDefault(); els.modal.focus(); return }
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (e.shiftKey && (document.activeElement === first || !els.modal.contains(document.activeElement))) {
        e.preventDefault(); last.focus()
      } else if (!e.shiftKey && (document.activeElement === last || !els.modal.contains(document.activeElement))) {
        e.preventDefault(); first.focus()
      }
    })
  }

  /* ── public API ──────────────────────────────────────────── */
  FI.Shell = {
    TABS,
    init(h) {
      hooks = h
      build()
      bind()
      sync()
      return FI.Shell
    },
    sync,
    setActive(tab) { ui.active = tab; sync() },
    setMode(mode) { ui.mode = mode === 'focus' ? 'focus' : 'browse'; sync() },
    isIntroOpen() { return Boolean(intro) },
    closeIntro: introClose,
    startTour,
    /** Reloads and history restores never start another splash. */
    maybeIntro(navigation = 'navigate') {
      const launch = window.launchSplash
      launch?.takeOver()
      delete window.launchSplash
      if (window.FI_SKIP_INTRO || window.FI_FAST_TEST || window.FI_TEST_FIXED_ITEMS) return false
      const s = state()
      const day = FI.Streak.localDay()
      // A holiday changes the greeting, never the learner's frequency.
      const seasonal = Boolean(document.documentElement.dataset.holiday)
      const opening = FI.Study.opening(s, day, navigation)
      if (opening !== 'return') launch?.dismiss()
      if (opening === 'resume') { hooks.resume(); return false }
      if (opening === 'today') return false
      if (opening === 'tour') { startWelcome(); return true }
      s.splashDay = day
      hooks.persist()
      const returning = opening === 'return'
      const remaining = launch && returning ? launch.deadline - performance.now() : undefined
      if (launch && returning && (!launch.root.firstElementChild || remaining <= 0)) {
        launch.dismiss()
        return false
      }
      startSplash(returning ? introClose : startWelcome, returning, seasonal, remaining)
      return true
    },
    /** Replay from "Me": the splash first, then the whole tour. */
    replayIntro() { startSplash(() => startTour()) },
    release, releaseInfo, showAbout,
    showSupport,
    closeAbout,
    isAboutOpen() { return Boolean(els?.modalRoot.firstChild) },
    searchWords, formHTML, fold,
    toggleBgm,
    bgmTitle,
    isBgmOn: () => pref().bgm === true,
  }
})()
