/* Starting point and stage rewards. Inferred mastery is a view over the
   catalogue, so moving the starting point never rewrites a learning record. */
(function () {
  const FI = window.FI
  const groups = window.FI_DATA.groups.groups
  const order = new Map(groups.map((g, i) => [g.id, i]))

  function greeting(hour = new Date().getHours()) {
    return hour >= 5 && hour < 11 ? 'morning' : hour >= 11 && hour < 18 ? 'afternoon' : 'evening'
  }
  // An explicit pause stays on Today. An interrupted round takes precedence
  // over decorative animation, including across midnight.
  function opening(state, day, navigation) {
    if (state.session) return state.paused ? 'today' : 'resume'
    const mode = state.preferences.splash
    const show = navigation === 'navigate' && (mode === 'always' || (mode === 'daily' && state.splashDay !== day))
    if (!state.onboarded) return show ? 'welcome' : 'tour'
    return show ? 'return' : 'today'
  }

  function start(state) {
    const { targetGroupId, targetLevel } = state.preferences
    const chosen = groups[order.get(targetGroupId)]
    return chosen?.level === targetLevel ? chosen : groups.find(g => g.level === targetLevel)
  }
  function assumed(state, g) {
    const first = start(state)
    return first?.id === state.preferences.targetGroupId && order.get(g.id) < order.get(first.id) &&
      (!state.groups[g.id] || state.groups[g.id].status === 'not-started') && state.session?.groupId !== g.id
  }
  function next(state, after) {
    const first = start(state)
    if (!first) return null
    const from = order.get(first.id)
    const begin = after ? Math.max(from, order.get(after) + 1) : from
    return groups.slice(begin).find(g => state.groups[g.id]?.status !== 'completed') ?? null
  }
  function setStart(state, level, id) {
    const group = groups[order.get(id)]
    const selected = group?.level === level ? group : groups.find(g => g.level === level)
    if (!selected) return
    state.preferences = { ...state.preferences, targetLevel: level, targetGroupId: selected.id }
  }

  // Reserve at most one earlier group per local day. Suggestions expire
  // tomorrow. Only an actual review creates a persistent spaced schedule.
  function refreshSample(state, day) {
    const first = start(state)
    const previous = state.startSample
    if (!first || first.id !== state.preferences.targetGroupId || !order.get(first.id)) {
      if (!previous) return false
      delete state.startSample
      return true
    }
    if (previous?.start === first.id && previous.day === day) return false
    const earlier = groups.slice(0, order.get(first.id)).reverse().filter(g => assumed(state, g))
    const last = previous?.start === first.id ? earlier.findIndex(g => g.id === previous.source) : -1
    const candidates = earlier.slice(last + 1).concat(earlier.slice(0, last + 1))
    const unseen = id => !state.mistakes[id] && !state.reviews[id]
    const selected = candidates.find(g => g.itemIds.some(unseen))
    state.startSample = { start: first.id, day, source: selected?.id, ids: selected?.itemIds.filter(unseen) ?? [] }
    return true
  }
  function sampleIds(state, day) {
    const sample = state.startSample
    if (sample?.day !== day || sample.start !== state.preferences.targetGroupId) return []
    const source = groups[order.get(sample.source)]
    if (!source || !assumed(state, source)) return []
    return source.itemIds.filter(id => sample.ids.includes(id) && !state.mistakes[id] && !state.reviews[id])
  }

  // Earlier samples fill spare slots, but never displace a mistake or a due card.
  function reviewReason(item) {
    if (item.earlier) return 'sample'
    if (item.rec.count > 0 || item.schedule?.relearning || !item.schedule) return 'weak'
    return Number(item.schedule.intervalDays) === 0 ? 'new' : 'due'
  }
  const priority = { weak: 0, due: 1, new: 2, sample: 3 }
  function compareReviews(a, b) {
    return priority[reviewReason(a)] - priority[reviewReason(b)] ||
      (Number(b.rec.count) || 0) - (Number(a.rec.count) || 0) ||
      (Date.parse(a.schedule?.dueAt) || 0) - (Date.parse(b.schedule?.dueAt) || 0) ||
      (Date.parse(b.rec.lastWrongAt) || 0) - (Date.parse(a.rec.lastWrongAt) || 0)
  }
  function reviewBatch(sorted) {
    const first = sorted[0]
    if (!first) return null
    const ids = sorted.filter(item => item.kind === first.kind).slice(0, FI.GROUP_SIZE).map(item => item.id)
    return { ids, kind: first.kind, reason: reviewReason(first) }
  }
  function levelProgress(state) {
    return FI.CEFR.map(level => {
      const list = groups.filter(g => g.level === level)
      const done = list.filter(g => state.groups[g.id]?.status === 'completed').length
      return { level, done, total: list.length }
    })
  }

  // Reserve the third star for a clean round, including a corrected one.
  function starsFor(correct, total) {
    if (!total || !correct) return 0
    return correct === total ? 3 : Math.min(2, Math.round(3 * correct / total))
  }
  function reward(state, session, result) {
    if (session.review || !FI.PRACTICE_MODES.includes(result.mode) || !result.total) return
    const group = state.groups[session.groupId]
    const mode = result.mode
    session.rewards ??= {}
    let round = session.rewards[mode]
    if (!round || !session.round?.isRetry) {
      const missed = [...new Set(result.wrongIds)]
      round = session.rewards[mode] = {
        correct: result.correct, total: result.total, missed: missed.length, pending: missed, gained: 0,
      }
    } else {
      // A padded companion is practice only. It cannot earn a missed
      // item's credit, or take away credit earned on a previous try.
      const corrected = new Set(session.round.answers.filter(a => a.correct).map(a => a.itemId))
      round.pending = round.pending.filter(id => !corrected.has(id) || result.wrongIds.includes(id))
    }
    // Compute from the original accuracy and the share of misses still open.
    // Rounding every retry separately would award stars for tiny improvements.
    const total = round.total * (round.missed || 1)
    const errors = (round.total - round.correct) * (round.missed ? round.pending.length : 1)
    round.score = starsFor(total - errors, total)
    group.stars ??= {}
    const best = group.stars[mode] ?? 0
    result.starGain = Math.max(0, round.score - best)
    result.stars = round.score
    group.stars[mode] = Math.max(best, round.score)
    round.gained += result.starGain
  }
  function totalStars(state) {
    return groups.reduce((sum, g) => sum + groupStars(state.groups[g.id]), 0)
  }
  function groupStars(group) {
    return FI.PRACTICE_MODES.reduce((sum, mode) => sum + (group?.stars?.[mode] ?? 0), 0)
  }
  function mergeStars(a, b) {
    const merged = {}
    for (const mode of FI.PRACTICE_MODES) {
      if (a?.[mode] != null || b?.[mode] != null) merged[mode] = Math.max(a?.[mode] ?? 0, b?.[mode] ?? 0)
    }
    return merged
  }
  FI.Study = { greeting, opening, start, assumed, next, setStart, refreshSample, sampleIds, compareReviews, reviewBatch, levelProgress, starsFor, reward, totalStars, groupStars, mergeStars }
})()
