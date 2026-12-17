/* The same local vector scene appears on the profile, in the passport and
   on the exported postcard. Each drawing is self-contained for offline use. */
(function () {
  const FI = window.FI
  const skies = [
    ['#88ccf1','#fff1d1','#66aecb'], ['#ffd3a0','#ffeccf','#67a7ae'],
    ['#91d4ee','#ffefc1','#539fc4'], ['#ffba97','#ffdfb6','#8889af'],
    ['#4679b3','#ffbfaf','#d7e8fa'], ['#091945','#256681','#bddcf5'],
  ]
  const pine = (x, y, scale, color) => `<path transform="translate(${x} ${y}) scale(${scale})" fill="${color}" d="M0 0l-11 28 6-2-12 22 9-3-15 22h46L8 45l9 3L5 26l6 2Z"/>`
  const house = (x, y, color, snow = false) => `<g transform="translate(${x} ${y})">
    <path fill="${color}" d="M0 0v-29l21-17 21 17V0Z"/><path d="M-3-27 21-46 46-27" fill="none" stroke="${snow ? '#eef9ff' : '#4e3940'}" stroke-width="5"/>
    <path fill="#ffe6a1" d="M6-22h7v9H6zm23 0h7v9h-7zM18-32h6v6h-6Z"/><path fill="#593e3c" d="M17 0v-16h8V0Z"/></g>`
  const sights = [
    () => `<g transform="translate(322 33)">
      <path d="M0 99V57h23V40h45v17h24v42Z" fill="#fffbee"/>
      <path d="M-4 58h100L46 36Z" fill="#d4dfdf"/><path d="M-3 57h99M1 92h90" stroke="#f9ffff" stroke-width="5"/>
      <path fill="#97b6c1" d="M10 63h5v24h-5zm16 0h5v24h-5zm17 0h5v24h-5zm17 0h5v24h-5zm16 0h5v24h-5Z"/>
      <path d="M24 40Q24 15 46 12Q68 15 68 40ZM3 52Q3 40 11 38Q19 40 19 52ZM73 52Q73 40 81 38Q89 40 89 52Z" fill="#326d72"/>
      <path d="M46 2v13m-4-9h8" stroke="#cb8726" stroke-width="2"/></g>
      ${house(415,134,'#d28645')}${house(278,134,'#d59660')}<path d="M309 153h58l-12 10h-38Z" fill="#214761"/>
      <path d="M339 107v42h-24Zm5 12v30h18Z" fill="#fff8e6"/>`,
    () => `<path d="M331 101V62l26-27 29 27v39" fill="#fff1df"/><path d="M324 67 357 30l36 37" fill="none" stroke="#7e3f31" stroke-width="8"/>
      ${[0,1,2,3].map((i)=>house(271+i*47,137-i%2*6,i%2?'#ac4936':'#cc5c46')).join('')}
      <path d="M264 138h207m-188 0v12m50-12v12m86-12v12" stroke="#7c4940" stroke-width="5"/>`,
    () => `<path fill="#355f76" d="M329 131l7-80h6l7 80Zm-8-86h36l-6 10h-24Z"/><rect x="322" y="37" width="34" height="7" rx="3" fill="#27516a"/>
      <path d="M339 37V10" stroke="#355f76" stroke-width="2"/>${house(368,135,'#ae5242')}${house(413,135,'#c07549')}`,
    () => `<path d="M352 132l10-86h17l10 86Z" fill="#fff7eb"/><path d="M359 71h23l2 19h-27Z" fill="#dc6047"/>
      <path d="M353 44h35M354 47h33" stroke="#233d5c" stroke-width="4"/><path fill="#ffe088" stroke="#46576e" stroke-width="3" d="M361 42V27h19v15Z"/>
      <path d="M352 28h37l-19-15Z" fill="#bc513e"/>${house(391,134,'#ac483b')}`,
    () => `${pine(322,57,1.1,'#225371')}${pine(412,46,1.35,'#285475')}
      <g transform="translate(330 145) scale(1.5)">${house(0,0,'#bc5139',true)}</g>
      <path d="M246 156q109-31 234-8v44H248Z" fill="#eff8ff"/>`,
    () => `<path d="M274 100l70-44 64 44 39-22 33 21v32H270Z" fill="#6990b3"/>
      <path d="M322 70l22-14 30 20-18-5-10 6-7-9Z" fill="#e1f3ff"/>
      ${pine(359,84,.87,'#163b59')}${pine(381,63,1.22,'#205576')}${house(394,145,'#ad5042',true)}`,
  ]

  function landscape(stop, key) {
    const i = stop.index
    const [top, bottom, lake] = skies[i]
    const snow = i >= 4
    const night = i === 5
    return `<svg xmlns="http://www.w3.org/2000/svg" class="trip-art" aria-hidden="true" viewBox="0 0 480 192" preserveAspectRatio="xMaxYMid slice">
      <defs><linearGradient id="sky-${key}" x2="0" y2="1"><stop stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient></defs>
      <path fill="url(#sky-${key})" d="M0 0h480v145H0z"/>
      ${night ? `<g fill="none" stroke-linecap="round">${Array.from({length:22},(_,j)=>
        `<path stroke="${j<12?'#5ce9c6':'#a4afff'}" opacity="${.7-j*.026}" stroke-width="3" d="M80 ${100+j}Q245 ${-56+j*3} 345 ${51+j}T500 ${6+j*2}"/>`).join('')}</g>`
        : `<circle cx="${i===0?291:411}" cy="54" r="29" fill="#ffdf8d"/><path d="M231 43q6-8 18-7c6-17 30-15 34-1q13-2 17 8m97-20q8-7 14-6 10-15 23 0 9-1 11 6" fill="#fff" opacity=".65"/>`}
      <path d="M0 109Q110 61 224 97T385 95T480 87V142H0Z" fill="${snow?'#7198b2':'#76acbd'}"/>
      <path d="M0 131Q99 86 238 109T395 109T480 96V144H0Z" fill="#397a8c"/>
      <path d="M0 133H480V192H0Z" fill="${lake}"/>
      <path d="M246 140h63m57 20h71m-182 8h54m23 10h59m-2-33h37m-107 3h27" stroke="#efffff" opacity=".68" stroke-width="3" stroke-linecap="round"/>
      ${pine(261,91,.65,'#296780')}${pine(446,65,1.04,'#265a71')}${sights[i]()}
      <path d="M360 192q70-36 120-38v38Z" fill="#214761"/>
      ${pine(438,101,1.18,'#23546b')}${pine(469,42,2.1,'#143e56')}
      ${snow ? Array.from({length:32},(_,j)=>`<circle cx="${(j*73)%474}" cy="${(j*19)%121}" r="${1+j%2*.65}" fill="#fff" opacity=".78"/>`).join('') : ''}
    </svg>`
  }

  async function sceneImage(stop) {
    const picture = new Image()
    const loaded = new Promise((resolve,reject) => { picture.onload = resolve; picture.onerror = reject })
    picture.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(landscape(stop, 'post').replace('<svg ', '<svg width="1440" height="576" '))
    await loaded
    return picture
  }

  async function postcard(stop, date, label) {
    const picture = await sceneImage(stop)
    const canvas = document.createElement('canvas')
    canvas.width = 1440
    canvas.height = 930
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#f4f9fe'
    ctx.fillRect(0,0,1440,930)
    ctx.drawImage(picture,0,0,1440,576)
    ctx.fillStyle = '#173651'
    ctx.font = 'bold 87px system-ui'
    ctx.fillText(stop.name,76,714)
    ctx.font = '46px system-ui'
    ctx.fillText(stop.greeting,79,808)
    ctx.textAlign = 'right'
    ctx.fillStyle = '#126b67'
    ctx.font = 'bold 40px system-ui'
    ctx.fillText(label,1360,706)
    ctx.font = '32px system-ui'
    ctx.fillText(date,1360,765)
    ctx.fillText('Finnish Learn',1360,828)
    const a = document.createElement('a')
    a.download = 'Finnish-Learn-' + stop.name + '.png'
    a.href = canvas.toDataURL('image/png')
    document.body.append(a)
    a.click()
    a.remove()
  }

  FI.journeyView = function ({ th, uiLang, header }) {
    const city = stop => uiLang() === 'zh' ? stop.zh : stop.name
    const label = stop => th('journey.stop', { n: stop.index + 1 })
    const stamp = s => `<span class="trip-stamp" aria-hidden="true">${FI.icon(['globe','book','layers','today','moon','sparkles'][s.index])}<b>FI · 0${s.index+1}</b></span>`
    function hero(trip) {
      const { current, total, next, remaining, percent } = trip
      return `<button class="trip-open" data-act="journey">
        <span class="trip-poster${next ? '' : ' night'}">${landscape(current, 'me')}
          <span class="trip-place"><small>${th('journey.title')} · ${label(current)}</small>
            <b>${city(current)}${FI.icon('right')}</b>
            ${uiLang() === 'zh' ? `<span lang="fi">${current.name}</span>` : ''}
          </span>
        </span>
        <span class="trip-goal"><span>${th('profile.total',{n:total})}</span>
          <b>${next ? th(remaining === 1 ? 'journey.one' : 'journey.next',{n:remaining,city:city(next)}) : th('journey.done')}</b>
        </span><span class="level-track"><i style="width:${percent}%"></i></span></button>`
    }

    function passport(trip, selected = trip.current) {
      const date = s => trip.days[s.day-1] ?? ''
      return `${header('journey.title')}
        <div class="trip-card">
          ${landscape(selected,'pass')}
          <div class="trip-greeting">
            <div><b lang="fi">${selected.greeting}</b><small>${th('journey.welcome',{city:city(selected)})}</small></div>
            <button class="btn only-ico" data-modal="trip-say" data-index="${selected.index}" aria-label="${th('audio.word',{text:selected.greeting})}">${FI.icon('speaker')}</button>
          </div>
          <div class="trip-actions"><button class="btn sm" data-modal="trip-save" data-index="${selected.index}">${FI.icon('download')}${th('journey.save')}</button>
          ${!trip.next ? `<button class="btn sm primary" data-modal="trip-theme">${FI.icon('sparkles')}${th('journey.aurora')}</button>` : ''}</div>
        </div>
        <p class="tip">${th('journey.tip')}</p>
        <div class="trip-stops">${FI.Progress.stops.map(s=>{
          const locked = s.day > trip.total
          return `<button data-modal="trip-visit" data-index="${s.index}" aria-pressed="${s===selected}" ${locked ? 'disabled' : ''}>
            ${stamp(s)}<span><b>${city(s)}</b>${s===trip.current ? `<em>${th('journey.current')}</em>` : ''}
            <small>${s.day ? th('journey.days',{n:s.day}) : th('journey.first')}${date(s) ? ' · '+date(s) : ''}</small></span>
            ${locked ? FI.icon('clock') : FI.icon(s===selected?'check':'right')}
          </button>`
        }).join('')}</div>`
    }

    function arrival(stop, interactive = false) {
      if (!stop) return ''
      const tag = interactive ? 'button' : 'div'
      return `<${tag} class="trip-arrival" ${interactive ? 'data-act="journey"' : ''}>${stamp(stop)}
        <span><small>${label(stop)} · ${th('journey.arrived',{city:city(stop)})}</small><b lang="fi">${stop.greeting}</b></span></${tag}>`
    }

    function calendar(state, month) {
      const {days} = FI.Streak.streakStats(state)
      const date = n => new Date(month.getFullYear(),month.getMonth(),n,12)
      const iso = FI.Streak.localDay
      const locale = uiLang()==='en' ? 'en-GB' : 'zh-CN'
      const year = month.getFullYear(), monthId = iso(month).slice(0,7)
      const yearDays = days.filter(d=>d.startsWith(year+'-'))
      const months = new Set(yearDays.map(d=>d.slice(5,7)))
      const set = new Set(yearDays)
      const now = iso(new Date())
      const cells = Array.from({length: new Date(year,month.getMonth()+1,0).getDate()}, (_,i) => {
        const d = iso(date(i+1))
        return `<span class="${set.has(d)?'studied':''}" ${d===now?'aria-current="date"':''}>${i+1}<span class="sr-only">${th(set.has(d)?'week.active':'week.rest')}</span></span>`
      })
      const skip = (date(1).getDay()+6)%7
      // If the user steps through a gap between study years, keep that year selectable.
      const years = [...new Set([String(year), now.slice(0,4), ...days.map(d=>d.slice(0,4))])].sort().reverse()
      return `${header('profile.calendar')}<div class="trip-month">
        <button class="btn only-ico" data-modal="cal-prev" aria-label="${th('calendar.prev')}" ${!days.length || monthId <= days[0].slice(0,7)?'disabled':''}>${FI.icon('left')}</button>
        <b>${month.toLocaleDateString(locale,{month:'long',year:'numeric'})}</b>
        <button class="btn only-ico" data-modal="cal-next" aria-label="${th('calendar.next')}" ${monthId >= now.slice(0,7)?'disabled':''}>${FI.icon('right')}</button>
        </div><div class="month-days">
          ${Array.from({length:7},(_,i)=>`<small>${new Date(2024,0,i+1).toLocaleDateString(locale,{weekday:uiLang()==='en'?'short':'narrow'})}</small>`).join('')}
          ${'<i></i>'.repeat(skip)}${cells.join('')}
        </div>
        <p class="tip">${th('calendar.month',{n:yearDays.filter(d=>d.startsWith(monthId)).length})}</p>
        <div class="trip-year"><div class="me-line"><b>${th('calendar.year',{year})}</b>
          <select aria-label="${th('calendar.year',{year})}" id="trip-year">${years.map(y=>`<option ${+y===year?'selected':''}>${y}</option>`).join('')}</select></div>
          <p>${th('calendar.days',{n:yearDays.length})} · ${th('calendar.run',{n:FI.Streak.normalizeStreak({days:yearDays}).longest})} · ${th('calendar.months',{n:months.size})}</p>
          ${new Set([...months].map(m=>Math.floor((+m-1)/3))).size===4 ? `<strong>${FI.icon('sparkles')}${th('calendar.surprise')}</strong><small>${th('calendar.seasons')}</small>`:''}
        </div>`
    }
    return { hero, passport, arrival, calendar, postcard, label, landscape, sceneImage }
  }
})()
