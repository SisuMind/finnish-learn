/* Review queue presentation. State changes and event handling stay in main.js. */
(function () {
  const FI = window.FI

  function render({ all, filtered, selected, kind, level, fromLibrary, confirmClear, groupSize, t, th, esc, kindName, meaningInline, imageAlt, uiLang }) {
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
        <button class="btn sm icon only-ico" data-act="mistake-speak" data-text="${esc(x.spoken ?? x.label)}" data-audio="${esc(x.audio ?? '')}" title="${th('audio.pronounceTitle')}" aria-label="${th('audio.pronounceTitle')}">${FI.icon('speaker')}</button>
        <button class="btn sm ghost" data-act="mistake-remove" data-id="${esc(x.id)}">${th('mistake.remove')}</button>
      </div>`
    }).join('')

    const tooMany = selected.length > groupSize
    const selectedKinds = new Set(filtered.filter((x) => selected.includes(x.id)).map((x) => x.kind))
    const mixedKinds = selectedKinds.size > 1
    return `<div class="wrap">
      <div class="page-head">
        <h2>${th('mistake.title')}</h2>
        <button class="btn sm" data-act="mistakes-back">${FI.icon('arrowLeft')}<span>${th(fromLibrary ? 'articles.title' : 'mistake.back')}</span></button>
      </div>
      <div class="hero"><p>${th('mistake.desc', { size: groupSize })}</p></div>
      <div class="mistake-tabs">${kindTabs}</div>
      ${levels.length ? `<div class="mistake-tabs">${levelTabs}</div>` : ''}
      ${all.length ? (filtered.length
        ? `<div class="mistake-list">${rows}</div>`
        : `<div class="empty">${th('mistake.emptyFilter')}</div>`)
        : `<div class="empty">${th('mistake.empty')}</div>`}
      <div class="mistake-tools">
        <button class="btn sm" data-act="mistake-pick-five" ${filtered.length ? '' : 'disabled'}>${th('mistake.pickFive')}</button>
        <button class="btn primary" data-act="mistake-review" ${selected.length && !tooMany && !mixedKinds ? '' : 'disabled'}>${th('mistake.review', { n: selected.length })}</button>
        ${tooMany ? `<span class="tip">${th('mistake.tooMany', { n: groupSize })}</span>` : ''}
        ${mixedKinds ? `<span class="tip">${th('mistake.sameKind')}</span>` : ''}
        <button class="btn sm danger" data-act="mistake-clear" ${filtered.length ? '' : 'disabled'}>${th(confirmClear ? 'mistake.clearConfirm' : 'mistake.clear')}</button>
      </div>
    </div>`
  }

  FI.ReviewView = { render }
})()
