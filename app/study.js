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
      (!state.groups[g.id] || state.groups[g.id].status === 'not-started') && !FI.Store.checkpoint(state, g.id)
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
    // Compare overdue fractions within the same queue class. A one-day
    // item late by a day is more urgent than a 90-day item late by a day.
    return priority[reviewReason(a)] - priority[reviewReason(b)] ||
      ((b.overdueRatio || 0) - (a.overdueRatio || 0)) ||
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
  // Keep the last eight first attempts per ability. Rebuild from the event
  // log after import so a merge cannot double-count observations. Older
  // backups lack per-item outcomes; missing evidence must remain unknown.
  const skillFor = {usage:'usage',choice:'recognition',findImage:'recognition',match:'recognition',
    listen:'listening',cloze:'spelling',dictation:'spelling'}
  function mastery(state, id) {
    const skills = {recognition:[],listening:[],spelling:[],usage:[],retention:[]}
    for (let i = state.eventLog.length - 1; i >= 0; i--) {
      const samples = state.eventLog[i]?.payload?.samples
      if (!Array.isArray(samples)) continue
      for (const sample of samples) {
        if (sample?.id !== id || typeof sample.ok !== 'boolean') continue
        const bucket = skills[skillFor[sample.mode]]
        if (Array.isArray(bucket) && bucket.length < 8) bucket.push(sample.ok)
      }
    }
    // A due cycle has one saved result per scheduled interval. These are
    // independent of the easier practice immediately after seeing a card.
    for (const bucket of Object.values(state.unaided ?? {})) {
      const answer = bucket?.[id]?.[1]
      if (typeof answer === 'boolean') skills.retention.push(answer)
    }
    return skills
  }

  function adaptiveMode(state,id) {
    const skills = mastery(state,id)
    const rate = a => a.filter(Boolean).length / a.length
    const weak = [['listening','listen'],['spelling','dictation'],['recognition','choice']]
      .filter(([key]) => skills[key].length >= 2 && rate(skills[key]) < .75)
      .sort(([a],[b]) => rate(skills[a]) - rate(skills[b]))
    if (weak.length) return weak[0][1]
    // A known lemma can be recalled in a sentence only when the example
    // contains that exact base form. Never ask for an unseen inflection.
    if (skills.recognition.length >= 2 && rate(skills.recognition) >= .75 &&
        FI.contextPrompt(FI.itemMaps(window.FI_DATA.pack).words.get(id))) return 'cloze'
    return null
  }

  function recallMode(state, id, kind) {
    // Explicit outstanding errors still take priority. Once resolved, the
    // learner's recent history can override an old mistake from months ago.
    if (kind === 'word' && !state.mistakes[id]?.mode) {
      const recommended = adaptiveMode(state,id)
      if (recommended) return recommended
    }
    const latest = state.mistakes[id]?.mode ?? state.eventLog.findLast(e =>
      e.type.endsWith('_round') && FI.PRACTICE_MODES.includes(e.type.slice(0, -6)) &&
      Array.isArray(e.payload?.wrongIds) && e.payload.wrongIds.includes(id))?.type.slice(0, -6)
    if (latest === 'listen') return 'listen'
    if (latest === 'cloze' || latest === 'dictation') return kind === 'sentence' ? 'cloze' : 'dictation'
    return 'choice'
  }

  // Only unresolved mistakes made during the week qualify. Keep the actual
  // skill and item kind together so the report can launch the drill directly.
  function weekDrill(state, cards, day = FI.Streak.localDay()) {
    let start = day
    for (let i = 0; i < 6; i++) start = FI.Streak.dayBefore(start)
    const buckets = new Map()
    for (const card of cards) {
      const at = Date.parse(card.rec?.lastWrongAt)
      if (!card.rec?.count || !Number.isFinite(at) || card.kind === 'library') continue
      const date = FI.Streak.localDay(new Date(at))
      if (date < start || date > day) continue
      const mode = recallMode(state, card.id, card.kind)
      const key = mode + card.kind
      if (!buckets.has(key)) buckets.set(key, { mode, ids: [] })
      const { ids } = buckets.get(key)
      if (ids.length < FI.GROUP_SIZE) ids.push(card.id)
    }
    return [...buckets.values()].sort((a, b) => b.ids.length - a.ids.length)[0]
  }

  function levelProgress(state) {
    return FI.CEFR.map(level => {
      const list = groups.filter(g => g.level === level)
      const done = list.filter(g => state.groups[g.id]?.status === 'completed').length
      return { level, done, total: list.length }
    })
  }

  // Use calendar days, not 24-hour offsets. One day may contain several
  // games, repeat completions and reviews of the same item on two devices.
  function weekReport(state, today = FI.Streak.localDay()) {
    const active = new Set(state.streak.days)
    const dates = new Map()
    let day = today
    for (let i = 0; i < 14; i++) {
      dates.set(day, { day, active: active.has(day), rounds: 0, games: 0, read: 0, groups: new Set(), reviews: new Set() })
      day = FI.Streak.dayBefore(day)
    }
    function rowFor(value) {
      if (typeof value !== 'string') return
      const when = new Date(value)
      if (Number.isFinite(when.getTime())) return dates.get(FI.Streak.localDay(when))
    }
    for (const at of Object.values(state.library.read)) {
      const row = rowFor(at)
      if (row) row.read++
    }
    for (const event of state.eventLog) {
      const row = rowFor(event.createdAt)
      if (!row) continue
      const data = event.payload
      if (event.type === 'quick_round') row.rounds++
      else if (event.type === 'game_round') { row.games++; row.rounds++ }
      else if (event.type === 'group_completed' && order.has(data?.groupId)) row.groups.add(data.groupId)
      else if (event.type === 'review_scheduled' && Array.isArray(data?.ids)) {
        for (const id of data.ids) if (typeof id === 'string') row.reviews.add(id)
      } else if (FI.PRACTICE_MODES.some(mode => event.type === mode + '_round')) row.rounds++
    }
    // Retain completions from older backups without a full event history.
    for (const [id, group] of Object.entries(state.groups)) {
      if (group.status === 'completed' && order.has(id)) rowFor(group.completedAt)?.groups.add(id)
    }
    const rows = [...dates.values()]
    for (const row of rows) row.active ||= Boolean(row.read || row.rounds || row.groups.size || row.reviews.size)
    const week = rows.slice(0, 7).reverse()
    const count = list => list.filter(row => row.active).length
    const sum = key => week.reduce((n, row) => n + row[key], 0)
    const distinct = key => new Set(week.flatMap(row => [...row[key]])).size
    const days = count(week)
    return {
      days, change: days - count(rows.slice(7)), groups: distinct('groups'), reviews: distinct('reviews'),
      rounds: sum('rounds'), games: sum('games'), read: sum('read'),
      week: week.map(row => ({ ...row, groups: row.groups.size, reviews: row.reviews.size })),
    }
  }

  // The live result drives the celebration. Only first attempts count towards
  // accuracy, and corrections are scoped to the stage that needed practice.
  function trackResult(session, result) {
    const mode = result.mode
    session.results ??= {}
    session.corrections ??= {}
    if (!session.round?.isRetry) session.results[mode] = result
    const previous = session.round?.isRetry ? session.corrections[mode] : null
    const pending = result.retryIds.slice()
    const seen = new Set([...(previous?.seen ?? []), ...pending])
    session.corrections[mode] = {
      attempts: (previous?.attempts ?? 0) + Number(Boolean(session.round?.isRetry)),
      seen: [...seen], pending,
      corrected: [...seen].filter(id => !pending.includes(id)),
    }
    session.lastResult = result
    session.lastWrongIds = pending
  }

  // Older saves replaced the first result on retry. A stage reward still
  // contains its original numerator and denominator. Never guess either.
  function restoreResults(session) {
    if (session.corrections) return
    session.corrections = {}
    for (const [mode, latest] of Object.entries(session.results ?? {})) {
      const pending = latest.retryIds ?? latest.wrongIds ?? []
      const retried = latest.fullRound === false
      session.corrections[mode] = { attempts: Number(retried), seen: pending, pending, corrected: [] }
      if (!retried) continue
      const { correct, total } = session.rewards?.[mode] ?? {}
      // The first star format used 300 points, not an answer count.
      session.results[mode] = total > 0 && total !== 300 && Number.isFinite(correct)
        ? { mode, correct, total, percent: Math.round(100 * correct / total) }
        : { mode, percent: null }
    }
  }

  function summary(session) {
    const stages = Object.values(session.results ?? {})
    const corrections = Object.values(session.corrections ?? {})
    const pending = [...new Set(corrections.flatMap(c => c.pending))]
    const corrected = [...new Set(corrections.flatMap(c => c.corrected))].filter(id => !pending.includes(id))
    // A mismatch is one attempt even though two items need another look.
    const known = stages.every(r => r.total > 0 && Number.isFinite(r.correct))
    const total = stages.reduce((n, r) => n + (r.total ?? 0), 0)
    const correct = stages.reduce((n, r) => n + (r.correct ?? 0), 0)
    const accuracy = known && total ? Math.round(100 * correct / total) : null
    const rewards = Object.values(session.rewards ?? {})
    const stars = rewards.reduce((n, r) => n + r.score, 0)
    const gained = rewards.reduce((n, r) => n + r.gained, 0)
    return { accuracy, pending, corrected, stars, gained, max: rewards.length * 3 }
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
      // Fix only items answered correctly, then reopen every miss, including
      // a previously correct companion. A mismatch wins over a later match
      // within the same attempt. Keep unresolved items outside this retry.
      const pending = new Set(round.pending)
      for (const answer of session.round.answers) {
        if (answer.correct) pending.delete(answer.itemId)
      }
      for (const id of result.wrongIds) pending.add(id)
      round.pending = [...pending]
    }
    // Compute from the original accuracy and the share of misses still open.
    // Rounding every retry separately would award stars for tiny improvements.
    const total = round.total * (round.missed || 1)
    // Two wrong answers on a padded retry can exceed the initial miss
    // count. Keep both for correction but never charge more than the
    // original error budget or change the first-attempt denominator.
    const remaining = round.missed ? Math.min(round.missed, round.pending.length) : 1
    const errors = (round.total - round.correct) * remaining
    round.score = starsFor(total - errors, total)
    group.stars ??= {}
    const best = group.stars[mode] ?? 0
    result.starGain = Math.max(0, round.score - best)
    result.stars = round.score
    group.stars[mode] = Math.max(best, round.score)
    round.gained += result.starGain
  }
  function readingStars(state) {
    const best = state.library?.scores ?? {}
    return (window.FI_LIBRARY?.chapters ?? []).flatMap(ch => ch.texts).reduce((sum, text) => {
      const score = best[text.id]
      return sum + (Number.isInteger(score) && score >= 0 && score <= 3 ? score : 0)
    }, 0)
  }
  function totalStars(state) {
    return groups.reduce((sum, g) => sum + groupStars(state.groups[g.id]), readingStars(state))
  }
  // Achievements depend on best scores. Spending only changes the balance.
  function spentStars(state, receipts) {
    return Object.values({...state.palSpending,...receipts}).reduce((sum,n)=>sum+n,0)
  }
  function availableStars(state, receipts) {
    return Math.max(0,totalStars(state)-spentStars(state,receipts))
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
  // Use evidence from the selected local days. Imported legacy entries
  // have no chosen ID; never infer a particular confusion from a generic miss.
  function usagePlan(state, pack, days, zh) {
    const learned = FI.learnedPack(state,pack).words
    const index = new Map(learned.map(w=>[w.id,w]))
    const pairs = new Map(), priorityIds = new Set()
    let attempts=0, hits=0
    for (const e of state.eventLog) {
      if (!Array.isArray(e.payload?.samples) || !Number.isFinite(Date.parse(e.createdAt)) ||
          !days.has(FI.Streak.localDay(new Date(e.createdAt)))) continue
      for (const s of e.payload.samples) {
        if (!index.has(s?.id)) continue
        if (s.mode==='usage') { attempts++; if (s.ok) hits++ }
        if (s.ok!==false) continue
        priorityIds.add(s.id)
        if (!index.has(s.confusedWith) || s.confusedWith===s.id) continue
        const pair=[index.get(s.id).lemma,index.get(s.confusedWith).lemma].sort().join(' ↔ ')
        pairs.set(pair,(pairs.get(pair)||0)+1)
      }
    }
    // Rotate eligible examples after a completed set, retaining missed words first.
    const questions=[]
    const offset = attempts % Math.max(1,learned.length)
    const rotated = learned.slice(offset).concat(learned.slice(0,offset))
    for (const w of rotated.sort((a,b)=>Number(priorityIds.has(b.id))-Number(priorityIds.has(a.id)))) {
      const ex=w.example
      if (!ex?.token || ex.token.toLowerCase()===w.lemma.toLowerCase()) continue
      // Only ask for a documented form, never a compound or derived word
      // that merely contains the lemma. Blank the full surface form.
      const forms=w.verb ? [w.verb.present1sg,w.verb.past3sg,w.verb.nutParticiple] :
        [...(w.nominal?.caseForms||[]).map(f=>f.form),w.number?.plural]
      if (!forms.includes(ex.token.toLowerCase())) continue
      const cue=FI.visualCue({...w,senses:[{image:null}]})
      if (cue?.kind!=='context' || cue.line.split('____').length!==2) continue
      questions.push({id:w.id,typed:true,label:w.lemma,passage:cue.line,
        prompt:zh?ex.zh:ex.en,answer:ex.token})
      if (questions.length===5) break
    }
    const repeated=[...pairs].filter(([,count])=>count>=2).sort((a,b)=>b[1]-a[1]).slice(0,3)
    return {questions,repeated,attempts,hits}
  }

  FI.Study = { usagePlan, mastery, recallMode, weekDrill, greeting, opening, start, assumed, next, setStart, refreshSample, sampleIds, reviewReason, compareReviews, reviewBatch, levelProgress, weekReport, trackResult, restoreResults, summary, starsFor, reward, readingStars, totalStars, spentStars, availableStars, groupStars, mergeStars }
})()
