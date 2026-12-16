/* Read-only projections. Badges follow durable records so restoring a backup
   needs neither a second award ledger nor a replay of the activity log. */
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
    const month = Object.keys(state.recall?.[30] ?? {}).some(id => courseIds.has(id))
    const badge = (id, icon, tone, value, goal) => ({
      id, icon, tone, value: Math.min(value, goal), goal, earned: value >= goal,
    })
    return [
      badge('start', 'sparkles', 'sea', completed, 1),
      badge('stars', 'star', 'sun', FI.Study.totalStars(state), 30),
      badge('words', 'layers', 'sky', words, 50),
      badge('play', 'games', 'sky', played.size, 1),
      badge('variety', 'target', 'sea', played.size, 3),
      badge('perfect', 'trophy', 'sun', Number(perfect), 1),
      badge('read', 'book', 'sea', Object.values(state.library.read).filter(Boolean).length, 3),
      badge('week', 'flame', 'sun', state.streak.longest, 7),
      badge('month', 'calendar', 'sky', Number(month), 1),
    ]
  }

  function memory(state, now = Date.now()) {
    const points = FI.Store.reviewIntervals.map(days => {
      const samples = Object.entries(state.recall?.[days] ?? {}).filter(([id]) => courseIds.has(id))
      const correct = samples.filter(([, sample]) => sample[1] === true).length
      const total = samples.length
      return { days, correct, total, rate: total ? Math.round(correct * 100 / total) : null, cards: 0 }
    })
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
    return { points, longer, relearning, dueIds, next }
  }

  FI.Progress = { counts, badges, memory }
})()
