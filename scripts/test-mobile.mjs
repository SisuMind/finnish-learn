/* Mobile + aspect-ratio regression for the find-image (找图) cards.
 *
 * Plain --window-size in headless Chrome has a 500px floor, so it cannot
 * reproduce a 320-390px phone. This runner uses the DevTools Protocol to
 * override device metrics and dispatch REAL touch events, then reads the
 * assertions from tests/mobile-find-image.html. A 1280px desktop case is
 * measured first, and every phone card ratio (before and after the flip)
 * must match that desktop 1:1 reference.
 *
 *   node scripts/test-mobile.mjs
 *   node scripts/test-mobile.mjs --release  (required browser, isolated smoke checks)
 *   CHROME=/path/to/chrome node scripts/test-mobile.mjs
 *
 * Requires Node >= 22 (global WebSocket) and a local Chrome/Chromium.
 * Absent either, it prints SKIP and exits 0 so other environments still work.
 */
import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)))
const PAGE = `file://${join(ROOT, 'tests/mobile-find-image.html')}`
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

function chromeBinary() {
  if (process.env.CHROME) return process.env.CHROME
  const candidates = [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium', '/usr/bin/chromium-browser',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
  ]
  return candidates.find(existsSync) ?? null
}

const release = process.argv.includes('--release')
if (typeof WebSocket === 'undefined' || !chromeBinary()) {
  if (release) throw new Error('Release checks require Node 22 and Chrome or Chromium')
  console.log('SKIP mobile regression: needs Node >= 22 with WebSocket and a local Chrome/Chromium')
  process.exit(0)
}

const userDataDir = mkdtempSync(join(tmpdir(), 'fi-mobile-'))
const proc = spawn(chromeBinary(), [
  '--headless=new', '--disable-gpu', '--disable-dev-shm-usage',
  '--remote-debugging-port=0', `--user-data-dir=${userDataDir}`,
  process.argv.includes('--full-flow') ? '--window-size=1280,980' : '--window-size=390,844', 'about:blank',
], { stdio: ['ignore','ignore','pipe'] })

// A browser can exit before writing DevToolsActivePort. Keep a bounded
// diagnostic tail for failed launches without flooding successful CI logs.
let launchLog = ''
proc.stderr.on('data', chunk => { launchLog = (launchLog + chunk).slice(-3000) })
proc.once('error', error => { console.error(error.message); cleanup(1) })

function cleanup(code) {
  try { proc.kill() } catch { /* already gone */ }
  try { rmSync(userDataDir, { recursive: true, force: true }) } catch { /* temp dir */ }
  process.exit(code)
}

let port = null
for (let i = 0; i < 200; i++) {
  if (proc.exitCode !== null || proc.signalCode !== null) break
  const f = join(userDataDir, 'DevToolsActivePort')
  if (existsSync(f)) {
    // The file can briefly exist before Chrome flushes its port number.
    port = Number(readFileSync(f, 'utf8').split('\n')[0])
    if (port) break
  }
  await sleep(150)
}
if (!port) {
  console.error('FAIL mobile regression: Chrome DevTools did not start', proc.exitCode, proc.signalCode, launchLog)
  cleanup(1)
}

let ws
try {
  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()
  const page = targets.find((t) => t.type === 'page')
  if (!page) throw new Error('no page target')
  ws = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise((res, rej) => {
    ws.addEventListener('open', res, { once: true })
    ws.addEventListener('error', rej, { once: true })
  })
} catch (err) {
  console.error('FAIL mobile regression: ' + err.message)
  cleanup(1)
}

let id = 0
const pending = new Map()
ws.addEventListener('message', (e) => {
  const msg = JSON.parse(e.data)
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id) }
})
const send = (method, params = {}) => new Promise((res) => {
  const n = ++id
  pending.set(n, res)
  ws.send(JSON.stringify({ id: n, method, params }))
})
const evaluate = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
  return r.result?.result?.value
}

await send('Page.enable')
await send('Runtime.enable')
await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })

// Keep these checks short enough to run before publishing. Each fixture
// seeds an isolated browser profile and reports its own assertion results.
async function smoke() {
  const url = file => pathToFileURL(join(ROOT, file)).href
  const check = (cond, name) => {
    if (!cond) throw new Error(name)
    console.log(`PASS ${name}`)
  }
  async function waitFor(expression, description) {
    for (let i = 0; i < 150; i++) {
      const value = await evaluate(expression)
      if (value) return value
      await sleep(100)
    }
    throw new Error('Timed out waiting for ' + description)
  }
  await send('Emulation.setDeviceMetricsOverride', {
    width: 390, height: 844, deviceScaleFactor: 2, mobile: true,
  })
  const home = url('index.html')
  await send('Network.enable')
  await send('Network.setBlockedURLs', { urls: ['*/app/curriculum.js'] })
  await send('Page.navigate', { url: home })
  await waitFor(`document.readyState === 'complete' && document.querySelector('#load-help button')?.offsetHeight`, 'missing-file recovery')
  check(await evaluate(`!document.querySelector('#app').children.length`), 'partial load never starts a lesson')
  await send('Network.setBlockedURLs', { urls: [] })
  await evaluate(`document.querySelector('#load-help button').click()`)
  await waitFor(`document.querySelector('#load-help')?.hidden && !document.querySelector('#load-status') && !!document.querySelector('.today-card')`, 'retry to Today')
  check(await evaluate(`!!window.FI_LIBRARY && !!window.FI?.sentenceTarget`), 'retry restores the library and curriculum')
  // Start with two existing groups. No pet existed while stars were earned.
  await evaluate(`(() => {
    const state=FI.Store.load()
    state.onboarded=true
    state.preferences.splash='off'
    for (const g of FI_DATA.groups.groups.slice(0,2)) {
      state.groups[g.id]={status:'completed',stars:Object.fromEntries(FI.PRACTICE_MODES.map(mode=>[mode,3]))}
    }
    FI.Store.logToday(state,FI_DATA.groups.groups[1].id)
    return FI.Store.save(state)
  })()`)
  await send('Page.reload')
  await waitFor(`document.querySelector('.star-balance b')?.textContent==='36'`, 'historical stars')
  // Real IndexedDB in the temporary Chrome profile. Never touch a user's database.
  check(await evaluate(`(async () => {
    const sdk = window.SisuPals
    const profile = {
      id:'test', createdAt:'2026-12-28', settings:{dailyStarCap:12},
      pet:{name:'Pupu', species:'rabbit', careCount:4, water:80, food:70, mood:80,
        bornDate:'2026-12-28', lastDecayDate:'2026-12-28'},
      days:{'2026-12-28':{starsEarned:5, watchedVideoIds:['private-video']}},
      purchases:[{itemId:'water', price:1, date:'2026-12-28'}], sharePal:true
    }
    const current = () => true
    if (await sdk.syncKidsHousehold([profile], current) !== 'saved') return false
    if (await sdk.syncKidsHousehold([profile], current) !== 'unchanged') return false
    if (await sdk.syncKidsHousehold([profile], () => false) !== 'stale') return false
    const row = await sdk.readKidsHousehold()
    if (row.revision !== 1 || sdk.availableStars(row.profiles[0]) !== 4 ||
        sdk.projectSummaries(row.profiles)[0].level !== 1 || JSON.stringify(row).includes('private-video')) return false
    await sdk.clearKidsHousehold(current)
    return (await sdk.readKidsHousehold()) === undefined
  })()`), 'Sisu Pals IndexedDB migration, replay, stale write and reset')
  check(await evaluate(`(() => {
    const sdk = window.SisuPals
    const host = document.createElement('div')
    host.innerHTML = '<div class="profile"></div>'
    FI.Pals.mount(host,'me','zh')
    const form = host.querySelector('.sisupals')
    const kind = form.querySelector('select')
    if (kind.options.length !== 8) return false
    kind.value = 'squirrel'
    kind.dispatchEvent(new Event('change'))
    if (form.querySelector('.pal-sample').getAttribute('species') !== 'squirrel') return false
    form.querySelector('input').value = 'Orava'
    form.querySelector('button').click()
    const other = sdk.createConnection()
    if (other.current()?.species !== 'squirrel' || !other.persistent() || sdk.offeredPal()) return false
    const date = FI.Streak.localDay()
    other.complete('test-1',date)
    other.complete('test-1',date)
    if (other.balance(date) !== 2) return false
    FI.PalDock.refresh()
    FI.PalDock.open()
    const sheet=document.querySelector('.pal-sheet[open]')
    const water=sheet.querySelector('[data-food=water]')
    if (!water || water.disabled || sheet.querySelectorAll('.pal-rings b').length!==4 || !water.querySelector('small')) return false
    water.click()
    const growth=sheet.querySelector('.pal-level progress')
    if (FI.Pals.balance(date)!==32 || growth.value!==1 || growth.max!==3 || other.balance(date)!==1 || other.careProfile(date).pet.water!==100) return false
    if (other.care(other.current().id,'water',date)) return false
    FI.PalDock.close()
    for (let i=0;i<4;i++) other.complete('wardrobe-'+i,date)
    FI.PalDock.open()
    const current=document.querySelector('.pal-sheet[open]')
    current.querySelectorAll('.pal-tabs button')[2].click()
    const editor=current.querySelector('.pal-editor').shadowRoot
    const slots = editor.querySelectorAll('fieldset')
    const pick = () => slots.forEach(slot=>slot.querySelectorAll('button')[1].click())
    const [save,cancel] = editor.querySelectorAll('footer button')
    pick()
    if (save.disabled || other.balance(date)!==9) return false
    cancel.click()
    if (!save.disabled || other.current().outfit?.length) return false
    pick()
    save.click()
    if (FI.Pals.balance(date)!==24 || other.balance(date)!==1 || other.current().outfit.join(',')!=='cap,scarf' ||
        other.careProfile(date).pet.careCount!==1) return false
    FI.PalDock.close()
    other.offer(other.current().id,true)
    if (sdk.offeredPal()?.name !== 'Orava') return false
    other.reset()
    return !FI.Pals.current() && !sdk.localAdoption()
  })()`), 'Finnish Learn adoption, remembered choice, rewards and reset')
  check(await evaluate(`(() => {
    if (!FI.Pals.adopt('fox','Lumi',FI.Streak.localDay())) return false
    FI.PalDock.refresh()
    const dock=document.querySelector('.pal-dock')
    const view=(view,phase)=>FI.PalDock.sync({view,phase,lang:'zh',refresh:()=>FI.PalDock.refresh()})
    view('learn','dictation')
    if (!dock.hidden) return false
    view('learn','memorize')
    if (!dock.dataset.edge) return false
    view('today')
    dock.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowLeft'}))
    return !dock.hidden && !dock.dataset.edge && JSON.parse(localStorage.getItem('fi:pal-dock:v1')).x<1
  })()`), 'Companion docking, keyboard positioning and dictation suppression')
  // Release outside the stage must not spend. Release over the actor must
  // apply exactly once, including on touchscreens synthesizing a click.
  check(await evaluate(`(() => {
    FI.Pals.complete('dock-one',FI.Streak.localDay())
    FI.PalDock.open()
    return document.querySelector('.pal-sheet[open] .pal-credit')?.textContent==='★ 24' &&
      document.querySelectorAll('.pal-rings b').length===4
  })()`), 'Interactive sheet uses remaining course stars after adoption change')
  const center = selector => evaluate(`(() => {
    const el=document.querySelector(${JSON.stringify(selector)})
    el.scrollIntoView({block:'nearest'})
    const r=el.getBoundingClientRect()
    return {x:r.left+r.width/2,y:r.top+r.height/2}
  })()`)
  const touch=async (from,to) => {
    for (const [type,point] of [['touchStart',from],['touchMove',to],['touchEnd',null]]) {
      await send('Input.dispatchTouchEvent',{type,touchPoints:point?[point]:[]})
    }
    await sleep(130)
  }
  if (process.env.PAL_PREVIEW) {
    await sleep(450)
    const shot=await send('Page.captureScreenshot',{format:'png'})
    const {writeFileSync}=await import('node:fs')
    writeFileSync(process.env.PAL_PREVIEW,Buffer.from(shot.result.data,'base64'))
  }
  const water=await center('[data-food=water]')
  await touch(water,{x:water.x+40,y:water.y})
  check(await evaluate('FI.Pals.balance(FI.Streak.localDay())===24'), 'Cancelled drop is free')
  await touch(water,await center('.pal-target'))
  check(await evaluate(`FI.Pals.balance(FI.Streak.localDay())===20 &&
    document.querySelector('[data-food=water]').disabled &&
    document.querySelector('.pal-level progress').value===1`),'Drag to feed once, update growth and disable full item')
  check(await evaluate(`(() => {
    const root=document.querySelector('.pal-target .pal-figure').shadowRoot
    if (!root.querySelector('.face-mouth') || !root.querySelector('.ear')) return false
    const fx=FI.Sfx.play, voice=FI.voiceActive
    const calls=[]
    FI.Sfx.play=cue=>calls.push(cue)
    try {
      const sound=document.querySelector('.pal-sound')
      if (!sound || sound.disabled) return false
      sound.click()
      document.querySelector('.pal-target').click()
      if (calls.length) return false
      FI.voiceActive=()=>true
      sound.click()
      document.querySelector('.pal-target').click()
      return !calls.length && sound.getAttribute('aria-pressed')==='true'
    } finally { FI.Sfx.play=fx; FI.voiceActive=voice }
  })()`), 'Pet mute and pronunciation priority')
  await sleep(560)
  check(await evaluate(`(() => {
    const sheet=document.querySelector('.pal-sheet[open]')
    sheet.querySelectorAll('.pal-tabs button')[1].click()
    const play=FI.Sfx.play
    let heard=false
    FI.Sfx.play=cue=>{heard=cue==='pal-yawn' && play(cue)}
    try {
      sheet.querySelector('.pal-tray button:last-child').click()
      return heard
    } finally { FI.Sfx.play=play }
  })()`), 'Yawn reaches the shared audio mixer')
  await evaluate('FI.PalDock.close();FI.Shell.closeIntro()')
  await sleep(370)
  const startDock=await center('.pal-dock')
  await touch(startDock,{x:3,y:390})
  await sleep(290)
  check(await evaluate(`document.querySelector('.pal-dock').dataset.edge==='left' &&
    !document.querySelector('.pal-sheet[open]')`),'Real touch drag tucks the companion without opening the sheet')
  check(await evaluate(`(() => {
    FI.PalDock.open()
    const sheet=document.querySelector('.pal-sheet[open]')
    const apple=sheet.querySelector('[data-food=apple]')
    if (!apple.textContent.includes('★ 8')) return false
    apple.click()
    apple.click()
    const id=FI.Pals.current().id
    if (!FI.Pals.changeSpecies(id,'cat') || FI.Pals.current().name!=='Lumi' ||
        FI.Pals.careProfile(FI.Streak.localDay()).pet.careCount!==2) return false
    const state=FI.Store.load()
    return FI.Study.totalStars(state)===36 && FI.Study.availableStars(state)===12 &&
      document.querySelector('.star-balance b').textContent==='12'
  })()`), 'Eight-star apple charged once, switch keeps growth, name and lifetime stars')
  await send('Page.reload')
  await waitFor(`document.querySelector('.star-balance b')?.textContent==='12'`, 'saved learning balance')
  check(await evaluate(`(() => {
    FI.PalDock.open(true)
    const size=document.querySelector('.pal-options select:has(option[value="1.6"])')
    if (!size) return false
    size.value='1.6'
    size.dispatchEvent(new Event('change'))
    FI.PalDock.close()
    FI.PalDock.open()
    const helper=document.querySelector('.pal-sheet[open] .pal-assistant')
    helper.open=true
    const ask = text => {
      helper.querySelector('input').value=text
      helper.querySelector('form').requestSubmit()
      return helper.querySelector('p').textContent
    }
    helper.querySelector('[data-intent="ask"]').click()
    const theme=document.documentElement.dataset.theme
    if (!ask('解释 mennä').includes('Mä meen') || !ask('纠错 Pidän kahvi.').includes('kahvista')) return false
    ask('opettaja share 切换到深色')
    if (!helper.closest('dialog')?.open || document.documentElement.dataset.theme!==theme ||
        helper.scrollWidth > helper.clientWidth+1) return false
    if (!ask('cafe').includes('Mitä') || !ask('Kahvi, kiitos.').includes('maitoa')) return false
    helper.querySelector('[data-intent="back"]').click()
    helper.querySelector('input').value='切换到深色'
    helper.querySelector('form').requestSubmit()
    return document.documentElement.dataset.theme==='dark' &&
      JSON.parse(localStorage.getItem('fi:pal-dock:v1')).size===1.6
  })()`), 'XL companion, private tutor, command isolation and theme switch')
  async function command(key) {
    await evaluate(`FI.PalDock.open();document.querySelector('.pal-sheet[open] [data-intent="${key}"]').click()`)
    await sleep(100)
  }
  const music=await evaluate('FI.Store.load().preferences.bgm')
  await command('music')
  check(await evaluate('FI.Store.load().preferences.bgm')!==music,'Helper controls music')
  await command('music')
  await command('share')
  await waitFor(`!!document.querySelector('.share-preview button')`, 'today share preview')
  await evaluate(`document.querySelector('.share-dialog [data-modal=cancel]').click()`)
  await command('manage')
  check(await evaluate(`!!document.querySelector('.pal-switch select')`),'Helper opens companion switcher')
  await command('review')
  check(await evaluate(`!!document.querySelector('.review-queue')`),'Helper opens review queue')
  await command('study')
  check(await evaluate(`!!document.querySelector('.focus-bar') && !!FI.Store.load().session`),'Helper starts next group')
  await evaluate('FI.Pals.reset();FI.PalDock.refresh()')
  // The SVGs ship with the app. Exercise actual browser decoding, the shadow
  // component, and the reduced-motion CSS, with an isolated temporary profile.
  await send('Emulation.setEmulatedMedia', {features:[{name:'prefers-reduced-motion',value:'reduce'}]})
  check(await evaluate(`(async () => {
    const actor = document.createElement('sisu-pal')
    actor.setAttribute('base','assets/pals/')
    actor.setAttribute('species','rabbit')
    actor.setAttribute('level','3')
    actor.setAttribute('outfit','bow,scarf')
    actor.setAttribute('reaction','grow')
    document.body.append(actor)
    try {
      const image = actor.shadowRoot.querySelector('img')
      await image.decode()
      if (!image.src.endsWith('rabbit-3.svg') || getComputedStyle(image.parentElement).animationName !== 'none') return false
      const sample=document.createElement('div')
      document.body.append(sample)
      for (const species of SisuPals.species) for (const level of [0,1,2,3]) {
        const outfit=SisuPals.isPlant(species)?['blossom','pot']:['cap','scarf']
        const pal=FI.PalEffects.draw(sample,{species,level,outfit})
        const art=pal.shadowRoot
        if (!art.querySelector('.blink') || art.querySelectorAll('image').length!==2 ||
          getComputedStyle(art.querySelector('.body')).animationName!=='none') return false
        pal.remove()
      }
      sample.remove()
      const files = SisuPals.species.flatMap(id => [0,1,2,3].map(level => SisuPals.stageFile(id,level)))
      const layers = Array.from(actor.shadowRoot.querySelectorAll('img')).slice(1)
      await Promise.all(layers.map(img=>img.decode()))
      if (layers.length!==2 || !layers[1].src.endsWith('wear-scarf.svg')) return false
      const wear = SisuPals.accessoryIds.map(id=>'wear-'+id+'.svg')
      const sizes = await Promise.all(files.concat(wear).map(async file => {
        const img = new Image()
        img.src = 'assets/pals/' + file
        await img.decode()
        return img.naturalWidth > 0 && img.naturalHeight > 0
      }))
      return files.length === 32 && wear.length === 8 && sizes.every(Boolean)
    } finally { actor.remove() }
  })()`), 'All 32 growth SVGs and eight wardrobe layers decode and the actor respects reduced motion')
  await send('Emulation.setEmulatedMedia', {features:[]})
  const practice = ['memorize', 'choice', 'listen', 'findImage', 'match', 'cloze', 'dictation']
  const cases = ['welcome', 'placement', 'safeguards', 'quick', 'mixedReview', 'mistakes', 'codex', 'connections', 'rewards', ...practice,
    'memorize&large=word','memorize&large=sentence']
  for (const scenario of cases) {
    const mode = scenario.split('&')[0]
    if (scenario.includes('large=')) {
      await send('Emulation.setDeviceMetricsOverride',{width:320,height:640,deviceScaleFactor:2,mobile:true})
    }
    const fixture = practice.includes(mode) ? 'tests/mobile-all-modes.html' : 'tests/game-layout.html'
    const page = url(fixture) + '?mode=' + scenario
    await send('Page.navigate', { url: page })
    const done = await waitFor(`location.href === ${JSON.stringify(page)} &&
      (document.getElementById('out')?.textContent.match(/WAITING_FOR_PROBE|FAIL .*/)?.[0])`, mode)
    const report = await evaluate('window.__WEBKIT_PROBE?.()')
    if (!report) throw new Error(`${mode}: ${done}`)
    const result = JSON.parse(report)
    const issues = result.checks.filter(c => !c.pass)
    if (issues.length) throw new Error(`${scenario}: ${JSON.stringify(issues)}`)
    check(result.mode === mode && result.pass > 0, `${scenario}: ${result.pass} checks`)
    if (mode === 'rewards') {
      // Use a populated profile so sidebars, badges and the travel card are present.
      for (const [width,height] of [[320,700],[667,375],[768,1024],[861,768],[1024,768],[1440,900],[1920,1080]]) {
        await send('Emulation.setDeviceMetricsOverride', {
          width,height,deviceScaleFactor:1,mobile:width <= 860,
        })
        const failures = await evaluate(`(async () => {
          const issues = []
          const $ = s => document.querySelector(s)
          const rect = el => el.getBoundingClientRect()
          for (const id of ['today','me','articles']) {
            $('.shell-tabs [data-tab="'+id+'"]').click()
            await new Promise(requestAnimationFrame)
            const page = $('.wrap')
            if (!page || Math.abs(rect(page).width-rect($('.shell-top')).width)>1 ||
                document.documentElement.scrollWidth>document.documentElement.clientWidth+1) issues.push(id+' frame')
            const pair = {today:['.today-plan','.today-extra',1120], me:['.me-summary','.me-awards',760],
              articles:['.lib-primary','.lib-extras',760]}[id]
            const a = $(pair[0]), b = $(pair[1])
            if (!a || !b || (rect(a).right <= rect(b).left) !== (innerWidth>=pair[2])) issues.push(id+' columns')
            if (id==='today' && innerWidth>=1120 && $('.today-word-body')?.clientWidth<150) issues.push('word squeezed')
            for (const el of document.querySelectorAll('.shell-inner,.today-card,.today-pick,.me-grid,.lib-feature,.lib-extras')) {
              if (el.scrollWidth>el.clientWidth+1) issues.push(el.className)
            }
          }
          const frame = rect($('.wrap'))
          const inset = parseFloat(getComputedStyle($('.wrap')).paddingLeft)
          const aligned = (selector, label = selector) => {
            const box = rect($(selector))
            if (Math.abs(box.left-frame.left-inset)>1 || Math.abs(box.right-frame.right+inset)>1 ||
                document.documentElement.scrollWidth>document.documentElement.clientWidth+1) issues.push([label,box.left,box.right,frame.left,inset,document.documentElement.scrollWidth])
          }
          const action = name => $('#app [data-act="'+name+'"]').click()
          action('lib-open')
          action('lib-text')
          for (let mode=0; mode<2; mode++) {
            aligned('.lib-head')
            if (innerWidth>=760) aligned('.lib-player')
            action('lib-panel')
          }
          action('lib-back')
          action('lib-back')
          $('.shell-tabs [data-tab="me"]').click()
          for (const name of ['week-report','me-progress','settings']) {
            action(name)
            await new Promise(requestAnimationFrame)
            aligned('.wrap .page-head',name)
            if (name==='settings') {
              const a = rect($('#me-goal')), b = rect($('#me-level'))
              if ((a.right<=b.left)!==(innerWidth>=1120)) issues.push('settings columns')
              for (const card of document.querySelectorAll('.profile-settings>.card')) {
                if (card.scrollWidth>card.clientWidth+1) issues.push('settings overflow')
              }
              action('shortcuts')
              if (!$('.shortcut-list') || !$('.modal').contains(document.activeElement)) issues.push('shortcut focus')
              $('.modal [data-modal="cancel"]').click()
            }
            action('back-me')
            // Native history traversal is asynchronous even for local files.
            for (let i=0;i<60 && !$('.me-summary');i++) await new Promise(requestAnimationFrame)
          }
          $('.shell-tabs [data-tab="games"]').click()
          $('[data-act="start-game"][data-game="memory"][data-variant="pic"]').click()
          aligned('.game-stage .stage-head')
          if (Math.abs(rect($('.focus-bar .focus-btn')).left-frame.left-inset)>1) issues.push('game exit')
          action('focus-close')
          return issues
        })().catch(error => [error.stack])`)
        check(failures?.length===0, `responsive layout at ${width}×${height}: ${JSON.stringify(failures)}`)
      }
      await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true})
    }
  }
}
if (release) {
  try {
    if (process.argv.includes('--reader')) {
      const {testReader} = await import('./test-reader.mjs')
      await testReader({ROOT,send,evaluate,sleep})
    } else if (process.argv.includes('--full-flow')) {
      await send('Page.navigate', { url: pathToFileURL(join(ROOT, 'tests/browser-flow.html')).href })
      let report
      for (let i = 0; i < 360; i++) {
        await sleep(500)
        report = await evaluate("document.querySelector('#smoke')?.textContent")
        if (report?.includes('TOTAL')) break
      }
      console.log(report?.split('\n').filter(line => /^(FAIL|TOTAL)/.test(line)).join('\n'))
      if (!/TOTAL [1-9]\d* passed, 0 failed/.test(report)) throw new Error('Full browser flow failed or timed out')
    } else await smoke()
    ws.close()
    cleanup(0)
  } catch (err) {
    console.error('FAIL release checks: ' + err.message)
    ws.close()
    cleanup(1)
  }
}

const CASES = [
  // Desktop is the reference geometry: square cards. The phone cases below
  // must measure the same ratio, not just a plausible one.
  { width: 1280, height: 900, long: false, desktop: true },
  // Just above the 640px breakpoint: still 4 columns, but the cards are only
  // 132px wide, so long lemmas must still fit inside the square face.
  { width: 641, height: 900, long: true, desktop: true, name: ' (4-column breakpoint)' },
  { width: 390, height: 844, long: false },
  { width: 390, height: 844, long: true },
  { width: 360, height: 740, long: true },
  { width: 320, height: 700, long: true },
]

let totalPass = 0, totalFail = 0, harnessFail = 0
const geometry = []
for (const c of CASES) {
  await send('Emulation.setDeviceMetricsOverride', {
    width: c.width, height: c.height, deviceScaleFactor: c.desktop ? 1 : 3,
    mobile: !c.desktop, screenWidth: c.width, screenHeight: c.height,
  })
  await evaluate('localStorage.clear(); sessionStorage.clear(); "cleared"')
  await send('Page.navigate', { url: `${PAGE}${c.long ? '?long=1' : ''}` })

  let ready = false
  for (let i = 0; i < 100; i++) {
    try {
      const txt = (await evaluate('document.getElementById("out")?.textContent ?? ""')) || ''
      if (txt.includes('WAITING_FOR_TAP')) { ready = true; break }
      if (txt.includes('FAIL ')) { console.log(txt); harnessFail++; break }
    } catch { /* navigation in progress */ }
    await sleep(150)
  }
  if (!ready) { console.log(`FAIL ${c.width}px: harness never reached the tap stage`); harnessFail++; continue }

  geometry.push(await evaluate('window.__geometry'))
  const target = await evaluate('window.__prepareTap()')
  await sleep(120)
  await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: target.x, y: target.y, id: 1 }] })
  await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  // Let the 420ms reveal animation settle before measuring the illustration.
  await sleep(620)
  const text = (await evaluate('window.__afterTap()')) || ''
  const pass = (text.match(/^PASS /gm) || []).length
  const fail = (text.match(/^FAIL /gm) || []).length
  totalPass += pass; totalFail += fail
  const label = c.name ?? (c.desktop ? ' (desktop reference)' : c.long ? ' (long Finnish lemmas)' : '')
  console.log(`\n── ${c.width} x ${c.height}px${label} : ${pass} passed, ${fail} failed ──`)
  console.log(text.split('\n').filter((l) => l.startsWith('FAIL') ||
    l.startsWith('PASS ratio: every face') || l.startsWith('PASS card: no label')).join('\n') || '(all assertions passed)')
}

/* Cross-viewport parity: the phone cards must be the desktop card scaled
   down, not a taller/portrait variant. Compare each phone face ratio with
   the desktop face ratio measured in the very same browser session. */
const desktop = geometry.find((g) => g && g.width === 1280 && !g.phone)
if (desktop) {
  for (const g of geometry.filter((x) => x && x.phone)) {
    const ref = desktop.faceRatios[0]
    const same = g.faceRatios.length === 4 && g.faceRatios.every((r) => Math.abs(r - ref) <= 0.02)
    if (same) totalPass++; else totalFail++
    console.log(`${same ? 'PASS' : 'FAIL'} parity: ${g.width}px phone ratio ${g.faceRatios.map((r) => r.toFixed(3)).join(', ')} matches desktop ${ref.toFixed(3)}`)
  }
} else {
  totalFail++
  console.log('FAIL parity: desktop reference geometry was never captured')
}

ws.close()
console.log(`\nMobile + ratio regression: ${totalPass} passed, ${totalFail + harnessFail} failed`)
cleanup(totalFail + harnessFail ? 1 : 0)
