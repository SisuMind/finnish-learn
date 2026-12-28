/* Offline reader. The host owns navigation, audio and the shared store. */
(function () {
  const FI = window.FI
  const spokenTerm = entry => entry.fi.replace(/\s*\(\d\)/g, '')
  const sameLemma = (word, entry) => word?.lemma.toLowerCase() === spokenTerm(entry).toLowerCase()

  // Match whole words, preferring longer expressions. Only use unambiguous
  // inflections from linked entries, never guess a lemma by prefix.
  function chapterTerms(chapter, words, wordForms) {
    const direct = new Map()
    const forms = new Map()
    for (const entry of chapter.vocab) {
      for (const raw of [entry.fi, entry.standard, entry.surface || '']) {
        const term = raw.replace(/\s*\(\d\)/g, '').replace(/[.!?]+$/, '').trim().toLowerCase()
        if (term.length < 2 || /[+()=/.?*]/.test(term) || term.startsWith('-')) continue
        if (!direct.has(term)) direct.set(term, { entry, term })
      }
      const word = words.get(entry.wordId)
      if (!sameLemma(word, entry)) continue
      const variants = (word.nominal?.caseForms ?? []).map(f => [f.case, f.form])
      variants.push(['plural', word.number?.plural])
      for (const key of ['present1sg', 'past3sg', 'nutParticiple']) variants.push([key, word.verb?.[key]])
      for (const [form, raw] of variants) {
        if (!raw || form === 'nom' || !/^\p{L}{2,}$/u.test(raw)) continue
        const term = raw.toLowerCase()
        const prior = forms.get(term)
        if (!forms.has(term)) forms.set(term, { entry, form, term })
        else if (prior?.entry.id !== entry.id || prior.form !== form) forms.set(term, null)
      }
    }
    for (const [term, result] of forms) if (result && !direct.has(term)) direct.set(term, result)
    const linked = new Map(chapter.vocab.filter(e => sameLemma(words.get(e.wordId), e)).map(e => [e.wordId, e]))
    for (const [term, id] of Object.entries(wordForms ?? {})) {
      const entry = linked.get(id)
      if (entry && !direct.has(term)) direct.set(term, { term, entry })
    }
    return [...direct.values()].sort((a, b) => b.term.length - a.term.length)
  }

  function matches(text, terms) {
    const lower = text.toLowerCase()
    const hits = []
    const letter = ch => !!ch && /[\p{L}\d-]/u.test(ch)
    for (const candidate of terms) {
      const { term } = candidate
      for (let i = lower.indexOf(term); i >= 0; i = lower.indexOf(term, i + 1)) {
        const end = i + term.length
        if (!letter(lower[i - 1]) && !letter(lower[end])) hits.push({ ...candidate, i, end })
      }
    }
    hits.sort((a, b) => a.i - b.i || b.end - a.end)
    let end = 0
    return hits.filter(hit => {
      if (hit.i < end) return false
      end = hit.end
      return true
    })
  }

  FI.createReader = function ({ book, app, words, state, render, persist, setPref, t, th, esc,
    foldSearch, showModal, closeModal, openCard, play, stopSound, finnishVoice, learnedIds, toast, announce, openQueue, readingMilestone }) {
    const chapters = book?.chapters ?? []
    const texts = chapters.flatMap(ch => ch.texts)
    const chapterOf = id => chapters.find(ch => ch.texts.some(text => text.id === id))
    const entries = new Map()
    const lines = new Map()
    const contexts = new Map()
    const indexed = new Set()
    for (const chapter of chapters) {
      for (const entry of chapter.vocab) entries.set(entry.id, { chapter, entry })
      for (const text of chapter.texts) {
        text.lines.forEach((line, i) => lines.set(line.id, { text, line, i }))
      }
    }
    function indexChapter(chapter) {
      if (indexed.has(chapter.id)) return
      const terms = chapterTerms(chapter, words, book.wordForms)
      for (const text of chapter.texts) {
        for (const line of text.lines) {
          const hits = matches(line.text, terms)
          lines.get(line.id).hits = hits
          if (line.spoken) lines.get(line.id).spokenHits = matches(line.spoken, terms)
          for (const hit of hits) {
            if (!contexts.has(hit.entry.id)) contexts.set(hit.entry.id, [])
            contexts.get(hit.entry.id).push(line.id)
          }
        }
      }
      indexed.add(chapter.id)
    }
    // Build once on the first dictionary or library visit. Use the exact
    // attested form, including Finnish vowels, even when search folds them.
    let examplesByWord
    const wordsByText = new Map()
    function indexBook() {
      if (examplesByWord) return
      examplesByWord = new Map()
      for (const ctx of lines.values()) {
        const { line, text } = ctx
        if (!wordsByText.has(text.id)) wordsByText.set(text.id, new Set())
        const inText = wordsByText.get(text.id)
        for (const token of line.text.matchAll(/[\p{L}\d_-]+/gu)) {
          const id = book.wordForms?.[token[0].toLowerCase()]
          if (!words.has(id) || inText.has(id)) continue
          inText.add(id)
          if (!examplesByWord.has(id)) examplesByWord.set(id, [])
          const hit = { i: token.index, end: token.index + token[0].length }
          examplesByWord.get(id).push({ ctx, hit })
        }
      }
    }
    function wordExamples(id) {
      indexBook()
      const examples = examplesByWord.get(id)
      if (!examples?.length) return ''
      return `<details class="word-examples">
        <summary>${FI.icon('book')}<span>${th('lib.context.title', { n: examples.length })}</span>${FI.icon('down')}</summary>
        <div class="source-lines">${examples.map(({ ctx, hit }) =>
          original(ctx, hit, true)).join('')}</div>
        <small class="tip">${th('lib.translation.draft')}</small>
      </details>`
    }

    function suggestion(last) {
      const learned = learnedIds()
      if (!learned.size) return ''
      indexBook()
      const unread = texts.filter(text => !state().library.read[text.id] && text !== last)
      const best = unread.map(text => ({ text, ids: [...wordsByText.get(text.id)].filter(id => learned.has(id)) }))
        .sort((a,b) => b.ids.length - a.ids.length)[0]
      if (!best?.ids.length) return ''
      const sample = best.ids.slice(0, 5).map(id => esc(words.get(id).lemma)).join(' · ')
      return `<section class="lib-recommend">
        <small>${FI.icon('book')}${th('lib.context.label')}</small>
        <h3 lang="fi">${esc(best.text.title)}</h3>
        <p>${th('lib.context.known', { n: best.ids.length })}</p>
        <div lang="fi">${sample}</div>
        <button class="btn sm" data-act="lib-text" data-id="${esc(best.text.id)}">${th('lib.context.read')}${FI.icon('arrowRight')}</button>
      </section>`
    }

    const pageSize = 30
    const fresh = () => ({
      query: '', limit: pageSize, fromSaved: null,
      screen: 'shelf', text: null, current: 0, expanded: new Set(), vocab: new Set(),
      answers: [], quizOpen: false, listen: false, repeat: false, speed: 'normal',
    })
    let view = fresh()
    let playback = null
    let review = null
    let scrollTimer
    const prefs = () => state().preferences
    const chapterName = ch => t('lib.chapter', { n: chapters.indexOf(ch) + 1 })
    const readCount = () => texts.filter(text => state().library.read[text.id]).length
    const activeLine = () => view.text?.lines[view.current]
    const positionLabel = () => t('lib.position', { n: view.current + 1, total: view.text.lines.length })
    function playButton() {
      if (!playback) return FI.icon('play') + th(view.repeat ? 'lib.line.play' : 'lib.play')
      return playback.paused ? FI.icon('play') + th('lib.resume') : FI.icon('pause') + th('lib.pause')
    }
    const secondaryButton = () => playback ? FI.icon('stop') + th('lib.stop') : th('lib.audio.from')
    const lineNode = i => app.querySelector(`.lib-line[data-i="${i}"]`)
    const readerPrefs = () => prefs().reader ?? FI.sanitizePrefs().reader
    function settings(all) {
      const options = Object.entries(FI.READER_OPTIONS).map(([key, choices]) => {
        const values = key === 'typeSize' ? [...choices].sort() : choices
        return `<div class="lib-set"><span>${th('lib.' + key)}</span><div class="seg">
          ${values.map(value => `<button class="segbtn" data-act="lib-setting" data-key="${key}" data-value="${value}"
            aria-pressed="${readerPrefs()[key] === value}">${key === 'typeSize' ? value : th('lib.option.' + value)}</button>`).join('')}
        </div></div>`
      }).join('')
      return `<details class="lib-settings"><summary aria-label="${th('lib.settings')}">Aa</summary>
        <div class="lib-options">
          <div class="actions"><b>${th('lib.settings')}</b><span class="spacer"></span><button class="btn sm" data-act="lib-close-settings">${th('common.close')}</button></div>
          ${options}
          ${FI.Offline ? `<button hidden class="btn sm" data-offline="${esc(view.text.id)}"></button>` : ''}
          <div class="lib-set"><span>${th('lib.translation.title')}</span>${languageSwitch()}</div>
          ${!view.listen && readerPrefs().translations !== 'off' ? `<button class="btn sm" data-act="lib-translation-all" aria-expanded="${all}" aria-controls="lib-lines">
            ${th(all ? 'lib.translation.hideAll' : 'lib.translation.showAll')}</button>` : ''}
          <p class="tip">${th('lib.mode.' + readingMode() + '.tip')}</p>
          <p class="tip">${th('lib.translation.draft')} · ${th('lib.device')}</p>
        </div></details>`
    }
    const back = label => `<button class="btn sm" data-act="lib-back">${FI.icon('arrowLeft')}${th(label)}</button>`
    const close = () => `<button class="info-close" data-modal="cancel" aria-label="${th('common.close')}">${FI.icon('close')}</button>`

    function gloss({ zh, en }) {
      const mode = prefs().meaningLang
      if (zh === en) return `<span>${esc(zh)}</span>`
      return (zh && mode !== 'en' ? `<span lang="zh-CN" class="lib-vocab-zh">${esc(zh)}</span>` : '') +
        (en && mode !== 'zh' ? `<span lang="en" class="lib-vocab-en">${esc(en)}</span>` : '')
    }
    function languageSwitch() {
      return `<div class="seg lib-meaning-lang" role="group" aria-label="${th('lib.translation.title')}">
        ${['zh','en','both'].map(value => `<button class="segbtn${prefs().meaningLang === value ? ' on' : ''}"
          data-act="lib-meaning-lang" data-value="${value}" aria-pressed="${prefs().meaningLang === value}">${th(`lib.translation.${value}`)}</button>`).join('')}
      </div>`
    }
    function wordSound(entry) {
      const word = words.get(entry.audioWordId ?? entry.wordId)
      return sameLemma(word, entry) ? FI.itemAudio(word) : null
    }
    function speakWord(entry, button) {
      stop()
      const clip = wordSound(entry)
      if (!clip && !finnishVoice()) {
        indexChapter(entries.get(entry.id).chapter)
        const lineId = button.dataset.line || state().library.saved[entry.id] || contexts.get(entry.id)?.[0]
        const line = lines.get(lineId)?.line
        if (!line?.audio?.path) { toast(t('lib.context.silent')); return }
        toast(t('lib.context.fallback'))
        const spoken = readingMode() === 'spoken' && line.spoken
        play(spoken || line.text, view.speed, spoken ? line.spokenAudio?.path : line.audio.path, null, button)
        return
      }
      play(spokenTerm(entry), 'normal', clip, null, button)
    }
    const readingMode = () => prefs().readingMode || 'standard'
    function modeSwitch(text) {
      if (!text.lines.some(l => l.spoken)) return ''
      const mode = readingMode()
      return `<div class="lib-mode">
        <div class="seg" role="group" aria-label="${th('lib.mode.label')}">
          ${FI.READING_MODES.map(key => `<button class="segbtn${mode === key ? ' on' : ''}" data-act="lib-mode" data-value="${key}"
            aria-pressed="${mode === key}">${th('lib.mode.' + key)}</button>`).join('')}
        </div>

      </div>`
    }
    function dialogue(line) {
      if (!line.spoken || readingMode() === 'standard') return highlight(line)
      const spoken = highlight(line, true)
      if (readingMode() === 'spoken') return spoken
      return `${highlight(line)}<span class="lib-variant"><small lang="${prefs().uiLang}">${th('lib.mode.spoken')}</small> ${spoken}</span>`
    }
    function highlight(line, spoken = false) {
      const source = spoken ? line.spoken : line.text
      const compare = readingMode() === 'parallel' && line.spoken
      const other = compare ? new Set((spoken ? line.text : line.spoken).toLowerCase().match(/[\p{L}]+/gu)) : null
      const format = s => !other ? esc(s) : esc(s).replace(/[\p{L}]+/gu, word =>
        other.has(word.toLowerCase()) ? word : `<strong>${word}</strong>`)
      if (readerPrefs().vocabulary === 'off') return format(source)
      let out = '', cursor = 0
      lines.get(line.id)[spoken ? 'spokenHits' : 'hits'].forEach(({ i, end, entry }, idx) => {
        out += format(source.slice(cursor, i))
        const saved = Object.hasOwn(state().library.saved, entry.id)
        out += `<button class="lib-w${familiar(entry) ? ' familiar' : ''}${saved ? ' saved' : ''}" data-act="lib-word" data-id="${esc(line.id)}" ${spoken ? 'data-spoken="1"' : ''} data-idx="${idx}">${format(source.slice(i, end))}</button>`
        cursor = end
      })
      return out + format(source.slice(cursor))
    }
    function addButton(entry, lineId, modal = false) {
      const scheduled = !!state().reviews[entry.id]
      const saved = Object.hasOwn(state().library.saved, entry.id)
      const label = scheduled ? 'lib.review.saved' : saved ? 'lib.saved.restart' : 'lib.review.add'
      return `<button class="btn sm${modal && !scheduled ? ' primary' : ''}" data-${modal ? 'modal' : 'act'}="lib-add"
        data-id="${esc(entry.id)}" data-line="${esc(lineId)}" ${scheduled ? 'disabled' : ''}>${FI.icon(scheduled ? 'check' : saved ? 'refresh' : 'bookmark')}${th(label)}</button>`
    }
    function vocab(chapter) {
      const items = chapter.vocab
      if (!items.length) return ''
      const open = view.vocab.has(chapter.id)
      if (open) indexChapter(chapter)
      return `<div class="lib-chapter-vocab">
        <button class="lib-item vocab" data-act="lib-vocab" data-id="${esc(chapter.id)}" aria-expanded="${open}">
          <b>${th('lib.vocab', { n: items.length })}</b><span class="lib-tick">${FI.icon(open ? 'down' : 'right')}</span>
        </button>
        ${open ? `<p class="tip lib-gloss-note">${th('lib.translation.draft')} ${items.some(e => e.enReviewStatus === 'auto-derived') ? th('lib.gloss.auto') : ''}</p>
        <ul class="lib-vocab">${items.map(e => {
          const ids = contexts.get(e.id) ?? []
          const lineId = ids.find(id => lines.get(id).text === view.text) ?? ids[0]
          return `<li>
            <button class="lib-vocab-fi" data-act="lib-say" data-id="${esc(e.id)}" data-line="${esc(lineId ?? '')}" aria-label="${th('audio.word', { text: e.fi })}">
              ${FI.icon('speaker')}<b lang="fi">${esc(e.fi)}</b>${e.colloquial ? `<span class="pill amber">${th('lib.colloquial')}</span>` : ''}
              ${e.standard ? `<span class="lib-std" lang="fi">= ${esc(e.standard)}</span>` : ''}
            </button>
            <span class="lib-vocab-meaning">${gloss(e)}</span>
            <span class="lib-word-tools">
              ${lineId ? `<button class="lib-card-link context-play" data-act="lib-example" data-id="${esc(lineId)}">${FI.icon('speaker')}${th('lib.context.hear')}</button>` : ''}
              ${e.wordId ? `<button class="lib-card-link" data-act="lib-card" data-id="${esc(e.wordId)}">${th('lib.word.card')}</button>` : ''}
              ${addButton(e, lineId)}
            </span>
          </li>`
        }).join('')}</ul>` : ''}
      </div>`
    }

    function original(ctx, hit, fromCard = false) {
      if (!ctx) return ''
      const { line, text } = ctx
      const fi = hit
        ? esc(line.text.slice(0, hit.i)) + `<strong>${esc(line.text.slice(hit.i, hit.end))}</strong>` + esc(line.text.slice(hit.end))
        : esc(line.text)
      return `<blockquote class="lib-context">
        <small>${th('lib.review.line')} · <span lang="fi">${esc(text.title)}</span></small>
        <p lang="fi">${fi}</p><div class="lib-vocab-meaning">${gloss(line.translation)}</div>
        <button class="btn sm" data-${fromCard ? 'act' : 'modal'}="lib-example" ${ctx.spoken ? 'data-spoken="1"' : ''} data-id="${esc(line.id)}">${FI.icon('speaker')}${th('lib.line.play')}</button>
        ${fromCard ? `<button class="btn sm ghost" data-act="context-open" data-id="${esc(line.id)}">${th('lib.context.read')}${FI.icon('right')}</button>` : ''}
      </blockquote>`
    }
    // Sentence bookmarks carry a timestamp, so removing a bookmark on one
    // device can win over an older saved copy on another after import.
    function sentencePanel(id) {
      const ctx = lines.get(id)
      if (!ctx) return
      const note = FI.lineNotes.get(id)
      const marked = state().library.marks?.[id]?.saved
      indexChapter(chapterOf(ctx.text.id))
      const at = note ? ctx.line.text.indexOf(note.anchor) : -1
      const fi = ctx.line.text
      const sentence = at < 0 ? esc(fi) : esc(fi.slice(0,at))+'<strong>'+esc(note.anchor)+'</strong>'+esc(fi.slice(at+note.anchor.length))
      showModal(`<div class="lib-pop"><div class="info-head"><h3>${bilingual('句子解析','Sentence notes')} · ${ctx.i+1}</h3>${close()}</div>
        <p lang="fi">${sentence}</p>${gloss(ctx.line.translation)}
        ${at < 0 ? '' : `<p class="coach-note">${esc(note[prefs().uiLang])}</p>`}
        <div class="actions"><button class="btn" data-modal="lib-example" data-id="${id}">${FI.icon('speaker')}${th('lib.line.play')}</button>
        <button class="btn" data-modal="lib-mark" data-id="${id}" aria-pressed="${!!marked}">${FI.icon('bookmark')}
        ${marked ? bilingual('取消收藏','Remove bookmark') : bilingual('收藏句子','Save sentence')}</button></div></div>`, 'info-modal')
    }

    function readingLog() {
      const library = state().library
      const saved = Object.entries(library.marks ?? {}).filter(([id,m]) => m.saved && lines.has(id))
        .sort((a,b) => b[1].at-a[1].at)
      const visits = Object.entries(library.visits ?? {}).filter(([id]) => lines.has(id))
        .sort((a,b) => b[1]-a[1])
      const seen = new Set()
      const recent = visits.filter(([id]) => {
        const chapter = lines.get(id).text.id
        if (seen.has(chapter)) return false
        seen.add(chapter)
        return true
      })
      const list = (items,history) => items.map(([id,meta]) => {
        const ctx = lines.get(id)
        const date = new Date(history ? meta : meta.at).toLocaleDateString(prefs().uiLang==='zh'?'zh-CN':'en-GB')
        return `<button class="lib-item" data-act="lib-jump" data-id="${id}"><span class="lib-title-group">
          <small>${esc(ctx.text.title)} · ${date} · ${ctx.i+1}/${ctx.text.lines.length}</small>
          <span lang="fi">${esc(ctx.line.text)}</span></span>${FI.icon('right')}</button>`
      }).join('')
      return `<details class="study-note"><summary>${bilingual('收藏句子','Saved sentences')} · ${saved.length}</summary>
        ${list(saved,false) || bilingual('点击课文每行的说明按钮收藏。','Use the info button on a line to save it.')}</details>
        ${recent.length ? `<details class="study-note"><summary>${bilingual('最近阅读','Recently read')}</summary>${list(recent,true)}</details>` : ''}`
    }

    // Resolve only authored forms. If the same written form has several
    // possible cases, display the alternatives and never guess from suffixes.
    function paradigm(word,hit) {
      if (!word?.nominal?.caseForms?.length || !hit) return ''
      const forms = word.nominal.caseForms.filter(f => ['gen','par','ine','ela','ill'].includes(f.case))
      return `<details class="study-note"><summary>${bilingual('查看变格','Explore forms')} · ${esc(word.lemma)}</summary>
        ${word.nominal.gradation ? `<p>${bilingual('辅音交替','Gradation')} · ${esc(word.nominal.gradation)}</p>` : ''}
        ${forms.map(f => {
          const ending = f.suffix?.replace(/^-/,'')
          const split = ending && f.form.endsWith(ending) ? f.form.length-ending.length : f.form.length
          const match = f.form.toLowerCase() === hit.term
          return `<p>${match ? '→ ' : ''}${th('lib.word.forms.'+f.case)} · <span lang="fi">${esc(f.form.slice(0,split))}<strong>${esc(f.form.slice(split))}</strong></span></p>`
        }).join('')}</details>`
    }

    // Listening attempts have their own event and no reading stars. Reveal
    // the transcript only after the learner has committed to an answer.
    function listenCheck() {
      const run = view.check
      const q = view.text.questions[run.index]
      const answered = run.answer != null
      const title = bilingual('听力自测','Listening check')
      const line = q && lines.get(q.lineId).line
      showModal(`<div class="lib-pop"><div class="info-head"><h3>${title} · ${q ? run.index+1 : run.correct}/${view.text.questions.length}</h3>${close()}</div>
        ${!q ? `<p>${bilingual('答对','Correct')} · ${run.correct}</p>` : `
          <p>${esc(q[prefs().uiLang])}</p>
          <button class="btn primary" data-modal="lib-example" data-id="${line.id}" ${readingMode()==='spoken' && line.spoken ? 'data-spoken="1"' : ''}>${FI.icon('speaker')}${th('lib.line.play')}</button>
          <div class="actions">${q.options.map((opt,i) => `<button lang="fi" class="btn" data-modal="lib-check-answer" data-i="${i}" ${answered?'disabled':''}>
            ${answered && opt===q.answer ? '✓ ' : opt===run.answer ? '✕ ' : ''}${esc(opt)}</button>`).join('')}</div>
          ${answered ? `<p lang="fi">${esc(readingMode()==='spoken' && line.spoken ? line.spoken : line.text)}</p>${gloss(line.translation)}
            <button class="btn" data-modal="lib-check-next">${bilingual('继续','Continue')}</button>` : ''}`}</div>`, 'info-modal')
    }
    function entryInfo(entry, hit) {
      const word = words.get(entry.wordId)
      return `<div class="lib-pop-meanings lib-pop-zh">${gloss(entry)}</div>
        ${paradigm(word,hit)}
        ${entry.standard ? `<p class="lib-pop-std">${th('lib.standard')} · <b lang="fi">${esc(entry.standard)}</b></p>` : ''}
        ${hit?.form ? `<p>${th('lib.word.lemma')} · <b lang="fi">${esc(word.lemma)}</b> · ${th(`lib.word.forms.${hit.form}`)}</p>
          <p class="tip">${th('lib.word.derived')}</p>` : ''}
        <p class="tip">${th(entry.enReviewStatus === 'auto-derived' ? 'lib.gloss.autoEntry' : 'lib.translation.draft')}</p>`
    }
    function soundButton(entry, lineId) {
      return `<button class="btn sm only-ico" data-modal="lib-say" data-id="${esc(entry.id)}" data-line="${esc(lineId ?? '')}" aria-label="${th('audio.word', { text: entry.fi })}">${FI.icon('speaker')}</button>`
    }
    function showWord(ctx, hit) {
      const { entry } = hit
      const surface = ctx.line.text.slice(hit.i, hit.end)
      showModal(`<div class="lib-pop">
        <div class="info-head"><h3 lang="fi">${esc(entry.fi)}</h3>${close()}</div>
        ${surface.toLowerCase() !== entry.fi.toLowerCase() ? `<p>${th('lib.word.form')} · <b lang="fi">${esc(surface)}</b></p>` : ''}
        ${entryInfo(entry, hit)}${original(ctx, hit)}
        <div class="actions">
          ${soundButton(entry, ctx?.line.id)}
          ${entry.wordId ? `<button class="btn sm" data-modal="lib-card" data-id="${esc(entry.wordId)}">${th('lib.word.card')}</button>` : ''}
          ${addButton(entry, ctx.line.id, true)}
        </div>
      </div>`, 'info-modal')
    }
    function reviewEntry(id) {
      const record = entries.get(id)
      if (!record) return null
      const { chapter, entry } = record
      const schedule = state().reviews[id]
      const ctx = lines.get(schedule?.lineId)
      return { id, kind: 'library', rec: {}, schedule, from: ctx?.text.title ?? chapterName(chapter),
        label: entry.fi, spoken: spokenTerm(entry), meaning: entry, audio: wordSound(entry) }
    }
    function startReview(ids) {
      review = { ids, index: 0, known: 0 }
      reviewCard(false)
    }
    function reviewCard(reveal) {
      const { ids, index } = review
      const id = ids[index]
      const { entry, chapter } = entries.get(id)
      indexChapter(chapter)
      const ctx = lines.get(state().reviews[id].lineId)
      const hit = ctx?.hits?.find(h => h.entry.id === id)
      showModal(`<div class="lib-pop">
        <div class="info-head"><h3>${th('head.kind.library')} · ${index + 1} / ${ids.length}</h3>${close()}</div>
        <p class="lib-recall" lang="fi">${esc(entry.fi)} ${soundButton(entry, ctx?.line.id)}</p>
        ${reveal ? `${entryInfo(entry, hit)}${original(ctx, hit)}
          <div class="actions"><button class="btn" data-modal="lib-again">${th('game.flashcard.again')}</button>
          <button class="btn primary" data-modal="lib-known">${th('game.flashcard.known')}</button></div>`
          : `<button class="btn primary" data-modal="lib-reveal">${th('lib.review.reveal')}</button>`}
      </div>`)
    }
    function rate(known) {
      const { ids, index } = review
      const studyDay = FI.Store.rateReadingCard(state(), ids[index], known)
      readingMilestone(studyDay?.milestone)
      if (known) review.known++
      review.index++
      persist()
      render()
      if (review.index < ids.length) reviewCard(false)
      else {
        const n = review.known
        review = null
        toast(t('lib.review.summary', { n, again: ids.length - n }))
      }
    }
    function hasDueCards() {
      return FI.Store.dueReviewIds(state()).some(id => entries.has(id))
    }
    function savedEntries() {
      return Object.keys(state().library.saved).reverse().filter(id => entries.has(id))
    }
    function savedResults(ids) {
      const query = foldSearch(view.query)
      const found = ids.filter(id => {
        if (!query) return true
        const e = entries.get(id).entry
        const ctx = lines.get(state().library.saved[id])
        return [e.fi, e.standard, e.zh, e.en, ctx?.text.title, ctx?.line.text].some(s => foldSearch(s).includes(query))
      })
      if (!found.length) return `<p class="empty" role="status">${th('lib.saved.noMatch')}</p>`
      const now = Date.now()
      const due = id => Date.parse(state().reviews[id]?.dueAt) <= now
      found.sort((a, b) => Number(due(b)) - Number(due(a)))
      return `<ul class="saved-list">${found.slice(0, view.limit).map(id => {
        const { entry, chapter } = entries.get(id)
        const schedule = state().reviews[id]
        const ctx = lines.get(state().library.saved[id])
        const date = schedule && new Date(schedule.dueAt).toLocaleDateString(prefs().uiLang === 'en' ? 'en-GB' : 'zh-CN',
          { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
        return `<li>
          <button class="btn sm only-ico" data-act="lib-say" data-id="${esc(id)}" aria-label="${th('audio.word', { text: entry.fi })}">${FI.icon('speaker')}</button>
          <button class="saved-detail" data-act="lib-detail" data-id="${esc(id)}">
            <span><b lang="fi">${esc(entry.fi)}</b><span class="lib-vocab-meaning">${gloss(entry)}</span>
            <small>${esc(ctx?.text.title ?? chapterName(chapter))} · <span class="${due(id) ? 'due' : ''}">${th(!schedule ? 'lib.saved.paused' : due(id) ? 'lib.saved.due' : 'lib.saved.next', { date })}</span></small></span>
            ${FI.icon('right')}
          </button>
        </li>`
      }).join('')}</ul>
      ${found.length > view.limit ? `<button class="btn sm" data-act="lib-more">${th('lib.saved.more', { n: found.length - view.limit })}</button>` : ''}`
    }
    function searchSaved(query) {
      view.query = query
      view.limit = pageSize
      app.querySelector('#lib-saved-results').innerHTML = savedResults(savedEntries())
    }
    function savedPage() {
      const ids = savedEntries()
      return `<div class="wrap">
        <div class="page-head"><h2>${th('lib.saved.title')} · ${ids.length}</h2><span class="spacer"></span>${back('lib.back.shelf')}</div>
        ${!ids.length ? `<div class="empty">${th('lib.saved.empty')}</div>` : `
          <div class="lib-toolbar saved-controls">${languageSwitch()}
            ${hasDueCards() ? `<button class="btn sm primary" data-act="lib-queue">${FI.icon('refresh')}${th('lib.review.open')}</button>` : ''}
          </div>
          <div class="codex-search"><input type="search" id="lib-saved-q" placeholder="${th('lib.saved.search')}" aria-label="${th('lib.saved.search')}" value="${esc(view.query)}"></div>
          <div id="lib-saved-results">${savedResults(ids)}</div>`}
      </div>`
    }
    function savedDetail(id) {
      const { entry, chapter } = entries.get(id)
      indexChapter(chapter)
      const ctx = lines.get(state().library.saved[id])
      const hit = ctx?.hits?.find(h => h.entry.id === id)
      showModal(`<div class="lib-pop">
        <div class="info-head"><h3 lang="fi">${esc(entry.fi)}</h3>${soundButton(entry)}${close()}</div>
        ${entryInfo(entry, hit)}${original(ctx, hit)}
        <div class="actions">
          ${ctx ? `<button class="btn sm" data-modal="lib-source" data-id="${esc(id)}">${FI.icon('articles')}${th('lib.saved.source')}</button>` : ''}
          ${state().reviews[id] ? '' : addButton(entry, ctx?.line.id, true)}
          <button class="btn sm danger" data-modal="lib-forget" data-id="${esc(id)}">${th('lib.saved.remove')}</button>
        </div>
      </div>`, 'info-modal')
    }
    function chapterProgress(text) {
      const lib = state().library
      const pos = lib.positions?.[text.id] ?? (lib.position?.textId === text.id ? lib.position.lineId : null)
      const index = text.lines.findIndex(l => l.id === pos)
      const done = !!lib.read[text.id]
      return { index, done, percent: done ? 100 : Math.max(0, Math.round((index + 1) * 100 / text.lines.length)) }
    }
    function shelf() {
      if (!book) return ''
      const read = readCount()
      const saved = savedEntries()
      const archived = Object.keys(state().library.saved).length - saved.length
      const last = lines.get(state().library.position?.lineId)
      return `<div class="wrap">
        <div class="page-head"><h2>${th('articles.title')}</h2></div>
        <div class="lib-shelf">
        <div class="lib-primary">
        <section class="lib-feature">
          <button class="lib-book" data-act="lib-open">
            <span class="lib-cover" aria-hidden="true"></span>
            <span class="lib-book-meta">
              <small>${th('lib.book.kind')} · ${th('lib.texts', { n: texts.length })}</small>
              <b lang="fi">${esc(book.title)}</b>
              <span>${th('lib.subtitle')}</span>
              <span class="lib-bar"><i style="width:${Math.round(read * 100 / texts.length)}%"></i></span>
              <small>${th('lib.shelf.read', { n: read, total: texts.length })}</small>
            </span>
          </button>
          ${last ? `<p>${esc(chapterName(chapterOf(last.text.id)))} · <b lang="fi">${esc(last.text.title)}</b><br>
            <small>${esc(last.text.titleTranslation[prefs().uiLang])} · ${th('lib.position', { n: last.i + 1, total: last.text.lines.length })}</small></p>` : ''}
          <div class="lib-actions">
            <button class="btn primary" data-act="${last ? 'lib-resume' : 'lib-start'}">${th(last ? 'lib.shelf.continue' : 'lib.shelf.start')}</button>
            <button class="btn" data-act="lib-open">${th('lib.toc')}</button>
          </div>
        </section>
        ${archived ? `<p class="tip">${th('lib.archived', { n: archived })}</p>` : ''}
        </div>
        <div class="lib-extras">
        ${FI.shortReads.shelf(prefs().uiLang,esc,state().library)}
        ${readingLog()}
        ${suggestion(last?.text)}
        <div class="saved-shelf">
          <button class="lib-item" data-act="lib-saved">
            ${FI.icon('bookmark')}
            <span class="lib-title-group"><b>${th('lib.saved.title')} · ${saved.length}</b>
              <small>${th(saved.length ? 'lib.saved.hint' : 'lib.saved.empty')}</small></span>
            ${FI.icon('right')}
          </button>
          ${hasDueCards() ? `<button class="btn sm" data-act="lib-queue">${th('lib.review.open')}</button>` : ''}
        </div>
        ${report()}
        </div>
        </div>
        <details class="lib-rights">
          <summary>${FI.icon('info')}${th('lib.rights.title')}</summary>
          <p>${th('lib.rights.notice')}</p>
        </details>
      </div>`
    }
    // The nine panels share one 3 × 3 sheet. Keep the association stable across reordering.
    const kuppiArt = {
      'kuppi-ovi': [0, 'Nora ja Sami tapaavat pihalla. Noralla on kaksi kassia.', 'Mitä Noran kasseissa on?'],
      'kuppi-laatikko': [1, 'Nora ja Elli katsovat vanhaa valokuvaa.', 'Kuinka monta ihmistä kuvassa on?'],
      'kuppi-aika': [2, 'Nora puhuu puhelimessa pysäkillä.', 'Kenelle Nora soittaa?'],
      'kuppi-paju': [3, 'Nora juo teetä. Sami on pöydän alla.', 'Missä Sami on?'],
      'kuppi-perhe': [4, 'Pöydällä on kolme sinistä kuppia ja yksi keltainen kuppi.', 'Minkä värinen pieni kuppi on?'],
      'kuppi-reitti': [5, 'Nora kävelee sateessa kohti vihreää porttia.', 'Millainen sää on?'],
      'kuppi-ikkuna': [6, 'Leena ja Nora tutkivat kuvaa. Keltaisessa kupissa on kyniä.', 'Mitä keltaisessa kupissa on?'],
      'kuppi-kutsu': [7, 'Nora tekee omenapiirakkaa ja Sami keittää kahvia.', 'Mitä Nora leipoo?'],
      'kuppi-juhlat': [8, 'Nora, Olli, Leena ja Eetu hymyilevät yhdessä.', 'Keitä kuvassa on?']
    }
    function illustration(text, thumbnail = false) {
      const panel = kuppiArt[text.id]
      if (!panel) return ''
      const [i, description, question] = panel
      const axis = [0.4, 50, 99.6]
      const pos = axis[i % 3] + '% ' + axis[Math.floor(i / 3)] + '%'
      const attrs = thumbnail ? 'aria-hidden="true"' : `role="img" aria-label="${esc(description)}"`
      const picture = `<span class="lib-art" style="background-position:${pos}" ${attrs}></span>`
      return thumbnail ? picture : `<figure class="lib-picture" lang="fi">${picture}<figcaption>${esc(question)}</figcaption></figure>`
    }
    function report() {
      const due = FI.Store.dueReviewIds(state()).filter(id => entries.has(id)).length
      const day = FI.Streak.localDay()
      const recent = [day]
      while (recent.length < 7) recent.unshift(FI.Streak.dayBefore(recent[0]))
      const days = new Set(Object.keys(state().library.days ?? {}))
      for (const time of Object.values(state().library.read)) {
        if (typeof time === 'string' && Number.isFinite(Date.parse(time))) days.add(FI.Streak.localDay(new Date(time)))
      }
      return `<div class="lib-stats">
        <span><b>${readCount()} / ${texts.length}</b>${th('lib.finished')}</span>
        <span><b>${days.size}</b>${th('lib.readDays')}</span>
        <span><b>${due}</b>${th('lib.todayDue')}</span>
      </div>
      <details class="lib-report">
        <summary>${th('lib.report')} · ${th('lib.score')} ${FI.Study.readingStars(state())} / ${texts.length * 3} ★</summary>
        <h3>${th('lib.week')} · ${recent.filter(d => days.has(d)).length} / 7</h3>
        <div class="lib-week">${recent.map(d => `<time datetime="${d}" class="${days.has(d) ? 'active' : ''}">${d.slice(5).replace('-', '/')}<br>${days.has(d) ? '✓' : '–'}</time>`).join('')}</div>
        <h3>${th('lib.medals')}</h3>
        <div class="lib-stats">${FI.Progress.badges(state()).filter(b => ['read','read10','read20'].includes(b.id)).map(b =>
          `<span><b>${b.earned ? '✓' : b.value + ' / ' + b.goal}</b>${th('badge.' + b.id)}</span>`).join('')}</div>
        <p hidden data-offline-summary aria-live="polite"></p>
        ${texts.map(text => `<button class="lib-item" data-act="lib-text" data-id="${esc(text.id)}">
          <b lang="fi">${esc(text.title)}</b>${rating(text)}</button>`).join('')}
        <small>${th('lib.starInfo')}</small>
      </details>`
    }
    function rating(text) {
      const best = state().library.scores?.[text.id]
      return best == null ? '—' : `<span class="lib-rating" aria-label="${th('lib.best')} ${best} / 3">${'★'.repeat(best)}${'☆'.repeat(3 - best)}</span>`
    }
    // One attested example per chapter. Keep explanations tied to this usage.
    const notes = {
      'kuppi-ovi': ['Tampereella', 'Tampere', '地名 Tampere 用外部方位格。去坦佩雷用 Tampereelle，在当地用 Tampereella，从当地来用 Tampereelta。', 'Tampere takes external cases. Use Tampereelle for going there, Tampereella for being there and Tampereelta for coming from there.'],
      'kuppi-laatikko': ['laatikossa', 'laatikko', '内格 -ssa 表示在盒子里。加词尾时，kk 在这里弱化为 k。对比 pöydällä（在桌面上）。', 'The inessive ending -ssa means inside the box. Here kk weakens to k. Compare pöydällä, on the table.'],
      'kuppi-aika': ['bussilla', 'bussi', '外格 -lla 也可以表示交通方式。Lähden bussilla 表示我乘公交车出发。', 'The adessive -lla can express a means of transport. Lähden bussilla means I am leaving by bus.'],
      'kuppi-paju': ['viideltä', 'viisi', '说整点时可用 -lta/-ltä。Kello on viisi 是现在五点，viideltä 是在五点。', 'Use -lta/-ltä for the time of an event. Kello on viisi means it is five, while viideltä means at five.'],
      'kuppi-perhe': ['kaksi kuppia', 'kuppi', '主格基数词大于一时，后面的可数名词用单数部分格。对比 yksi kuppi 和 kaksi kuppia。', 'After a nominative cardinal number greater than one, the counted noun takes the singular partitive. Compare yksi kuppi and kaksi kuppia.'],
      'kuppi-reitti': ['keskustaan', 'keskusta', '入格表示移动的目的地。去市中心用 keskustaan，在市中心用 keskustassa。', 'The illative marks the destination. Use keskustaan for going to the centre and keskustassa for being there.'],
      'kuppi-ikkuna': ['Tunnistin', 'tunnistaa', '这里用过去时。对比 tunnistan（我认得）与 tunnistin（我认出了）。末尾的 -n 表示第一人称单数。', 'Compare tunnistan, I recognise, and tunnistin, I recognised. The final -n marks the first person singular.'],
      'kuppi-kutsu': ['kolme päivää', 'päivä', '数词 kolme 后用单数部分格 päivää。Lauantaihin 表示到星期六为止。', 'After kolme, use the singular partitive päivää. Lauantaihin marks the endpoint, until Saturday.'],
      'kuppi-juhlat': ['ei ole ketään', 'olla', '否定句中 ei ole 表示没有。Kukaan 在这里变为部分格 ketään，整句表示院子里一个人也没有。', 'Ei ole means there is no. Kukaan takes the partitive form ketään here. There is nobody in the yard.'],
    }
    const bilingual = (zh,en) => prefs().uiLang === 'zh' ? zh : en
    function grammar(text) {
      const note = notes[text.id]
      const example = note && text.lines.find(l => l.text.includes(note[0]))
      if (!example) return ''
      const [form,lemma,zh,en] = note
      const [start,end] = example.text.split(form)
      return `<details class="study-note"><summary>${bilingual('本章语法','Grammar')} · <b lang="fi">${esc(form)}</b></summary>
        <p lang="fi">${esc(start)}<strong>${esc(form)}</strong>${esc(end)}</p>
        <p>${esc(example.translation[prefs().uiLang])}</p>
        <p><b lang="fi">${esc(lemma)}</b> · ${esc(bilingual(zh,en))}</p></details>`
    }
    let learned = new Set()
    function familiar(entry) {
      const review = state().reviews[entry.id]
      if (review) return review.repetitions > 0 && !review.relearning
      // A contextual card with no safe dictionary link can still become
      // familiar through its own review record above. Never infer mastery
      // from a similarly spelled word or from a pending relearning cycle.
      return !!entry.wordId && learned.has(entry.wordId) &&
        !state().mistakes[entry.wordId]?.count && !state().reviews[entry.wordId]?.relearning
    }
    function coverage(ch) {
      const total = ch.vocab.length
      if (!total) return ''
      const n = ch.vocab.filter(familiar).length
      return `<small>${bilingual('熟悉的重点词','Familiar key words')} ${n}/${total} · ${Math.round(n*100/total)}%</small>`
    }
    function drill(ch) {
      const unknown = ch.vocab.filter(e => !familiar(e))
      const pool = unknown.length ? unknown : ch.vocab
      if (!pool.length) return ''
      return `<details class="study-note"><summary>${bilingual('重点词自测','Test key words')} · ${coverage(ch)}</summary>
        <p>${bilingual('按已学课程词和复习记录估算。点词检查释义，不改变复习时间。','Based on studied words and reviews. Reveal meanings without changing your review schedule.')}</p>
        ${pool.map(e => `<details><summary lang="fi">${esc(e.fi)}</summary>${gloss(e)}
          ${addButton(e,contexts.get(e.id)?.[0] ?? '')}</details>`).join('')}</details>`
    }
    function contents() {
      return `<div class="wrap lib-toc">
        <div class="page-head"><h2 lang="fi">${esc(book.title)}</h2>
          <span class="pill">${readCount()} / ${texts.length}</span>
          <span class="spacer"></span>${back('lib.back.shelf')}
        </div>
        ${[0, 3, 6].map((start, phase) => `<h3 class="lib-phase">0${phase + 1} · ${th('lib.phase.' + phase)}</h3>
          <div class="lib-grid">${chapters.slice(start, start + 3).map(ch => {
            const text = ch.texts[0]
            const { index, done, percent } = chapterProgress(text)
            const active = !done && index >= 0
            return `<section class="lib-chapter${active ? ' ongoing' : ''}">
              <button class="lib-item" data-act="lib-text" data-id="${esc(text.id)}">
                ${illustration(text, true)}
                <span class="lib-title-group">
                  <small>${esc(chapterName(ch))} · ${th(done ? 'lib.done' : active ? 'lib.shelf.continue' : 'lib.new')}
                    ${active ? percent + '%' : ''} ${state().library.scores?.[text.id] != null ? rating(text) : ''} ${done ? FI.icon('check') : ''}</small>
                  <b lang="fi">${esc(text.title)}</b>
                  <span>${esc(text.titleTranslation[prefs().uiLang])}</span>
                  ${coverage(ch)}
                </span>
              </button>
              <p>${esc(text.study.goal[prefs().uiLang])}</p>
              ${active ? `<span class="lib-bar"><i style="width:${percent}%"></i></span>` : ''}
              ${vocab(ch)}
              ${FI.Offline ? `<button hidden class="btn sm" data-offline="${esc(text.id)}"></button>` : ''}
            </section>`
          }).join('')}</div>`).join('')}
      </div>`
    }

    function studyNotes(study) {
      const item = part => `<p><strong lang="fi">${esc(part.fi)}</strong><br>${esc(part[prefs().uiLang])}</p>`
      return `<details class="lib-study">
        <summary>${th('lib.study.title')}</summary>
        ${item(study.pattern)}${item(study.usage)}${item(study.exercise)}
        <details><summary>${th('lib.study.key')}</summary>
          <p lang="fi">${esc(study.solution.fi)}</p></details>
        <p><b>${th('lib.study.task')}</b> · ${esc(study.solution[prefs().uiLang])}</p>
      </details>`
    }

    function chapterCards() {
      return chapterOf(view.text.id).vocab.map(e => e.id)
        .filter(id => Object.hasOwn(state().library.saved, id) && state().reviews[id])
    }
    function outcome() {
      const text = view.text
      const count = chapterCards().length
      return `<section class="lib-outcome" tabindex="-1" role="status">
        <strong>${th('lib.chapterEnd')} · ${esc(text.title)}</strong>
        <p>${th('lib.finished')} ${readCount()} / ${texts.length} · ${th('lib.saved.title')} ${count}</p>
        ${state().library.scores?.[text.id] != null ? `<p>${th('lib.best')} ${rating(text)} · ${th('lib.gain')} +${view.gain ?? 0} ★</p>` : ''}
        ${count ? `<button class="btn sm" data-act="lib-review-chapter">${th('lib.reviewChapter')}</button>` : ''}
      </section>`
    }
    function quiz() {
      const { questions } = view.text
      const count = view.answers.filter((x, i) => x === questions[i].answer).length
      const done = questions.every((q, i) => view.answers[i] != null)
      return `<section class="lib-quiz" id="lib-quiz">
        <button class="lib-item" data-act="lib-quiz" aria-expanded="${view.quizOpen}">
          <b>${th('lib.quiz.title')} · ${questions.length}</b>
          ${done ? th('lib.quiz.score', { n: count, total: questions.length }) : ''} ${FI.icon(view.quizOpen ? 'down' : 'right')}
        </button>
        ${view.quizOpen ? questions.map((q, i) => {
          const answer = view.answers[i]
          const correct = answer === q.answer
          return `<fieldset><legend>${i + 1}. <span lang="fi">${esc(q.fi)}</span><br><small>${esc(q[prefs().uiLang])}</small></legend>
            <div class="actions">${q.options.map((option, j) =>
              `<button class="btn sm" lang="fi" data-act="lib-answer" data-i="${i}" data-idx="${j}"
                ${answer ? 'disabled' : ''}>${answer && option === q.answer ? FI.icon('check') : option === answer ? FI.icon('close') : ''}${esc(option)}</button>`).join('')}</div>
            ${answer ? `<p class="lib-feedback">${th(correct ? 'answer.correct' : 'answer.incorrect', { answer: q.answer })}
              <button class="lib-card-link" data-act="lib-evidence" data-i="${i}">${th('lib.quiz.source', { n: lines.get(q.lineId).i + 1 })}</button></p>` : ''}
          </fieldset>`
        }).join('') : ''}
        ${view.quizOpen && done ? `<button class="btn sm" data-act="lib-retry">${th('lib.quiz.retry')}</button>` : ''}
      </section>`
    }
    function avatar(name) {
      const i = ['Nora', 'Sami', 'Elli', 'Leena', 'Olli', 'Eetu'].indexOf(name)
      if (i < 0) return ''
      return `<span class="lib-face" aria-hidden="true" style="background-position:${i % 2 ? 92.5 : 50}% ${[0, 50, 100][Math.floor(i / 2)]}%"></span>`
    }
    function studyWords(line) {
      if (readerPrefs().translations !== 'side' || readerPrefs().vocabulary === 'off') return ''
      const spoken = readingMode() === 'spoken' && line.spoken
      const hits = lines.get(line.id)[spoken ? 'spokenHits' : 'hits']
      const seen = new Set()
      return hits.map(({ entry }, idx) => {
        if (seen.size >= 2 || seen.has(entry.id)) return ''
        seen.add(entry.id)
        return `<button class="lib-study-word" data-act="lib-word" data-id="${esc(line.id)}" ${spoken ? 'data-spoken="1"' : ''} data-idx="${idx}">
          <b lang="fi">${esc(entry.fi)}</b><span>${gloss(entry)}</span></button>`
      }).join('')
    }
    function lineHTML(line, i) {
      const expanded = view.expanded.has(line.id)
      const current = view.current === i
      const heading = line.scene ? `<h3 class="lib-scene"><span lang="fi">${esc(line.scene.fi)}</span>
        <small>${esc(line.scene[prefs().uiLang])}</small></h3>` : ''
      return `${heading}<div class="lib-line${line.speaker ? '' : ' prose'}${current && playback && !playback.paused ? ' playing' : ''}" data-act="lib-line" data-i="${i}" tabindex="-1" aria-current="${current}">
        ${line.speaker ? `<b class="lib-who" lang="fi">${view.text.lines[i - 1]?.speaker === line.speaker ? '' : avatar(line.speaker)}${esc(line.speaker)}</b>` : ''}
        <span class="lib-say" lang="fi">${dialogue(line)}</span>
        <span class="lib-line-tools">
          <button class="btn sm only-ico" data-act="lib-notes" data-id="${esc(line.id)}" aria-label="${bilingual('句子解析','Sentence notes')} · ${i+1}">${FI.icon(state().library.marks?.[line.id]?.saved ? 'bookmark' : 'info')}</button>
          <button class="btn sm only-ico" data-act="lib-line-play" data-i="${i}" aria-label="${th('lib.line.play')} · ${i + 1}">${FI.icon('speaker')}</button>
          <button ${readerPrefs().translations === 'off' ? 'hidden' : ''} class="btn sm lib-line-translation" data-act="lib-translation-line" data-id="${line.id}"
            aria-expanded="${expanded}" aria-controls="translation-${i}">${th(expanded ? 'lib.translation.hideLine' : 'lib.translation.showLine')}</button>
        </span>
        <div class="lib-translation" id="translation-${i}" ${expanded ? '' : 'hidden'}>${gloss(line.translation)}${expanded ? studyWords(line) : ''}</div>
      </div>`
    }
    app.addEventListener('keydown', e => {
      const details = app.querySelector('.lib-settings[open]')
      if (e.key === 'Escape' && details) {
        e.stopPropagation()
        details.open = false
        details.querySelector('summary').focus()
      }
    })
    // Scrubbing previews a position without restarting audio on each
    // pointer move. Only the committed change below starts a new clip.
    function updateSeek(input) {
      const index = Number(input.value)
      input.style.setProperty('--played', 100 * index / Math.max(1,Number(input.max)) + '%')
      input.setAttribute('aria-valuetext', t('lib.position', {n:index+1,total:Number(input.max)+1}))
    }
    app.addEventListener('input', e => {
      if (e.target.matches('[data-seek]')) updateSeek(e.target)
    })
    app.addEventListener('change', e => {
      if (e.target.matches('[data-seek]')) {
        const index = Number(e.target.value)
        if (playback) startAudio(index, playback.sequence, false, playback.paused)
        else { selectLine(index); reveal(index) }
      }
    })
    app.addEventListener('click', e => {
      if (e.target.closest('.lib-read') && !e.target.closest('button, summary, input, details, [data-act]')) {
        app.querySelector('.lib-head')?.classList.remove('retracted')
      }
      const details = app.querySelector('.lib-settings[open]')
      if (details && !details.contains(e.target)) details.open = false
    })
    function listening() {
      const line = activeLine()
      const blind = view.blind
      const current = readingMode() === 'spoken' && line.spoken ? line.spoken : line.text
      return `<section class="lib-listening">
        ${!blind && readerPrefs().pictures !== 'off' ? illustration(view.text, true) : ''}
        ${!blind && line.speaker ? `<h3>${avatar(line.speaker)} ${esc(line.speaker)}</h3>` : ''}
        <p>${esc(positionLabel())}</p>
        <div class="lib-actions"><button class="btn sm" data-act="lib-continuous" aria-pressed="${!view.step && !view.shadow && !view.blind && !view.repeat}">${bilingual('连续朗读','Continuous')}</button>
          <button class="btn sm" data-act="lib-step" aria-pressed="${!!view.step}">${bilingual('逐句精听','Line by line')}</button>
          ${['blind','shadow'].map(key => `<button class="btn sm" aria-pressed="${!!view[key]}" data-act="lib-${key}">${th('lib.' + key)}</button>`).join('')}</div>
        <button class="btn" data-act="lib-check">${bilingual('听力自测','Listening check')}</button>
        <details><summary>${th('lib.peek')}</summary>
          <p lang="fi">${esc(current)}</p>
          ${readingMode() === 'parallel' && line.spoken ? `<p lang="fi">${esc(line.spoken)}</p>` : ''}
          <details><summary>${th('lib.translation.showLine')}</summary>${gloss(line.translation)}</details>
        </details>
      </section>`
    }
    function player() {
      const listenLabel = th(view.listen ? 'lib.audio.read' : 'lib.audio.listen')
      // Group position and speed separately from transport controls. DOM
      // order follows the two visible rows for keyboard and screen readers.
      return `<div class="lib-player" role="group" aria-label="${bilingual('朗读控制','Audio controls')}">
        <div class="lib-track">
          <button class="btn sm lib-secondary" data-act="${playback ? 'lib-stop' : 'lib-from'}">${secondaryButton()}</button>
          <input type="range" data-seek min="0" max="${view.text.lines.length - 1}" value="${view.current}" aria-label="${th('lib.seek')}">
          <button class="lib-card-link" data-act="lib-current" aria-label="${th('lib.audio.current')} · ${esc(positionLabel())}">${FI.icon('speaker')}<span>${view.current + 1} / ${view.text.lines.length}</span></button>
          <button class="btn sm" data-act="lib-speed" aria-label="${th('lib.audio.speed')} ${FI.SPEECH_RATE[view.speed]}×">${FI.SPEECH_RATE[view.speed]}×</button>
        </div>
        <div class="lib-transport">
          <button class="btn sm" data-act="lib-repeat" aria-pressed="${view.repeat}" title="${th('lib.audio.repeat')}" aria-label="${th('lib.audio.repeat')}">${FI.icon('repeatOne')}<span>${th('lib.audio.repeat')}</span></button>
          <button class="lib-card-link" data-act="lib-prev-line" aria-label="${th('lib.audio.prev')}" ${view.current === 0 ? 'disabled' : ''}>${FI.icon('left')}</button>
          <button class="btn primary sm" data-act="lib-play">${playButton()}</button>
          <button class="lib-card-link" data-act="lib-next-line" aria-label="${th('lib.audio.next')}" ${view.current === view.text.lines.length - 1 ? 'disabled' : ''}>${FI.icon('right')}</button>
          <button class="btn sm" data-act="lib-listen" aria-pressed="${view.listen}" aria-label="${listenLabel}" title="${listenLabel}">${FI.icon(view.listen ? 'articles' : 'headphones')}<span>${listenLabel}</span></button>
        </div>
        ${view.evidence != null ? `<button class="lib-card-link" data-act="lib-return-quiz">${th('lib.quiz.back')}</button>` : ''}
      </div>`
    }
    function reading() {
      const { text } = view
      const chapter = chapterOf(text.id)
      indexChapter(chapter)
      const at = texts.indexOf(text)
      const prev = texts[at - 1], next = texts[at + 1]
      const all = view.expanded.size === text.lines.length
      const opt = readerPrefs()
      return `<div class="wrap lib-read" data-text="${esc(text.id)}" data-study="${!view.listen && opt.translations === 'side' && view.expanded.size > 0}" data-paper="${opt.paper}" style="--reading-size:${opt.typeSize}px;--leading:${({tight:1.55,normal:1.8,airy:2.1})[opt.leading]}">
        <div class="lib-head">
          ${back(view.fromWord ? 'lib.context.back' : view.fromSaved ? 'lib.saved.title' : 'lib.back.toc')}
          <span>${esc(chapterName(chapter))} / ${chapters.length}</span>
          ${view.listen ? '' : `<button class="btn sm lib-panel" data-act="lib-panel" aria-controls="lib-lines">
            ${th(opt.translations === 'side' && view.expanded.size ? 'lib.focus' : 'lib.panel')}</button>`}
          ${settings(all)}
        </div>
        <div class="lib-reading-title"><h2 lang="fi">${esc(text.title)}</h2>
          <small>${esc(text.titleTranslation[prefs().uiLang])}</small>
        </div>
        ${view.listen || opt.pictures === 'off' ? '' : illustration(text)}
        ${!view.listen && text.study ? `<p class="lib-goal">${esc(text.study.goal[prefs().uiLang])}</p>` : ''}
        ${!view.listen ? `<div class="study-aids">${grammar(text)}${drill(chapter)}</div>` : ''}
        ${modeSwitch(text)}
        ${player()}
        ${view.listen ? listening() : `        <div class="lib-lines" id="lib-lines">${text.lines.map(lineHTML).join('')}</div>
        ${quiz()}${text.study ? studyNotes(text.study) : ''}`}
        ${view.finished ? outcome() : ''}
        <div class="lib-foot">
          ${prev ? `<button class="btn sm" data-act="lib-text" data-id="${prev.id}">${FI.icon('arrowLeft')}${th('lib.prev')}</button>` : ''}
          <span class="spacer"></span>
          ${hasDueCards() ? `<button class="btn sm" data-act="lib-queue">${th('lib.review.open')}</button>` : ''}
          ${state().library.read[text.id] ? `<span class="pill teal">${th('lib.done')}</span>` :
            `<button class="btn sm" data-act="lib-finish">${th('lib.doneAction')}</button>`}
          ${next ? `<button class="btn primary sm" data-act="lib-next" data-id="${next.id}">${th('lib.next')}${FI.icon('arrowRight')}</button>` : ''}
        </div>
        ${view.listen ? '' : vocab(chapter)}
      </div>`
    }

    // A translated label, the quiz return button or a rotation can change
    // the dock height. Reserve its measured border box below the last line.
    const playerSize = typeof ResizeObserver === 'function' && new ResizeObserver(entries => {
      for (const {target} of entries) {
        if (target.isConnected) target.closest('.lib-read')?.style.setProperty('--player-height',target.offsetHeight+'px')
      }
    })
    function paint() {
      if (playerSize) playerSize.disconnect()
      if (view.screen === 'read' || view.screen === 'toc') learned = learnedIds()
      const open = view.screen === 'read' && app.querySelector('.lib-read')?.dataset.text === view.text.id
        ? [...app.querySelectorAll('.study-aids details')].map(d => d.open) : []
      app.innerHTML = view.screen === 'read' ? reading() : view.screen === 'toc' ? contents() : view.screen === 'saved' ? savedPage() : shelf()
      FI.PalDock?.place()
      if (open.length) app.querySelectorAll('.study-aids details').forEach((d,i) => { d.open = !!open[i] })
      const dock = app.querySelector('.lib-player')
      if (dock) {
        updateSeek(dock.querySelector('[data-seek]'))
        if (playerSize) playerSize.observe(dock)
      }
      FI.Offline?.bind(app, texts, prefs().uiLang, toast)
    }
    function markRead(gain = 0) {
      const { read } = state().library
      if (read[view.text.id]) return
      read[view.text.id] = new Date().toISOString()
      const { milestone } = FI.Streak.markStudyDay(state())
      readingMilestone(milestone, gain)
      persist()
    }
    function savePosition() {
      const line = activeLine()
      if (!line || view.screen !== 'read') return
      const library = state().library
      const day = FI.Streak.localDay()
      library.days ??= {}
      if (library.position?.lineId === line.id && library.days[day]) return
      library.days[day] = true
      // One timestamp per line bounds the log even if a chapter is replayed
      // daily. The shelf groups these by chapter and resumes the latest line.
      library.visits ??= {}
      library.visits[line.id] = Date.now()
      library.positions ??= {}
      library.positions[view.text.id] = line.id
      library.position = { textId: view.text.id, lineId: line.id, updatedAt: new Date().toISOString() }
      persist()
    }
    function selectLine(i) {
      if (!view.text?.lines[i]) return
      clearTimeout(scrollTimer)
      scrollTimer = null
      const prev = lineNode(view.current)
      prev?.classList.remove('playing')
      prev?.setAttribute('aria-current', 'false')
      view.current = i
      ignoredScroll = window.scrollY
      savePosition()
      const node = lineNode(i)
      node?.setAttribute('aria-current', 'true')
      node?.classList.toggle('playing', !!playback && !playback.paused)
      const counter = app.querySelector('[data-act="lib-current"]')
      if (counter) {
        counter.querySelector('span').textContent = `${i + 1} / ${view.text.lines.length}`
        counter.setAttribute('aria-label', t('lib.audio.current') + ' · ' + positionLabel())
      }
      const seek = app.querySelector('[data-seek]')
      if (seek) {
        seek.value = i
        updateSeek(seek)
      }
      if (view.listen) {
        const panel = app.querySelector('.lib-listening')
        if (panel) panel.outerHTML = listening()
      }
      const before = app.querySelector('[data-act="lib-prev-line"]')
      const after = app.querySelector('[data-act="lib-next-line"]')
      if (before) before.disabled = i === 0
      if (after) after.disabled = i === view.text.lines.length - 1
    }
    function reveal(i, focus = false) {
      const node = lineNode(i)
      if (!node) return
      const r = node.getBoundingClientRect()
      const top = app.querySelector('.lib-head')?.offsetHeight ?? 60
      const bottom = app.querySelector('.lib-player')?.getBoundingClientRect().top ?? innerHeight
      if (focus || r.top < top || r.bottom > bottom - 6) {
        node.scrollIntoView({ block: 'center', behavior: 'instant' })
        ignoredScroll = window.scrollY
      }
      if (focus) node.focus({ preventScroll: true })
    }
    function open(id, i = 0, fromSaved = null, fromWord = false) {
      const text = texts.find(x => x.id === id)
      if (!text) return
      stop()
      view = { ...fresh(), text, screen: 'read', current: i, speed: view.speed,
        fromSaved, fromWord, query: view.query, limit: view.limit }
      if (['all', 'side'].includes(readerPrefs().translations)) view.expanded = new Set(text.lines.map(l => l.id))
      if (!fromWord) savePosition()
      render()
      if (i || fromWord) reveal(i, true)
      else { window.scrollTo(0, 0); ignoredScroll = window.scrollY }
    }

    // A passive scroll records the first visible line. Ignore scrolls
    // caused by audio, evidence jumps and restoration of a saved position.
    let ignoredScroll = null
    let scrollAnchor = 0
    function rememberScroll() {
      scrollTimer = null
      if (playback || view.listen || !app.querySelector('.lib-lines')) return
      const top = app.querySelector('.lib-head').offsetHeight
      const rows = [...app.querySelectorAll('.lib-line')]
      const visible = rows.find(el => {
        const box = el.getBoundingClientRect()
        return box.bottom > top + Math.min(40, box.height / 2)
      })
      if (visible && visible.getBoundingClientRect().top < app.querySelector('.lib-player').getBoundingClientRect().top) selectLine(Number(visible.dataset.i))
    }
    window.addEventListener('scroll', () => {
      if (view.screen !== 'read' || playback || view.listen || !app.querySelector('.lib-lines')) return
      const header = app.querySelector('.lib-head')
      if (window.scrollY < 120 || header.querySelector('details[open]')) header.classList.remove('retracted')
      if (ignoredScroll === window.scrollY) { scrollAnchor = window.scrollY; return }
      if (Math.abs(window.scrollY - scrollAnchor) > 28) {
        header.classList.toggle('retracted', window.scrollY > Math.max(120, scrollAnchor) && !header.querySelector('details[open]'))
        scrollAnchor = window.scrollY
      }
      ignoredScroll = null
      clearTimeout(scrollTimer)
      scrollTimer = setTimeout(rememberScroll, 250)
    }, { passive: true })
    window.addEventListener('pagehide', stop)

    function syncPlay() {
      const button = app.querySelector('[data-act="lib-play"]')
      if (!button) return
      button.innerHTML = playButton()
      const secondary = app.querySelector('.lib-secondary')
      secondary.dataset.act = playback ? 'lib-stop' : 'lib-from'
      secondary.innerHTML = secondaryButton()
      lineNode(view.current)?.classList.toggle('playing', !!playback && !playback.paused)
    }
    function stop() {
      if (scrollTimer) {
        clearTimeout(scrollTimer)
        rememberScroll()
      }
      clearTimeout(playback?.timer)
      playback = null
      stopSound()
      app.querySelector('.lib-line.playing')?.classList.remove('playing')
      syncPlay()
    }
    function pauseAudio() {
      const run = playback
      run.paused = true
      clearTimeout(run.timer)
      // Browser synthesis has no portable seek position. If a recording
      // failed, resume by speaking just this line again.
      if (!run.pending && !run.clip?.pause()) {
        stopSound()
        run.clip = null
      }
      syncPlay()
    }
    function resumeAudio() {
      const run = playback
      run.paused = false
      syncPlay()
      if (run.pending) run.pending()
      else if (!run.clip?.resume()) startAudio(view.current, run.sequence, run.inline)
    }
    // Hint only the next recording. Save-data users and local files skip it.
    let hint
    function warmClip(path) {
      if (!path || navigator.connection?.saveData || location.protocol === 'file:') return
      if (hint?.getAttribute('href') === path) return
      hint?.remove()
      hint = document.createElement('link')
      hint.rel = 'prefetch'
      hint.href = path
      document.head.append(hint)
    }
    function startAudio(i, sequence, inline = false, paused = false) {
      if (!view.text.lines[i]) return
      stop()
      const run = { sequence, inline, paused }
      playback = run
      syncPlay()
      function step(index, second = false) {
        if (playback !== run) return
        selectLine(index)
        reveal(index)
        if (run.paused) {
          run.pending = () => step(index, second)
          return
        }
        run.pending = null
        const line = activeLine()
        const spoken = !!line.spoken && (second || readingMode() === 'spoken')
        const compare = line.spoken && !second && readingMode() === 'parallel'
        const next = run.sequence && !view.repeat && view.text.lines[index + 1]
        if (compare) warmClip(line.spokenAudio?.path)
        else if (next) warmClip(readingMode() === 'spoken' && next.spoken ? next.spokenAudio?.path : next.audio?.path)
        let ended = false
        function done(ok = true) {
          if (ended || playback !== run || run.paused) return
          ended = true
          clearTimeout(run.timer)
          if (!ok) { stop(); toast(t('lib.audio.failed')); return }
          const last = !run.sequence || index === view.text.lines.length - 1
          function advance() {
            if (playback !== run || run.paused) return
            if (compare) step(index, true)
            else if (view.repeat) step(index)
            else if (!last) step(index + 1)
            else {
              stop()
              if (run.sequence) { markRead(); view.finished = true; render() }
            }
          }
          if (last && !view.repeat && !compare) { advance(); return }
          // Pausing in the gap preserves the next action, including any
          // change to repeat mode made before playback resumes.
          run.pending = advance
          if (view.listen && view.step && !compare && !view.repeat) { pauseAudio(); return }
          run.timer = setTimeout(advance, window.FI_FAST_TEST ? 6 : view.listen && view.shadow ? Math.min(10000, 1000 + line.text.length * 75) : 240)
        }
        const speaker = run.inline && lineNode(index)?.querySelector('[data-act="lib-line-play"]')
        run.clip = play(spoken ? line.spoken : line.text, view.speed, spoken ? line.spokenAudio?.path : line.audio?.path, done, speaker || app.querySelector('[data-act="lib-current"]'))
      }
      step(i)
    }
    function skipLine(delta) {
      startAudio(view.current + delta, !!playback?.sequence, false, !!playback?.paused)
    }

    function toggle(set, key) {
      if (set.has(key)) set.delete(key)
      else set.add(key)
    }
    function handle(act, el) {
      const { id, idx, value } = el.dataset
      const i = Number(el.dataset.i)
      const { text } = view
      const entry = entries.get(id)?.entry
      switch (act) {
        case 'lib-mini':
          stop()
          FI.shortReads.open(id,{lang:prefs().uiLang,esc,showModal,close,library:state().library,persist})
          return
        case 'lib-notes': stop(); sentencePanel(id); return
        case 'lib-mark': {
          const marks = state().library.marks ??= {}
          marks[id] = {saved:!marks[id]?.saved,at:Date.now()}
          persist()
          render()
          sentencePanel(id)
          return
        }
        case 'lib-jump': {
          const ctx = lines.get(id)
          if (ctx) open(ctx.text.id,ctx.i)
          return
        }
        case 'lib-check':
          stop()
          view.check = {index:0,correct:0,answer:null}
          listenCheck()
          return
        case 'lib-check-answer': {
          const run = view.check
          if (!run || run.answer != null) return
          const q = text.questions[run.index]
          run.answer = q.options[i]
          if (run.answer === q.answer) run.correct++
          if (run.index+1 === text.questions.length) {
            FI.Store.event(state(),'listening_quiz',{id:text.id,correct:run.correct,total:text.questions.length})
            persist()
          }
          listenCheck()
          return
        }
        case 'lib-check-next':
          stop()
          view.check.index++
          view.check.answer = null
          listenCheck()
          return
        case 'lib-saved':
        case 'lib-open':
        case 'lib-back':
          stop()
          if (act === 'lib-saved') {
            view.query = ''
            view.limit = pageSize
            view.screen = 'saved'
          } else if (act === 'lib-open') view.screen = 'toc'
          else view.screen = view.screen === 'read' ? (view.fromSaved ? 'saved' : 'toc') : 'shelf'
          render()
          window.scrollTo(0, 0)
          if (view.screen === 'toc' && act === 'lib-back' && text) {
            const card = app.querySelector(`.lib-chapter [data-id="${text.id}"]`)
            card?.scrollIntoView({ block: 'nearest' })
            card?.focus({ preventScroll: true })
          }
          if (view.screen === 'saved' && act === 'lib-back') {
            const prior = [...app.querySelectorAll('.saved-detail')].find(button => button.dataset.id === view.fromSaved)
            prior?.scrollIntoView({ block: 'center' })
            prior?.focus({ preventScroll: true })
          }
          return
        case 'lib-detail': stop(); savedDetail(id); return
        case 'lib-more': view.limit += pageSize; break
        case 'lib-source': {
          closeModal()
          const ctx = lines.get(state().library.saved[id])
          if (ctx) open(ctx.text.id, ctx.i, id)
          return
        }
        case 'lib-forget':
          closeModal()
          showModal(`<div class="lib-pop">
            <h3>${th('lib.saved.remove')} · <span lang="fi">${esc(entry.fi)}</span></h3>
            <p>${th('lib.saved.confirm')}</p>
            <div class="actions"><button class="btn" data-modal="cancel">${th('common.cancel')}</button>
            <button class="btn danger" data-modal="lib-forget-confirm" data-id="${esc(id)}">${th('lib.saved.remove')}</button></div>
          </div>`)
          return
        case 'lib-forget-confirm':
          closeModal()
          FI.Store.forgetExpression(state(), id)
          persist()
          toast(t('lib.saved.removed'))
          break
        case 'lib-resume': {
          const last = lines.get(state().library.position?.lineId)
          if (last) open(last.text.id, last.i)
          return
        }
        case 'lib-start': open(texts[0].id); return
        case 'lib-next':
        case 'lib-text': {
          if (act === 'lib-next') markRead()
          const target = texts.find(t => t.id === id)
          if (target) {
            const { index, done } = chapterProgress(target)
            open(id, !done && index > 0 ? index : 0)
          }
          return
        }
        case 'lib-review-chapter': {
          stop()
          const ids = chapterCards()
          if (ids.length) startReview(ids)
          return
        }
        case 'lib-finish':
          markRead()
          view.finished = true
          render()
          app.querySelector('.lib-outcome')?.scrollIntoView({block:'center'})
          return
        case 'lib-vocab': toggle(view.vocab, id); break
        case 'lib-close-settings':
          app.querySelector('.lib-settings').open = false
          app.querySelector('.lib-settings summary').focus()
          return
        case 'lib-panel':
        case 'lib-setting': {
          const panel = el.dataset.act === 'lib-panel'
          const key = panel ? 'translations' : el.dataset.key
          const value = panel ? (readerPrefs().translations === 'side' && view.expanded.size ? 'off' : 'side') : el.dataset.value
          if (!FI.READER_OPTIONS[key]?.includes(value)) return
          const offset = lineNode(view.current)?.getBoundingClientRect().top
          const settingsScroll = app.querySelector('.lib-options').scrollTop
          setPref('reader', { ...readerPrefs(), [key]: value })
          if (key === 'translations') view.expanded = new Set(['all', 'side'].includes(value) ? text.lines.map(l => l.id) : [])
          render()
          const details = app.querySelector('.lib-settings')
          if (!panel) {
            details.open = true
            details.querySelector('.lib-options').scrollTop = settingsScroll
          }
          if (offset != null && window.scrollY > 0) {
            window.scrollBy(0, lineNode(view.current).getBoundingClientRect().top - offset)
            ignoredScroll = window.scrollY
          }
          if (panel) app.querySelector('.lib-panel').focus({ preventScroll: true })
          else details.querySelector(`[data-key="${key}"][data-value="${value}"]`)?.focus({ preventScroll: true })
          return
        }
        case 'lib-mode':
          if (FI.READING_MODES.includes(value) && value !== readingMode()) {
            stop()
            setPref('readingMode', value)
            render()
            app.querySelector(`[data-act="lib-mode"][data-value="${value}"]`)?.focus({ preventScroll: true })
          }
          return
        case 'lib-meaning-lang':
          if (FI.MEANING_LANGS.includes(value)) setPref('meaningLang', value)
          break
        case 'lib-translation-all':
          view.expanded = new Set(view.expanded.size === text.lines.length ? [] : text.lines.map(l => l.id))
          break
        case 'lib-translation-line':
          toggle(view.expanded, id)
          if (!playback) selectLine(lines.get(id).i)
          break
        case 'lib-line':
        case 'lib-line-play': startAudio(i, false, true); return
        case 'lib-play':
          if (!playback) startAudio(view.repeat ? view.current : 0, true)
          else if (playback.paused) resumeAudio()
          else pauseAudio()
          return
        case 'lib-stop': stop(); return
        case 'lib-current': startAudio(view.current, !!playback?.sequence); return
        case 'lib-from': startAudio(view.current, true); return
        case 'lib-prev-line': skipLine(-1); return
        case 'lib-next-line': skipLine(1); return
        case 'lib-speed':
          view.speed = view.speed === 'slow' ? 'normal' : 'slow'
          if (playback && !playback.pending && !playback.clip?.setSpeed(view.speed) && !playback.paused) {
            startAudio(view.current, playback.sequence, playback.inline)
          }
          break
        case 'lib-blind': view.blind = !view.blind; break
        case 'lib-continuous': view.shadow = view.blind = view.step = view.repeat = false; break
        case 'lib-step':
          view.step = !view.step
          view.repeat = view.shadow = false
          break
        case 'lib-shadow': view.shadow = !view.shadow; view.step = false; break
        case 'lib-listen':
          view.listen = !view.listen
          clearTimeout(scrollTimer)
          scrollTimer = null
          render()
          if (!view.listen) reveal(view.current, true)
          else window.scrollTo(0, 0)
          return
        case 'lib-repeat': view.repeat = !view.repeat; view.step = false; break
        case 'lib-word': {
          stop()
          const ctx = lines.get(id)
          selectLine(ctx.i)
          if (el.dataset.spoken) {
            showWord({ ...ctx, line: { ...ctx.line, text: ctx.line.spoken }, spoken: true }, ctx.spokenHits[idx])
          } else showWord(ctx, ctx.hits[idx])
          return
        }
        case 'lib-say': speakWord(entry, el); return
        case 'lib-example': {
          stop()
          const { line } = lines.get(id)
          if (el.dataset.spoken) play(line.spoken, view.speed, line.spokenAudio?.path, null, el)
          else play(line.text, view.speed, line.audio?.path, null, el)
          return
        }
        case 'lib-card':
          if (el.dataset.modal) closeModal()
          openCard(id)
          return
        case 'lib-add':
          if (el.dataset.modal) closeModal()
          if (FI.Store.addReadingCard(state(), id, el.dataset.line || null)) {
            readingMilestone()
            persist()
            toast(t('lib.review.saved'))
          }
          break
        case 'lib-queue': stop(); openQueue(); return
        case 'lib-reveal': closeModal(); reviewCard(true); return
        case 'lib-again':
        case 'lib-known': closeModal(); rate(act === 'lib-known'); return
        case 'lib-quiz':
          stop()
          view.quizOpen = !view.quizOpen
          view.evidence = null
          break
        case 'lib-answer': {
          const q = text.questions[i]
          if (view.answers[i]) return
          const answer = q.options[idx]
          view.answers[i] = answer
          if (text.questions.every((_, n) => view.answers[n] != null)) {
            const correct = text.questions.filter((q, n) => q.answer === view.answers[n]).length
            const score = FI.Study.starsFor(correct, text.questions.length)
            const scores = state().library.scores ??= {}
            FI.Store.event(state(), 'text_quiz', { id:text.id, correct:score, total:text.questions.length })
            const previous = scores[text.id] ?? 0
            scores[text.id] = Math.max(previous, score)
            view.gain = scores[text.id] - previous
            view.finished = true
            const wasRead = state().library.read[text.id]
            markRead(view.gain)
            if (wasRead) { readingMilestone(undefined, view.gain); persist() }
          }
          announce(answer === q.answer ? 'answer.correct' : 'answer.incorrect', { answer: q.answer })
          render()
          if (view.finished && text.questions.every((_, n) => view.answers[n] != null)) {
            const result = app.querySelector('.lib-outcome')
            result?.scrollIntoView({ block: 'center' })
            result?.focus({ preventScroll: true })
          } else app.querySelector(`[data-act="lib-evidence"][data-i="${i}"]`)?.focus({ preventScroll: true })
          return
        }
        case 'lib-retry':
          view.answers = []
          view.gain = 0
          view.finished = false
          view.evidence = null
          render()
          app.querySelector('[data-act="lib-answer"]')?.focus()
          return
        case 'lib-evidence': {
          stop()
          view.evidence = i
          const ctx = lines.get(text.questions[i].lineId)
          selectLine(ctx.i)
          render()
          reveal(ctx.i, true)
          return
        }
        case 'lib-return-quiz': {
          stop()
          const index = view.evidence
          view.evidence = null
          render()
          const source = app.querySelector(`[data-act="lib-evidence"][data-i="${index}"]`)
          source?.scrollIntoView({ block: 'center' })
          source?.focus({ preventScroll: true })
          ignoredScroll = window.scrollY
          return
        }
      }
      render()
    }
    return {
      texts, chapterOf, paint, handle, stop, open, reviewEntry, startReview, searchSaved, wordExamples,
      openSource(lineId) {
        const ctx = lines.get(lineId)
        if (!ctx) return
        const prior = view
        open(ctx.text.id, ctx.i, null, true)
        return () => { view = prior }
      },
      isSource: () => view.fromWord,
      leaveSource() { view.fromWord = false },
      restore() {
        if (view.screen === 'read' && !view.listen) reveal(view.current, true)
      },
      reset() { stop(); view = fresh(); review = null },
    }
  }
})()
