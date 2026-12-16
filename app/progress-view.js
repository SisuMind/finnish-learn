/* Small, offline progress panels used from Today, Me and game results. */
(function () {
  const FI = window.FI

  FI.progressView = function ({ th, uiLang }) {
    const name = b => th('badge.' + b.id)
    const count = list => list.filter(b => b.earned).length + ' / ' + list.length
    const header = key => `<div class="info-head"><h3>${th(key)}</h3>
      <button class="info-close" data-modal="cancel" aria-label="${th('common.close')}">${FI.icon('close')}</button></div>`
    const medal = b => `<span class="prize prize-${b.tone}${b.earned ? ' earned' : ''}" aria-hidden="true">
      <span>${FI.icon(b.icon)}</span></span>`

    function links(state, counts, week) {
      const list = FI.Progress.badges(state, counts)
      const summary = FI.Progress.memory(state)
      const link = (act, icon, title, value) => `<button data-act="${act}">
        ${FI.icon(icon)}<span><b>${th(title)}</b><small>${value}</small></span>${FI.icon('right')}</button>`
      return `<div class="progress-links">
        ${week ? link('week-report', 'calendar', 'week.title', th('week.activity', { n: FI.Study.weekReport(state).days })) : ''}
        ${link('badges', 'medal', 'badge.title', count(list))}
        ${link('memory-curve', 'chart', 'memory.title', th('memory.preview', { n: summary.longer }))}
      </div>`
    }

    function unlock(list, interactive = false) {
      if (!list.length) return ''
      const tag = interactive ? 'button' : 'div'
      return `<${tag} class="prize-news"${interactive ? ' data-act="badges"' : ''}>
        ${medal(list[0])}<span><small>${th('badge.new')}</small>
        <b>${list.map(name).join(' · ')}</b></span>${FI.icon(interactive ? 'right' : 'sparkles')}
      </${tag}>`
    }

    function badges(list) {
      const next = list.filter(b => !b.earned).sort((a, b) => b.value / b.goal - a.value / a.goal)[0]
      return `${header('badge.title')}
        <div class="prize-summary">${FI.icon('medal')}<b>${count(list)}</b>
          <span>${next ? th('badge.next', { name: name(next) }) : th('badge.all')}</span></div>
        <div class="prize-grid">${list.map(b => `<div class="prize-item${b.earned ? ' won' : ''}" data-badge="${b.id}">
          ${medal(b)}<b>${name(b)}</b><small>${th('badge.' + b.id + '.goal')}</small>
          ${b.earned ? `<strong>${FI.icon('check')}${th('badge.earned')}</strong>` :
            `<span class="prize-progress"><i style="--fill:${100 * b.value / b.goal}%"></i>${b.value}/${b.goal}</span>`}
        </div>`).join('')}</div>`
    }

    // Category spacing represents the five schedule steps. Only neighbours
    // with observations can be connected. An observed zero is still a point.
    function curve(points) {
      const observed = points.filter(p => p.total)
      if (!observed.length) return `<p class="curve-empty">${FI.icon('chart')}${th('memory.wait')}</p>`
      const lines = points.map((p, i) => {
        const prev = points[i - 1]
        if (!prev?.total || !p.total) return ''
        return `<line x1="${20 * i - 10}" y1="${100 - prev.rate}" x2="${20 * i + 10}" y2="${100 - p.rate}" vector-effect="non-scaling-stroke"/>`
      }).join('')
      const current = observed.at(-1)
      return `<div class="curve-plot">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${lines}</svg>
        ${points.map(p => `<button data-modal="curve-point" aria-pressed="${p === current}"
          aria-label="${detail(p)}${p.total ? ' · ' + p.rate + '%' : ''}">
          ${p.total ? `<i style="--value:${p.rate}%"><b>${p.rate}%</b></i>` : '<span>—</span>'}
          <small>${th('memory.interval', { n: p.days })}</small>
        </button>`).join('')}
        </div><p class="curve-detail" role="status">${detail(current)} · ${current.rate}%</p>`
    }
    const detail = p => th(p.total ? 'memory.detail' : 'memory.blank', p)

    function memory(state) {
      const { points, longer, relearning, dueIds, next } = FI.Progress.memory(state)
      const max = Math.max(...points.map(p => p.cards))
      const date = next && new Date(next).toLocaleString(uiLang() === 'zh' ? 'zh-CN' : 'en-GB', {
        month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
      })
      let action = 'start'
      if (state.session?.review) action = 'resume'
      else if (dueIds.length) action = 'review'
      const key = action === 'review' ? 'memory.due' : 'memory.' + action
      const plan = action === 'start' && date ? FI.icon('clock') + th('memory.next', { date })
        : `<button class="btn primary" data-modal="memory-${action}">${th(key, { n: dueIds.length })}${FI.icon('arrowRight')}</button>`
      return `${header('memory.titleFull')}
        <section class="memory-panel">
          <h4>${th('memory.rate')}</h4>
          ${curve(points)}
          <p class="curve-note">${th('memory.note')}</p>
        </section>
        <section class="memory-panel">
          <h4>${th('memory.schedule')}</h4>
          ${max || relearning ? `<p>${th('memory.long', { n: longer })}${relearning ? ' · ' + th('memory.again', { n: relearning }) : ''}</p>
            <div class="interval-bars">${points.map(p => `<div>
              <b>${p.cards}</b><i style="height:${p.cards ? Math.max(3, 50 * p.cards / max) : 0}px"></i>
              <small>${th('memory.interval', { n: p.days })}</small>
            </div>`).join('')}</div>` : `<p>${th('memory.first')}</p>`}
        </section>
        <div class="memory-plan">${plan}</div>`
    }
    return { links, unlock, badges, memory }
  }
})()
