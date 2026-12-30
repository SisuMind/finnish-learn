// A private adoption stays local until explicitly offered to Kids Learn.
;(function () {
  const sdk = window.SisuPals
  // Only Finnish Learn spends course stars. A linked Kids profile remains
  // read-only and keeps its own prices and daily award policy.
  const connection = sdk.createConnection(FI.Study ? {
    prices: { water:4, milk:6, apple:8, sandwich:10, fish:12, cake:16 },
    available: receipts => FI.PalWallet.available(receipts),
    ready: () => FI.PalWallet.ready(),
    settled: receipts => FI.PalWallet.settled(receipts),
  } : undefined)
  const english = ['Rabbit','Cat','Dog','Squirrel','Fox','Koala','Reindeer','Owl']
  function mount(root, view, lang, reaction='') {
    if (view === 'today' && FI.PalDock) return
    if (view !== 'me' && view !== 'today') return
    const rows = connection.companions()
    const pal = connection.current()
    if (view === 'today' && !pal) return
    const zh = lang === 'zh'
    const own = sdk.localAdoption()
    const section = document.createElement('section')
    section.className = 'card sisupals'
    function element(tag, text, parent = section) {
      const el = document.createElement(tag)
      if (text) el.textContent = text
      parent.append(el)
      return el
    }
    function control(tag, label) {
      const el = element(tag)
      el.setAttribute('aria-label',label)
      return el
    }
    function button(label, action, parent = section) {
      const el = element('button',label,parent)
      el.type = 'button'
      el.className = 'btn sm'
      el.onclick = action
      return el
    }
    function refresh(ok=true, feedback='', kind='') {
      if (!ok) {
        element('small',zh ? '保存失败，请检查浏览器存储或刷新重试。' : 'Unable to save. Check browser storage or refresh.')
        return
      }
      section.remove()
      mount(root, view, lang, kind)
      if (root.isConnected) FI.PalDock?.refresh()
      if (feedback) {
        const status = root.querySelector('.sisupals [role="status"]')
        if (status) status.textContent = feedback
      } else root.querySelector('.sisupals select')?.focus()
    }
    if (pal) {
      const image = element('sisu-pal')
      for (const [key,value] of Object.entries({base:'assets/pals/',label:pal.name,species:pal.species,level:String(pal.level),coat:pal.coat}))
        image.setAttribute(key,value)
      if (pal.outfit?.length) image.setAttribute('outfit',pal.outfit.join(','))
      if (reaction) image.setAttribute('reaction',reaction)
      image.style.width = image.style.height = view==='me' ? '94px' : '62px'
    }
    const lasting = connection.persistent()
    const locale = zh ? 'zh' : 'en'
    if (pal) {
      const identity = element('div')
      identity.className = 'pal-identity'
      element('strong',pal.name,identity)
      const stage = sdk.stageLabel({species:pal.species,careCount:sdk.milestones[pal.level]}, locale)
      const source = own?.id === pal.id ? 'Finnish Learn' : 'Kids Learn'
      element('small',stage + ' · ' + source,identity)
      if (own?.id === pal.id) {
        element('b','★ ' + connection.balance(FI.Streak.localDay()) + (zh ? ' 可用星' : ' available')).className = 'pal-balance'
      } else {
        element('b',lasting ? (zh ? '已连接' : 'Connected') : (zh ? '仅下一组' : 'Next group only'))
      }
    } else element('span','Sisu Pals')
    if (view === 'today') {
      root.querySelector('.today-hero')?.after(section)
      return
    }
    if (pal && FI.PalDock && root.isConnected) {
      button(zh ? '和伙伴互动' : 'Visit companion', () => FI.PalDock.open()).classList.add('primary')
    } else if (pal && own?.id !== pal.id) {
      element('small',zh ? '这位伙伴由 Kids Learn 管理。请在「伙伴」页查看余额和照顾伙伴。' :
        'Open the companion page in Kids Learn to check the balance and care for this pal.')
    }
    if (pal && own?.id === pal.id && !own.offered) {
      const label = element('label',zh ? '切换伙伴' : 'Switch companion')
      label.className = 'pal-switch'
      const species = element('select','',label)
      sdk.species.forEach((id,i) => species.add(new Option(zh ? sdk.pals[id][0] : english[i],id)))
      species.value = pal.species
      species.onchange = () => {
        if (!connection.changeSpecies(pal.id,species.value)) {
          species.value = pal.species
          return refresh(false)
        }
        refresh(true,zh ? '已切换，成长和装扮已保留' : 'Switched. Growth and outfit kept.', 'wave')
      }
      element('small',zh ? '投喂和购买装扮会扣除学习星星，不影响等级和勋章。' :
        'Food and outfits use study stars. Levels and badges stay earned.')
    }
    if (pal && root.isConnected) FI.PalDock?.settings(section)
    if (rows.length) {
      element('h3',zh ? '连接与共享' : 'Connection and sharing')
      const picker = control('select',zh ? '学习伙伴' : 'Choose a learning companion')
      picker.add(new Option(zh ? '不连接' : 'Off', ''))
      rows.forEach((row,i) => picker.add(new Option((i+1)+' · '+row.name+(row.id===own?.id ? ' · Finnish Learn' : ' · Kids Learn'),row.id)))
      picker.value = pal?.id || ''
      picker.onchange = () => {
        if (picker.value) refresh(connection.choose(picker.value))
        else { connection.disconnect(); refresh() }
      }
      if (pal) {
        button(lasting ? (zh ? '改为仅下一组' : 'Next group only') : (zh ? '记住这位伙伴' : 'Remember on this device'),
          () => refresh(connection.choose(pal.id,!lasting)))
        if (own?.id === pal.id) {
          button(own.offered ? (zh ? '取消共享邀请' : 'Cancel invitation') : (zh ? '邀请 Kids Learn 连接' : 'Invite Kids Learn'),
            () => refresh(connection.offer(own.id,!own.offered)))
          if (own.offered) element('small',zh ? '请在同一浏览器打开 Kids Learn → 家长中心 → 孩子与任务。确认后，伙伴、伙伴奖励和用于去重的组编号将转入新档案，学习星星留在本站，由 Kids Learn 管理。' :
            'Open Kids Learn → Parent Center → Profiles in this browser. Accepting moves your pal, companion rewards (excluding study stars) and credited group IDs to a new profile managed by Kids Learn.')
        }
      }
      element('small',zh ? 'Kids Learn 的伙伴奖励为每组新课最多 2 星。共用设备建议仅连接下一组，选「不连接」可随时断开。' :
        'Kids Learn awards up to 2 companion stars per new group. On shared devices choose one group only. Select Off to disconnect.')
    } else {
      element('small',zh ? '可直接领养，也可在同一浏览器的 Kids Learn 家长中心开启共享。' :
        'Adopt here or enable sharing in Kids Learn Parent Center in this browser.')
    }
    if (!own) {
      element('h3',zh ? '领养伙伴' : 'Adopt a companion')
      const sample = element('sisu-pal')
      sample.className = 'pal-sample'
      sample.setAttribute('base','assets/pals/')
      sample.setAttribute('level','0')
      const kind = control('select',zh ? '选择种类' : 'Choose a species')
      sdk.species.forEach((id,i) => kind.add(new Option((zh ? sdk.pals[id][0] : english[i]) + ' · ' + sdk.pals[id][1],id)))
      kind.onchange = () => {
        const species = kind.value || sdk.species[0]
        sample.setAttribute('species',species)
        sample.setAttribute('label',zh ? sdk.pals[species][0] : english[sdk.species.indexOf(species)])
      }
      kind.onchange()
      const nickname = control('input',zh ? '伙伴昵称' : 'Nickname')
      nickname.maxLength = 24
      nickname.placeholder = zh ? '昵称（可选，请勿用真名）' : 'Nickname (optional)'
      button(zh ? '领养并记住' : 'Adopt and remember',() =>
        refresh(connection.adopt(kind.value,nickname.value,FI.Streak.localDay())))
      element('small',zh ? '本机可独立领养一位伙伴。仅保存在此浏览器，清空芬兰语数据会删除独立伙伴。' :
        'One local pal per browser. Resetting Finnish Learn deletes this independent pal.')
    }
    if (pal && FI.PalDock && root.isConnected) {
      const details = element('details')
      details.className = 'pal-closet'
      element('summary',zh ? '悬浮设置与连接' : 'Display and connection',details)
      const options = element('div','',details)
      options.className = 'pal-settings'
      const first = section.querySelector('.pal-options')
      while (first.nextElementSibling !== details) options.append(first.nextElementSibling)
      options.prepend(first)
    }
    root.querySelector('.profile')?.append(section)
  }
  // A closed set of local intents. Submitted text never becomes HTML, a
  // selector or an arbitrary command, and is discarded with the dialog.
  function assistant(body,sheet,options) {
    const {zh, themes, tip, music, run} = options
    const tr = (cn,en) => zh ? cn : en
    const make = (parent,tag,text) => {
      const el = document.createElement(tag)
      if (text) el.textContent = text
      parent.append(el)
      return el
    }
    const box = make(body,'details')
    box.className = 'pal-assistant'
    body.querySelector('.pal-head').after(box)
    make(box,'summary',tr('学习助手 · 问答与指令','Study helper · Tutor and commands'))
    const reply = make(box,'p',tip)
    reply.setAttribute('role','status')
    const actions = make(box,'div')
    let tutor = null
    function consult(query) {
      tutor ??= options.createTutor()
      reply.textContent = tutor.ask(query)
      reply.scrollTop = 0
      input.placeholder = tr('输入芬兰语或提问','Enter Finnish or ask a question')
      input.setAttribute('aria-label',input.placeholder)
      input.lang = 'fi'
      // Keep the answer next to the keyboard on narrow screens. Move the
      // shortcuts rather than reparenting the focused input during replies.
      if (actions.nextElementSibling===form) form.after(actions)
      actions.replaceChildren()
      if (options.hasCurrent) add(tr('解释当前词','Current word'),'ask','current')
      add(tr('词义对比','Compare'),'ask','compare mennä tulla')
      add(tr('拆解例句','Analyze'),'ask','analyze Minä menen kouluun.')
      add(tr('试试纠错','Correction'),'ask','correct Pidän kahvi.')
      add(tr('咖啡馆','Café'),'ask','cafe')
      add(tr('公交','Bus'),'ask','bus')
      add(tr('学习建议','Advice'),'ask','advice')
      add(tr('返回指令','Commands'),'back')
      reply.scrollIntoView({block:'nearest'})
    }
    function execute(key,value) {
      if (!sheet.open) return
      if (key === 'ask') {
        tutor?.ask('help')
        return consult(value)
      }
      if (key === 'theme' && !value) {
        reply.textContent = tr('选一个已解锁的主题吧。','Choose an unlocked theme.')
        actions.replaceChildren()
        for (const [id,label] of themes) add(label,'theme',id)
        add(tr('返回','Back'),'back')
        return
      }
      if (key === 'back') {
        tutor = null
        form.before(actions)
        input.value = ''
        input.removeAttribute('lang')
        input.placeholder = tr('试试「切换到深色」','Try “dark mode”')
        input.setAttribute('aria-label',tr('输入学习指令','Study command'))
        reply.textContent = tip
        return shortcuts()
      }
      const message = run(key,value)
      if (message) reply.textContent = message
    }
    function add(label,key,value) {
      const button = make(actions,'button',label)
      button.type = 'button'
      button.dataset.intent = key
      button.onclick = () => execute(key,value)
    }
    function shortcuts() {
      actions.replaceChildren()
      add(tr('问芬兰语助教','Finnish tutor'),'ask','help')
      add(tr('今日学习','Study today'),'study')
      add(tr('去复习','Review'),'review')
      add(tr('换主题','Theme'),'theme')
      add(music ? tr('关闭音乐','Music off') : tr('开启音乐','Music on'),'music',!music)
      add(tr('分享今日最近一组','Share latest group today'),'share')
      add(tr('切换伙伴','Switch companion'),'manage')
    }
    shortcuts()
    const form = make(box,'form')
    const input = make(form,'input')
    input.maxLength = 80
    input.autocomplete = 'off'
    input.placeholder = tr('试试「切换到深色」','Try “dark mode”')
    input.setAttribute('aria-label',tr('输入学习指令','Study command'))
    make(form,'button',tr('发送','Send')).type = 'submit'
    form.onsubmit = event => {
      event.preventDefault()
      const text = input.value.trim().toLowerCase()
      input.value = ''
      // Never run application commands from a language exercise, even
      // when a Finnish word contains an English command (opettaja / pet).
      if (tutor) return text ? consult(text) : undefined
      if (/^(解释|分析|对比|纠错|学习建议|咖啡馆|公交|(?:explain|compare|analy[sz]e|correct|advice|cafe|bus)\b)/.test(text)) return consult(text)
      if (!text || /不要|别|取消|cancel|don't/.test(text)) return execute('back')
      if (/分享|share/.test(text)) return execute('share')
      if (/伙伴|宠物|\b(?:companion|pet)\b/.test(text)) return execute('manage')
      if (/音乐|bgm|music/.test(text)) {
        if (/关|停|off|stop|mute/.test(text)) return execute('music',false)
        if (/开|放|on|play/.test(text)) return execute('music',true)
        reply.textContent = music ? tr('音乐已开启。','Music is on.') : tr('音乐已关闭。','Music is off.')
        return
      }
      const match = themes.find(([id,label]) => text.includes(id) || text.includes(label.toLowerCase()) ||
        (id==='dark' && /夜间|深色/.test(text)) || (id==='light' && /白天|浅色/.test(text)))
      if (match || /主题|theme/.test(text)) return execute('theme',match?.[0])
      if (/复习|错题|review/.test(text)) return execute('review')
      if (/开始|继续|学习|study|start|resume/.test(text)) return execute('study')
      reply.textContent = tr('我能识别上面的快捷指令。','Try one of the commands above. ') + tip
    }
  }
  window.FI.Pals = {...connection, mount, assistant}
})()
