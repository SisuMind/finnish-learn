// A private adoption stays local until explicitly offered to Kids Learn.
;(function () {
  const sdk = window.SisuPals
  const connection = sdk.createConnection()
  const english = ['Rabbit','Cat','Dog','Squirrel','Fox','Pine','Sunflower','Cactus']
  function mount(root, view, lang) {
    if (view !== 'me' && view !== 'today') return
    const rows = connection.companions()
    const pal = connection.current()
    if (view === 'today' && !pal) return
    const zh = lang === 'zh'
    const own = sdk.localAdoption()
    const section = document.createElement('section')
    section.className = 'card sisupals'
    function element(tag, text) {
      const el = document.createElement(tag)
      if (text) el.textContent = text
      section.append(el)
      return el
    }
    function control(tag, label) {
      const el = element(tag)
      el.setAttribute('aria-label',label)
      return el
    }
    function button(label, action) {
      const el = element('button',label)
      el.type = 'button'
      el.className = 'btn sm'
      el.onclick = action
    }
    function refresh(ok=true) {
      if (!ok) {
        element('small',zh ? '保存失败，请检查浏览器存储或刷新重试。' : 'Unable to save. Check browser storage or refresh.')
        return
      }
      section.remove()
      mount(root, view, lang)
      root.querySelector('.sisupals select')?.focus()
    }
    if (pal) {
      const image = element('sisu-pal')
      for (const [key,value] of Object.entries({base:'assets/pals/',label:pal.name,species:pal.species,level:String(pal.level),coat:pal.coat}))
        image.setAttribute(key,value)
      image.style.width = image.style.height = '62px'
    }
    const lasting = connection.persistent()
    element('span',pal ? pal.name + ' ' + '★'.repeat(pal.level) +
      (own?.id === pal.id ? ' · ⭐ ' + connection.balance(FI.Streak.localDay()) :
        lasting ? (zh ? ' · 已连接' : ' · Connected') : (zh ? ' · 仅下一组' : ' · Next group only')) : 'Sisu Pals')
    if (view === 'today') {
      root.querySelector('.today-hero')?.after(section)
      return
    }
    if (rows.length) {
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
      const kind = control('select',zh ? '选择种类' : 'Choose a species')
      sdk.species.forEach((id,i) => kind.add(new Option((zh ? sdk.pals[id][0] : english[i]) + ' · ' + sdk.pals[id][1],id)))
      const nickname = control('input',zh ? '伙伴昵称' : 'Nickname')
      nickname.maxLength = 24
      nickname.placeholder = zh ? '昵称（可选，请勿用真名）' : 'Nickname (optional)'
      button(zh ? '领养并记住' : 'Adopt and remember',() =>
        refresh(connection.adopt(kind.value,nickname.value,FI.Streak.localDay())))
      element('small',zh ? '本机可独立领养一位伙伴。仅保存在此浏览器，清空芬兰语数据会删除独立伙伴。' :
        'One local pal per browser. Resetting Finnish Learn deletes this independent pal.')
    }
    root.querySelector('.profile')?.append(section)
  }
  window.FI.Pals = {...connection, mount}
})()
