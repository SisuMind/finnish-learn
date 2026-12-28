// Each shadow tree scopes its own gradient and animation names. Only build
// the selected stage, so the other 31 drawings never instantiate DOM nodes.
;(function (FI) {
  const sdk=window.SisuPals
  const styles=`
  :host{display:inline-block;isolation:isolate}
  svg{width:100%;height:100%;overflow:visible;display:block}
  .face-closed,.face-mouth,.face-rest{display:none}
  :host([reaction=play]) .blink,:host([reaction=grow]) .blink,:host([reaction=sleep]) .blink{display:none}
  :host([reaction=play]) .face-closed,:host([reaction=grow]) .face-closed,:host([reaction=sleep]) .face-rest{display:inline}
  :host([reaction=food]) .face-mouth,:host([reaction=water]) .face-mouth,:host([reaction=yawn]) .face-mouth{display:inline}
  .gaze{transform:translateX(var(--gaze,0px))}
  .pop{opacity:0;stroke:none;font:700 27px system-ui;fill:#e85377}
  :host([reaction=grow]) .pop{fill:#ffbd35}
  @media(prefers-reduced-motion:no-preference){
    .body{transform-origin:100px 184px;animation:breathe 4s ease-in-out infinite}
    .blink{transform-origin:0 0;animation:blink 5.3s infinite}
    .ear{transform-origin:65px -22px;animation:ear 7s infinite}
    .tail{transform-origin:137px 158px;animation:wag 4s infinite}
    .sprout{transform-origin:100px 140px;animation:sway 5s ease-in-out infinite}
    .bloom{transform-origin:100px 70px;animation:turn 9s infinite}
    .face-mouth{transform-origin:0 14px;animation:chew .25s ease-in-out 4}
    .gaze{transition:transform .12s}
    .head{transform-origin:100px 130px}
    :host([reaction=curious]) .head{animation:tilt 1.15s}
    :host([reaction=play]) .head{animation:nod .38s 2}
    :host([reaction=water]) .body,:host([reaction=food]) .body{animation:nod .32s 3}
    :host([reaction=wave]) .paw{transform-origin:61px 140px;animation:wave .45s 3}
    :host([reaction=wave]) .sprout{animation:sway .48s 3}
    :host([reaction=play]) .pop,:host([reaction=grow]) .pop{animation:love 1s ease-out both}
    :host([reaction=grow]) .body{animation:jump .9s cubic-bezier(.35,0,.4,1)}
    :host([reaction=sleep]) .body{animation-duration:6s}
    :host([reaction=sleep]) .tail,:host([reaction=sleep]) .ear{animation:none}
    :host([reaction=land]) .body{animation:land .38s ease-out}
    :host([reaction=yawn]) .face-mouth{animation:chew 1.3s}
    :host([paused]) *{animation-play-state:paused!important}
    @keyframes breathe{50%{transform:scale(.993,1.025)}}
    @keyframes blink{0%,42%,48%,92%,98%,100%{transform:scaleY(1)}45%,95%{transform:scaleY(.07)}}
    @keyframes ear{38%,60%{transform:rotate(0)}47%{transform:rotate(-8deg)}54%{transform:rotate(3deg)}}
    @keyframes wag{32%,65%{transform:rotate(0)}42%,57%{transform:rotate(9deg)}50%{transform:rotate(-8deg)}}
    @keyframes sway{25%{transform:rotate(-4deg)}75%{transform:rotate(4deg)}}
    @keyframes turn{50%{transform:rotate(12deg)}}
    @keyframes tilt{45%,68%{transform:rotate(-9deg)}}
    @keyframes nod{45%{transform:scale(1.04,.93)}}
    @keyframes wave{35%,65%{transform:rotate(124deg) translateY(6px)}}
    @keyframes chew{0%,100%{transform:scaleY(.08)}55%{transform:scaleY(1.1)}}
    @keyframes love{0%{opacity:0;transform:translateY(20px)}20%,60%{opacity:1}100%{opacity:0;transform:translateY(-16px)}}
    @keyframes jump{20%{transform:scale(1.1,.88)}48%{transform:translateY(-18px) rotate(9deg)}75%{transform:scale(1.05,.94)}}
    @keyframes land{32%{transform:scale(1.1,.85)}66%{transform:scale(.97,1.04)}}
  }`
  const timers=new WeakMap()
  function pose(el,kind) {
    if (!el) return
    clearTimeout(timers.get(el))
    el.removeAttribute('reaction')
    el.setAttribute('reaction',kind)
    const pop=el.shadowRoot?.querySelector('.pop')
    if (pop) pop.textContent=kind==='grow'?'★':'♥'
    if (kind!=='sleep') timers.set(el,setTimeout(()=>el.removeAttribute('reaction'),1350))
  }
  function draw(parent,pal) {
    const id=pal.species, level=pal.level
    if (!sdk.species.includes(id) || ![0,1,2,3].includes(level)) return
    const el=document.createElement('span')
    el.className='pal-figure'
    el.setAttribute('aria-hidden','true')
    const root=el.attachShadow({mode:'open'})
    // Geometry comes exclusively from the bundled artwork. Names, labels
    // and any other free-form profile data must stay out of SVG markup.
    root.innerHTML='<style>'+styles+'</style><svg viewBox="0 0 200 200" stroke="#3d3148" stroke-linecap="round" stroke-linejoin="round">'+
      '<defs><linearGradient id="coat" x1="0" x2=".25" y1="0" y2="1"><stop stop-color="#fff"/><stop offset=".55"/><stop offset="1"/></linearGradient></defs>'+
      '<ellipse cx="100" cy="185" rx="58" ry="8" fill="#18334f22" stroke="none"/>'+
      '<g class="body"><g class="fur">'+FI.palShape(id,level)+'</g></g><text class="pop" x="152" y="49">♥</text></svg>'
    const svg=root.querySelector('svg')
    const fur=root.querySelector('.fur')
    if (pal.coat==='berry' || pal.coat==='aurora') fur.style.filter=pal.coat==='berry'?'hue-rotate(-55deg) saturate(1.35)':'hue-rotate(135deg) saturate(1.24)'
    const base={rabbit:'#fff8ed',cat:'#bca3ed',dog:'#e6a665',squirrel:'#e88854',fox:'#ff9148',pine:'#50c899',cactus:'#88ddb0',sunflower:'#ffb557'}[id]
    const stops=root.querySelectorAll('stop')
    stops[0].setAttribute('stop-color',sdk.isPlant(id)?'#e2ffc3':'#fff2d0')
    stops[1].setAttribute('stop-color',base)
    stops[2].setAttribute('stop-color',base)
    stops[2].style.stopColor='color-mix(in srgb,'+base+' 82%,#783768)'
    for (const part of fur.querySelectorAll('[fill="'+base+'"]')) part.setAttribute('fill','url(#coat)')
    const eyes=fur.querySelector('.blink')
    eyes.innerHTML='<g class="gaze">'+eyes.innerHTML+'</g>'
    eyes.insertAdjacentHTML('afterend','<path class="face-closed" fill="none" stroke-width="4" d="M-28 1q7-11 14 0M14 1q7-11 14 0"/><path class="face-rest" fill="none" stroke-width="3" d="M-28 0q7 7 14 0M14 0q7 7 14 0"/><ellipse class="face-mouth" cx="0" cy="14" rx="6" ry="5" fill="#e67381" stroke-width="2"/>')
    const head=fur.querySelector('.ear')?.parentElement?.parentElement
    // The head's existing transform places it at its stage-specific height.
    // Rotate a separate wrapper so the original placement is never lost.
    const group=()=>document.createElementNS(svg.namespaceURI,'g')
    const skull=group()
    skull.classList.add('head')
    if (head) {
      fur.append(skull)
      skull.append(head)
      for (const paw of fur.querySelectorAll('ellipse[cx="61"][cy="149"]')) paw.classList.add('paw')
    }
    // Match the anchors of the shared wardrobe. Head accessories follow
    // the same pivot; the scarf stays anchored to the torso.
    for (const key of pal.outfit || []) {
      if (!sdk.accessoryIds.includes(key)) continue
      const part=sdk.accessories[key]
      const [x,y,w]=part.plant
        ? part.slot===1?[100,162,94]:[id==='cactus'?78:68,[87,69,55,43][level],46]
        : part.slot===1?[100,[159,154,147,143][level],key==='tie'?49:84]
        : key==='cap'?[100,[79,66,52,43][level],78]:[67,[94,82,69,62][level],49]
      const image=document.createElementNS(svg.namespaceURI,'image')
      for (const [k,v] of Object.entries({x:x-w/2,y:y-w*.3,width:w,height:w*.6,href:'assets/pals/wear-'+key+'.svg'})) image.setAttribute(k,v)
      ;(head && part.slot===0 ? skull : root.querySelector('.body')).append(image)
    }
    parent.append(el)
    return el
  }
  let last=-Infinity
  function react(el,kind,{prefs}) {
    pose(el,kind)
    if (!prefs.sound || document.hidden || performance.now()-last<500 ||
        FI.voiceActive?.() || document.querySelector('[data-voice]') || window.speechSynthesis?.speaking) return
    last=performance.now()
    const species=FI.Pals.current()?.species
    const cue=kind==='play' ? (sdk.isPlant(species)?'leaf':species) : kind
    FI.Sfx?.play('pal-'+cue)
  }
  function setup(body,{tr,button,prefs,save},react) {
    const header=body.querySelector('.pal-head')
    const sound=button(header,'',()=>{prefs.sound=!prefs.sound; save();update();if(prefs.sound) react('play')})
    function update() {
      const enabled=prefs.sound && FI.Sfx?.isEnabled()
      sound.innerHTML=FI.icon('volume')
      sound.classList.toggle('muted',!enabled)
      sound.setAttribute('aria-pressed',String(!!enabled))
      sound.disabled=!FI.Sfx?.isEnabled()
      sound.title=sound.disabled?tr('请先开启全局音效','Enable sound effects in Settings'):tr('伙伴音效','Companion sounds')
      sound.setAttribute('aria-label',sound.title)
    }
    sound.classList.add('pal-sound')
    update()
    pose(body.querySelector('.pal-figure'),'curious')
  }
  FI.PalEffects={draw,react,pose,setup}
})(window.FI)
