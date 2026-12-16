/* Review queue presentation. State changes and event handling stay in main.js. */
(function () {
  const FI = window.FI

  function tools({ count, mixedKinds, th }) {
    const tooMany = count > FI.GROUP_SIZE
    const start = count ? th(count === 1 ? 'mistake.review.one' : 'mistake.review', { n: count }) : th('mistake.start')
    return `${count
      ? `<button class="btn sm" data-act="mistake-deselect">${FI.icon('close')}${th('mistake.deselect')}</button>`
      : `<button class="btn sm" data-act="mistake-pick-five">${FI.icon('sparkles')}${th('mistake.pickFive')}</button>`}
      <button class="btn primary" data-act="mistake-review" ${count && !tooMany && !mixedKinds ? '' : 'disabled'}>${FI.icon('play')}${start}</button>
      ${tooMany || mixedKinds ? `<span class="tip" role="status">${tooMany ? th('mistake.tooMany', { n: FI.GROUP_SIZE }) : th('mistake.sameKind')}</span>` : ''}`
  }

  function render({ all, filtered, selected, kind, level, returnView, confirmClear, controls, t, th, esc, kindName, meaningInline, imageAlt, speechButton, uiLang }) {
    const kindTabs = [
      ['all', t('mistake.all')], ['word', t('mistake.kind.word')], ['sentence', t('mistake.kind.sentence')],
      ['library', t('head.kind.library')],
    ].map(([value, label]) => `<button class="leveltab ${kind === value ? 'active' : ''}" data-act="mistake-kind" data-kind="${value}" aria-pressed="${kind === value}">${esc(label)}</button>`).join('')
    const levels = [...new Set(all.filter((x) => kind === 'all' || x.kind === kind).map((x) => x.level).filter(Boolean))].sort()
    const levelTabs = ['all', ...levels].map((value) => `<button class="leveltab ${level === value ? 'active' : ''}" data-act="mistake-level" data-level="${value}">${value === 'all' ? esc(t('mistake.all')) : esc(value)}</button>`).join('')

    const rows = filtered.map((x) => {
      const chosen = selected.includes(x.id)
      const date = x.rec.lastWrongAt
        ? new Date(x.rec.lastWrongAt).toLocaleDateString(uiLang === 'en' ? 'en-GB' : 'zh-CN')
        : '—'
      const meta = [
        x.level, kindName(x.kind), esc(x.from),
        x.earlier ? th('start.sample') : x.schedule?.relearning ? th('review.again') : x.schedule?.intervalDays === 0 ? th('lib.review.new')
          : x.schedule ? th('review.dueRow', { days: x.schedule.intervalDays }) : th('mistake.needsPractice'),
        Number(x.rec.count) > 0 ? th('mistake.count', { n: x.rec.count }) : '',
        x.rec.lastWrongAt ? th('mistake.last', { d: date }) : '',
        x.rec.groupId ? th('mistake.source', { s: x.rec.groupId }) : '',
      ].filter(Boolean).join(' · ')
      return `<div class="mistake-row ${chosen ? 'selected' : ''}">
        <label class="mistake-pick">
          <input type="checkbox" data-act="mistake-toggle" data-id="${esc(x.id)}" ${chosen ? 'checked' : ''}>
          <span class="mistake-main">
            <span class="mistake-label" lang="fi">${esc(x.label)}</span>
            <span class="mistake-meaning">${meaningInline(x.meaning.zh, x.meaning.en)}</span>
            <span class="mistake-meta">${meta}</span>
          </span>
        </label>
        ${x.image?.path ? `<img class="mistake-thumb" src="${esc(x.image.path)}" alt="${esc(imageAlt(x.image))}" loading="lazy">` : ''}
        ${speechButton(x.spoken ?? x.label, x.audio, 'audio.review', '', 'mistake-speak')}
        <button class="btn sm ghost" data-act="mistake-remove" data-id="${esc(x.id)}">${th('mistake.remove')}</button>
      </div>`
    }).join('')

    return `<div class="wrap review-queue">
      <div class="page-head">
        <h2>${th('mistake.title')}</h2>
        <button class="btn sm" data-act="mistakes-back">${FI.icon('arrowLeft')}<span>${th(returnView === 'articles' ? 'articles.title' : returnView === 'me' ? 'profile.back' : 'mistake.back')}</span></button>
      </div>
      <details class="review-help"><summary>${th('mistake.how')}</summary><p>${th('mistake.desc', { size: FI.GROUP_SIZE })}</p></details>
      <div class="mistake-tabs">${kindTabs}</div>
      ${levels.length ? `<div class="mistake-tabs">${levelTabs}</div>` : ''}
      ${filtered.length ? `<div class="mistake-tools">${controls}</div>
      <div class="mistake-list">${rows}</div>
      <button class="btn sm danger" data-act="mistake-clear">${th(confirmClear ? 'mistake.clearConfirm' : 'mistake.clear')}</button>`
        : `<div class="empty">${th(all.length ? 'mistake.emptyFilter' : 'mistake.empty')}</div>`}
    </div>`
  }

  FI.ReviewView = { render, tools }
})()
