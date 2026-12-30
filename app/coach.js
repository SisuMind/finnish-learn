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
      const candidates = FI.shuffle([...new Set(ids)],seed).map(id => source(kind).get(id)).filter(Boolean)
      // Reserve one target per kind for an unresolved mistake if possible.
      // The other targets still sample the full completed curriculum.
      const weak = candidates.findIndex(item=>state.mistakes?.[item.id] || state.reviews?.[item.id]?.relearning)
      if (weak>0) [candidates[0],candidates[weak]] = [candidates[weak],candidates[0]]
      // Distinct in the active language, even for near-duplicate glosses.
      const pool = FI.distinctOptions(candidates,kind,lang)
      const labels = pool.map(item => FI.itemLabel(item,kind))
      const meanings = pool.map(item => FI.itemMeaning(item,kind)[lang])
      function choice(i, label, prompt, options, extra={}) {
        // Avoid revealing the listening or spelling target as a distractor
        // in an earlier question when enough alternatives exist.
        const reserve = kind==='word' ? 3 : 1
        const alternatives = options.slice(reserve)
        const other = [...new Set([...FI.shuffle(alternatives,seed+i*7919),...options.slice(0,reserve)])]
          .filter(v => v && v !== options[i]).slice(0,3)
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

  // Course exams and shorter checkpoints share presentation and interaction.
  // Only the original round can write a score. A correction never replaces it.
  function challenge({questions,showModal,closeModal,esc,th,speak,stopSound,onFinish,restart,level,heading:customTitle}) {
    const prefix = level ? 'course' : 'check'
    const title = customTitle ? esc(customTitle) : level ? esc(level)+' · '+th('course.check') : th('stage.title')
    let index = 0, responses = [], first = null, panel
    const button = (act,text,style='',attrs='') =>
      `<button class="btn ${style}" data-modal="${prefix}-${act}" ${attrs}>${text}</button>`
    const optionLabel = option => typeof option==='string' ? option : option.label
    const normalize = s => s.trim().normalize('NFC').toLocaleLowerCase('fi').replace(/\s+/g,' ')
    const misses = () => responses.filter(r=>!r.correct)

    function results() {
      const wrong = misses()
      const total = responses.length
      const score = total-wrong.length
      const summary = first && !wrong.length ? th('stage.fixed') : th('stage.score')
      return `<section class="check-summary">
        <div class="check-ring" style="--score:${100*score/total}%"><b>${score} / ${total}</b></div>
        <div><h4>${summary}</h4>${first ? th('stage.first')+' · '+first : title}</div>
      </section>
      ${customTitle ? '' : `<p class="tip">${level ? th('course.rule') : th('stage.desc')}</p>`}
      <div class="check-actions">
        ${wrong.length ? button('retry',th('stage.retry'),'primary') : ''}
        ${button('restart',th('stage.restart'),wrong.length ? '' : 'primary')}
        ${button('exit',level ? th('course.return') : th('common.close'),'ghost')}
      </div>
      <div class="check-recap">${responses.map(({q,correct,value})=>`
        <div data-ok="${correct}"><strong>${correct?'✓':'✕'} ${esc(q.label)}</strong>
          <span>${esc(q.audio?.lemma ?? q.prompt)}</span>
          ${correct ? '' : `<small>${th('stage.yours')} · ${esc(value)}</small>`}
          <b>${esc(q.answer)}</b>
        </div>`).join('')}</div>`
    }
    function question(q) {
      const response = responses[index]
      const options = q.typed ? (response ? '' :
        `<div class="check-type"><input aria-label="${esc(q.label)}" lang="fi" type="text" autocomplete="off" spellcheck="false" autocapitalize="none" autocorrect="off" enterkeyhint="done" required>
        ${button('type',th('stage.answerCheck'),'primary')}</div>`) :
        `<div class="check-options">${q.options.map((option,i)=>{
          const hit = i===FI.answerSlot(q)
          const mark = !response ? '' : hit ? 'hit' : response.slot===i ? 'miss' : ''
          const letter = mark==='hit' ? '✓' : mark==='miss' ? '✕' : 'ABCD'[i]
          return button('option',esc(optionLabel(option)),mark,
            `data-i="${i}" data-letter="${letter}" ${response?'disabled':''} ${level?'lang="fi"':''}`)
        }).join('')}</div>`
      return `<div class="check-progress"><b>${esc(q.label)}</b><span>${index+1} / ${questions.length}</span></div>
        <div class="check-steps" aria-hidden="true">${questions.map((_,i)=>`<i class="${responses[i] ? responses[i].correct?'hit':'miss' : i===index?'current':''}"></i>`).join('')}</div>
        ${q.passage ? `<blockquote lang="fi">${esc(q.passage)}</blockquote>` : ''}
        <h4>${esc(q.prompt)}</h4>
        ${q.audio ? button('play',FI.icon('speaker')+th('stage.play'),'check-sound') : ''}
        ${options}
        ${response ? `<section role="status" class="check-feedback" data-ok="${response.correct}">
          <strong>${response.correct?'✓ '+th('stage.hit'):'✕ '+th('stage.miss')}</strong>
          ${q.audio ? `<b lang="fi">${esc(q.audio.lemma)}</b>` : ''}
          ${q.typed && !response.correct ? `<span>${th('stage.yours')} · ${esc(response.value)}</span>` : ''}
          <span>${th('stage.answer')} · <b>${esc(q.answer)}</b></span>
        </section>${button('next',th(index+1===questions.length?'course.result':'course.next'),'primary')}` : ''}`
    }
    function draw() {
      const q = questions[index]
      const heading = first ? th('stage.retry') : title
      const head = `<div class="info-head"><h3>${heading}</h3>
        ${q ? `<button class="info-close" data-modal="${prefix}-exit" aria-label="${th('common.close')}">${FI.icon('close')}</button>` : ''}</div>`
      panel = showModal(head+(q ? question(q) : results()),'course-check')
      const input = panel.querySelector('input')
      input?.addEventListener('input',()=>input.setCustomValidity(''))
      input?.addEventListener('keydown',e=>{
        if (e.key==='Enter' && !e.isComposing) {
          e.preventDefault()
          panel.querySelector('[data-modal="check-type"]').click()
        }
      })
      const target = panel.querySelector('[data-modal$="-next"]') ?? panel.querySelector('input,.btn:enabled')
      target?.focus({preventScroll:true})
      if (responses[index]) target?.scrollIntoView({block:'nearest'})
    }
    draw()
    return function handle(act,el) {
      // Ignore events from an old render, including a second tap after advance.
      if (!panel.contains(el)) return
      const action = act.slice(prefix.length+1)
      const q = questions[index]
      if (action==='exit') return closeModal()
      if (!q && action==='restart') return restart()
      if (!q && action==='retry' && misses().length) {
        first ??= (responses.length-misses().length)+' / '+responses.length
        const previous = misses().map(r=>r.q)
        questions = FI.balanceOptions(previous,FI.hash(previous.map(q=>q.prompt).join('|')),{previous})
        responses = []
        index = 0
        draw()
        return
      }
      if (!q) return
      if (action==='play' && q.audio) return speak(q.audio.lemma,'normal',FI.itemAudio(q.audio),el)
      if (action==='next' && responses[index]) {
        stopSound()
        index++
        draw()
        return
      }
      if (responses[index] || action!==(q.typed?'type':'option')) return
      const input = panel.querySelector('input')
      const slot = Number(el.dataset.i)
      const value = q.typed ? input.value.trim() : optionLabel(q.options[slot])
      if (!value) {
        input.setCustomValidity(th('stage.empty'))
        input.reportValidity()
        return
      }
      stopSound()
      const correct = q.typed ? normalize(value)===normalize(q.answer) : slot===FI.answerSlot(q)
      responses.push({q,value,correct,slot})
      // Commit on the last answer even if the user closes before Results.
      if (!first && responses.length===questions.length) onFinish(misses().map(r=>r.q),questions.length)
      draw()
    }
  }

  // One instance per open companion sheet. Only curriculum data is indexed.
  // The user's sentence never enters the store, event log or speech service.
  function tutor({pack, zh, current, recommend}) {
    const tr = (cn,en) => zh ? cn : en
    const language = zh ? 'zh' : 'en'
    const normalize = s => s.normalize('NFC').trim().toLowerCase().replace(/[.!?。！？]+$/u,'').replace(/\s+/g,' ')
    const byLemma = new Map(pack.words.map(w => [normalize(w.lemma),w]))
    const forms = new Map()
    function add(text, word, label) {
      if (!text || text==='—') return
      const key = normalize(text)
      if (!forms.has(key)) forms.set(key,[])
      forms.get(key).push([word,label])
    }
    // Keep alternative analyses. A form may be a different word's headword.
    for (const w of pack.words) {
      add(w.lemma,w,tr('原形','lemma'))
      for (const f of w.nominal?.caseForms || []) {
        if (f.case!=='nom') add(f.form,w,FI.caseText(f,language))
      }
      add(w.verb?.present1sg,w,tr('现在时 · 我','present · I'))
      add(w.verb?.past3sg,w,tr('过去时 · 他/她','past · he/she'))
      add(w.verb?.nutParticiple,w,tr('主动过去分词','past active participle'))
    }
    const gloss = w => w.senses.map(s=>s[language]).join(' / ')
    const card = w => [w.lemma+' · '+w.cefr+' · '+gloss(w),w.example.fi,w.example[language]].join('\n')
    function explain(w) {
      const group = FI.usage(w.lemma)
      return card(w)+(group ? '\n'+group.tip[zh?0:1]+'\n'+group.formal+' → '+group.spoken : '')
    }
    function analyze(sentence) {
      const tokens = sentence.match(/[a-zäöå]+(?:-[a-zäöå]+)*/gu) || []
      if (!tokens.length) return help
      const lines = [...new Set(tokens)].map(token=>{
        const hits = forms.get(token)
        if (!hits) return token+' · '+tr('未收录此形式','form not indexed')
        return token+' → '+hits.slice(0,3).map(([w,label])=>w.lemma+' · '+label+' · '+gloss(w)).join(' / ')
      })
      return tr('词库中的可能词形','Possible dictionary matches')+'\n'+lines.join('\n')
    }
    // Match whole utterances only. For instance, "pidän kahvi..." could
    // start a compound or have a different meaning in a longer sentence.
    const fixes = new Map([
      ['minä menee',['Minä menen.', 'minä 搭配第一人称单数 menen。','Use first-person singular menen with minä.']],
      ['minä menee kouluun',['Minä menen kouluun.', 'minä 用 menen，kouluun 表示目的地。','Use menen with minä. Kouluun gives the destination.']],
      ['pidän kahvi',['Pidän kahvista.', '表示喜欢某物时，pitää 搭配出格 -sta/-stä。','For liking something, pitää takes the elative -sta/-stä.']],
      ['minä on',['Minä olen.', 'olla 的第一人称单数是 olen。','The first-person singular of olla is olen.']],
      ['kaksi kahvi',['Kaksi kahvia.', '主格数词 kaksi 后用单数部分格。','Use the singular partitive after nominative kaksi.']],
      ['minä ei tiedä',['Minä en tiedä.', '否定动词跟随人称变化，minä 用 en。','The negative verb agrees with minä, so use en.']]
    ])
    const help = tr('试试输入 mennä、对比 mennä tulla、分析 Minä menen 或纠错 Pidän kahvi。仅在本机匹配词库和少量纠错规则。','Try mennä, compare mennä tulla, analyze Minä menen or correct Pidän kahvi. Local dictionary and limited correction rules only.')
    // A wrong reply keeps the same turn. No grades, stars or review records
    // are changed by a rehearsal, including repeated attempts.
    const scenes = {
      cafe:[
        ['Mitä saisi olla?', ['kahvi','kahvi kiitos','yksi kahvi kiitos','saisinko kahvin'],tr('点一杯咖啡','Order a coffee')],
        ['Tuleeko maitoa?', ['ei kiitos','kyllä kiitos','joo kiitos'],tr('需要牛奶吗？','Any milk?')],
        ['Tässä kahvisi. Ole hyvä!',tr('点单完成。','Order complete.')]
      ],
      bus:[
        ['Mihin olet matkalla?', ['keskustaan','menen keskustaan'],tr('告诉司机你要去市中心','Tell the driver you are going downtown')],
        ['Aikuinen vai lapsi?', ['aikuinen','yksi aikuinen'],tr('买一张成人票','Ask for an adult ticket')],
        ['Ole hyvä. Hyvää matkaa!',tr('购票完成。','Ticket purchased.')]
      ]
    }
    let scene, turn
    function ask(input) {
      const q = normalize(input)
      if (q==='help' || q==='帮助') { scene=null; return help }
      const start = q==='咖啡馆' || q==='cafe' ? 'cafe' : q==='公交' || q==='bus' ? 'bus' : null
      if (start) { scene=scenes[start]; turn=0 }
      if (scene) {
        const row = scene[turn]
        if (start) return row[0]+'\n'+row[2]
        if (!row[1].includes(q.replace(/,/g,''))) return row[0]+'\n'+tr('可以试试 ','Try ')+row[1][1]+'.'
        const next = scene[++turn]
        if (turn===scene.length-1) { scene=null; return next.join('\n') }
        return next[0]+'\n'+next[2]
      }
      if (q==='advice' || q==='学习建议') return recommend()
      if (q==='current' || q==='当前词') return current ? explain(current) : help
      const query = q.replace(/^(?:解释|分析|对比|纠错|(?:explain|analy[sz]e|compare|correct)\b)[：: ]*/u,'')
      const fix = fixes.get(query)
      if (fix) return fix[0]+'\n'+fix[zh?1:2]
      if (/^(纠错|correct\b)/.test(q)) return tr('没有匹配的纠错规则，无法判断正误。','No matching rule. I cannot verify this sentence.')+'\n'+analyze(query)
      if (/^(分析|analy[sz]e\b)/.test(q)) return analyze(query)
      if (byLemma.has(query)) return explain(byLemma.get(query))
      if (/^(对比|compare\b)/.test(q) || query.includes(' vs ')) {
        const pair = query.split(/\s+vs\.?\s+|\s*和\s*|\s+/u).map(x=>byLemma.get(x))
        if (pair.length!==2 || !pair.every(Boolean)) return help
        const link = FI.usage(pair[0].lemma)
        const tip = link?.words.includes(pair[1].lemma) ? link.tip[zh?0:1]+'\n' : ''
        return tip+pair.map(card).join('\n\n')
      }
      return analyze(query)
    }
    return {ask,help}
  }

  FI.Coach = { tutor, outcomes, checkpoint, challenge, backupDue, loadSharing, minutes, plan }
})(window.FI)
