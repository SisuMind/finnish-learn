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
    () => `<path fill="#225950" d="M239 128Q300 100 418 122L480 148H239Z"/>
      ${pine(286,75,1.5,'#1b5a52')}${pine(313,52,2,'#337963')}${pine(425,60,1.8,'#174650')}
      ${house(345,130,'#c15a38')}<path d="M360 130v12h33" stroke="#e1bb91" fill="none" stroke-width="6"/>
      <path fill="#e48041" d="M292 154h76q-25 18-76 0"/>`,
    () => `<path d="M267 97h57v-9h18l-4 9h77v38H267z" fill="#2b5772"/>
      <path d="M267 109h148m-119 0v26m35-26v26m34-26v26" stroke="#91d4ee" stroke-width="6"/>
      <path d="M400 110V68h11v42M391 55h29l-6 14h-17z" fill="#315773"/>
      <path d="M272 69l34-8-26-23 8-2 40 20 32-7q15-1 11 5l-42 13-15 20-8 1 5-18-31 5z" fill="#fff"/>`,
    () => `<path fill="#485d56" d="M260 141l39-30h124l30 30Z"/>
      <path fill="#a24638" d="M302 123V60h29v17h59V60h29v63Z"/>
      <path fill="#693a36" d="M294 61l22-31 22 31m45 0 22-31 22 31M330 77l13-22h34l14 22"/>
      <path fill="#542f33" d="M350 123v-17a10 10 0 0 1 20 0v17Z"/>
      <path stroke="#ffcd91" stroke-width="5" d="M316 72v11m89-11v11m-62 4v7m34-7v7"/>`,
  ]

  function landscape(stop, key) {
    const i = stop.scene
    const [top, bottom, lake] = skies[[0,1,2,3,4,5,0,3,1][i]]
    const snow = i === 4 || i === 5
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

  async function postcard(stop, date, label, portrait = false) {
    const picture = await sceneImage(stop)
    const canvas = document.createElement('canvas')
    canvas.width = portrait ? 1080 : 1440
    canvas.height = portrait ? 1440 : 960
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#faf7ed'
    ctx.fillRect(0,0,canvas.width,canvas.height)
    // Keep landmarks at the right edge when cropping to a narrower print.
    if (portrait) ctx.drawImage(picture,720,0,720,576,0,0,1080,864)
    else ctx.drawImage(picture,0,0,1440,576)
    const top = portrait ? 864 : 576
    const right = canvas.width - 68
    ctx.fillStyle = '#126b67'
    ctx.font = 'bold 32px system-ui'
    ctx.fillText('SUOMEN MATKA    /    '+label,65,top+75)
    ctx.fillStyle = '#173651'
    ctx.font = 'bold 88px system-ui'
    ctx.fillText(stop.name,60,top+185,right-300)
    ctx.font = '44px system-ui'
    ctx.fillText(stop.greeting,65,top+260,right-270)
    ctx.fillStyle = '#126b67'
    ctx.font = '32px system-ui'
    ctx.fillText('SisuMind',65,canvas.height-48)
    ctx.textAlign = 'right'
    ctx.fillText(date,right,canvas.height-48)
    ctx.translate(right-94,top+155)
    ctx.rotate(-0.17)
    ctx.strokeStyle = '#126b67'
    ctx.lineWidth = 4
    for (const radius of [90,99]) {
      ctx.beginPath()
      ctx.arc(0,0,radius,0,Math.PI*2)
      ctx.stroke()
    }
    ctx.textAlign = 'center'
    ctx.font = 'bold 30px system-ui'
    ctx.fillText('SUOMI',0,-20)
    ctx.font = 'bold 59px system-ui'
    ctx.fillText(String(stop.index+1).padStart(2,'0'),0,45)
    const a = document.createElement('a')
    a.download = 'SisuMind-' + stop.name + (portrait ? '-portrait' : '') + '.png'
    a.href = canvas.toDataURL('image/png')
    document.body.append(a)
    a.click()
    a.remove()
  }

  // Each city has one short story, three expressions and five vocabulary entries.
  const stories = {
    Helsinki: [
      ["Kauppatorilla tuulee. Menen lautalla Suomenlinnaan.","集市广场上刮着风。我乘渡轮去芬兰堡。","It’s windy at Market Square. I take the ferry to Suomenlinna."],
      ["Mistä lautta lähtee?","渡轮从哪里出发？","Where does the ferry leave from?"],
      ["Yksi lippu, kiitos.","请给我一张票。","One ticket, please."],
      ["Onko tämä paikka vapaa?","这里有人坐吗？","Is this seat free?"],
      ["lautta","渡轮","ferry"],
      ["meri","海","sea"],
      ["lippu","票","ticket"],
      ["vene","小船","boat"],
      ["tori","集市广场","market square"],
    ],
    Porvoo: [
      ["Kävelen joen rannalla. Vanhat ranta-aitat ovat punaisia. Otan sillalta kuvan.","我沿河散步。岸边的老仓库是红色的。我在桥上拍了张照片。","I walk along the river. The old riverside storehouses are red. I take a photo from the bridge."],
      ["Missä vanha kaupunki on?","老城在哪里？","Where is the old town?"],
      ["Mennään sillalle!","我们去桥上吧！","Let’s go to the bridge!"],
      ["Voitko ottaa kuvan?","能帮我拍张照吗？","Could you take a photo?"],
      ["joki","河","river"],
      ["silta","桥","bridge"],
      ["punainen","红色的","red"],
      ["kuva","照片","photo"],
      ["aitta","仓房","storehouse"],
    ],
    Espoo: [
      ["Olen Nuuksiossa. Polku vie metsän läpi järven rantaan. Kuuntelen lintuja.","我在努克西奥。小路穿过森林，通向湖边。我听着鸟鸣。","I’m in Nuuksio. A trail leads through the forest to the lake. I listen to the birds."],
      ["Mihin tämä polku vie?","这条小路通向哪里？","Where does this trail lead?"],
      ["Onko sinulla kartta?","你有地图吗？","Do you have a map?"],
      ["Pidetään tauko.","我们休息一下吧。","Let’s take a break."],
      ["metsä","森林","forest"],
      ["polku","小路","trail"],
      ["järvi","湖","lake"],
      ["kivi","石头","rock"],
      ["lintu","鸟","bird"],
    ],
    Vantaa: [
      ["Lentokone laskeutuu Vantaalle. Haen matkalaukkuni ja menen asemalle.","飞机降落在万塔。我取了行李箱，前往车站。","The plane lands in Vantaa. I pick up my suitcase and go to the station."],
      ["Missä juna-asema on?","火车站在哪儿？","Where is the train station?"],
      ["Meneekö tämä juna Helsinkiin?","这趟车去赫尔辛基吗？","Does this train go to Helsinki?"],
      ["Milloin lähdemme?","我们什么时候出发？","When do we leave?"],
      ["lentoasema","机场","airport"],
      ["juna","火车","train"],
      ["matkalaukku","行李箱","suitcase"],
      ["asema","车站","station"],
      ["lentokone","飞机","plane"],
    ],
    Tampere: [
      ["Tampereella on monta yleistä saunaa. Menemme ystävän kanssa rantasaunaan. Saunan jälkeen uimme järvessä.","坦佩雷有许多公共桑拿房。我和朋友去湖边蒸桑拿，之后到湖里游泳。","Tampere has many public saunas. A friend and I visit a lakeside sauna. Afterwards we swim in the lake."],
      ["Mennäänkö saunaan?","我们去蒸桑拿吗？","Shall we go to the sauna?"],
      ["Saanko heittää löylyä?","我可以往桑拿石上浇水吗？","May I pour water on the sauna stones?"],
      ["Vesi on kylmää!","水好凉！","The water is cold!"],
      ["sauna","桑拿房","sauna"],
      ["löyly","桑拿蒸汽","sauna steam"],
      ["ranta","岸边","shore"],
      ["pyyhe","毛巾","towel"],
      ["uida","游泳","to swim"],
    ],
    Hämeenlinna: [
      ["Hämeenlinnassa käymme Hämeen linnassa. Pihalla on hiljaista. Ystäväni avaa ison oven.","我们在海门林纳参观海梅城堡。院子里很安静。朋友推开一扇大门。","In Hämeenlinna we visit Häme Castle. The courtyard is quiet. My friend opens a large door."],
      ["Miten pääsen linnaan?","怎么去城堡？","How do I get to the castle?"],
      ["Paljonko lippu maksaa?","门票多少钱？","How much is a ticket?"],
      ["Saako täällä kuvata?","这里可以拍照吗？","Can I take photos here?"],
      ["linna","城堡","castle"],
      ["piha","院子","courtyard"],
      ["ovi","门","door"],
      ["avata","打开","to open"],
      ["hiljainen","安静的","quiet"],
    ],
  }

  FI.journeyView = function ({ th, uiLang, header }) {
    const city = stop => uiLang() === 'zh' ? stop.zh : stop.name
    const label = stop => th('journey.stop', { n: stop.index + 1 })
    const stamp = s => `<span class="trip-stamp" aria-hidden="true">
      <svg class="ico" viewBox="255 19 188 138" style="width:34px;height:25px;stroke:none;filter:grayscale(1)">${sights[s.scene]()}</svg>
      <b>FI · ${String(s.index+1).padStart(2,'0')}</b></span>`
    function hero(trip) {
      const { current, total, next, remaining, percent } = trip
      return `<button class="trip-open" data-act="journey">
        <span class="trip-poster${current.scene === 5 ? ' night' : ''}">${landscape(current, 'me')}
          <span class="trip-place"><small>${th('journey.title')} · ${current.index+1}/${FI.Progress.stops.length}</small>
            <b>${city(current)}${FI.icon('right')}</b>
            ${uiLang() === 'zh' ? `<span lang="fi">${current.name}</span>` : ''}
          </span>
        </span>
        <span class="trip-goal"><span>${th('profile.total',{n:total})}</span>
          <b>${next ? th(remaining === 1 ? 'journey.one' : 'journey.next',{n:remaining,city:city(next)}) : th('journey.done')}</b>
        </span><span class="level-track"><i style="width:${percent}%"></i></span></button>`
    }

    // Approximate positions on a small, deliberately schematic map of Finland.
    const points = [[95,299],[111,295],[88,300],[98,291],[80,265],[89,279],
      [108,277],[110,246],[144,225],[97,164],[132,262],[155,253],
      [84,143],[98,121],[112,96],[130,78],[135,67],[122,58],
      [52,295],[46,292],[39,281],[39,268],[31,230],[15,304],
      [145,276],[155,272],[177,242],[174,227],[170,212],[134,195],
      [156,144],[156,136],[86,88],[76,97],[29,48],[113,20]]
    function season() {
      const month = Number(new Intl.DateTimeFormat('en', {month:'numeric', timeZone:'Europe/Helsinki'}).format(new Date()))
      return ['winter','spring','summer','autumn'][Math.floor(month%12/3)]
    }
    function route(trip, chapter) {
      const first = chapter * 6
      const line = points.slice(first, first+6)
      const count = Math.max(0, Math.min(6, trip.current.index-first+1))
      const done = line.slice(0,count)
      if (count > 0 && count < 6) {
        const point = line[count-1].map((v,j) => v + (line[count][j]-v)*trip.percent/100)
        done.push(point)
      }
      const xs = line.map(p => p[0]), ys = line.map(p => p[1])
      const left = Math.min(...xs), top = Math.min(...ys)
      const width = Math.max(...xs)-left, height = Math.max(...ys)-top
      const w = Math.max(72, width+24, (height+44)*212/330)
      const h = w*330/212
      const box = [left+(width-w)/2,top+(height-h)/2-7,w,h].join(' ')
      return `<button class="trip-zoom" data-modal="trip-zoom" aria-pressed="false">
        <svg class="trip-map ${season()}" viewBox="0 0 212 330" data-closeup="${box}" aria-hidden="true">
        <path d="M33 296L38 255 22 229 43 216 51 207 75 191 91 169 85 150 71 146 76 120 61 91 63 74 21 53 28 39 59 57 81 51 91 26 116 10 131 19 129 32 151 45 149 69 141 83 156 112 153 124 166 130 159 157 171 178 160 192 190 216 191 234 161 268 138 287 110 302 66 313Z M8 305l7-8 9 6-7 8Z" fill="#f6f3df" stroke="#a6c9ba" stroke-width="2"/>
        <path d="M126 235l16-15-9 23 14-3-11 13-15 7 5-14-13 4zm-26 14 4 26-9-7zm16-201 16-6 3 10-15 5z" fill="#b2dbe2"/>
        <text x="12" y="26" font-size="12" fill="#315a61">${th('journey.'+season())}</text>
        <polyline points="${line.join(' ')}" stroke="#768d89" fill="none" stroke-width="2" stroke-dasharray="3 4"/>
        ${done.length>1 ? `<polyline points="${done.join(' ')}" stroke="#11715f" fill="none" stroke-width="3"/>` : ''}
        ${line.map(([x,y],j) => `<circle class="${first+j===trip.current.index ? 'trip-here' : ''}" cx="${x}" cy="${y}" r="3.4" fill="${j<count?'#11715f':'#899994'}" stroke="white"/>`).join('')}
        ${line.map(([x,y],j) => first+j === trip.current.index ?
          `<g transform="translate(${x} ${y})"><path d="M0 0Q-18-21 0-22Q18-21 0 0" fill="#cd572d"/><circle cy="-14" r="4" fill="white"/></g>` : '').join('')}
      </svg><span>${th('journey.zoom')}</span></button>`
    }

    function passport(trip, selected = trip.current, tab = 'map', chapter = selected.chapter) {
      const date = s => trip.days[s.day-1] ?? ''
      const button = s => `<button data-modal="trip-visit" data-index="${s.index}" aria-pressed="${s===selected}" ${s.day>trip.total?'disabled':''}>
        ${s.day>trip.total ? `<span class="trip-stamp pending" aria-hidden="true">${String(s.index+1).padStart(2,'0')}</span>` : stamp(s)}<span><b>${s.name}</b>${s===trip.current ? `<em>${th('journey.current')}</em>` : ''}
        <small>${date(s) || (s.day ? th('journey.days',{n:s.day}) : th('journey.first'))}</small></span></button>`
      const sections = Array.from({length:6}, (_,i) => i)
      return `${header('journey.title')}
        <div class="trip-tabs" data-view="${tab}" data-selected="${selected.index}" data-chapter="${chapter}">
          ${['map','passport'].map(v => `<button data-modal="trip-${v}" aria-pressed="${v===tab}">${th('journey.'+v)}</button>`).join('')}
        </div>
        <div class="trip-card">
          ${landscape(selected,'pass')}
          <div class="trip-greeting">
            <div><b lang="fi">${selected.greeting}</b><small>${th('journey.welcome',{city:city(selected)})} · ${date(selected) || th('journey.first')}</small></div>
            <button class="btn only-ico" data-modal="trip-say" data-index="${selected.index}" aria-label="${th('audio.word',{text:selected.greeting})}">${FI.icon('speaker')}</button>
          </div>
          ${culture(selected)}
          <div class="trip-actions">${['save','portrait'].map(action=>`<button class="btn sm" data-modal="trip-${action}" data-index="${selected.index}">${FI.icon('download')}${th('journey.'+action)}</button>`).join('')}
          ${trip.aurora ? `<button class="btn sm primary" data-modal="trip-theme">${FI.icon('sparkles')}${th('journey.aurora')}</button>` : ''}</div>
        </div>
        <div class="trip-caption"><strong>${th('journey.route',{n:trip.current.index+1})}</strong>
          <small>${trip.next ? th(trip.remaining===1?'journey.one':'journey.next',{n:trip.remaining,city:city(trip.next)}) : th('journey.done')}</small></div>
        ${tab === 'map' ? `<select class="trip-chapter" aria-label="${th('journey.map')}">${sections.map(i => `<option value="${i}" ${i===chapter?'selected':''}>${th('journey.chapter',{n:i+1})} · ${th('journey.book'+i)}</option>`).join('')}</select>
          <div class="trip-route">${route(trip,chapter)}<div class="trip-stops">${FI.Progress.stops.slice(6*chapter,6*chapter+6).map(button).join('')}</div></div>` :
          sections.map(i => `<h4>${th('journey.book'+i)}</h4><div class="trip-stops trip-book">${FI.Progress.stops.slice(i*6,i*6+6).map(button).join('')}</div>`).join('')}
        <p class="tip">${th('journey.tip')}</p>`
    }

    function culture(stop) {
      const page = stories[stop.name]
      if (!page) return ''
      const lang = uiLang() === 'zh' ? 1 : 2
      const words = page.slice(4)
      const line = entry => `<button data-modal="trip-listen" data-index="${stop.index}">
        <span><b lang="fi">${entry[0]}</b><small>${entry[lang]}</small></span>${FI.icon('speaker')}</button>`
      return `<details class="trip-culture"><summary>${th('journey.culture')}</summary>
        ${page.slice(0,4).map(line).join('')}
        <div class="trip-words">${words.map(line).join('')}</div>
        <h4>${th('journey.quiz')}</h4>
        ${[0,1].map(i => {
          const answer = (stop.index + i) % words.length
          const options = [answer,(answer+1)%5,(answer+3)%5]
          const shift = (stop.index+i+1)%3
          return `<fieldset><legend>${words[answer][lang]}</legend>
            ${options.slice(shift).concat(options.slice(0,shift)).map(n => `<button class="btn sm" lang="fi" data-modal="trip-answer" data-index="${stop.index}" data-correct="${n===answer}">${words[n][0]}</button>`).join('')}
            <output aria-live="polite"></output></fieldset>`
        }).join('')}</details>`
    }

    function arrival(stop, interactive = false) {
      if (!stop) return ''
      const tag = interactive ? 'button' : 'div'
      return `<${tag} class="trip-arrival${interactive ? '':' trip-new'}" ${interactive ? 'data-act="journey"' : ''}>${stamp(stop)}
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
