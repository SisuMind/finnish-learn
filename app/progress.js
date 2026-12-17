/* Derived learning progress. Store first award dates separately because
   later review answers and removals can change the underlying evidence. */
(function () {
  const FI = window.FI
  const groups = window.FI_DATA.groups.groups
  const courseIds = new Set(groups.flatMap(group => group.itemIds))

  function counts(state) {
    const words = new Set()
    let completed = 0
    for (const group of groups) {
      if (state.groups[group.id]?.status !== 'completed') continue
      completed++
      if (group.kind === 'word') for (const id of group.itemIds) words.add(id)
    }
    return { completed, words: words.size }
  }

  const stops = [
    ['Helsinki', '赫尔辛基', 'Helsinkiin', 0],
    ['Porvoo', '波尔沃', 'Porvooseen', 3],
    ['Tampere', '坦佩雷', 'Tampereelle', 10],
    ['Oulu', '奥卢', 'Ouluun', 30],
    ['Rovaniemi', '罗瓦涅米', 'Rovaniemelle', 60],
    ['Inari', '伊纳里', 'Inariin', 100],
  ].map(([name, zh, to, day], index) => ({ name, zh, day, index, greeting: `Tervetuloa ${to}!` }))

  function journey(state) {
    const { days, total } = FI.Streak.streakStats(state)
    const current = stops.filter(s => s.day <= total).at(-1)
    const next = stops[current.index + 1]
    const percent = next ? 100 * (total - current.day) / (next.day - current.day) : 100
    return { days, total, current, next, percent, remaining: next ? next.day - total : 0 }
  }

  const categories = ['course', 'vocab', 'habit', 'reading', 'recall', 'games']
  function badges(state, { completed, words } = counts(state)) {
    const played = new Set()
    let perfect = false
    for (const game of [...FI.GAMES, 'weak']) {
      const variants = FI.gameVariants(game)
      for (const variant of variants.length ? variants : [null]) {
        const record = state.games[FI.gameKey(game, variant)]
        if (!(record?.plays > 0)) continue
        played.add(game)
        if (game !== 'flashcard' && record.best === 100) perfect = true
      }
    }
    const { current, longest, total } = FI.Streak.streakStats(state)
    const read = Object.values(state.library.read).filter(Boolean).length
    const saved = Object.keys(state.library.saved ?? {}).length
    // A badge counts each card once per interval, using its newer observation.
    const samples = days => {
      const latest = new Map(Object.entries(state.recall?.[days] ?? {}))
      for (const [id, sample] of Object.entries(state.unaided?.[days] ?? {})) {
        if (!latest.has(id) || sample[0] >= latest.get(id)[0]) latest.set(id, sample)
      }
      return [...latest].filter(([id]) => courseIds.has(id))
    }
    const correct = days => samples(days).filter(([, value]) => value[1] === true).length
    const reviewed = FI.Store.reviewIntervals.some(days => samples(days).length)
    const badge = (category, id, icon, value, goal) => {
      value = Math.max(0, Math.floor(Number(value) || 0))
      const date = state.badgeDates?.[id]
      const earned = Boolean(date) || value >= goal
      return { id, icon, category, date, earned, value: earned ? goal : value, goal }
    }
    return [
      badge('course', 'start', 'sparkles', completed, 1),
      badge('course', 'stars', 'star', FI.Study.totalStars(state), 30),
      badge('course', 'groups30', 'layers', completed, 30),
      badge('course', 'groups100', 'medal', completed, 100),
      badge('vocab', 'words', 'layers', words, 50),
      badge('vocab', 'words100', 'codex', words, 100),
      badge('vocab', 'words300', 'book', words, 300),
      badge('vocab', 'words500', 'globe', words, 500),
      // Keep a completed streak, but show a learner the live run while working towards it.
      badge('habit', 'week', 'flame', longest >= 7 ? longest : current, 7),
      badge('habit', 'days14', 'calendar', total, 14),
      badge('habit', 'days60', 'today', total, 60),
      badge('habit', 'days180', 'moon', total, 180),
      badge('reading', 'read', 'book', read, 3),
      badge('reading', 'read10', 'articles', read, 10),
      badge('reading', 'read20', 'globe', read, 20),
      badge('reading', 'saved10', 'bookmark', saved, 10),
      badge('recall', 'firstDue', 'refresh', Number(reviewed), 1),
      badge('recall', 'weekRecall', 'check', correct(7), 10),
      badge('recall', 'longRecall', 'clock', correct(14), 20),
      badge('recall', 'month', 'calendar', Number(samples(30).length > 0), 1),
      badge('games', 'play', 'games', played.size, 1),
      badge('games', 'variety', 'target', played.size, 3),
      badge('games', 'perfect', 'trophy', Number(perfect), 1),
      badge('games', 'drill', 'zap', state.games[FI.gameKey('weak')]?.plays ?? 0, 10),
    ]
  }

  // A boolean records an achievement from an older backup without inventing a date.
  function award(state, date = true) {
    state.badgeDates ??= {}
    const fresh = badges(state).filter(b => b.earned && !b.date)
    for (const b of fresh) state.badgeDates[b.id] = date
    return fresh
  }

  function memory(state, now = Date.now()) {
    const series = name => FI.Store.reviewIntervals.map(days => {
      const samples = Object.entries(state[name]?.[days] ?? {}).filter(([id]) => courseIds.has(id))
      const correct = samples.filter(([, sample]) => sample[1] === true).length
      const total = samples.length
      return { days, correct, total, rate: total ? Math.round(correct * 100 / total) : null, cards: 0 }
    })
    const points = series('recall')
    const unaided = series('unaided')
    const dueIds = []
    let next = null, relearning = 0, longer = 0
    for (const [id, review] of Object.entries(state.reviews)) {
      if (!courseIds.has(id)) continue
      const due = Date.parse(review.dueAt)
      if (due <= now) dueIds.push(id)
      else if (due > now && (next === null || due < next)) next = due
      const point = points.find(p => p.days === Number(review.intervalDays))
      if (!point || review.relearning) { relearning++; continue }
      point.cards++
      if (point.days >= 7) longer++
    }
    return { points, unaided, longer, relearning, dueIds, next }
  }

  FI.Progress = { counts, badges, memory, categories, award, journey, stops }
})()
