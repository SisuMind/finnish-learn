// A private adoption stays local until explicitly offered to Kids Learn.
;(function () {
  const sdk = window.SisuPals
  const connection = sdk.createConnection()
  const english = ['Rabbit','Cat','Dog','Squirrel','Fox','Pine','Sunflower','Cactus']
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
    } else if (pal && own?.id === pal.id) {
      const date = FI.Streak.localDay()
      const profile = connection.careProfile(date)
      if (profile) {
        const {pet} = profile
        const plant = sdk.isPlant(pet.species)
        const ledger = sdk.wallet(profile,date)
        const {stats,remaining,value,max,look} = sdk.palSummary(pet,locale)
        const growth = element('div')
        growth.className = 'pal-growth'
        element('strong',remaining
          ? (zh ? '再照顾 '+remaining+' 次长大' : remaining+' more to grow')
          : (zh ? '已达到最高阶段' : 'Final stage reached'),growth)
        element('small',zh ? '已照顾 '+pet.careCount+' 次 · 装扮 '+look : 'Care actions '+pet.careCount+' · '+look,growth)
        const track = element('progress','',growth)
        track.setAttribute('aria-label',zh ? '本阶段成长进度' : 'Stage progress')
        track.max = max
        track.value = value
        const meters = element('div')
        meters.className = 'pal-meters'
        for (const [label,value] of stats) {
          const tile = document.createElement('label')
          tile.textContent = label + ' · ' + value
          const meter = document.createElement('progress')
          meter.max = 100
          meter.value = value
          tile.append(meter)
          meters.append(tile)
        }
        element('small',zh ? '今日获得 ' + ledger.earned + ' / ' + ledger.cap + ' 星 · 已花 ' + ledger.spent + ' 星' :
          'Today · Earned ' + ledger.earned + ' / ' + ledger.cap + ' · Spent ' + ledger.spent)
        if (own.offered) {
          element('small',zh ? '等待家长确认，暂时不能消费或照顾。取消邀请即可继续。' :
            'Care is paused during transfer. Cancel the invitation to continue.')
        } else {
          const closet = element('details')
          closet.className = 'pal-closet'
          element('summary',zh ? '配饰衣柜 · 免费试穿' : 'Accessories · Free preview',closet)
          element('small',zh ? '已解锁的配饰可免费换穿。换下不退星。' :
            'Wear unlocked items again for free. Removing items does not refund stars.',closet)
          const editor = element('div','',closet)
          closet.ontoggle = () => {
            if (!closet.open) return
            sdk.mountWardrobe(editor,profile,'assets/pals/',locale,(ids,quote) => {
              const saved = connection.care(pal.id,{ids,quote},FI.Streak.localDay())
              refresh(true,saved ? (zh ? '搭配已更新' : 'Outfit saved') :
                (zh ? '搭配未保存，未扣星。请检查余额或共享状态。' : 'No charge. Check balance and sharing status.'))
            })
          }
          function act(id, label) {
            const ok = connection.care(pal.id,id,FI.Streak.localDay())
            const after = connection.current()
            const grew = ok && after?.id === pal.id && after.level > pal.level
            const kind = grew ? 'grow' : id==='play' ? 'play' : ['water','spray','milk'].includes(id) ? 'water' : 'food'
            const note = grew ? pal.name + (zh ? '长大啦！' : ' grew up!') : label + (zh ? ' · 已完成' : ' · Done')
            refresh(true,ok ? note :
              (zh ? '未扣星，请检查当前状态和存储空间。' : 'No charge. Check the current status and device storage.'), ok ? kind : '')
          }
          element('h3',zh ? '照顾伙伴' : 'Care')
          element('small',zh ? '用星星照顾伙伴才能长大。免费陪伴可增加亲密度和心情。' :
            'Care with stars counts toward growth. Free play boosts bond and mood.')
          const actions = element('div')
          actions.className = 'pal-actions'
          const played = (pet.lastPlayDate || '') >= date
          const play = plant ? (zh ? '说说话' : 'Talk') : (zh ? '一起玩' : 'Play')
          button(played ? (zh ? '今天已陪伴' : 'Time together today ✓') : play + (zh ? ' · 免费' : ' · Free'),
            () => act('play',play),actions).disabled = played
          const names = {water:'Water',milk:'Milk',apple:'Apple',sandwich:'Sandwich',fish:'Fish',cake:'Cake',
            spray:'Water',soil:'Fertilizer',light:'Sunshine'}
          for (const item of plant ? sdk.garden : sdk.provisions) {
            const effect = sdk.carePreview(profile,item,date)
            const name = zh ? item.name : names[item.id]
            const price = item.price ? item.price + ' ★' : zh ? '免费' : 'Free'
            const reason = effect.reason && (zh ? effect.reason : effect.reason === '现在不需要' ? 'Full' : 'Need stars')
            const btn = button(name + ' · ' + price, () => act(item.id,name),actions)
            btn.disabled = Boolean(reason)
            const detail = reason || [effect.water && stats[0][0] + ' +' + effect.water,
              effect.food && stats[1][0] + ' +' + effect.food,effect.mood && stats[2][0] + ' +' + effect.mood].filter(Boolean).join(' · ')
            element('small',detail,btn)
          }
        }
        element('small').setAttribute('role','status')
      }
    } else if (pal) {
      element('small',zh ? '这位伙伴由 Kids Learn 管理。请在「伙伴」页查看余额和照顾伙伴。' :
        'Open the companion page in Kids Learn to check the balance and care for this pal.')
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
          if (own.offered) element('small',zh ? '请在同一浏览器打开 Kids Learn → 家长中心 → 孩子与任务。确认后，伙伴、星星和用于去重的组编号将转入新档案，由 Kids Learn 管理。' :
            'Open Kids Learn → Parent Center → Profiles in this browser. Accepting moves your pal, stars and credited group IDs to a new profile managed by Kids Learn.')
        }
      }
      element('small',zh ? '首次完成一组新课，伙伴可得最多 2 颗星。共用设备建议仅连接下一组，选「不连接」可随时断开。' :
        'Up to 2 stars per new group. On shared devices choose one group only. Select Off to disconnect.')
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
  window.FI.Pals = {...connection, mount}
})()
