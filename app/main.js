/* Learning flow controller.
   The stage order is FIXED and pedagogical: memorise first, then the enabled
   practice modes in easy-to-hard registry order (choice, listen, findImage,
   match, cloze, dictation), then complete. Mode order must never be shuffled.
   Only the five items inside a round may be shuffled. Each session carries a
   seed so a paused group resumes with exactly the same item order. Every
   practice round ends with first-attempt results and targeted retries.

   All interface strings come from app/i18n.js and follow preferences.uiLang
   (zh / en). Word and sentence meanings follow the separate meaningLang
   preference. Display preferences are local-only and travel with the
   portable progress file.

   Answer feedback uses colour, a visible check/cross, and a persistent live
   announcement. Find-image adds one extra reward: the correctly picked word
   card flips over to its illustration and the word is read aloud once. */
(function () {
  // Do not migrate or save a progress file using an incomplete content pack.
  if (document.documentElement.dataset.loadError) return
  const FI = window.FI
  const { pack, groups: groupIndex, topics: topicTable } = window.FI_DATA
  const maps = FI.itemMaps(pack)
  const groupById = new Map(groupIndex.groups.map((g) => [g.id, g]))
  const app = document.getElementById('app')
  const modalRoot = document.getElementById('modal-root')
  const celebrateRoot = document.getElementById('celebrate-root')
  const toastEl = document.getElementById('toast')
  const liveStatus = document.getElementById('live-status') ?? (() => {
    const el = document.createElement('div')
    el.id = 'live-status'; el.className = 'sr-only'
    el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite'); el.setAttribute('aria-atomic', 'true')
    document.body.append(el)
    return el
  })()

  // Codex cards are rendered in pages. Large word lists with illustrations
  // would otherwise build one enormous DOM in a single innerHTML write.
  const CODEX_PAGE = 60

  // Browser regression sets FI_FAST_TEST to collapse every transition timer.
  const FAST = Boolean(window.FI_FAST_TEST)
  // The headless suites suppress auto-reading unless they opt in; a real
  // learner follows the "自动播放发音" switch in the Me tab.
  const AUTOPLAY_TEST = !FAST || Boolean(window.FI_TEST_AUTOPLAY)
  const autoplayOn = () => pref().autoplay !== false && AUTOPLAY_TEST
  const SHELL = window.FI.Shell ?? null
  // Interface sounds are optional and must never break a flow.
  // The cue is emitted once per graded answer, including matching pairs.
  // Keep visual feedback independent of the learner's sound setting.
  const sfx = (name) => {
    if (name === 'correct') FI.PalDock?.feedback?.('correct')
    try { FI.Sfx?.play(name) } catch { /* silence is fine */ }
  }
  // Mode order is always fixed. Only the item order is seeded. The browser
  // regression freezes the items during its deterministic walkthrough and
  // clears this hook afterwards to exercise real shuffled sessions.
  const fixedItems = () => window.FI_TEST_FIXED_ITEMS === true
  const newSeed = () => (Math.random() * 0xffffffff) >>> 0
  const DELAY = {
    feedback: FAST ? 6 : 880,
    touchCorrection: FAST ? 6 : 1200,
    // The find-image reward has to stay on screen long enough for the flip,
    // the illustration and the pronunciation to register on a phone.
    flipReward: FAST ? 6 : 1500,
    transition: FAST ? 6 : 1000,
    matchWrong: FAST ? 6 : 640,
    matchClear: FAST ? 6 : 1050,
    // The hint is a peek, not a fill: the whole word shows for three seconds
    // and then disappears, so the learner still spells it from memory.
    peek: FAST ? 6 : 3000,
  }

  let state = FI.Store.load()
  const savedGroup = id => FI.Store.checkpoint(state, id)
  const saveAlert = document.createElement('aside')
  saveAlert.className = 'save-alert'
  saveAlert.setAttribute('role', 'alert')
  saveAlert.hidden = true
  app.before(saveAlert)
  let session = null
  let sessionPal = null
  let activeSince = null
  // Review games live in their own layer: they never replace the paused
  // practice session and never reorder the fixed seven-stage pipeline.
  let gameSession = null
  // ui.level is only the level being browsed in the "all groups" list. The
  // learning start level is preferences.targetLevel and never follows a browse.
  let ui = {
    view: 'today', level: state.preferences.targetLevel ?? 'A1', timer: null, token: 0,
    transition: false, modal: false,
    mistakeKind: 'all', mistakeLevel: 'all', mistakeSelected: [], confirmMistakeClear: false,
    groupCatalogLimit: 20, groupsUnfinishedOnly: false, gameLevel: null, weekDay: null,
    // Codex (图鉴): a read-only browse layer over every word in the pack. It
    // never touches practice progress, the mistake book or the fixed pipeline.
    // `shown` caps the flat (ungrouped) list; `shownBy` caps each group
    // separately so one group's "more" never expands the others. `pool` is
    // the ordered hit list when a word was opened from the top-bar search.
    codex: { q: '', level: 'all', topic: 'all', group: 'level', detailId: null, shown: CODEX_PAGE, shownBy: {}, pool: null, returnView: 'codex' },
    renderedView: null,
  }
  let pendingImport = null
  let modalReturnFocus = null
  let celebrateTimer = null

  /** A mistake-review session carries a virtual group so it can reuse the
      exact same fixed pipeline. It is rebuilt from the session on resume. */
  function currentGroup(s = session) {
    if (!s) return null
    const found = groupById.get(s.groupId)
    if (found) return found
    if (!s.review) return null
    const itemIds = (s.itemIds ?? []).slice()
    const level = itemIds.length
      ? (source(s.kind).get(itemIds[0])?.cefr ?? 'mixed')
      : 'mixed'
    const titleKey = s.recap ? 'start.recapTitle' : 'mistake.review.group'
    return {
      id: s.groupId, title: FI.tr('zh', titleKey), titleEn: FI.tr('en', titleKey),
      kind: s.kind, level, itemIds, size: itemIds.length,
    }
  }

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
  const today = () => FI.Streak.localDay()
  const source = (kind) => (kind === 'word' ? maps.words : maps.sentences)
  const SELECT_MODES = ['choice', 'listen', 'findImage']
  // Cloze and dictation share the underline-slot renderer; they differ in
  // what is revealed, what the prompt shows and how strictly we score.
  const LETTER_MODES = ['cloze', 'dictation']
  const pref = () => state.preferences

  /** Keep the content note tied to the shipped pack so it stays accurate as
      reviewed assets are added or content grows. */
  function contentReviewCounts() {
    const examples = pack.words.map((word) => word.example).filter(Boolean)
      .concat(pack.sentences ?? [])
    const images = pack.words.flatMap((word) => word.senses ?? [])
      .map((sense) => sense.image).filter(Boolean)
    const audio = [
      ...pack.words.flatMap((word) => [word.audio, word.example?.audio]),
      ...(pack.sentences ?? []).map((sentence) => sentence.audio),
    ].filter(Boolean)
    return {
      words: pack.words.length,
      examplesReviewed: examples.filter((item) => item.reviewStatus === 'human-reviewed').length,
      autoDerived: pack.words.filter((word) => word.provenance?.reviewStatus !== 'human-verified').length,
      imagesPending: images.filter((image) => image.reviewStatus !== 'human-verified').length,
      audioPending: audio.filter((clip) => clip.reviewStatus !== 'human-verified').length,
    }
  }

  /* ── localised text helpers ────────────────────────────────── */
  const uiLang = () => pref().uiLang
  const t = (key, vars) => FI.tr(uiLang(), key, vars)            // plain text
  const th = (key, vars) => FI.trHtml(uiLang(), key, vars)        // HTML-safe
  const progress = FI.progressView({ th, uiLang })
  const journey = FI.journeyView({ th, uiLang, header: progress.header })
  let lastStop = FI.Progress.journey(state).current
  // Rebuild from existing evidence silently. Only new activity should celebrate.
  if (FI.Progress.award(state).length) persist()
  function newAchievements() {
    const current = FI.Progress.journey(state).current
    const arrival = current.index > lastStop.index ? current : null
    lastStop = current
    if (arrival) requestAnimationFrame(() => {
      const selector = `[data-arrival="${arrival.index}"]`
      const target = celebrateRoot.querySelector(selector) || document.querySelector(selector)
      journey.reveal(arrival,target,()=>sfx('stamp'))
    })
    return { fresh: FI.Progress.award(state, today()), arrival }
  }

  let liveStatusFrame = 0
  function announce(key, vars) {
    const message = t(key, vars)
    liveStatus.textContent = ''
    cancelAnimationFrame(liveStatusFrame)
    liveStatusFrame = requestAnimationFrame(() => { liveStatus.textContent = message })
  }
  function tagFinnish(root) {
    root.querySelectorAll('.fi').forEach((node) => node.setAttribute('lang', 'fi'))
  }
  const modeLabel = (m) => FI.modeLabel(m, uiLang())
  const modeShort = (m) => FI.modeShort(m, uiLang())
  const modeDesc = (m) => FI.modeDesc(m, uiLang())
  const groupTitle = (g) => FI.groupTitle(g, uiLang())
  // Imported titles repeat the level and number already visible in the id.
  const groupCaption = g => groupTitle(g).replace(/ · (?:[ABC][12] )?(?:第 )?\d+(?: 组)?$/, '').replace(/^[ABC][12] /, '')
  const themeName = (v) => t(`theme.${v}`)
  const bgmName = (id) => FI.bgmName(id, uiLang())
  const bgmDesc = (id) => FI.bgmDesc(id, uiLang())

  /* ── study streak ──────────────────────────────────────────── */
  // Shared paint for the permanent counters, celebration and flying stars.
  document.body.insertAdjacentHTML('afterbegin', `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
    <linearGradient id="star-gold" x2="0" y2="1">
      <stop stop-color="#fff6a3"/><stop offset=".48" stop-color="#ffce47"/><stop offset="1" stop-color="#ff9b13"/>
    </linearGradient>
  </defs></svg>`)
  const starSvg = () => FI.icon('star', 'star')
  function showStreak() {
    const s = FI.Streak.streakStats(state)
    const set = new Set(s.days)
    const dots = []
    let day = today()
    for (let i = 0; i < 14; i++) { dots.unshift(day); day = FI.Streak.dayBefore(day) }
    showModal(`<h3>${th('streak.panel.title')}</h3>
      <div class="streak-hero">${starSvg()}<b>${s.current}</b><span>${th('streak.panel.current')}</span></div>
      <p>${th('streak.panel.summary', { longest: s.longest, total: s.total })}</p>
      <div class="streak-week">${dots.map((d) => `<span class="streak-dot ${set.has(d) ? 'on' : ''}" title="${esc(d)}"></span>`).join('')}</div>
      <p class="tip">${th('streak.panel.days')}</p>
      <div class="actions"><button class="btn primary" data-modal="cancel">${th('common.close')}</button></div>`)
  }
  function celebrationTier(result) {
    if (!result) return 'retry'
    if (result.percent === 100 && result.perfect) return 'perfect'
    if (result.nearIds?.length) return result.percent >= 60 ? 'near' : 'retry'
    if (result.percent >= 80 && (result.hintIds?.length || result.extraCount)) return 'hinted'
    if (result.percent >= 60) return 'near'
    return 'retry'
  }
  function starMeter(n) {
    return `<span class="star-meter" aria-hidden="true">${[1, 2, 3].map(i =>
      `<span class="${i <= n ? 'star-lit' : 'star-unlit'}">${starSvg()}</span>`).join('')}</span>`
  }
  // The adoption contains the original receipt and the updated care snapshot
  // in a single storage write. Mirror receipts into portable progress so they
  // survive a transfer. Recover after a crash between the two writes.
  FI.PalWallet = {
    available: receipts => FI.Study.availableStars(state, receipts),
    ready: () => !FI.Store.stale(state),
    settled(receipts) {
      if (!receipts || Object.keys(receipts).every(id => state.palSpending?.[id] !== undefined)) return
      state.palSpending = {...state.palSpending,...receipts}
      persist()
      const balance = FI.Study.availableStars(state)
      for (const el of document.querySelectorAll('.star-balance b, .focus-stars b')) el.textContent = balance
      const badge = app.querySelector('.pal-balance')
      if (badge) badge.textContent = '★ ' + balance + (uiLang()==='zh' ? ' 可用星' : ' available')
    },
  }
  function starBalance() {
    return `<button class="star-balance" data-act="star-details" title="${th('stars.label')}">${starSvg()}<span class="sr-only">${th('stars.label')} </span><b>${FI.Study.availableStars(state)}</b></button>`
  }
  function showStarDetails() {
    const full = Object.values(state.groups).reduce((n, g) =>
      n + Object.values(g.stars ?? {}).filter(score => score === 3).length, 0)
    showModal(`<h3>${th('stars.label')} · ${FI.Study.availableStars(state)}</h3>
      <p>${th('stars.account', { earned: FI.Study.totalStars(state), spent: FI.Study.spentStars(state) })}</p>
      <p class="pill amber">${th('stars.history', { n: full })}</p>
      <p>${th('stars.explain')}</p>
      <p>${th('lib.score')} · ${FI.Study.readingStars(state)} ★</p><p class="tip">${th('lib.starInfo')}</p><p class="tip">${th('stars.limit')}</p>
      <div class="actions"><button class="btn primary" data-modal="cancel">${th('common.close')}</button></div>`)
  }
  function stageReward(r) {
    if (r.stars == null) return ''
    const best = state.groups[session.groupId].stars[r.mode]
    const caption = r.starGain
      ? th(session.round.isRetry ? 'round.restored' : 'stars.gain', { n: r.starGain })
      : th('stars.best', { n: best })
    return `<div class="stage-reward">${starMeter(r.stars)}
      <span class="sr-only">${th('stars.stage', { n: r.stars })}</span><b>${caption}</b>
      ${best < 3 && r.retryIds.length ? `<small>${th('stars.gap', { n: 3 - best })}</small>` : ''}</div>`
  }
  function groupReward(showGain = true) {
    const { stars, gained, max } = FI.Study.summary(session)
    if (!max) return ''
    return `<div class="stage-reward group-reward">${starSvg()}
      <b>${th('stars.group', { n: stars, max })}</b>
      ${showGain && gained ? `<span>${th('stars.gain', { n: gained })}</span>` : ''}</div>`
  }

  // Each newly earned star lifts from its own slot. The smaller glints
  // follow the same curve a few frames behind it.
  function flyStar(slot, destination, onArrival) {
    const from = slot.getBoundingClientRect()
    const x = from.left + from.width / 2
    const y = from.top + from.height / 2
    const dx = destination.left + destination.width / 2 - x
    const dy = destination.top + destination.height / 2 - y
    const side = slot.previousElementSibling ? (slot.nextElementSibling ? 0 : 1) : -1
    const bend = side * Math.min(48, Math.abs(dy) * .17)
    const flight = document.createElement('span')
    flight.className = 'star-flight'
    flight.setAttribute('aria-hidden', 'true')
    flight.innerHTML = '<i></i>'.repeat(8) + starSvg()
    celebrateRoot.append(flight)
    const duration = 840
    const startSize = slot.offsetWidth
    const path = Array.from({ length: 25 }, (_, index) => {
      const t = index / 24
      const arc = Math.sin(Math.PI * t)
      return { t, arc, x: x + dx * t + bend * arc, y: y + dy * (t + .17 * arc) }
    })
    const easing = 'cubic-bezier(.3,0,.5,1)'
    const star = flight.querySelector('.star')
    const lift = slot.querySelector('.star').animate([
      { opacity: 1 }, { opacity: .18, offset: .14 }, { opacity: .3, offset: .63 }, { opacity: 1 },
    ], { duration })
    flight.querySelectorAll('i').forEach((spark, i) => {
      const spread = (i % 2 ? 1 : -1) * (i + 1)
      spark.animate(path.map(({ x, y, arc }) => ({
        transform: `translate(${x + spread * arc}px,${y}px) scale(${(1.5 - i * .15) * arc})`,
        opacity: arc * (1 - i * .06),
      })), { duration, easing, delay: 26 * (i + 1) })
    })
    const travel = star.animate(path.map(({ t, x, y }) => {
      const size = startSize * (1 - t) + destination.width * t
      const spin = side * 13 * (1 - t) + 144 * t
      return { transform: `translate(${x}px,${y}px) rotate(${spin}deg) scale(${size / 64})`,
        opacity: Math.min(1, (1 - t) * 14), offset: t }
    }), { duration, easing })
    travel.onfinish = () => {
      if (!flight.isConnected) return
      flight.remove()
      onArrival()
    }
    return () => {
      travel.cancel()
      lift.cancel()
      flight.remove()
    }
  }

  // Credit is saved before any motion. Only the visible total counts up.
  let celebrateShownAt = 0
  let stopCollection = null
  const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  function collectStars(gain) {
    const counter = app.querySelector('.focus-stars')
    const slots = [...celebrateRoot.querySelectorAll('.star-lit')].slice(-gain)
    if (!counter || slots.length !== gain) return
    const bar = counter.closest('.focus-bar')
    bar.classList.add('collecting')
    const number = counter.querySelector('b')
    const total = Number(number.textContent)
    const cleanups = []
    let pulse
    stopCollection = () => {
      cleanups.forEach(cancel => cancel())
      pulse?.cancel()
      if (Number(number.textContent) !== total) number.textContent = total
      counter.style.minWidth = ''
      bar.classList.remove('collecting')
      stopCollection = null
    }
    if (FAST || reducedMotion() || !counter.animate) return
    // Keep the destination still even when the count goes from 9 to 10.
    counter.style.minWidth = counter.getBoundingClientRect().width + 'px'
    const destination = counter.querySelector('.star').getBoundingClientRect()
    let visible = total - gain
    number.textContent = visible
    function arrive() {
      number.textContent = ++visible
      pulse = counter.animate([
        { transform: 'scale(1)' },
        { transform: 'scale(1.15)', boxShadow: '0 0 0 6px #ffde8040, 0 0 26px #ffcf60bf', offset: .38 },
        { transform: 'scale(1)' },
      ], { duration: 210, easing: 'ease-out' })
    }
    slots.forEach((slot, i) => {
      const timer = setTimeout(() => {
        if (!counter.isConnected || reducedMotion()) { stopCollection?.(); return }
        cleanups.push(flyStar(slot, destination, arrive))
      }, 620 + i * 220)
      cleanups.push(() => clearTimeout(timer))
    })
    window.addEventListener('resize', stopCollection, { once: true })
    cleanups.push(() => window.removeEventListener('resize', stopCollection))
  }
  function dismissCelebration() {
    const wrap = celebrateRoot.firstElementChild
    if (!wrap || wrap.classList.contains('leaving')) return
    clearTimeout(celebrateTimer)
    stopCollection?.()
    const finish = () => {
      wrap.remove()
      FI.PalDock?.celebrate(wrap.dataset.palReaction)
    }
    if (FAST || reducedMotion()) { finish(); return }
    wrap.classList.add('leaving')
    celebrateTimer = setTimeout(finish, 160)
  }

  function milestoneBadge(days) {
    return `<div class="streak-milestone days-${days}">
      <span class="milestone-medal">${FI.icon('trophy')}</span>
      <div><b>${th('streak.milestone', { n: days })}</b><small>${th(`streak.milestone.${days}`)}</small></div>
      ${FI.icon('sparkles')}
    </div>`
  }
  // Keep reading milestones inline so they never interrupt a chapter.
  function readingMilestone(days, gain = 0) {
    const promoted = progress.rankReward(state, gain)
    const { fresh, arrival } = newAchievements()
    if (!promoted && !days && !fresh.length && !arrival) return
    const banner = document.createElement('div')
    banner.className = 'reading-milestone'
    banner.setAttribute('role', 'status')
    banner.innerHTML = promoted + journey.arrival(arrival) + (days ? milestoneBadge(days) : '') + progress.unlock(fresh)
    document.body.append(banner)
    setTimeout(() => banner.remove(), FAST ? 60 : 3000)
  }
  function showCelebration(result, { milestone, current, isNewDay }, { fresh, arrival }) {
    clearTimeout(celebrateTimer)
    stopCollection?.()
    const group = !result
    const tier = group ? 'group' : celebrationTier(result)
    const scored = result?.stars != null
    const gain = result?.starGain ?? 0
    const promoted = progress.rankReward(state, gain)
    const best = scored ? state.groups[session.groupId].stars[result.mode] : 0
    const steps = session.pipeline.length - 1
    const g = currentGroup()
    const label = group ? (session.review ? groupTitle(g) : g.id)
      : t('celebrate.step', { mode: modeShort(result.mode), i: session.pipelineIndex + 1, n: steps })
    const title = group ? t(session.review ? 'mistake.review.title' : 'celebrate.group.title')
      : result.nearIds?.length && result.percent === 100 ? t('celebrate.accent')
        : t(session.round?.isRetry && result.perfect ? 'celebrate.corrected' : `celebrate.round.${tier}`)
    const score = group ? '' : th('result.score', { correct: result.correct, total: result.total })
    const detail = group ? (session.review ? '' : esc(groupCaption(g)))
      : scored && best < 3 && result.retryIds.length ? th('stars.gap', { n: 3 - best })
        : result.nearIds?.length ? th('result.near', { n: result.nearIds.length })
        : !result.perfect ? th(`celebrate.mode.${result.mode}`)
          : scored && !gain ? th('stars.best', { n: best }) : ''
    const art = scored ? `<div class="celebrate-stars">${starMeter(result.stars)}
      <span class="sr-only">${th('stars.stage', { n: result.stars })}</span></div>`
      : `<div class="celebrate-medal">${FI.icon(session.review ? (group ? 'check' : 'refresh') : 'trophy')}</div>`
    const badge = gain ? `<div class="celebrate-gain">${starSvg()}<span aria-hidden="true">+${gain}</span>
      <span class="sr-only">${th('stars.gain', { n: gain })}</span></div>` : ''
    const streak = FI.Streak.streakStats(state)
    celebrateRoot.innerHTML = `<div class="celebrate-wrap">
      <section class="celebrate ${group ? 'group' : 'round'} tier-${tier}" role="status" aria-atomic="true">
        <div class="celebrate-scene">
          <span class="celebrate-label">${esc(label)}</span>
          <button class="celebrate-close" aria-label="${th('common.close')}" title="${th('celebrate.dismiss')}">${FI.icon('close')}</button>
          ${art}
          <div class="celebrate-sparks" aria-hidden="true">${'<i></i>'.repeat(6)}</div>
        </div>
        ${badge}
        <div class="celebrate-copy">
          <h4>${esc(title)}</h4>
          <p>${[score, detail].filter(Boolean).join(' · ')}</p>
          ${promoted}
          ${group ? groupReward(false) : ''}
          ${journey.arrival(arrival)}
          ${progress.unlock(fresh)}
          ${milestone ? milestoneBadge(milestone) : group
            ? `<div class="celebrate-streak">${FI.icon('flame')}${th('celebrate.streakChip', { n: streak.current })}</div>` : ''}
        </div>
      </section>
    </div>`
    // Keep the cue on this particular overlay. A delayed close must not
    // announce the next round's reward or replay stars on a retry.
    celebrateRoot.firstElementChild.dataset.palReaction =
      isNewDay && current > 1 ? 'streak' : gain > 0 ? 'stars' : 'complete'
    if (gain) collectStars(gain)
    celebrateShownAt = Date.now()
    celebrateTimer = setTimeout(dismissCelebration, FAST ? 60 : promoted || fresh.length || arrival ? 3900 : milestone ? 3200 : group ? 2800 : 1900 + gain * 220)
  }
  const uiName = () => (FI.UI_LANG_NAME ?? {})[uiLang()] ?? uiLang()
  const kindName = (kind) => t(`head.kind.${kind}`)

  /* ── display preferences ───────────────────────────────────── */
  function applyTheme() {
    if (!FI.themeOptions(state).includes(pref().theme)) pref().theme = 'light'
    const choice = pref().theme
    const resolved = choice === 'system'
      ? (window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
      : choice
    document.documentElement.dataset.theme = resolved
    const meta = document.querySelector('meta[name="theme-color"]')
    // Read the same ribbon colour used by the sticky toolbar. Keep the
    // original palette as fallback on ordinary dates and during opt-out.
    const ribbon = document.documentElement.dataset.holiday &&
      getComputedStyle(document.documentElement).getPropertyValue('--ribbon').trim()
    if (meta) meta.setAttribute('content', ribbon || THEME_COLOR[resolved] || THEME_COLOR.light)
  }
  // Browser chrome colour per palette, so a phone status bar matches the page.
  const THEME_COLOR = { coast: '#E6F5F7', ruska: '#FFF2DF', forest: '#EAF4EC', light: '#F4F7FA', dark: '#0F1720', cool: '#EAF2FA', warm: '#FBF4E9', aurora: '#0B2031' }
  function applyBgm() {
    if (!FI.Bgm) return
    FI.Bgm.setVolume(pref().bgmVolume)
    FI.Bgm.setTrack(pref().bgmTrack)
    if (pref().bgm) FI.Bgm.start(pref().bgmTrack)
    else FI.Bgm.stop()
  }
  function applyUiLang() {
    document.documentElement.lang = uiLang() === 'en' ? 'en' : 'zh-CN'
    document.title = t('app.title')
  }
  function applyPrefs() {
    document.documentElement.dataset.density = pref().density || 'standard'
    FI.Holiday?.sync(pref().holiday)
    applyTheme(); applyBgm(); applyUiLang()
    FI.Sfx?.setEnabled(pref().sfx !== false)
  }
  /** One door for every preference change: validate, apply, save, repaint the
      shell. Callers re-render their own view. */
  function setPref(key, value) {
    state.preferences = FI.sanitizePrefs({ ...state.preferences, [key]: value })
    applyPrefs()
    persist()
    SHELL?.sync()
  }
  window.matchMedia?.('(prefers-color-scheme: dark)')
    ?.addEventListener?.('change', () => { if (pref().theme === 'system') applyTheme() })

  /** zh / en lines, filtered by the "Chinese only / English only / both" setting. */
  function meaningLines(zh, en) {
    const lang = pref().meaningLang
    const out = []
    if (lang !== 'en') out.push(`<div class="zh">${esc(zh)}</div>`)
    if (lang !== 'zh') out.push(`<div class="en${lang === 'en' ? ' solo' : ''}">${esc(en)}</div>`)
    return out.join('')
  }
  function meaningInline(zh, en) {
    return esc(FI.formatMeaning(zh, en, pref().meaningLang))
  }
  function exampleSentence(ex) {
    const text = String(ex?.fi ?? '')
    const token = String(ex?.token ?? '')
    // Match whole words before falling back to a substring for older
    // examples. Short tokens can otherwise mark part of a preceding word.
    const target = token.toLocaleLowerCase('fi')
    const match = Array.from(text.matchAll(/[\p{L}:'’-]+/gu))
      .find(part => part[0].toLocaleLowerCase('fi') === target)
    const i = match?.index ?? (target ? text.toLocaleLowerCase('fi').indexOf(target) : -1)
    if (i < 0) return esc(text)
    return `${esc(text.slice(0, i))}<b class="ex-word">${esc(text.slice(i, i + token.length))}</b>${esc(text.slice(i + token.length))}`
  }
  function exampleBlock(ex) {
    if (!ex?.fi) return ''
    // The example is never chained after the word: it stays opt-in behind the
    // speaker button. Provenance notes live in the ⓘ panel, not on the card.
    return `<div class="example">
      <div class="example-head"><b>${th('mem.example')}</b>${ex.cefr ? `<span class="badge blue" title="${th('mem.exampleLevel')}">${esc(ex.cefr)}</span>` : ''}</div>
      <div class="example-fi fi">${exampleSentence(ex)} ${speechButton(ex.fi, ex.audio?.path, 'audio.example', 'ex-speak')}</div>
      <div class="example-meaning">${meaningLines(ex.zh, ex.en)}</div>
    </div>`
  }
  /** Compact meaning block used on the listen-mode option cards. */
  function meaningOption(zh, en) {
    const lang = pref().meaningLang
    const out = []
    if (lang !== 'en') out.push(`<span class="om zh">${esc(zh)}</span>`)
    if (lang !== 'zh') out.push(`<span class="om en${lang === 'en' ? ' solo' : ''}">${esc(en)}</span>`)
    return `<span class="optcard-meaning">${out.join('')}</span>`
  }

  function showSaveIssue() {
    const conflict = FI.Store.stale(state)
    const html = `<span>${th(conflict ? 'save.conflict' : 'toast.storageFailed')}</span>
      <button class="btn sm" data-save="export">${th('me.data.export')}</button>
      <button class="btn sm primary" data-save="${conflict ? 'reload' : 'retry'}">${th(conflict ? 'save.reload' : 'save.retry')}</button>`
    if (saveAlert.innerHTML !== html) saveAlert.innerHTML = html
    saveAlert.hidden = false
  }
  saveAlert.addEventListener('click', event => {
    const action = event.target.closest('[data-save]')?.dataset.save
    if (action === 'reload') window.location.reload()
    if (action === 'export') doExport()
    if (action === 'retry') persist()
  })
  window.addEventListener('storage', event => {
    if ((event.key === FI.Store.KEY || event.key === null) && FI.Store.stale(state)) showSaveIssue()
  })

  function updateStudyClock() {
    const now = performance.now()
    if (session && !session.recap && session.phase !== 'complete') {
      if (activeSince != null) session.activeMs = Math.round((session.activeMs ?? 0) + now - activeSince)
      activeSince = !document.hidden && ui.view === 'learn' && !state.paused ? now : null
    } else activeSince = null
  }
  document.addEventListener('visibilitychange', () => {
    if (session && session.phase !== 'complete') persist()
  })

  function persist() {
    updateStudyClock()
    // Active sessions are held by reference. Completing a group releases it
    // before the summary is shown, so that screen cannot resurrect it.
    const saved = FI.Store.save(state)
    if (saved) saveAlert.hidden = true
    else showSaveIssue()
    return saved
  }
  // Keep the notice outside the rendered view so a normal re-render never
  // removes it or steals focus. Dismissing it leaves Settings available.
  let updateNotice, noticeRequest = 0
  function updateDetails(next) {
    const current = SHELL?.release
    if (!next || !current) return null
    // A deployment can rebuild the same public version. Show short build
    // identifiers in that case instead of claiming identical versions differ.
    const rebuild = current.version===next.version
    const label = r => 'v'+r.version+(rebuild && r.revision ? ' · '+r.revision.slice(0,7) : '')
    return {title:label(current)+' → '+label(next), notes:rebuild ? [] : next[uiLang()]}
  }
  function updateStatusText() {
    const {state, version} = FI.Offline.status
    return [version && t('update.online',{version}), state && t('update.'+state)].filter(Boolean).join(' · ')
  }
  function updateButtonLabel() {
    const {state} = FI.Offline.status
    if (state==='incomplete' || state==='unreachable') return t('update.retry')
    return t(FI.Offline.ready() ? 'update.now' : 'update.check')
  }
  function refreshUpdateStatus() {
    const line = app.querySelector('[data-update-status]')
    if (line) line.textContent = updateStatusText()
    const button = app.querySelector('[data-act="check-update"]')
    if (button) button.textContent = updateButtonLabel()
  }
  async function offerUpdate() {
    const request = ++noticeRequest
    const info = updateDetails(await FI.Offline.nextRelease())
    if (request!==noticeRequest || !FI.Offline.ready()) return
    if (!updateNotice?.isConnected) {
      updateNotice = document.createElement('aside')
      updateNotice.className = 'app-update'
      updateNotice.setAttribute('aria-live','polite')
      document.body.append(updateNotice)
    }
    updateNotice.innerHTML = `<div class="update-summary">
      <strong>${th('update.title')}</strong>
      ${info ? `<span dir="ltr">${esc(info.title)}</span>` : ''}
      ${info?.notes.length ? `<ul>${info.notes.map(note=>`<li>${esc(note)}</li>`).join('')}</ul>` : ''}
      </div><div class="update-actions">
      <button class="btn sm ghost" data-later>${th('update.later')}</button>
      <button class="btn sm primary" data-update>${th('update.now')}</button></div>`
    updateNotice.querySelector('[data-later]').onclick = () => { noticeRequest++; updateNotice.remove() }
    updateNotice.querySelector('[data-update]').onclick = installUpdate
    const button = app.querySelector('[data-act="check-update"]')
    if (button) button.textContent = t('update.now')
  }
  async function installUpdate() {
    // Recheck deferred releases before asking for confirmation. A fully
    // downloaded snapshot remains usable even without a network connection.
    if (navigator.onLine) {
      const result = await FI.Offline.check()
      if (result!=='ready') return toast(t('update.'+result))
    }
    const target = FI.Offline.candidate()
    if (!target) return toast(t('update.failed'))
    // The user may have deferred an earlier release. Re-read the waiting
    // version before confirming, including when launched from Settings.
    const info = updateDetails(await FI.Offline.nextRelease())
    const summary = info ? [info.title,...info.notes.map(note=>'• '+note),''].join('\n')+'\n' : ''
    if (target!==FI.Offline.candidate() || !window.confirm(summary+t('update.confirm')) || !persist()) return
    for (const button of document.querySelectorAll('.app-update button,[data-act="check-update"]')) {
      button.disabled = true
      if (!button.hasAttribute('data-later')) button.textContent = t('update.applying')
    }
    activateUpdate()
  }
  const activateUpdate = FI.Offline?.startUpdates?.(offerUpdate, reason => {
    updateNotice?.remove()
    const button = app.querySelector('[data-act="check-update"]')
    if (button) {
      button.disabled = false
      button.textContent = t('update.check')
    }
    toast(t(reason==='download' ? 'update.download' : 'update.failed'))
  }, refreshUpdateStatus)
  async function checkUpdate(button) {
    if (FI.Offline.ready() && FI.Offline.status.state==='ready') return installUpdate()
    button.disabled = true
    try {
      const result = await FI.Offline.check()
      if (result==='ready') offerUpdate()
      else toast(t('update.'+result))
    } catch { toast(t('update.failed')) }
    finally { button.disabled = false }
  }
  function toast(msg) {
    toastEl.textContent = msg
    toastEl.classList.add('show')
    clearTimeout(toastEl._t)
    toastEl._t = setTimeout(() => toastEl.classList.remove('show'), 2200)
  }
  function later(fn, ms) {
    clearTimeout(ui.timer)
    const token = ++ui.token
    ui.timer = setTimeout(() => { if (token === ui.token) fn() }, ms)
  }
  /* The hint peek owns its own timer: the shared ui.timer is cancelled by any
     other delayed action, which would otherwise leave the answer on screen. */
  let peek = null
  let peekTimer = null
  function clearPeek() {
    if (peekTimer) { clearTimeout(peekTimer); peekTimer = null }
    peek = null
  }
  function stopTimers() { clearTimeout(ui.timer); ui.token++; clearPeek(); reader.stop() }

  /* ── image rendering ──────────────────────────────────────── */
  function imageAlt(image) {
    return uiLang() === 'en' ? (image?.altEn ?? image?.altZh) : (image?.altZh ?? image?.altEn)
  }
  /* Illustrations are full-colour WebP paintings from multiple sources. They are
     shown as-is in both light and dark themes (the art carries its own
     background), so no theme-dependent src rewrite is needed. Any other
     format kept for reference is also displayed unchanged. */
  function picture(image, seed, cls, alt, lazy) {
    const label = esc(alt ?? imageAlt(image) ?? t('mem.imageFallback'))
    if (image?.path) {
      // `lazy` is for long grids (the codex): without it every illustration in
      // the list is fetched up front, including the ones far below the fold.
      const defer = lazy ? ' loading="lazy" decoding="async"' : ''
      return `<img class="${cls}" src="${esc(image.path)}" alt="${label}" data-motif="${esc(image.motif ?? 'idea')}" data-seed="${esc(seed)}"${defer}>`
    }
    return `<div class="${cls}" role="img" aria-label="${label}">${FI.motifSVG(image?.motif ?? 'idea', seed)}</div>`
  }

  const { speechButton, replayButton, speedButtons, syncVoice, stopSound, finnishVoice, voiceHint, speak, play, speakSequence, holdFor } =
    FI.createPronunciation({ app, esc, t, th, toast, FAST })
  /** Auto-read once per newly shown card/question.
      Memorise: only the lemma plays — many example sentences are still
      template-generated, so they stay opt-in behind their own speaker button
      instead of being chained after the word. Listen: each question plays once.
      Dictation has its own entry hook below so it can never be skipped by a
      phase-list change. Re-renders of the same card do not repeat the sound. */
  function autoSpeak() {
    if (!autoplayOn() || !session || ui.transition) return
    const p = session.phase
    if (!['memorize', 'listen'].includes(p)) return
    const r = session.round
    if (!r || r.feedback) return
    let steps, key
    if (p === 'memorize') {
      const item = source(session.kind).get(r.scopeIds[r.index])
      if (!item) return
      steps = [{
        text: session.kind === 'word' ? item.lemma : item.fiText,
        path: FI.itemAudio(item),
        sec: FI.itemAudioSec(item),
      }]
      key = `memorize:${session.groupId}:${session.attempt}:${r.index}`
    } else {
      const q = r.questions?.[r.index]
      if (!q?.audioText) return
      steps = [{ text: q.audioText, path: q.audioFile, sec: q.audioSec }]
      key = `listen:${r.mode}:${r.attempt}:${r.index}`
    }
    if (session._spoken === key) return
    session._spoken = key
    speakSequence(steps)
  }
  /** The dictation prompt is read as soon as the round appears, exactly like
      listen. This is a dedicated hook called from renderLearn so a shared
      phase list can never silently drop it. Entry playback is always normal
      speed; the slow button stays opt-in. */
  function autoPlayDictation() {
    if (!autoplayOn() || !session || ui.transition || session.phase !== 'dictation') return
    const r = session.round
    if (!r || r.feedback) return
    const q = r.questions?.[r.index]
    if (!q?.audioText) return
    const key = `dictation:${r.mode}:${r.attempt}:${r.index}`
    if (session._spoken === key) return
    session._spoken = key
    speak(q.audioText, 'normal', q.audioFile)
  }

  /* ── session lifecycle ────────────────────────────────────── */
  function initSlots(q) {
    return q.letters.map((ch, i) => (q.reveal[i] ? ch : ''))
  }
  // Paused sessions saved before the clickable keyboard was added have no
  // `keyboard` array (or still carry the old 14-key board); rebuild it
  // deterministically instead of showing š/ž.
  function letterPool(q, mode, r) {
    const placed = q.letters.map((ch, i) => q.reveal[i] ||
      r?.hintRevealed?.includes(i) ||
      String(r?.slots?.[i] ?? '').toLowerCase() === ch)
    return FI.refillLetterPool(q.keyboard, q.letters, placed,
      FI.hash(`${session?.groupId ?? ''}:${q.itemId}:${mode}`))
  }
  /** Everything a learner perceives as "the same round": item order, option
      order, and the two match rows. Used to prove a retry really is new. */
  function roundSignature(r) {
    if (!r) return ''
    const options = (r.questions ?? []).map((q) => (q.options ?? []).map((o) => o.id).join('>'))
    const pairs = r.pairs
      ? [r.pairs.left.map((x) => x.id).join('>'), r.pairs.right.map((x) => x.id).join('>')]
      : []
    return JSON.stringify([r.scopeIds, options, pairs])
  }

  function selectionQuestions(group, mode, scopeIds, seed, previous = []) {
    const build = mode === 'choice' ? FI.buildChoiceQuestions : FI.buildSelectQuestions
    return build(group, pack, {
      // Quick reviews create just one question at a time. Keep a bounded
      // history of graded choices so pause/resume never counts a render.
      previous,
      history: Array.isArray(session.quick?.slots) ? session.quick.slots : [],
      last: session.quick ? session.round?.questions?.[0]?.options?.map(o => o.id) : undefined,
      scopeIds, seed, optionCount: 4, meaningLang: pref().meaningLang,
      textOnly: mode === 'findImage', hideLabel: mode === 'listen',
    })
  }

  function buildRound(mode, scope, seed, previousOrder, previousQuestions) {
    const g = currentGroup()
    // Every round gets its own item order. `previousOrder` stops two rounds
    // in a row from presenting the same five words in the same sequence; for
    // the first round it is the canonical order from the content pack.
    const order = fixedItems()
      ? scope.slice()
      : FI.shuffleItems(scope, seed + 991, previousOrder)
    const r = {
      mode,
      scopeIds: order.slice(),
      attempt: session.attempt,
      index: 0,
      questions: [],
      answers: [],
      feedback: null,
      hintsUsed: 0,
      hintRevealed: [],
      slots: [],
      lastInput: '',
      speed: 'normal',
      selected: null,
      flash: null,
      matched: [],
      mismatches: [],
      pairs: null,
    }
    if (SELECT_MODES.includes(mode)) {
      r.questions = selectionQuestions(g, mode, order, seed, previousQuestions)
      r.scopeIds = r.questions.map(q => q.itemId)
    } else if (mode === 'match') {
      r.pairs = FI.buildMatchPairs(g, pack, order, seed, pref().meaningLang)
    } else if (LETTER_MODES.includes(mode)) {
      r.questions = FI.buildLetterQuestions(g, pack, order, mode, pref().meaningLang)
      if (session.quick && g.kind === 'word' && mode === 'cloze') {
        const question = r.questions[0]
        question.fiLine = FI.contextPrompt(maps.words.get(question.itemId))
      }
      // Do not pre-fill letters on an unaided sentence attempt. Corrections
      // and normal lessons keep the usual scaffolded cloze keyboard.
      if (session.quick && !session.quick.retry && mode === 'cloze') {
        const q = r.questions[0]
        q.reveal = q.letters.map(ch => !FI.isFinnishLetter(ch))
        q.keyboard = FI.buildLetterPool(q.letters, q.reveal, seed)
      }
      r.slots = initSlots(r.questions[0])
    }
    return r
  }

  function makeRound(mode, scope, isRetry) {
    const base = session.seed ?? FI.hash(session.groupId)
    const seedFor = (k) => base + session.attempt * 101 + session.pipelineIndex * 31 +
      FI.hash(mode) * 13 + (isRetry ? 7 : 0) + k * 7919
    const previousOrder = session.round?.scopeIds ?? session.itemIds
    // A retry must not hand back the round the learner just failed. The seed
    // already moves with the attempt, but a short scope (two items, four
    // options, two match rows) can land on the identical arrangement by
    // chance, so re-roll until the signature differs.
    const previous = isRetry ? roundSignature(session.round) : ''
    const previousQuestions = isRetry ? session.round?.questions : undefined
    let r = buildRound(mode, scope, seedFor(0), previousOrder, previousQuestions)
    for (let k = 1; k <= 8 && previous && roundSignature(r) === previous; k++) {
      r = buildRound(mode, scope, seedFor(k), previousOrder, previousQuestions)
    }
    r.isRetry = isRetry
    return r
  }

  function beginSession(g, opts = {}, review = false) {
    activeSince = null
    stopTimers()
    ui.transition = false
    toastEl.classList.remove('show')
    // A fresh seed per group shuffles only the five items; the stage order
    // stays fixed. The seed is persisted so pause/resume keeps the same item
    // sequence, and is never used to reorder the practice modes.
    const seed = fixedItems() ? 0 : newSeed()
    const pipeline = FI.buildPipeline(g.kind, state.preferences.enabledModes)
    sessionPal = FI.Pals?.current()?.id ?? null
    session = {
      groupId: g.id,
      level: g.level,
      kind: g.kind,
      itemIds: g.itemIds.slice(),
      seed,
      // A single pair reveals its own answer. Skip it when other modes are available.
      pipeline: g.itemIds.length === 1 && pipeline.length > 3 ? pipeline.filter(m => m !== 'match') : pipeline,
      pipelineIndex: 0,
      phase: 'memorize',
      scopeIds: (opts.scopeIds ?? g.itemIds).slice(),
      attempt: opts.attempt ?? 1,
      retryCount: opts.retryCount ?? 0,
      review,
      recap: Boolean(opts.recap),
      reviewCorrect: review ? [] : undefined,
      round: null, // replaced below, once `session` is fully assigned
      results: {},
      corrections: {},
      lastResult: null,
      lastWrongIds: [],
      startedAt: opts.switchFrom?.startedAt ?? new Date().toISOString(),
      _spoken: null,
      _flipSpoken: null,
    }
    if (opts.quick) {
      session.quick = { index: 0, first: [], retry: false,
        modes: session.itemIds.map(id => FI.Study.recallMode(state, id, g.kind)) }
      setupQuickQuestion()
    } else session.round = makeRound('memorize', session.scopeIds, false)
    // Switching before the first answer is still one batch. Attribute the
    // original start to the selected method instead of recording a dropout.
    const startEvent = opts.switchFrom && state.eventLog.findLast(e =>
      e.type === 'review_started' && e.payload?.startedAt === session.startedAt)
    if (startEvent) startEvent.payload.method = 'full'
    else if (review && !opts.recap) FI.Store.event(state, 'review_started', {
      method: opts.quick ? 'quick' : 'full', total: g.itemIds.length, startedAt: session.startedAt,
      ids: session.itemIds, due: session.itemIds.filter(id => {
        const review = state.reviews[id]
        return review?.intervalDays > 0 && !review.relearning && Date.parse(review.dueAt) <= Date.parse(session.startedAt)
      }),
    })
    FI.Store.activate(state, session)
    ui.view = 'learn'
    persist()
    render()
  }

  function startGroup(groupId, opts = {}) {
    const g = groupById.get(groupId)
    if (!g) { toast(t('toast.groupMissing')); return }
    if (savedGroup(groupId)) return resumeSession(groupId)
    beginSession(g, opts, false)
  }

  function startReview(ids, options = {}) {
    const itemIds = ids.slice(0, FI.GROUP_SIZE)
    if (!itemIds.length) return
    if (itemIds.every(id => reader.reviewEntry(id))) {
      reader.startReview(itemIds)
      return
    }
    const kind = source('word').has(itemIds[0]) ? 'word' : 'sentence'
    if (itemIds.some((id) => !source(kind).has(id))) { toast(t('mistake.sameKind')); return }
    const levels = [...new Set(itemIds.map((id) => source(kind).get(id)?.cefr).filter(Boolean))]
    const g = {
      id: FI.Store.REVIEW_ID,
      title: t('mistake.review.group'),
      titleEn: 'Mistake review',
      kind,
      level: levels.length === 1 ? levels[0] : 'mixed',
      itemIds,
      size: itemIds.length,
    }
    beginSession(g, { scopeIds: itemIds, ...options }, true)
  }

  // A quick batch has one first attempt per item and at most one correction.
  // Only the current question is built, preserving the existing input controls.
  function setupQuickQuestion() {
    const quick = session.quick
    const id = session.itemIds[quick.index]
    session.phase = quick.modes[quick.index]
    session._spoken = null
    session.attempt = 2 * quick.index + (quick.retry ? 2 : 1)
    session.round = makeRound(session.phase, [id], quick.retry)
    if (!session.round.questions.length) {
      session.phase = 'cloze'
      session.round = makeRound('cloze', [id], quick.retry)
    }
  }

  function answerQuick(answer) {
    const r = session.round
    if (r.feedback) return
    stopTimers()
    const correct = answer.correct && !answer.near && !answer.hintUsed
    r.feedback = { ...answer, correct }
    if (SELECT_MODES.includes(r.mode)) {
      const slots = session.quick.slots
      session.quick.slots = [...(Array.isArray(slots) ? slots.slice(-3) : []), FI.answerSlot(r.questions[0])]
    }
    FI.Store.recordQuickAnswer(state, session, answer)
    announce(correct ? 'answer.correct' : 'answer.incorrect', { answer: FI.itemLabel(source(session.kind).get(answer.itemId), session.kind) })
    sfx(correct ? 'correct' : answer.hintUsed ? 'tap' : 'wrong')
    persist()
    render()
    if (correct) later(advanceQuick, r.questions[0].target && !FAST ? 4500 : DELAY.feedback)
    else window.scrollTo(0, 0)
  }

  function advanceQuick(retry = false) {
    if (!session?.quick || !session.round?.feedback) return
    stopTimers()
    const q = session.quick
    if (retry && !q.retry && !session.round.feedback.correct) q.retry = true
    else { q.index++; q.retry = false }
    if (q.index >= session.itemIds.length) {
      session.resolvedCount = q.first.filter(x => x.correct || x.corrected).length
      FI.Store.event(state, 'quick_round', {
        // Reuse the same compact evidence format as a normal round. A
        // corrected answer is still a miss on the original retrieval trial.
        samples: q.first.map(({id,mode,correct}) => ({id,mode,ok:correct})),
        due: q.first.filter(x => x.dueSample).map(x => x.correct),
        total: q.first.length, correct: q.first.filter(x => x.correct).length,
        corrected: q.first.filter(x => x.corrected).length,
        wrongIds: q.first.filter(x => !x.correct).map(x => x.id),
        // Optional local comparison of next-due recall after quick/full review.
        followUp: q.first.filter(x => x.after).map(({ id, after, correct }) => ({ id, after, correct })),
      })
      finishGroup()
      return
    }
    setupQuickQuestion()
    persist()
    render()
    window.scrollTo(0, 0)
    focusPageHeading('learn')
  }

  function enterMode(mode, scope, isRetry = false) {
    const idx = session.pipeline.indexOf(mode)
    session.pipelineIndex = idx >= 0 ? idx : Math.min(session.pipelineIndex + 1, session.pipeline.length - 1)
    session.phase = mode
    session.lastResult = null
    session.round = makeRound(mode, scope, isRetry)
    if (SELECT_MODES.includes(mode) && !session.round.questions.length) { advance(); return }
    announce('practice.progress', { mode: modeLabel(mode), pos: 1, total: session.round.questions?.length ?? scope.length })
    ui.transition = false
    stopTimers()
    persist()
    render()
  }

  function nextModeLabel() {
    return modeLabel(session.pipeline[session.pipelineIndex + 1] ?? 'complete')
  }

  function advance() {
    const nextIdx = session.pipelineIndex + 1
    if (nextIdx >= session.pipeline.length) { finishGroup(); return }
    session.pipelineIndex = nextIdx
    const next = session.pipeline[nextIdx]
    if (next === 'complete') finishGroup()
    else enterMode(next, session.itemIds)
  }

  // A badge can unlock in any stage, long before the group summary.
  function collectAchievements(milestone) {
    const earned = newAchievements()
    const log = session.achievements ??= { badges: [] }
    log.badges.push(...earned.fresh.map(b => b.id))
    if (earned.arrival) log.stop = earned.arrival.index
    if (milestone) log.streak = milestone
    return earned
  }

  function finishGroup() {
    updateStudyClock()
    stopTimers()
    session.choicePercent = session.results.choice?.percent ?? 0
    session.clozePercent = session.results.cloze?.percent ?? 0
    const wasComplete = state.groups[session.groupId]?.status === 'completed'
    FI.Store.recordComplete(state, session)
    if (!session.review && !wasComplete) {
      const level = FI.Study.levelProgress(state).find(row => row.level === session.level)
      if (level?.total && level.done === level.total) session.levelCompleted = level.level
    }
    const studyDay = FI.Streak.markStudyDay(state)
    const { milestone } = studyDay
    sfx('complete')
    if (session.review && !session.recap) {
      if (!session.quick) session.resolvedCount = FI.Store.resolveMistakes(state, session.reviewCorrect ?? [], 'review').length
      FI.Store.event(state, 'review_finished', {
        method: session.quick ? 'quick' : 'full', total: session.itemIds.length, startedAt: session.startedAt,
        activeMs: session.activeMs ?? 0, resolved: session.resolvedCount,
      })
    }
    session.phase = 'complete'
    session.round = null
    session.lastResult = null
    const earned = collectAchievements(milestone)
    const saved = persist()
    if (saved && !wasComplete && !session.review && !session.quick && !session.recap &&
        groupById.has(session.groupId) && state.groups[session.groupId]?.status === 'completed') {
      if (sessionPal && FI.Pals?.current()?.id === sessionPal) FI.Pals.complete(session.groupId, today())
    }
    render()
    if (!session.quick) showCelebration(null, studyDay, earned)
  }

  function finishRound() {
    stopTimers()
    const r = session.round
    if (!r) return
    let total, correct, wrongIds, hintIds, percent
    let extraKey = '', extraCount = 0
    if (r.mode === 'match') {
      correct = r.answers.length
      wrongIds = [...new Set(r.mismatches)]
      hintIds = []
      // Both card ids are logged for each wrong pair. Count the attempt once.
      extraCount = r.mismatches.length / 2
      total = correct + extraCount
      percent = total ? Math.round((correct / total) * 100) : 0
      extraKey = 'result.mismatch'
    } else {
      total = r.answers.length
      correct = r.answers.filter((a) => a.correct).length
      wrongIds = [...new Set(r.answers.filter((a) => !a.correct).map((a) => a.itemId))]
      hintIds = [...new Set(r.answers.filter((a) => a.hintUsed).map((a) => a.itemId))]
      percent = total ? Math.round((correct / total) * 100) : 0
      if (r.mode === 'dictation') { extraKey = 'result.hinted'; extraCount = hintIds.length }
    }
    const nearIds = r.answers.filter(a => a.near).map(a => a.itemId)
    if (nearIds.length) { extraKey = 'result.near'; extraCount = nearIds.length }
    const retryIds = [...new Set([...wrongIds, ...(r.mode === 'dictation' ? hintIds : nearIds)])]
    const result = {
      mode: r.mode,
      label: modeLabel(r.mode),
      total, correct, wrongIds, hintIds, nearIds, retryIds, percent,
      extraKey, extraCount,
      perfect: retryIds.length === 0,
      fullRound: !r.isRetry && r.scopeIds.length === session.itemIds.length,
    }
    announce('result.score', { correct, total })
    // A later mode must not silently clear an earlier missed item. Only
    // correcting the same stage can remove that miss.
    if (session.review) {
      session.reviewMisses ??= {}
      session.reviewMisses[r.mode] = retryIds
      const pending = new Set(Object.values(session.reviewMisses).flat())
      const answered = new Set([...(session.reviewAnswered ?? session.reviewCorrect ?? []), ...r.answers.map(a => a.itemId)])
      session.reviewAnswered = [...answered]
      session.reviewCorrect = session.itemIds.filter(id => answered.has(id) && !pending.has(id))
    }
    FI.Store.recordRound(state, session, result)
    const studyDay = FI.Streak.markStudyDay(state)
    const { milestone } = studyDay
    FI.Study.trackResult(session, result)
    session.phase = 'result'
    r.feedback = null
    const earned = collectAchievements(milestone)
    persist()
    render()
    showCelebration(result, studyDay, earned)
  }

  /** A one-item retry corrects a single word and calls it a round. Pull one
      more item from the same group so the learner always has two to work on.
      Deterministic per attempt, so pause/resume is stable, but a different
      companion each time so the same filler does not keep reappearing. */
  function padRetryScope(ids) {
    if (ids.length >= 2) return ids.slice()
    const pool = session.itemIds.filter((id) => !ids.includes(id))
    if (!pool.length) return ids.slice()
    const at = FI.hash(`${session.groupId}:${session.attempt}:${session.pipelineIndex}`) % pool.length
    return [...ids, pool[at]]
  }

  function retryRound() {
    const wrong = session.lastResult?.retryIds ?? []
    if (!wrong.length) return
    const mode = session.pipeline[session.pipelineIndex]
    const ids = SELECT_MODES.includes(mode) ? padRetryScope(wrong) : wrong
    session.attempt++
    session.retryCount++
    enterMode(mode, ids, true)
    toast(t('toast.retry', { n: ids.length, mode: modeLabel(mode) }))
  }

  /** Park the running practice session in the store. Nothing is lost: Today's
      task card (or the group's Continue button) picks it up again. */
  function pauseSession() {
    stopTimers()
    ui.transition = false
    if (session && session.phase !== 'complete') state.paused = true
    persist()
    session = null
  }
  function resumeSession(id = state.session?.groupId) {
    const saved = savedGroup(id)
    if (!saved) return
    const group = currentGroup(saved)
    if (!group || !saved.round || !Array.isArray(saved.pipeline) || !saved.itemIds?.length ||
        !saved.itemIds.every(id => source(saved.kind).has(id))) {
      FI.Store.release(state, id)
      persist(); render(); toast(t('toast.oldSession'))
      return
    }
    stopTimers()
    toastEl.classList.remove('show')
    sessionPal = FI.Pals?.current()?.id ?? null
    session = saved
    FI.Study.restoreResults(session)
    session._spoken = null
    FI.Store.activate(state, session)
    ui.view = 'learn'
    ui.transition = false
    const r = session.round
    // A language change or an older save can make previously distinct options
    // identical. Replace only unanswered, ambiguous questions, in place.
    if (SELECT_MODES.includes(session.phase)) {
      const items = source(session.kind)
      for (let i = r.questions.length - 1; i >= r.index + Number(Boolean(r.feedback)); i--) {
        const q = r.questions[i]
        const options = q.options.map(o => items.get(o.id)).filter(Boolean)
        if (options.length < 2 || !options.some(item => item.id === q.itemId) ||
            FI.distinctOptions(options, session.kind, pref().meaningLang).length !== q.options.length) {
          const replacement = selectionQuestions(group, r.mode, [q.itemId], (session.seed ?? 0) + i)
          r.questions.splice(i, 1, ...replacement)
        }
      }
      r.scopeIds = r.questions.map(q => q.itemId)
      if (!r.questions.length && session.quick) {
        setupQuickQuestion()
        persist()
        render()
        return
      }
      if (!r.questions.length) { advance(); return }
      if (r.index >= r.questions.length) { finishRound(); return }
    }
    if (session.quick && r.feedback) {
      if (r.feedback.correct) advanceQuick()
      else { persist(); render() }
      return
    }
    // Feedback timers disappear on reload or pause. Complete the pending
    // transition once, without submitting the learner's answer again.
    if (session.phase === 'match') {
      r.flash = null
      if (r.matched.length === r.scopeIds.length) { finishRound(); return }
    } else if (session.phase !== 'result' && r.feedback && !r.feedback.near) {
      nextQuestion()
      return
    } else if (session.phase === 'dictation' && maybeAutoSubmit(r.questions[r.index], r, true)) {
      // Pausing during the correction window cancelled its timer.
      persist()
      return
    }
    persist()
    render()
  }
  function goHome(msg) {
    pauseSession()
    gameSession = null
    ui.view = 'today'
    persist()
    render()
    if (msg && saveAlert.hidden) toast(msg)
  }

  /* ── answer handling ──────────────────────────────────────── */
  function nextQuestion() {
    const r = session.round
    if (!r) return
    if (session.quick) return advanceQuick()
    clearPeek()
    // Only a question that is showing feedback may advance. Auto-playback now
    // holds the screen longer than the old fixed delay, so the "next" button
    // and the pending timer can both fire; without this guard the second call
    // would silently skip a question.
    if (!r.feedback) return
    if (r.index < r.questions.length - 1) {
      r.index++
      r.feedback = null
      r.hintsUsed = 0
      r.hintRevealed = []
      r.lastInput = ''
      if (LETTER_MODES.includes(r.mode)) {
        r.slots = initSlots(r.questions[r.index])
        r.slotCursor = null
      }
      announce('practice.progress', { mode: modeLabel(r.mode), pos: r.index + 1, total: r.questions.length })
      persist()
      render()
    } else finishRound()
  }

  function pick(idx) {
    if (!session || !SELECT_MODES.includes(session.phase)) return
    const r = session.round
    if (r.feedback) return
    const q = r.questions[r.index]
    const opt = q.options[idx]
    if (!opt) return
    const correct = opt.id === q.itemId
    if (session.quick) return answerQuick({ itemId: q.itemId, chosenId: opt.id, correct })
    r.answers.push({ itemId: q.itemId, chosenId: opt.id, correct, hintUsed: false })
    r.feedback = { idx, correct, correctIdx: q.options.findIndex((o) => o.id === q.itemId) }
    const answer = q.options[r.feedback.correctIdx]?.label ?? ''
    announce(correct ? 'answer.correct' : 'answer.incorrect', { answer })
    sfx(correct ? 'correct' : 'wrong')
    let hold = DELAY.feedback
    if (session.phase === 'choice') {
      // Choice is answered from meaning + picture, so the word is silent until
      // the learner commits. Read it now, right or wrong — that is the moment
      // the sound belongs to what they just chose. User-triggered, so no
      // autoplay gate; a per-question key stops a re-render repeating it.
      const pickKey = `choice:${session.groupId}:${r.attempt}:${r.index}`
      if (session._flipSpoken !== pickKey) {
        session._flipSpoken = pickKey
        speak(q.label, 'normal', q.audioFile)
        hold = Math.max(hold, holdFor(q.audioSec))
      }
    } else if (correct && session.phase === 'findImage') {
      // Find-image reward: flip the correct card to its picture and read the
      // word once. This is user-triggered (a click), so no autoplay gate; a
      // per-question key prevents a second sound on re-render / resume.
      const flipKey = `findImage:${session.groupId}:${r.attempt}:${r.index}`
      if (session._flipSpoken !== flipKey) {
        session._flipSpoken = flipKey
        speak(q.audioText, 'normal', q.audioFile)
      }
      hold = DELAY.flipReward
    }
    persist()
    render()
    later(nextQuestion, hold)
  }

  function assemble(q, r) {
    return q.letters.map((ch, i) => (q.reveal[i] || r.hintRevealed.includes(i) ? ch : (r.slots[i] ?? ''))).join('')
  }

  function submitAnswer() {
    if (!session || !LETTER_MODES.includes(session.phase)) return
    const r = session.round
    if (r.feedback) return
    clearPeek()
    const q = r.questions[r.index]
    const outstanding = q.letters.some((_, i) => !q.reveal[i] && !r.hintRevealed.includes(i) && !r.slots[i])
    if (outstanding) { toast(t('toast.slotsIncomplete')); return }
    const val = assemble(q, r)
    const { correct, near } = FI.gradeSpelling(val, q.answer, r.mode)
    if (session.quick) return answerQuick({ itemId: q.itemId, typed: val, correct, near })
    r.lastInput = val
    r.answers.push({ itemId: q.itemId, correct, near, hintUsed: r.hintsUsed > 0, typed: val })
    r.feedback = { correct, near, answer: q.answer, val }
    announce(near ? 'answer.near' : correct ? 'answer.correct' : 'answer.incorrect', { typed: val, answer: q.answer })
    sfx(near ? 'tap' : correct ? 'correct' : 'wrong')
    persist()
    render()
    let hold = DELAY.feedback
    if (r.mode === 'cloze') {
      // A cloze is filled in from meaning and picture, so the sound is the half
      // the learner never got. Read it before the screen moves on, whether the
      // answer was right or wrong.
      speak(q.audioText, 'normal', q.audioFile)
      hold = Math.max(hold, holdFor(q.audioSec))
    }
    // Let the learner compare the marked letters before moving on.
    if (!near) later(nextQuestion, q.target && !FAST ? Math.max(hold, 4500) : hold)
  }

  /** One tap shows the whole word for three seconds. The slots are never
      filled by a hint, so the learner still spells the answer themselves and
      the round can never end up with no blank and no way to submit. */
  function useHint() {
    const r = session?.round
    if (!r || r.feedback || peek) return
    const q = r.questions[r.index]
    if (!q) return
    if (session.quick) return answerQuick({ itemId: q.itemId, hintUsed: true, correct: false })
    r.hintsUsed++
    peek = { itemId: q.itemId, answer: q.answer }
    clearTimeout(peekTimer)
    peekTimer = setTimeout(() => { peek = null; peekTimer = null; render() }, DELAY.peek)
    persist()
    render()
  }

  function matchPick(side, id) {
    if (!session || session.phase !== 'match') return
    const r = session.round
    if (r.feedback || r.matched.includes(id) || r.flash) return
    if (side === 'left') {
      // Tapping the Finnish tile reads it, so a pair can be made by ear as
      // well as by spelling. Fires on every tap, including the one that
      // completes the pair.
      const tile = r.pairs.left.find((x) => x.id === id)
      if (tile) speak(tile.label, 'normal', tile.audioFile)
    }
    if (!r.selected) { r.selected = { side, id }; persist(); render(); return }
    if (r.selected.side === side) { r.selected = { side, id }; persist(); render(); return }
    const first = r.selected
    const leftId = first.side === 'left' ? first.id : id
    const rightId = first.side === 'right' ? first.id : id
    r.selected = null
    sfx(leftId === rightId ? 'correct' : 'wrong')
    if (leftId === rightId) {
      r.matched.push(leftId)
      r.answers.push({ itemId: leftId, correct: true, hintUsed: false })
      announce(r.matched.length === r.scopeIds.length ? 'match.done' : 'match.pairDone')
      persist()
      render()
      if (r.matched.length === r.scopeIds.length) later(finishRound, DELAY.matchClear)
    } else {
      r.flash = { side, id, firstSide: first.side, firstId: first.id }
      r.mismatches.push(leftId, rightId)
      announce('match.mismatch', { n: r.mismatches.length / 2 })
      persist()
      render()
      later(() => { r.flash = null; persist(); render() }, DELAY.matchWrong)
    }
  }

  function editableSlot(q, r, i) {
    // Number.isInteger matters: null >= 0 is true in JS, so a null cursor
    // would otherwise be treated as slot 0 and write to slots["null"].
    return Number.isInteger(i) && i >= 0 && i < q.letters.length && !q.reveal[i] &&
      !r.hintRevealed.includes(i)
  }
  function slotOpen(q, r, i) {
    return editableSlot(q, r, i) && !r.slots[i]
  }
  function nextOpenSlot(q, r, after) {
    const from = Number.isInteger(after) && after >= 0 ? after : -1
    for (let i = from + 1; i < q.letters.length; i++) if (slotOpen(q, r, i)) return i
    for (let i = 0; i <= from && i < q.letters.length; i++) if (slotOpen(q, r, i)) return i
    return -1
  }
  // A tapped or erased blank is the next insertion point. After a letter
  // is entered, move forward to the next blank, wrapping around given letters.
  function activeSlot(q, r) {
    return slotOpen(q, r, r.slotCursor) ? r.slotCursor : nextOpenSlot(q, r, r.slotCursor)
  }
  function backspaceSlot(q, r) {
    const len = q.letters.length
    const from = Number.isInteger(r.slotCursor) ? r.slotCursor : len - 1
    for (let offset = 0; offset < len; offset++) {
      const i = (from - offset + len) % len
      if (editableSlot(q, r, i) && r.slots[i]) return i
    }
    return -1
  }
  function maybeAutoSubmit(q, r, touch = false) {
    if (!q || !r || r.feedback || activeSlot(q, r) >= 0) return false
    if (touch && r.mode === 'dictation') {
      // Keep the answer hidden and the last letter editable for one beat.
      // The delay is identical for right and wrong answers.
      render()
      later(() => {
        if (session?.round === r && !r.feedback && activeSlot(q, r) < 0) submitAnswer()
      }, DELAY.touchCorrection)
    } else submitAnswer()
    return true
  }
  // A letter changes the blanks and sometimes the available keys. Keep the
  // prompt, audio controls, keyboard focus and viewport in place. Entering or
  // leaving the final correction window still needs the full action row.
  function refreshLetters(q, r) {
    const slots = app.querySelector('#slots')
    const erase = app.querySelector('.slot-delete')
    const keys = app.querySelectorAll('.letter-keyboard [data-letter]')
    const pool = letterPool(q, r.mode, r)
    if (!slots || !erase || keys.length !== pool.length || app.querySelector('.slot-submit')) return render()
    const cursor = activeSlot(q, r)
    for (const input of slots.querySelectorAll('[data-slot]')) {
      const i = Number(input.dataset.slot)
      const value = r.slots[i] ?? ''
      if (input.value !== value) input.value = value
      input.classList.toggle('cursor', i === cursor)
    }
    keys.forEach((button, i) => {
      const ch = pool[i]
      if (button.dataset.letter === ch) return
      button.dataset.letter = ch
      button.textContent = ch
      button.setAttribute('aria-label', t('letters.aria.pick', { ch }))
    })
    erase.disabled = backspaceSlot(q, r) < 0
  }
  function insertLetter(ch, touch = false) {
    const r = session?.round
    if (!r || r.feedback || !LETTER_MODES.includes(r.mode)) return
    const q = r.questions[r.index]
    const i = activeSlot(q, r)
    if (i < 0) return
    r.slots[i] = ch
    r.slotCursor = i
    persist()
    if (!maybeAutoSubmit(q, r, touch)) refreshLetters(q, r)
  }
  function deleteLetter(index) {
    const r = session?.round
    if (!r || r.feedback || !LETTER_MODES.includes(session.phase)) return
    const q = r.questions[r.index]
    const i = index ?? backspaceSlot(q, r)
    if (!editableSlot(q, r, i) || !r.slots[i]) return
    clearTimeout(ui.timer)
    r.slots[i] = ''
    // After erasing everything, typing a word again starts at its first blank.
    r.slotCursor = index == null && backspaceSlot(q, r) < 0 ? null : i
    persist()
    refreshLetters(q, r)
    announce('letters.erased', { n: i + 1 })
  }
  function moveCursor(delta, fromEdge = false) {
    const r = session?.round
    if (!r || r.feedback || !LETTER_MODES.includes(r.mode)) return
    const q = r.questions[r.index]
    const len = q.letters.length
    let i = fromEdge ? (delta > 0 ? -1 : 0) : activeSlot(q, r)
    for (let step = 0; step < len; step++) {
      i = (i + delta + len) % len
      if (slotOpen(q, r, i)) { r.slotCursor = i; break }
    }
    refreshLetters(q, r)
  }

  function memNext() {
    if (!session || session.phase !== 'memorize' || ui.transition) return
    const r = session.round
    const scope = r.scopeIds
    if (r.index < scope.length - 1) {
      r.index++
      persist()
      render()
    } else {
      ui.transition = true
      render()
      announce('toast.memDone', { mode: nextModeLabel() })
      later(advance, DELAY.transition)
    }
  }

  /* ── review games ──────────────────────────────────────────
     Recompute eligibility at entry as well as in the hub. A retry and a
     report shortcut must obey exactly the same constraints as a new game. */
  const gameTotal = s => FI.gameSize(s.data)
  const gameRecord = (game, variant) => state.games[FI.gameKey(game, variant)] ?? { best: 0, plays: 0 }

  function gameContext(level = ui.gameLevel, focusIds) {
    const learned = FI.learnedPack(state, pack)
    const levels = new Set([...learned.words, ...learned.sentences].map(item => item.cefr))
    const target = pref().targetLevel
    level ??= levels.has(target) ? target : FI.CEFR.find(l => levels.has(l)) ?? target
    const weak = FI.weakWords(state, learned).filter(w => w.cefr === level && (!focusIds || focusIds.includes(w.id)))
    const mistakeIds = weak.map(w => w.id)
    const words = FI.gamePool(level, learned, 'word')
    const sentences = FI.gamePool(level, learned, 'sentence')
    const build = (game, variant, seed = 0, previous) => FI.buildGame(game, {
      previous,
      level, seed, variant, meaningLang: pref().meaningLang, pack: { words, sentences },
      mistakeIds: game === 'weak' ? mistakeIds : [...mistakeIds, ...sentences.filter(s => state.mistakes[s.id]).map(s => s.id)],
    })
    return { level, levels, words, sentences, weak, build }
  }

  function startGame(game, variant, level, focusIds, previous) {
    const context = gameContext(level, focusIds)
    const seed = fixedItems() ? 0 : newSeed()
    const data = context.build(game, variant, seed, previous)
    if (!FI.gameSize(data)) { toast(t('games.empty')); return }
    stopTimers()
    ui.transition = false
    ui.gameLevel = context.level
    gameSession = {
      game,
      variant: variant ?? null,
      seed,
      level: context.level,
      data,
      index: 0,
      answers: [],
      feedback: null,
      flipped: false,
      flips: [],
      matched: [],
      chain: 0,
      peak: 0,
      flipLock: false,
      moves: 0,
      chunks: [],
      startedAt: Date.now(),
      result: null,
      _spoken: null,
    }
    ui.view = 'gameplay'
    render()
    autoPlayGame()
  }

  function exitGame(msg) {
    stopTimers()
    gameSession = null
    ui.view = 'games'
    render()
    if (msg) toast(msg)
  }

  function autoPlayGame() {
    const s = gameSession
    if (!autoplayOn() || !s || !['soundPic', 'flashcard'].includes(s.game) || ui.transition) return
    const q = s.game === 'flashcard' ? s.data.cards[s.index] : s.data.questions[s.index]
    if (!q?.audioText || (s.game === 'flashcard' && q.kind === 'sentence' && !s.flipped)) return
    const key = `${s.game}:${s.seed}:${s.index}`
    if (s._spoken === key) return
    s._spoken = key
    speak(q.audioText, 'normal', q.audioFile)
  }

  function gameNext() {
    const s = gameSession
    if (!s || s.result) return
    if (s.game === 'weak' || s.feedback?.correct === false) {
      reader.stop()
      window.scrollTo(0, 0)
    }
    if (s.index < gameTotal(s) - 1) {
      s.index++
      s.feedback = null
      s.chunks = []
      announce('game.progress', { pos: s.index + 1, total: gameTotal(s) })
      render()
      autoPlayGame()
    } else finishGame()
  }

  function gameAnswer(s, itemId, correct) {
    s.answers.push({ itemId, correct })
    if (s.game === 'flashcard') return
    s.chain = correct ? s.chain + 1 : 0
    s.peak = Math.max(s.chain, s.peak)
  }

  function finishGame() {
    const s = gameSession
    if (!s || s.result) return
    stopTimers()
    // In memory, a blind miss is a move, not evidence that two words were forgotten.
    const total = s.game === 'memory' ? s.moves : gameTotal(s)
    const correct = s.answers.filter((a) => a.correct).length
    const percent = total ? Math.round((correct / total) * 100) : 0
    const wrongIds = [...new Set(s.answers.filter(a => !a.correct).map(a => a.itemId))]
    const prev = gameRecord(s.game, s.variant)
    const reviewed = s.answers.length
    const best = FI.Store.recordGame(state, s.game, s.variant, {
      level: s.level, total, correct, percent, wrongIds, reviewed,
      correctIds: s.answers.filter(a => a.correct).map(a => a.itemId),
    })
    s.result = {
      total, correct, percent, wrongIds, best: best.best, levelBest: best.levels[s.level]?.best,
      plays: best.plays, improvement: prev.plays ? percent - prev.best : 0,
      ...newAchievements(), moves: s.moves, reviewed,
    }
    if (s.game === 'flashcard') announce('game.flashcard.result', { known: correct, again: total - correct })
    else announce('game.result.score', { correct, total, percent })
    persist()
    sfx('complete')
    render()
    window.scrollTo(0, 0)
    focusPageHeading('gameplay')
  }

  function gamePick(idx) {
    const s = gameSession
    if (!s || s.result || s.feedback || !['soundPic', 'paradigm'].includes(s.game)) return
    const q = s.data.questions[s.index]
    const opt = q.options[idx]
    if (!opt) return
    const correct = s.game === 'soundPic' ? opt.id === q.itemId : opt.correct === true
    const correctIdx = q.options.findIndex((o) => s.game === 'soundPic' ? o.id === q.itemId : o.correct === true)
    gameAnswer(s, q.itemId, correct)
    s.feedback = { idx, correct, correctIdx }
    announce(correct ? 'answer.correct' : 'answer.incorrect', {
      answer: q.audioText ?? q.options[correctIdx]?.text ?? '',
    })
    sfx(correct ? 'correct' : 'wrong')
    if (s.game === 'soundPic') speak(q.audioText, 'normal', q.audioFile)
    showGameAnswer(s)
  }

  function memoryFlip(i) {
    const s = gameSession
    if (!s || s.game !== 'memory' || s.feedback || s.flipLock) return
    const card = s.data.cards[i]
    if (!card || s.flips.includes(i) || s.matched.includes(card.id)) return
    s.flips.push(i)
    if (s.flips.length < 2) { render(); return }
    s.moves++
    const [a, b] = s.flips
    const ca = s.data.cards[a], cb = s.data.cards[b]
    sfx(ca.id === cb.id && ca.side !== cb.side ? 'correct' : 'wrong')
    if (ca.id === cb.id && ca.side !== cb.side) {
      s.matched.push(ca.id)
      gameAnswer(s, ca.id, true)
      s.flips = []
      render()
      announce(s.matched.length === gameTotal(s) ? 'game.toast.allMatched' : 'game.toast.match')
      if (s.matched.length === gameTotal(s)) later(finishGame, DELAY.matchClear)
    } else {
      s.chain = 0
      announce('game.toast.miss')
      s.feedback = { miss: [a, b] }
      s.flipLock = true
      render()
      later(() => {
        s.flips = []
        s.feedback = null
        s.flipLock = false
        render()
      }, DELAY.matchWrong)
    }
  }

  /* Flashcards are self-rated: flipping reveals the answer, and only the
     learner decides whether the item goes back into the mistake book. */
  function flashFlip() {
    const s = gameSession
    if (!s || s.game !== 'flashcard' || s.result || s.flipped) return
    s.flipped = true
    announce('game.flashcard.answerShown')
    render()
    autoPlayGame()
  }
  function flashRate(known) {
    const s = gameSession
    if (!s || s.game !== 'flashcard' || !s.flipped || s.result) return
    const card = s.data.cards[s.index]
    if (!card) return
    gameAnswer(s, card.itemId, known === true)
    s.flipped = false
    gameNext()
    if (!s.result) announce('game.flashcard.progress', {
        known: s.answers.filter((answer) => answer.correct).length,
        again: s.answers.filter((answer) => !answer.correct).length,
        pos: s.index + 1, total: gameTotal(s),
      })
  }

  function puzzlePick(at) {
    const s = gameSession
    if (!s || !['weak', 'sentencePuzzle'].includes(s.game) || s.result || s.feedback || s.chunks.includes(at)) return
    s.chunks.push(at)
    announce('game.puzzle.added', { chunk: s.data.questions[s.index].chunks[at]?.text ?? '' })
    render()
  }
  function puzzleUndo() {
    const s = gameSession
    if (!s || !['weak', 'sentencePuzzle'].includes(s.game) || s.result || s.feedback) return
    const removed = s.chunks.pop()
    announce('game.puzzle.removed', { chunk: s.data.questions[s.index].chunks[removed]?.text ?? '' })
    render()
  }
  function puzzleCheck() {
    const s = gameSession
    if (!s || !['weak', 'sentencePuzzle'].includes(s.game) || s.result || s.feedback) return
    const q = s.data.questions[s.index]
    if (s.chunks.length !== q.chunks.length) { toast(t('game.toast.needAll')); return }
    const built = s.chunks.map(i => q.chunks[i].text).join(s.game === 'weak' ? '' : ' ')
    const fold = (x) => String(x).replace(/\s+/g, ' ').trim().toLocaleLowerCase('fi')
    const correct = s.game === 'weak'
      ? FI.strictAnswer(built) === FI.strictAnswer(q.text.replace(/[ -]/g, ''))
      : fold(built) === fold(q.text)
    announce(correct ? 'game.toast.correct' : 'answer.incorrect', { answer: q.text })
    gameAnswer(s, q.itemId, correct)
    s.feedback = { correct, built, answer: q.text }
    sfx(correct ? 'correct' : 'wrong')
    showGameAnswer(s)
  }

  function showGameAnswer(s) {
    render()
    if (s.feedback.correct && s.game !== 'weak') later(gameNext, DELAY.feedback)
    else {
      const next = app.querySelector('[data-act="game-next"]')
      next?.scrollIntoView({ block: 'nearest' })
      next?.focus({ preventScroll: true })
    }
  }

  // Find a real group that can unlock this activity. A paused session is
  // never replaced automatically when following a learning suggestion.
  function gameLesson(level, game, variant) {
    const sentence = game === 'sentencePuzzle' || variant === 'sentence'
    const candidates = groupIndex.groups.filter(g => g.level === level &&
      state.groups[g.id]?.status !== 'completed' && (!game || g.kind === (sentence ? 'sentence' : 'word')))
    const next = FI.Study.next(state)
    if (!game) return candidates.find(g => g.id === next?.id) ?? candidates[0]
    return candidates.find(g => {
      if (game !== 'paradigm' && game !== 'sentencePuzzle') return true
      const items = g.itemIds.map(id => source(g.kind).get(id))
      return FI.gameSize(FI.buildGame(game, {
        level, variant, seed: 0, pack: sentence ? { sentences: items } : { words: items },
      })) > 0
    })
  }

  function renderGames() {
    const { level, levels, words, sentences, weak, build } = gameContext()
    const head = `<div class="page-head">
      <div><h2>${th('game.hub.title')}</h2><p>${th('game.hub.desc')}</p></div>
      <div class="game-levels" role="group" aria-label="${th('games.level')}">
        ${FI.CEFR.map(l => `<button class="segbtn${level === l ? ' on' : ''}${levels.has(l) ? ' ready' : ''}" data-act="game-level" data-level="${l}" aria-pressed="${level === l}">${l}
          <span class="sr-only">${th(levels.has(l) ? 'games.ready' : 'games.locked')}</span></button>`).join('')}
      </div>
    </div>${sampleNote(level)}`
    if (!levels.has(level)) {
      const other = FI.CEFR.find(l => levels.has(l))
      const lesson = gameLesson(level)
      app.innerHTML = `<div class="wrap games-hub">${head}
        <section class="game-empty">
          <div class="game-emblem">${FI.icon('games')}</div>
          <h3>${th('games.empty')}</h3>
          <p>${th('games.completeFirst', { level })}</p>
          <div class="actions">
            <button class="btn primary" data-act="game-learn" data-id="${esc(lesson?.id)}">${FI.icon('book')}${th('games.learn')} · ${esc(lesson?.id)}</button>
            ${other ? `<button class="btn" data-act="game-level" data-level="${other}">${th('games.switch', { level: other })}</button>` : ''}
          </div>
        </section></div>`
      return
    }
    const stats = FI.GAMES.map(game => {
      const variants = FI.gameVariants(game)
      const choices = (variants.length ? variants : [null]).map(variant => ({
        ...gameRecord(game, variant), game, variant, size: FI.gameSize(build(game, variant)),
      }))
      return {
        game, choices, ready: choices.some(c => c.size > 0),
        plays: choices.reduce((n, r) => n + r.plays, 0),
        best: Math.max(...choices.map(r => r.best)),
        levelBest: Math.max(-1, ...choices.map(r => r.levels?.[level]?.best ?? -1)),
        reviewed: choices.reduce((n, r) => n + (r.reviewed ?? 0), 0),
        lastAt: choices.map(r => r.lastAt).filter(Boolean).sort().at(-1),
      }
    })
    // Playable games come before learning links, especially on a narrow screen.
    stats.sort((a, b) => Number(b.ready) - Number(a.ready))
    const latest = stats.filter(s => s.ready).map(s => s.lastAt).filter(Boolean).sort().at(-1)
    const playable = stats.flatMap(s => s.choices).filter(c => c.size)
      .sort((a, b) => a.plays - b.plays || String(a.lastAt ?? '').localeCompare(String(b.lastAt ?? '')))
    const pick = weak.length ? { game: 'weak', size: Math.min(weak.length, FI.GROUP_SIZE) }
      : playable.find(c => c.variant === 'sentence' && sentences.some(item => state.mistakes[item.id])) ?? playable[0]
    const pictures = weak.length ? weak : words
    const stack = pictures.slice(0, 3).map((_, i) => {
      const word = pictures[weak.length ? i : (dayNumber() + i) % pictures.length]
      return picture(FI.itemImage(word, 'word'), word.id, 'game-art', '')
    }).join('')
    const cards = stats.map(({ game, choices, ready, best, levelBest, plays, reviewed, lastAt }) => {
      const first = game === 'flashcard' ? th('game.flashcard.hub', { n: reviewed }) : [
        levelBest >= 0 ? th('game.levelBest', { level, n: levelBest }) : '', th('game.hub.best', { n: best }),
      ].filter(Boolean).join(' · ')
      const record = !ready ? th('games.locked') : plays ? first + ' · ' + th('game.hub.played', { n: plays }) : th('games.unplayed')
      const actions = !ready && game === 'memory' ? choices.slice(0, 1) : choices
      const buttons = actions.map(({ variant, size }) => {
        const label = variant ? FI.gameVariantName(game, variant, uiLang()) : t('game.start')
        const reason = variant === 'case' || variant === 'verb' ? variant : game === 'sentencePuzzle' ? 'puzzle'
          : variant === 'sentence' ? 'sentence' : game === 'soundPic' ? 'sound' : game === 'memory' ? 'pairs' : 'word'
        if (!size) {
          const lesson = gameLesson(level, game, variant)
          if (!lesson) return `<span class="game-unavailable">${esc(label)} · ${th('games.unavailable')}</span>`
          return `<button class="btn sm game-unavailable" data-act="game-learn" data-id="${esc(lesson.id)}"
            title="${esc(lesson.id)}">${FI.icon('book')}${th('games.need.' + reason)}</button>`
        }
        return `<button class="btn sm" data-act="start-game" data-game="${game}" ${variant ? `data-variant="${variant}"` : ''}
          aria-label="${esc(FI.gameName(game, uiLang()))} · ${esc(label)} · ${size}">${FI.icon('play')}${esc(label)} · ${size}</button>`
      }).join('')
      return `<article class="game-card game-${game}">
        <div class="game-heading"><span class="game-symbol">${FI.gameArt(game)}</span>
          <div><small>${th('games.skill.' + game)}</small><h3>${esc(FI.gameName(game, uiLang()))}</h3></div>
          ${ready && latest && lastAt === latest ? `<span class="pill teal">${th('games.last')}</span>` : ''}
        </div>
        <p>${esc(FI.gameDesc(game, uiLang()))}</p>
        <small class="game-record">${record}</small>
        <div class="game-buttons">${buttons}</div>
      </article>`
    }).join('')
    app.innerHTML = `<div class="wrap games-hub">${head}
      <div class="game-hub-status">
        <p class="game-pool">${FI.icon('check')}${th('games.pool', { level, words: words.length, sentences: sentences.length })}</p>
        <button class="game-achievements" data-act="badges">${FI.icon('medal')}${th('badge.title')}${FI.icon('right')}</button>
      </div>
      <div class="game-grid" role="region" aria-label="${th('games.all')}">
        <section class="game-pick">
          <div class="game-stack" aria-hidden="true">${stack}</div>
          <span>${FI.icon(weak.length ? 'target' : 'sparkles')}${th('games.pick')} · ${level}</span>
          <h3>${esc(FI.gameName(pick.game, uiLang()))}${pick.variant ? ' · ' + esc(FI.gameVariantName(pick.game, pick.variant, uiLang())) : ''}</h3>
          <p>${th(weak.length ? 'games.weak' : 'games.new', { n: pick.size })}</p>
          <button class="btn primary" data-act="game-suggestion" data-game="${pick.game}" data-variant="${pick.variant ?? ''}">${th('games.play')}${FI.icon('arrowRight')}</button>
        </section>
        ${cards}
      </div>
    </div>`
  }

  function gameFace(card, seed) {
    if (card.side === 'picture') return picture(card.image, seed, 'memory-pic', card.label)
    if (card.side === 'meaning') return `<div class="memory-meaning">${meaningLines(card.zh, card.en)}</div>`
    return `<b class="memory-word">${esc(card.label)}</b><small>${esc(card.sub ?? '')}</small>`
  }

  function renderMemory(s) {
    const cards = s.data.cards.map((c, i) => {
      const matched = s.matched.includes(c.id)
      const up = s.flips.includes(i) || matched
      const miss = s.feedback?.miss?.includes(i)
      const fresh = matched && s.chain && !s.flips.length && c.id === s.matched.at(-1)
      const cls = matched ? 'up paired' + (fresh ? ' just-paired' : '') : miss ? 'up miss' : up ? 'up turning' : ''
      return `<button class="mcard ${cls}" data-act="memory-flip" data-i="${i}" data-id="${esc(c.id)}" data-side="${c.side}"
        ${matched ? 'aria-disabled="true"' : miss ? 'disabled' : ''}>
        ${up ? gameFace(c, `${s.seed}:${i}`) : `<span class="mback">${FI.gameArt('back')}<span class="sr-only">${th('game.hidden', { n: i + 1 })}</span></span>`}
        ${matched ? `<span class="match-check">${FI.icon('check')}<span class="sr-only">${th('game.matched')}</span></span>` : ''}
      </button>`
    }).join('')
    return `<div class="game-memory">
      <p class="tip">${th('game.memory.hint', { partner: th(`game.memory.partner.${s.variant}`) })}</p>
      <div class="memory-meta"><span class="pill">${th('game.round', { pos: Math.min(s.matched.length + 1, gameTotal(s)), total: gameTotal(s) })}</span><span class="tip">${th('game.memory.moves', { n: s.moves })}</span></div>
      <div class="memory-grid">${cards}</div>
    </div>`
  }

  function renderSoundPic(s) {
    const q = s.data.questions[s.index]
    const fb = s.feedback
    const opts = q.options.map((o, i) => {
      const cls = fb ? (fb.correctIdx === i ? ' correct reveal' : fb.idx === i ? ' wrong' : '') : ''
      return `<button class="optcard${cls}" data-act="game-pick" data-i="${i}" data-id="${esc(o.id)}">
        <span class="num">${i + 1}</span>
        ${picture(o.image, `${s.seed}:${s.index}:${i}`, 'optcard-pic')}
        ${meaningOption(o.zh, o.en)}
        ${fb && fb.correctIdx === i ? `<b class="optcard-label">${esc(q.audioText)}</b>` : ''}
      </button>`
    }).join('')
    return `<div class="game-quiz">
      <div class="listen-hero"><p class="tip">${th('game.sound.hint')}</p>
        <div class="audio-row">${replayButton(q, 'primary')}</div>
        ${voiceHint(q.audioFile)}
      </div>
      <div class="optcards with-meaning">${opts}</div>
    </div>`
  }

  function renderParadigm(s) {
    const q = s.data.questions[s.index]
    const fb = s.feedback
    const opts = q.options.map((o, i) => {
      const cls = fb ? (fb.correctIdx === i ? ' correct' : fb.idx === i ? ' wrong' : '') : ''
      return `<button class="opt${cls}" data-act="game-pick" data-i="${i}" data-correct="${o.correct ? '1' : '0'}"><span class="num">${i + 1}</span>${esc(o.text)}</button>`
    }).join('')
    return `<div class="game-quiz">
      <div class="quiz-prompt"><h4 class="fi">${esc(q.label)}</h4>
        <div class="gloss-box">${meaningLines(q.meaning.zh, q.meaning.en)}</div>
        <p class="pill amber">${esc(uiLang() === 'en' ? q.prompt.en : q.prompt.zh)}</p>
        <p class="tip">${th('game.paradigm.hint')}</p>
      </div>
      <div class="opts">${opts}</div>
    </div>`
  }

  function renderPuzzle(s) {
    const q = s.data.questions[s.index]
    const fb = s.feedback
    const built = s.chunks.map((i) => q.chunks[i].text).join(' ')
    const left = q.chunks.map((c, i) => {
      const used = s.chunks.includes(i)
      return `<button class="opt puzzle-chip${used ? ' used' : ''}" data-act="puzzle-pick" data-i="${i}" data-at="${c.at}" ${used || fb ? 'disabled' : ''}>${esc(c.text)}</button>`
    }).join('')
    return `<div class="game-quiz puzzle">
      <div class="quiz-prompt"><div class="gloss-box">${meaningLines(q.zh, q.en)}</div><p class="tip">${th('game.puzzle.hint')}</p></div>
      <div class="puzzle-built"><span class="tip">${th('game.puzzle.built')}</span><div class="fi">${esc(built || '—')}</div></div>
      ${fb ? `<div class="feedback ${fb.correct ? 'ok' : 'no'}">${th(fb.correct ? 'game.toast.correct' : 'game.toast.wrong')} · ${th('game.answer.label')}：<b class="fi">${esc(fb.answer)}</b></div>` : ''}
      <div class="opts puzzle-bank">${left}</div>
      <div class="actions"><button class="btn" data-act="puzzle-undo" ${!s.chunks.length || fb ? 'disabled' : ''}>${th('game.puzzle.undo')}</button>
        <button class="btn primary" data-act="puzzle-check" ${fb ? 'disabled' : ''}>${th('game.puzzle.check')}</button></div>
    </div>`
  }

  function gameNextButton(s) {
    return `<div class="actions"><button class="btn primary" data-act="game-next">${th(s.index + 1 === gameTotal(s) ? 'game.results' : 'letters.next')}${FI.icon('arrowRight')}</button></div>`
  }

  function renderWeak(s) {
    const q = s.data.questions[s.index]
    const count = state.mistakes[q.itemId]?.count ?? 0
    let slot = 0
    const typed = FI.lettersOf(q.text).map(letter => {
      if (/[ -]/.test(letter)) return esc(letter)
      const typedLetter = q.chunks[s.chunks[slot++]]?.text ?? ''
      const mark = !s.feedback ? '' : FI.strictAnswer(typedLetter) === FI.strictAnswer(letter) ? 'right' : 'wrong'
      return `<i class="${mark}">${esc(typedLetter)}</i>`
    }).join('')
    const tiles = q.chunks.map(({ text }, i) => {
      const used = s.chunks.includes(i)
      return `<button class="btn weak-tile" data-act="puzzle-pick" data-i="${i}" ${used ? 'disabled' : ''} lang="fi">${esc(text)}</button>`
    }).join('')
    const fb = s.feedback
    return `<div class="weak-drill">
      <div class="weak-question">
        ${picture(q.image, q.itemId, 'weak-pic', '')}
        <div><p class="tip">${th('weak.hint')}${count ? ' · ' + th('mistake.count', { n: count }) : ''}</p>
          <div class="gloss-box">${meaningLines(q.zh, q.en)}</div>
          ${replayButton(q, 'sm')}</div>
      </div>
      <div class="weak-answer" lang="fi">${typed}</div>
      ${fb ? `<div class="feedback ${fb.correct ? 'ok' : 'no'}">${th(fb.correct ? 'game.toast.correct' : 'game.answer.label')} · <b lang="fi">${esc(q.text)}</b></div>
        ${gameNextButton(s)}` :
        `<div class="weak-tiles">${tiles}</div>
        <div class="actions"><button class="btn" data-act="puzzle-undo" ${s.chunks.length ? '' : 'disabled'}>${th('game.puzzle.undo')}</button>
          <button class="btn primary" data-act="puzzle-check" ${s.chunks.length !== q.chunks.length ? 'disabled' : ''}>${th('weak.check')}</button></div>`}
    </div>`
  }

  function renderFlashcard(s) {
    const card = s.data.cards[s.index]
    const knownMistake = new Set(Object.keys(state.mistakes)).has(card.itemId)
    const front = card.kind === 'word'
      ? `<div class="flash-pic-wrap">${picture(card.image, card.seed, 'flash-pic', card.label)}</div>
         <b class="flash-word">${esc(card.label)}</b><small>${esc(card.ipa)}</small>`
      : `<span class="tip">${th('game.flashcard.answer')}</span><div class="flash-prompt">${meaningLines(card.meaning.zh, card.meaning.en)}</div>`
    const back = card.kind === 'word'
      ? `<b class="flash-word">${esc(card.label)}</b><div class="flash-meaning">${meaningLines(card.meaning.zh, card.meaning.en)}</div>${exampleBlock(card.example)}`
      : `<div class="flash-sentence fi">${esc(card.label)}</div><div class="flash-meaning">${meaningLines(card.meaning.zh, card.meaning.en)}</div>`
    return `<div class="game-flash">
      <p class="tip">${th('game.flashcard.hint')}</p>
      <div class="flash-meta"><span class="pill">${th('game.round', { pos: s.index + 1, total: gameTotal(s) })}</span>
        ${knownMistake ? `<span class="tip">${th('game.flashcard.mistakeFirst')}</span>` : ''}</div>
      <div class="flash-card${s.flipped ? ' revealed' : ''}" data-item-id="${esc(card.itemId)}">
        <div class="flash-face front${s.flipped ? '' : ' active'}" aria-hidden="${s.flipped ? 'true' : 'false'}" ${s.flipped ? 'inert' : ''}>
          ${front}
          <div class="flash-actions"><button class="btn primary" data-act="flash-flip">${th('game.flashcard.flip')}</button>
            ${card.kind === 'sentence' ? '' : replayButton(card, 'sm ghost')}</div>
        </div>
        <div class="flash-face back${s.flipped ? ' active' : ''}" aria-hidden="${s.flipped ? 'false' : 'true'}" ${s.flipped ? '' : 'inert'}>
          <span class="tip">${th('game.flashcard.answer')}</span>${back}
          ${card.kind === 'sentence' ? replayButton(card, 'sm ghost') : ''}
          <div class="actions"><button class="btn" data-act="flash-rate" data-known="0">${th('game.flashcard.again')}</button>
            <button class="btn primary" data-act="flash-rate" data-known="1">${th('game.flashcard.known')}</button></div>
        </div>
      </div>
      <p class="tip">${th('game.flashcard.keyboard')}</p>
    </div>`
  }

  function gameRecap(s) {
    const rows = s.answers.slice().sort((a, b) => Number(a.correct) - Number(b.correct)).map(({ itemId, correct }) => {
      const kind = maps.words.has(itemId) ? 'word' : 'sentence'
      const item = source(kind).get(itemId)
      if (!item) return ''
      const label = FI.itemLabel(item, kind)
      const m = FI.itemMeaning(item, kind)
      const question = s.game === 'paradigm' && s.data.questions.find(q => q.itemId === itemId)
      const form = question && question.options.find(o => o.correct).text
      const text = form || label
      const note = form ? `${esc(label)} · ${esc(question.prompt[uiLang()])}` : meaningInline(m.zh, m.en)
      const status = s.game === 'flashcard' ? (correct ? 'game.flashcard.known' : 'game.flashcard.again')
        : s.game === 'memory' ? 'game.matched' : correct ? 'answer.correct' : 'game.result.wrong'
      return `<div class="recap-row${correct ? '' : ' again'}">
        ${FI.icon(correct ? 'check' : 'refresh')}<span class="sr-only">${th(status)}</span>
        <div><b lang="fi">${esc(text)}</b><small>${note}</small></div>
        ${speechButton(text, form ? null : FI.itemAudio(item), 'audio.' + kind)}
      </div>`
    }).join('')
    return `<section class="game-recap"><h4>${th('game.recap')}</h4>${rows}</section>`
  }

  function gameHighlights(s) {
    const r = s.result
    const facts = []
    const pair = s.game === 'memory'
    if (r.percent === 100 && s.game !== 'flashcard') {
      facts.push(FI.icon('sparkles') + th(pair ? 'game.perfectPairs' : 'game.perfect'))
    }
    if (s.peak >= 2) facts.push(FI.icon('zap') + th(pair ? 'game.peakPairs' : 'game.peak', { n: s.peak }))
    if (r.improvement > 0 && s.game !== 'flashcard') {
      facts.push(FI.icon('chart') + th('game.improved', { n: r.improvement }))
    }
    return `<div class="game-highlights">
      ${facts.map(fact => `<span>${fact}</span>`).join('')}
      ${journey.arrival(r.arrival, true)}
      ${progress.unlock(r.fresh, true)}
    </div>`
  }

  function renderGameResult(s) {
    const r = s.result
    const name = FI.gameName(s.game, uiLang())
    const review = r.wrongIds.length
      ? `<button class="btn" data-act="game-review">${FI.icon('refresh')}${th('games.missed')}</button>` : ''
    if (s.game === 'weak') {
      const remain = gameContext(s.level).weak.length
      return `<div class="stage game-finish">
        <div class="stage-head"><h3>${th('game.result.title', { name })}</h3></div>
        <div class="score"><div class="score-ring" style="--pct:${r.percent}%"><i>${r.percent}%</i></div>
          <div class="score-txt"><h4>${th(r.correct ? 'weak.scheduled' : 'weak.encourage', { n: r.correct })}</h4>
          <p>${th(remain ? 'weak.left' : 'weak.clear', { level: s.level, n: remain })}</p></div></div>
        ${gameHighlights(s)}
        <div class="actions">
          ${remain ? `<button class="btn primary" data-act="${r.wrongIds.length ? 'game-review' : 'game-retry'}">${th(r.wrongIds.length ? 'weak.retry' : 'weak.more')}</button>` : ''}
          <button class="btn${remain ? '' : ' primary'}" data-act="game-result-back">${th('game.result.back')}</button>
          <button class="btn" data-act="week-report">${th('week.title')}</button>
        </div></div>`
    }
    if (s.game === 'flashcard') {
      const known = r.correct
      const again = r.total - known
      return `<div class="stage game-finish">
        <div class="stage-head"><h3>${th('game.result.title', { name })}</h3><span class="spacer"></span><span class="pill ${again ? 'amber' : 'teal'}">${esc(FI.gameVariantName(s.game, s.variant, uiLang()))}</span></div>
        <div class="flash-result"><b>${th('game.flashcard.result', { known, again })}</b>
          <p class="tip">${th('game.flashcard.hint')}</p></div>
        ${gameHighlights(s)}
        <div class="actions"><button class="btn primary" data-act="game-retry">${th('game.retry')}</button>${review}
          <button class="btn" data-act="game-result-back">${th('game.result.back')}</button></div>
      </div>`
    }
    const badge = r.plays === 1 ? th('game.firstRound') : r.improvement > 0 ? th('game.result.newBest') : th('game.result.best', { n: r.best })
    return `<div class="stage game-finish">
      <div class="stage-head"><h3>${th('game.result.title', { name })}</h3><span class="spacer"></span><span class="pill ${r.percent === 100 ? 'teal' : 'amber'}">${badge}</span></div>
      <div class="score"><div class="score-ring" style="--pct:${r.percent}%"><i>${r.percent}%</i></div>
        <div class="score-txt"><h4>${th('game.result.score', { correct: r.correct, total: r.total, percent: r.percent })}</h4>
        <p>${th('game.levelBest', { level: s.level, n: r.levelBest })} · ${s.game === 'memory' ? th('game.memory.moves', { n: r.moves }) : th('game.personal', { n: r.plays })}</p></div></div>
      ${gameHighlights(s)}
      <div class="actions"><button class="btn primary" data-act="game-retry">${th('game.retry')}</button>${review}
        <button class="btn" data-act="game-result-back">${th('game.result.back')}</button></div>
    </div>`
  }

  function gameSignal(s) {
    const pair = s.game === 'memory'
    const pill = (cls, icon, label) => `<span class="game-signal ${cls}">${FI.icon(icon)}${label}</span>`
    if (s.feedback?.miss) return pill('again', 'refresh', th('game.again'))
    if (s.feedback?.correct === false) return pill('again', 'refresh', th('game.keepGoing'))
    if (s.chain >= 2) return pill('chain', 'zap', th(pair ? 'game.pairs' : 'game.chain', { n: s.chain }))
    if (s.feedback?.correct || (pair && s.chain)) return pill('hit', 'check', th(pair ? 'game.toast.match' : 'game.toast.correct'))
    if (s.game === 'flashcard' && s.answers.length) {
      if (!s.answers.at(-1).correct) return pill('again', 'refresh', th('game.flashcard.again'))
      const known = s.answers.filter(a => a.correct).length
      return pill('hit', 'check', th('game.known', { n: known }))
    }
    return pair || s.game === 'flashcard' ? '' : `<span class="pill">${th('game.round', { pos: s.index + 1, total: gameTotal(s) })}</span>`
  }

  function renderGameplay() {
    const s = gameSession
    if (!s) { ui.view = 'games'; renderGames(); return }
    let stage
    if (s.result) stage = renderGameResult(s) + gameRecap(s)
    else {
      const name = FI.gameName(s.game, uiLang())
      const variant = s.variant ? ` · ${FI.gameVariantName(s.game, s.variant, uiLang())}` : ''
      let body
      if (s.game === 'weak') body = renderWeak(s)
      else if (s.game === 'memory') body = renderMemory(s)
      else if (s.game === 'soundPic') body = renderSoundPic(s)
      else if (s.game === 'paradigm') body = renderParadigm(s)
      else if (s.game === 'flashcard') body = renderFlashcard(s)
      else body = renderPuzzle(s)
      if (s.game !== 'weak' && s.feedback?.correct === false) {
        const q = s.data.questions[s.index]
        const answer = q.audioText ?? q.options?.[s.feedback.correctIdx]?.text ?? q.text
        body += `<div class="game-correction">
          ${s.game === 'sentencePuzzle' ? '' : `<span>${th('game.answer.label')} · <b lang="fi">${esc(answer)}</b></span>`}
          ${gameNextButton(s)}
        </div>`
      }
      stage = `<div class="stage game-stage"><div class="stage-head"><h3 id="stage-heading" tabindex="-1">${esc(name)}${esc(variant)}</h3><span class="spacer"></span>${gameSignal(s)}</div>${body}</div>`
    }
    app.innerHTML = `${focusBar({ ...gameProgress(s), closeAct: 'focus-close', closeLabel: t('focus.close') })}<div class="focus-wrap game-wrap"><div class="focus-col">${stage}</div></div>`
  }

  /* ── mistake book ───────────────────────────────────────────
     One shared book for practice rounds and games. Entries can be reviewed
     in groups of five through the exact same fixed pipeline; group progress
     is never written for these virtual sessions.                        */
  function openReviews(kind = 'all', suggest = false, selected = []) {
    ui.mistakeKind = kind
    ui.mistakeLevel = 'all'
    ui.mistakeSelected = suggest ? FI.Study.reviewBatch(visibleReviews())?.ids ?? [] : selected
    ui.confirmMistakeClear = false
    ui.reviewReturn = ['articles', 'me'].includes(ui.view) ? ui.view : 'today'
    ui.view = 'mistakes'
    render()
    window.scrollTo(0, 0)
  }

  function courseKind(id) {
    return maps.words.has(id) ? 'word' : maps.sentences.has(id) ? 'sentence' : null
  }

  function mistakeEntries() {
    const out = []
    const now = Date.now()
    const earlier = new Set(FI.Study.sampleIds(state, today()))
    for (const id of FI.Store.reviewQueueIds(state)) {
      const libraryCard = reader.reviewEntry(id)
      if (libraryCard) { out.push(libraryCard); continue }
      const kind = courseKind(id)
      if (!kind) continue
      const rec = state.mistakes[id] ?? { count: 0, lastWrongAt: null, groupId: null }
      const item = source(kind).get(id)
      const meaning = FI.itemMeaning(item, kind)
      out.push({
        id, rec, kind, item, schedule: state.reviews?.[id] ?? null,
        earlier: earlier.has(id),
        overdueRatio: rec.count || !state.reviews[id]?.intervalDays ? 0 :
          Math.max(0, now-Date.parse(state.reviews[id].dueAt))/(86400000*state.reviews[id].intervalDays),
        label: FI.itemLabel(item, kind),
        meaning,
        level: item.cefr ?? 'mixed',
        image: FI.itemImage(item, kind),
        audio: FI.itemAudio(item),
      })
    }
    return out.sort(FI.Study.compareReviews)
  }

  /* ── codex (图鉴) ───────────────────────────────────────────
     A read-only browse layer over every word in the pack: picture, lemma,
     meaning, level and topic. It writes nothing to state, so it can never
     disturb group progress, the mistake book or the fixed pipeline.       */

  function codexWords() {
    const c = ui.codex
    const matches = c.q.trim() ? SHELL.searchWords(c.q) : pack.words
    return matches.filter(w => (c.level === 'all' || w.cefr === c.level) &&
      (c.topic === 'all' || w.topicId === c.topic))
  }

  function sectionSize() {
    const c = ui.codex
    if (c.q || c.topic !== 'all' || c.level !== 'all') return CODEX_PAGE
    // Share the initial card budget across all six levels, including previews.
    return c.group === 'topic' ? 4 : Math.floor(CODEX_PAGE / FI.CEFR.length)
  }

  /** Topic ids present in the pack, ordered by how many words they hold so the
      biggest subjects sit at the top of the picker. */
  function codexTopics() {
    const counts = new Map()
    for (const w of pack.words) {
      if (!w.topicId) continue
      counts.set(w.topicId, (counts.get(w.topicId) ?? 0) + 1)
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([id, n]) => ({ id, n, label: FI.topicLabel(topicTable, id, uiLang()) }))
  }

  /** Split the filtered words into headed sections. `none` returns a single
      unnamed section so the grid markup stays identical in all three modes. */
  function codexSections(words) {
    const mode = ui.codex.group
    if (mode === 'none') return [{ key: '', label: '', items: words }]
    const by = new Map()
    for (const w of words) {
      const key = mode === 'level' ? w.cefr : (w.topicId ?? '')
      if (!by.has(key)) by.set(key, [])
      by.get(key).push(w)
    }
    const order = mode === 'level'
      ? FI.CEFR
      : codexTopics().map((x) => x.id)
    const keys = [...by.keys()].sort((a, b) => {
      const ia = order.indexOf(a), ib = order.indexOf(b)
      if (ia !== ib) return (ia < 0 ? order.length : ia) - (ib < 0 ? order.length : ib)
      return a.localeCompare(b)
    })
    return keys.map((key) => ({
      key,
      label: mode === 'level' ? key : FI.topicLabel(topicTable, key, uiLang()),
      items: by.get(key),
    }))
  }

  /** Any filter change invalidates every page cap, otherwise a narrowed
      result set would keep the old (larger) caps and defeat paging. */
  function resetCodexPaging() {
    ui.codex.shown = CODEX_PAGE
    ui.codex.shownBy = {}
  }

  /** The filtered words in the exact order the grid renders them. Prev/next in
      the detail view walk this, so "next" is always the next card on screen —
      paging and grouping must never make the arrows skip or repeat a word. */
  function codexOrder() {
    // Opened from the top-bar search: walk exactly that hit list.
    if (ui.codex.pool?.length) return ui.codex.pool.map((id) => maps.words.get(id)).filter(Boolean)
    return codexSections(codexWords()).flatMap((s) => s.items)
  }

  function codexCard(w) {
    const m = FI.itemMeaning(w, 'word')
    const topic = FI.topicLabel(topicTable, w.topicId, uiLang())
    // The whole card is the button: the picture is the obvious target, but a
    // learner tapping the lemma or the gloss means the same thing.
    return `<button class="ccard" data-act="codex-open" data-id="${esc(w.id)}" title="${th('codex.card.open')}">
      ${picture(w.senses[0].image, w.id, 'ccard-pic', w.lemma, true)}
      <span class="ccard-body">
        <b class="ccard-lemma fi">${esc(w.lemma)}</b>
        ${SHELL.formHTML(w, ui.codex.q)}
        <span class="ccard-meaning">${meaningLines(m.zh, m.en)}</span>
        <span class="ccard-meta"><span class="badge blue">${esc(w.cefr)}</span>${topic ? `<span class="badge">${esc(topic)}</span>` : ''}</span>
      </span>
    </button>`
  }

  /** Only the grid + count, so typing can refresh results without replacing
      the search input (replacing it would break IME composition on phones). */
  function codexResultsHTML() {
    const c = ui.codex
    const words = codexWords()
    const sections = codexSections(words)
    const grouped = c.group !== 'none'
    const unfiltered = c.level === 'all' && c.topic === 'all' && !c.q
    const count = `${sampleNote(c.level)}<p class="codex-count">${th(unfiltered ? 'codex.count' : 'codex.count.filtered', { n: words.length })}</p>`
    if (!words.length) return `${count}<div class="empty">${th('codex.search.none')}</div>`

    // Ungrouped: one flat list, paged. Grouped: EVERY group gets a heading and
    // its own page, so "by level" really shows all six levels and "by topic"
    // really shows every topic. A single global cap would fill the page with
    // the first group and bury all the others behind "load more", which is the
    // opposite of what grouping is for.
    if (!grouped) {
      const visible = words.slice(0, c.shown)
      const remaining = words.length - visible.length
      return `${count}
        <div class="codex-grid">${visible.map(codexCard).join('')}</div>
        ${remaining > 0 ? `<div class="codex-more"><button class="btn" data-act="codex-more">${th('codex.more', { n: remaining })}</button></div>` : ''}`
    }
    const body = sections.map((sec) => {
      const cap = c.shownBy[sec.key] ?? sectionSize()
      const items = sec.items.slice(0, cap)
      const rest = sec.items.length - items.length
      return `<h4 class="codex-sec">${esc(sec.label)}<span>${sec.items.length}</span></h4>
        <div class="codex-grid">${items.map(codexCard).join('')}</div>
        ${rest > 0 ? `<div class="codex-more"><button class="btn sm ghost" data-act="codex-more" data-key="${esc(sec.key)}">${th('codex.more', { n: rest })}</button></div>` : ''}`
    }).join('')
    return `${count}${body}`
  }

  function renderCodex() {
    const c = ui.codex
    const topics = codexTopics()
    const levelTabs = ['all', ...FI.CEFR].map((l) =>
      `<button class="leveltab ${l === c.level ? 'active' : ''}" data-act="codex-level" data-level="${l}">${l === 'all' ? esc(t('codex.level.all')) : esc(l)}</button>`).join('')
    const topicOptions = [`<option value="all">${esc(t('codex.topic.all'))}</option>`]
      .concat(topics.map((x) => `<option value="${esc(x.id)}" ${x.id === c.topic ? 'selected' : ''}>${esc(x.label)} · ${x.n}</option>`))
      .join('')
    const groupTabs = [['none', t('codex.group.none')], ['level', t('codex.group.level')], ['topic', t('codex.group.topic')]]
      .map(([v, label]) => `<button class="leveltab ${v === c.group ? 'active' : ''}" data-act="codex-group" data-group="${v}">${esc(label)}</button>`).join('')

    app.innerHTML = `<div class="wrap">
      <div class="page-head"><h2>${th('codex.title')}</h2><span class="tip">${th('codex.desc', { n: pack.words.length })}</span></div>
      <div class="hero">
        <div class="codex-search">
          <input type="search" id="codex-q" aria-label="${th('codex.search')}" value="${esc(c.q)}" placeholder="${th('codex.search')}" autocomplete="off" spellcheck="false">
          <button class="btn sm ghost" data-act="codex-clear" id="codex-clear" ${c.q ? '' : 'hidden'}>${th('codex.search.clear')}</button>
        </div>
        <div class="leveltabs">${levelTabs}</div>
        <details class="codex-options" ${c.filters || c.topic !== 'all' || c.group !== 'level' ? 'open' : ''}>
        <summary>${th('codex.filters')}</summary>
        <div class="codex-filters">
          <label class="codex-pick"><span>${th('codex.topic')}</span>
            <select id="codex-topic" data-act="codex-topic">${topicOptions}</select></label>
          <div class="codex-groups"><span>${th('codex.group.label')}</span>${groupTabs}</div>
        </div></details>
      </div>
      <div id="codex-results">${codexResultsHTML()}</div>
    </div>`
  }

  /** Refresh only the results region, keeping the search box (and the caret)
      exactly where the learner left it. */
  function refreshCodexResults() {
    const box = document.getElementById('codex-results')
    if (!box) { renderCodex(); return }
    box.innerHTML = codexResultsHTML()
    const clear = document.getElementById('codex-clear')
    if (clear) clear.hidden = !ui.codex.q
  }

  /** The word detail reuses the memorise card so a codex entry and a practice
      card can never drift apart in what they show. */
  function masteryPanel(id) {
    const skills = FI.Study.mastery(state,id)
    const zh = uiLang() === 'zh'
    const labels = zh ? ['识别','听力','拼写','词形运用','到期回忆'] : ['Recognition','Listening','Spelling','Usage','Due recall']
    if (!Object.values(skills).some(rows => rows.length)) return ''
    return `<section class="skill-panel"><h4>${zh ? '这个词的掌握情况' : 'Your progress with this word'}</h4>
      <div class="week-data">${Object.values(skills).map((rows,i) => {
        const hits = rows.filter(Boolean).length
        return `<div><span>${labels[i]}</span><b>${rows.length ? Math.round(100*hits/rows.length)+'%' : '—'}</b>
          ${rows.length ? `<small>${hits} / ${rows.length}</small>` : ''}</div>`
      }).join('')}</div>
      <p class="tip">${zh ? '各项最近 8 次首答。到期回忆每个间隔取最近一次。' :
        'Last eight first attempts per skill. Due recall uses the latest result per interval.'}</p></section>`
  }
  function renderCodexDetail() {
    const id = ui.codex.detailId
    const item = maps.words.get(id)
    if (!item) { ui.codex.detailId = null; renderCodex(); return }
    // A word can be opened from a filter it no longer matches (a deep link, or
    // a filter change while the detail is open). Keep it viewable, but fall
    // back to the whole pack for prev/next so the arrows still do something.
    const order = codexOrder()
    const list = order.some((w) => w.id === id) ? order : pack.words
    const pos = list.findIndex((w) => w.id === id)
    const prev = pos > 0 ? list[pos - 1] : null
    const next = pos >= 0 && pos < list.length - 1 ? list[pos + 1] : null
    const topic = FI.topicLabel(topicTable, item.topicId, uiLang())
    app.innerHTML = `<div class="wrap">
      <div class="page-head">
        <h2>${esc(item.lemma)}</h2>
        ${SHELL.formHTML(item, ui.codex.query)}
        <span class="pill">${th('codex.detail.pos', { pos: pos + 1, total: list.length })}</span>
        ${topic ? `<span class="pill teal">${esc(topic)}</span>` : ''}
        <span class="spacer"></span>
        <button class="btn sm" data-act="codex-detail-back">${FI.icon('arrowLeft')}<span>${th('codex.detail.back')}</span></button>
      </div>
      <div class="stage">
        ${memorizeWord(item)}
        ${masteryPanel(item.id)}
        ${reader.wordExamples(item.id)}
        <div class="stage-foot">
          <button class="btn sm" data-act="codex-prev" data-id="${esc(prev?.id ?? '')}" ${prev ? '' : 'disabled'}>${FI.icon('arrowLeft')}${th('codex.detail.prev')}</button>
          <span class="spacer"></span><span class="tip">${th('codex.detail.keys')}</span>
          <button class="btn sm" data-act="codex-next" data-id="${esc(next?.id ?? '')}" ${next ? '' : 'disabled'}>${th('codex.detail.next')}${FI.icon('arrowRight')}</button>
        </div>
      </div>
    </div>`
    autoSpeakCodex()
  }

  /** Read the lemma only. The example sentence stays behind its own speaker
      button, so nothing template-generated is forced on the listener. Keyed
      per word so a re-render of the same entry never repeats. */
  function autoSpeakCodex() {
    const id = ui.codex.detailId
    if (!id || !autoplayOn()) return
    const item = maps.words.get(id)
    if (!item) return
    const key = `codex:${id}`
    if (ui.codex._spoken === key) return
    ui.codex._spoken = key
    speakSequence([{ text: item.lemma, path: FI.itemAudio(item), sec: FI.itemAudioSec(item) }])
  }

  // One list entry and one detail entry per visit. Replace the latter when
  // stepping through words so Back always returns to the original anchor.
  const visit = Date.now()
  function rememberPage(view, push, extra = {}) {
    try {
      const page = { ...history.state, fiPage: { visit, view, ...extra } }
      if (push) history.pushState(page, '')
      else history.replaceState(page, '')
      if (view === 'codex') history.scrollRestoration = 'manual'
      return true
    } catch { return false } // A local file viewer may forbid session history.
  }

  // A dictionary detour preserves the prior reading screen and only saves
  // a new reading position once the learner starts interacting with it.
  function readSource(lineId, fromHistory = false) {
    const c = ui.codex
    const scroll = window.scrollY
    const details = app.querySelector('.word-examples .source-lines')
    const offset = details?.scrollTop ?? 0
    stopTimers()
    ui.view = 'articles'
    const restore = reader.openSource(lineId)
    if (!restore) { ui.view = 'codexDetail'; return }
    const pushed = c.history && (fromHistory || rememberPage('source', true, { lineId }))
    ui.source = { lineId, scroll, offset, pushed, restore }
  }

  function returnToWord(fromHistory = false) {
    const source = ui.source
    if (!source) return
    if (!fromHistory && source.pushed && history.state?.fiPage?.view === 'source') {
      history.back()
      return
    }
    stopTimers()
    source.restore()
    ui.source = null
    ui.view = 'codexDetail'
    render()
    const panel = app.querySelector('.word-examples')
    if (!panel) return
    panel.open = true
    panel.querySelector('.source-lines').scrollTop = source.offset
    window.scrollTo(0, source.scroll)
    const link = [...panel.querySelectorAll('[data-act="context-open"]')].find(el => el.dataset.id === source.lineId)
    link?.focus({ preventScroll: true })
  }

  function leaveSource() {
    if (!ui.source) return
    reader.leaveSource()
    ui.source = null
  }

  function openCodexDetail(id, pool, query, fromHistory = false) {
    if (!maps.words.has(id)) return
    leaveSource()
    const c = ui.codex
    if (ui.view !== 'codexDetail') {
      c.returnView = ui.view
      c.query = query ?? (ui.view === 'codex' ? c.q : '')
      c.pool = pool?.length ? pool.map(w => w.id ?? w) : null
      c.history = false
      if (ui.view === 'codex') {
        c.filters = app.querySelector('.codex-options')?.open
        if (!fromHistory) {
          const card = findCodexCard(id)
          c.anchor = { id, top: card?.getBoundingClientRect().top, scroll: window.scrollY }
        }
        c.history = fromHistory || rememberPage('codexDetail', true, { id })
      }
    } else if (c.history && !fromHistory) rememberPage('codexDetail', false, { id })
    c.detailId = id
    c._spoken = null
    ui.view = 'codexDetail'
    stopTimers()
    render()
    window.scrollTo(0, 0)
  }

  function findCodexCard(id) {
    return [...app.querySelectorAll('.ccard')].find(card => card.dataset.id === id)
  }

  function returnFromWord(fromHistory = false) {
    const c = ui.codex
    if (!fromHistory && c.history && history.state?.fiPage?.view === 'codexDetail') {
      history.back()
      return
    }
    c.detailId = null
    c.pool = null
    c._spoken = null
    c.history = false
    ui.view = c.returnView ?? 'codex'
    stopTimers()
    render()
    if (ui.view !== 'codex' || !c.anchor) return
    const { id, top, scroll } = c.anchor
    const card = findCodexCard(id)
    if (!card || top == null) { window.scrollTo(0, scroll); return }
    card.focus({ preventScroll: true })
    const align = () => {
      if (card.isConnected) window.scrollBy(0, card.getBoundingClientRect().top - top)
    }
    align()
    requestAnimationFrame(align)
  }

  window.addEventListener('popstate', e => {
    const page = e.state?.fiPage
    if (page?.visit !== visit || FOCUS_VIEWS.includes(ui.view)) return
    if (page.view === 'me' && profilePages.includes(ui.view)) {
      profileScroll = page.profileScroll ?? 0
      navigate('me', true)
    } else if (page.parent === 'me' && ui.view === 'me') navigate(page.view, true)
    else if (page.view === 'source' && ui.view === 'codexDetail') readSource(page.lineId, true)
    else if (page.view === 'codexDetail' && ui.source && reader.isSource()) returnToWord(true)
    else if (page.view === 'codex' && ui.view === 'codexDetail') returnFromWord(true)
    else if (page.view === 'codexDetail' && ui.view === 'codex') openCodexDetail(page.id, null, null, true)
    else if (ui.view === 'codex' || page.view === 'codex') navigate(page.view, true)
  })

  function visibleReviews(all = mistakeEntries()) {
    return all.filter((x) =>
      (ui.mistakeKind === 'all' || x.kind === ui.mistakeKind) &&
      (ui.mistakeLevel === 'all' || x.level === ui.mistakeLevel))
  }
  function reviewCount() {
    const n = ui.mistakeSelected.length
    return n ? t('review.selected',{n,size:FI.GROUP_SIZE}) : t('review.limit',{n:FI.GROUP_SIZE})
  }
  function reviewTools() {
    const selected = ui.mistakeSelected
    const kinds = new Set(selected.map(id => courseKind(id) ?? 'library'))
    return FI.ReviewView.tools({ count: selected.length, mixedKinds: kinds.size > 1, th })
  }

  // Keep the list mounted. A single tap only updates that row and the controls.
  function updateReviewSelection(ids, changed) {
    // Reject an incompatible addition without invalidating the current batch
    // or re-rendering the list under the learner's finger.
    const mixed = new Set(ids.map(id=>courseKind(id) ?? 'library')).size > 1
    if (mixed || ids.length>FI.GROUP_SIZE) {
      if (changed) changed.checked = false
      toast(t(mixed ? 'mistake.sameKind' : 'review.full',{n:FI.GROUP_SIZE}))
      return
    }
    ui.mistakeSelected = ids
    const inputs = changed ? [changed] : app.querySelectorAll('[data-act="mistake-toggle"]')
    for (const input of inputs) {
      input.checked = ids.includes(input.dataset.id)
      input.closest('.mistake-row').classList.toggle('selected', input.checked)
    }
    const bar = app.querySelector('.queue-actions')
    app.querySelector('.review-selection-count').textContent = reviewCount()
    const hadFocus = bar.contains(document.activeElement)
    bar.innerHTML = reviewTools()
    if (hadFocus) bar.querySelector('button').focus({ preventScroll: true })
  }

  function renderMistakes() {
    const all = mistakeEntries()
    const filtered = visibleReviews(all)
    const visible = new Set(filtered.map((x) => x.id))
    ui.mistakeSelected = ui.mistakeSelected.filter((id) => visible.has(id))
    app.innerHTML = FI.ReviewView.render({
      all, filtered, resume: Boolean(savedGroup(FI.Store.REVIEW_ID)), selected: ui.mistakeSelected, kind: ui.mistakeKind, level: ui.mistakeLevel,
      returnView: ui.reviewReturn, confirmClear: ui.confirmMistakeClear, controls: reviewTools(), t, th, esc, kindName,
      meaningInline, imageAlt, speechButton, uiLang: uiLang(),
    })
    const count = app.querySelector('.review-selection-count')
    if (count) count.textContent = reviewCount()
  }

  /* ── shared pieces of the tab views ───────────────────────── */
  function sampleNote(level) {
    if (!FI.isSampleLevel(level)) return ''
    const info = groupIndex.levels.find(x => x.level === level)
    return `<div class="sample-note"><b>${th('course.sampleSize', {
      words: info.wordCount, sentences: info.sentenceCount,
    })}</b> ${th('course.sampleHelp')}</div>`
  }

  function levelAchievement(level) {
    return t(FI.isSampleLevel(level) ? 'course.sampleDone' : 'recap.level', { level })
  }

  function startPicker(level, chosenId, id) {
    const choices = groupIndex.groups.filter(g => g.level === level)
    const selected = choices.find(g => g.id === chosenId) ?? choices[0]
    if (!selected) return ''
    const previous = groupIndex.groups.slice(0, groupIndex.groups.indexOf(selected))
      .filter(g => (!state.groups[g.id] || state.groups[g.id].status === 'not-started') && !savedGroup(g.id))
    return `<div class="start-picker">
      ${sampleNote(level)}
      <label for="${id}">${th('start.label')}</label>
      <select id="${id}" aria-describedby="${id}-note">
        ${['word', 'sentence'].map(kind => `<optgroup label="${th(kind === 'word' ? 'today.words' : 'today.sentences')}">
          ${choices.filter(g => g.kind === kind).map(g => `<option value="${esc(g.id)}" ${selected === g ? 'selected' : ''}>
            ${esc(g.id)} · ${esc(groupCaption(g))}</option>`).join('')}
        </optgroup>`).join('')}
      </select>
      <div class="start-preview" lang="fi">${selected.itemIds.slice(0, selected.kind === 'word' ? 5 : 1).map(itemId =>
        esc(FI.itemLabel(source(selected.kind).get(itemId), selected.kind))).join(' · ')}</div>
      <p class="tip" id="${id}-note" aria-live="polite">${th(previous.length ? 'start.before' : 'start.first', { n: previous.length })}</p>
    </div>`
  }

  function chooseStart(level, id) {
    FI.Study.setStart(state, level, id)
    ui.level = pref().targetLevel
    ui.gameLevel = null
    ui.groupCatalogLimit = 20
    FI.Study.refreshSample(state, today())
    persist()
    SHELL?.sync()
  }
  function todayTarget() {
    const first = FI.Study.start(state)
    if (!first) return null
    const next = FI.Study.next(state)
    const paused = groupById.get(state.session?.groupId)
    return { first, group: paused ?? next ?? first, allDone: !next && !paused }
  }
  function groupCard(g) {
    const p = state.groups[g.id] ?? {}
    const parked = Boolean(savedGroup(g.id))
    const status = parked && p.status !== 'completed' ? 'in-progress' : p.status ?? 'not-started'
    const assumed = FI.Study.assumed(state, g)
    const label = assumed ? t('start.assumed') : status === 'completed' ? t('home.card.completed')
      : status === 'in-progress' ? t('home.card.inProgress') : t('home.card.notStarted')
    const button = parked ? t('home.card.continue')
      : status === 'completed' || assumed ? t('home.card.relearn')
        : status === 'in-progress' ? t('home.card.continue') : t('home.card.start')
    const items = g.itemIds.map((id) => {
      const item = source(g.kind).get(id)
      return `<span class="chip fi">${esc(FI.itemLabel(item, g.kind))}</span>`
    }).join('')
    const foot = th('home.card.size', { n: g.size })
      + (p.attempts || p.bestScore ? th('home.card.best', { n: p.bestScore ?? 0 }) : '')
      + (Number.isFinite(p.lastAccuracy) ? th('home.card.last', { n: p.lastAccuracy }) : '')
      + (p.attempts ? th('home.card.attempts', { n: p.attempts }) : '')
    return `<div class="gcard ${status === 'completed' ? 'done' : ''}">
      <div class="gcard-head"><span class="gid">${esc(g.id)}</span><span class="status ${status === 'completed' ? 'done' : status === 'in-progress' ? 'active' : ''}">${label}</span></div>
      <h4>${esc(groupTitle(g))}</h4>
      <div class="chips">${items}</div>
      <div class="gcard-foot">
        <small>${foot}${p.stars ? `<span class="group-stars">${starSvg()}${FI.Study.groupStars(p)}</span>` : ''}</small>
        <button class="btn sm primary" data-act="${parked ? 'resume' : 'start-group'}" data-id="${esc(g.id)}">${button}</button>
      </div>
    </div>`
  }
  /* ── 今日 tab ─────────────────────────────────────────────── */
  /** Local calendar day number: constant for the whole local day, so the
      "word of the day" and "reading of the day" never change on refresh. */
  function dayNumber() {
    const now = new Date()
    return Math.floor((now.getTime() - now.getTimezoneOffset() * 60000) / 86400000)
  }
  function todayDateLine() {
    const now = new Date()
    if (uiLang() === 'en') {
      const date = now.toLocaleDateString('en-US', { month: 'long', day: 'numeric' })
      return `${date} · ${now.toLocaleDateString('en-US', { weekday: 'long' })}`
    }
    return `${now.getMonth() + 1}月${now.getDate()}日 · 星期${'日一二三四五六'[now.getDay()]}`
  }
  /** Today's word: cycles through the target level's unlearned words, so it is
      always something new until the level is finished. */
  function todayWord() {
    const level = FI.Study.next(state)?.level ?? pref().targetLevel
    const learned = new Set(groupIndex.groups.filter(g => g.kind === 'word' && FI.Study.assumed(state, g)).flatMap(g => g.itemIds))
    for (const [gid, rec] of Object.entries(state.groups)) {
      if (rec?.status !== 'completed') continue
      const g = groupById.get(gid)
      if (g?.kind !== 'word') continue
      for (const id of g.itemIds) learned.add(id)
    }
    const inLevel = pack.words.filter((w) => w.cefr === level)
    const fresh = inLevel.filter((w) => !learned.has(w.id))
    const list = fresh.length ? fresh : inLevel
    return list.length ? list[dayNumber() % list.length] : null
  }
  /** Today's reading: cycles through the library texts that are not read yet. */
  function todayText() {
    const all = reader.texts
    if (!all.length) return null
    const unread = all.filter((t) => !state.library.read[t.id])
    const list = unread.length ? unread : all
    return unread.length ? unread[0] : list[dayNumber() % list.length]
  }
  const clipText = (str, n) => (str.length > n ? `${str.slice(0, n)}…` : str)

  function goalMeter(n) {
    const goal = pref().dailyGoal
    const reached = n >= goal
    return `<span class="goal-meter${reached ? ' reached' : ''}">
      ${FI.icon(reached ? 'check' : 'target')}
      <b>${th(reached ? 'goal.reached' : 'goal.progress', { n, goal })}</b>
      <span class="goal-track" aria-hidden="true">${Array.from({ length: goal }, (_, i) =>
        `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>
    </span>`
  }
  function positionText(saved) {
    const round = saved.round
    if (!round) return ''
    if (saved.phase === 'result') return th('result.title', { mode: modeLabel(round.mode) })
    const total = saved.quick ? saved.itemIds.length : round.scopeIds.length
    const index = saved.quick?.index ?? (saved.phase === 'match' ? round.matched.length : round.index)
    return th('today.paused', { mode: modeShort(saved.phase), pos: Math.min(total, index + 1), total })
  }

  function renderScene() {
    const scene = FI.nextScene(state)
    if (!scene) return ''
    const item = maps.sentences.get(scene.sentence)
    const key = 'scene.' + scene.id + '.'
    const active = ui.scene?.id === scene.id
    const selected = active ? ui.scene.selected : null
    const done = selected === scene.correct
    const choices = t(key + 'choices').split('\uff0f')
    return `<section class="card scene-task" tabindex="-1" aria-labelledby="scene-title">
      <div class="scene-row">
        <div><small>${th('scene.label')}</small><h3 id="scene-title">${th(key + 'title')}</h3></div>
        ${active ? '' : `<button class="btn primary" data-act="scene-open">${th('scene.open')}</button>`}
        <button class="btn ${done ? 'primary' : 'ghost'}" data-act="${done ? 'scene-done' : 'scene-skip'}">${th(done ? 'scene.done' : 'scene.skip')}</button>
      </div>
      ${active ? `<div class="scene-question">
        <strong lang="fi">${esc(item.fiText)}</strong>
        ${speedButtons({ audioText: item.fiText, audioFile: FI.itemAudio(item) })}
        <p class="tip">${th(key + 'gloss')}</p>
        <b>${th(key + 'prompt')}</b>
        <div class="scene-choices">${choices.map((label, i) =>
          `<button class="btn ${done && i === selected ? 'primary' : ''}" data-act="scene-choose" data-idx="${i}" ${done || selected === i ? 'disabled' : ''}>${esc(label)}</button>`).join('')}</div>
        <div role="status">${done ? FI.icon('check') + th(key + 'note') : selected != null ? th('scene.replay') : ''}</div>
      </div>` : ''}
    </section>`
  }

  function renderToday() {
    const target = todayTarget()
    const doneToday = FI.Store.todayGroups(state)
    const streakInfo = FI.Streak.streakStats(state)
    const { completed, words } = FI.Progress.counts(state)
    const reviews = mistakeEntries()
    const mistakes = reviews.length
    const resumeReview = savedGroup(FI.Store.REVIEW_ID)
    const batch = resumeReview ? null : FI.Study.reviewBatch(reviews)
    const reached = doneToday.length >= pref().dailyGoal
    const slot = FI.Study.greeting()
    const word = todayWord()
    const text = todayText()

    let task = ''
    if (target) {
      const g = target.group
      const thumbs = g.kind === 'sentence'
        ? `<div class="today-sentences"><b lang="fi">${esc(maps.sentences.get(g.itemIds[0]).fiText)}</b>
          ${g.size > 1 ? `<small>${th('today.sentencesMore', { n: g.size - 1 })}</small>` : ''}</div>`
        : g.itemIds.map((id) => {
        const item = maps.words.get(id)
        if (!item) return ''
        const s = item.senses[0]
        return `<div class="tword">${picture(s.image, item.id, 'tword-pic', imageAlt(s.image))}<b class="fi">${esc(item.lemma)}</b></div>`
      }).join('')
      const paused = Boolean(savedGroup(g.id))
      const recent = groupById.get(doneToday.at(-1))
      const plan = FI.Coach.plan({ state, day: today(), group: g, batch, reviews: mistakes, reached,
        paused: paused || resumeReview || target.allDone, text, streak: streakInfo.current,
        drill: FI.Study.weekDrill(state, reviews), zh: uiLang() === 'zh' })
      const reviewFirst = plan?.priority || state.session?.review || (!paused && (resumeReview || batch && (reached || target.allDone)))
      const reviewAction = resumeReview ? 'resume' : batch ? 'review-now' : 'recap'
      const reviewLabel = resumeReview ? th('today.resumeReview')
        : batch ? th('today.reviewDue', { n: batch.ids.length }) : th('today.recap')
      const cta = paused ? t('today.task.continue')
        : target.allDone ? t('today.task.relearn')
          : t(doneToday.length ? 'today.nextCount' : g.kind === 'word' ? 'today.newWords' : 'today.newLines', { n: g.itemIds.length })
      const act = paused ? 'resume' : 'start-group'
      task = `<section class="today-card">
        <div class="today-head">
          <div>
            <h2>${th(reached ? 'today.met' : state.session ? 'today.pickup' : 'today.task.title')}</h2>
            ${state.session ? `<p class="today-position">${state.session.review ? th('today.resumeReview') + ' · ' : ''}${positionText(state.session)}</p>` : ''}
            <p class="today-meta">${th('today.task.meta', { id: g.id, title: groupCaption(g) })}</p>
          </div>
          <div class="today-chips">
            <button class="chip-pill" data-act="go-level" title="${th('today.changeLevel')}">${FI.icon('target')}<span>${th('start.current', { id: target.first.id })}</span></button>
            <button class="chip-pill amber" data-act="streak">${FI.icon('flame')}<span>${th('today.streak', { n: streakInfo.current })}</span></button>
          </div>
        </div>
        <div class="${g.kind === 'word' ? 'today-words' : 'today-example'}">${thumbs}</div>
        ${target.allDone ? `<p class="tip">${th('today.allFinished')}</p>` : ''}
        ${plan ? `<div class="coach-note">${FI.icon('target')}<span>${esc(plan.label)}</span>
          ${plan.read ? `<button class="btn sm" data-act="open-text" data-id="${esc(text.id)}">${th('today.read.go')} · ${esc(text.title)}</button>` : ''}
          ${plan.drill ? `<button class="btn sm" data-act="week-focus">${th('week.focus',{mode:modeShort(plan.drill.mode),n:plan.drill.ids.length})}</button>` : ''}
        </div>` : ''}
        <div class="today-foot">
          <div class="today-progress">
            <button class="goal-link" data-act="go-goal" title="${th('goal.edit')}">
              ${goalMeter(doneToday.length)}${FI.icon('right')}
              <span class="sr-only">${th('goal.edit')}</span>
            </button>
            ${mistakes ? `<button class="queue-count" data-act="mistakes">${th('today.reviewTotal', { n: mistakes })}${FI.icon('right')}</button>` : ''}
            ${batch ? `<small class="review-reason">${th(`review.focus.${batch.reason}`)} · ${esc(kindName(batch.kind))}</small>` : ''}
          </div>
          <div class="today-actions">
            ${resumeReview || batch || recent
              ? `<button class="btn lg${reviewFirst ? ' primary' : ''}" data-act="${reviewAction}" data-id="${esc(resumeReview?.groupId ?? recent?.id)}">${FI.icon('refresh')}<span>${reviewLabel}</span></button>` : ''}
            <button class="btn lg${reviewFirst ? '' : ' primary'}" data-act="${act}" data-id="${esc(g.id)}">${FI.icon('play')}<span>${esc(cta)}</span></button>
          </div>
        </div>
      </section>`
    }

    const wordCard = word ? (() => {
      const s = word.senses[0]
      return `<section class="today-pick">
        <p class="today-pick-title">${th('today.word.title')}</p>
        <div class="today-word">
          ${picture(s.image, word.id, 'today-word-pic', imageAlt(s.image))}
          <div class="today-word-body">
            <p class="today-word-lemma fi">${esc(word.lemma)}</p>
            <p class="today-word-ipa">${esc(word.ipa)}${speechButton(word.lemma, FI.itemAudio(word), 'audio.word')}</p>
            <p class="today-word-mean">${esc(s.zh)} · ${esc(s.en)}</p>
            <button class="today-pick-go" data-act="open-word" data-id="${esc(word.id)}">${th('today.word.card')}${FI.icon('right')}</button>
          </div>
        </div>
      </section>`
    })() : ''

    const readCard = text ? (() => {
      const chapter = reader.chapterOf(text.id)
      const preview = text.lines.slice(0, 2)
        .map((l) => clipText(`${l.speaker ? `${l.speaker}: ` : ''}${l.text}`, 84))
      return `<a class="today-pick" href="#" data-act="open-text" data-id="${esc(text.id)}">
        <p class="today-pick-title">${th('today.read.title')}</p>
        <h3 class="today-read-title">${esc(text.title)}</h3>
        <p class="today-read-src">${esc(LIB.title)} · ${esc(chapter?.title ?? '')}</p>
        ${preview.map((line) => `<p class="today-read-line">${esc(line)}</p>`).join('')}
        <p class="today-pick-go">${th('today.read.go')}${FI.icon('right')}</p>
      </a>`
    })() : ''

    const levelGroups = groupIndex.groups.filter((g) => g.level === ui.level)
    const doneInLevel = levelGroups.filter((g) => state.groups[g.id]?.status === 'completed').length

    app.innerHTML = `<div class="wrap">
      ${state.contentMismatch ? `<div class="resume"><p>${th('home.mismatch', { from: state.contentVersion, to: pack.version })}</p></div>` : ''}
      <header class="today-hero">
        <span class="winter-sky" aria-hidden="true"></span>
        <div class="today-topline"><p class="today-date">${esc(todayDateLine())}</p>${starBalance()}</div>
        <h1 class="today-greet">${FI.Holiday?.greeting(uiLang()) || `${th(`today.greet.${slot}`)}<span class="pill teal">${th(`today.greet.fi.${slot}`)}</span>`}</h1>
      </header>
      <div class="today-board">
      <div class="today-plan">
      ${task}
      ${renderScene()}
      ${reached && completed >= 5 && !state.eventLog.some(e => e.type === 'checkpoint' && e.payload?.stage === Math.floor(completed / 5)) ? stageLink() : ''}

      <div class="stats" ${!completed && !mistakes && !streakInfo.total ? 'hidden' : ''}>
        <div class="stat"><span>${th('today.stat.groups')}</span><b>${completed}<small> / ${groupIndex.groups.length}</small></b></div>
        <div class="stat"><span>${th('today.stat.words')}</span><b>${words}<small> / ${pack.words.length}</small></b></div>
        <button class="stat stat-btn" data-act="streak" title="${th('streak.stat.title', streakInfo)}"><span>${th('today.stat.days')}</span><b>${streakInfo.total}<small>${th(streakInfo.total === 1 ? 'streak.stat.one' : 'streak.stat.unit')}</small></b></button>
        <button class="stat stat-btn review-entry" data-act="mistakes" title="${th('mistake.entry.title')}">
          <span>${th('today.stat.mistakes')}</span>
          <b>${mistakes}<small>${th(mistakes === 1 ? 'home.stat.one' : 'home.stat.unit')}</small></b>
          ${mistakes ? `<span class="review-pick-link">${th('today.chooseReview')}${FI.icon('right')}</span>` : ''}
        </button>
      </div>

      ${progress.links(state, { completed, words }, true)}
      </div>
      <div class="today-extra">
      ${wordCard}
      ${readCard}

      <button class="today-entry" data-act="go-groups">
        <span class="today-entry-body">
          <b>${th('today.all.title')}</b>
          <small>${th('today.entry.meta', { level: ui.level, n: levelGroups.length, done: doneInLevel })}</small>
        </span>
        <span class="today-entry-arrow">${FI.icon('right')}</span>
      </button>
      </div>
      </div>
    </div>`
  }

  /** The full catalogue lives on its own page; the home page only links to it.
      Parked and in-progress groups float to the top so "continue" is one tap. */
  function renderGroups() {
    const sentenceTotal = groupIndex.groups.filter((g) => g.level === ui.level && g.kind === 'sentence').length
    const isVisible = (g) => g.level === ui.level &&
      (!ui.groupsUnfinishedOnly || savedGroup(g.id) || (state.groups[g.id]?.status !== 'completed' && !FI.Study.assumed(state, g)))
    const wordGroups = groupIndex.groups.filter((g) => g.kind === 'word' && isVisible(g))
    const sentenceGroups = groupIndex.groups.filter((g) => g.kind === 'sentence' && isVisible(g))
    const rank = (g) => {
      if (savedGroup(g.id)) return 0
      const status = state.groups[g.id]?.status
      return status === 'in-progress' ? 1 : status === 'completed' ? 3 : FI.Study.assumed(state, g) ? 4 : 2
    }
    const ordered = (list) => list
      .map((g, i) => ({ g, i }))
      .sort((a, b) => rank(a.g) - rank(b.g) || a.i - b.i)
      .map((x) => x.g)
    const levelTabs = FI.CEFR.map((l) => {
      const info = groupIndex.levels.find((x) => x.level === l)
      return `<button class="leveltab ${l === ui.level ? 'active' : ''}" data-act="level" data-level="${l}">${l}<span style="opacity:.7;font-size:11px">${FI.isSampleLevel(l) ? th('course.preview') : th('home.levelTab', { n: info.wordGroups + info.sentenceGroups })}</span></button>`
    }).join('')
    const earlier = groupIndex.groups.filter(g => g.level === ui.level && FI.Study.assumed(state, g)).length
    const visibleWords = ordered(wordGroups).slice(0, ui.groupCatalogLimit)
    const visibleSentences = ordered(sentenceGroups).slice(0, ui.groupCatalogLimit)

    app.innerHTML = `<div class="wrap">
      <div class="page-head">
        <h2>${th('today.all.title')}</h2>
        <span class="spacer"></span>
        <button class="btn sm" data-act="go-today">${FI.icon('arrowLeft')}<span>${th('groups.back')}</span></button>
      </div>
      <p class="tip">${th('today.all.tip')}</p>
      <div class="leveltabs">${levelTabs}</div>
      ${sampleNote(ui.level)}
      <div class="group-tools">
        ${earlier ? `<span class="pill teal">${th('start.count', { n: earlier })}</span>` : ''}
        <button class="btn sm${ui.groupsUnfinishedOnly ? ' primary' : ''}" data-act="groups-filter" aria-pressed="${ui.groupsUnfinishedOnly}">${th(ui.groupsUnfinishedOnly ? 'groups.showAll' : 'groups.showUnfinished')}</button>
        <span>${th('groups.visibleCount', { n: Math.min(ui.groupCatalogLimit, wordGroups.length) + Math.min(ui.groupCatalogLimit, sentenceGroups.length), total: wordGroups.length + sentenceGroups.length })}</span>
      </div>

      <div class="section-head sub"><h4>${th('today.words')}</h4></div>
      ${wordGroups.length ? `<div class="group-grid">${visibleWords.map(groupCard).join('')}</div>` : `<div class="empty">${th('groups.none')}</div>`}
      ${wordGroups.length > visibleWords.length ? `<div class="group-more"><button class="btn sm" data-act="groups-more">${th('groups.more', { n: wordGroups.length - visibleWords.length })}</button></div>` : ''}

      <div class="section-head sub"><h4>${th('today.sentences')}</h4></div>
      ${sentenceGroups.length
        ? `<div class="group-grid">${visibleSentences.map(groupCard).join('')}</div>${sentenceGroups.length > visibleSentences.length ? `<div class="group-more"><button class="btn sm" data-act="groups-more">${th('groups.more', { n: sentenceGroups.length - visibleSentences.length })}</button></div>` : ''}`
        : `<div class="empty">${th(ui.groupsUnfinishedOnly && sentenceTotal ? 'groups.none' : 'home.empty', { level: ui.level, size: FI.GROUP_SIZE })}</div>`}
    </div>`
  }

  /* The reader shares audio, preferences and the spaced review queue. */
  const LIB = window.FI_LIBRARY ?? null
  const reader = FI.createReader({
    book: LIB, app, words: maps.words, state: () => state, render, persist, setPref,
    t, th, esc, foldSearch: SHELL.fold, showModal, closeModal, play, toast, announce, readingMilestone,
    finnishVoice,
    learnedIds: () => new Set(FI.learnedPack(state, pack).words.map(w => w.id)),
    openCard: id => openCodexDetail(id, pack.words),
    openQueue: () => openReviews('library', true),
    stopSound,
  })

  /* ── 我的 tab ─────────────────────────────────────────────── */
  const { weekPanel, backupScope } = FI.reportView({
    uiLang, th, today, esc, modeShort, savedGroup, mistakeEntries, groupById, pack
  })
  function startCourseCheck(level, previous) {
    const exam = FI.Progress.exam(state, level, newSeed(), previous)
    if (!exam.length) return
    // Retain the original IDs for grading and answer-position balancing.
    const questions = exam.map(q=>({...q,answer:q.label,label:kindName(q.kind),
      prompt:uiLang()==='zh' ? q.promptZh : q.promptEn}))
    handleCheck = FI.Coach.challenge({questions,level,showModal,closeModal,esc,th,speak,stopSound,
      restart:()=>startCourseCheck(level,exam),
      onFinish(misses,total) {
        state.courseChecks[level] = Math.max(total-misses.length,state.courseChecks[level] || 0)
        readingMilestone()
        persist()
        render()
      }})
  }
  function progressByLevel() {
    return `<div class="progress-levels">${FI.Study.levelProgress(state).filter(row => row.total).map(({ level, done, total }) =>
      `<button data-act="progress-level" data-level="${level}" aria-label="${th('me.progress.open', { level, done, total })}${FI.isSampleLevel(level) ? ' ' + th('course.preview') : ''}">
        <b>${level}</b>${FI.isSampleLevel(level) ? `<small class="sample-tag">${th('course.preview')}</small>` : ''}
        <span class="level-track"><i style="width:${100 * done / total}%"></i></span>
        <span>${done} / ${total}</span>${FI.icon('right')}
      </button>`).join('')}</div>`
  }

  let handleCheck
  function stageLink() {
    const count = FI.Progress.counts(state).completed
    const current = Math.floor(count / 5)
    const last = state.eventLog.findLast(e=>e.type==='checkpoint' && e.payload?.stage===current)?.payload
    return `<section class="stage-invite">
      <div class="stage-badge">${FI.icon('target')}</div>
      <div><strong>${th('stage.title')}</strong>
        <span>${th('stage.done',{n:count})}${last ? ' · '+th('stage.last',{n:last.correct,total:last.total}) : ''}</span>
        <small>${current ? th('stage.desc') : th('stage.unlock',{n:5-count})}</small></div>
      ${current ? `<button class="btn primary sm" data-act="checkpoint">${th(last ? 'stage.restart':'stage.start')}${FI.icon('right')}</button>`
        : `<progress max="5" value="${count}" aria-label="${th('stage.title')}"></progress>`}
      </section>`
  }
  function beginCheck() {
    const questions = FI.Coach.checkpoint({ groups:groupIndex.groups, state, source, texts:reader.texts,
      city:journey.cityCheck(FI.Progress.journey(state).current), lang:uiLang(), seed:newSeed() })
    if (!questions.length) return
    handleCheck = FI.Coach.challenge({questions,showModal,closeModal,esc,th,speak,stopSound,restart:beginCheck,
      onFinish(misses,total) {
        FI.Store.event(state,'checkpoint',{stage:Math.floor(FI.Progress.counts(state).completed/5),total,correct:total-misses.length})
        persist()
        render()
      }})
  }
  function renderMe() {
    const info = FI.Streak.streakStats(state)
    const counts = FI.Progress.counts(state)
    const trip = FI.Progress.journey(state)
    const memory = FI.Progress.memory(state)
    const row = (act, icon, title, value) =>
      `<button data-act="${act}">${FI.icon(icon)}<b>${th(title)}</b><small>${value}</small>${FI.icon('right')}</button>`
    app.innerHTML = `<div class="wrap profile">
      <div class="page-head"><h2>${th('me.title')}</h2><span class="spacer"></span>
        <button class="btn sm" data-act="settings">${FI.icon('sliders')}${th('settings.title')}</button></div>
      <div class="me-grid">
        <section class="card me-summary">
          <div class="card-title">${FI.icon('chart')}<h3>${th('me.status.title')}</h3>${starBalance()}</div>
          ${progress.growth(state)}
          <div class="me-stats">
            <button data-act="streak"><b>${FI.icon('flame')}<span class="day-number">${info.current}</span></b><span>${th('profile.streak')}</span></button>
            <button data-act="me-progress"><b>${counts.words}</b><span>${th('me.status.words')}</span></button>
            <button data-act="me-progress"><b>${counts.completed}</b><span>${th('me.status.groups')}</span></button>
          </div>
          ${!info.total && !counts.completed ? `<button class="me-first" data-act="go-today">${th('today.task.start')}${FI.icon('right')}</button>` : ''}
        </section>
        <section class="card me-trip">${journey.hero(trip)}</section>
        ${progress.showcase(FI.Progress.badges(state, counts), pref().featured)}
        <div class="me-links">
          ${FI.Coach.backupDue(state) ? row('me-export', 'download', 'home.export', uiLang() === 'zh' ? '仅存本机 · 建议备份' : 'On this device only · Back up') : ''}
          ${row('week-report', 'calendar', 'week.title', th('week.activity', { n: FI.Study.weekReport(state).days }))}
          ${row('memory-curve', 'chart', 'memory.title', th('memory.preview', { n: memory.longer }))}
          ${row('me-progress', 'layers', 'profile.course', th('profile.groups', { n: counts.completed, max: groupIndex.groups.length }))}
          ${row('me-calendar', 'flame', 'profile.calendar', th('profile.longest', { n: info.longest }))}
          ${row('mistakes', 'refresh', 'me.status.mistakes', String(FI.Store.reviewQueueIds(state).length))}
          ${row('me-support', 'heart', 'support.title', th('support.short'))}
        </div>
      </div>
    </div>`
  }

  function profileHeading(key) {
    return `<div class="page-head"><h2>${th(key)}</h2><span class="spacer"></span>
      <button class="btn sm" data-act="back-me">${FI.icon('arrowLeft')}${th('profile.back')}</button></div>`
  }

  function renderSettings() {
    const p = pref()
    const levels = groupIndex.levels
    const seg = (key, list, labels) => list.map((v) =>
      `<button class="segbtn${v === p[key] ? ' on' : ''}" data-act="me-pref" data-key="${key}" data-value="${v}" aria-pressed="${v === p[key]}">${esc(labels[v])}</button>`).join('')
    const toggle = (key, labelKey, descKey) =>
      `<button class="switch-row" role="switch" aria-checked="${p[key] === true}" data-act="me-toggle" data-key="${key}">
        <span class="switch-ui"><i></i></span>
        <span class="switch-txt"><b>${th(labelKey)}</b><small>${th(descKey)}</small></span>
      </button>`
    const modeChips = FI.PRACTICE_MODES.map((m) => {
      const on = p.enabledModes.includes(m)
      const scope = t(FI.MODE_META[m].word && FI.MODE_META[m].sentence ? 'settings.scope.both' : 'settings.scope.wordOnly')
      return `<button class="modechip${on ? ' on' : ''}" data-act="me-mode" data-mode="${m}" aria-pressed="${on}">
        <b>${esc(modeLabel(m))}</b><small>${esc(modeDesc(m))}</small><em class="tip">${scope}</em></button>`
    }).join('')
    const tracks = FI.BGM_TRACKS.map((track) => {
      const on = p.bgmTrack === track.id
      const previewing = FI.Bgm?.previewTrack?.() === track.id
      return `<div class="bgm-track${on ? ' active' : ''}">
        <button class="bgm-track-main" data-act="me-bgm-track" data-track="${esc(track.id)}" aria-pressed="${on}">
          <span><b>${esc(bgmName(track.id))}</b><small>${esc(bgmDesc(track.id))}</small></span>
        </button>
        <button type="button" class="btn sm${previewing ? ' on' : ''}" data-act="me-bgm-preview" data-track="${esc(track.id)}">${FI.icon(previewing ? 'stop' : 'play')}${th(previewing ? 'settings.bgm.stopPreview' : 'settings.bgm.preview')}</button>
      </div>`
    }).join('')

    app.innerHTML = `<div class="wrap profile-settings">
      ${profileHeading('settings.title')}
      <section class="card" id="me-goal">
        <div class="card-title">${FI.icon('calendar')}<h3>${th('goal.title')}</h3></div>
        <div class="seg goal-options" role="group" aria-label="${th('goal.title')}">
          ${seg('dailyGoal', FI.DAILY_GOALS, Object.fromEntries(FI.DAILY_GOALS.map(n => [n, t(n === 1 ? 'goal.one' : 'goal.many', { n })])))}
        </div>
        <p class="tip">${th('goal.hint')}</p>
      </section>

      <section class="card" id="me-level">
        <div class="card-title">${FI.icon('target')}<h3>${th('me.level.title')}</h3></div>
        <div class="lvgrid compact">${FI.CEFR.map((l) => {
          const info = levels.find((x) => x.level === l)
          return `<button class="lvcard${l === p.targetLevel ? ' on' : ''}" data-act="me-level" data-level="${l}" aria-pressed="${l === p.targetLevel}">
            <b>${l}</b><span>${FI.isSampleLevel(l) ? th('course.preview') : th('intro.level.words', { n: info?.wordCount ?? 0 })}</span></button>`
        }).join('')}</div>
        ${startPicker(p.targetLevel, p.targetGroupId, 'me-start-group')}
        <p class="tip">${th('me.level.desc')}</p>
      </section>

      <section class="card">
        <div class="card-title">${FI.icon('globe')}<h3>${th('me.ui.title')}</h3></div>
        <div class="seg">${seg('uiLang', FI.UI_LANGS, FI.UI_LANG_LABEL)}</div>
        <div class="card-title tight">${FI.icon('book')}<h3>${th('me.meaning.title')}</h3></div>
        <div class="seg">${seg('meaningLang', FI.MEANING_LANGS, Object.fromEntries(FI.MEANING_LANGS.map((v) => [v, t(`meaningLang.${v}`)])))}</div>
        <p class="tip">${th('settings.meaning.tip')}</p>
      </section>

      <section class="card">
        <div class="card-title">${FI.icon('theme')}<h3>${th('me.appearance.title')}</h3></div>
        <div class="themes">${FI.themeOptions(state).map((v) => `
          <button class="themecard${v === p.theme ? ' on' : ''}" data-act="me-pref" data-key="theme" data-value="${v}" aria-pressed="${v === p.theme}">
            <span class="swatch sw-${v}" aria-hidden="true"><i></i><i></i><i></i></span>
            <b>${esc(t('theme.' + v))}</b>
          </button>`).join('')}</div>
        <p class="tip">${th('me.appearance.desc')}</p>
        ${toggle('holiday','holiday.title','holiday.desc')}
        <div class="card-title tight"><h3 id="density-label">${th('density.title')}</h3></div>
        <div class="seg" role="group" aria-labelledby="density-label">
          ${seg('density', FI.DENSITIES, Object.fromEntries(FI.DENSITIES.map(v => [v, t('density.' + v)])))}
        </div>
        <p class="tip">${th('density.hint')}</p>
      </section>

      <section class="card">
        <div class="card-title">${FI.icon('sliders')}<h3>${th('me.pref.title')}</h3></div>
        ${toggle('autoplay', 'me.autoplay.label', 'me.autoplay.desc')}
        ${toggle('sfx', 'me.sfx.label', 'me.sfx.desc')}
        <div class="splash-settings" role="group" aria-labelledby="splash-label" aria-describedby="splash-hint">
          <b id="splash-label">${th('me.splash.label')}</b>
          <div class="splash-options">${seg('splash', FI.SPLASH_MODES, Object.fromEntries(
            FI.SPLASH_MODES.map(v => [v, t(`me.splash.${v}`)])))}</div>
          <small id="splash-hint" aria-live="polite">${th(`me.splash.hint.${p.splash}`)}</small>
        </div>
      </section>

      <section class="card">
        <div class="card-title">${FI.icon('music')}<h3>${th('me.bgm.title')}</h3></div>
        ${toggle('bgm', 'settings.bgm.label', 'me.bgm.desc')}
        <div class="vol-row">
          <span class="vol-ico">${FI.icon('volume')}</span>
          <label for="bgm-vol">${th('settings.bgm.volume')}</label>
          <input type="range" id="bgm-vol" class="vol-range" min="0" max="100" step="1"
            value="${p.bgmVolume}" aria-valuetext="${p.bgmVolume}%">
          <output id="bgm-vol-out" for="bgm-vol">${p.bgmVolume}%</output>
        </div>
        <div class="bgm-tracks">${tracks}</div>
      </section>

      <section class="card">
        <div class="card-title">${FI.icon('layers')}<h3>${th('me.flow.title')}</h3></div>
        <p class="tip">${th('me.flow.tip')}</p>
        <div class="modechips">${modeChips}</div>
        <div class="actions">
          <button class="btn sm" data-act="me-preset" data-preset="full">${th('settings.presetFull')}</button>
          <button class="btn sm" data-act="me-preset" data-preset="slim">${th('settings.presetSlim')}</button>
        </div>
      </section>

      <section class="card">
        <div class="card-title">${FI.icon('sparkles')}<h3>${th('me.tour.title')}</h3></div>
        <p class="tip">${th('me.tour.desc')}</p>
        <div class="actions"><button class="btn" data-act="shortcuts">${uiLang()==='zh'?'键盘快捷键':'Keyboard shortcuts'} <kbd>?</kbd></button><button class="btn" data-act="me-tour">${FI.icon('refresh')}<span>${th('me.tour.btn')}</span></button></div>
      </section>

      <section class="card">
        <div class="card-title">${FI.icon('download')}<h3>${th('me.data.title')}</h3></div>
        ${backupScope(state)}
        <div class="actions">
          <button class="btn sm" data-act="me-export">${FI.icon('download')}<span>${th('me.data.export')}</span></button>
          <button class="btn sm" data-act="me-import">${FI.icon('upload')}<span>${th('me.data.import')}</span></button>
          <button class="btn sm danger" data-act="me-clear">${FI.icon('trash')}<span>${th('me.data.clear')}</span></button>
        </div>
        <input type="file" id="import-file" accept=".json,application/json" class="hidden">
      </section>

      <section class="card">
        <div class="card-title">${FI.icon('info')}<h3>${th('me.about.title')}</h3></div>
        ${SHELL?.releaseInfo?.() ?? ''}
        ${FI.Offline?.supported ? `<p class="tip" data-update-status role="status">${esc(updateStatusText())}</p>` : ''}
        <p class="tip">${th('about.desc')}</p>
        <div class="card-title tight"><h4>${th('about.content.title')}</h4></div>
        <p class="tip">${th('about.content.status', contentReviewCounts())}</p>
        <p class="tip">${th('about.content.note')}</p>
        <div class="actions">
          ${FI.Offline?.supported ? `<button class="btn sm" data-act="check-update">${esc(updateButtonLabel())}</button>` : ''}
          <button class="btn sm" data-act="me-github">${FI.icon('github')}<span>${th('about.title')}</span></button></div>
      </section>
    </div>`
  }

  /* ── tour artwork: real cards from the pack, never fake screenshots ── */
  function tourArt(step) {
    const words = pack.words
    if (step === 0) {
      const w = words.find((x) => x.id === 'talo') ?? words[0]
      const s = w.senses[0]
      return `<div class="mock-card">
        ${picture(s.image, w.id, 'mock-pic', imageAlt(s.image))}
        <div class="mock-body">
          <p class="lemma">${esc(w.lemma)}</p>
          <p class="ipa">${esc(w.ipa)}</p>
          <div class="gloss-box">${meaningLines(s.zh, s.en)}</div>
        </div>
      </div>`
    }
    if (step === 1) {
      const flow = ['memorize', ...FI.PRACTICE_MODES]
      return `<div class="mock-flow">${flow.map((m, i) =>
        `<span class="mock-step"><i>${i + 1}</i>${esc(modeShort(m))}</span>`).join(FI.icon('right', 'mock-arrow'))}</div>`
    }
    if (step === 2) {
      return `<div class="mock-grid">${words.slice(0, 4).map((w) => `
        <div class="mock-tile">${picture(w.senses[0].image, w.id, 'mock-tile-pic', imageAlt(w.senses[0].image))}
          <b class="fi">${esc(w.lemma)}</b><small>${esc(w.cefr)}</small></div>`).join('')}</div>`
    }
    if (step === 3) {
      return `<div class="mock-memory">${words.slice(0, 5).map((w, i) => (i === 1
        ? `<div class="mock-mcard up">${picture(w.senses[0].image, w.id, 'mock-mcard-pic', imageAlt(w.senses[0].image))}<b class="fi">${esc(w.lemma)}</b></div>`
        : `<div class="mock-mcard"><span>?</span></div>`)).join('')}</div>`
    }
    return `<div class="mock-today">
      <div class="mock-row"><span class="pill">${th('today.task.title')}</span><span class="pill teal">A1 · 5</span></div>
      <div class="mock-bar"><i style="width:62%"></i></div>
      <div class="mock-row"><b>${th('today.done', { n: 2 })}</b><span class="chip-pill amber">${starSvg()}<span>${th('today.streak', { n: 3 })}</span></span></div>
    </div>`
  }

  /* ── learning view ────────────────────────────────────────── */
  /* Focus mode: while a group or a game is running the shell hides its top
     bar and tab bar, and this bar becomes the only chrome on screen —
     ✕ · progress · step counter · music. The step counter is the stage
     ("1/7"); the bar itself is the overall progress of the whole group, so it
     never resets between stages. Item-level progress stays in the stage head. */
  function focusBar({ pos, total, pct = 0, closeAct, closeLabel, stars, marks }) {
    const p = pref()
    const bgmTitle = SHELL?.bgmTitle() ?? t(p.bgm ? 'shell.bgm.mute' : 'shell.bgm.play', { name: bgmName(p.bgmTrack) })
    const clamped = Math.max(0, Math.min(100, Math.round(pct)))
    return `<div class="focus-bar">
      <button class="focus-btn" data-act="${closeAct}" aria-label="${esc(closeLabel)}" title="${esc(closeLabel)}">${FI.icon('close')}</button>
      ${marks ?? `<div class="focus-progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${clamped}" aria-label="${esc(t('focus.progress'))}"><i style="width:${clamped}%"></i></div>`}
      <span class="focus-count">${pos}/${total}</span>
      <button class="focus-btn${p.bgm ? ' on' : ''}" data-act="focus-bgm" aria-pressed="${p.bgm === true}" aria-label="${esc(bgmTitle)}" title="${esc(bgmTitle)}">${FI.icon(p.bgm ? 'music' : 'musicOff')}</button>
      ${stars == null ? '' : `<span class="focus-stars"><span class="sr-only">${th('stars.label')} </span>${starSvg()}<b>${stars}</b></span>`}
    </div>`
  }

  /** Stage index, stage count and overall percentage for the focus bar. */
  function learnProgress() {
    if (session.quick) {
      const total = session.itemIds.length
      const pos = Math.min(total, session.quick.index + 1)
      const completed = session.quick.index + Number(Boolean(session.round?.feedback?.correct))
      return { pos, total, pct: completed * 100 / total }
    }
    const flow = session.pipeline.filter((m) => m !== 'complete')
    const steps = Math.max(flow.length, 1)
    const idx = Math.min(Math.max(session.pipelineIndex, 0), steps - 1)
    if (session.phase === 'complete') return { pos: steps, total: steps, pct: 100 }
    const r = session.round
    let within = 0
    // The item on screen counts as started, so the bar is never empty while
    // the learner is looking at the first question of the first stage.
    if (session.phase === 'result') within = 1
    else if (session.phase === 'memorize') {
      const total = r?.scopeIds?.length || session.scopeIds.length || 1
      within = ((r?.index ?? 0) + 1) / total
    } else if (session.phase === 'match') {
      const total = r?.scopeIds?.length || 1
      within = (r?.matched?.length ?? 0) / total
    } else {
      const total = r?.questions?.length || session.scopeIds.length || 1
      within = ((r?.index ?? 0) + 1) / total
    }
    const pct = ((idx + Math.min(Math.max(within, 0), 1)) / steps) * 100
    return { pos: idx + 1, total: steps, pct }
  }

  /** The old header card shrinks to one muted line above the stage, so the
      group is still identifiable without spending a card on it. */
  function learnContext(g) {
    const retry = !session.quick && session.round?.isRetry && session.phase !== 'result'
      ? `<span class="pill amber">${th('head.retryBadge', { n: (session.corrections[session.phase]?.attempts ?? 0) + 1 })}</span>` : ''
    const title = session.quick ? t(session.quick.retry ? 'quick.try' : 'quick.title') : session.review ? groupTitle(g) : `${g.id} · ${groupCaption(g)}`
    return `<p class="focus-ctx"><span>${esc(g.level)} · ${esc(kindName(g.kind))}</span><b>${esc(title)}</b>${retry}</p>`
  }

  /** Games count rounds, not stages: the bar shows the current round and the
      share of rounds already finished. */
  function gameProgress(s) {
    const total = Math.max(gameTotal(s), 1)
    const done = s.answers.length
    const again = s.game === 'flashcard'
    const segments = Array.from({ length: total }, (_, i) => {
      const item = s.answers[i]
      const pending = i === done && !s.feedback ? 'current' : ''
      const cls = !item ? pending : item.correct ? 'hit' : again ? 'again' : 'miss'
      const icon = item ? FI.icon(item.correct ? 'check' : again ? 'refresh' : 'close') : ''
      return `<span class="${cls}">${icon}</span>`
    }).join('')
    return {
      pos: s.result ? total : Math.min((s.game === 'memory' ? done : s.index) + 1, total),
      total,
      marks: `<div class="game-marks" role="progressbar" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${done}"
        aria-label="${th('game.marks', { n: done, total })}">${segments}</div>`,
    }
  }

  // Kotus indexes model words, independently of the six learner verb groups.
  const modelWords = ('– valo palvelu valtio laatikko risti paperi ovi nalle kala koira omena kulkija katiska solakka korkea vanhempi vapaa maa suo ' +
    'filee rosé parfait tiili uni toimi pieni käsi kynsi lapsi veitsi kaksi sisar kytkin onneton lämmin sisin vasen nainen vastaus kalleus ' +
    'vieras mies ohut kevät kahdeksas tuhat kuollut hame askel isoäiti nuoripari sanoa muistaa huutaa soutaa kaivaa saartaa laskea tuntea ' +
    'lähteä sallia voida saada juoda käydä rohkaista tulla tupakoida valita juosta nähdä vanheta salata katketa selvitä taitaa kumajaa kaikaa').split(' ')

  function wordGrammar(item) {
    const { verb, nominal, lemma } = item
    const field = (key, value) => value && value !== '—'
      ? `<div><span>${th('mem.' + key)}</span><b>${esc(value)}</b></div>` : ''
    const section = (key, body) => `<details class="more"><summary>${FI.icon('right')}${th('mem.' + key)}</summary>${body}</details>`
    const type = (verb || nominal).kotusType
    const pattern = modelWords[type] ? `<dt>${th(verb ? 'mem.conjugation' : 'mem.declClass')}</dt>
      <dd><details class="type-help"><summary>${th('mem.pattern', { word: modelWords[type], n: type })} ${FI.icon('info')}</summary>
      <p>${th('mem.typeHint')}</p></details></dd>` : ''
    if (verb) {
      if (lemma === 'ei') return section('negative', `<p lang="fi">en · et · ei · emme · ette · eivät</p><p>${th('mem.negativeHelp')}</p>`)
      // Match the displayed person to the sense taught on this card.
      // For example, "kannatan" means "I support", not "it is worth".
      const weather = { sataa: 'sataa', tuulla: 'tuulee' }[lemma]
      const third = weather || { täytyä:'täytyy', kannattaa:'kannattaa', tapahtua:'tapahtuu', sattua:'sattuu' }[lemma]
      return section('verbDetails', `<div class="vrow">
        ${field('present1sg', verb.present1sg)}${field('present3sg', third)}
        ${field('past3sg', verb.past3sg)}${field('nutParticiple', verb.nutParticiple)}
        ${field('infEnding', verb.infinitiveEnding)}${field('presentStem', verb.presentStem)}
      </div>${weather ? `<p>${th('mem.weather')}</p>` : ''}
      ${pattern ? `<dl class="kv">${pattern}</dl>` : ''}`)
    }
    if (['kenen', 'monta', 'joka'].includes(lemma)) return section('fixed', `<p>${th('mem.' + lemma)}</p>`)
    const forms = nominal.caseForms.filter(f => f.form !== '—')
    if (forms.length < 2) return ''
    const { singular, plural } = item.number
    const { stems, harmony, gradation } = nominal
    const stem = stems.strong === stems.weak ? field('oneStem', stems.strong)
      : field('stemStrong', stems.strong) + field('stemWeak', stems.weak)
    const suffix = forms.some(f => f.suffix !== '—')
    return section('nominalDetails', `<dl class="kv">
      ${singular !== '—' ? `<dt>${th('mem.singular')}</dt><dd lang="fi">${esc(singular)}</dd>` : ''}
      ${plural !== '—' ? `<dt>${th('mem.plural')}</dt><dd lang="fi">${esc(plural)}</dd>` : ''}
      ${pattern}</dl>
      ${stem ? `<div class="vrow">${stem}${field('grade', gradation?.replace('~', ' ↔ '))}
        ${field('harmony', t('mem.harmony.' + harmony))}</div>` : ''}
      ${singular === '—' ? `<p>${th('mem.pluralCases')}</p>` : ''}
      <table class="cases"><tr><th>${th('mem.table.case')}</th><th>${th('mem.table.form')}</th>${suffix ? `<th>${th('mem.table.suffix')}</th>` : ''}</tr>
      ${forms.map(f => `<tr><td>${esc(FI.caseText(f, uiLang()))}</td><td class="f" lang="fi">${esc(f.form)}</td>${suffix ? `<td class="f">${esc(f.suffix)}</td>` : ''}</tr>`).join('')}
      </table>`)
  }

  function relatedWords(item) {
    const links = window.FI_DATA.wordLinks?.[item.id]
    if (!links?.length) return ''
    return `<details class="more word-links"><summary>${FI.icon('right')}${th('mem.links')} · ${links.length}</summary>
      ${links.map(({ id, kind }) => {
        const word = maps.words.get(id)
        const { zh, en } = word.senses[0]
        const comparison = kind === 'pattern'
          ? [item, word].map(w => w.lemma + ' → ' + (w.verb?.present1sg ?? w.nominal.caseForms.find(f => f.case === 'gen').form))
          : []
        return `<div class="word-link">
          <details><summary><span>${th(kind === 'pattern' ? 'mem.similar' : 'mem.' + kind)}</span>
            <b lang="fi">${esc(word.lemma)}</b>${FI.icon('right')}</summary>
            ${comparison.map(text => `<div class="fi" lang="fi">${esc(text)}</div>`).join('')}
            ${exampleBlock(word.example)}</details>
          ${speechButton(word.lemma, word.audio?.path, 'audio.word')}
          <div class="linked-meaning">${meaningInline(zh, en)}</div>
        </div>`
      }).join('')}</details>`
  }

  function wordUsage(item) {
    const note = FI.usage(item.lemma)
    if (!note) return ''
    const zh = uiLang() === 'zh'
    const phrase = fi => `<div class="usage-fi"><b lang="fi">${esc(fi)}</b>${speechButton(fi, null, 'audio.example')}</div>`
    return `<details class="more usage-note"><summary>${FI.icon('right')}${zh ? '搭配与口语' : 'Phrases and spoken Finnish'}</summary>
      <p>${esc(note.tip[zh ? 0 : 1])}</p>
      ${note.terms.map(([fi,cn,en])=>`<div class="usage-row">${phrase(fi)}<span>${meaningInline(cn,en)}</span></div>`).join('')}
      <div class="usage-pair"><small>${zh ? '书面语' : 'Standard'}</small>${phrase(note.formal)}
      <small>${zh ? '口语示例' : 'Spoken example'}</small>${phrase(note.spoken)}
      ${meaningLines(...note.meaning)}</div></details>`
  }

  function memorizeWord(item) {
    const s = item.senses[0]
    const verbBadge = item.verb?.verbType
      ? `<span class="badge amber">${th('mem.verbType', { n: item.verb.verbType, irr: item.verb.irregular ? t('mem.irregular') : '' })}</span>` : ''
    return `<div class="mem">
      ${picture(s.image, item.id, 'mem-pic')}
      <div>
        <p class="lemma">${esc(item.lemma)}</p>
        <p class="ipa">${esc(item.ipa)}${speechButton(item.lemma, item.audio?.path, 'audio.word')}</p>
        <div class="badges"><span class="badge blue">${esc(item.cefr)}</span><span class="badge">${esc(FI.posText(item, uiLang()))}</span>${verbBadge}</div>
        <div class="gloss-box">${meaningLines(s.zh, s.en)}</div>
        ${exampleBlock(item.example)}
        ${wordUsage(item)}
        ${wordGrammar(item)}
        ${relatedWords(item)}
      </div>
    </div>`
  }

  function memorizeSentence(item) {
    return `<div class="cloze-q" style="text-align:left">
        <div class="fi" style="font-size:26px">${esc(item.fiText)} ${speechButton(item.fiText, item.audio?.path, 'audio.sentence')}</div>
        ${meaningLines(item.zhText, item.enText)}
      </div>
      <div class="badges"><span class="badge blue">${esc(item.cefr)}</span>${item.grammarPoints.map((c) => `<span class="badge amber">${esc(FI.caseName(c, uiLang()))}</span>`).join('')}</div>
      <p class="tip" style="margin:12px 0 6px">${th('mem.sentence.gloss')}</p>
      <div class="chips">${item.gloss.map((g) => `<span class="chip fi">${esc(g.token)}${g.caseForm ? ` · ${esc(g.caseForm)}` : ''}</span>`).join('')}</div>`
  }

  /* ── stage header + on-demand mode guide ───────────────────────
     The learning view keeps only the task on screen. Everything that
     explains the mode (goal, controls, scoring, design rules, data notes)
     lives behind a quiet ⓘ that sits right next to the title. */
  const INFO_MODES = ['memorize', 'choice', 'listen', 'findImage', 'match', 'cloze', 'dictation']
  function infoButton(mode) {
    const label = th('info.aria', { mode: th(`info.title.${mode}`) })
    return `<button class="info-btn" data-act="info" data-mode="${mode}" aria-label="${label}" title="${label}">${FI.icon('info')}</button>`
  }
  function stageHead(title, mode, pills = '') {
    if (session?.quick) { pills = ''; mode = null }
    return `<div class="stage-head"><h3 id="stage-heading" tabindex="-1">${title}</h3>${mode ? infoButton(mode) : ''}<span class="spacer"></span>${pills}</div>`
  }
  function showInfo(mode) {
    if (!INFO_MODES.includes(mode)) return
    const rows = ['goal', 'how', 'score', 'rule'].map((k) => th(`info.${mode}.${k}`))
    const data = mode === 'memorize' ? `<p class="info-note">${th('info.memorize.data')}</p>` : ''
    showModal(`<div class="info-sheet">
      <div class="info-head"><h3>${th(`info.title.${mode}`)}</h3><button class="info-close" data-modal="cancel" aria-label="${th('common.close')}">${FI.icon('close')}</button></div>
      <ul class="info-list">${rows.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>
      ${data}
      <div class="actions"><button class="btn primary" data-modal="cancel">${th('info.close')}</button></div>
    </div>`, 'info-modal')
  }

  function answerMarker(state) {
    if (!state) return ''
    const correct = state !== 'incorrect'
    return `<span class="answer-marker ${correct ? 'is-correct' : 'is-incorrect'}" aria-hidden="true">${FI.icon(correct ? 'check' : 'close')}</span><span class="sr-only">${th(`answer.${state}`)}</span>`
  }

  function renderMemorize(g) {
    const r = session.round
    const index = r?.index ?? 0
    const scope = r?.scopeIds ?? session.scopeIds
    const item = source(session.kind).get(scope[index])
    const body = ui.transition
      ? `<div style="text-align:center;padding:36px 0"><div class="pill teal">${th('mem.transition.title')}</div><h3 style="margin:14px 0 4px">${th('mem.transition.heading', { mode: nextModeLabel() })}</h3><p class="tip">${th(session.kind === 'word' ? 'round.words' : 'round.lines', { n: scope.length })}</p></div>`
      : session.kind === 'word' ? memorizeWord(item) : memorizeSentence(item)
    return `<div class="stage memorize-stage">
      ${stageHead(th('mem.title'), 'memorize', `<span class="pill">${index + 1} / ${scope.length}</span>`)}
      ${body}
      <div class="stage-foot mem-actions">
        <button class="btn sm" data-act="mem-prev" ${index === 0 || ui.transition ? 'disabled' : ''}>${FI.icon('arrowLeft')}${th('mem.prev')}</button>
        <span class="spacer"></span>
        <button class="btn primary" data-act="mem-next" ${ui.transition ? 'disabled' : ''}>${index < scope.length - 1 ? th('mem.next') : th('mem.finish', { mode: modeShort(session.pipeline[1] ?? 'complete') })}${FI.icon('arrowRight')}</button>
      </div>
    </div>`
  }

  function renderChoice(g) {
    const r = session.round
    const q = r.questions[r.index]
    const fb = r.feedback
    const opts = q.options.map((o, i) => {
      let cls = 'opt'
      let answerState = ''
      if (fb) {
        if (i === fb.idx) {
          cls += fb.correct ? ' correct' : ' wrong'
          answerState = fb.correct ? 'correct' : 'incorrect'
        } else if (!fb.correct && i === fb.correctIdx) {
          cls += ' reveal'
          answerState = 'answer'
        }
      }
      return `<button class="${cls}" data-act="pick" data-idx="${i}" ${fb ? 'disabled' : ''}><span class="num">${i + 1}</span> ${esc(o.label)}${answerMarker(answerState)}</button>`
    }).join('')
    return `<div class="stage">
      ${stageHead(esc(modeLabel('choice')), 'choice', `<span class="pill">${r.index + 1} / ${r.questions.length}</span>`)}
      <div class="quiz-prompt">
        ${session.quick ? '' : picture(q.image, q.itemId, 'quiz-pic')}
        ${meaningLines(q.promptZh, q.promptEn)}
      </div>
      <div class="opts">${opts}</div>
    </div>`
  }

  function findPrompt(q, feedback) {
    const cue = FI.visualCue(maps.words.get(q.itemId))
    const gloss = meaningLines(q.promptZh, q.promptEn)
    if (!cue) return gloss
    // A native disclosure works with keyboard and screen readers without
    // touching answer state, timers, attempt counts or reward calculations.
    let clue
    if (cue.kind === 'art') clue = `<img alt="" class="cue-art" src="${esc(cue.path)}">`
    if (cue.kind === 'context') clue = `<span lang="fi" class="cue-line">${esc(cue.line)}</span>`
    if (cue.kind === 'position') clue = `<svg class="cue-art" viewBox="0 0 120 100" aria-hidden="true">
      <rect x="36" y="30" width="48" height="40" rx="7" fill="#8bb8eb" fill-opacity=".25" stroke="#4682bb" stroke-width="3"/>
      <circle cx="${cue.point[0]}" cy="${cue.point[1]}" r="10" fill="#e67823" stroke="#fff" stroke-width="2"/></svg>`
    if (cue.kind === 'frequency') clue = `<div class="cue-dots" aria-hidden="true">${Array.from({length:5}, (_,i) =>
      `<i class="${i < cue.count ? 'on' : ''}"></i>`).join('')}</div>`
    return `${clue}<details class="cue-hint" ${feedback || cue.kind==='context' ? 'open' : ''}>
      <summary>${th('find.hint')}</summary>${gloss}</details>`
  }

  function renderSelectWithImages(g, mode) {
    const r = session.round
    const q = r.questions[r.index]
    const fb = r.feedback
    const isListen = mode === 'listen'
    const isFind = mode === 'findImage'
    const cards = q.options.map((o, i) => {
      let cls = 'optcard'
      let answerState = ''
      if (fb) {
        if (i === fb.idx) {
          cls += fb.correct ? ' correct' : ' wrong'
          answerState = fb.correct ? 'correct' : 'incorrect'
        } else if (!fb.correct && i === fb.correctIdx) {
          cls += ' reveal'
          answerState = 'answer'
        }
      }
      // Listen: picture + meaning, never the Finnish word. Showing the word
      // would let learners match sound→spelling without understanding it.
      // Find-image: the prompt holds ONE meaning and no picture; the four
      // options are plain words. Only a correctly picked card turns over to
      // reveal the target illustration, so pictures never give the answer away.
      //
      // Only ONE face exists in the DOM. The old two-sided card kept both
      // faces absolutely positioned and relied on backface-visibility +
      // preserve-3d; mobile WebKit (iOS Safari, in-app WebViews) swallows
      // taps on those overlay children and can shrink an abspos flex face
      // to one glyph per line. A single normal-flow face has a definite
      // width, always shows the picture, and never intercepts the button's
      // own click. Both faces share one 1:1 square box on desktop and phones,
      // so the WebP art fills it and flipping never changes the card's shape.
      // WebKit additionally keeps an anonymous flex box inside <button> and
      // inherits align-items:center
      // from .optcard; the find-image rule resets it to stretch so the face
      // fills the whole column instead of shrink-wrapping to the word.
      // See .optcards.find-image .optcard in styles.css.
      const flipped = isFind && Boolean(fb?.correct) && i === fb.idx
      if (flipped) cls += ' flipped'
      const front = `<span class="flip-face flip-front"><span class="num">${i + 1}</span><span class="optcard-label fi">${esc(o.label)}</span></span>`
      const back = `<span class="flip-face flip-back">${picture(q.image, q.itemId, 'optcard-pic')}<span class="flip-word fi">${esc(o.label)}</span></span>`
      const body = isListen
        ? `${picture(o.image, o.id, 'optcard-pic')}${meaningOption(o.zh, o.en)}`
        : `<span class="flip-inner">${flipped ? back : front}</span>`
      return `<button class="${cls}" data-act="pick" data-idx="${i}" ${fb ? 'disabled' : ''}>
        ${isListen ? `<span class="num">${i + 1}</span>` : ''}${body}
        ${answerMarker(answerState)}
      </button>`
    }).join('')
    const prompt = isListen
      ? `<div class="listen-hero">
          <div class="audio-big">${FI.icon('headphones')}</div>
          ${speedButtons(q)}
        </div>`
      : `<div class="quiz-prompt find-prompt">
          ${findPrompt(q, fb)}
        </div>`
    return `<div class="stage">
      ${stageHead(esc(modeLabel(mode)), mode, `<span class="pill">${r.index + 1} / ${r.questions.length}</span>`)}
      ${prompt}
      <div class="optcards ${isListen ? 'with-meaning' : 'find-image'}">${cards}</div>
    </div>`
  }

  function renderMatch(g) {
    const r = session.round
    const p = r.pairs
    const labels = FI.matchLabels(p, pref().meaningLang)
    const alive = (side) => p[side].filter((x) => !r.matched.includes(x.id))
    const tile = (side, x) => {
      const selected = r.selected?.side === side && r.selected?.id === x.id
      const flashed = (r.flash?.side === side && r.flash?.id === x.id) ||
        (r.flash?.firstSide === side && r.flash?.firstId === x.id)
      const cls = `mtile ${selected ? 'selected' : ''} ${flashed ? 'wrong' : ''} ${side === 'left' ? 'fi' : ''}`
      const label = side === 'right' ? labels.get(x.id) : x.label
      return `<button class="${cls}" data-act="match-${side}" data-id="${esc(x.id)}" aria-pressed="${selected}">${esc(label)}</button>`
    }
    const done = r.matched.length === r.scopeIds.length
    return `<div class="stage">
      ${stageHead(esc(modeLabel('match')), 'match', `<span class="pill">${th('match.pill', { done: r.matched.length, total: r.scopeIds.length })}</span>`)}
        <div class="match-board">
        <div class="match-row">${alive('left').map((x) => tile('left', x)).join('') || `<span class="tip">${th('match.allMatched')}</span>`}</div>
      <div class="match-row">${alive('right').map((x) => tile('right', x)).join('') || `<span class="tip">${th('match.allMatched')}</span>`}</div>
      </div>
      ${r.mismatches.length ? `<p class="tip" style="margin-top:12px;color:var(--no-text)">${th('match.mismatch', { n: r.mismatches.length / 2 })}</p>` : ''}
      ${done ? `<div class="feedback ok">${FI.icon('check')}${th('match.done')}</div>` : ''}
    </div>`
  }

  /* Cloze and dictation share the underline-slot renderer. Cloze shows the
     illustration alongside the meaning; dictation hides the meaning. On a
     wrong answer the correct letters are shown in place, inside the same
     red slots — no separate status label is printed below. */
  function sentenceGoal(q, answered) {
    if (!q.target) return ''
    return `<div class="sentence-goal"><span class="pill teal">${th('target.' + q.target.skill)}</span>
      ${answered ? `<span role="status">${esc(q.target[uiLang()])}</span>` : ''}</div>`
  }

  function renderLetters(g, mode) {
    const r = session.round
    const q = r.questions[r.index]
    const fb = r.feedback
    const isDictation = mode === 'dictation'
    const cursor = fb ? -1 : activeSlot(q, r)
    const pending = !fb && isDictation && cursor < 0
    const slots = q.letters.map((ch, i) => {
      const fixed = q.reveal[i] || r.hintRevealed.includes(i)
      if (fixed) return `<span class="slot fixed" aria-label="${th('letters.aria.given')}">${esc(ch)}</span>`
      const shown = fb && !fb.correct ? q.letters[i] : (r.slots[i] ?? '')
      // The active blank is marked with a CSS cursor so a tapped letter can
      // advance it without focusing an <input> (which pops the mobile IME).
      const accent = fb?.near && FI.strictAnswer(shown) !== FI.strictAnswer(ch)
      const cls = fb ? (accent ? 'near' : fb.correct ? 'ok' : 'no') : i === cursor ? 'cursor' : ''
      // Read-only + inputmode=none: phones never open the soft keyboard, so
      // the 12-letter board stays visible and dictation audio is not cancelled.
      // Physical keyboards are handled globally (see the keydown listener).
      return `<input class="slot ${cls}" data-slot="${i}" maxlength="1" value="${esc(shown)}" aria-label="${th('letters.aria.slot', { n: i + 1 })}" autocomplete="off" autocapitalize="off" spellcheck="false" readonly inputmode="none" ${fb ? 'disabled' : ''}>`
    }).join('')
    const audio = isDictation ? speedButtons(q) : ''
    const clozePrompt = `<div class="cloze-q cloze-with-pic">
        ${picture(q.image, q.itemId, 'cloze-pic')}
        ${meaningLines(q.promptZh, q.promptEn)}
        ${q.fiLine ? `<div class="fi">${esc(q.fiLine).replace('______', '<span class="blank">______</span>')}</div>` : ''}
      </div>`
    const prompt = isDictation
      ? `<div class="dictation-prompt">
          ${session.quick ? '' : picture(q.image, q.itemId, 'quiz-pic')}
          ${audio}
        </div>`
      : clozePrompt
    const peeking = !fb && peek && peek.itemId === q.itemId
    return `<div class="stage">
      ${stageHead(esc(modeLabel(mode)), mode, `<span class="pill">${r.index + 1} / ${r.questions.length}</span>`)}
      ${sentenceGoal(q, fb)}
      <div class="spelling-grid">
        ${prompt}
        <div class="spelling-input">
          ${peeking ? `<div class="peek" role="status">${esc(peek.answer)}</div>` : ''}
          <div class="slots" id="slots">${slots}</div>
          ${fb?.near ? `<div class="accent-note"><strong>${th('letters.near')}</strong>
            ${spellingComparison(fb.val, q.answer)}</div>` : `<div class="letter-keyboard-wrap">
            <div class="letter-keyboard" role="group" aria-label="${th('letters.keyboard.aria')}">
              ${letterPool(q, mode, r).map((c) => `<button class="btn letter-key" data-act="slot-letter" data-letter="${esc(c)}" aria-label="${th('letters.aria.pick', { ch: c })}">${esc(c)}</button>`).join('')}
            </div>
          </div>`}
          <div class="answer-row">
            ${fb?.near ? '' : `<button class="btn" data-act="hint" ${fb || pending || peeking ? 'disabled' : ''}>${th(session.quick ? 'quick.help' : 'letters.hint')}</button>`}
            <span class="spacer"></span>
            ${pending ? `<button class="btn slot-submit" data-act="submit" style="--wait:${DELAY.touchCorrection}ms">${th('letters.submit')}</button>` : ''}
            ${fb ? `<button class="btn primary" data-act="next">${th('letters.next')}${FI.icon('arrowRight')}</button>`
              : `<button class="btn slot-delete" data-act="slot-delete" ${backspaceSlot(q, r) < 0 ? 'disabled' : ''}>${FI.icon('backspace')}${th('letters.delete')}</button>`}
          </div>
        </div>
      </div>
    </div>`
  }

  function resultExtraText(r) {
    let text = ''
    if (r.extraKey === 'result.mismatch') text = t('result.mismatch', { n: r.extraCount })
    else if (r.extraKey === 'result.hinted' || r.extraKey === 'result.near') text = t(r.extraKey, { n: r.extraCount })
    else if (r.extra) text = r.extra // legacy paused session
    return text ? th('result.scoreExtra', { text }) : ''
  }

  // Slots preserve positions, including letters revealed by the prompt.
  // A sentence cloze asks for one inflected token, not the whole sentence.
  function spellingComparison(typed, answer) {
    if (!typed || !answer) return ''
    const fold = text => Array.from(text.normalize('NFC').toLocaleLowerCase('fi'))
    const a = fold(typed), b = fold(answer)
    const diff = (text, left, right) => Array.from(text.normalize('NFC'), (ch, i) =>
      left[i] === right[i] ? esc(ch) : `<mark>${esc(ch)}</mark>`).join('')
    const i = b.findIndex((ch, i) => a[i] !== ch)
    let tip = ''
    if (i >= 0 && FI.normalizeAnswer(a[i]) === FI.normalizeAnswer(b[i])) {
      tip = th('round.accent', { from: a[i], to: b[i] })
    } else if (i >= 0 && (b[i] === b[i-1] || b[i] === b[i+1])) {
      tip = th('round.double', { pair: b[i].repeat(2) })
    }
    return `<div class="spelling-check">
      <span>${th('round.typed')}</span><b class="fi">${diff(typed, a, b)}</b>
      <span>${th('round.correct')}</span><b class="fi">${diff(answer, b, a)}</b>
      ${tip ? `<small>${tip}</small>` : ''}</div>`
  }

  function correctionCard(id, result) {
    const kind = session.kind
    const item = source(kind).get(id)
    if (!item) return ''
    const r = session.round
    const answer = r.answers.find(a => a.itemId === id)
    const q = r.questions?.find(q => q.itemId === id)
    const wrong = result.wrongIds.includes(id)
    const m = FI.itemMeaning(item, kind)
    const label = FI.itemLabel(item, kind)
    const path = FI.itemAudio(item)
    const art = r.mode === 'findImage' ? picture(FI.itemImage(item, kind), id, 'correction-pic', '') : ''
    const slow = ['listen','dictation'].includes(r.mode)
      ? `<button class="btn sm" data-act="speak" data-speed="slow" data-text="${esc(label)}" data-audio="${esc(path ?? '')}">${FI.icon('speaker')}${th('audio.slow', { rate: FI.SPEECH_RATE.slow })}</button>` : ''
    let comparison = ''
    if ((wrong || answer?.near) && LETTER_MODES.includes(r.mode)) comparison = spellingComparison(answer?.typed, q?.answer)
    if (wrong && (answer?.chosenId || r.mode === 'match')) {
      const i = (r.mismatches ?? []).findIndex((x, i) => i % 2 === 0 && x === id)
      const other = source(kind).get(i >= 0 ? r.mismatches[i + 1] : answer?.chosenId)
      if (other) {
        const otherMeaning = FI.itemMeaning(other, kind)
        comparison = `<div class="mixup">${th(r.mode === 'match' ? 'round.pair' : 'round.chosen')}
          <b class="fi">${esc(FI.itemLabel(other, kind))}</b> · ${meaningInline(otherMeaning.zh, otherMeaning.en)}</div>`
      }
    }
    return `<li class="correction${answer?.near ? ' accent-note' : ''}">${art}<div class="correction-copy">
      <small>${th(answer?.near ? 'letters.near' : wrong ? 'result.wrongTag' : 'result.hintTag')}</small>
      <strong class="fi">${esc(label)}</strong><span>${meaningInline(m.zh, m.en)}</span>
      </div><div class="correction-play">${speechButton(label, path, 'audio.' + kind)}${slow}</div>${comparison}</li>`
  }

  function firstScore(first) {
    if (first.percent == null) return '—'
    const ratio = first.total && first.correct != null ? `${first.correct} / ${first.total} · ` : ''
    return esc(`${ratio}${first.percent}%`)
  }

  function renderResult() {
    const r = session.lastResult
    if (!r) return '<div class="stage"></div>'
    const first = session.results[r.mode] ?? {}
    const c = session.corrections[r.mode] ?? { attempts: 0, corrected: [] }
    const retry = session.round.isRetry
    const count = r.retryIds.length
    const primaryRetry = count > 0 && c.attempts < 3
    const companion = count === 1 && SELECT_MODES.includes(r.mode) && session.itemIds.length > 1
    const last = session.pipeline[session.pipelineIndex + 1] === 'complete'
    const nextKey = last ? (count ? 'round.later' : session.review ? 'round.endReview' : 'round.finish')
      : count ? 'round.defer' : 'round.next'
    const retryButton = count ? `<button class="btn${primaryRetry ? ' primary' : ''}" data-act="result-retry">
      ${FI.icon('refresh')}${th(session.kind === 'word' ? 'round.practice' : 'round.sentences', { n: count })}</button>` : ''
    const proceed = `<button class="btn${primaryRetry ? ' ghost' : ' primary'}" data-act="result-continue">
      ${th(nextKey, { mode: nextModeLabel() })}${FI.icon('arrowRight')}</button>`
    const status = count ? th('result.needWork', { n: count }) : !retry ? th('result.perfect')
      : th(first.wrongIds?.length || first.nearIds?.length ? 'round.correctedAll' : 'round.unassisted')
    const score = firstScore(first)
    return `<div class="stage outcome">
      ${stageHead(th('result.title', { mode: modeLabel(r.mode) }), null, `<span class="pill ${count ? 'amber' : 'teal'}">${status}</span>`)}
      <div class="round-summary">
        <div class="first-score"><small>${th('round.first')}</small><strong>${score}</strong>
          ${first?.extraCount ? `<small>${th(first.extraKey, { n: first.extraCount })}</small>` : ''}</div>
        ${stageReward(r)}
      </div>
      ${retry ? `<p class="retry-summary">${FI.icon('check')}${th('round.latest')} ${r.correct} / ${r.total}${resultExtraText(r)}
        · ${th('round.fixed', { n: c.corrected.length })}</p>` : ''}
      ${count ? `<ul class="corrections">${r.retryIds.map(id => correctionCard(id, r)).join('')}</ul>` : ''}
      ${count && !primaryRetry ? `<p class="tip">${th('round.ease')}</p>` : ''}
      <div class="outcome-actions">
        ${companion ? `<small>${th('round.partner')}</small>` : ''}
        ${primaryRetry ? retryButton + proceed : proceed + retryButton}
      </div>
    </div>`
  }

  /* ── completed-group share card ─────────────────────────────── */
  async function openSharePreview(group = session) {
    const origin = session
    const originView = ui.view
    if (!FI.SharePreview) {
      const button = app.querySelector('[data-act="share-card"]')
      if (button) button.disabled = true
      try { await FI.Coach.loadSharing() }
      catch { toast(uiLang() === 'zh' ? '分享工具加载失败，请重试' : 'Could not load sharing. Try again.'); return }
      finally { if (button) button.disabled = false }
      if (origin !== session || (group === origin && !button?.isConnected) || originView !== ui.view) return
    }
    // Sentences have no cover of their own. Use a linked sense from the
    // sentence, never an unrelated illustration selected by group position.
    const bySense = new Map()
    if (group.kind !== 'word') {
      for (const word of maps.words.values()) {
        for (const sense of word.senses) {
          if (sense.image?.path) bySense.set(sense.id, { id: word.id, path: sense.image.path })
        }
      }
    }
    const items = (group.itemIds ?? []).map((id) => {
      const item = source(group.kind).get(id)
      if (!item) return null
      const meaning = FI.itemMeaning(item, group.kind)
      const illustration = group.kind === 'word'
        ? { id, path: item.senses[0]?.image?.path }
        : item.gloss?.map(token => bySense.get(token.senseId)).find(Boolean)
      return {
        imageId: illustration?.id, imageSrc: illustration?.path,
        imageSource: maps.words.get(illustration?.id)?.senses[0]?.image?.source,
        label: FI.itemLabel(item, group.kind),
        zh: meaning.zh, en: meaning.en,
      }
    }).filter(Boolean)
    const { current, chapters } = FI.Progress.journey(state)
    FI.SharePreview.open({
      lakeCard: pref().lakeCard && chapters >= 2,
      auroraCard: pref().auroraCard && FI.Progress.growth(state).current.level >= 3,
      groupId: group.groupId ?? group.id, kind: group.kind, date: today(), items,
      stop: current, scene: () => journey.sceneImage(current),
    }, { t, th, toast, showModal })
  }

  function recapItems(info) {
    const rows = session.itemIds.map(id => {
      const item = source(session.kind).get(id)
      const label = FI.itemLabel(item, session.kind)
      const meaning = FI.itemMeaning(item, session.kind)
      const pending = info.pending.includes(id)
      const fixed = info.corrected.includes(id)
      return `<li><div><b class="fi">${esc(label)}</b><span>${meaningInline(meaning.zh, meaning.en)}</span></div>
        ${pending || fixed ? `<small class="pill ${pending ? 'amber' : 'teal'}">${th(pending ? 'recap.need' : 'recap.fixed')}</small>` : ''}
        ${speechButton(label, FI.itemAudio(item), 'audio.' + session.kind)}</li>`
    }).join('')
    const title = session.review ? 'recap.reviewItems' : session.kind === 'word' ? 'recap.words' : 'recap.sentences'
    return `<section class="recap-items"><h4>${th(title)} · ${session.itemIds.length}</h4><ul>${rows}</ul></section>`
  }

  function recapScores(info) {
    if (!Object.keys(session.results).length) return ''
    const grid = Object.entries(session.results).map(([mode, first]) => {
      const attempts = session.corrections[mode]?.attempts
      return `<div><span>${attempts ? th('recap.mode', { mode: modeShort(mode), n: attempts }) : esc(modeShort(mode))}</span>
        <b>${firstScore(first)}</b>
        ${session.rewards?.[mode] ? `<small class="stage-reward">${starMeter(session.rewards[mode].score)}
          <span class="sr-only">${th('stars.stage', { n: session.rewards[mode].score })}</span></small>` : ''}</div>`
    }).join('')
    return `<details class="recap-scores"><summary>${th('recap.detail')}${info.accuracy == null ? '' : ` · ${info.accuracy}%`}</summary>
      <div class="complete-grid">${grid}</div></details>`
  }

  function nextReview() {
    // The queue also contains optional samples from skipped groups.
    return FI.Study.reviewBatch(mistakeEntries().filter(item => !item.earlier && !session.itemIds.includes(item.id)))
  }

  function recapActions(g, info, reached) {
    const next = session.review ? null : FI.Study.next(state, g.id)
    const pending = info.pending.length
    const finish = !pending && (session.review || !next || reached)
    const home = `<button class="btn ${finish ? 'primary' : 'ghost'}" data-act="complete-pause">${th(reached && !session.review ? 'recap.finished' : 'common.backToday')}</button>`
    const advance = next ? `<button class="btn${!pending && !finish ? ' primary' : ''}" data-act="complete-next" data-id="${esc(next.id)}" title="${esc(next.id)}">
      ${th(reached ? 'recap.more' : 'recap.next')}${FI.icon('arrowRight')}</button>` : ''
    const more = session.review && !pending && nextReview()
      ? `<button class="btn" data-act="review-more">${th('recap.moreReview')}</button>` : ''
    const practise = pending ? `<button class="btn primary" data-act="review-pending">${FI.icon('refresh')}${th('recap.review', { n: pending })}</button>` : ''
    return `<div class="outcome-actions">${practise}${finish ? home + advance : advance + home}${more}</div>`
  }

  function renderComplete(g) {
    const info = FI.Study.summary(session)
    const { current } = FI.Progress.journey(state)
    const days = FI.Store.todayGroups(state).length
    const log = session.achievements ?? {}
    const fresh = FI.Progress.badges(state).filter(b => b.earned && log.badges?.includes(b.id))
    const learned = session.levelCompleted ? esc(levelAchievement(session.levelCompleted)) : ''
    const prizes = `${learned ? `<p class="retry-summary">${FI.icon('trophy')}${learned}</p>` : ''}
      ${journey.arrival(FI.Progress.stops[log.stop], true)}${progress.unlock(fresh, true)}
      ${log.streak ? milestoneBadge(log.streak) : ''}`.trim()
    const title = session.recap ? 'start.recapTitle' : session.review ? 'mistake.review.title' : 'complete.title'
    const hero = session.review
      ? `<p class="review-note">${session.recap ? th('start.reviewDone') : th('mistake.resultTip', { n: session.resolvedCount ?? 0 })}</p>`
      : `<div class="trip-poster${current.scene === 5 ? ' night' : ''}">${journey.landscape(current, 'recap')}
          <span class="trip-place"><small>${journey.label(current)} · ${current.name}</small><b lang="fi">Hienoa!</b>
          <span>${uiLang() === 'zh' ? current.zh : th('journey.title')}</span></span></div>
        <div class="recap-total">${groupReward()}${goalMeter(days)}</div>`
    const action = session.review
      ? `<span class="pill teal">${th(session.recap ? 'complete.pill' : 'mistake.review.pill')}</span>`
      : `<button class="btn share-open" data-act="share-card">${FI.icon('share')}${th('complete.share')}</button>`
    return `<div class="stage outcome group-outcome">
      ${stageHead(th(title), null, action)}
      ${hero}
      ${prizes ? `<section class="recap-prizes" aria-label="${th('recap.earned')}">${prizes}</section>` : ''}
      ${recapItems(info)}${recapScores(info)}
      ${recapActions(g, info, days >= pref().dailyGoal)}
    </div>`
  }

  function renderQuick(g) {
    const { first, retry, index } = session.quick
    const total = session.itemIds.length
    if (session.phase === 'complete') {
      const correct = first.filter(x => x.correct).length
      const fixed = first.filter(x => x.corrected).length
      const left = total - correct - fixed
      const log = session.achievements ?? {}
      const fresh = FI.Progress.badges(state).filter(b => log.badges?.includes(b.id))
      return `<section class="stage outcome quick-finish">
        ${stageHead(th('quick.done'), null)}
        <div class="quick-score"><strong>${correct} / ${total}</strong><span>${th('quick.first')}</span></div>
        <p>${th('quick.summary', { fixed, left })}</p>
        ${progress.unlock(fresh, true)}${journey.arrival(FI.Progress.stops[log.stop], true)}
        <ul class="quick-items">${first.map(x => `<li><b lang="fi">${esc(FI.itemLabel(source(g.kind).get(x.id), g.kind))}</b>
          <span class="pill ${x.correct || x.corrected ? 'teal' : 'amber'}">${th(x.correct ? 'quick.hit' : x.corrected ? 'quick.fixed' : 'quick.pending')}</span></li>`).join('')}</ul>
        <div class="outcome-actions">
          ${nextReview() ? `<button class="btn primary" data-act="review-more">${th('quick.more')}</button>` : ''}
          <button class="btn" data-act="complete-pause">${th('common.backToday')}</button>
        </div></section>`
    }
    const mode = session.phase
    const q = session.round.questions[0]
    const fb = session.round.feedback
    if (fb) {
      const item = source(g.kind).get(q.itemId)
      const label = FI.itemLabel(item, g.kind)
      const m = FI.itemMeaning(item, g.kind)
      if (fb.correct) return `<div class="stage"><div class="feedback ok">${FI.icon('check')}${th(retry ? 'quick.fixed' : 'answer.correct')}</div>
        <h3 lang="fi">${esc(label)}</h3>${meaningLines(m.zh, m.en)}${sentenceGoal(q, true)}</div>`
      return `<div class="stage outcome quick-feedback">
        ${stageHead(th(fb.hintUsed ? 'quick.reveal' : retry ? 'quick.later' : 'quick.learn'), null)}
        <div class="quick-card"><strong lang="fi">${esc(label)}</strong>${meaningLines(m.zh, m.en)}
          ${sentenceGoal(q, true)}
          ${fb.typed ? spellingComparison(fb.typed, q.answer) : ''}
          ${speedButtons({ audioText: label, audioFile: FI.itemAudio(item) })}</div>
        ${g.kind === 'word' ? exampleBlock(item.example) : ''}
        <div class="outcome-actions">
          ${retry ? '' : `<button class="btn primary" data-act="quick-retry">${th('quick.try')}</button>`}
          <button class="btn" data-act="quick-next">${th(retry ? 'letters.next' : 'quick.skip')}</button>
        </div></div>`
    }
    const question = mode === 'choice' ? renderChoice(g) : mode === 'listen' ? renderSelectWithImages(g, mode) : renderLetters(g, mode)
    return `<div class="quick-question">${question}
      <div class="quick-options">
        ${LETTER_MODES.includes(mode) ? '' : `<button class="btn" data-act="hint">${th('quick.help')}</button>`}
        ${!index && !retry ? `<button class="btn ghost" data-act="quick-full">${th('quick.full')}</button>` : ''}
      </div></div>`
  }

  function renderLearn() {
    const g = currentGroup()
    if (!g) { goHome(t('toast.groupInvalid')); return }
    const p = session.phase
    let stage
    if (session.quick) stage = renderQuick(g)
    else if (p === 'memorize') stage = renderMemorize(g)
    else if (p === 'result') stage = renderResult()
    else if (p === 'complete') stage = renderComplete(g)
    else if (p === 'choice') stage = renderChoice(g)
    else if (p === 'listen' || p === 'findImage') stage = renderSelectWithImages(g, p)
    else if (p === 'match') stage = renderMatch(g)
    else if (LETTER_MODES.includes(p)) stage = renderLetters(g, p)
    else stage = renderComplete(g)
    const stars = session.review ? null : FI.Study.availableStars(state)
    app.innerHTML = `${focusBar({ ...learnProgress(), stars, closeAct: 'focus-close', closeLabel: t('focus.close') })}<div class="focus-wrap" data-practice="${esc(p)}"><div class="focus-col${p === 'complete' || p === 'result' ? ' outcome-col' : ''}">${learnContext(g)}${stage}</div></div>`
    // No automatic focus in letter modes: on a phone that opens the IME and
    // covers the letter keyboard. The active blank is marked by CSS instead.
    autoSpeak()
    autoPlayDictation()
  }

  /* Which tab owns a view. Practice and games are "focus" views: the shell
     hides the tab bar and the search box so a stray tap cannot leave a round. */
  const TAB_OF_VIEW = {
    today: 'today', mistakes: 'today', learn: 'today', groups: 'today',
    codex: 'codex', codexDetail: 'codex',
    articles: 'articles',
    games: 'games', gameplay: 'games',
    me: 'me', settings: 'me', report: 'me', courses: 'me',
  }
  const FOCUS_VIEWS = ['learn', 'gameplay']

  function captureFocus() {
    const active = document.activeElement
    if (!active || !app.contains(active) || active.matches('input[data-slot]')) return null
    if (active.id) return { id: active.id }
    const anchor = active.closest?.('[data-act], [data-slot]')
    if (!anchor) return null
    const keys = ['act', 'speed', 'track', 'text', 'id', 'idx', 'i', 'value', 'side', 'letter', 'slot', 'mode', 'key', 'level', 'kind', 'game', 'variant', 'preset']
    const data = Object.fromEntries(keys.filter((key) => anchor.dataset[key] != null)
      .map((key) => [key, anchor.dataset[key]]))
    return { data }
  }
  function focusPageHeading(view) {
    const target = view === 'learn' || view === 'gameplay'
      ? app.querySelector('#stage-heading') ?? app.querySelector('h1, h2, h3')
      : app.querySelector('h1, h2, h3')
    if (!target) return
    if (target.tabIndex < 0) target.tabIndex = -1
    target.focus({ preventScroll: true })
  }
  function restoreFocus(spec, view) {
    if (!spec) return
    let target = null
    if (spec.id) target = [...app.querySelectorAll('[id]')].find((node) => node.id === spec.id) ?? null
    else if (spec.data) {
      target = [...app.querySelectorAll('[data-act], [data-slot]')].find((node) =>
        Object.entries(spec.data).every(([key, value]) => node.dataset[key] === value)) ?? null
    }
    if (target && !target.disabled) target.focus({ preventScroll: true })
    else focusPageHeading(view)
  }

  function refreshPal() {
    app.querySelector('.sisupals')?.remove()
    FI.Pals?.mount(app, ui.view, uiLang())
    syncPal()
  }
  FI.PalWallet.settled(window.SisuPals?.localAdoption()?.care?.receipts)
  FI.PalAssistant = (body,sheet) => {
    const zh = uiLang()==='zh'
    const done = FI.Store.todayGroups(state)
    const reviews = mistakeEntries()
    const count = reviews.length
    // Offer the open word only on a study card. Never reveal the target
    // of a choice, listening or dictation question via the current-word chip.
    const round = ui.view==='learn' && session?.kind==='word' && session.phase==='memorize' && !ui.transition
      ? session.round : null
    const current = maps.words.get(round ? round.scopeIds[round.index] :
      ui.view==='codex' ? ui.codex.detailId : null)
    const tip = zh ? `今天完成了 ${done.length} 组，复习清单有 ${count} 项。`
      : `${done.length} groups finished today. ${count} items in your review list.`
    FI.Pals.assistant(body,sheet,{
      hasCurrent: !!current,
      // Build the form index only on first use, never on the PWA startup path.
      createTutor: () => FI.Coach.tutor({pack, zh, current, recommend() {
        const drill = FI.Study.weekDrill(state, reviews.filter(r=>r.kind==='word'))
        if (drill) {
          const words = drill.ids.map(id=>maps.words.get(id)?.lemma).filter(Boolean).join(', ')
          return zh ? '近七天答错过这些词，建议先练「'+modeLabel(drill.mode)+'」\n'+words :
            'From your mistakes this week, try '+modeLabel(drill.mode)+' first.\n'+words
        }
        if (count) return zh ? '复习清单有 '+count+' 项。先复习一小组，再继续新词。' :
          'You have '+count+' review items. Try one short review before new words.'
        return done.length ? (zh ? '今天已经完成学习组了。试着用刚学的词造一句话。' :
          'You finished a group today. Try a sentence with one of those words.') :
          (zh ? '先开始今日学习，听一遍例句，再试着跟读。' : 'Start today’s lesson. Listen to one example and repeat it.')
      }}),
      zh, tip, music:pref().bgm, themes:FI.themeOptions(state).map(id=>[id,themeName(id)]),
      run(key,value) {
        // Share the most recent completed group with the existing card
        // preview. No native share is initiated by a text command.
        const latest = groupById.get(FI.Store.todayGroups(state).at(-1))
        if (key==='share' && !latest) return zh ? '今天完成一组学习后，就可以分享学习卡了。' :
          'Finish a group today to share its card.'
        if (key==='study' && ui.view==='learn' && session?.phase!=='complete') {
          sheet.close()
          return
        }
        sheet.close()
        if (key==='share') return void openSharePreview(latest)
        if (key==='manage') return managePal()
        if (key==='music' || key==='theme') {
          setPref(key==='music' ? 'bgm' : 'theme',value)
          render()
          toast(key==='music' ? t(value ? 'toast.bgmOn' : 'toast.bgmOff') : themeName(value))
          return
        }
        // Going through normal navigation parks any active lesson and stops
        // the reader before a review or the next group is opened.
        navigate('today')
        if (key==='review') return openReviews('all',true)
        const group = todayTarget()?.group
        if (group) startGroup(group.id)
      },
    })
  }
  function managePal() {
    navigate('me')
    requestAnimationFrame(() => app.querySelector('.sisupals')?.scrollIntoView({block:'center'}))
  }
  function syncPal() {
    FI.PalDock?.sync({
      view:ui.view, phase:ui.view==='learn' ? session?.phase : null, lang:uiLang(),
      refresh:refreshPal,
      manage:managePal,
    })
  }
  window.addEventListener('storage', event => {
    if (event.key !== 'sisumind:pals:v1' && !event.key?.startsWith('sisumind:fi:') && event.key !== null) return
    FI.PalDock?.close()
    refreshPal()
  })

  function render() {
    const view = ui.view
    if (FI.Study.refreshSample(state, today())) persist()
    const focusSpec = captureFocus()
    const viewChanged = ui.renderedView !== null && ui.renderedView !== view
    // Entering practice starts at the top of the new single-page view. Without
    // this, a scroll position left in 我的 (or a long result page) carries over
    // and hides the group line under the sticky focus bar on phones.
    const wasFocus = document.body.classList.contains('shell-focus')
    if (view === 'today') renderToday()
    else if (view === 'groups') renderGroups()
    else if (view === 'games') renderGames()
    else if (view === 'gameplay') renderGameplay()
    else if (view === 'mistakes') renderMistakes()
    else if (view === 'codex') renderCodex()
    else if (view === 'codexDetail') renderCodexDetail()
    else if (view === 'articles') reader.paint()
    else if (view === 'me') renderMe()
    else if (view === 'settings') renderSettings()
    else if (view === 'report') app.innerHTML = `<div class="wrap profile-report">${profileHeading('week.title')}${weekPanel(state,ui.weekDay)}</div>`
    else if (view === 'courses') app.innerHTML = `<div class="wrap profile-report">${profileHeading('profile.course')}
      <section class="card"><div class="card-title"><h3>${th('me.progress.title')}</h3></div>${progressByLevel()}${stageLink()}</section>${progress.path(state)}</div>`
    else renderLearn()
    FI.Pals?.mount(app, view, uiLang())
    tagFinnish(app)
    syncVoice()
    SHELL?.setActive(TAB_OF_VIEW[view] ?? 'today')
    const focus = FOCUS_VIEWS.includes(view)
    SHELL?.setMode(focus ? 'focus' : 'browse')
    syncPal()
    const phase = view === 'learn' ? session.phase : null
    const card = phase === 'memorize' ? session.round.index : null
    if (focus && (!wasFocus || phase !== ui.renderedPhase || card !== ui.renderedCard)) window.scrollTo(0, 0)
    ui.renderedCard = card
    ui.renderedPhase = phase
    if (viewChanged) focusPageHeading(view)
    else restoreFocus(focusSpec, view)
    if (viewChanged && view === 'articles') reader.restore()
    if (viewChanged && (view === 'today' || view === 'games' || TAB_OF_VIEW[view] === 'me')) window.scrollTo(0, 0)
    ui.renderedView = view
  }

  /** Leave the current view for a tab. A practice round is paused, never
      dropped: the session stays in the store and Today offers Continue. */
  const profilePages = ['settings','report','courses']
  let profileScroll = 0
  function navigate(tab, fromHistory = false) {
    if (!SHELL?.TABS.includes(tab) && !['settings','report','courses'].includes(tab)) return
    const returning = tab === 'me' && profilePages.includes(ui.view)
    if (!fromHistory && ui.view === 'me' && profilePages.includes(tab)) {
      profileScroll = window.scrollY
      rememberPage('me', false, { profileScroll })
      rememberPage(tab, true, { parent: 'me' })
    }
    if (tab === 'codex' && ui.source && reader.isSource()) return returnToWord()
    leaveSource()
    if (!fromHistory && tab === 'codex' && ui.view !== 'codex') {
      if (ui.view === 'codexDetail' && ui.codex.history) return returnFromWord()
      rememberPage(SHELL.TABS.includes(ui.view) || ['report', 'settings', 'courses'].includes(ui.view)
        ? ui.view : TAB_OF_VIEW[ui.view] ?? 'today', false)
      rememberPage('codex', true)
    }
    if (ui.view === 'settings' && tab !== 'settings') FI.Bgm?.endPreview?.()
    if (ui.view === 'learn') pauseSession()
    gameSession = null
    ui.transition = false
    ui.codex.detailId = null
    ui.codex.pool = null
    ui.codex._spoken = null
    ui.view = tab
    if (tab === 'codex') window.scrollTo(0, 0)
    stopTimers()
    persist()
    render()
    if (returning) window.scrollTo(0, profileScroll)
  }

  /* ── import / export / modal ──────────────────────────────── */
  async function doExport() {
    // Check the exact serialized download using the same parser as Restore.
    // A generated file is not evidence the user kept it. Never mark a failed
    // validation or an intervening edit as backed up.
    const original = state
    const sequence = state.clientSeq
    const { text } = await FI.Store.buildExport(state)
    const parsed = FI.Store.parseImport(text)
    if (!parsed.ok || !await FI.Store.verifyChecksum(parsed.file)) {
      toast(uiLang() === 'zh' ? '备份校验失败，请重试' : 'Backup validation failed. Please retry.')
      return
    }
    const blob = new Blob([text], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `fi-progress-${ui.level}-${today().replace(/-/g, '')}.json`
    document.body.appendChild(a); a.click(); a.remove()
    if (state === original && sequence === state.clientSeq) {
      state.lastExportedAt = parsed.file.exportedAt
      persist()
    }
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    toast(t('toast.exported'))
    render()
  }
  // VisualViewport excludes a phone's on-screen keyboard. Keep this
  // adjustment scoped to editable dialogs; resizing the main page while
  // typing would move the underlying lesson and lose the reading position.
  function fitKeyboard() {
    const viewport = window.visualViewport
    const mask = modalRoot.querySelector('.modal-mask')
    if (!viewport || !mask) return
    const editing = mask.contains(document.activeElement) &&
      document.activeElement.matches('input:not([readonly]),textarea,[contenteditable]')
    const active = editing && viewport.scale === 1 && viewport.height < innerHeight - 80
    mask.classList.toggle('editing',active)
    if (active) {
      mask.style.setProperty('--keyboard-top',viewport.offsetTop+'px')
      mask.style.setProperty('--keyboard-height',viewport.height+'px')
      document.activeElement.scrollIntoView({block:'nearest',behavior:'instant'})
    }
  }
  window.visualViewport?.addEventListener('resize',fitKeyboard)
  modalRoot.addEventListener('focusin',fitKeyboard)
  modalRoot.addEventListener('focusout',() => requestAnimationFrame(fitKeyboard))

  function shortcuts() {
    const zh = uiLang()==='zh'
    const title = zh ? '键盘快捷键' : 'Keyboard shortcuts'
    const rows = [
      ['?', '显示快捷键','Show this guide'],
      ['← →','课文切换句子，图鉴切换词卡','Move between lines or dictionary cards'],
      ['Space','播放或暂停课文，翻转游戏卡片','Play or pause a reading, flip a game card'],
      ['1–4','在听音选图和词形游戏中选择答案','Choose an answer in sound-picture and form games'],
      ['Esc','关闭对话框或返回上一页','Close a dialog or go back'],
    ]
    showModal(`<div class="info-head"><h3>${title}</h3><button class="info-close" data-modal="cancel" aria-label="${th('common.close')}">${FI.icon('close')}</button></div>
      <dl class="shortcut-list">${rows.map(([key,cn,en])=>`<dt><kbd>${key}</kbd></dt><dd>${zh?cn:en}</dd>`).join('')}</dl>`)
  }
  function showModal(html, cls = '') {
    if (!ui.modal) modalReturnFocus = document.activeElement
    modalRoot.innerHTML = `<div class="modal-mask"><div class="modal ${cls}">${html}</div></div>`
    const dialog = modalRoot.querySelector('.modal')
    if (!ui.modal) dialog?.classList.add('entering')
    dialog?.setAttribute('role', 'dialog')
    dialog?.setAttribute('aria-modal', 'true')
    dialog?.setAttribute('tabindex', '-1')
    const heading = dialog?.querySelector('h1, h2, h3')
    if (heading) { heading.id ||= 'app-dialog-title'; dialog.setAttribute('aria-labelledby', heading.id) }
    ui.modal = true
    // Hidden details and disabled controls are not keyboard destinations.
    const first = [...dialog.querySelectorAll('button:enabled, a[href], input:enabled, summary, select:enabled')]
      .find(el => el.getClientRects().length)
    if (first) first.focus()
    else dialog?.focus()
    return dialog
  }
  function closeModal() {
    if (modalRoot.querySelector('.trip-card')) stopSound()
    if (modalRoot.querySelector('.lib-pop')) reader.stop()
    if (modalRoot.querySelector('.course-check')) { stopSound(); handleCheck = null }
    FI.Bgm?.endPreview?.()
    modalRoot.innerHTML = ''
    ui.modal = false
    pendingImport = null
    FI.SharePreview?.reset()
    modalReturnFocus?.focus?.({preventScroll:true})
    modalReturnFocus = null
  }
  async function handleImportFile(file) {
    if (file.size > 10 * 1024 * 1024) { toast(t('import.err.tooLarge')); return }
    const text = await file.text()
    const parsed = FI.Store.parseImport(text)
    if (!parsed.ok) { toast(parsed.errorKey ? t(parsed.errorKey, parsed.errorParams) : parsed.error); return }
    const valid = await FI.Store.verifyChecksum(parsed.file)
    if (!valid) { toast(t('toast.checksum')); return }
    pendingImport = parsed.file
    const d = FI.Store.diff(state, parsed.file)
    showModal(`<h3>${th('import.title')}</h3>
      <p>${th('import.source', { file: file.name, date: String(parsed.file.exportedAt).slice(0, 16).replace('T', ' ') })}</p>
      <div class="diff">
        ${th('import.diff', {
          newGroups: d.newGroups, upgraded: d.upgraded, conflicts: d.conflicts,
          newEvents: d.newEvents, mistakeItems: d.mistakeItems, reviewItems: d.reviewItems, incomingGroups: d.incomingGroups,
          mismatch: th(d.contentMismatch ? 'import.mismatch' : 'import.match'),
        })}
      </div>
      <p>${uiLang() === 'zh' ? '本机 → 备份文件（覆盖后）' : 'This device → backup (replace)'}</p>
      ${[[uiLang() === 'zh' ? '学习天数' : 'Study days', x => x.streak?.days?.length ?? 0],
          [uiLang() === 'zh' ? '已读课文' : 'Texts read', x => Object.keys(x.library?.read ?? {}).length],
          [uiLang() === 'zh' ? '收藏词汇' : 'Saved words', x => Object.keys(x.library?.saved ?? {}).length]]
        .map(([label,count]) => `<div>${label} · ${count(state)} → ${count(parsed.file.data)}</div>`).join('')}
      <p>${th('import.explain')}</p>
      <div class="actions">
        <button class="btn primary" data-modal="merge">${th('import.merge')}</button>
        <button class="btn danger" data-modal="overwrite">${th('import.overwrite')}</button>
        <button class="btn ghost" data-modal="cancel">${th('common.cancel')}</button>
      </div>`)
  }
  function openJourney(selected, tab, chapter) {
    const trip = FI.Progress.journey(state)
    if (selected && selected.day > trip.total) return
    if (ui.modal) stopSound()
    showModal(journey.passport(trip, selected, tab, chapter, pref()), 'progress-modal trip-modal')
    if (selected) modalRoot.querySelector('[data-modal="trip-say"]')?.focus()
    journey.bindMap(modalRoot)
    const selector = modalRoot.querySelector('.trip-chapter')
    if (selector) selector.onchange = () => {
      openJourney(selected, 'map', Number(selector.value))
      modalRoot.querySelector('.trip-chapter')?.focus()
    }
  }

  function openCalendar(date, from) {
    ui.month = new Date(date.getFullYear(), date.getMonth(), 1, 12)
    showModal(journey.calendar(state, ui.month), 'progress-modal calendar-modal')
    if (from) modalRoot.querySelector(from)?.focus({ preventScroll: true })
  }

  function filterBadges(category) {
    for (const button of modalRoot.querySelectorAll('[data-modal="prize-filter"]')) {
      button.setAttribute('aria-pressed', String(button.dataset.category === category))
    }
    for (const section of modalRoot.querySelectorAll('.prize-section')) {
      section.hidden = category !== 'all' && section.dataset.category !== category
    }
    modalRoot.querySelector('.badge-modal').scrollTop = 0
  }

  function confirmClear() {
    showModal(`<h3>${th('clear.title')}</h3><p>${th('clear.desc')}</p>
      <div class="actions"><button class="btn danger" data-modal="clear-yes">${th('clear.confirm')}</button><button class="btn ghost" data-modal="cancel">${th('common.cancel')}</button></div>`)
  }

  /* ── delegated events ─────────────────────────────────────── */
  app.addEventListener('click', (e) => {
    const slot = e.target.closest?.('input[data-slot]')
    if (slot && session && LETTER_MODES.includes(session.phase)) {
      const i = Number(slot.dataset.slot)
      const r = session.round
      if (r.feedback) return
      if (r.slots[i]) deleteLetter(i)
      else { r.slotCursor = i; render() }
      return
    }
    const el = e.target.closest('[data-act]')
    if (!el || el.disabled) return
    if (el.tagName === 'A' && el.getAttribute('href') === '#') e.preventDefault()
    const act = el.dataset.act
    if (act === 'context-open') { readSource(el.dataset.id); return }
    if (act === 'lib-back' && ui.source && reader.isSource()) { returnToWord(); return }
    if (act === 'lib-line' && e.target.closest('.lib-translation')) return
    if (act.startsWith('lib-')) { reader.handle(act, el); return }
    switch (act) {
      case 'level': ui.level = el.dataset.level; ui.groupCatalogLimit = 20; render(); break
      case 'groups-filter': ui.groupsUnfinishedOnly = !ui.groupsUnfinishedOnly; ui.groupCatalogLimit = 20; render(); break
      case 'groups-more': {
        const scrollY = window.scrollY
        ui.groupCatalogLimit += 20
        render()
        requestAnimationFrame(() => window.scrollTo(0, scrollY))
        break
      }
      case 'start-group': startGroup(el.dataset.id); break
      case 'games': navigate('games'); break
      case 'codex': navigate('codex'); break
      case 'codex-back': navigate('today'); break
      case 'codex-level': ui.codex.level = el.dataset.level; resetCodexPaging(); refreshCodexResults(); break
      case 'codex-group': ui.codex.group = el.dataset.group; resetCodexPaging(); refreshCodexResults(); break
      case 'codex-more': {
        const key = el.dataset.key
        // Grouped: grow only the group that was tapped. Flat: grow the list.
        if (key) ui.codex.shownBy[key] = (ui.codex.shownBy[key] ?? sectionSize()) + CODEX_PAGE
        else ui.codex.shown += CODEX_PAGE
        refreshCodexResults()
        break
      }
      case 'codex-clear': {
        ui.codex.q = ''; resetCodexPaging()
        const box = document.getElementById('codex-q')
        if (box) { box.value = ''; box.focus() }
        refreshCodexResults()
        break
      }
      case 'codex-open': openCodexDetail(el.dataset.id); break
      case 'codex-detail-back': returnFromWord(); break
      case 'codex-prev': case 'codex-next':
        if (el.dataset.id) openCodexDetail(el.dataset.id)
        break
      case 'scene-open': case 'scene-choose': case 'scene-skip': case 'scene-done': {
        const scene = FI.nextScene(state)
        if (!scene) break
        if (act === 'scene-open') ui.scene = { id: scene.id }
        else if (act === 'scene-choose') ui.scene.selected = Number(el.dataset.idx)
        else {
          state.scenes[scene.id] = act === 'scene-done' ? 'done' : 'skip'
          ui.scene = null
          persist()
        }
        render()
        app.querySelector('.scene-task')?.focus({ preventScroll: true })
        if (ui.scene) app.querySelector('.scene-task')?.scrollIntoView({ block: 'nearest' })
        break
      }
      case 'quick-retry': advanceQuick(true); break
      case 'quick-next': advanceQuick(); break
      case 'quick-full':
        if (session?.quick && !session.quick.first.length) startReview(session.itemIds, { switchFrom: session })
        break
      case 'review-now': {
        // A card may have become due since Today was rendered. Start the
        // current recommendation without constructing the whole queue UI.
        const batch = FI.Study.reviewBatch(mistakeEntries())
        if (batch) startReview(batch.ids, { quick: true })
        else render()
        break
      }
      case 'mistakes': openReviews(); break
      case 'recap': {
        const g = groupById.get(el.dataset.id)
        if (g) startReview(g.itemIds, { recap: true })
        break
      }
      case 'mistakes-back': ui.confirmMistakeClear = false; navigate(ui.reviewReturn ?? 'today'); break
      case 'mistake-kind': ui.mistakeKind = el.dataset.kind; ui.mistakeLevel = 'all'; ui.confirmMistakeClear = false; render(); break
      case 'mistake-level': ui.mistakeLevel = el.dataset.level; ui.confirmMistakeClear = false; render(); break
      case 'mistake-toggle': {
        const id = el.dataset.id
        const selected = ui.mistakeSelected
        updateReviewSelection(el.checked ? [...selected, id] : selected.filter(item => item !== id), el)
        break
      }
      case 'mistake-deselect': updateReviewSelection([]); break
      case 'review-plan': {
        if (savedGroup(FI.Store.REVIEW_ID)) { resumeSession(FI.Store.REVIEW_ID); break }
        const batch = FI.Study.reviewBatch(visibleReviews())
        if (batch) startReview(batch.ids,{quick:true})
        else render()
        break
      }
      case 'mistake-pick-five': updateReviewSelection(FI.Study.reviewBatch(visibleReviews())?.ids ?? []); break
      case 'mistake-review': {
        if (!ui.mistakeSelected.length || ui.mistakeSelected.length > FI.GROUP_SIZE) break
        startReview(ui.mistakeSelected)
        break
      }
      case 'mistake-remove': {
        FI.Store.removeReviewItem(state, el.dataset.id)
        ui.mistakeSelected = ui.mistakeSelected.filter((id) => id !== el.dataset.id)
        persist(); render(); toast(t('mistake.toast.removed'))
        break
      }
      case 'mistake-clear': {
        if (!ui.confirmMistakeClear) { ui.confirmMistakeClear = true; render(); break }
        FI.Store.clearMistakes(state, new Set(visibleReviews().map(x => x.id)))
        ui.confirmMistakeClear = false
        ui.mistakeSelected = []
        persist(); render(); toast(t('mistake.toast.cleared'))
        break
      }
      case 'mistake-speak': speak(el.dataset.text, 'normal', el.dataset.audio || null, el); break
      case 'home': navigate('today'); break
      case 'settings': navigate('settings'); break
      case 'back-me': {
        // Consume only the history entry created by this visit. Replacing
        // the child with another Me entry makes Back look unresponsive.
        const page = history.state?.fiPage
        if (page?.visit === visit && page.parent === 'me' && page.view === ui.view) history.back()
        else navigate('me')
        break
      }
      case 'me-progress': navigate('courses'); break
      case 'journey': openJourney(); break
      case 'me-calendar': openCalendar(new Date()); break
      case 'progress-level':
        ui.level = el.dataset.level
        ui.groupsUnfinishedOnly = false
        ui.groupCatalogLimit = 20
        ui.view = 'groups'
        stopTimers()
        render()
        window.scrollTo(0, 0)
        break
      case 'go-groups': ui.view = 'groups'; stopTimers(); render(); break
      case 'go-today': ui.view = 'today'; stopTimers(); render(); break
      case 'open-word': openCodexDetail(el.dataset.id, pack.words); break
      case 'open-text': ui.view = 'articles'; stopTimers(); reader.open(el.dataset.id); break
      case 'usage-drill': {
        const zh = uiLang()==='zh'
        const days=new Set(FI.Study.weekReport(state).week.map(r=>r.day).filter(d=>!ui.weekDay || d===ui.weekDay))
        const {questions}=FI.Study.usagePlan(state,pack,days,zh)
        if (!questions.length) break
        const start=()=>{ handleCheck=FI.Coach.challenge({questions,showModal,closeModal:()=>{closeModal();render()},esc,th,speak,stopSound,
          heading:zh?'词形运用':'Word forms', restart:start,
          onFinish(misses) {
            const ids=new Set(misses.map(w=>w.id))
            FI.Store.event(state,'usage_round',{samples:questions.map(q=>({id:q.id,mode:'usage',ok:!ids.has(q.id)}))})
            persist()
          }}) }
        start()
        break
      }
      case 'week-day':
        ui.weekDay = el.dataset.id && el.dataset.id !== ui.weekDay ? el.dataset.id : null
        render()
        if (!el.dataset.id) document.getElementById('week-title')?.focus({ preventScroll: true })
        break
      case 'checkpoint': beginCheck(); break
      case 'course-check': startCourseCheck(el.dataset.level); break
      case 'growth': showModal(progress.growth(state, true), 'progress-modal'); break
      case 'badges': showModal(progress.badges(FI.Progress.badges(state)), 'progress-modal badge-modal'); break
      case 'memory-curve': showModal(progress.memory(state), 'progress-modal memory-modal'); break
      case 'week-report': ui.weekDay = null; navigate('report'); break
      case 'go-level':
      case 'go-goal': {
        navigate('settings')
        const section = document.getElementById(act === 'go-goal' ? 'me-goal' : 'me-level')
        section?.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true })
        section?.scrollIntoView({ block: 'center' })
        break
      }
      case 'game-learn':
        if (savedGroup(el.dataset.id)) resumeSession(el.dataset.id)
        else if (state.session) {
          navigate('today')
          toast(t('games.paused'))
        } else startGroup(el.dataset.id)
        break
      case 'game-level':
        if (FI.CEFR.includes(el.dataset.level)) ui.gameLevel = el.dataset.level
        render()
        break
      case 'game-review': {
        const ids = gameSession?.result?.wrongIds ?? []
        if (ids.length && ids.every(id => maps.words.has(id))) startGame('weak', null, gameSession.level, ids)
        else if (ids.length) { gameSession = null; startReview(ids) }
        break
      }
      case 'week-focus': {
        const drill = FI.Study.weekDrill(state, mistakeEntries())
        if (drill) startReview(drill.ids, { quick: true })
        break
      }
      case 'weak-start': startGame('weak', null, el.dataset.level); break
      case 'game-next': if (gameSession?.feedback) gameNext(); break
      case 'game-suggestion':
      case 'start-game': startGame(el.dataset.game, el.dataset.variant || (FI.gameVariants(el.dataset.game)[0] ?? null)); break
      case 'game-exit': exitGame(); break
      case 'game-retry': if (gameSession) startGame(gameSession.game, gameSession.variant, gameSession.level, undefined, gameSession.data.questions); break
      case 'game-result-back': gameSession = null; ui.view = 'games'; render(); break
      case 'memory-flip': memoryFlip(Number(el.dataset.i)); break
      case 'flash-flip': flashFlip(); break
      case 'flash-rate': flashRate(el.dataset.known === '1'); break
      case 'game-pick': gamePick(Number(el.dataset.i)); break
      case 'puzzle-pick': puzzlePick(Number(el.dataset.i)); break
      case 'puzzle-undo': puzzleUndo(); break
      case 'puzzle-check': puzzleCheck(); break
      case 'streak': showStreak(); break
      case 'star-details': showStarDetails(); break
      case 'resume': resumeSession(el.dataset.id); break
      // Programmatic reset used by the isolated walkthrough.
      case 'discard': state.session = null; state.checkpoints = {}; state.paused = false; persist(); render(); toast(t('toast.discarded')); break
      case 'pause': goHome(t('toast.paused')); break
      case 'focus-close':
        // The ✕ in the focus bar never discards anything: a practice session
        // is parked for Today's Continue button, a game simply ends.
        if (ui.view === 'gameplay') exitGame(t('game.exit'))
        else goHome(t('toast.paused'))
        break
      case 'focus-bgm':
        sfx('tap')
        SHELL?.toggleBgm(el)
        break
      case 'mem-prev': {
        const r = session?.round
        if (r && r.index > 0) { r.index--; persist(); render() }
        break
      }
      case 'mem-next': memNext(); break
      case 'pick': pick(Number(el.dataset.idx)); break
      case 'match-left': matchPick('left', el.dataset.id); break
      case 'match-right': matchPick('right', el.dataset.id); break
      case 'hint': useHint(); break
      case 'info': showInfo(el.dataset.mode); break
      case 'submit': submitAnswer(); break
      case 'next': nextQuestion(); break
      case 'slot-letter':
        insertLetter(el.dataset.letter, e.pointerType === 'touch' || window.matchMedia?.('(pointer: coarse)').matches)
        break
      case 'slot-delete': deleteLetter(); break
      case 'result-continue': advance(); break
      case 'result-retry': retryRound(); break
      case 'review-pending': startReview(FI.Study.summary(session).pending); break
      case 'review-more': {
        const batch = nextReview()
        if (batch) startReview(batch.ids, { quick: !!session.quick })
        break
      }
      case 'complete-next': startGroup(el.dataset.id); break
      case 'complete-pause': goHome(t('toast.completePause')); break
      case 'share-card': openSharePreview(); break
      /* ── 我的 tab ── */
      case 'me-pref': {
        const top = el.getBoundingClientRect().top
        setPref(el.dataset.key, el.dataset.key === 'dailyGoal' ? Number(el.dataset.value) : el.dataset.value)
        if (el.dataset.key === 'theme') toast(t('toast.theme', { name: themeName(el.dataset.value) }))
        if (el.dataset.key === 'uiLang') toast(t('toast.uiLang', { name: uiName() }))
        sfx('tap'); render()
        if (el.dataset.key === 'density') {
          const selected = app.querySelector('[data-key="density"].on')
          if (selected) {
            window.scrollBy(0, selected.getBoundingClientRect().top - top)
            selected.focus({ preventScroll: true })
          }
        }
        break
      }
      case 'me-toggle': {
        const key = el.dataset.key
        setPref(key, !(pref()[key] === true))
        if (key === 'bgm') toast(t(pref().bgm ? 'toast.bgmOn' : 'toast.bgmOff'))
        sfx('tap'); render()
        break
      }
      case 'me-level':
        if (el.dataset.level !== pref().targetLevel || !pref().targetGroupId) chooseStart(el.dataset.level)
        sfx('tap'); render()
        break
      case 'me-mode': {
        const mode = el.dataset.mode
        const picked = new Set(pref().enabledModes)
        if (picked.has(mode)) picked.delete(mode); else picked.add(mode)
        // An empty pipeline is impossible: sanitizeModes falls back to choice.
        setPref('enabledModes', [...picked])
        sfx('tap'); render()
        break
      }
      case 'me-preset':
        setPref('enabledModes', (el.dataset.preset === 'slim' ? FI.SLIM_MODES : FI.DEFAULT_MODES).slice())
        toast(t(el.dataset.preset === 'slim' ? 'toast.presetSlim' : 'toast.presetFull'))
        render()
        break
      case 'me-bgm-track': setPref('bgmTrack', el.dataset.track); sfx('tap'); render(); break
      case 'me-bgm-preview': FI.Bgm?.preview(el.dataset.track, () => render()); render(); break
      case 'shortcuts': shortcuts(); break
      case 'me-tour': SHELL?.replayIntro(); break
      case 'me-export': doExport(); break
      case 'me-import': document.getElementById('import-file')?.click(); break
      case 'me-clear': confirmClear(); break
      case 'me-support': SHELL?.showSupport(); break
      case 'check-update': checkUpdate(el); break
      case 'me-github': SHELL?.showAbout(); break
      case 'speak': {
        const speed = el.dataset.speed === 'slow' ? 'slow' : 'normal'
        if (session?.round && ['listen', 'dictation'].includes(session.phase)) {
          session.round.speed = speed
          persist()
        }
        speak(el.dataset.text, speed, el.dataset.audio, el)
        break
      }
    }
  })
  app.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return
    const el = e.target.closest?.('[data-act][role="button"]')
    if (!el || ['BUTTON', 'A'].includes(el.tagName)) return
    e.preventDefault()
    el.click()
  })
  app.addEventListener('error', (e) => {
    const img = e.target
    if (img?.tagName !== 'IMG' || img.dataset.motif === undefined) return
    const holder = document.createElement('div')
    holder.className = img.className
    holder.setAttribute('role', 'img')
    holder.setAttribute('aria-label', img.alt)
    holder.innerHTML = FI.motifSVG(img.dataset.motif, img.dataset.seed || img.alt)
    img.replaceWith(holder)
  }, true)
  app.addEventListener('input', (e) => {
    // Background-music volume: apply live while dragging, never re-render
    // (a re-render would replace the very input being dragged).
    if (e.target?.id === 'bgm-vol') {
      const n = FI.sanitizeVolume(e.target.value)
      state.preferences.bgmVolume = n
      FI.Bgm?.setVolume(n)
      e.target.setAttribute('aria-valuetext', `${n}%`)
      const out = document.getElementById('bgm-vol-out')
      if (out) out.textContent = `${n}%`
      return
    }
    // Search: refresh the results only, never the input the learner is
    // typing into (a re-render mid-composition breaks phone IMEs).
    if (e.target?.id === 'lib-saved-q') {
      reader.searchSaved(e.target.value)
      return
    }
    if (e.target?.id === 'codex-q') {
      ui.codex.q = e.target.value
      resetCodexPaging()
      refreshCodexResults()
      return
    }
    const el = e.target.closest?.('[data-slot]')
    if (!el || !session || !LETTER_MODES.includes(session.phase)) return
    const r = session.round
    if (r.feedback) return
    const i = Number(el.dataset.slot)
    const ch = FI.lettersOf(el.value).slice(-1)[0] ?? ''
    r.slots[i] = ch
    el.value = ch
    r.slotCursor = i
    persist()
    if (ch) maybeAutoSubmit(r.questions[r.index], r)
  })
  app.addEventListener('change', (e) => {
    if (e.target.id === 'me-start-group') {
      chooseStart(pref().targetLevel, e.target.value)
      render()
      return
    }
    if (e.target.id === 'import-file' && e.target.files?.[0]) {
      handleImportFile(e.target.files[0]).catch(() => toast(t('toast.fileRead')))
      e.target.value = ''
      return
    }
    // The slider only writes to the save file once the thumb is released.
    if (e.target.id === 'bgm-vol') {
      setPref('bgmVolume', FI.sanitizeVolume(e.target.value))
      return
    }
    // A <select> fires change, not click, so the topic picker is wired here.
    if (e.target.id === 'codex-topic') {
      ui.codex.topic = e.target.value || 'all'
      resetCodexPaging()
      refreshCodexResults()
    }
  })
  modalRoot.addEventListener('change', e => {
    if (e.target.id !== 'trip-year') return
    const year = Number(e.target.value)
    const month = year === new Date().getFullYear() ? new Date().getMonth() : 0
    openCalendar(new Date(year, month, 1, 12), '#trip-year')
  })
  modalRoot.addEventListener('click', (e) => {
    const el = e.target.closest('[data-modal]')
    if (!el) return
    const act = el.dataset.modal
    if (act === 'cancel') { closeModal(); return }
    if (act === 'cal-prev' || act === 'cal-next') {
      const delta = act === 'cal-next' ? 1 : -1
      openCalendar(new Date(ui.month.getFullYear(), ui.month.getMonth() + delta, 1, 12), `[data-modal="${act}"]:enabled`)
      return
    }
    if (['growth-avatar','growth-theme','growth-card'].includes(act)) {
      const level = FI.Progress.growth(state).current.level
      const avatar = Number(el.dataset.value)
      if (act === 'growth-avatar' && progress.avatarAllowed(avatar, level)) setPref('avatar', avatar)
      if (act === 'growth-theme' && level >= 5) setPref('theme', pref().theme === 'forest' ? 'light' : 'forest')
      if (act === 'growth-card' && level >= 3) {
        if (pref().lakeCard) setPref('lakeCard',false)
        setPref('auroraCard', !pref().auroraCard)
      }
      render()
      showModal(progress.growth(state, true), 'progress-modal')
      modalRoot.querySelector(act === 'growth-avatar' ? `[data-modal="growth-avatar"][data-value="${avatar}"]` : `[data-modal="${act}"]`)?.focus()
      return
    }
    if (act === 'prize-pin') {
      const list = FI.Progress.series(FI.Progress.badges(state))
      const b = list.find(b => b.id === ui.prizeReturn?.id)
      if (!b?.earned) return
      const pins = (pref().featured ?? []).filter(id => list.some(x => x.id === id && x.earned))
      if (pins.includes(b.id)) pins.splice(pins.indexOf(b.id), 1)
      else if (pins.length < 3) pins.push(b.id)
      else { toast(t('badge.limit')); return }
      setPref('featured', pins)
      render()
      showModal(progress.badgeDetail(b, pins), 'progress-modal badge-modal')
      modalRoot.querySelector('[data-modal="prize-pin"]')?.focus()
      return
    }
    if (act === 'city-word') { closeModal(); openCodexDetail(el.dataset.id, pack.words); return }
    if (act.startsWith('check-') || act.startsWith('course-')) { handleCheck?.(act,el); return }
    if (act === 'prize-filter') { filterBadges(el.dataset.category); return }
    if (act === 'prize') {
      const b = FI.Progress.series(FI.Progress.badges(state)).find(b => b.id === el.dataset.badge)
      if (!b) return
      ui.prizeReturn = {
        id: b.id, category: modalRoot.querySelector('[data-modal="prize-filter"][aria-pressed="true"]').dataset.category,
        top: modalRoot.querySelector('.badge-modal').scrollTop,
      }
      showModal(progress.badgeDetail(b, pref().featured), 'progress-modal badge-modal')
      return
    }
    if (act === 'prize-back') {
      const { id, category, top } = ui.prizeReturn
      showModal(progress.badges(FI.Progress.badges(state)), 'progress-modal badge-modal')
      filterBadges(category)
      modalRoot.querySelector('.badge-modal').scrollTop = top
      modalRoot.querySelector(`[data-badge="${id}"]`)?.focus({ preventScroll: true })
      return
    }
    if (act.startsWith('trip-')) {
      const trip = FI.Progress.journey(state)
      const tabs = modalRoot.querySelector('.trip-tabs').dataset
      if (act === 'trip-zoom') return
      if (act === 'trip-map' || act === 'trip-passport') {
        openJourney(FI.Progress.stops[Number(tabs.selected)], act.slice(5), Number(tabs.chapter))
        modalRoot.querySelector('[data-modal="'+act+'"]')?.focus()
        return
      }
      if (act === 'trip-album') {
        try {
          journey.saveAlbum(trip,Number(el.dataset.days))
          toast(t('share.saved'))
        } catch { toast(t('journey.failed')) }
        return
      }
      if (act === 'trip-poster' || act === 'trip-reward') {
        const i = Number(el.dataset.chapter)
        if (!Number.isInteger(i) || i<0 || i>=trip.chapters) return
        if (act === 'trip-poster') {
          el.disabled = true
          journey.poster(trip,i).then(()=>toast(t('share.saved')),()=>toast(t('journey.failed')))
            .finally(()=>{el.disabled=false})
          return
        }
        if (i===1) setPref('lakeCard',!pref().lakeCard)
        else if (i===5) setPref('arcticFrame',!pref().arcticFrame)
        else if (i===3 || i===4) {
          const theme = i===3?'coast':'ruska'
          setPref('theme',pref().theme===theme?'light':theme)
        } else return
        const scroll = modalRoot.querySelector('.trip-modal').scrollTop
        if (app.querySelector('.me-trip')) render()
        openJourney(FI.Progress.stops[Number(tabs.selected)],tabs.view,Number(tabs.chapter))
        modalRoot.querySelector('.trip-rewards').open=true
        modalRoot.querySelector('.trip-modal').scrollTop=scroll
        modalRoot.querySelector(`[data-modal="trip-reward"][data-chapter="${i}"]`)?.focus({preventScroll:true})
        return
      }
      if (act === 'trip-theme' && trip.aurora) {
        closeModal()
        setPref('theme', 'aurora')
        render()
        toast(t('toast.theme', { name: themeName('aurora') }))
        return
      }
      const stop = FI.Progress.stops[Number(el.dataset.index)]
      if (!stop || stop.day > trip.total) return
      if (act === 'trip-visit') openJourney(stop, tabs.view)
      if (act === 'trip-say') speak(stop.greeting, 'normal', null, el)
      if (act === 'trip-listen') speak(el.querySelector('[lang="fi"]').textContent, 'normal', null, el)
      if (act === 'trip-answer') {
        const field = el.closest('fieldset')
        const correct = el.dataset.correct === 'true'
        field.querySelector('output').textContent = t(correct ? 'journey.yes' : 'journey.no')
        el.setAttribute('aria-pressed', 'true')
        for (const btn of field.querySelectorAll('button')) {
          if (correct || btn === el) btn.disabled = true
          if (btn !== el) btn.removeAttribute('aria-pressed')
        }
      }
      if (act === 'trip-save' || act === 'trip-portrait') {
        el.disabled = true
        journey.postcard(stop, trip.days[stop.day-1] ?? '', journey.label(stop), act === 'trip-portrait')
          .then(() => toast(t('share.saved')), () => toast(t('journey.failed')))
          .finally(() => { el.disabled = false })
      }
      return
    }
    if (act === 'curve-point') {
      const panel = el.closest('.memory-panel')
      for (const point of panel.querySelectorAll('[data-modal="curve-point"]')) {
        point.setAttribute('aria-pressed', String(point === el))
      }
      panel.querySelector('.curve-detail').textContent = el.getAttribute('aria-label')
      return
    }
    if (act === 'memory-start') {
      closeModal(); navigate('today'); window.scrollTo(0, 0); return
    }
    if (act === 'memory-resume') { closeModal(); resumeSession(FI.Store.REVIEW_ID); return }
    if (act === 'memory-review') {
      const due = new Set(FI.Progress.memory(state).dueIds)
      const batch = FI.Study.reviewBatch(mistakeEntries().filter(item => due.has(item.id)))
      closeModal()
      openReviews('all', false, batch?.ids)
      return
    }
    if (act.startsWith('lib-')) { reader.handle(act, el); return }
    if (act.startsWith('share-')) return // Handled inside the preview dialog.
    if (act === 'clear-yes') {
      // A full reset also drops the intro flags, so the next visit starts
      // from the splash and the tour again, exactly like a first run.
      const fresh = FI.Store.reset(state)
      if (!fresh) { closeModal(); showSaveIssue(); return }
      FI.Pals?.reset()
      reader.reset(); state = fresh; session = null; ui.view = 'today'
      lastStop = FI.Progress.stops[0]
      persist(); applyPrefs(); closeModal(); render(); toast(t('toast.cleared')); return
    }
    if (act === 'export-progress') { doExport(); return }
    if (act === 'import-progress') { document.getElementById('import-file')?.click(); return }
    if (act === 'clear-data') { confirmClear(); return }
    if (!pendingImport) { closeModal(); return }
    if (FI.Store.stale(state)) { closeModal(); showSaveIssue(); return }
    reader.reset()
    FI.Pals?.disconnect()
    if (act === 'merge') state = FI.Store.merge(state, pendingImport)
    else state = FI.Store.overwrite(state, pendingImport)
    FI.Progress.award(state)
    lastStop = FI.Progress.journey(state).current
    state.preferences = FI.sanitizePrefs(state.preferences)
    ui.level = pref().targetLevel
    ui.gameLevel = null
    applyPrefs(); persist(); closeModal(); render()
    toast(t(act === 'merge' ? 'toast.merged' : 'toast.overwritten'))
  })
  // The dimming scrim takes pointer input while encouragement is up, so any
  // click lands on the card/wrapper and closes it early. The short guard keeps
  // the click that finished the stage from closing the card it just opened.
  document.addEventListener('click', (event) => {
    if (!celebrateRoot.firstChild) return
    if (Date.now() - celebrateShownAt < 150 && !event.target.closest?.('.celebrate-close')) return
    dismissCelebration()
  }, true)
  document.addEventListener('keydown', (e) => {
    if (ui.modal) {
      if (e.key === 'Escape') { closeModal(); return }
      if (e.key === 'Tab') {
        const dialog = modalRoot.querySelector('[role="dialog"]')
        const focusable = [...(dialog?.querySelectorAll('a[href], summary, select:not([disabled]), textarea:not([disabled]), button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])') ?? [])]
          .filter((el) => el.getClientRects().length)
        if (!focusable.length) { e.preventDefault(); dialog?.focus(); return }
        const first = focusable[0], last = focusable[focusable.length - 1]
        if (e.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) {
          e.preventDefault(); last.focus()
        } else if (!e.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) {
          e.preventDefault(); first.focus()
        }
      }
      return
    }
    // The question mark may require Shift on a physical keyboard.
    // Do not intercept it in text fields or while the tour owns focus.
    if (e.key === '?' && !e.repeat && !e.isComposing && !e.ctrlKey && !e.metaKey && !e.altKey &&
        !e.target.closest?.('input,textarea,select,[contenteditable]') &&
        !document.querySelector('.intro,.splash') && !celebrateRoot.firstChild) {
      e.preventDefault()
      shortcuts()
      return
    }
    if (celebrateRoot.firstChild && e.key === 'Escape') { dismissCelebration(); return }
    if (ui.source && reader.isSource() && ui.view === 'articles' && e.key === 'Escape') {
      e.preventDefault()
      returnToWord()
      return
    }
    // Codex detail: ← / → walk the current list, Esc goes back to where the
    // entry was opened from.
    if (!e.isComposing && !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey &&
        !e.target.closest?.('input,textarea,select,[contenteditable]')) {
      if (profilePages.includes(ui.view) && e.key === 'Escape') {
        e.preventDefault()
        app.querySelector('[data-act="back-me"]')?.click()
        return
      }
      if (ui.view === 'articles' && app.querySelector('.lib-read') && !app.querySelector('.lib-settings[open]')) {
        const action = { ArrowLeft:'lib-prev-line', ArrowRight:'lib-next-line', Escape:'lib-back',
          ' ':e.target.closest?.('button,summary,a') ? null : 'lib-play' }[e.key]
        if (action && !e.repeat) {
          e.preventDefault()
          app.querySelector('[data-act="'+action+'"]')?.click()
          return
        }
      }
    }
    if (ui.view === 'codexDetail') {
      if (e.key === 'Escape') {
        returnFromWord(); return
      }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        const order = codexOrder()
        const pool = order.some((w) => w.id === ui.codex.detailId) ? order : pack.words
        const pos = pool.findIndex((w) => w.id === ui.codex.detailId)
        const target = e.key === 'ArrowLeft' ? pool[pos - 1] : pool[pos + 1]
        if (target) { e.preventDefault(); openCodexDetail(target.id) }
      }
      return
    }
    if (ui.view === 'gameplay' && gameSession) {
      if (e.key === 'Escape') { exitGame(); return }
      if (gameSession.game === 'weak' && !gameSession.result && !e.altKey && !e.ctrlKey && !e.metaKey && !e.isComposing) {
        const s = gameSession
        const q = s.data.questions[s.index]
        if (e.key === 'Backspace') { e.preventDefault(); puzzleUndo() }
        else if (e.key === 'Enter' && !e.repeat && !s.feedback && s.chunks.length === q.chunks.length) {
          e.preventDefault(); puzzleCheck()
        } else if (/^\p{L}$/u.test(e.key)) {
          const i = q.chunks.findIndex((c, i) => !s.chunks.includes(i) && FI.strictAnswer(c.text) === FI.strictAnswer(e.key))
          if (i >= 0) { e.preventDefault(); puzzlePick(i) }
        }
        return
      }
      if (/^[1-4]$/.test(e.key) && ['soundPic', 'paradigm'].includes(gameSession.game)) {
        gamePick(Number(e.key) - 1)
      }
      if (gameSession.game === 'flashcard') {
        const onButton = e.target?.tagName === 'BUTTON'
        if ((e.key === ' ' || e.key === 'Enter') && !onButton) {
          e.preventDefault(); flashFlip(); return
        }
        if (gameSession.flipped && (e.key === '1' || e.key === '2')) {
          e.preventDefault(); flashRate(e.key === '2'); return
        }
      }
      return
    }
    if (ui.view !== 'learn' || !session) return
    if (e.key === 'Escape') { goHome(t('toast.paused')); return }
    if (SELECT_MODES.includes(session.phase) && /^[1-9]$/.test(e.key)) { pick(Number(e.key) - 1); return }
    if (session.phase === 'memorize' && e.key === 'ArrowRight') { memNext(); return }
    if (LETTER_MODES.includes(session.phase)) {
      // A physical keyboard can type straight into the logical cursor on a
      // computer; the 12 on-screen letters remain the only phone input path.
      const target = e.target
      if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return
      if (e.key === 'Enter' && target?.closest?.('button')) return
      const inOtherField = target && (target.tagName === 'TEXTAREA' ||
        (target.tagName === 'INPUT' && !target.classList.contains('slot')) || target.isContentEditable)
      if (inOtherField) return
      if (!session.round?.feedback) {
        if (e.key === 'Backspace' || e.key === 'Delete') { e.preventDefault(); deleteLetter(); return }
        if (e.key === 'Home' || e.key === 'End') {
          e.preventDefault(); moveCursor(e.key === 'Home' ? 1 : -1, true); return
        }
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          e.preventDefault(); moveCursor(e.key === 'ArrowLeft' ? -1 : 1); return
        }
        if (e.key.length === 1 && FI.isFinnishLetter(e.key)) {
          e.preventDefault(); insertLetter(e.key.toLowerCase()); return
        }
      }
      if (e.key === 'Enter') {
        e.preventDefault()
        if (!e.repeat) session.round.feedback ? nextQuestion() : submitAnswer()
        return
      }
    }
    if (session.phase === 'result' && e.key === 'Enter' && !e.target?.closest?.('button, a, summary')) {
      e.preventDefault()
      app.querySelector('.outcome-actions .primary')?.click()
    }
  })
  document.addEventListener('paste', (e) => {
    if (ui.modal || !session || !LETTER_MODES.includes(session.phase)) return
    const target = e.target
    if (target && (target.tagName === 'TEXTAREA' || target.isContentEditable)) return
    const chars = FI.lettersOf(e.clipboardData?.getData('text') ?? '').filter(FI.isFinnishLetter)
    if (!chars.length) return
    e.preventDefault()
    const r = session.round
    if (r.feedback) return
    const q = r.questions[r.index]
    for (const ch of chars) {
      const pos = activeSlot(q, r)
      if (pos < 0) break
      r.slots[pos] = ch.toLowerCase()
      r.slotCursor = pos
    }
    persist()
    if (maybeAutoSubmit(q, r)) return
    refreshLetters(q, r)
  })

  /* ── shell wiring ─────────────────────────────────────────── */
  // The shell owns the top bar, the tabs, the global search and the intro.
  // Everything below is the small contract it needs from the learning layer.
  if (SHELL) {
    SHELL.init({
      state: () => state,
      resume: resumeSession,
      persist: () => persist(),
      navigate,
      setPref,
      /** Repaint after a preference that changes copy (the language toggle). */
      rerender: () => render(),
      toast: (msg) => toast(msg),
      /** Open a word entry from the top-bar search; prev/next walk the hits. */
      openWord: openCodexDetail,
      /** "See all results": hand the query to the codex grid. */
      searchAll: (q) => {
        ui.codex.q = String(q ?? '')
        ui.codex.level = 'all'
        ui.codex.topic = 'all'
        resetCodexPaging()
        navigate('codex')
      },
      startPicker,
      setLevel: chooseStart,
      start: () => startGroup(FI.Study.start(state).id),
      onboarded: () => { state.onboarded = true; persist() },
      tourArt,
    })
  }

  applyPrefs()
  // Never rebuild a live exercise when a holiday starts or ends.
  FI.Holiday?.watch(() => pref().holiday, () => {
    applyTheme()
    if (ui.view === 'today') render()
  })
  const contentMigration = FI.Store.takeContentMigration()
  if (contentMigration) {
    persist()
    toast(t('toast.contentMigrated', contentMigration))
  }
  render()
  const navigation = window.performance?.getEntriesByType?.('navigation')?.[0]?.type ?? 'navigate'
  const opened = SHELL?.maybeIntro(navigation)
  if (!opened && navigation === 'reload' && !reducedMotion()) {
    app.animate?.([{ opacity: .35 }, { opacity: 1 }], { duration: 300, easing: 'ease-out' })
  }
})()
