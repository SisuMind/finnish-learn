// Local-only guidance. Read existing records without changing course progress.
;(function (FI) {
  function backupDue(state, now = Date.now()) {
    const last = Date.parse(state.lastExportedAt)
    const days = state.streak.days
    if (!Number.isFinite(last)) return days.length >= 3
    if (now - last < 7 * 86400000) return false
    const date = FI.Streak.localDay(new Date(last))
    return days.some(day => day > date) || state.eventLog.some(e => Date.parse(e.createdAt) > last)
  }

  let sharing
  function loadSharing() {
    if (FI.SharePreview) return Promise.resolve()
    function load(file) {
      return new Promise((resolve, reject) => {
        const script = document.createElement('script')
        script.src = new URL(file, document.querySelector('script[src$="app/main.js"]').src)
        script.onload = resolve
        script.onerror = () => { script.remove(); reject(new Error(file)) }
        document.head.append(script)
      })
    }
    return sharing ??= load('share-card.js').then(() => load('share-preview.js'))
      .catch(error => { sharing = null; throw error })
  }

  function minutes(log, kind, n) {
    const samples = []
    for (let i = log.length - 1; i >= 0 && samples.length < 9; i--) {
      const { type, payload: p } = log[i]
      if (!p || !(p.total > 0)) continue
      if (kind === 'quick' ? type !== 'review_finished' || p.method !== 'quick'
        : type !== 'group_completed' || p.kind !== kind) continue
      const seconds = p.activeMs / p.total / 1000
      if (seconds >= 3 && seconds <= (kind === 'quick' ? 90 : 240)) samples.push(seconds)
    }
    samples.sort((a,b) => a-b)
    const pace = samples.length >= 3 ? samples[Math.floor(samples.length/2)] : kind === 'quick' ? 15 : 65
    return Math.max(1, Math.round(n * pace / 60))
  }

  function plan({ state, day, reviews, reached, paused, group, batch, drill, text, streak, zh }) {
    if (paused) return null
    const last = state.streak.days.reduce((a,b) => a > b ? a : b, '')
    const returning = last && last < FI.Streak.dayBefore(FI.Streak.dayBefore(day))
    const time = (kind,n) => {
      const m = minutes(state.eventLog, kind, n)
      return zh ? '约 ' + m + ' 分钟' : 'About ' + m + ' min'
    }
    if (reached) return { label: zh ? '今日目标已达成，可以收工了。' : 'Goal met. A good place to stop.',
      read: text && !state.library.read[text.id] }
    if (batch && (returning || reviews >= 10)) return {
      label: (returning ? zh ? '欢迎回来，先复习一小组' : 'Welcome back. Start with a short review'
        : zh ? '先复习最需要巩固的一组' : 'Start with the most urgent review') +
        (batch.kind === 'library' ? '' : ' · ' + time('quick',batch.ids.length)), priority: true }
    if (drill?.ids.length >= 2) return { drill, label: time('quick', drill.ids.length) }
    return { label: (streak >= 7 ? zh ? '保持节奏，挑战下一组' : 'Keep going with the next group'
      : zh ? '完成这一组' : 'Finish this group') + ' · ' + time(group.kind,group.itemIds.length) }
  }

  function outcomes(state, days, groups) {
    const totals = { listen:[0,0], dictation:[0,0], recall:[0,0], reading:[0,0], delayed:[0,0], listeningQuiz:[0,0] }
    const solved = new Set(), newWords = new Set()
    for (const {createdAt, type, payload:p} of state.eventLog) {
      const date = new Date(createdAt)
      if (!p || !Number.isFinite(+date) || !days.has(FI.Streak.localDay(date))) continue
      const kind = {listen_round:'listen',dictation_round:'dictation',quick_round:'recall',text_quiz:'reading',listening_quiz:'listeningQuiz'}[type]
      if (Object.hasOwn(totals,kind) && Number.isInteger(p.total) && Number.isInteger(p.correct) &&
          p.total > 0 && p.total <= 100 && p.correct >= 0 && p.correct <= p.total && !p.retry) {
        totals[kind][0] += p.correct
        totals[kind][1] += p.total
      }
      if (type === 'quick_round' && Array.isArray(p.due)) {
        for (const correct of p.due) if (typeof correct === 'boolean') {
          totals.delayed[0] += Number(correct)
          totals.delayed[1]++
        }
      }
      if (type === 'mistake_resolved' && Array.isArray(p.ids)) {
        for (const id of p.ids) if (!state.mistakes[id]?.count) solved.add(id)
      }
      if (type === 'group_completed' && p.firstCompletion) {
        const group = groups.get(p.groupId)
        if (group?.kind === 'word') group.itemIds.forEach(id => newWords.add(id))
      }
    }
    return {totals, solved:solved.size, words:newWords.size}
  }

  // Only completed groups enter the checkpoint, including its distractors.
  function checkpoint({groups,state,source,texts,city,lang,seed}) {
    const completed = groups.filter(g => state.groups[g.id]?.status === 'completed')
    if (completed.length < 5) return []
    const result = []
    const pick = (zh,en) => lang === 'zh' ? zh : en
    for (const kind of ['word','sentence']) {
      const ids = completed.filter(g => g.kind === kind).flatMap(g => g.itemIds)
      const pool = FI.shuffle([...new Set(ids)],seed).map(id => source(kind).get(id)).filter(Boolean)
      const labels = pool.map(item => FI.itemLabel(item,kind))
      const meanings = pool.map(item => FI.itemMeaning(item,kind)[lang])
      function choice(i, label, prompt, options, extra={}) {
        const other = [...new Set(options)].filter(v => v && v !== options[i]).slice(0,3)
        if (options[i] && other.length >= 2) result.push({label,prompt,options:FI.shuffle([...other,options[i]],seed+i),answer:options[i],...extra})
      }
      if (pool.length < 3) continue
      choice(0,kind === 'word' ? pick('词义','Vocabulary') : pick('句意','Sentence'),labels[0],meanings)
      if (kind === 'word') {
        choice(1,pick('听力','Listening'),pick('听发音，选出意思','Listen and choose the meaning'),meanings,{audio:pool[1]})
        result.push({label:pick('拼写','Spelling'),prompt:FI.spellingMeaning(pool[2],window.FI_DATA.pack)[lang],answer:labels[2],typed:true})
      }
    }
    const read = texts.filter(t => state.library.read[t.id] && t.questions?.length)
    if (read.length) {
      const text = read[seed % read.length]
      const q = text.questions[seed % text.questions.length]
      result.push({label:pick('阅读','Reading'),prompt:q.fi, passage:text.lines.find(l => l.id===q.lineId)?.text,
        answer:q.answer,options:FI.shuffle(q.options.slice(),seed)})
    }
    if (city) result.push({...city,label:pick('旅行情境','Travel'),options:FI.shuffle(city.options,seed)})
    return FI.balanceOptions(result, seed)
  }

  function challenge({questions,showModal,closeModal,esc,lang,speak,stopSound,onFinish}) {
    const pick = (zh,en) => lang === 'zh' ? zh : en
    let index = 0, feedback = null
    const misses = []
    let retry = false
    function draw() {
      const q = questions[index]
      const title = pick('阶段自测','Progress check')
      const button = (action,label,extra='') => `<button class="btn" data-modal="check-${action}" ${extra}>${label}</button>`
      const body = !q ? `<h3>${title} · ${index-misses.length} / ${index}</h3>
        <p>${pick('仅用于练习，不代表 CEFR 等级。','Practice only. This is not a CEFR assessment.')}</p>
        ${misses.map(m => `<p>${esc(m.label)} · ${esc(m.prompt)} → <b>${esc(m.answer)}</b></p>`).join('')}
        ${misses.length ? button('retry',pick('只练错题','Practise missed questions')) : ''}
        ${button('exit',pick('完成','Done'))}` :
        `<h3>${esc(q.label)} · ${index+1} / ${questions.length}</h3>
        ${q.passage ? `<p lang="fi">${esc(q.passage)}</p>` : ''}<b>${esc(q.prompt)}</b>
        ${q.audio ? button('play',pick('播放发音','Play audio')) : ''}
        ${feedback !== null ? `<p role="status">${feedback ? '✓' : '✕'} ${esc(q.answer)}</p>
          ${button('next',index+1===questions.length ? pick('查看结果','Results') : pick('下一题','Next'))}` :
          q.typed ? `<input aria-label="${esc(q.label)}" lang="fi" type="text" autocomplete="off" spellcheck="false" autocapitalize="none" autocorrect="off">
            ${button('type',pick('检查','Check'))}` :
          q.options.map((o,i) => button('option',esc(o),`data-i="${i}"`)).join('')}`
      const panel = showModal(body + (q ? button('exit',pick('退出自测','Exit check')) : ''),'course-check')
      const input = panel.querySelector('input')
      input?.addEventListener('keydown',e => {
        if (e.key==='Enter' && !e.isComposing) { e.preventDefault(); panel.querySelector('[data-modal="check-type"]').click() }
      })
      ;(input ?? panel.querySelector('button'))?.focus()
    }
    draw()
    return function handle(act,el) {
      const q = questions[index]
      if (act === 'check-exit') {stopSound(); closeModal(); return}
      if (act === 'check-retry' && !q && misses.length) {
        const previous = misses.splice(0)
        questions = FI.balanceOptions(previous, FI.hash(previous.map(q => q.prompt).join('|')), { previous })
        index = 0
        retry = true
        draw()
        return
      }
      if (!q) return
      if (act === 'check-play') {speak(q.audio.lemma,'normal',FI.itemAudio(q.audio),el);return}
      stopSound()
      if (act === 'check-next' && feedback !== null) {
        index++
        feedback = null
        if (!retry && index === questions.length) onFinish(misses,questions.length)
      } else if (feedback === null) {
        const value = q.typed ? el.closest('.modal').querySelector('input').value.trim() : q.options[Number(el.dataset.i)]
        if (!value) return
        const normalize = s => s.normalize('NFC').toLocaleLowerCase('fi').replace(/\s+/g,' ')
        feedback = normalize(value) === normalize(q.answer)
        if (!feedback) misses.push(q)
      }
      draw()
    }
  }

  FI.Coach = { outcomes, checkpoint, challenge, backupDue, loadSharing, minutes, plan }
})(window.FI)
