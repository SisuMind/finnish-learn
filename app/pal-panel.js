// All inventory and growth changes go through the shared connection. This
// view owns only transient interaction state, never a second wallet.
;(function (FI) {
  const sdk = window.SisuPals
  const art = {
    water:'<path fill="#6dcafa" d="M20 3Q9 17 9 24a11 11 0 0 0 22 0Q31 17 20 3Z"/><path stroke="white" d="M14 23q0 5 4 6"/>',
    milk:'<path fill="#fffefa" d="M15 6h10v7l5 7v15H10V20l5-7Z"/><path fill="#bbb2ee" d="M10 21h20v10H10zM14 4h12v5H14z"/>',
    apple:'<path fill="#fb8065" d="M20 13C-4 1 7 40 20 34 33 40 44 1 20 13Z"/><path fill="#7ad68a" d="M20 12Q20 3 31 4Q30 12 20 12ZM20 12l-5-7"/>',
    sandwich:'<path fill="#ffb567" d="M4 26 25 9l11 17v6H4Z"/><path fill="#92d680" d="M4 25h32l-6 5-7-3-8 4Z"/><path fill="#ffe7b0" d="M4 24 25 6l11 18Z"/>',
    fish:'<path fill="#96d4e9" d="M4 20Q13 5 28 17L36 11v18l-8-6Q13 35 4 20Z"/><circle fill="#245368" cx="13" cy="19" r="1.6"/>',
    cake:'<path fill="#ffcf86" d="M5 16h30v17H5Z"/><path fill="#fff0ec" d="M5 15q0-6 7-6h16q7 0 7 6v6l-6-3-6 4-6-4-6 4-6-2Z"/><circle fill="#f47a80" cx="20" cy="7" r="4"/>',
    soil:'<path fill="#f5c482" d="m10 5 3 8Q0 34 12 35h16q12-1-1-22l3-8Z"/><path fill="#80c28c" d="M15 26q0-10 12-9-2 11-12 9Z"/>',
    light:'<circle fill="#ffd46a" cx="20" cy="20" r="10"/><path d="M20 2v4m0 28v4M2 20h4m28 0h4M7 7l3 3m20 20 3 3M7 33l3-3m20-20 3-3"/>',
  }
  const names = {water:'Water',milk:'Milk',apple:'Apple',sandwich:'Sandwich',fish:'Fish',cake:'Cake',spray:'Water',soil:'Fertilizer',light:'Sunshine'}
  function illustration(id) {
    return '<svg viewBox="0 0 40 40" fill="none" stroke="#345062" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(art[id] || art.water)+'</svg>'
  }
  // A drag is committed only on release over the actor. Pointer cancellation
  // and the compatibility click after a drag must never spend an extra star.
  function draggable(b,target,commit) {
    let drag, ghost, moved
    b.onpointerdown = e => {
      if (!e.isPrimary || e.button!==0 || b.disabled) return
      moved=false
      drag={x:e.clientX,y:e.clientY,id:e.pointerId}
      b.setPointerCapture(e.pointerId)
    }
    b.onpointermove = e => {
      if (!drag || drag.id!==e.pointerId) return
      if (!moved && Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<7) return
      if (!ghost) {
        moved=true
        ghost=b.querySelector('svg').cloneNode(true)
        ghost.classList.add('pal-carry')
        b.closest('dialog').append(ghost)
        target.classList.add('hungry')
      }
      ghost.style.transform='translate('+(e.clientX-23)+'px,'+(e.clientY-30)+'px)'
      const r=target.getBoundingClientRect()
      target.style.setProperty('--gaze',Math.max(-5,Math.min(5,(e.clientX-r.left-r.width/2)/18))+'px')
    }
    function cancel() {
      ghost?.remove()
      ghost=drag=null
      target.classList.remove('hungry')
      target.style.removeProperty('--gaze')
    }
    b.onpointercancel=b.onlostpointercapture=cancel
    b.onpointerup=e=>{
      if (!drag || drag.id!==e.pointerId) return
      const hit=target.contains(document.elementFromPoint(e.clientX,e.clientY))
      cancel()
      if (moved && hit) commit()
    }
    b.onclick=e=>{ if (!moved || !e.detail) commit() }
  }

  FI.PalPanel = function(body,initial,tools) {
    const {tr,node,button,actor,sheet}=tools
    const lang=tr('zh','en')
    let tab='feed', lock=0
    const plant=sdk.isPlant(initial.species)
    const balance=node(body.querySelector('.pal-head'),'b','pal-credit')
    const stage=node(body,'div','pal-glade')
    const target=button(stage,'',()=>react('play'))
    target.className='pal-target'
    target.setAttribute('aria-label',tr('摸摸','Pet ')+initial.name)
    const note=node(stage,'output','pal-reply')
    const info=node(body,'div','pal-info')
    const tabs=node(body,'div','pal-tabs')
    const tray=node(body,'div','pal-tray')
    let figure
    function react(kind) {
      figure.removeAttribute('reaction')
      figure.setAttribute('reaction',kind)
      FI.PalEffects?.react(figure,kind,tools)
    }
    function act(action) {
      if (performance.now()<lock) return
      const before=FI.Pals.current()
      if (before?.id!==initial.id) return sheet.close()
      const date=FI.Streak.localDay()
      const previous=FI.Pals.careProfile(date)
      if (!FI.Pals.care(initial.id,action,date)) {
        paint(tr('未扣星，请检查余额或共享状态','No charge. Check your balance or sharing.'))
        return
      }
      lock=performance.now()+550
      const grew=FI.Pals.current()?.level>before.level
      const stats=profile=>sdk.palSummary(profile.pet,lang).stats
      const old=stats(previous)
      const changes=stats(FI.Pals.careProfile(date)).map(([label,value],i)=>
        value>old[i][1] ? label+' +'+(value-old[i][1]) : '').filter(Boolean)
      const wear=typeof action==='object'
      paint(grew ? tr('长大啦！','Grew up!') : wear ? tr('装扮已保存','Outfit saved') :
        changes.join(' · ') || tr('好开心！','So happy!'))
      react(grew?'grow':wear||action==='play'?'play':['water','milk','spray'].includes(action)?'water':'food')
      if (!wear && action!=='play') {
        const bite=node(stage,'span','pal-bite')
        bite.innerHTML=illustration(action)
        setTimeout(()=>bite.remove(),720)
      }
    }
    function paint(message='') {
      const pal=FI.Pals.current()
      if (pal?.id!==initial.id) return sheet.close()
      const date=FI.Streak.localDay()
      const profile=FI.Pals.careProfile(date)
      target.replaceChildren()
      figure=actor(target,pal)
      info.replaceChildren()
      tabs.replaceChildren()
      tray.replaceChildren()
      note.textContent=message
      if (!profile || sdk.localAdoption()?.offered) {
        balance.hidden=true
        node(info,'p','',profile ? tr('等待共享确认，照顾已暂停。','Care paused during transfer.') :
          tr('由 Kids Learn 管理，请在该应用中照顾伙伴。','Care for this companion in Kids Learn.'))
        return
      }
      const {pet}=profile
      const summary=sdk.palSummary(pet,lang)
      balance.textContent='★ '+sdk.wallet(profile,date).available
      balance.title=tr('伙伴可用星星','Available companion stars')
      const meters=node(info,'div','pal-rings')
      for (const [label,value] of summary.stats) {
        const slot=node(meters,'div','')
        const ring=node(slot,'b','',value)
        ring.style.setProperty('--amount',value+'%')
        node(slot,'small','',label)
      }
      const level=node(info,'div','pal-level')
      node(level,'b','',summary.stage)
      const line=node(level,'progress','')
      line.setAttribute('aria-label',tr('成长','Growth'))
      line.max=summary.max
      line.value=summary.value
      node(level,'small','',summary.remaining ? tr('再照顾 '+summary.remaining+' 次','Care × '+summary.remaining+' to grow') : tr('已长大','Fully grown'))
      for (const [id,label] of [['feed',plant?tr('养护','Tend'):tr('投喂','Feed')],['play',tr('玩耍','Play')],['wear',tr('装扮','Dress')]]) {
        const b=button(tabs,label,()=>{tab=id;paint();tabs.querySelector('[aria-pressed=true]').focus({preventScroll:true})})
        b.setAttribute('aria-pressed',String(tab===id))
      }
      if (tab==='wear') {
        const editor=node(tray,'div','pal-editor')
        sdk.mountWardrobe(editor,profile,'assets/pals/',lang,(ids,quote)=>act({ids,quote}))
      } else if (tab==='play') {
        const played=pet.lastPlayDate>=date
        const daily=button(tray,played?tr('今日已陪伴','Played today'):tr('一起玩 · 每日免费','Play together · Free daily'),()=>act('play'))
        daily.disabled=played
        for (const [kind,label] of [['play',tr('摸摸','Pet')],['grow',tr('跳一跳','Jump')]]) {
          button(tray,label,()=>react(kind))
        }
      } else {
        const grid=node(tray,'div','pal-foods')
        for (const item of plant?sdk.garden:sdk.provisions) {
          const b=button(grid,'',null)
          b.innerHTML=illustration(item.id)
          b.dataset.food=item.id
          node(b,'b','',tr(item.name,names[item.id]))
          const {reason}=sdk.carePreview(profile,item,date)
          b.disabled=!!reason
          node(b,'small','',reason ? tr(reason,reason==='现在不需要'?'Full':'Need stars') : item.price?'★ '+item.price:tr('免费','Free'))
          draggable(b,target,()=>act(item.id))
        }
        node(tray,'small','pal-hint',tr('点击物品，或拖到伙伴身上','Tap an item or drag it to your companion'))
      }
    }
    paint()
    FI.PalEffects?.setup(body,tools,react)
  }
})(window.FI)
