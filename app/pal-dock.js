// Keep one companion outside #app. Lesson renders replace that subtree on
// every answer, which would otherwise interrupt dragging and reset animations.
;(function (FI) {
  const key = 'fi:pal-dock:v1'
  const modes = ['smart','always','edge','off']
  const clamp = (n,min,max) => Math.max(min,Math.min(max,n))
  let prefs = { mode:'smart', x:1, y:.68, size:1, tucked:false, sound:true }
  try {
    const saved = JSON.parse(localStorage.getItem(key))
    if (modes.includes(saved?.mode) && [saved.x,saved.y].every(Number.isFinite)) {
      prefs = {...prefs, ...saved, size:[.85,1,1.2].includes(saved.size) ? saved.size : 1}
    }
  } catch { /* Private browsing can block storage. Keep in-memory defaults. */ }
  const save = () => { try { localStorage.setItem(key,JSON.stringify(prefs)) } catch {} }
  let dock, dialog, drag, context, press, clickTimer, wake = false
  const tr = (zh,en) => context?.lang === 'zh' ? zh : en
  function node(parent,tag,cls,text) {
    const el = document.createElement(tag)
    el.className = cls
    if (text != null) el.textContent = text
    parent.append(el)
    return el
  }
  function button(parent,text,run) {
    const b = node(parent,'button','btn sm',text)
    b.type = 'button'
    b.onclick = run
    return b
  }
  function actor(parent,pal) {
    const live = FI.PalEffects?.draw(parent,pal)
    if (live) return live
    const figure = node(parent,'sisu-pal','pal-figure')
    for (const [key,value] of Object.entries({base:'assets/pals/',species:pal.species,
      label:pal.name,level:pal.level,coat:pal.coat,outfit:pal.outfit?.join(',') || ''})) {
      figure.setAttribute(key,value)
    }
    return figure
  }

  // Store a fraction of available travel, not absolute pixels. Recalculate
  // fixed bars and safe insets after rotation, zoom or a reader layout change.
  function bounds() {
    const s = dock.offsetHeight
    const bar = selector => document.querySelector(selector)?.getBoundingClientRect().height || 0
    const top = Math.max(64,bar('.shell-top'),bar('.focus-bar')) + 8
    const bottom = Math.max(32,bar('.shell-tabbar'),bar('.lib-player')) + 14
    return {s, top, w:Math.max(0,document.documentElement.clientWidth-s),
      h:Math.max(0,innerHeight-s-top-bottom)}
  }
  function place() {
    if (!dock || dock.hidden || drag) return
    const {w,h,s,top} = bounds()
    const edge = !wake && (prefs.tucked || prefs.mode === 'edge' ||
      (prefs.mode === 'smart' && (context.practice || document.querySelector('.lib-read'))))
    const left = prefs.x < .5
    const x = edge ? (left ? 0 : w) : clamp(prefs.x*w,6,w-6)
    // Clip the artwork inside the button. Even the smallest tucked pet keeps
    // a 44px target, without extending the page's horizontal scroll range.
    dock.dataset.edge = edge ? left ? 'left' : 'right' : ''
    dock.style.setProperty('--peek', Math.round(s*.48)+'px')
    dock.style.transform = 'translate3d('+Math.round(x+(edge&&!left ? s-44 : 0))+'px,'+
      Math.round(top+clamp(prefs.y,0,1)*h)+'px,0)'
  }
  function tuck() {
    prefs.x = prefs.x < .5 ? 0 : 1
    prefs.tucked = true
    wake = false
    save()
    place()
  }
  function install() {
    dock = node(document.body,'button','pal-dock')
    dock.type = 'button'
    dock.setAttribute('aria-haspopup','dialog')
    dock.oncontextmenu = e => e.preventDefault()
    dock.onpointerdown = e => {
      if (!e.isPrimary || e.button !== 0 || drag) return
      clearTimeout(clickTimer)
      const rect = dock.getBoundingClientRect()
      drag = {id:e.pointerId,x:e.clientX,y:e.clientY,left:rect.left,top:rect.top,s:dock.offsetHeight,w:bounds().w}
      dock.setPointerCapture(e.pointerId)
      press = setTimeout(() => { if (drag && !drag.moved) { drag = null; clickTimer=null; open(true) } },580)
    }
    dock.onpointermove = e => {
      if (!drag || drag.id !== e.pointerId) return
      const dx=e.clientX-drag.x, dy=e.clientY-drag.y
      if (!drag.moved && Math.hypot(dx,dy)<7) return
      clearTimeout(press)
      clickTimer = null
      drag.moved = true
      dock.dataset.edge = ''
      dock.classList.add('carried')
      drag.px = clamp(drag.left+dx,-drag.s/2,drag.w+drag.s/2)
      drag.py = clamp(drag.top+dy,0,innerHeight-drag.s)
      dock.style.transform = 'translate3d('+drag.px+'px,'+drag.py+'px,0)'
    }
    dock.onpointerup = e => {
      if (!drag || drag.id !== e.pointerId) return
      clearTimeout(press)
      const d = drag
      drag = null
      if (d.moved) {
        dock.classList.remove('carried')
        const {w,h,top} = bounds()
        prefs.x = d.px<22 ? 0 : d.px>w-22 ? 1 : d.px/(w||1)
        prefs.y = clamp((d.py-top)/(h||1),0,1)
        FI.PalEffects.pose(dock.firstElementChild,'land')
        prefs.tucked = d.px < -8 || d.px > w+8
        wake = !prefs.tucked
        save()
        place()
      } else if (dock.dataset.edge) {
        prefs.tucked = false
        wake = true
        save()
        place()
      } else if (clickTimer) {
        clickTimer = null
        FI.PalEffects.react(dock.firstElementChild,'play',{prefs})
      } else {
        clickTimer = setTimeout(() => { clickTimer = null; open() },240)
      }
    }
    dock.onlostpointercapture = dock.onpointercancel = () => {
      if (!drag) return
      clearTimeout(press)
      drag = null
      dock.classList.remove('carried')
      place()
    }
    // Pointer activation is handled above so the synthetic click following
    // a drag cannot open the dialog. Keyboard and assistive clicks still work.
    dock.onclick = e => { if (!e.detail) open() }
    dock.onkeydown = e => {
      if (!e.key.startsWith('Arrow')) return
      e.preventDefault()
      prefs.x = clamp(prefs.x+(e.key==='ArrowLeft'?-.1:e.key==='ArrowRight'?.1:0),0,1)
      prefs.y = clamp(prefs.y+(e.key==='ArrowUp'?-.1:e.key==='ArrowDown'?.1:0),0,1)
      prefs.tucked = false
      wake = true
      save()
      place()
    }
    window.addEventListener('resize',()=>{ place(); dialog?.removeAttribute('style') })
    window.visualViewport?.addEventListener('resize',place)
    // One idle timer for the floating actor. Do not run an animation loop
    // or let incidental pointer movement on the lesson keep the CPU awake.
    let idle
    function awaken() {
      clearTimeout(idle)
      const figure=dock.firstElementChild
      if (!figure) return
      figure.toggleAttribute('paused',document.hidden)
      if (document.hidden) return
      if (figure.getAttribute('reaction')==='sleep') figure.removeAttribute('reaction')
      idle=setTimeout(()=>{
        if (dock.hidden || dialog?.open || !dock.firstElementChild) return
        FI.PalEffects.pose(dock.firstElementChild,'yawn')
        idle=setTimeout(()=>FI.PalEffects.pose(dock.firstElementChild,'sleep'),1500)
      },90000)
    }
    document.addEventListener('visibilitychange',awaken)
    document.addEventListener('pointerdown',awaken,{passive:true})
    document.addEventListener('keydown',awaken)
    dock.awaken=awaken
  }
  function settings(parent) {
    const fields = node(parent,'div','pal-options')
    function option(label,values,labels,field) {
      const wrap = node(fields,'label','',label)
      const list = node(wrap,'select','')
      values.forEach((v,i) => list.add(new Option(labels[i],v)))
      list.value = prefs[field]
      list.onchange = () => {
        prefs[field] = values[list.selectedIndex]
        if (field==='mode') { prefs.tucked=false; wake=false }
        save()
        sync(context)
        if (prefs.mode==='off') dialog?.close()
      }
    }
    option(tr('悬浮伙伴','Companion'),modes,tr(['智能陪伴','始终显示','边缘隐藏','关闭'],['Smart','Always','Peek','Off']),'mode')
    option(tr('大小','Size'),[.85,1,1.2],tr(['小','中','大'],['Small','Medium','Large']),'size')
    node(fields,'small','',tr('拖到边缘可半隐藏，双击摸头，长按调整显示。','Drag past an edge to peek. Double tap to pet, hold for settings.'))
  }
  function open(quick=false) {
    const pal = FI.Pals.current()
    if (!pal || dialog?.open || !context) return
    dialog = node(document.body,'dialog','pal-sheet')
    const sheet = dialog
    sheet.onclose = () => { sheet.remove(); context.refresh() }
    sheet.onkeydown = e => e.stopPropagation()
    sheet.onclick = e => { if (e.target === sheet) sheet.close() }
    const body = node(sheet,'div','pal-body')
    const header = node(body,'div','pal-head')
    node(header,'strong','',pal.name)
    // Swiping the header dismisses the sheet without stealing scroll or
    // item drag gestures from the inventory and wardrobe below it.
    let start
    header.onpointerdown=e=>{
      if (e.target.closest('button')) return
      start=e.clientY
      header.setPointerCapture(e.pointerId)
    }
    header.onpointerup=e=>{
      if (e.clientY-start>60) sheet.close()
      start=undefined
    }
    header.onpointercancel=()=>{start=undefined}
    sheet.setAttribute('aria-label',pal.name)
    const close = button(header,'×',()=>sheet.close())
    close.setAttribute('aria-label',tr('关闭','Close'))
    if (!quick && FI.PalPanel) FI.PalPanel(body,pal,{tr,node,button,actor,sheet,prefs,save})
    else {
      settings(body)
      button(body,tr('收至边缘','Tuck away'),()=>{ tuck();sheet.close() })
      button(body,tr('管理伙伴','Manage companion'),()=>{sheet.close();context.manage()})
    }
    sheet.showModal()
    sheet.scrollTop=0
    if (innerWidth>=760 && dock && !dock.hidden) {
      const r=dock.getBoundingClientRect()
      sheet.style.left=clamp(r.x<innerWidth/2?r.right+10:r.left-sheet.offsetWidth-10,12,innerWidth-sheet.offsetWidth-12)+'px'
      const top=clamp(r.y-sheet.offsetHeight/2,12,innerHeight-sheet.offsetHeight-12)
      sheet.style.top=top+'px'
      sheet.style.maxHeight=(innerHeight-top-12)+'px'
    }
  }
  function greet() {
    const day=FI.Streak.localDay()
    if (!dock?.firstElementChild || dock.hidden || prefs.greeted===day ||
        document.hidden || getComputedStyle(dock).visibility!=='visible' || context.practice) return
    prefs.greeted=day
    save()
    FI.PalEffects.pose(dock.firstElementChild,'wave')
  }
  // Result screens and the reward overlay are painted in the same frame.
  // Save the jump until the overlay leaves, and ignore stale callbacks when
  // the learner has already moved to another exercise.
  function celebrate() {
    if (!dock?.firstElementChild || dock.hidden || context.view!=='learn' ||
        !['result','complete'].includes(context.phase) || document.querySelector('.celebrate')) return
    FI.PalEffects.pose(dock.firstElementChild,'grow')
  }
  function sync(next) {
    const changed=next.view!==context?.view || next.phase!==context?.phase
    if (changed) {
      wake=false
      clearTimeout(clickTimer)
      clickTimer=null
      dialog?.close()
    }
    context=next
    const pal=FI.Pals.current()
    if (!pal || prefs.mode==='off') {
      if (dock) { dock.hidden=true; dock.replaceChildren(); delete dock.dataset.pal; dock.removeAttribute('aria-label') }
      if (!pal) dialog?.close()
      return
    }
    if (!dock) install()
    const {view,phase}=context
    context.practice=view==='learn' && !['complete','result'].includes(phase)
    dock.hidden=view==='gameplay' || (context.practice && ['listen','dictation'].includes(phase))
    dock.style.setProperty('--scale',prefs.size)
    dock.setAttribute('aria-label',tr('打开伙伴面板：','Open companion: ')+pal.name)
    const signature=JSON.stringify(pal)
    if (dock.dataset.pal!==signature) {
      dock.dataset.pal=signature
      dock.replaceChildren()
      actor(dock,pal)
      dock.awaken()
      requestAnimationFrame(greet)
    }
    if (changed && view==='learn' && ['result','complete'].includes(phase)) {
      requestAnimationFrame(celebrate)
    }
    place()
  }
  FI.PalDock={sync,open,settings,place,greet,celebrate,refresh:()=>sync(context),close:()=>dialog?.close()}
})(window.FI)
