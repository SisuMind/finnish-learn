// Read state at render time: a restore can replace the active profile.
window.FI.reportView = function ({ uiLang, th, today, esc, modeShort, savedGroup, mistakeEntries, groupById, pack }) {
  const FI = window.FI
  function backupScope(state) {
    const paused = Object.keys(state.checkpoints).length + Number(Boolean(state.session))
    const when = Date.parse(state.lastExportedAt)
    const date = Number.isFinite(when) && new Intl.DateTimeFormat(uiLang() === 'zh' ? 'zh-CN' : 'en-GB', {
      dateStyle: 'medium', timeStyle: 'short',
    }).format(when)
    return `<div class="backup-scope">
      <p>${th('backup.local')}</p>
      <b>${date ? th('backup.download', { date }) : th('me.data.never')}</b>
      ${paused ? `<p class="backup-paused">${th('backup.paused', { n: paused })}</p>` : ''}
      <details><summary>${th('backup.scope')}</summary>
        <p>${th('backup.includes')}</p><p>${th('backup.excludes')}</p></details>
    </div>`
  }

  function weekInsights(state,rows) {
    const stats = FI.Coach.outcomes(state,new Set(rows.map(row => row.day)),groupById)
    const zh = uiLang()==='zh'
    const usage = FI.Study.usagePlan(state,pack,new Set(rows.map(r=>r.day)),zh)
    const labels = zh ? ['听选','听写','快速复习首答','阅读理解','到期独立回忆','课文听力'] : ['Listening','Dictation','Quick review first try','Reading','Due recall','Story listening']
    const scores = Object.values(stats.totals).map(([correct,total],i) => ({label:labels[i],correct,total}))
    const focus = scores.filter(s => s.total>=3 && s.correct<s.total).sort((a,b) => a.correct/a.total-b.correct/b.total)[0]
    return `<div class="week-insights"><h4>${zh ? '练习表现' : 'Practice results'}</h4>
      <p>${zh ? '首次学完的词' : 'Newly completed words'} · ${stats.words}　${zh ? '已解决错题' : 'Mistakes resolved'} · ${stats.solved}</p>
      <div class="week-data">${scores.map(s=>`<div><span>${s.label}</span><b>${s.total ? Math.round(100*s.correct/s.total)+'%' : '—'}</b>
        ${s.total ? `<small>${s.correct} / ${s.total}</small>` : ''}</div>`).join('')}</div>
      <p class="tip">${zh ? '按本机保留的练习记录统计，缺少记录时显示 —。' : 'Based on retained practice records. A dash means no data.'}</p>
      ${usage.repeated.map(([pair,n])=>`<p>${zh?'反复混淆':'Often confused'} · <b>${esc(pair)}</b> × ${n}</p>`).join('')}
      ${usage.attempts ? `<p>${zh?'词形运用首答':'First-try forms'} · ${usage.hits} / ${usage.attempts}</p>` : ''}
      ${usage.questions.length ? `<button class="btn sm" data-act="usage-drill">${zh?'根据例句写词形':'Practise forms in context'} · ${usage.questions.length}</button>` : ''}
      ${focus ? `<p>${zh ? '建议下一次优先练习' : 'Next time, focus on'} · <b>${focus.label}</b></p>` : ''}</div>`
  }
  function weekPanel(state,selectedDay) {
    const report = FI.Study.weekReport(state)
    const drill = !savedGroup(FI.Store.REVIEW_ID) && FI.Study.weekDrill(state, mistakeEntries())
    const { week, days, change } = report
    const selected = week.find(row => row.day === selectedDay)
    const stats = selected ?? report
    const max = Math.max(1, ...week.map(row => row.rounds))
    const format = new Intl.DateTimeFormat(uiLang() === 'en' ? 'en-GB' : 'zh-CN', { month: 'short', day: 'numeric' })
    const date = day => format.format(new Date(day + 'T12:00:00'))
    const weak = FI.weakWords(state, FI.learnedPack(state, pack))
    const level = weak[0]?.cefr
    const size = Math.min(FI.GROUP_SIZE, weak.filter(w => w.cefr === level).length)
    const range = `${date(week[0].day)} – ${date(week.at(-1).day)}`
    return `<section class="card week-panel" id="week-panel" aria-labelledby="week-title">
      <div class="card-title">${FI.icon('calendar')}<h3 id="week-title" tabindex="-1">${esc(range)}</h3></div>
      <div class="week-top"><b>${th('week.activity', { n: days })}</b>
        <span>${days && days === change ? '' : th(!days ? 'week.begin' : change > 0 ? 'week.more' : change < 0 ? 'week.less' : 'week.same', { n: Math.abs(change) })}</span>
      </div>
      <div class="week-chart" role="group" aria-label="${th('week.chart')}">
        ${week.map(row => `<button data-act="week-day" data-id="${row.day}" aria-pressed="${row === selected}"
          class="${row.active ? 'active' : ''}" aria-label="${esc(date(row.day))} · ${th(row.active ? 'week.active' : 'week.rest')} · ${th('week.rounds', { n: row.rounds })}">
          <b>${row.rounds}</b><span class="week-bar">${row.rounds ? `<i style="height:${100 * row.rounds / max}%"></i>` : ''}</span>
          <small>${row.day === today() ? th('week.today') : Number(row.day.slice(-2))}</small>
        </button>`).join('')}
      </div>
      <p class="tip">${th('week.chart')}</p>
      <div class="week-summary" aria-live="polite">
        <div class="week-range"><b>${selected ? esc(date(selected.day)) : th('week.total')}</b>
          ${selected ? `<button class="btn sm ghost" data-act="week-day">${th('week.reset')}</button>` : ''}</div>
        <div class="week-data">${['groups','reviews','games','read'].map(key =>
          `<div><span>${th('week.' + key)}</span><b>${stats[key]}</b></div>`).join('')}</div>
      </div>
      ${weekInsights(state,selected ? [selected] : week)}
      <div class="week-action">
        ${drill ? `<button class="btn primary" data-act="week-focus">${FI.icon('target')}${th('week.focus', { mode: modeShort(drill.mode), n: drill.ids.length })}</button>`
          : size ? `<button class="btn primary" data-act="weak-start" data-level="${level}">${FI.icon('target')}${th('week.drill', { level, n: size })}</button>`
          : `<button class="btn" data-act="go-today">${th('common.backToday')}${FI.icon('right')}</button>`}
      </div>
    </section>`
  }

  return {weekPanel,backupScope}
}
