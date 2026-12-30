/* Local-first progress store. No account, no backend: the browser is the
   source of truth and a versioned JSON file is the only migration protocol. */
(function () {
  const FI = (window.FI = window.FI || {})
  const KEY = 'finnish-learn:v1'
  const RANK = { 'not-started': 0, 'in-progress': 1, completed: 2 }
  // A rolling 400-day window would change arrival dates and erase earlier
  // calendar years. Even a century of ISO day keys fits in under 0.5 MB.
  const MAX_STREAK_DAYS = 36600
  const REVIEW_INTERVALS = [1, 3, 7, 14, 30, 90, 180]

  let memoryFallback = null
  // Track the exact snapshot read by each live state, including a missing
  // key. Loading another tab's data must never authorise an older writer.
  const snapshots = new WeakMap()
  const REVIEW_ID = 'MISTAKE-REVIEW'
  const checkpointIds = new Set([REVIEW_ID, ...window.FI_DATA.groups.groups.map(g => g.id)])
  let contentMigrationNotice = null
  /* Study days use LOCAL dates. toISOString() would shift GMT+8 learners to
     the previous day during 00:00-08:00 and silently break a streak. */
  function localDay(d = new Date()) {
    const y = d.getFullYear()
    const m = String(d.getMonth() + 1).padStart(2, '0')
    const day = String(d.getDate()).padStart(2, '0')
    return `${y}-${m}-${day}`
  }
  function dayBefore(day) {
    const [y, m, d] = String(day).split('-').map(Number)
    const dt = new Date(y, m - 1, d)
    dt.setDate(dt.getDate() - 1)
    return localDay(dt)
  }
  function validDay(day) {
    return typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day) &&
      Number.isFinite(Date.parse(day)) && new Date(day).toISOString().slice(0, 10) === day
  }
  function cleanDays(list) {
    return [...new Set((Array.isArray(list) ? list : [])
      .map((x) => String(x))
      .filter(validDay))].sort()
  }
  function longestRun(days) {
    const set = new Set(days)
    let best = 0, run = 0, prev = null
    for (const day of days) {
      run = prev && dayBefore(day) === prev ? run + 1 : 1
      if (run > best) best = run
      prev = day
    }
    return set.size ? best : 0
  }
  function normalizeStreak(raw) {
    const days = cleanDays(raw?.days)
    if (days.length > MAX_STREAK_DAYS) days.splice(0, days.length - MAX_STREAK_DAYS)
    return {
      days,
      longest: Math.max(Number(raw?.longest ?? 0) || 0, longestRun(days)),
      lastDay: days.at(-1) ?? null,
    }
  }
  function streakStats(state, today = localDay()) {
    const s = normalizeStreak(state?.streak)
    let current = 0
    if (s.lastDay === today || s.lastDay === dayBefore(today)) {
      let cursor = s.lastDay
      const set = new Set(s.days)
      while (set.has(cursor)) { current++; cursor = dayBefore(cursor) }
    }
    return { current, longest: s.longest, total: s.days.length, lastDay: s.lastDay, days: s.days }
  }
  /** One completed practice round is enough to count as a study day. Calling
      this again on the same local day is a no-op for the day list. */
  function markStudyDay(state, day = localDay()) {
    const before = normalizeStreak(state?.streak)
    const isNewDay = !before.days.includes(day)
    const days = cleanDays([...before.days, day])
    if (days.length > MAX_STREAK_DAYS) days.splice(0, days.length - MAX_STREAK_DAYS)
    state.streak = { days, longest: before.longest, lastDay: days.at(-1) ?? null }
    const stats = streakStats(state, day)
    state.streak.longest = stats.longest
    const milestone = isNewDay && [7, 30, 100].includes(stats.current) ? stats.current : null
    return { ...stats, isNewDay, milestone }
  }
  function mergeStreak(state, incoming) {
    const prev = normalizeStreak(state?.streak)
    const other = normalizeStreak(incoming)
    const days = cleanDays([...prev.days, ...other.days])
    if (days.length > MAX_STREAK_DAYS) days.splice(0, days.length - MAX_STREAK_DAYS)
    state.streak = {
      days,
      longest: Math.max(prev.longest, other.longest),
      lastDay: days.at(-1) ?? null,
    }
    return state
  }
  FI.Streak = { localDay, dayBefore, normalizeStreak, streakStats, markStudyDay, mergeStreak }
  const uuid = () => (window.crypto?.randomUUID
    ? window.crypto.randomUUID()
    : `anon-${Date.now()}-${Math.random().toString(36).slice(2)}`)

  function defaults() {
    return {
      schema: 1,
      anonId: uuid(),
      contentVersion: window.FI_DATA?.pack?.version ?? 'unknown',
      previousContentVersion: null,
      preferences: {
        targetLevel: 'A1', dailyGoal: 1,
        enabledModes: ['choice', 'listen', 'findImage', 'match', 'cloze', 'dictation'],
        readingMode: 'standard',
        meaningLang: 'both',
        uiLang: 'zh',
        theme: 'light',
        bgm: false,
        bgmTrack: FI.DEFAULT_BGM_TRACK ?? 'mist',
        // Auto-read the word when a card appears, show the daily splash and
        // play interface sounds: all three are on unless explicitly turned off.
        autoplay: true,
        holiday: true,
        splash: 'daily',
        sfx: true,
      },
      // The first-run feature tour has been seen (or skipped) on this device.
      onboarded: false,
      // Local day of the last automatic welcome.
      splashDay: null,
      // Groups finished on the current local day; reset when the day rolls over.
      todayLog: { day: null, groups: [] },
      starUnit: 'whole',
      groups: {},
      // 文库 stores read dates and the optional last position independently
      // of practice groups. Reading vocabulary is scheduled in reviews.
      library: { read: {}, saved: {} },
      games: {},
      mistakes: {},
      reviews: {},
      recall: {},
      unaided: {},
      scenes: {},
      badgeDates: {},
      courseChecks: {},
      streak: { days: [], longest: 0, lastDay: null },
      eventLog: [],
      clientSeq: 0,
      lastExportedAt: null,
      session: null,
      checkpoints: {},
      paused: false,
    }
  }

  // The first star release used hundredths. Convert each best score once,
  // before merging. Leave imported data untouched for checksum verification.
  function wholeStarGroups(data) {
    if (data.starUnit === 'whole') return data.groups ?? {}
    return Object.fromEntries(Object.entries(data.groups ?? {}).map(([id, group]) => {
      if (!group?.stars) return [id, group]
      const stars = Object.fromEntries(Object.entries(group.stars).map(([mode, n]) =>
        [mode, FI.Study.starsFor(n, 300)]))
      return [id, { ...group, stars }]
    }))
  }
  function upgradeSessionStars(session) {
    if (!session) return
    const convert = (item, score, gain) => {
      if (item?.[score] == null) return
      const before = FI.Study.starsFor(item[score] - (item[gain] ?? 0), 300)
      item[score] = FI.Study.starsFor(item[score], 300)
      item[gain] = Math.max(0, item[score] - before)
    }
    for (const round of Object.values(session.rewards ?? {})) {
      round.correct = round.initial
      round.total = 300
      delete round.initial
      convert(round, 'score', 'gained')
    }
    for (const result of Object.values(session.results ?? {})) convert(result, 'stars', 'starGain')
    convert(session.lastResult, 'stars', 'starGain')
    upgradeSessionStars(session.returnSession)
  }

  function validChecks(data) {
    return data && typeof data === 'object' && !Array.isArray(data) &&
      Object.entries(data).every(([level, score]) => FI.CEFR.includes(level) &&
        !FI.isSampleLevel(level) && Number.isInteger(score) && score >= 0 && score <= 10)
  }

  function validBadgeDates(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) return false
    const entries = Object.entries(data)
    return entries.length <= 512 && entries.every(([id, date]) =>
      /^[a-z][a-zA-Z0-9]{0,31}$/.test(id) && !Object.hasOwn(Object.prototype, id) &&
      (date === true || validDay(date)))
  }

  function load() {
    let raw = null
    try { raw = localStorage.getItem(KEY) } catch { /* private mode */ }
    if (memoryFallback && snapshots.get(memoryFallback) === raw) return memoryFallback
    let state
    try { state = raw ? JSON.parse(raw) : defaults() } catch { state = defaults() }
    if (state && state.starUnit !== 'whole') {
      state.groups = wholeStarGroups(state)
      upgradeSessionStars(state.session)
      for (const saved of Object.values(state.checkpoints ?? {})) upgradeSessionStars(saved)
      state.starUnit = 'whole'
    }
    const base = defaults()
    state = { ...base, ...state, preferences: { ...base.preferences, ...(state.preferences ?? {}) } }
    state.groups = state.groups ?? {}
    state.library = { read: {}, ...state.library, saved: savedExpressions(state) }
    state.games = state.games ?? {}
    state.mistakes = state.mistakes ?? {}
    state.reviews = state.reviews ?? {}
    state.recall ??= {}
    state.unaided ??= {}
    state.scenes ??= {}
    // Older releases already logged the group's first-attempt accuracy.
    state.eventLog = Array.isArray(state.eventLog) ? state.eventLog : []
    for (const e of state.eventLog) {
      const id = e?.payload?.groupId
      const group = e?.type === 'group_completed' && Object.hasOwn(state.groups, id) && state.groups[id]
      if (group && e.createdAt > (group.lastScoreAt ?? '') && Number.isFinite(e.payload.firstAccuracy) &&
          e.payload.firstAccuracy >= 0 && e.payload.firstAccuracy <= 100) {
        group.lastAccuracy = e.payload.firstAccuracy
        group.lastScoreAt = e.createdAt
      }
    }
    if (!validChecks(state.courseChecks)) state.courseChecks = {}
    if (!validBadgeDates(state.badgeDates)) state.badgeDates = {}
    state.streak = normalizeStreak(state.streak)
    if (!state.anonId) state.anonId = base.anonId
    state.onboarded = state.onboarded === true
    state.splashDay = /^\d{4}-\d{2}-\d{2}$/.test(String(state.splashDay ?? '')) ? state.splashDay : null
    const log = state.todayLog
    state.todayLog = {
      day: /^\d{4}-\d{2}-\d{2}$/.test(String(log?.day ?? '')) ? log.day : null,
      groups: Array.isArray(log?.groups) ? [...new Set(log.groups.map(String))] : [],
    }
    state.preferences = FI.sanitizePrefs
      ? FI.sanitizePrefs(state.preferences)
      : base.preferences
    // Older reviews nested one course session. Flatten it once, then use
    // the same migrations for the active session and every parked group.
    const parked = state.checkpoints ?? {}
    state.checkpoints = {}
    const previous = state.session?.returnSession
    if (previous) {
      parked[previous.groupId] = previous
      delete state.session.returnSession
    }
    state.session = restoreSession(state.session)
    for (const [id, saved] of Object.entries(parked)) {
      if (!checkpointIds.has(id) || id !== saved?.groupId || id === state.session?.groupId) continue
      if (restoreSession(saved)) state.checkpoints[id] = saved
    }
    if (!state.session) state.paused = false
    // A content-pack upgrade used to leave a permanent banner: the version
    // was stamped once at first run and never written back. Adopt the current
    // version on load, keep the old one for audit, and expose a one-shot
    // notice so the UI can tell the learner exactly once.
    const packVersion = window.FI_DATA?.pack?.version
    if (packVersion && state.contentVersion !== packVersion) {
      contentMigrationNotice = { from: state.contentVersion ?? 'unknown', to: packVersion }
      state.previousContentVersion = state.contentVersion ?? null
      state.contentVersion = packVersion
    }
    state.contentMismatch = Boolean(packVersion && state.contentVersion !== packVersion)
    snapshots.set(state, raw)
    return state
  }

  function restoreSession(s) {
    if (!Array.isArray(s?.pipeline) || s.phase === 'complete' || s.pipeline.some(m =>
      m !== 'memorize' && m !== 'complete' && !(FI.PRACTICE_MODES ?? []).includes(m))) return null
    if (['cloze', 'dictation'].includes(s.phase) && s.round?.questions?.length &&
        !Array.isArray(s.round.questions[0].letters)) return null
    if (s.quick) {
      const { index, modes, first, retry } = s.quick
      const answered = !!(retry || s.round?.feedback)
      return s.review && Number.isInteger(index) && Array.isArray(s.itemIds) && s.itemIds[index] &&
        Array.isArray(first) && first.length === index + Number(answered) &&
        first.every((row, i) => row?.id === s.itemIds[i] && typeof row.correct === 'boolean') &&
        Array.isArray(modes) && modes.length === s.itemIds.length &&
        modes.every(mode => ['choice', 'listen', 'cloze', 'dictation'].includes(mode)) &&
        s.round?.mode === s.phase && s.round?.questions?.[0]?.itemId === s.itemIds[index] ? s : null
    }
    // Practice modes used to be shuffled per group. Re-order a paused session
    // from that era into the fixed easy-to-hard sequence without losing the
    // learner's current round. Rebuild from the session's OWN stages (not the
    // current preferences, which may have changed since it was started), and
    // remap pipelineIndex via round.mode — that also works on a result screen,
    // where phase is "result" rather than the stage that produced it.
    if (FI.buildPipeline) {
      const kind = s.kind === 'sentence' ? 'sentence' : 'word'
      const canonical = FI.buildPipeline(kind, s.pipeline.slice(1, -1))
      if (canonical.join(',') !== s.pipeline.join(',')) {
        const currentMode = s.round?.mode ?? s.phase
        const idx = canonical.indexOf(currentMode)
        s.pipeline = canonical
        s.pipelineIndex = Math.max(0, Math.min(
          idx >= 0 ? idx : (s.pipelineIndex ?? 0), canonical.length - 1,
        ))
      }
    }
    return s
  }

  function checkpoint(state, id) {
    if (!checkpointIds.has(id)) return null
    return state.session?.groupId === id ? state.session : state.checkpoints?.[id] ?? null
  }

  function activate(state, next) {
    const previous = state.session
    if (previous && previous.groupId !== next.groupId && previous.phase !== 'complete') {
      state.checkpoints[previous.groupId] = previous
    }
    delete state.checkpoints[next.groupId]
    state.session = next
    state.paused = false
  }

  function release(state, id) {
    delete state.checkpoints[id]
    if (state.session?.groupId !== id) return
    const last = Object.keys(state.checkpoints).at(-1)
    state.session = last ? state.checkpoints[last] : null
    if (last) delete state.checkpoints[last]
    state.paused = Boolean(state.session)
  }

  function stale(state) {
    try { return snapshots.has(state) && localStorage.getItem(KEY) !== snapshots.get(state) }
    catch { return false }
  }

  function save(state) {
    try {
      const before = localStorage.getItem(KEY)
      if (snapshots.has(state) && before !== snapshots.get(state)) return false
      const raw = JSON.stringify(state)
      if (before !== raw) localStorage.setItem(KEY, raw)
      snapshots.set(state, raw)
      memoryFallback = null
      return true
    } catch {
      memoryFallback = state
      return false
    }
  }

  function reset(state) {
    if (state && stale(state)) return null
    memoryFallback = null
    try { localStorage.removeItem(KEY) } catch { return null }
    const fresh = defaults()
    snapshots.set(fresh, null)
    return fresh
  }

  function event(state, type, payload) {
    state.clientSeq = (state.clientSeq ?? 0) + 1
    state.eventLog.push({
      id: `${state.anonId}:${state.clientSeq}`,
      anonId: state.anonId,
      type,
      payload,
      clientSeq: state.clientSeq,
      createdAt: new Date().toISOString(),
    })
    if (state.eventLog.length > 2000) state.eventLog = state.eventLog.slice(-2000)
    return state
  }

  function dueReviewIds(state, now = Date.now()) {
    const time = now instanceof Date ? now.getTime() : typeof now === 'number' ? now : Date.parse(now)
    return Object.entries(state?.reviews ?? {})
      .filter(([, review]) => Number.isFinite(Date.parse(review?.dueAt)) && Date.parse(review.dueAt) <= time)
      .sort((a, b) => String(a[1].dueAt).localeCompare(String(b[1].dueAt)) || a[0].localeCompare(b[0]))
      .map(([id]) => id)
  }
  function reviewQueueIds(state, now = Date.now()) {
    const sample = FI.Study.sampleIds(state, localDay(new Date(now)))
    return [...new Set([...Object.keys(state?.mistakes ?? {}), ...dueReviewIds(state, now), ...sample])]
  }
  // Older saves kept expressions only in the schedule. Keep their original
  // line even after the learner clears the queue or suspends a card.
  function savedExpressions(data) {
    const saved = { ...data.library?.saved }
    for (const [id, review] of Object.entries(data.reviews ?? {})) {
      if (id.startsWith('lib:')) saved[id] = saved[id] ?? review?.lineId ?? null
    }
    return saved
  }
  function forgetExpression(state, id) {
    if (!Object.hasOwn(state.library.saved, id)) return
    delete state.library.saved[id]
    removeReviewItem(state, id)
    event(state, 'reading_card_forgotten', { id })
  }
  // A saved reading expression is due immediately. Keep it separate from
  // the dictionary lemma, which may have a different sense or schedule.
  function addReadingCard(state, id, lineId) {
    if (!id.startsWith('lib:') || state.reviews[id]) return false
    state.library.saved[id] = state.library.saved[id] ?? lineId ?? null
    lineId = state.library.saved[id]
    const at = new Date().toISOString()
    state.reviews[id] = {
      repetitions: 0, intervalDays: 0, dueAt: at, lastReviewedAt: at,
      relearning: false, lineId,
    }
    event(state, 'reading_card_added', { id, lineId })
    return true
  }
  function rateReadingCard(state, id, known) {
    if (!state.reviews[id]) return
    if (known) resolveMistakes(state, [id], 'library')
    else {
      resetReviewAfterMiss(state, id)
      state.reviews[id].lastReviewedAt = state.reviews[id].dueAt
      event(state, 'reading_card_again', { id })
    }
    return markStudyDay(state)
  }
  function resetReviewAfterMiss(state, id, now = new Date()) {
    const prior = state.reviews?.[id]
    if (!prior) return
    const at = now.toISOString()
    state.reviews[id] = { ...prior, repetitions: 0, intervalDays: 0, dueAt: at, relearning: true }
  }
  function seedReviews(state, ids, now = new Date()) {
    state.reviews = state.reviews ?? {}
    for (const id of new Set(ids ?? [])) {
      if (state.mistakes?.[id] || state.reviews[id]) continue
      const at = now.toISOString()
      state.reviews[id] = {
        repetitions: 0, intervalDays: REVIEW_INTERVALS[0],
        dueAt: new Date(now.getTime() + REVIEW_INTERVALS[0] * 86400000).toISOString(),
        lastReviewedAt: at, relearning: false,
      }
    }
  }

  function touchGroup(state, groupId, patch) {
    const prev = state.groups[groupId] ?? { status: 'not-started', bestScore: 0, attempts: 0, completedAt: null, wrongIds: [] }
    state.groups[groupId] = { ...prev, ...patch }
    return state
  }

  // One result per course card and planned interval. Keep the latest due
  // cycle, even when a miss resets the schedule or the event log rolls over.
  function recordRecall(state, session, result) {
    if (!session.review || session.recap || session.pipelineIndex !== 1 || session.round?.isRetry) return
    const started = Date.parse(session.startedAt)
    if (!Number.isFinite(started)) return
    const missed = new Set([...result.wrongIds, ...(result.hintIds ?? []), ...(result.nearIds ?? [])])
    for (const answer of session.round.answers) {
      observe(state, 'recall', answer.itemId, started, answer.correct === true && !missed.has(answer.itemId))
    }
  }

  function observe(state, series, id, started, correct) {
    const review = state.reviews[id]
    const days = Number(review?.intervalDays)
    const due = Date.parse(review?.dueAt)
    if (!REVIEW_INTERVALS.includes(days) || review.relearning || id.startsWith('lib:') ||
        !Number.isFinite(due) || due > started) return
    const bucket = state[series][days] ??= {}
    if (bucket[id]?.[0] >= due) return false
    bucket[id] = [due, correct]
    return true
  }

  // Commit one item at a time. An interrupted correction must not repeat a
  // miss or advance an interval twice when the feedback screen is restored.
  function recordQuickAnswer(state, session, answer) {
    const q = session.quick
    const id = session.itemIds[q.index]
    if (!id || q.first[q.index] && (!q.retry || q.first[q.index].retried)) return
    const success = answer.correct === true && !answer.hintUsed && !answer.near
    if (q.retry) {
      Object.assign(q.first[q.index], { retried: true, corrected: success })
    } else {
      const sampled = observe(state, 'unaided', id, Date.parse(session.startedAt), success)
      const after = sampled ? state.reviews[id]?.lastMethod : undefined
      q.first.push({ id, mode: session.phase, dueSample: sampled === true, correct: success, helped: !!answer.hintUsed, after })
      if (!success) {
        const prior = state.mistakes[id] ?? { count: 0, groupId: session.groupId }
        state.mistakes[id] = { ...prior, count: prior.count + 1, mode: session.phase, lastWrongAt: new Date().toISOString() }
        resetReviewAfterMiss(state, id)
      }
    }
    if (success) resolveMistakes(state, [id], 'quick')
  }

  /** Shared bookkeeping for every practice round. Wrong answers feed the
      mistake book; a retry round never lowers the best full-group score. */
  function applyRound(state, session, r) {
    recordRecall(state, session, r)
    for (const id of r.wrongIds) {
      const m = state.mistakes[id] ?? { count: 0, lastWrongAt: null, groupId: session.groupId }
      state.mistakes[id] = { ...m, count: m.count + 1, lastWrongAt: new Date().toISOString(), groupId: session.groupId, mode: r.mode }
      resetReviewAfterMiss(state, id)
    }
    // Mistake-review sessions use a virtual group id. They feed the shared
    // mistake book and event log, but must never create group progress.
    if (!session.review) {
      const prev = state.groups[session.groupId] ?? {}
      touchGroup(state, session.groupId, {
        status: prev.status === 'completed' ? 'completed' : 'in-progress',
        attempts: (prev.attempts ?? 0) + 1,
        bestScore: r.fullRound ? Math.max(prev.bestScore ?? 0, r.percent) : (prev.bestScore ?? 0),
        wrongIds: r.wrongIds,
      })
      FI.Study.reward(state, session, r)
    }
    // Persist only the identifier and unaided outcome. Never put raw typed
    // text or answer choices into portable analytics. A match can end in
    // success after a mismatch, so wrongIds takes precedence over correct.
    const missed = new Set([...r.wrongIds,...(r.hintIds ?? []),...(r.nearIds ?? [])])
    const samples = session.round?.isRetry ? [] : (session.round?.answers ?? []).map(a => ({
      // Retain a distractor ID only for a genuinely incorrect selection.
      // Neither typed text nor the displayed answer is stored.
      ...(a.chosenId && a.chosenId !== a.itemId && !a.correct ? {confusedWith:a.chosenId} : {}),
      id:a.itemId, mode:r.mode, ok:a.correct === true && !a.hintUsed && !a.near && !missed.has(a.itemId),
    }))
    event(state, `${r.mode}_round`, {
      samples,
      groupId: session.groupId,
      attempt: session.attempt,
      retry: !!session.round?.isRetry,
      total: r.total,
      correct: r.correct,
      wrongIds: r.wrongIds,
    })
    return { total: r.total, correct: r.correct, wrongIds: r.wrongIds, percent: r.percent }
  }

  /** Kept for the domain test harness and the legacy three-step flow. */
  function recordChoice(state, session) {
    const total = session.choiceAnswers.length
    const correct = session.choiceAnswers.filter((a) => a.correct).length
    const wrongIds = [...new Set(session.choiceAnswers.filter((a) => !a.correct).map((a) => a.itemId))]
    return applyRound(state, session, {
      mode: 'choice', total, correct, wrongIds,
      percent: Math.round((correct / total) * 100),
      fullRound: session.scopeIds.length === session.itemIds.length,
    })
  }

  /** One event per completed round of any mode. */
  function recordRound(state, session, result) {
    return applyRound(state, session, result)
  }

  /** Review games are a separate layer: they never touch group progress, but
      their wrong answers still feed the same mistake book and event log. */
  function recordGame(state, game, variant, result) {
    state.games = state.games ?? {}
    markStudyDay(state)
    const key = FI.gameKey(game, variant)
    const prev = state.games[key] ?? { best: 0, plays: 0, reviewed: 0, lastAt: null }
    state.games[key] = {
      best: Math.max(Number(prev.best ?? 0), Number(result.percent ?? 0)),
      plays: Number(prev.plays ?? 0) + 1,
      reviewed: Number(prev.reviewed ?? 0) + Number(result.reviewed ?? 0),
      lastAt: new Date().toISOString(),
      levels: { ...prev.levels },
    }
    if (FI.CEFR.includes(result.level)) {
      const records = state.games[key].levels
      const old = records[result.level]
      records[result.level] = { best: Math.max(old?.best ?? 0, result.percent), plays: (old?.plays ?? 0) + 1 }
    }
    for (const id of new Set(result.wrongIds ?? [])) {
      const m = state.mistakes[id] ?? { count: 0, lastWrongAt: null, groupId: key }
      state.mistakes[id] = { ...m, count: m.count + 1, lastWrongAt: new Date().toISOString(), groupId: key }
      resetReviewAfterMiss(state, id)
    }
    if (game === 'weak') {
      const missed = new Set(result.wrongIds)
      const corrected = (result.correctIds ?? []).filter(id =>
        !missed.has(id) && (state.mistakes[id] || state.reviews[id]?.relearning))
      if (corrected.length) resolveMistakes(state, corrected, 'weak')
    }
    event(state, 'game_round', {
      game, level: result.level, variant: variant ?? null,
      total: result.total, correct: result.correct,
      percent: result.percent, wrongIds: result.wrongIds ?? [],
    })
    return state.games[key]
  }

  /** Correct review cards leave the mistake book and get their next interval. */
  function resolveMistakes(state, ids, source = 'review') {
    const completed = []
    const removed = []
    const now = new Date()
    state.reviews = state.reviews ?? {}
    for (const id of new Set(ids ?? [])) {
      if (Object.prototype.hasOwnProperty.call(state.mistakes, id)) {
        delete state.mistakes[id]
        removed.push(id)
      }
      const prior = state.reviews[id]
      const repetitions = prior && !prior.relearning && Number(prior.intervalDays) > 0
        ? Number(prior.repetitions) + 1 : 0
      // Legacy cards can have many repetitions while capped at 30 days.
      // Advance from the observed interval, never skip the first 90-day review.
      const step = repetitions ? REVIEW_INTERVALS.indexOf(Number(prior.intervalDays)) + 1 : 0
      // After repeated independent misses, hold the interval at three days
      // until there is evidence of recovery. Preserve the existing one-day
      // reset, and resume the normal ladder after two recent successes.
      const skills = id.startsWith('lib:') ? null : FI.Study.mastery(state,id)
      const struggling = skills && ['recognition','listening','spelling','usage'].some(key => {
        const recent = skills[key].slice(0,3)
        return recent.filter(ok => !ok).length >= 2
      })
      const intervalDays = REVIEW_INTERVALS[Math.min(step, struggling ? 1 : REVIEW_INTERVALS.length - 1)]
      const at = now.toISOString()
      state.reviews[id] = {
        ...(prior?.lineId ? { lineId: prior.lineId } : {}),
        ...(source === 'review' || source === 'quick' ? { lastMethod: source === 'review' ? 'full' : source } : {}),
        repetitions, intervalDays,
        dueAt: new Date(now.getTime() + intervalDays * 86400000).toISOString(),
        lastReviewedAt: at, relearning: false,
      }
      completed.push(id)
    }
    if (removed.length) event(state, 'mistake_resolved', { source, ids: removed })
    if (completed.length) event(state, 'review_scheduled', {
      source, ids: completed,
      intervals: Object.fromEntries(completed.map((id) => [id, state.reviews[id].intervalDays])),
    })
    return completed
  }

  function clearMistakes(state, visibleIds = null) {
    const due = new Set(dueReviewIds(state))
    const ids = reviewQueueIds(state).filter(id => !visibleIds || visibleIds.has(id))
    if (state.startSample) state.startSample.ids = state.startSample.ids.filter(id => !ids.includes(id))
    for (const id of ids) {
      delete state.mistakes[id]
      if (due.has(id)) delete state.reviews[id]
    }
    if (ids.length) event(state, 'mistake_cleared', { ids })
    return ids
  }

  function removeReviewItem(state, id) {
    const existed = Boolean(state.mistakes?.[id] || state.reviews?.[id] || state.startSample?.ids.includes(id))
    if (state.startSample) state.startSample.ids = state.startSample.ids.filter(x => x !== id)
    delete state.mistakes[id]
    if (state.reviews) delete state.reviews[id]
    if (existed) event(state, 'review_removed', { id })
    return existed
  }

  /** Groups finished on the current local day. The log rolls over by itself,
      so nothing has to be reset by a timer or by the learner. */
  function todayGroups(state, day = localDay()) {
    const log = state?.todayLog
    if (!log || log.day !== day) return []
    return Array.isArray(log.groups) ? log.groups : []
  }
  // An overwrite must replace the previous learner's tally. Merge only
  // distinct completions for the current local day, including older exports.
  function importedToday(data, local) {
    const day = localDay()
    const ids = data.todayLog ? todayGroups(data, day) : Object.keys(data.groups)
      .filter(id => localDay(new Date(data.groups[id].completedAt)) === day)
    const valid = ids.filter(id => data.groups[id]?.status === 'completed')
    return { day, groups: [...new Set([...todayGroups(local, day), ...valid])] }
  }
  function logToday(state, groupId, day = localDay()) {
    const groups = todayGroups(state, day)
    if (!groups.includes(groupId)) groups.push(groupId)
    state.todayLog = { day, groups }
    return groups
  }

  function recordComplete(state, session) {
    if (!session.review) {
      const wasComplete = state.groups[session.groupId]?.status === 'completed'
      const choiceBest = state.groups[session.groupId]?.bestScore ?? 0
      const perMode = session.results ?? {}
      const summary = FI.Study.summary(session)
      const percents = Object.values(perMode).map((r) => Number(r.percent ?? 0))
      touchGroup(state, session.groupId, {
        status: 'completed',
        completedAt: new Date().toISOString(),
        lastAccuracy: summary.accuracy, lastScoreAt: new Date().toISOString(),
        bestScore: Math.max(choiceBest, session.clozePercent ?? 0, ...percents),
        wrongIds: session.corrections ? summary.pending : session.lastWrongIds ?? [],
      })
      logToday(state, session.groupId)
      seedReviews(state, session.itemIds)
      event(state, 'group_completed', {
        firstCompletion: !wasComplete,
        activeMs: session.activeMs ?? 0, kind: session.kind, total: session.itemIds?.length ?? 0,
        groupId: session.groupId,
        choicePercent: perMode.choice?.percent ?? session.choicePercent ?? 0,
        clozePercent: perMode.cloze?.percent ?? session.clozePercent ?? 0,
        retries: session.retryCount ?? 0,
        firstAccuracy: summary.accuracy,
        corrected: summary.corrected.length,
        modes: Object.fromEntries(Object.entries(perMode).map(([k, v]) => [k, v.percent])),
      })
    }
    release(state, session.groupId)
    return state
  }

  /* ── portable progress file ───────────────────────────────── */
  function portableData(state) {
    return {
      preferences: state.preferences,
      todayLog: state.todayLog,
      onboarded: state.onboarded === true,
      starUnit: 'whole',
      palSpending: state.palSpending ?? {},
      groups: state.groups,
      library: state.library ?? { read: {} },
      games: state.games ?? {},
      mistakes: state.mistakes,
      reviews: state.reviews ?? {},
      recall: state.recall ?? {},
      unaided: state.unaided ?? {},
      scenes: state.scenes ?? {},
      badgeDates: state.badgeDates ?? {},
      courseChecks: state.courseChecks ?? {},
      streak: normalizeStreak(state.streak),
      // A merge can temporarily hold two full logs. Keep portable files
      // importable under the same retention limit as ordinary study events.
      eventLog: state.eventLog.slice(-2000),
      clientSeq: state.clientSeq,
    }
  }
  async function checksum(text) {
    const bytes = new TextEncoder().encode(text)
    if (window.crypto?.subtle?.digest) {
      try {
        const buf = await window.crypto.subtle.digest('SHA-256', bytes)
        return `sha256:${[...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')}`
      } catch { /* fall through */ }
    }
    let h = 2166136261
    for (const b of bytes) { h ^= b; h = Math.imul(h, 16777619) }
    return `fnv1a:${(h >>> 0).toString(16)}`
  }
  async function buildExport(state) {
    const data = portableData(state)
    const canonical = JSON.stringify(data)
    const file = {
      format: 'finnish-learn-progress',
      schema: 1,
      exportedAt: new Date().toISOString(),
      contentVersion: state.contentVersion,
      anonId: state.anonId,
      checksum: await checksum(canonical),
      data,
    }
    return { file, text: `${JSON.stringify(file, null, 2)}\n` }
  }
  function parseImport(text) {
    // `errorKey` is resolved through the interface dictionary in main.js;
    // `error` keeps the legacy Chinese text for callers without i18n.
    const fail = (key, legacy) => ({ ok: false, errorKey: key, error: legacy })
    if (typeof text !== 'string' || text.length > 10 * 1024 * 1024) {
      return fail('import.err.tooLarge', '进度文件超过 10 MB')
    }
    let file
    try { file = JSON.parse(text) } catch { return fail('import.err.notJson', '不是合法的 JSON 文件') }
    if (!file || typeof file !== 'object' || Array.isArray(file)) return fail('import.err.invalid', '进度文件结构无效')
    if (file.format !== 'finnish-learn-progress') return fail('import.err.format', '不是本产品的进度文件（format 不匹配）')
    if (file.schema !== 1) return fail('import.err.schema', '不支持的进度文件版本')
    const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)
    if (!isRecord(file.data)) return fail('import.err.noData', '缺少 data 字段')
    const data = file.data
    const unsafeKey = (obj) => Object.keys(obj).some((key) => ['__proto__', 'prototype', 'constructor'].includes(key))
    for (const key of ['groups', 'mistakes', 'eventLog']) {
      const valid = key === 'eventLog' ? Array.isArray(data[key]) : isRecord(data[key])
      if (!valid) {
        return { ok: false, errorKey: 'import.err.noField', errorParams: { key }, error: `data.${key} 缺失或格式无效` }
      }
    }
    if (data.reviews != null && (!isRecord(data.reviews) || Object.keys(data.reviews).length > 10000 || unsafeKey(data.reviews))) {
      return fail('import.err.invalid', '间隔复习记录格式无效')
    }
    if (data.courseChecks != null && !validChecks(data.courseChecks)) return fail('import.err.invalid', '课程测验数据无效')
    if (data.badgeDates != null && !validBadgeDates(data.badgeDates)) return fail('import.err.invalid', '勋章记录格式无效')
    if (data.scenes != null && (!isRecord(data.scenes) || unsafeKey(data.scenes) ||
        Object.entries(data.scenes).some(([key, value]) => !FI.scenes.some(scene => scene.id === key) ||
          !['done','skip'].includes(value)))) return fail('import.err.invalid', '情境任务记录格式无效')
    for (const series of [data.recall, data.unaided]) {
      if (series == null) continue
      if (!isRecord(series) || Object.entries(series).some(([days, bucket]) =>
        !REVIEW_INTERVALS.map(String).includes(days) || !isRecord(bucket) || unsafeKey(bucket) ||
        Object.keys(bucket).length > 10000 || Object.values(bucket).some(sample =>
          !Array.isArray(sample) || sample.length !== 2 || !Number.isSafeInteger(sample[0]) || typeof sample[1] !== 'boolean'))) {
        return fail('import.err.invalid', '记忆曲线记录格式无效')
      }
    }
    if (Object.keys(data.groups).length > 10000 || Object.keys(data.mistakes).length > 10000 || data.eventLog.length > 2000) {
      return fail('import.err.invalid', '进度文件记录数量超出上限')
    }
    if (unsafeKey(data.groups) || unsafeKey(data.mistakes)) return fail('import.err.invalid', '进度文件包含无效记录标识')
    if (data.starUnit != null && data.starUnit !== 'whole') return fail('import.err.invalid', '星星记录格式无效')
    if (data.palSpending !== undefined && (!data.palSpending || typeof data.palSpending !== 'object' ||
        Array.isArray(data.palSpending) || Object.entries(data.palSpending).some(([id,n]) =>
          !/^[a-f0-9-]{36}$/.test(id) || !Number.isSafeInteger(n) || n<1 || n>16))) {
      return fail('import.err.invalid', '星星消费记录无效')
    }
    const maxStars = data.starUnit === 'whole' ? 3 : 300
    for (const group of Object.values(data.groups)) {
      if (group?.stars != null && (!isRecord(group.stars) ||
          Object.entries(group.stars).some(([mode, n]) => !FI.PRACTICE_MODES.includes(mode) ||
            !Number.isInteger(n) || n < 0 || n > maxStars))) {
        return fail('import.err.invalid', '星星记录格式无效')
      }
      if (!isRecord(group) || !['not-started', 'in-progress', 'completed'].includes(group.status) ||
          (group.lastScoreAt != null && !Number.isFinite(Date.parse(group.lastScoreAt))) ||
          (group.lastAccuracy != null && (!Number.isFinite(group.lastAccuracy) || group.lastAccuracy < 0 || group.lastAccuracy > 100)) ||
          !Number.isFinite(Number(group.bestScore ?? 0)) || Number(group.bestScore ?? 0) < 0 || Number(group.bestScore ?? 0) > 100 ||
          !Number.isFinite(Number(group.attempts ?? 0)) || Number(group.attempts ?? 0) < 0 ||
          (group.wrongIds != null && !Array.isArray(group.wrongIds))) {
        return fail('import.err.invalid', '分组进度记录格式无效')
      }
    }
    for (const mistake of Object.values(data.mistakes)) {
      if (!isRecord(mistake) || !Number.isFinite(Number(mistake.count))) {
        return fail('import.err.invalid', '错词记录格式无效')
      }
    }
    for (const review of Object.values(data.reviews ?? {})) {
      if (!isRecord(review) || !Number.isInteger(Number(review.repetitions)) || Number(review.repetitions) < 0 ||
          (review.lineId != null && typeof review.lineId !== 'string') ||
          (review.lastMethod != null && !['full', 'quick'].includes(review.lastMethod)) ||
          !Number.isInteger(Number(review.intervalDays)) || ![0, ...REVIEW_INTERVALS].includes(Number(review.intervalDays)) ||
          !Number.isFinite(Date.parse(review.dueAt)) || !Number.isFinite(Date.parse(review.lastReviewedAt)) ||
          (review.relearning != null && typeof review.relearning !== 'boolean')) {
        return fail('import.err.invalid', '间隔复习记录格式无效')
      }
    }
    if (data.games != null && (!isRecord(data.games) || unsafeKey(data.games))) return fail('import.err.invalid', '游戏进度格式无效')
    for (const game of Object.values(data.games ?? {})) {
      if (!isRecord(game) || game.levels != null && (!isRecord(game.levels) ||
        Object.entries(game.levels).some(([level, rec]) => !FI.CEFR.includes(level) || !isRecord(rec) ||
          !Number.isFinite(rec.best) || rec.best < 0 || rec.best > 100 || !Number.isSafeInteger(rec.plays) || rec.plays < 0))) {
        return fail('import.err.invalid', '游戏分级记录格式无效')
      }
    }
    if (data.library != null && (!isRecord(data.library) || (data.library.read != null && (!isRecord(data.library.read) || unsafeKey(data.library.read))))) {
      return fail('import.err.invalid', '阅读进度格式无效')
    }
    const log = data.todayLog
    if (log != null && (!isRecord(log) || (log.day != null && !/^\d{4}-\d{2}-\d{2}$/.test(log.day)) ||
        !Array.isArray(log.groups) || log.groups.length > 10000 || log.groups.some(id => typeof id !== 'string'))) {
      return fail('import.err.invalid', '每日学习记录格式无效')
    }
    // Store only chapter identifiers and timestamps. User-supplied HTML
    // from an import must never become reader content.
    for (const key of ['marks','visits','shortReads']) {
      const records = data.library?.[key]
      if (records == null) continue
      if (!isRecord(records) || unsafeKey(records) || Object.keys(records).length > 10000 ||
          Object.values(records).some(row => {
            const time = key === 'marks' ? row?.at : row
            return !Number.isSafeInteger(time) || time < 0 || time > 8640000000000000 ||
              (key === 'marks' && typeof row.saved !== 'boolean')
          })) return fail('import.err.invalid','阅读历史格式无效')
    }
    const days = data.library?.days
    if (days != null && (!isRecord(days) ||
        Object.entries(days).some(([day, value]) => !/^\d{4}-\d{2}-\d{2}$/.test(day) || value !== true))) {
      return fail('import.err.invalid', '阅读日期格式无效')
    }
    const scores = data.library?.scores
    const positions = data.library?.positions
    if (scores != null && (!isRecord(scores) || unsafeKey(scores) ||
        Object.values(scores).some(n => !Number.isInteger(n) || n < 0 || n > 3))) {
      return fail('import.err.invalid', '阅读星星格式无效')
    }
    if (positions != null && (!isRecord(positions) || unsafeKey(positions) ||
        Object.values(positions).some(id => typeof id !== 'string'))) {
      return fail('import.err.invalid', '章节位置格式无效')
    }
    const saved = data.library?.saved
    if (saved != null && (!isRecord(saved) || Object.keys(saved).length > 10000 ||
        Object.entries(saved).some(([id, line]) => !id.startsWith('lib:') || (line !== null && typeof line !== 'string')))) {
      return fail('import.err.invalid', '文库生词记录格式无效')
    }
    const position = data.library?.position
    if (position != null && (!isRecord(position) || typeof position.textId !== 'string' ||
        typeof position.lineId !== 'string' || !Number.isFinite(Date.parse(position.updatedAt)))) {
      return fail('import.err.invalid', '阅读位置格式无效')
    }
    if (data.preferences != null && !isRecord(data.preferences)) return fail('import.err.invalid', '偏好设置格式无效')
    if (data.eventLog.some((event) => !isRecord(event) || typeof event.type !== 'string' ||
        // Imported counters feed Math.max during merge. An invalid value
        // could otherwise break the IDs of all subsequent learning events.
        (event.clientSeq != null && (!Number.isSafeInteger(event.clientSeq) ||
          event.clientSeq < 0 || event.clientSeq >= Number.MAX_SAFE_INTEGER)))) {
      return fail('import.err.invalid', '学习事件记录格式无效')
    }
    return { ok: true, file }
  }
  async function verifyChecksum(file) {
    if (!file.checksum) return true
    const got = await checksum(JSON.stringify(file.data))
    return got === file.checksum
  }
  function diff(state, file) {
    const incoming = file.data.groups ?? {}
    const events = Array.isArray(file.data.eventLog) ? file.data.eventLog : []
    const seen = new Set(state.eventLog.map((e) => e.id ?? `${e.anonId}:${e.clientSeq}`))
    let upgraded = 0, conflicts = 0, newGroups = 0
    for (const [id, g] of Object.entries(incoming)) {
      const local = state.groups[id]
      if (!local) { newGroups++; continue }
      if (RANK[g.status] > RANK[local.status]) upgraded++
      else if (g.bestScore !== local.bestScore) conflicts++
    }
    return {
      newGroups,
      upgraded,
      conflicts,
      incomingGroups: Object.keys(incoming).length,
      newEvents: events.filter((e) => !seen.has(e.id ?? `${e.anonId}:${e.clientSeq}`)).length,
      mistakeItems: Object.keys(file.data.mistakes ?? {}).length,
      reviewItems: Object.keys(file.data.reviews ?? {}).length,
      contentMismatch: file.contentVersion !== state.contentVersion,
    }
  }
  function merge(state, file) {
    // The previous download describes a different profile. Retaining that
    // date after combining devices could suppress the next backup reminder.
    state.lastExportedAt = null
    const data = file.data
    // Restoring an older course backup must not refund items still owned
    // by the local companion. Re-importing the same receipt is idempotent.
    state.palSpending = {...data.palSpending,...state.palSpending}
    for (const [id, g] of Object.entries(wholeStarGroups(data))) {
      const local = state.groups[id]
      if (!local) { state.groups[id] = { ...g }; continue }
      const winner = RANK[g.status] >= RANK[local.status] ? g : local
      const latest = (g.lastScoreAt ?? '') > (local.lastScoreAt ?? '') ? g : local
      state.groups[id] = {
        ...winner,
        lastScoreAt: latest.lastScoreAt, lastAccuracy: latest.lastAccuracy,
        stars: FI.Study.mergeStars(local.stars, g.stars),
        bestScore: Math.max(Number(local.bestScore ?? 0), Number(g.bestScore ?? 0)),
        attempts: Math.max(Number(local.attempts ?? 0), Number(g.attempts ?? 0)),
        completedAt: [local.completedAt, g.completedAt].filter(Boolean).sort()[0] ?? null,
        wrongIds: [...new Set([...(local.wrongIds ?? []), ...(g.wrongIds ?? [])])],
      }
    }
    for (const [key, rec] of Object.entries(data.games ?? {})) {
      const local = state.games[key]
      const levels = { ...local?.levels }
      for (const [level, entry] of Object.entries(rec.levels ?? {})) {
        levels[level] = { best: Math.max(levels[level]?.best ?? 0, entry.best), plays: Math.max(levels[level]?.plays ?? 0, entry.plays) }
      }
      state.games[key] = local
        ? { levels, best: Math.max(Number(local.best ?? 0), Number(rec.best ?? 0)),
            plays: Math.max(Number(local.plays ?? 0), Number(rec.plays ?? 0)),
            reviewed: Math.max(Number(local.reviewed ?? 0), Number(rec.reviewed ?? 0)),
            lastAt: [local.lastAt, rec.lastAt].filter(Boolean).sort().pop() ?? null }
        : { ...rec }
    }
    for (const [id, m] of Object.entries(data.mistakes ?? {})) {
      const local = state.mistakes[id]
      state.mistakes[id] = local
        ? { ...local, mode: m.lastWrongAt > local.lastWrongAt ? m.mode : local.mode, count: Math.max(Number(local.count ?? 0), Number(m.count ?? 0)), lastWrongAt: [local.lastWrongAt, m.lastWrongAt].filter(Boolean).sort().pop() ?? null }
        : { ...m }
    }
    state.reviews = state.reviews ?? {}
    for (const [id, rec] of Object.entries(data.reviews ?? {})) {
      const local = state.reviews[id]
      if (!local || Date.parse(rec.lastReviewedAt) > Date.parse(local.lastReviewedAt)) {
        state.reviews[id] = { ...rec }
      }
    }
    for (const key of ['recall', 'unaided']) {
      for (const [days, bucket] of Object.entries(data[key] ?? {})) {
        const local = state[key][days] ??= {}
        for (const [id, sample] of Object.entries(bucket)) {
          if (!local[id] || sample[0] > local[id][0]) local[id] = sample.slice()
        }
      }
    }
    for (const [id, value] of Object.entries(data.scenes ?? {})) {
      if (state.scenes[id] !== 'done') state.scenes[id] = value
    }
    for (const [id, mistake] of Object.entries(state.mistakes)) {
      const reviewedAt = Date.parse(state.reviews[id]?.lastReviewedAt)
      const missedAt = Date.parse(mistake.lastWrongAt)
      if (Number.isFinite(reviewedAt) && Number.isFinite(missedAt) && reviewedAt >= missedAt) {
        delete state.mistakes[id]
      } else if (state.reviews[id]) {
        resetReviewAfterMiss(state, id)
      }
    }
    for (const id of Object.keys(data.library?.read ?? {})) {
      if (!state.library.read[id]) state.library.read[id] = data.library.read[id]
    }
    state.todayLog = importedToday(data, state)
    // Last change wins for bookmarks, including explicit removals. Replaying
    // a backup must not resurrect a sentence removed on another device.
    for (const key of ['marks','visits','shortReads']) {
      const local = state.library[key] ??= {}
      const at = row => (key === 'marks' ? row?.at : row) ?? -1
      for (const [id,value] of Object.entries(data.library?.[key] ?? {})) {
        if (at(value) > at(local[id])) local[id] = value
      }
    }
    state.library.days = { ...data.library?.days, ...state.library.days }
    state.library.scores ??= {}
    for (const [id, score] of Object.entries(data.library?.scores ?? {})) {
      state.library.scores[id] = Math.max(state.library.scores[id] ?? 0, score)
    }
    state.library.positions = { ...data.library?.positions, ...state.library.positions }
    state.library.saved = { ...savedExpressions(data), ...state.library.saved }
    const position = data.library?.position
    if (position && (!state.library.position || Date.parse(position.updatedAt) > Date.parse(state.library.position.updatedAt))) {
      state.library.position = { ...position }
      state.library.positions[position.textId] = position.lineId
    }
    if (data.streak) mergeStreak(state, data.streak)
    state.courseChecks ??= {}
    for (const [level, score] of Object.entries(data.courseChecks ?? {})) {
      state.courseChecks[level] = Math.max(state.courseChecks[level] ?? 0, score)
    }
    state.badgeDates ??= {}
    for (const [id, date] of Object.entries(data.badgeDates ?? {})) {
      const local = state.badgeDates[id]
      if (!local || (date !== true && (local === true || date < local))) state.badgeDates[id] = date
    }
    const seen = new Set(state.eventLog.map((e) => e.id ?? `${e.anonId}:${e.clientSeq}`))
    for (const e of data.eventLog ?? []) {
      const key = e.id ?? `${e.anonId}:${e.clientSeq}`
      if (!seen.has(key)) { state.eventLog.push(e); seen.add(key) }
    }
    state.eventLog.sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)))
    // Preserve the highest sequence even when its event ages out. Imported
    // events share the same retention limit as actions on this device.
    for (const e of state.eventLog) state.clientSeq = Math.max(state.clientSeq ?? 0, Number(e.clientSeq ?? 0))
    state.eventLog = state.eventLog.slice(-2000)
    return state
  }
  function overwrite(state, file) {
    state.lastExportedAt = null
    const data = file.data
    // Restoring an older course backup must not refund items still owned
    // by the local companion. Re-importing the same receipt is idempotent.
    state.palSpending = {...data.palSpending,...state.palSpending}
    state.groups = JSON.parse(JSON.stringify(wholeStarGroups(data)))
    state.todayLog = importedToday(data)
    state.library = { ...(data.library ?? {}), read: { ...data.library?.read }, saved: savedExpressions(data) }
    state.games = JSON.parse(JSON.stringify(data.games ?? {}))
    state.mistakes = JSON.parse(JSON.stringify(data.mistakes ?? {}))
    state.reviews = JSON.parse(JSON.stringify(data.reviews ?? {}))
    state.recall = JSON.parse(JSON.stringify(data.recall ?? {}))
    state.unaided = JSON.parse(JSON.stringify(data.unaided ?? {}))
    state.scenes = { ...data.scenes }
    state.courseChecks = { ...data.courseChecks }
    state.badgeDates = { ...data.badgeDates }
    state.streak = normalizeStreak(data.streak)
    state.eventLog = JSON.parse(JSON.stringify(Array.isArray(data.eventLog) ? data.eventLog : []))
    state.clientSeq = state.eventLog.reduce((m, e) => Math.max(m, Number(e.clientSeq ?? 0)), 0)
    // Overwrite restores the saved starting point. A merge keeps the local one.
    delete state.startSample
    state.preferences = FI.sanitizePrefs
      ? FI.sanitizePrefs({ ...state.preferences, targetGroupId: null, dailyGoal: 1, ...(data.preferences ?? {}) })
      : state.preferences
    if (data.onboarded === true) state.onboarded = true
    state.session = null
    state.checkpoints = {}
    state.paused = false
    return state
  }

  FI.Store = { KEY, REVIEW_ID, checkpoint, activate, release, stale, reviewIntervals: Object.freeze(REVIEW_INTERVALS), load, save, reset, event, touchGroup, recordChoice, recordRound, recordQuickAnswer, recordGame, resolveMistakes, clearMistakes, removeReviewItem, dueReviewIds, reviewQueueIds, addReadingCard, forgetExpression, rateReadingCard, recordComplete, todayGroups, logToday, buildExport, parseImport, verifyChecksum, diff, merge, overwrite, takeContentMigration: () => { const n = contentMigrationNotice; contentMigrationNotice = null; return n } }
})()
