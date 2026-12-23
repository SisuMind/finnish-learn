/* Small, offline progress panels used from Today, Me and game results. */
(function () {
  const FI = window.FI

  FI.progressView = function ({ th, uiLang }) {
    const title = b => th(b.label ? 'badge.series.' + b.label : 'badge.' + b.id)
    const name = b => b.stages?.length > 1 ? th('badge.series.' + b.id) : title(b)
    const goal = b => b.step ? b.level + ' · ' + th('course.' + b.step) : b.label ? th('badge.stage.' + b.label, { n: b.goal }) : th('badge.' + b.id + '.goal')
    const targets = list => list.map(b => b.next).filter(Boolean).sort((a,b) => b.value / b.goal - a.value / a.goal)
    const emblem = i => `<span class="growth-art" aria-hidden="true" style="background-position:${(i % 4) * 100 / 3}% ${Math.floor(i / 4) * 100 / 3}%"></span>`
    const avatarLevels = [1,2,4,6,8]
    const avatarAllowed = (value, level) => avatarLevels[value] <= level
    function rankReward(state, gain) {
      const rank = FI.Progress.unlockRank(state, gain)
      if (!rank) return ''
      const i = avatarLevels.indexOf(rank.level)
      const reward = i > 0 ? th('growth.avatar' + i) : rank.level === 3 ? th('growth.share') : rank.level === 5 ? th('growth.style') : ''
      return `<div class="rank-reward">${emblem(rank.level - 1)}<span>${th('growth.promoted', {n: rank.level, name: rank[uiLang()]})}
        ${reward ? `<small>${th('growth.newReward', {name: reward})}</small>` : ''}</span></div>`
    }
    function growth(state, expanded = false) {
      const { current, stars, percent, next, remaining } = FI.Progress.growth(state)
      const p = state.preferences
      const avatar = avatarAllowed(p.avatar, current.level) ? p.avatar : 0
      const summary = `<span class="growth-main${p.arcticFrame && FI.Progress.journey(state).chapters===6 ? ' arctic-frame' : ''}">${emblem(avatar ? avatar + 11 : current.level - 1)}
        <span><b>Lv.${current.level} · ${current.fi}</b><small>${current[uiLang()]}${expanded ? ' · ' + stars + ' ★' : ''}</small>
          <span class="level-track"><i style="width:${percent}%"></i></span>
          <small>${next ? th('growth.next', {n:remaining, name:next.fi}) : th('growth.top')}</small>
        </span></span>`
      if (!expanded) return `<button class="growth-link" data-act="growth">${summary}${FI.icon('right')}</button>`
      return `${header('growth.title')}${summary}<p class="tip">${th('growth.intro')}</p>
        <h4>${th('growth.avatar')}</h4>
        <div class="growth-choices">${avatarLevels.map((min,i) =>
          `<button data-modal="growth-avatar" data-value="${i}" aria-pressed="${avatar === i}" ${current.level < min ? 'disabled' : ''}>
            ${emblem(i ? i + 11 : current.level - 1)}${i ? th('growth.avatar' + i) : th('growth.default')}
            <small>Lv.${min}</small></button>`).join('')}</div>
        <div class="growth-options">
          <button class="btn sm" data-modal="growth-card" aria-pressed="${p.auroraCard && current.level >= 3}" ${current.level < 3 ? 'disabled' : ''}>${th('growth.share')}</button>
          <button class="btn sm" data-modal="growth-theme" aria-pressed="${p.theme === 'forest'}" ${current.level < 5 ? 'disabled' : ''}>${th('growth.style')}</button>
        </div>
        <div class="growth-levels">${FI.Progress.ranks.map(r => `<div class="${r.level > current.level ? 'locked' : ''}" aria-current="${r === current}">
          ${emblem(r.level - 1)}<b>Lv.${r.level} · ${r.fi}</b><small>${r[uiLang()]} · ${r.min} ★</small></div>`).join('')}</div>`
    }
    const count = list => list.filter(b => b.earned).length + ' / ' + list.length
    const header = key => `<div class="info-head"><h3>${th(key)}</h3>
      <button class="info-close" data-modal="cancel" aria-label="${th('common.close')}">${FI.icon('close')}</button></div>`
    const medal = b => `<span data-tier="${Math.min(8,b.tier || 1)}" class="prize prize-${b.category}${b.earned ? ' earned' : ''}" aria-hidden="true">
      <span>${b.id === 'kuppi' ? '<svg class="ico" viewBox="0 0 24 24" fill="#ffcc46" stroke="#8c5218" stroke-width="1.4"><path d="M16 7h3a4 4 0 0 1 0 8h-3" fill="none"/><path d="M3 5h14v9a7 5 0 0 1-14 0Z"/><path d="M3 21h16M10 8v8m-3-6 3 3 3-3" fill="none"/></svg>' : FI.icon(b.icon, b.id === 'stars' ? 'medal-star' : '')}</span></span>`

    function links(state, counts, week) {
      const list = FI.Progress.series(FI.Progress.badges(state, counts))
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

    function showcase(records, featured = []) {
      const list = FI.Progress.series(records)
      const upcoming = targets(list).slice(0, 2)
      const earned = list.filter(b => b.earned).sort((a,b) => String(b.date).localeCompare(String(a.date)))
      const pins = featured.map(id => earned.find(b => b.id === id)).filter(Boolean)
      for (const b of earned) if (pins.length < 3 && !pins.includes(b)) pins.push(b)
      return `<button class="me-awards" data-act="badges">
        <span class="me-line"><b>${th('badge.collection')}</b><span>${count(list)} ${FI.icon('right')}</span></span>
        ${pins.length ? `<span class="featured-pins">${pins.map(b => `<span>${medal(b)}<small>${name(b)}</small></span>`).join('')}</span>` : ''}
        ${upcoming.map(b => `<span class="growth-next"><small>${goal(b)} · ${b.value}/${b.goal}</small>
          <span class="level-track"><i style="width:${100 * b.value / b.goal}%"></i></span></span>`).join('')}
      </button>`
    }

    function badges(records) {
      const list = FI.Progress.series(records)
      const next = targets(list)[0]
      const category = id => th('badge.category.' + id)
      const sections = FI.Progress.categories.map(id => {
        const items = list.filter(b => b.category === id)
        return `<section class="prize-section" data-category="${id}">
          <h4>${category(id)} <small>${count(items)}</small></h4>
          <div class="prize-grid">${items.map(b => `<button class="prize-item${b.earned ? ' won' : ''}" data-modal="prize" data-badge="${b.id}">
            ${medal(b)}<b>${name(b)}</b><small>${b.next && b.earned ? th('badge.next', {name:goal(b.next)}) : goal(b.next || b.latest)}</small>
            ${b.earned ? `<strong>${FI.icon('check')}${b.stages.length > 1 ? th('badge.tier',{n:b.tier}) + ' / ' + b.stages.length : th('badge.earned')}</strong>` :
              `<span class="prize-progress"><i style="--fill:${100 * b.value / b.goal}%"></i>${b.value}/${b.goal}</span>`}
          </button>`).join('')}</div>
        </section>`
      })
      return `${header('badge.collection')}
        <div class="prize-summary">${FI.icon('medal')}<b>${count(list)}</b>
          <span>${next ? th('badge.next', { name: name(next) }) : th('badge.all')}</span></div>
        <div class="prize-filters">${['all', ...FI.Progress.categories].map(id =>
          `<button data-modal="prize-filter" data-category="${id}" aria-pressed="${id === 'all'}">${id === 'all' ? th('mistake.all') : category(id)}</button>`).join('')}</div>
        ${sections.join('')}`
    }

    function badgeDetail(b, featured = []) {
      const pinned = featured.includes(b.id)
      return `${header('badge.collection')}<div class="prize-detail">
        ${medal(b)}<h3>${name(b)}</h3>
        ${b.earned ? `<button class="btn sm" data-modal="prize-pin" aria-pressed="${pinned}">${th(pinned ? 'badge.unpin' : 'badge.pin')}</button>` : ''}
        <ol class="prize-steps">${b.stages.map(item => {
          const date = typeof item.date === 'string' ? th('badge.date',{date:item.date}) : th('badge.earlier')
          return `<li class="${item.earned ? 'earned' : ''}"><span>${goal(item)}</span><small>${item.earned ? '✓ ' + date : item.value + ' / ' + item.goal}</small></li>`
        }).join('')}</ol>
        <button class="btn" data-modal="prize-back">${FI.icon('arrowLeft')}${th('badge.viewAll')}</button>
      </div>`
    }

    function path(state) {
      return `<section class="card course-path"><h3>${th('course.path')}</h3>
        <p class="tip">${th('course.note')}</p>
        ${FI.Progress.courses(state).map(c => {
          const steps = c.sample ? ['sample'] : ['explore','finish','consolidate']
          return `<section><h4>${c.level} · ${c.title} <small>${c.done} / ${c.total}</small></h4>
            <div class="course-steps">${steps.map((key, i) => `<span class="${i < c.stage ? 'passed' : ''}">${i < c.stage ? '✓ ' : ''}${th('course.' + key).split(' · ')[0]}</span>`).join('')}</div>
            ${c.sample ? '' : `<small>${th('course.summary',{n:c.delayed,score:c.score})}</small>
              <button class="btn sm" data-act="course-check" data-level="${c.level}" ${c.stage < 2 ? 'disabled' : ''}>${th('course.check')}</button>`}
          </section>`
        }).join('')}
        <p class="tip">${th('course.rule')}</p>
      </section>`
    }

    // Category spacing represents the schedule steps. Only neighbours
    // with observations can be connected. An observed zero is still a point.
    function curve(points, emptyKey = 'memory.wait') {
      const observed = points.filter(p => p.total)
      if (!observed.length) return `<p class="curve-empty">${FI.icon('chart')}${th(emptyKey)}</p>`
      const lines = points.map((p, i) => {
        const prev = points[i - 1]
        if (!prev?.total || !p.total) return ''
        return `<line x1="${100 * (i - .5) / points.length}" y1="${100 - prev.rate}" x2="${100 * (i + .5) / points.length}" y2="${100 - p.rate}" vector-effect="non-scaling-stroke"/>`
      }).join('')
      const current = observed.at(-1)
      return `<div class="curve-scroll"><div class="curve-plot">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${lines}</svg>
        ${points.map(p => `<button data-modal="curve-point" aria-pressed="${p === current}"
          aria-label="${detail(p)}${p.total ? ' · ' + p.rate + '%' : ''}">
          ${p.total ? `<i style="--value:${p.rate}%"><b>${p.rate}%</b></i>` : '<span>—</span>'}
          <small>${th('memory.interval', { n: p.days })}</small>
        </button>`).join('')}
        </div></div><p class="curve-detail" role="status">${detail(current)} · ${current.rate}%</p>`
    }
    const detail = p => th(p.total ? 'memory.detail' : 'memory.blank', p)

    function memory(state) {
      const { points, unaided, longer, relearning, dueIds, next } = FI.Progress.memory(state)
      const max = Math.max(...points.map(p => p.cards))
      const date = next && new Date(next).toLocaleString(uiLang() === 'zh' ? 'zh-CN' : 'en-GB', {
        month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
      })
      let action = 'start'
      if (FI.Store.checkpoint(state, FI.Store.REVIEW_ID)) action = 'resume'
      else if (dueIds.length) action = 'review'
      const key = action === 'review' ? 'memory.due' : 'memory.' + action
      const plan = action === 'start' && date ? FI.icon('clock') + th('memory.next', { date })
        : `<button class="btn primary" data-modal="memory-${action}">${th(key, { n: dueIds.length })}${FI.icon('arrowRight')}</button>`
      return `${header('memory.titleFull')}
        <section class="memory-panel">
          <h4>${th('quick.rate')}</h4>
          ${curve(unaided, 'quick.wait')}
          <p class="curve-note">${th('quick.note')}</p>
        </section>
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
    return { path, rankReward, growth, avatarAllowed, links, unlock, badges, badgeDetail, showcase, memory, header }
  }
})()
