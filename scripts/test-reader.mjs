// Exercise the deployed entry point in a fresh browser, including service-worker
// scope below a Pages subpath. Stop serving bytes before reloading offline.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join } from 'node:path'
import {stampWorker,stampHtml,current} from './release.mjs'
import {files as runtime} from './build-runtime.mjs'
import assert from 'node:assert/strict'

export async function testReader({ROOT,send,evaluate,sleep}) {
  const types = {'.webp':'image/webp','.jpg':'image/jpeg','.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css',
    '.mp3':'audio/mpeg','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'}
  const worker = await readFile(join(ROOT,'sw.js'),'utf8')
  const initial = {...current,version:'0.9.9',revision:'first',zh:['旧版'],en:['Previous']}
  let release = initial
  const startupRequests = []
  const server = createServer(async (req,res) => {
    const file = new URL(req.url,'http://localhost').pathname.slice('/demo/'.length) || 'index.html'
    if (req.url==='/outside') {
      res.writeHead(200,{'Content-Type':'text/html'}).end('<title>Outside app</title>')
      return
    }
    if (file==='version.json') {
      res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(release))
      return
    }
    if (release.revision==='broken' && file==='app/styles.css') {
      res.writeHead(503).end()
      return
    }
    if (!/^(app\/|assets\/|index\.html$|sw\.js$|manifest\.webmanifest$)/.test(file) || file.includes('..')) {
      res.writeHead(404).end(); return
    }
    if (file==='index.html' || (runtime.has(file) && file!=='sw.js') || ['app/main.js','app/styles.css','app/palette.css'].includes(file)) {
      startupRequests.push(file)
    }
    try {
      const data = file==='sw.js' ? stampWorker(worker,release)
        : file==='index.html' ? stampHtml(runtime.get(file),release)
        : runtime.get(file) ?? await readFile(join(ROOT,file))
      res.writeHead(200,{'Content-Type':types[extname(file)] || 'application/octet-stream','Cache-Control':'no-store'}).end(data)
    } catch { res.writeHead(404).end() }
  })
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve))
  const base = 'http://127.0.0.1:'+server.address().port+'/demo/'
  const wait = async expression => {
    for (let i=0;i<160;i++) {
      if (await evaluate(expression) === true) return
      await sleep(125)
    }
    throw new Error('Timeout: '+expression+' '+await evaluate('document.body.innerText.slice(-180)'))
  }
  const click = async selector => assert.equal(await evaluate(`(() => {
    const b=document.querySelector(${JSON.stringify(selector)})
    if (!b || b.disabled) return false
    b.click(); return true
  })()`),true,selector)
  const action = name => click('[data-act="'+name+'"]')
  try {
    await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true})
    // iOS exposes navigator.standalone when launched from a saved icon.
    // Exercise that branch with a fresh profile before downloading any audio.
    await send('Page.addScriptToEvaluateOnNewDocument',{
      source:"Object.defineProperty(navigator,'standalone',{value:true,configurable:true})"
    })
    await send('Page.navigate',{url:base})
    await wait('!!window.FI?.Offline && document.readyState==="complete"')
    await wait('!!navigator.serviceWorker.controller')
    assert.equal(await evaluate("document.querySelectorAll('script[defer][src]').length"),3)
    startupRequests.length = 0
    assert.equal(await evaluate('!!FI.SharePreview'),false)
    assert.equal(await evaluate('FI.Coach.loadSharing().then(()=>!!FI.SharePreview)'),true)
    // Sample the exported pixels, not the HTML preview. A holiday frame
    // must survive PNG export and disappear completely on opt-out.
    assert.equal(await evaluate(`(async()=>{
      const root=document.documentElement.dataset
      const original=root.holiday
      const scene=document.createElement('canvas')
      const data={kind:'word',groupId:'A1',date:'2026-12-24',
        stop:{scene:0,index:0,name:'Helsinki'},scene:()=>scene,
        items:[{label:'talo',zh:'房子',en:'house',imageSrc:'assets/illustrations/talo.webp'}]}
      const card=()=>FI.ShareCard.build(data,key=>key)
      try {
        delete root.holiday
        const plain=await card()
        root.holiday='eve'
        const winter=await card()
        delete root.holiday
        return plain.hasArt && winter.dataUrl.startsWith('data:image/png') &&
          winter.dataUrl!==plain.dataUrl && (await card()).dataUrl===plain.dataUrl
      } finally { if(original) root.holiday=original }
    })()`),true)
    // Exercise the actual PNG preview at phone width. Both translations must
    // reach the canvas and zoom must not push the action row off screen.
    assert.equal(await evaluate(`(async()=>{
      const dialog=document.createElement('div')
      const painted=[]
      const proto=CanvasRenderingContext2D.prototype
      const original=proto.fillText
      proto.fillText=function(value,...args){painted.push(value);return original.call(this,value,...args)}
      try {
        const data={kind:'sentence',groupId:'A1',date:'2026-12-24',
          stop:{scene:0,index:0,name:'Helsinki'},scene:()=>document.createElement('canvas'),
          items:Array(5).fill({label:'Kirja on talossa.',zh:'书在房子里。',en:'The book is in the house.',imageSrc:'assets/illustrations/talo.webp'})}
        await FI.SharePreview.open(data,{t:key=>key,th:key=>key,showModal(html,cls){
          dialog.className='modal '+cls
          dialog.innerHTML=html
          dialog.style.cssText='position:fixed;inset:0;margin:auto;height:fit-content;z-index:999'
          document.body.append(dialog)
          return dialog
        }})
        const img=dialog.querySelector('img')
        await img.decode()
        const button=dialog.querySelector('[data-modal=share-download]')
        img.click()
        return img.naturalWidth===1080 && !button.disabled &&
          button.getBoundingClientRect().bottom<=innerHeight &&
          !dialog.querySelector('[data-template],input') &&
          ['Kirja on talossa.','书在房子里。','The book is in the house.','share.attribution'].every(s=>painted.includes(s))
      } finally {proto.fillText=original;dialog.remove();FI.SharePreview.reset()}
    })()`),true)
    console.log('PASS illustrated bilingual journey PNG and mobile zoom controls')
    await evaluate(`(() => {
      const s=FI.Store.load()
      s.preferences.splash='daily'
      s.splashDay=null
      s.onboarded=true
      for (const g of FI_DATA.groups.groups.filter(g=>g.level==='A1')) s.groups[g.id]={status:'completed'}
      s.library.read[FI_LIBRARY.chapters[0].texts[0].id]=new Date().toISOString()
      FI.Store.save(s)
      window.beforeReload=true
    })()`)
    // Observe at DOM readiness so a slow automation connection cannot miss
    // the greeting. Use the visible control to skip it on the first visit.
    await send('Page.addScriptToEvaluateOnNewDocument',{source:`
      document.addEventListener('DOMContentLoaded', () => {
        window.sawGreeting = !!document.querySelector('.splash-return h1')
        document.querySelector('.splash-return .splash-tap')?.click()
      })
    `})
    await send('Page.navigate',{url:base+'index.html'})
    await wait('!window.beforeReload && window.sawGreeting !== undefined && !!document.querySelector(".today-card")')
    assert.equal(await evaluate('FI.Shell.isIntroOpen()'),false)
    assert.equal(await evaluate('window.sawGreeting'),true)
    await evaluate('window.beforeReload=true')
    await send('Page.navigate',{url:base})
    await wait('!window.beforeReload && window.sawGreeting !== undefined && !!document.querySelector(".today-card")')
    assert.equal(await evaluate('window.sawGreeting'),false)
    assert.equal(await evaluate('FI.Shell.isIntroOpen()'),false)
    // The interactive event precedes deferred script execution. Simulate a
    // tap here to prove that the loading scene works without the app bundle
    // and that the shell will not replay the dismissed animation.
    await evaluate(`(() => {
      const s=FI.Store.load()
      s.splashDay=null
      FI.Store.save(s)
      window.beforeReload=true
    })()`)
    await send('Page.addScriptToEvaluateOnNewDocument',{source:`
      document.addEventListener('readystatechange', () => {
        if (document.readyState !== 'interactive') return
        const tap = document.querySelector('.splash-return .splash-tap')
        window.earlyTap = !!tap && !window.FI?.Shell
        tap?.click()
      })
    `})
    await send('Page.navigate',{url:base+'index.html'})
    await wait('!window.beforeReload && window.sawGreeting !== undefined && !!document.querySelector(".today-card")')
    assert.equal(await evaluate('window.earlyTap && !window.sawGreeting && !FI.Shell.isIntroOpen() && FI.Store.load().splashDay === FI.Streak.localDay()'),true)
    assert.deepEqual(startupRequests,[], 'Warm launch should serve HTML, styles and scripts locally')
    console.log('PASS standalone launch with zero startup requests to the server')
    // Change the browser clock only inside this isolated test document.
    // Resuming a tab exercises the real calendar watcher without a public
    // preview flag that could leave decorations enabled out of season.
    await evaluate(`window.clockForTest = Date
      window.changeDay = day => {
        window.Date = class extends clockForTest {
          constructor(...args) { super(...(args.length ? args : [2026,11,day,19])) }
        }
        document.dispatchEvent(new Event('visibilitychange'))
      }`)
    await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]})
    for(const [day,phase] of [[23,''],[24,'eve'],[25,'day'],[26,'winter'],[27,'']]){
      await evaluate('changeDay('+day+')')
      assert.equal(await evaluate("document.documentElement.dataset.holiday || ''"),phase)
      for (const width of [320,390,768,1280]) {
        await send('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile:true})
        assert.equal(await evaluate(`(()=>{
          const header=document.querySelector('.today-hero')
          const bounds=header.getBoundingClientRect()
          const greeting=header.querySelector('.today-greet').getBoundingClientRect()
          return document.documentElement.scrollWidth<=innerWidth+1 &&
            bounds.left>=-1 && bounds.right<=innerWidth+1 && greeting.bottom<=bounds.bottom+1 &&
            getComputedStyle(header.querySelector('.winter-sky')).display==='none' &&
            getComputedStyle(header,'::before').backgroundImage.includes('joulu.webp')===Boolean(document.documentElement.dataset.holiday)
        })()`),true,'Holiday layout '+day+' @ '+width)
      }
    }
    // Exercise real navigation rather than testing only the Today banner.
    // The outer chrome should change with the clock on every tab, while
    // the user's selected palette and the geometry of the page stay intact.
    const palette = await evaluate('FI.Store.load().preferences.theme')
    for (const [day,colour] of [[24,'#102c4a'],[25,'#104639']]) {
      await evaluate('changeDay('+day+')')
      for (const width of [390,1280]) {
        await send('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile:true})
        for (const tab of ['codex','articles','games','me','today']) {
          await click('.shell-tabs [data-tab="'+tab+'"]')
          const snapshot=await evaluate(`(()=>{
            const toolbar=document.querySelector('.shell-top')
            const nav=[...document.querySelectorAll('.tab.active')].find(t=>t.offsetWidth)
            return [getComputedStyle(toolbar).getPropertyValue('--ribbon').trim(),
              document.querySelector('meta[name="theme-color"]').content,nav?.dataset.tab,
              document.documentElement.scrollWidth<=innerWidth+1,FI.Store.load().preferences.theme]
          })()`)
          assert.deepEqual(snapshot,[colour,colour,tab,true,palette],'Holiday chrome '+[day,width,tab])
        }
      }
    }
    // The setting must immediately remove the visual layer and survive
    // serialization without touching an earned theme or the star balance.
    await evaluate('changeDay(24)')
    await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true})
    await click('.shell-tabs [data-tab="me"]')
    // Exercise both entry points without opening GitHub, writing to the
    // system clipboard or sending a message. Only the site root is shared.
    for (const origin of ['profile','about']) {
      await evaluate(`Object.defineProperty(navigator,'share',{configurable:true,
        value:async data=>{window.sharedSite=data.url}})`)
      if (origin==='profile') await action('me-support')
      else {
        await click('#shell-github')
        await click('.about [data-shell="support"]')
      }
      assert.equal(await evaluate(`(()=>{
        const panel=document.querySelector('.support')
        const links=[...panel.querySelectorAll('a')]
        return links.length===2 && links[0].href==='https://github.com/SisuMind/finnish-learn' &&
          links[1].href.startsWith('mailto:') && !panel.querySelector('img,[download]') &&
          panel.scrollWidth<=panel.clientWidth+1
      })()`),true)
      await click('[data-share-site]')
      assert.equal(await evaluate('window.sharedSite'),new URL('./',base).href)
      await evaluate('delete navigator.share; delete window.sharedSite')
      await click('.support button[data-shell="modal-close"]')
      assert.equal(await evaluate('FI.Shell.isAboutOpen()'),false)
    }
    console.log('PASS project support links and sharing from Me and About')
    await action('settings')
    for (const enabled of [false,true]) {
      await click('[data-key="holiday"]')
      assert.equal(await evaluate("FI.Store.load().preferences.holiday"),enabled)
      assert.equal(await evaluate("!!document.documentElement.dataset.holiday"),enabled)
    }
    await click('.shell-tabs [data-tab="today"]')
    await evaluate("window.Date=clockForTest;document.dispatchEvent(new Event('visibilitychange'))")
    await send('Emulation.setEmulatedMedia',{features:[]})
    await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true})
    console.log('PASS seasonal calendar, layout, motion preference and restoration')
    await click('.shell-tabs [data-tab="me"]')
    // The help shortcut must be discoverable without taking keystrokes
    // away from editable fields. Escape restores the original focus owner.
    await evaluate(`document.dispatchEvent(new KeyboardEvent('keydown',{key:'?',shiftKey:true,bubbles:true}))`)
    await wait('!!document.querySelector(".shortcut-list")')
    await click('.modal [data-modal="cancel"]')
    await action('me-progress')
    await evaluate('history.back()')
    await wait('!!document.querySelector(".me-summary")')
    await evaluate('history.forward()')
    await wait('!!document.querySelector("[data-act=checkpoint]")')
    const checks = () => evaluate("FI.Store.load().eventLog.filter(e=>e.type==='checkpoint').length")
    const initialChecks = await checks()
    await action('checkpoint')
    for (let i=0;i<6;i++) {
      if (await evaluate('!!document.querySelector(".course-check input")')) {
        await evaluate('document.querySelector(".course-check input").value="test"')
        await click('[data-modal="check-type"]')
      } else await click('[data-modal="check-option"]')
      assert.equal(await evaluate("!!document.querySelector('.check-feedback') && !document.querySelector('.check-options button:enabled')"),true)
      assert.equal(await checks(),initialChecks+Number(i===5),'Persist only when the last answer is submitted')
      await click('[data-modal="check-next"]')
    }
    assert.equal(await evaluate("document.querySelectorAll('.check-recap>div').length"),6)
    const retryCount = await evaluate("document.querySelectorAll('.check-recap [data-ok=false]').length")
    await click('[data-modal="check-retry"]')
    assert.equal(await evaluate("document.querySelectorAll('.check-steps i').length"),retryCount)
    assert.equal(await evaluate('!!document.querySelector(".course-check input, [data-modal=check-option]")'),true)
    for (let i=0;i<retryCount;i++) {
      if (await evaluate('!!document.querySelector(".course-check input")')) {
        await evaluate('document.querySelector(".course-check input").value="test"')
        await click('[data-modal="check-type"]')
      } else await click('[data-modal="check-option"]')
      await click('[data-modal="check-next"]')
    }
    assert.equal(await checks(),initialChecks+1,'Corrections cannot credit a second check')
    await click('[data-modal="check-exit"]')
    assert.equal(await evaluate('FI.Store.load().eventLog.at(-1).payload.total'),6)
    // Compare the rendered controls, including their scroll-relative positions.
    // This keeps transient toasts and PNG encoding outside the comparison
    // and makes a layout failure identify the affected element in CI.
    await action('back-me')
    await wait('!!document.querySelector(".me-summary")')
    await action('settings')
    await evaluate(`(() => {
      const style=document.createElement('style')
      style.id='probe-style'
      style.textContent='*{animation:none!important;transition:none!important;caret-color:transparent!important}'
      document.head.append(style)
      document.activeElement.blur()
    })()`)
    const frame = async () => {
      await evaluate('document.fonts.ready.then(()=>true)')
      await sleep(180)
      return evaluate(`[...document.querySelectorAll('#app button,#app input,#app select,#app summary,#app h2,#app h3')]
        .filter(el=>el.getClientRects().length)
        .map(el=>{
          const {x,y,width,height}=el.getBoundingClientRect()
          const {visibility,opacity,color,backgroundColor,fontSize}=getComputedStyle(el)
          return [el.id || el.dataset.act || el.tagName,x,y,width,height,visibility,opacity,color,backgroundColor,fontSize]
        })`)
    }
    const before = await frame()
    assert(before.length>0)
    await action('shortcuts')
    await wait('!!document.querySelector(".shortcut-list")')
    await click('.modal [data-modal="cancel"]')
    await wait('!document.querySelector(".modal")')
    await evaluate('document.activeElement.blur()')
    assert.deepEqual(await frame(),before)
    await evaluate('document.getElementById("probe-style").remove()')
    console.log('PASS visual regression after a keyboard dialog round trip')
    // Test the browser's computed accessible name, including aria-labelledby
    // and nested text. Decorative SVG titles alone should never be necessary.
    const tree = (await send('Accessibility.getFullAXTree')).result.nodes
    const controls = tree.filter(n=>!n.ignored && ['button','textbox','slider','combobox','link','checkbox','switch','radio'].includes(n.role?.value))
    assert(controls.length>0)
    assert.deepEqual(controls.filter(n=>!n.name?.value?.trim()).map(n=>n.role.value),[])
    console.log('PASS on-demand sharing and six-skill checkpoint')
    await click('.shell-tabs [data-tab="articles"]')
    await click('.short-reads summary')
    // Exercise every track, including a wrong answer before the right one.
    // The learner can retry without being marked complete prematurely.
    for (const level of ['A1','A2','B1','B2','C1','C2']) {
      const shelf = '[data-shelf="'+level+'"]'
      await click(shelf+' summary')
      const rows = await evaluate('FI.shortReads.lessons.filter(row=>row[1]==="'+level+'").map(row=>[row[0],row[11]])')
      for (const [id,answer] of rows) {
        await click(shelf+' [data-id="'+id+'"]')
        await click('.short-phrases summary')
        assert.equal(await evaluate('document.querySelectorAll(".short-phrases details").length'),4)
        await click('[data-option="'+((answer+1)%3)+'"]')
        const saved = "!!FI.Store.load().library.shortReads?.['"+id+"']"
        assert.equal(await evaluate(saved),false)
        await click('[data-option="'+answer+'"]')
        assert.equal(await evaluate(saved),true)
        await click('.lib-pop [data-modal="cancel"]')
      }
      assert.equal(await evaluate('Number(document.querySelector(\''+shelf+' [data-count]\').textContent)'),rows.length)
      await click(shelf+' summary')
    }
    console.log('PASS short reads, retry and completion counts across six levels')
    // Simulate the CSS values provided by a phone with a gesture area,
    // including WebViews that report zero and landscape phones with a notch.
    // Inspect actual button boxes and hit targets, not just the CSS variables.
    async function checkDock(selector) {
      for (const [width,height,side,bottom] of [[320,640,0,0],[390,844,0,34],[768,1024,0,20],[844,390,48,21]]) {
        await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true})
        await evaluate(`(()=>{
          const style=document.documentElement.style
          style.setProperty('--safe-side','${side}px')
          style.setProperty('--safe-bottom','${bottom}px')
        })()`)
        await evaluate('new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true))))')
        const issues = await evaluate(`(()=>{
          const dock=document.querySelector('${selector}')
          const rect=dock.getBoundingClientRect()
          const issues=[]
          if (rect.left<Math.max(12,${side})-1 || rect.right>innerWidth-Math.max(12,${side})+1 ||
              rect.bottom>innerHeight-Math.max(16,${bottom}+6)+1) issues.push('edge clearance')
          for (const control of dock.querySelectorAll('button,input')) {
            const r=control.getBoundingClientRect()
            const atCenter=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)
            if (r.width<44 || r.height<44 || r.left<rect.left || r.right>rect.right ||
                control.scrollWidth>control.clientWidth+1 || (!control.disabled && !control.contains(atCenter)))
              issues.push([control.dataset.act||control.dataset.tab||'seek',r.width,r.height])
          }
          if (parseFloat(getComputedStyle(document.querySelector('.wrap')).paddingBottom)<innerHeight-rect.top)
            issues.push('page end hidden')
          return issues
        })()`)
        assert.deepEqual(issues,[],selector+' @ '+width)
      }
      await evaluate("document.documentElement.style.removeProperty('--safe-side');document.documentElement.style.removeProperty('--safe-bottom')")
      await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true})
    }
    await checkDock('.shell-tabbar')
    await action('lib-open')
    for(let i=0;i<9;i++){
      const id = await evaluate('FI_LIBRARY.chapters['+i+'].texts[0].id')
      await click('.lib-chapter [data-id="'+id+'"]')
      assert.equal(await evaluate('document.querySelectorAll(".study-note").length'),2,id)
      if (!i) {
        await checkDock('.lib-player')
        console.log('PASS navigation and player corners, touch targets and page clearance')
        await action('lib-notes')
        await click('[data-modal="lib-mark"]')
        assert.equal(await evaluate("FI.Store.load().library.marks['kuppi-ovi-01'].saved"),true)
        await click('.lib-pop [data-modal="cancel"]')
      }
      await action('lib-listen')
      if (!i) {
        await action('lib-check')
        for (let q=0;q<3;q++) {
          await click('[data-modal="lib-check-answer"]')
          await click('[data-modal="lib-check-next"]')
        }
        assert.equal(await evaluate("FI.Store.load().eventLog.at(-1).type"),'listening_quiz')
        await click('.lib-pop [data-modal="cancel"]')
      }
      await action('lib-step')
      assert.equal(await evaluate('document.querySelector("[data-act=lib-step]").getAttribute("aria-pressed")'),'true')
      await action('lib-back')
    }
    console.log('PASS study aids and listening controls in nine chapters')
    await wait('!!document.querySelector(".lib-chapter [data-offline]:enabled")')
    assert.match(await evaluate('document.querySelector(".lib-chapter [data-offline]").textContent'), /[0-9]+[.][0-9] MB/)
    await click('.lib-chapter [data-offline]')
    await wait('document.querySelector(".lib-chapter [data-offline]").dataset.saved==="true"')
    await wait('!!navigator.serviceWorker.controller')
    assert.equal(await evaluate("fetch('assets/ui/joulu.webp').then(r=>r.ok)"),true)
    // Deploy a second snapshot on the same scope. Cancellation and dismissal
    // must keep the active page, and the settings action must activate once.
    assert.equal(await evaluate("!!document.querySelector('.app-update')"),false)
    await click('.shell-tabs [data-tab="me"]')
    await action('settings')
    const stars = await evaluate('FI.Study.availableStars(FI.Store.load())')
    assert.equal(await evaluate("document.querySelector('.release-info b').textContent"),'v0.9.9')
    release = {...current,revision:'broken'}
    await action('check-update')
    await wait("FI.Offline.status.state==='incomplete'")
    assert.equal(await evaluate("FI.Offline.ready()"),false)
    assert.equal(await evaluate("document.querySelector('[data-act=check-update]').textContent"),'重试更新')
    assert.ok((await evaluate("document.querySelector('[data-update-status]').textContent")).includes(current.version))
    release = {...current,revision:'second'}
    await evaluate('window.oldRelease=true;window.confirm=message=>{window.promptText=message;return false}')
    await action('check-update')
    await wait("!!document.querySelector('.app-update [data-update]')")
    assert.equal(await evaluate("document.querySelectorAll('.app-update').length===1 && document.querySelector('.app-update').offsetHeight>0"),true)
    const versionLine = 'v0.9.9 → v'+current.version
    assert.equal(await evaluate("document.querySelector('.update-summary span').textContent"),versionLine)
    assert.deepEqual(await evaluate("[...document.querySelectorAll('.update-summary li')].map(li=>li.textContent)"),current.zh)
    assert.equal(await evaluate("document.querySelector('.app-update').scrollWidth<=innerWidth"),true)
    await click('.app-update [data-update]')
    await wait('!!window.promptText')
    assert.ok((await evaluate('window.promptText')).includes(versionLine))
    await click('.app-update [data-later]')
    assert.equal(await evaluate("window.oldRelease && FI.Offline.ready() && !document.querySelector('.app-update')"),true)
    // A newer deployment must replace the deferred snapshot without a
    // reload. The page still needs user approval after the download.
    release = {...current,revision:'third'}
    await evaluate("window.dispatchEvent(new Event('online'))")
    await wait("FI.Offline.nextRelease().then(r=>r?.revision==='third')")
    await wait("!!document.querySelector('.app-update')")
    assert.equal(await evaluate('window.oldRelease'),true)
    await evaluate('window.confirm=()=>true')
    await action('check-update')
    await wait("!window.oldRelease && !!document.querySelector('.today-card') && !!navigator.serviceWorker.controller")
    assert.equal(await evaluate('FI.Study.availableStars(FI.Store.load())'),stars)
    assert.deepEqual(await evaluate('FI.Shell.release'),release)
    assert.equal(await evaluate("!!document.querySelector('.app-update')"),false)
    assert.equal(await evaluate("caches.keys().then(keys=>keys.some(k=>k.endsWith('shell:third')) && !keys.some(k=>k.endsWith('shell:first')))"),true)
    console.log('PASS manual release activation, dismissal, saved progress and snapshot cleanup')
    // Leaving the scope releases the last client just like a full quit.
    // A fresh launch should use the downloaded snapshot without a prompt.
    release = {...current,revision:'fourth'}
    await evaluate('FI.Offline.check()')
    await wait("FI.Offline.nextRelease().then(r=>r?.revision==='fourth')")
    await send('Page.navigate',{url:base.replace('/demo/','/outside')})
    await wait("location.pathname==='/outside' && document.readyState==='complete'")
    // Navigation commits before Chrome finishes releasing the old client.
    // Reopening during that window creates another third-release client,
    // preventing natural activation. Observe the worker from outside its
    // scope without calling skipWaiting or reading the server's version.
    await wait(`(async()=>{
      const registration=await navigator.serviceWorker.getRegistration('/demo/')
      const worker=registration?.active
      if (!worker || worker.state!=='activated' || registration.waiting) return false
      return new Promise(resolve=>{
        const channel=new MessageChannel()
        const timer=setTimeout(()=>{channel.port1.close();resolve(false)},500)
        channel.port1.onmessage=event=>{
          clearTimeout(timer)
          channel.port1.close()
          resolve(event.data?.revision==='fourth')
        }
        worker.postMessage('release',[channel.port2])
      })
    })()`)
    await send('Page.navigate',{url:base})
    await wait("window.FI?.Shell?.release?.revision==='fourth' && !!document.querySelector('.today-card')")
    assert.equal(await evaluate('FI.Study.availableStars(FI.Store.load())'),stars)
    console.log('PASS failed download retry, superseded update and activation on relaunch')
    await evaluate("fetch('assets/ui/joulu.webp').then(r=>r.ok)")
    server.close()
    server.closeAllConnections()
    await evaluate('window.wasOnline=true')
    await send('Page.reload')
    await wait('!window.wasOnline && !!document.querySelector(".today-card")')
    assert.equal(await evaluate("fetch('assets/ui/joulu.webp').then(r=>r.ok)"),true)
    await click('.shell-tabs [data-tab="articles"]')
    await action('lib-open')
    await wait('document.querySelector(".lib-chapter [data-offline]").dataset.saved==="true"')
    for (const image of ['kuppi.jpg','kuppi-cast.jpg']) {
      assert.equal(await evaluate("fetch('assets/"+image+"').then(r=>r.ok)"),true)
    }
    const bytes = await evaluate(`(async()=>{
      const lines=FI_LIBRARY.chapters[0].texts[0].lines
      const clips=[lines[0].audio,lines.find(l=>l.spokenAudio).spokenAudio]
      return Promise.all(clips.map(async clip=>{
        const res=await fetch(clip.path,{headers:{Range:'bytes=0-31'}})
        return [res.status,(await res.arrayBuffer()).byteLength]
      }))
    })()`)
    assert.deepEqual(bytes,[[206,32],[206,32]])
    await click('.lib-chapter [data-offline]')
    await wait('document.querySelector(".lib-chapter [data-offline]").dataset.saved==="false"')
    console.log('PASS offline reload, both audio variants, byte ranges and deletion')
  } finally {server.close();server.closeAllConnections()}
}
