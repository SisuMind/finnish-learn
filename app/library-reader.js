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
    const tag = kind => `<span class="pill ${kind === 'dialogue' ? 'amber' : 'teal'}">${th(`lib.kind.${kind}`)}</span>`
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
        play(line.text, view.speed, line.audio.path, null, button)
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
        <small>${th('lib.mode.' + mode + '.tip')}</small>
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
      let out = '', cursor = 0
      lines.get(line.id)[spoken ? 'spokenHits' : 'hits'].forEach(({ i, end }, idx) => {
        out += esc(source.slice(cursor, i))
        out += `<button class="lib-w" data-act="lib-word" data-id="${esc(line.id)}" ${spoken ? 'data-spoken="1"' : ''} data-idx="${idx}">${esc(source.slice(i, end))}</button>`
        cursor = end
      })
      return out + esc(source.slice(cursor))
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
    function entryInfo(entry, hit) {
      const word = words.get(entry.wordId)
      return `<div class="lib-pop-meanings lib-pop-zh">${gloss(entry)}</div>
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
    function shelf() {
      if (!book) return ''
      const read = readCount()
      const saved = savedEntries()
      const archived = Object.keys(state().library.saved).length - saved.length
      const last = lines.get(state().library.position?.lineId)
      return `<div class="wrap">
        <div class="page-head"><h2>${th('articles.title')}</h2></div>
        <aside class="lib-rights" aria-labelledby="lib-rights-title">
          <h3 id="lib-rights-title">${FI.icon('info')}${th('lib.rights.title')}</h3>
          <p>${th('lib.rights.notice')}</p>
        </aside>
        <button class="lib-book" data-act="lib-open">
          <span class="lib-cover" aria-hidden="true"><b lang="fi">${esc(book.title)}</b></span>
          <span class="lib-book-meta">
            <b lang="fi">${esc(book.title)}</b>
            <small>${th('lib.book.kind')} · ${th('lib.texts', { n: texts.length })}</small>
            <span class="lib-bar"><i style="width:${Math.round(read * 100 / texts.length)}%"></i></span>
            <small>${th('lib.shelf.read', { n: read, total: texts.length })}</small>
          </span>
          <span class="btn sm${last ? '' : ' primary'}">${th(last ? 'lib.toc' : 'lib.shelf.start')}</span>
        </button>
        ${last ? `<button class="lib-item lib-continue" data-act="lib-resume">
          <span class="lib-title-group"><b lang="fi">${esc(last.text.title)}</b>
          <small>${th('lib.position', { n: last.i + 1, total: last.text.lines.length })}</small></span>
          <span class="btn primary sm">${th('lib.shelf.continue')}</span>
        </button>` : ''}
        ${archived ? `<p class="tip">${th('lib.archived', { n: archived })}</p>` : ''}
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
    function contents() {
      return `<div class="wrap">
        <div class="page-head"><h2 lang="fi">${esc(book.title)}</h2>
          <span class="pill">${readCount()} / ${texts.length}</span>
          <span class="spacer"></span>${languageSwitch()}${back('lib.back.shelf')}
        </div>
        ${chapters.map(ch => `<section class="lib-chapter">
          <h3>${esc(chapterName(ch))}</h3>
          ${ch.texts.map(text => {
            const read = state().library.read[text.id]
            return `<button class="lib-item${read ? ' read' : ''}" data-act="lib-text" data-id="${esc(text.id)}">
              ${illustration(text, true)}
              <span class="lib-title-group"><b lang="fi">${esc(text.title)}</b>
              ${text.titleTranslation.zh !== text.title ? `<small>${gloss(text.titleTranslation)}</small>` : ''}</span>
              ${tag(text.kind)}<span class="lib-tick">${read ? FI.icon('check') + `<span class="sr-only">${th('lib.done')}</span>` : ''}</span>
            </button>`
          }).join('')}
          ${vocab(ch)}
        </section>`).join('')}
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
    function lineHTML(line, i) {
      const expanded = view.expanded.has(line.id)
      const current = view.current === i
      const heading = line.scene ? `<h3 class="lib-scene"><span lang="fi">${esc(line.scene.fi)}</span>
        <small>${esc(line.scene[prefs().uiLang])}</small></h3>` : ''
      return `${heading}<div class="lib-line${line.speaker ? '' : ' prose'}${current && playback && !playback.paused ? ' playing' : ''}" data-act="lib-line" data-i="${i}" tabindex="-1" aria-current="${current}">
        ${line.speaker ? `<b class="lib-who" lang="fi">${esc(line.speaker)}</b>` : ''}
        <span class="lib-say" lang="fi">${dialogue(line)}</span>
        <span class="lib-line-tools">
          <button class="btn sm only-ico" data-act="lib-line-play" data-i="${i}" aria-label="${th('lib.line.play')} · ${i + 1}">${FI.icon('speaker')}</button>
          <button class="btn sm lib-line-translation" data-act="lib-translation-line" data-id="${line.id}"
            aria-expanded="${expanded}" aria-controls="translation-${i}">${th(expanded ? 'lib.translation.hideLine' : 'lib.translation.showLine')}</button>
        </span>
        <div class="lib-translation" id="translation-${i}" ${expanded ? '' : 'hidden'}>${gloss(line.translation)}</div>
      </div>`
    }
    function player() {
      const listenLabel = th(view.listen ? 'lib.audio.read' : 'lib.audio.listen')
      return `<div class="lib-player">
        <div class="lib-toolbar">
          <button class="btn primary sm" data-act="lib-play">${playButton()}</button>
          <button class="btn sm lib-secondary" data-act="${playback ? 'lib-stop' : 'lib-from'}">${secondaryButton()}</button>
          <button class="btn sm" data-act="lib-speed" aria-label="${th('lib.audio.speed')} ${FI.SPEECH_RATE[view.speed]}×">${FI.SPEECH_RATE[view.speed]}×</button>
        </div>
        <button class="btn sm" data-act="lib-repeat" aria-pressed="${view.repeat}" title="${th('lib.audio.repeat')}" aria-label="${th('lib.audio.repeat')}">${FI.icon('repeatOne')}<span>${th('lib.audio.repeat')}</span></button>
        <button class="btn sm" data-act="lib-listen" aria-pressed="${view.listen}" aria-label="${listenLabel}" title="${listenLabel}">${FI.icon(view.listen ? 'articles' : 'headphones')}<span>${listenLabel}</span></button>
        <div class="lib-track">
          <button class="lib-card-link" data-act="lib-prev-line" aria-label="${th('lib.audio.prev')}" ${view.current === 0 ? 'disabled' : ''}>${FI.icon('left')}</button>
          <button class="lib-card-link" data-act="lib-current" aria-label="${th('lib.audio.current')} · ${esc(positionLabel())}">${FI.icon('speaker')}<span>${view.current + 1} / ${view.text.lines.length}</span></button>
          <button class="lib-card-link" data-act="lib-next-line" aria-label="${th('lib.audio.next')}" ${view.current === view.text.lines.length - 1 ? 'disabled' : ''}>${FI.icon('right')}</button>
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
      return `<div class="wrap lib-read">
        <div class="page-head">
          <div class="lib-reading-title">
            <h2 lang="fi">${esc(text.title)}</h2>
            ${text.titleTranslation.zh !== text.title ? `<small>${gloss(text.titleTranslation)}</small>` : ''}
          </div>
          ${tag(text.kind)}<span class="spacer"></span>${back(view.fromWord ? 'lib.context.back' : view.fromSaved ? 'lib.saved.title' : 'lib.back.toc')}
        </div>
        ${view.listen ? '' : illustration(text)}
        ${!view.listen && text.study ? `<p class="lib-goal">${esc(text.study.goal[prefs().uiLang])}</p>` : ''}
        ${modeSwitch(text)}
        ${player()}
        ${view.listen ? '' : `<div class="lib-toolbar lib-translation-tools">
          ${languageSwitch()}
          <button class="btn sm" data-act="lib-translation-all" aria-expanded="${all}" aria-controls="lib-lines">
            ${th(all ? 'lib.translation.hideAll' : 'lib.translation.showAll')}</button>
          ${text.translationStatus === 'draft' ? `<span class="tip">${th('lib.translation.draft')}</span>` : ''}
        </div>
        ${!text.lines[0].audio ? `<p class="tip">${th('lib.device')}</p>` : ''}
        <div class="lib-lines" id="lib-lines">${text.lines.map(lineHTML).join('')}</div>
        ${quiz()}${text.study ? studyNotes(text.study) : ''}`}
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

    function paint() {
      app.innerHTML = view.screen === 'read' ? reading() : view.screen === 'toc' ? contents() : view.screen === 'saved' ? savedPage() : shelf()
    }
    function markRead() {
      const { read } = state().library
      if (read[view.text.id]) return
      read[view.text.id] = new Date().toISOString()
      const { milestone } = FI.Streak.markStudyDay(state())
      readingMilestone(milestone)
      persist()
    }
    function savePosition() {
      const line = activeLine()
      if (!line || view.screen !== 'read') return
      const library = state().library
      if (library.position?.lineId === line.id) return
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
      savePosition()
      const node = lineNode(i)
      node?.setAttribute('aria-current', 'true')
      node?.classList.toggle('playing', !!playback && !playback.paused)
      const counter = app.querySelector('[data-act="lib-current"]')
      if (counter) {
        counter.querySelector('span').textContent = `${i + 1} / ${view.text.lines.length}`
        counter.setAttribute('aria-label', t('lib.audio.current') + ' · ' + positionLabel())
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
      const top = app.querySelector('.lib-player')?.getBoundingClientRect().bottom ?? 120
      if (focus || r.top < top || r.bottom > innerHeight - 104) {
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
      if (!fromWord) savePosition()
      render()
      if (i || fromWord) reveal(i, true)
      else { window.scrollTo(0, 0); ignoredScroll = window.scrollY }
    }

    // A passive scroll records the first visible line. Ignore scrolls
    // caused by audio, evidence jumps and restoration of a saved position.
    let ignoredScroll = null
    function rememberScroll() {
      scrollTimer = null
      if (playback || view.listen || !app.querySelector('.lib-lines')) return
      const top = app.querySelector('.lib-player').getBoundingClientRect().bottom
      const rows = [...app.querySelectorAll('.lib-line')]
      const visible = rows.find(el => el.getBoundingClientRect().bottom > top + 12)
      if (visible && visible.getBoundingClientRect().top < innerHeight - 96) selectLine(Number(visible.dataset.i))
    }
    window.addEventListener('scroll', () => {
      if (view.screen !== 'read' || playback || view.listen || !app.querySelector('.lib-lines')) return
      if (ignoredScroll === window.scrollY) return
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
              if (run.sequence) { markRead(); render() }
            }
          }
          if (last && !view.repeat && !compare) { advance(); return }
          // Pausing in the gap preserves the next action, including any
          // change to repeat mode made before playback resumes.
          run.pending = advance
          run.timer = setTimeout(advance, window.FI_FAST_TEST ? 6 : 240)
        }
        const speaker = run.inline && lineNode(index)?.querySelector('[data-act="lib-line-play"]')
        run.clip = play(spoken ? line.spoken : line.text, view.speed, spoken ? undefined : line.audio?.path, done, speaker || app.querySelector('[data-act="lib-current"]'))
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
        case 'lib-text': open(id); return
        case 'lib-next': markRead(); open(id); return
        case 'lib-finish': markRead(); break
        case 'lib-vocab': toggle(view.vocab, id); break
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
        case 'lib-listen':
          view.listen = !view.listen
          render()
          if (!view.listen) reveal(view.current)
          return
        case 'lib-repeat': view.repeat = !view.repeat; break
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
          if (el.dataset.spoken) play(line.spoken, view.speed, undefined, null, el)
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
          announce(answer === q.answer ? 'answer.correct' : 'answer.incorrect', { answer: q.answer })
          render()
          app.querySelector(`[data-act="lib-evidence"][data-i="${i}"]`)?.focus({ preventScroll: true })
          return
        }
        case 'lib-retry':
          view.answers = []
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
