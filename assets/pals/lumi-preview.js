/* Sisu Pals 0.8.0 | generated browser runtime | do not edit */
var e1;function a1(){let u=80;function g(){return u=u*16807%2147483647,u/2147483647}function j(t,r){return Array.from({length:t},(c,o)=>r(o)).join("")}let Q=t=>[0,1].map(r=>'<g transform="'+(r?"translate(340 0) scale(-1 1)":"")+'">'+t(r)+"</g>").join(""),n=(t,r,c=.36,o=.18,p=.85)=>'<radialGradient id="'+t+'" cx="'+c+'" cy="'+o+'" r="'+p+'">'+r.split(" ").map((b,f,l)=>'<stop offset="'+f/(l.length-1)+'" stop-color="#'+b+'"/>').join("")+"</radialGradient>",L=(t,r,c,o,p)=>'<ellipse cx="'+t+'" cy="'+r+'" rx="'+c+'" ry="'+o+'" fill="'+p+'"/>',P=()=>[-10,0,10].map(t=>L(t,t?2:1,9,12,"url(#brown)")).join(""),T="M0 8C-26-7-7-18 0-9 7-18 26-7 0 8";function w(t,r,c,o,p){let b=document.createElement("canvas");b.width=c*2,b.height=o*2;let f=b.getContext("2d");f.scale(2,2);for(let l=0;l<c*o*.32;l++){let G=g()*c,e=g()*o,a=p(t+G,r+e)+(g()-.5)*.48,i=3+g()**2*17;f.save(),f.translate(G,e),f.rotate(a),f.fillStyle=g()<.57?"#ffefd0":"#792908",f.globalAlpha=.016+g()*.078,f.beginPath(),f.moveTo(0,0),f.quadraticCurveTo(i*.45,-1.4,i,0),f.quadraticCurveTo(i*.42,.35,0,0),f.fill(),f.restore()}return`<image x="${t}" y="${r}" width="${c}" height="${o}" href="${b.toDataURL()}"/>`}return`<svg viewBox="0 0 400 400" aria-hidden="true">
<defs><radialGradient id="apple" cx=".32" cy=".22" r=".85"><stop stop-color="#ffae68"/><stop offset=".5" stop-color="#ff6441"/><stop offset="1" stop-color="#b42728"/></radialGradient>
${n("fur","ffbf75 ff8935 e56b21 9a3512",.39,.14,.9)}
${n("leg","ffbf69 ff8931 de591a 9f3715",.23,.34,.96)}
${n("cream","fffef2 ffe6c7 f7bd87 b66333",.4,.28,.84)}
${n("ear","ffbe83 f69559 9a411e 572118",.6,.9,.88)}
${n("inside","fff1cf ffcc95 e7864a 933e21",.63,.87,.83)}
${n("brown","bc6b39 864025 552418 3f1913",.35,.16,1)}
${n("iris","ee903e a34b15 501c09 220d08",.5,1,.85)}
${n("eye","ffffff fffdf2 f6cfa7 b96130",.48,.64,.66)}
${n("blush","ff896e ff996e ffdcb4",.5,.5,.51)}
${n("gold","fff8ae ffda56 f4951c bd5409",.28,.22,1)}
${Q(t=>`<linearGradient id="stocking${t}" gradientUnits="userSpaceOnUse" x1="130" y1="245"><stop stop-color="#e36c27"/><stop offset=".46" stop-color="#ff9037"/><stop offset=".76" stop-color="#a34c23"/><stop offset="1" stop-color="#542415"/></linearGradient>`)}
<pattern id="sleeve" width="96" height="128" patternUnits="userSpaceOnUse">
${w(0,0,96,128,()=>1.42)}
</pattern>
<radialGradient id="shade"><stop stop-color="#53321e" stop-opacity=".48"/><stop offset="1" stop-color="#522011" stop-opacity="0"/></radialGradient>
<clipPath id="socket"><path d="M-26 11C-44-27-1-47 19-23Q34-7 24 19Q-9 24-26 11"/></clipPath>
<path id="tailShape" d="M200 353C265 314 230 221 281 186L275 199Q330 143 383 181C335 174 407 286 356 334L360 321Q330 377 213 365Z"/>
<clipPath id="tailClip"><use href="#tailShape"/></clipPath>
<path id="skull" d="M19 140C66 166 56 57 170 61C283 57 274 164 321 140Q321 156 306 160Q319 166 331 159Q324 185 303 191L314 193Q304 206 279 210L285 214C221 245 119 245 55 214L61 210Q36 206 26 193L37 191Q16 185 9 159Q21 166 34 160Q19 156 19 140Z"/>
<clipPath id="faceClip"><use href="#skull"/></clipPath>
<path id="pin" d="M0-18Q2-18 8-7L20-5Q23-4 13 6L14 19Q14 21 0 14L-13 20Q-16 21-13 6L-21-3Q-22-6-8-7L-2-18Z"/>
</defs>
<ellipse id="shadow" fill="url(#shade)" cx="191" cy="374" rx="158" ry="16"/>
<g id="rig">
<g id="tail"><use href="#tailShape" fill="url(#leg)"/>
<g clip-path="url(#tailClip)">
<path d="M246 137H406V311Q377 260 348 256L353 274Q322 236 295 234L302 249Q269 216 248 268Z" fill="url(#cream)"/>
<path d="M251 247Q291 153 377 179Q310 170 251 247" fill="#fffde5" opacity=".72"/>
${w(210,150,180,225,(t,r)=>1.57+(r-230)*.009+(320-t)*.007)}
</g></g>
<g id="mantle">
<path fill="#203f5c" stroke="#e6a044" stroke-width="5" d="M170 157Q91 154 86 203Q94 245 48 316Q107 313 170 253Q233 313 292 316Q246 245 254 203Q249 154 170 157Z"/>
<path fill="none" stroke="#83d9c7" stroke-width="5" stroke-dasharray="7 6" d="M62 304Q103 277 116 209M278 304Q237 277 224 209"/>
</g>
<g id="haunches">${Q(()=>'<path fill="url(#leg)" d="M138 260C80 259 56 338 97 363Q111 373 148 366L159 299Z"/><path d="M120 267Q76 286 81 328Q89 291 120 267" fill="#ffd888"/><g transform="translate(111 359) scale(1.19 1.05)">'+L(0,0,20,13,"url(#brown)")+P()+"</g>")}</g>
<g id="torso">
<defs>
<path id="bodyShape" d="M170 149Q119 165 108 203L119 196Q95 217 101 251L112 238Q91 269 105 310Q113 364 170 366Q227 364 235 310Q249 269 228 238L239 251Q245 217 221 196L232 203Q221 165 170 149"/>
<clipPath id="bodyClip"><use href="#bodyShape"/></clipPath>
</defs>
<use href="#bodyShape" fill="url(#leg)"/>
<g clip-path="url(#bodyClip)">
<path fill="url(#cream)" d="M170 148Q133 180 117 222L130 213Q111 234 124 265L129 248Q131 279 150 296Q167 320 170 356Q173 320 190 296Q209 279 211 248L216 265Q229 234 210 213L223 222Q207 180 170 148"/>
${w(95,150,150,220,(t,r)=>1.57+(t-170)*Math.tanh((r-230)/30)*.015)}
<ellipse cx="170" cy="166" rx="110" ry="52" fill="url(#shade)"/>
</g>
<g id="winter">
<path fill="#367568" d="M114 174Q170 207 226 174L236 209Q231 219 212 221L214 267L180 255L191 224Q144 240 103 211Z"/>
<path fill="#67ab90" d="M104 188Q165 216 236 184Q244 197 227 206Q162 232 106 202Z"/>
</g>
<g id="brooch" transform="translate(170 213) scale(.75)"><use href="#pin" fill="#cd6515" transform="translate(0 3)"/><use href="#pin" fill="url(#gold)" stroke="#ffe590" stroke-width="1.6"/><path d="M0 0 -19-3 -7-5 0-16 1-1 13 16Z" fill="#fff9d2" opacity=".66"/></g></g>
<g id="arms">${Q(t=>'<g stroke="url(#stocking'+t+')"><path id="arm'+t+'" fill="none"  stroke-width="31" stroke-linecap="round"/><use href="#arm'+t+'" stroke="url(#sleeve)"/></g>')}</g>
<g id="head"><g transform="translate(170 8) scale(.755 .765) translate(-170 -10)">
${Q(t=>`<g id="ear${t}"><path d="M71 133C14 124 19 55 42 13Q57 -9 133 82L126 113Z" fill="url(#ear)"/>
<path d="M68 114Q23 93 49 24Q70 25 112 82Z" fill="url(#inside)"/>
<path d="M60 105Q36 82 44 59Q51 82 64 85Q42 60 51 37Q56 65 89 77Q68 63 68 49L103 82Z" fill="#ffe8ba" opacity=".73"/>
<clipPath id="earClip${t}"><path d="M71 133C14 124 19 55 42 13Q57 -9 133 82L126 113Z"/></clipPath>
<g clip-path="url(#earClip${t})">${w(19,5,118,130,(r,c)=>1.2+(c-60)*-.01)}</g></g>`)}
<use href="#skull" fill="url(#fur)"/>
<g clip-path="url(#faceClip)">
<path fill="url(#cream)" d="M15 172Q39 177 66 155C99 141 123 173 170 157C217 173 241 141 274 155Q301 177 325 172Q296 235 170 244Q44 235 15 172"/>
${w(8,47,324,200,(t,r)=>Math.atan2(r>156?36:90,(t-170)*(r>156?1.35:.9)))}
${Q(t=>`<g transform="translate(112 141)">
<g id="eye${t}">
<path fill="#763218" d="M-26 11C-54-26-3-60 22-25Q34-8 24 19Z"/>
<g clip-path="url(#socket)"><rect x="-40" y="-38" width="80" height="68" fill="url(#eye)"/>
<g id="gaze${t}"><ellipse cx="7" cy="0" rx="21" ry="28" fill="url(#iris)"/><ellipse cx="9" cy="-6" rx="15" ry="18" fill="#2c1009"/>
<circle cx="${t?12:3}" cy="-15" r="5" fill="white"/><circle cx="4" cy="6" r="1.6" fill="#fff4cd" opacity=".82"/></g>
</g></g>
<path id="happy${t}" fill="none" d="M-23 1Q-5-25 20 2" stroke-width="6" stroke="#4c2116" stroke-linecap="round" opacity="0"/>
<path id="brow${t}" fill="#813819" d="M-27-48Q-13-66 4-60Q13-53 2-54Q-12-55-27-48"/>
</g>`)}
${Q(t=>`<ellipse id="cheek${t}" cx="94" cy="180" rx="29" ry="22" fill="url(#blush)" opacity=".48"/>
<path d="M29 179Q53 199 93 201Q65 198 29 179" fill="#f5c084"/>`)}
</g>
<path fill="url(#fur)" d="M127 83Q144 49 181 45L161 57Q188 39 212 53Q188 52 178 60Q203 56 222 75L193 67Z"/>
<path d="M147 82Q160 57 195 51Q163 59 147 82" fill="#ffdb97"/>
<g id="diadem" fill="url(#gold)" stroke="#bf6418" stroke-width="2.5">
<path d="M113 70L105 31L145 48L170 13L195 48L235 31L227 70Q170 46 113 70"/>
<path d="M170 27L184 48L170 67L156 48Z" fill="#3ca887" stroke="#ffe68c"/>
</g>
<g id="yawnMouth">
<ellipse cx="170" cy="196" rx="13" ry="15" fill="#51201a"/>
<path d="M160 204Q170 194 180 204Q170 217 160 204" fill="#ed8880"/>
</g>
<g id="jaw"><path fill="#6e291a" d="M155 186Q170 220 185 186Z"/><path fill="#f57e79" d="M161 195Q169 190 178 195Q170 211 161 195"/></g>
<path id="smile" d="M151 183Q160 194 170 184Q180 194 189 183" stroke="#72321c" stroke-width="3" fill="none" stroke-linecap="round"/>
<path fill="url(#brown)" d="M157 171C156 164 184 164 183 171Q170 191 157 171"/>
<path d="M161 169Q169 167 176 169" stroke="#f9c4a1" stroke-width="2" fill="none" stroke-linecap="round"/>
</g></g>
<g id="snack"><path fill="url(#apple)" d="M0-22C-41-39-43 36-3 28Q0 26 4 28C42 36 41-40 0-22Z"/><path d="M0-17Q0-30-8-37" stroke="#733828" stroke-width="4"/><path fill="#548843" d="M0-23Q1-44 24-39Q18-23 0-23"/><ellipse cx="-16" cy="-12" rx="6" ry="4" fill="#ffd7ad"/></g>
${Q(t=>`<g id="paw${t}">${L(0,-3,19,17,"url(#brown)")}${P()}<g id="pads${t}" fill="#f0907c"><ellipse cy="-5" rx="9" ry="7"/><circle cx="-10" cy="5" r="3.6"/><circle cy="8" r="3.6"/><circle cx="10" cy="5" r="3.6"/></g></g>`)}
</g>
<g id="love">${[-1,0,1].map((t,r)=>'<path id="heart'+r+'" d="'+T+'" fill="#f1746c" stroke="#fff4dc" stroke-width="2"/>').join("")}</g>
<g id="reward" fill="#ffca32" stroke="#ad540f" stroke-width="3">
<use href="#pin" transform="translate(300 56) scale(1.55)"/>
<use href="#pin" transform="translate(350 104)"/>
</g></svg>`}var r1=`
:host{display:block;isolation:isolate}
svg{display:block;width:100%;height:100%;overflow:visible}
/* Keep a single head for both the dock and the full pose. Its eye line
   maps to the same 59% anchor as the 200-unit companion drawings. */
:host([peek]) #rig>:not(#head),:host([peek]) #shadow,
:host([peek]) #love,:host([peek]) #reward{display:none}
:host([peek]) #rig{transform:translate(200px,236px) scale(1.08) translate(-170px,-108px);animation:none!important}
:host([peek]) #head{transform:none}
@media(prefers-reduced-motion:no-preference){
 :host(:not([reaction]):not([paused])) #rig{animation:breathe 3s ease-in-out infinite}
 :host(:not([reaction]):not([paused])) #eye0,:host(:not([reaction]):not([paused])) #eye1{transform-origin:0 0;animation:blink 4.3s infinite}
 :host(:not([reaction]):not([paused])) #tail{transform-origin:240px 364px;animation:wag 3.5s ease-in-out infinite}
 @keyframes breathe{50%{translate:0 -3px}}
 @keyframes blink{0%,93%,100%{scale:1 1}96%{scale:1 .055}}
 @keyframes wag{50%{rotate:6deg}}
}`;function s1(u,g){let j=u.shadowRoot,Q=Array.from(j.querySelectorAll("image[data-item]"));j.innerHTML="<style>"+r1+"</style>"+(e1??=a1());let n=e=>j.getElementById(e),L=g===0,P=Q.some(e=>["tie","scarf","pot","garland"].includes(e.dataset.item)),T=Q.some(e=>["cap","bow","blossom","butterfly"].includes(e.dataset.item));n("winter").style.display=g===2&&!P?"":"none",n("mantle").style.display=g===3?"":"none",n("diadem").style.display=g===3&&!T?"":"none",n("brooch").style.display=P?"none":"";for(let e of Q){let a=e.dataset.item,i=["tie","scarf","pot","garland"].includes(a),[d,x,y]=i?[170,200,a==="tie"?110:165]:a==="cap"?[170,32,145]:[117,42,82];for(let[A,h]of Object.entries({x:d-y/2,y:x-y*.3,width:y,height:y*.6}))e.setAttribute(A,String(h));n(i?"torso":"head").append(e)}let w=(e,a,i)=>Math.max(a,Math.min(i,e)),t=e=>(e=w(e,0,1),e*e*(3-2*e)),r=(e,a,i,d,x)=>t((e-a)/(i-a))*(1-t((e-d)/(x-d))),c=(e,a,i)=>n(e).setAttribute(a,i),o=(e,a)=>c(e,"transform",a),p=(e,a)=>c(e,"opacity",a),b=matchMedia("(prefers-reduced-motion: reduce)"),f=0,l=0;function G(e,a,i){let d={play:"pet",correct:"pet",food:"feed",water:"pet",grow:"wave",streak:"wave",stars:"pet"}[e]||e,x=e==="sleep",y=a*2;function A(s,k,$,z,v,I){let B=a*16,E=151-16*v-32*I-9*k-(59+17*Math.sin(B))*$,F=364-(178+z)*k-(193+9*Math.cos(B))*$,X=122-15*v-16*I-23*k-33*$,t1=325-52*k-48*$;c("arm"+s,"d",`M126 ${245+90*v+56*I} Q${X} ${t1+35*v+22*I+25*(k+$)} ${E} ${F}`),c("stocking"+s,"x2",E),c("stocking"+s,"y2",F),o("paw"+s,`translate(${E} ${F}) rotate(${k*60+$*(170+Math.sin(B)*16)})`),p("pads"+s,$)}let h=d==="pet"?r(a,0,.18,.68,1):0,m=d==="wave"?r(a,0,.22,.75,1):0,S=d==="feed",C=S?r(a,.03,.3,.59,.81):0,U=S&&!i?r(a,.28,.32,.57,.65)*(.5-.5*Math.cos((a-.28)*Math.PI*18)):0,K=S?r(a,.57,.68,.89,1):0,M=d==="yawn"?r(a,.12,.42,.62,.91):0,Z=d==="stretch"?r(a,.03,.38,.59,.95):0,q=d==="curious"?r(a,.05,.27,.63,.97):0,O=Math.max(h,K,Z*.97,M),H=Math.max(O,l),V=i?0:Math.sin(y*2.3),Y=q*13;o("mantle",`translate(170 364) scale(1 ${1-l*.7-Z*.36}) translate(-170 -364)`);let _=(4+1.6*V+Y-13*h+7*m+2*C-8*M)*(1-l)-6*l,R=i?0:1.8*Math.sin(y*(x?1.5:2.5)),D=d==="land"&&!i?Math.sin(a*Math.PI*2)*Math.exp(-3*a)*.14:0,J=i?0:e==="grow"||e==="stars"||e==="streak"?r(a,0,.32,.34,.75)*32:0;o("rig",`translate(170 ${374-J}) scale(${(L?.86:1)*(1+D*.5)} ${(L?.78:1)*(1-D)}) translate(-170 -374)`);let N=a*10,W=(i?0:Math.sin(N)*(4+4*m)-2)*(1-l);o("tail",`translate(240 364) rotate(${W+l*11-Z*6}) scale(1 ${1-l*.48}) translate(-240 -364)`),o("haunches",`translate(170 370) scale(${1+.21*l} ${1-.26*l}) translate(-170 -370)`),o("torso",`translate(170 ${366+R}) scale(${1+.22*l} ${1-.68*l-.37*Z}) translate(-170 -366)`),o("head",`translate(${-10*l} ${R+U*5+h*5+174*l+96*Z-9*M+4*q}) rotate(${_} 170 131)`);for(let s=0;s<2;s++){let k=t(H/.65),$=t((k-.68)/.32),z=Math.max(.035,1-k),v=i||x?0:r((y+s*.4)%5,0,.16,.2,.45)*9;o("ear"+s,`rotate(${v-(L?24:0)-12*h-24*l-14*M+q*(s?7:-8)} 91 102)`),o("eye"+s,`scale(1 ${z})`),p("eye"+s,1-$),p("happy"+s,$),o("happy"+s,`scale(1 ${l>.05||M?-1:H>.2?1:-.3})`),o("gaze"+s,`translate(${C*4} ${C*6})`),o("brow"+s,`translate(0 ${-m*5-3*C+h*4+l*8-q*6})`),p("cheek"+s,.48+h*.48),A(s,C,s?0:m,U*4,l,Z)}if(p("smile",1-M),p("yawnMouth",M),o("yawnMouth",`translate(0 182) scale(${.65+.35*M} ${M}) translate(0 -182)`),o("jaw",`translate(0 186) scale(1 ${.01+m*.65+U*.95+C*.25}) translate(0 -186)`),p("snack",S&&a<.66?1:0),S){let s=t(a/.25)*(1-t((a-.36)/.29));o("snack",`translate(170 ${309-142*C-U*5}) scale(${s})`)}p("love",e==="streak"?m:e==="play"?h:0),p("reward",e==="grow"||e==="stars"?r(a,0,.17,.71,1):0);for(let s=0;s<3;s++)o("heart"+s,`translate(${60+s*105} ${(s===1?23:68)-O*16}) scale(${.85*(e==="streak"?m:O)})`)}u.paintLumi=()=>{cancelAnimationFrame(f);let e=u.getAttribute("reaction")||"",a=performance.now(),i=l,d=e==="sleep"?1:0,x=e==="correct"?750:e==="sleep"?900:e?1250:350;function y(A){if(!u.isConnected||u.hasAttribute("paused"))return;let h=b.matches,m=h?1:w((A-a)/x,0,1);l=i+(d-i)*t(m/(d?1:.28)),G(e,h&&e?.45:m,h),m<1&&(e||i!==d)&&(f=requestAnimationFrame(y))}y(a)},u.paintLumi(),u.dataset.lumi="ready"}export{s1 as mount};
