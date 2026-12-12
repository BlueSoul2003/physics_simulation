// Wiring and navigation are a view of the circuit. The host owns every edit.
let patchCount = 0
const NS = 'http://www.w3.org/2000/svg'
const clamp = (v,a,b) => Math.max(a,Math.min(b,v))
const H = 66, W = 85
const colors = ['#ffa95e','#53e3c6','#83c8ff','#c3abff','#f8ce68']
const css = `
.fp-bay{position:absolute;inset:0;overflow:hidden;isolation:isolate;background:radial-gradient(ellipse at 46% 52%,#183041 0%,#101e2a 70%,#0c1721);--fp-mono:var(--mono,ui-monospace,monospace)}
.fp-bay svg.fp-board{width:100%;height:100%;display:block;touch-action:none;user-select:none;-webkit-user-select:none;cursor:grab;outline:none}
.fp-bay .fp-board:focus-visible{box-shadow:inset 0 0 0 2px #65dfcd}
.fp-bay text{pointer-events:none;user-select:none;dominant-baseline:middle}
.fp-bay .fp-mono{font-family:var(--fp-mono);font-variant-numeric:tabular-nums}
.fp-bay .fp-board g[role]{outline:none;cursor:pointer}
.fp-bay .fp-board g[data-node]{cursor:move}
.fp-bay .fp-board g[data-port]{cursor:crosshair}
.fp-bay .fp-case{stroke:#526b7e;stroke-width:1.6}
.fp-bay .fp-tile:hover .fp-case{stroke:#92b4c7}
.fp-bay .fp-active .fp-case,.fp-bay .fp-tile>g:focus-visible .fp-case{stroke:#60e4ca;stroke-width:2.8}
.fp-bay .fp-active .fp-halo{opacity:1}
.fp-bay .fp-halo{opacity:0;stroke:#5ce8cd30;stroke-width:10;fill:none}
.fp-bay .fp-pin .fp-rim{stroke:#a6bbca;fill:#0c1822;stroke-width:2}
.fp-bay .fp-pin.fp-linked .fp-rim{stroke:currentColor;fill:#102230}
.fp-bay .fp-pin .fp-ring{opacity:0;stroke:currentColor;stroke-width:2;stroke-dasharray:4 4}
.fp-bay .fp-pin.fp-match .fp-ring{opacity:.9}
.fp-bay .fp-pin:is(:hover,:focus-visible,.fp-target,.fp-pending) .fp-ring{opacity:1;stroke:#fff;stroke-width:2.5;stroke-dasharray:none}
.fp-bay .fp-pin:is(:hover,:focus-visible,.fp-target,.fp-pending) .fp-rim{fill:currentColor;stroke:white}
.fp-bay .fp-pin:is(:hover,:focus-visible,.fp-target,.fp-pending) .fp-core{fill:#0e1925}
.fp-bay .fp-wire .fp-flow{display:none}
.fp-bay.fp-live .fp-wire.fp-hot .fp-flow{display:block;animation:fpTravel 1.4s linear infinite}
@keyframes fpTravel {to{stroke-dashoffset:-64}}
.fp-bay .fp-wire .fp-x,.fp-bay .fp-wire:is(:hover,:focus-visible) .fp-direction{display:none}
.fp-bay .fp-wire:is(:hover,:focus-visible) .fp-x{display:block}
.fp-bay .fp-wire:is(:hover,:focus-visible) .fp-sheath{stroke:#ff836e}
.fp-bay .fp-board.fp-dragging{cursor:grabbing}
.fp-bay .fp-board.fp-dragging *{cursor:grabbing}
.fp-bay .fp-empty{position:absolute;inset:50px 15px 35px;display:grid;justify-items:center;align-content:center;gap:10px;color:#bdced9;text-align:center}
.fp-bay .fp-empty[hidden]{display:none}
.fp-bay .fp-empty strong{font-size:18px;color:#f3fbff}
@media(prefers-reduced-motion:reduce){.fp-bay.fp-live .fp-wire.fp-hot .fp-flow{display:none}}
`

function svg(tag,attrs={},parent) {
  const el=document.createElementNS(NS,tag)
  for(const [k,v] of Object.entries(attrs)) el.setAttribute(k,v)
  if(parent)parent.append(el)
  return el
}
const put=(el,value)=>{if(el.textContent!==value)el.textContent=value}
const shift=(x,y)=>'translate('+x+' '+y+')'
const setPos=(el,x,y)=>el.setAttribute('transform',shift(x,y))
const number=id=>String(id).replace(/^n/,'').padStart(2,'0')
const shortName={
  source:'Generator',vna:'VNA',sa:'Spectrum',meter:'Power meter',
  filter:'Low-pass',pad:'Fixed pad',amp:'LNA',splitter:'Splitter',coupler:'Coupler',
  line:'Line',load:'Load',antenna:'Dipole',resonator:'Resonator',
  mixer:'Mixer',cable:'Coax',gain:'Amplifier',loss:'Attenuator',
  lpf:'Low-pass',hpf:'High-pass',bpf:'Band-pass',custom:'S2P'
}
const rounded=v=>Number.isFinite(+v)?String(+Number(v).toFixed(2)):'—'
const mhz=v=>+v>=1000?rounded(+v/1000)+' GHz':rounded(v)+' MHz'
const tool=(el,label)=>{
  el.setAttribute('aria-label',label)
  let title=el.querySelector(':scope > title')
  if(!title)title=svg('title',{},el)
  put(title,label)
}

function instrument(type,s,node,level) {
  const c=type==='source'?'#ffb76f':type==='vna'?'#57e6c8':'#82caff'
  const path=(d,col=c,w=2.6)=>'<path d="'+d+'" stroke="'+col+'" stroke-width="'+w+'"/>'
  const ring=(x,y,r,col=c)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" stroke="'+col+'" stroke-width="2.4"/>'
  const p=node.params||{}, a=rounded
  const screen='<rect x="-49" y="-27" width="98" height="54" rx="6" fill="#071923" stroke="#425b70"/>'+
    path('M-32 -24V24M-16 -24V24M0 -24V24M16 -24V24M32 -24V24 M-46 -12H46M-46 0H46M-46 12H46','#223d4d',1)
  let picture='',caption=''
  switch(type){
    case 'sa':case 'vna': {
      const measure=(node.id===s.receiver?s.measurement:s.monitors?.[node.id])||{}
      const trace=(measure.series||[]).find(d=>d.key===s.metric)||measure.series?.[0]
      const data=trace?.points||[]
      const pts=(data||[]).filter(p=>Number.isFinite(p.x)&&Number.isFinite(p.y))
      const ys=pts.map(p=>p.y)
      let d=''
      if(pts.length>1){
        const y0=Math.min(...ys),y1=Math.max(...ys),x0=pts[0].x,dx=pts.at(-1).x-x0||1
        let prev=null
        for(const p of data) {
          if(!Number.isFinite(p.y)||!Number.isFinite(p.x)){prev=null;continue}
          const pen=prev!==null&&!(trace.key==='phase'&&Math.abs(p.y-prev)>180)
          d+=(pen?'L':'M')+(-45+90*(p.x-x0)/dx).toFixed(1)+' '+(-40*(p.y-(y1+y0)/2)/Math.max(.1,y1-y0)).toFixed(1)
          prev=p.y
        }
        const x=node.id===s.receiver&&Number.isFinite(s.marker)?-45+90*(s.marker-x0)/dx:Infinity
        picture=screen+path(d,c,2.1)+(Math.abs(x)<=45?path('M'+x+' -23v46','#ffbc77',1.4):'')
      }else{
        picture=screen+path('M-37 0H-23M-7 0H7M23 0H37','#607e91',2)
      }
      return {picture,caption}
    }
    case 'source':
      picture=path('M-44 0H44','#587488',1.4)+path('M-44 0C-35 -25 -31 -25 -22 0S-9 25 0 0S13 -25 22 0S35 25 44 0')
      if(+p.second) picture+=path('M-44 0q6 -22 11 0t11 0t11 0t11 0t11 0t11 0t11 0t11 0','#8acdff',1.4)
      caption=mhz(p.freq)
      break
    case 'meter': {
      const power=Number.parseFloat((level||'').replace('−','-'))
      const radians=2.8-clamp((power+80)/110,0,1)*2.45
      picture=path('M-37 13A39 39 0 0 1 37 13','#547186',5)+path('M21 -8Q30 -2 37 13','#ffa45b',5)
      if(Number.isFinite(power))picture+=path('M0 17L'+(29*Math.cos(radians)).toFixed(2)+' '+(17-29*Math.sin(radians)).toFixed(2),'#62e1ce',3)
      picture+=ring(0,17,3)
      break
    }
    case 'amp':case 'gain':
      picture=path('M-43 0H-23V-22L24 0L-23 22V0M24 0H43')+
        path('M-13 0H0M-6.5 -6.5V6.5','#a9e6ff',2)
      caption=type==='gain'?'+'+a(p.gain)+' dB':'LNA · 15 V'
      break
    case 'splitter':
      picture=path('M-42 0H-13L13 -17H43M-13 0L13 17H43')+ring(-13,0,3)
      caption='1 → 2'
      break
    case 'coupler':
      picture=path('M-45 0H-34L-25 -10H44M33 -16L42 -10L33 -4')+
        path('M-24 9H44M33 3L42 9L33 15','#58e5c8')+
        path('M-16 -5V4M-5 -5V4M6 -5V4M17 -5V4','#8cabc2',1.5)
      caption='B −'+a(p.coupling??10)+' dB'
      break
    case 'mixer':
      picture=path('M-43 -16H-30L-18 -5M-43 16H-30L-18 5M19 0H43M-12 -12L12 12M-12 12L12 -12')+ring(0,0,18)
      caption=s.wires.some(w=>w.to===node.id+':lo')?'EXT LO':'LO '+a(p.lo)
      break
    case 'pad':case 'loss':
      picture=path('M-44 0H-26M26 0H44M-26 -18H26V18H-26ZM-13 0H13M-20 23L20 -23M9 -23H20V-12')
      caption=type==='pad'?'−'+a(10+(+p.extra||0))+' dB':'−'+a(p.loss)+' dB'
      break
    case 'line':case 'cable':
      picture=path('M-43 0H43M-31 -13H31M-31 13H31')+
        '<ellipse cx="-31" rx="6" ry="13" stroke="'+c+'" stroke-width="2.5"/><ellipse cx="31" rx="6" ry="13" stroke="'+c+'" stroke-width="2.5"/>'
      caption=type==='line'?a(p.length)+' mm':a(p.meters)+' m'
      break
    case 'load':
      picture=path('M-40 0H-28L-23 -12L-13 12L-3 -12L7 12L17 -12L22 0H34V9M25 9H43M29 14H39M32 19H36')
      caption=a(p.r)+' Ω'
      break
    case 'antenna':
      picture=path('M-6 22V4L-23 -15M-6 4L11 -15M-6 4V-15')+
        path('M15 -1Q23 5 15 11M22 -9Q39 5 22 19','#5cdac9',2.5)
      caption=a(p.length)+' mm'
      break
    case 'resonator':
      picture=path('M-43 0H-35a7 10 0 0 1 14 0a7 10 0 0 1 14 0a7 10 0 0 1 14 0H16M16 -14V14M25 -14V14M25 0H43')
      caption=mhz(p.f0)
      break
    case 'custom':
      picture=path('M-17 -20H6L17 -9V20H-17ZM5 -19V-8H16M-10 9L-2 0L3 4L11 -4')
      caption='S2P'
      break
    default:{
      const hp=type==='hpf'||type==='hp',bp=type==='bpf'||type==='bp'
      picture=path('M-40 -18V18H41','#5c7d91',1.7)+path(hp?'M-33 12H-18Q-9 12 -4 0T10 -13H39':
        bp?'M-33 12Q-18 12 -12 -1T1 -14Q9 -14 15 0T37 12':'M-33 -13H-9Q0 -13 6 0T23 12H38')
      caption=type==='filter'?'SLP-450+':mhz(p.cutoff??p.center)
    }
  }
  return {picture,caption}
}

// Prefer a slack cubic. If devices obstruct it, route through an open lane.
function route(a,b,boxes) {
  const dx=b.x-a.x,dy=b.y-a.y
  const h=clamp(dx*.45,26,155)
  const hits=(x,y)=>boxes.some(n=>n.x+W>a.x&&n.x-W<b.x&&
    Math.abs(n.x-x)<W+7&&Math.abs(n.y-y)<H+8)
  if(dx>25){
    let clear=true
    for(let i=1;i<28;i++){
      const t=i/28, u=1-t
      if(hits(a.x+dx*t*t*(3-2*t)+3*h*t*u*(u-t),a.y+dy*t*t*(3-2*t))){clear=false;break}
    }
    if(clear)return 'M'+a.x+' '+a.y+' c'+h+' 0 '+(dx-h)+' '+dy+' '+dx+' '+dy
  }
  const x=a.x+36,z=b.x-36
  const crossed=boxes.filter(n=>n.x+W+12>=Math.min(x,z)&&n.x-W-12<=Math.max(x,z))
  const lanes=[(a.y+b.y)/2,...crossed.flatMap(n=>[n.y-H-40,n.y+H+40])]
  const cost=y=>Math.abs(y-a.y)+Math.abs(y-b.y)+crossed.filter(n=>Math.abs(y-n.y)<H+18).length*3000
  const y=lanes.sort((u,v)=>cost(u)-cost(v))[0]
  const points=[[a.x,a.y],[x,a.y],[x,y],[z,y],[z,b.y],[b.x,b.y]]
  let d='M'+points[0].join(' ')
  for(let i=1;i<points.length-1;i++){
    const [u,v]=points[i]
    const steer=([xx,yy])=>[u+clamp((xx-u)/2,-17,17),v+clamp((yy-v)/2,-17,17)].join(' ')
    d+=' L'+steer(points[i-1])+' Q'+u+' '+v+' '+steer(points[i+1])
  }
  return d+' L'+points.at(-1).join(' ')
}

export function createPatch(host,callbacks){
  const id='freePatch'+(++patchCount)
  const root=document.createElement('div')
  root.className='fp-bay'
  root.innerHTML=`<style>${css}</style>
    <svg class="fp-board" tabindex="0" role="group" xmlns="${NS}">
      <defs>
        <pattern id="${id}mat" patternUnits="userSpaceOnUse" width="40" height="40">
          <path d="M40 0H0V40" stroke="#a1d1e2" stroke-opacity=".095" stroke-width="1.4" fill="none"/>
          <circle r="1.7" cx="0" cy="0" fill="#8db3ca" opacity=".45"/>
        </pattern>
        <linearGradient id="${id}case" x1="0" y1="0" x2="0.16" y2="1">
          <stop stop-color="#2c4355"/><stop offset=".3" stop-color="#203546"/><stop offset="1" stop-color="#192b3b"/>
        </linearGradient>
      </defs>
      <g class="fp-world">
        <rect x="-6000" y="-6000" width="13200" height="12680" fill="url(#${id}mat)"/>
        <g class="fp-links"></g><g class="fp-items"></g>
        <path class="fp-ghost" fill="none" stroke="#fecc82" stroke-width="4" stroke-dasharray="9 7" pointer-events="none"/>
      </g>
    </svg>
    <div class="fp-empty" hidden><strong></strong><button type="button" class="primary"></button></div>`
  host.append(root)
  const q=name=>root.querySelector('.fp-'+name)
  const board=q('board'),world=q('world'),items=q('items'),links=q('links'),ghost=q('ghost'),empty=q('empty')
  empty.querySelector('button').onclick=()=>callbacks.add?.()
  const tiles=new Map(),wires=new Map(),pins=new Map(),pointers=new Map()
  let s=null,k=1,tx=0,ty=0,drag=null,pinch=null,preview=null,disposed=false
  let oldWidth=0,oldHeight=0,rowScale=1
  const t=(a,b)=>s?.zh?b:a
  const apply=()=>{
    world.setAttribute('transform',shift(tx,ty)+' scale('+k+')')
    const size=clamp(18/k,15,27)
    for(const p of pins.values())p.hit.setAttribute('r',p.tight?Math.min(size,17):size)
  }
  function reset(){
    if(disposed||!s)return
    const w=root.clientWidth,h=root.clientHeight
    if(!w||!h)return
    // A shallow panel can waste most of its width on widely spaced branches.
    // Pack just the empty space between rows. Tiles and jacks stay undistorted.
    // Keep the projection fixed during dragging, and invert it when editing.
    const ys=s.nodes.map(n=>n.y),xs=s.nodes.map(n=>n.x)
    const span=Math.max(...ys)-Math.min(...ys)
    let compact=1
    if(span>0){
      const ideal=Math.min(1.38,(w-18)/(Math.max(...xs)-Math.min(...xs)+2*W+35))
      let limit=.53
      for(const a of s.nodes)for(const b of s.nodes){
        if(a.y>b.y&&Math.abs(a.x-b.x)<2*W+35)limit=Math.max(limit,(2*H+28)/(a.y-b.y))
      }
      compact=clamp(((h-83)/ideal-2*H-16)/span,Math.min(1,limit),1)
    }
    if(compact!==rowScale){rowScale=compact;layout()}
    const box=s.nodes.length?items.getBBox():{x:0,y:0,width:1200,height:680}
    const wb=wires.size?links.getBBox():box
    const l=Math.min(box.x,wb.x),r=Math.max(box.x+box.width,wb.x+wb.width)
    const top=Math.min(box.y,wb.y),bottom=Math.max(box.y+box.height,wb.y+wb.height)
    k=clamp(Math.min((w-18)/(r-l+20),(h-83)/(bottom-top+12)),.12,1.38)
    tx=(w-(r+l)*k)/2;ty=(h+16-(bottom+top)*k)/2
    apply()
  }
  function zoom(factor,x=root.clientWidth/2,y=root.clientHeight/2){
    const z=clamp(k*factor,.12,3)
    tx=x-(x-tx)*z/k;ty=y-(y-ty)*z/k;k=z
    apply()
  }
  const makeTile=node=>{
    const el=svg('g',{class:'fp-tile','data-node':node.id},items)
    const face=svg('g',{role:'button',tabindex:0},el)
    face.innerHTML=`
      <rect x="-85" y="-60" width="170" height="132" rx="15" fill="#020e19" opacity=".76"/>
      <rect x="-85" y="-66" width="170" height="132" rx="14" class="fp-halo"/>
      <rect x="-85" y="-66" width="170" height="132" rx="14" class="fp-case" fill="url(#${id}case)"/>
      <path d="M-83 -34H83M-83 33H83" stroke="#63859d" stroke-opacity=".35"/>
      <rect x="-76" y="-60" width="25" height="19" rx="5" fill="#0c1c2a"/>
      <text class="fp-mono fp-num" x="-63.5" y="-49.5" fill="#a7c0d4" font-size="13" text-anchor="middle"/>
      <text class="fp-label" x="-44" y="-49" font-weight="620" font-size="16" fill="#f4f9ff"/>
      <circle class="fp-led" cx="72" cy="-50" r="4"/>
      <g class="fp-icon" fill="none" stroke-linejoin="round" stroke-linecap="round" pointer-events="none"/>
      <text class="fp-mono fp-detail" y="22" text-anchor="middle" font-size="14" fill="#c5dfef"/>
      <text class="fp-mono fp-reading" y="51" text-anchor="middle" font-weight="600" font-size="17"/>
    `
    const find=c=>face.querySelector('.fp-'+c)
    const serial=number(node.id)
    put(find('num'),serial)
    if(serial.length>2)find('num').setAttribute('font-size',serial.length>3?9:11)
    const tile={el,face,label:find('label'),led:find('led'),icon:find('icon'),detail:find('detail'),reading:find('reading'),pins:[],type:node.type}
    const cfg=s.equipment[node.type]
    for(const side of ['inputs','outputs']){
      const ports=cfg[side]||[], sign=side==='inputs'?-1:1
      ports.forEach((name,i)=>{
        const key=node.id+':'+name
        const x=sign*W,y=(i-(ports.length-1)/2)*35
        const g=svg('g',{class:'fp-pin',transform:shift(x,y),role:'button',tabindex:0,'data-port':key},el)
        const hit=svg('circle',{r:18,fill:'transparent'},g)
        svg('circle',{class:'fp-ring',r:16,fill:'none'},g)
        svg('circle',{class:'fp-rim',r:10.5},g)
        const core=svg('circle',{class:'fp-core',r:4.4,fill:'currentColor'},g)
        const text=svg('text',{class:'fp-mono',x:-sign*23,y:1,'font-size':name==='out'?12:14,'font-weight':600,fill:'#c1d9ea','text-anchor':'middle'},g)
        put(text,name.toUpperCase())
        const pin={g,hit,core,key,name,x,y,sign,tight:ports.length>1,tile}
        pins.set(key,pin);tile.pins.push(pin)
      })
    }
    tiles.set(node.id,tile)
    return tile
  }
  function paint(tile,node){
    const cfg=s.equipment[node.type], title=node.label||(s.zh?cfg.zh:cfg.name)||node.type
    const level=s.measurement?.levels?.[node.id]??s.monitors?.[node.id]?.levels?.[node.id]
    tile.node=node
    tile.el.classList.toggle('fp-active',node.id===s.selected)
    tile.face.setAttribute('aria-pressed',String(node.id===s.selected))
    tool(tile.face,number(node.id)+' · '+title+' · '+(cfg.model||'')+(level?' · '+level:'')+t('. Drag or use arrows to move. Delete removes this device.','。拖曳或使用方向鍵移動，Delete 可移除。'))
    const titleKey=String(node.label||(s.zh?cfg.zh:shortName[node.type])||title)
    if(tile.title!==titleKey){
      tile.title=titleKey
      const glyphs=Array.from(titleKey)
      put(tile.label,glyphs.slice(0,16).join('')+(glyphs.length>16?'…':''))
      tile.label.setAttribute('font-size',18)
      if(tile.label.getComputedTextLength()>105)tile.label.setAttribute('font-size',16)
      if(tile.label.getComputedTextLength()>105)tile.label.setAttribute('font-size',14)
      while(tile.label.getComputedTextLength()>105&&glyphs.length>1){
        glyphs.pop()
        put(tile.label,glyphs.join('')+'…')
      }
    }
    const glowing=s.measurement?.path?.includes(node.id)
    tile.led.setAttribute('fill',glowing?'#59eacf':level?'#92c8ef':'#73899d')
    const {picture,caption}=instrument(node.type,s,node,level)
    if(tile.picture!==picture){
      tile.icon.innerHTML=picture;tile.picture=picture
      tile.icon.setAttribute('transform',caption?'translate(0 -8) scale(.87)':'translate(0 -1)')
    }
    put(tile.detail,caption)
    const idle=node.type==='source'?rounded(node.params?.power)+' dBm':
      s.wires.some(w=>w.to.startsWith(node.id+':'))?t('Unmeasured','未量測'):t('No signal','無訊號')
    put(tile.reading,level||idle)
    tile.reading.setAttribute('fill',level?(glowing?'#81f0d6':'#a8daff'):'#a4baca')
    tile.reading.setAttribute('font-size',level?.length>14?14:level?.length>12?17:19)
  }
  function makeWire(key){
    const el=svg('g',{class:'fp-wire',role:'button',tabindex:0},links)
    el.innerHTML=`
      <g fill="none" stroke-linecap="round" stroke-linejoin="round">
        <path stroke="transparent" stroke-width="23" pointer-events="stroke"/>
        <path stroke="#06121e" stroke-width="12" transform="translate(0 2)"/>
        <path class="fp-sheath" stroke="currentColor" stroke-width="7.5"/>
        <path stroke="#fff" stroke-opacity=".3" stroke-width="1.8" transform="translate(0 -1.3)"/>
        <path class="fp-flow" stroke="#fff8ee" stroke-dasharray="5 59" stroke-width="3"/>
      </g>
      <g class="fp-sign">
        <g class="fp-direction"><path d="M-5 -7L5 0L-5 7" fill="none" stroke="#102432" stroke-width="4.8" stroke-linejoin="round" stroke-linecap="round"/><path d="M-5 -7L5 0L-5 7" fill="none" stroke="currentColor" stroke-width="2.7" stroke-linecap="round"/></g>
        <g class="fp-x"><circle r="14" fill="#4f2025" stroke="#ff8775" stroke-width="2"/><path d="M-5 -5L5 5M-5 5L5 -5" stroke="#ffc1b9" stroke-width="2.5"/></g>
      </g>`
    const view={el,paths:el.firstElementChild.querySelectorAll('path'),sign:el.querySelector('.fp-sign'),arrow:el.querySelector('.fp-direction')}
    wires.set(key,view)
    return view
  }
  const position=n=>{
    const p=preview?.id===n.id?preview:n
    return {id:p.id,x:p.x,y:340+(p.y-340)*rowScale}
  }
  const endpoint=pin=>({x:position(pin.tile.node).x+pin.x,y:position(pin.tile.node).y+pin.y})
  function layout(){
    const nodes=s.nodes.map(position)
    for(const node of nodes)setPos(tiles.get(node.id).el,node.x,node.y)
    for(const v of wires.values()){
      const {from,to}=v.wire
      const f=pins.get(from),b=pins.get(to)
      if(!f||!b)continue
      const d=route(endpoint(f),endpoint(b),nodes)
      if(d===v.curve)continue
      v.curve=d
      for(const path of v.paths)path.setAttribute('d',d)
      const path=v.paths[0],half=path.getTotalLength()/2
      const a=path.getPointAtLength(half-1),p=path.getPointAtLength(half),c=path.getPointAtLength(half+1)
      setPos(v.sign,p.x,p.y)
      v.arrow.setAttribute('transform','rotate('+(Math.atan2(c.y-a.y,c.x-a.x)*180/Math.PI)+')')
    }
  }
  function highlight(key){
    const first=pins.get(key)
    for(const pin of pins.values()){
      const selected=pin===first
      pin.g.classList.toggle('fp-pending',selected)
      pin.g.setAttribute('aria-pressed',String(selected))
      pin.g.classList.toggle('fp-match',Boolean(first&&first.sign!==pin.sign&&!pin.linked))
    }
  }
  function update(state){
    if(disposed)return
    const refit=!s||!state.nodes.length||state.nodes.some(n=>!tiles.has(n.id))
    s=state
    board.setAttribute('aria-label',t('RF patch bay. Tab to a device or jack. Enter activates, arrows move, + and − zoom, 0 fits the diagram.','射頻接線板。Tab 選擇元件或接頭，Enter 操作，方向鍵移動，+ 和 − 縮放，0 顯示全部。'))
    root.classList.toggle('fp-live',!!s.playing)
    empty.hidden=!!s.nodes.length
    put(empty.querySelector('strong'),t('Start with a signal source','從訊號源開始'))
    put(empty.querySelector('button'),t('+ Add equipment','＋ 加入設備'))
    const byId=new Map(s.nodes.map(n=>[n.id,n]))
    for(const [id,tile] of tiles)if(byId.get(id)?.type!==tile.type){
      for(const pin of tile.pins)pins.delete(pin.key)
      tile.el.remove();tiles.delete(id)
    }
    for(const node of s.nodes)paint(tiles.get(node.id)||makeTile(node),node)
    const active=new Set(),connected=new Map()
    s.wires.forEach((wire,i)=>{
      const a=pins.get(wire.from),b=pins.get(wire.to)
      if(!a||!b)return
      const key=wire.from+'>'+wire.to
      active.add(key)
      const view=wires.get(key)||makeWire(key)
      const col=colors[i%colors.length]
      connected.set(wire.from,col);connected.set(wire.to,col)
      view.el.setAttribute('data-wire',i)
      view.el.style.color=col
      view.wire=wire
      const route=s.measurement?.path||[]
      const hot=route.includes(a.tile.node.id)&&route.includes(b.tile.node.id)
      view.el.classList.toggle('fp-hot',hot)
      tool(view.el,t('Disconnect ','移除接線 ')+wire.from+' → '+wire.to)
    })
    for(const [key,v] of wires)if(!active.has(key)){v.el.remove();wires.delete(key)}
    for(const pin of pins.values()){
      pin.linked=connected.has(pin.key)
      pin.g.style.color=connected.get(pin.key)||(pin.sign<0?colors[1]:colors[0])
      pin.g.classList.toggle('fp-linked',pin.linked)
      pin.core.setAttribute('fill',pin.linked?'#fff5d7':'currentColor')
      const role=pin.tile.type==='coupler'?(pin.name==='a'?t(' through',' 直通'):pin.name==='b'?t(' coupled',' 耦合'):''):''
      tool(pin.g,number(pin.tile.node.id)+' '+pin.tile.title+' · '+pin.name.toUpperCase()+role+' · '+
        (pin.sign<0?t('input','輸入'):t('output','輸出'))+' · '+(pin.linked?t('connected','已連接'):t('available','可連接')))
    }
    layout()
    highlight(s.pending)
    if(refit)reset()
  }
  const local=e=>{const box=board.getBoundingClientRect();return {x:e.clientX-box.left,y:e.clientY-box.top}}
  const scaled=p=>({x:(p.x-tx)/k,y:(p.y-ty)/k})
  const distance=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y)
  const gesture=()=>{
    const [a,b]=[...pointers.values()]
    return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(1,distance(a,b))}
  }
  const target=el=>el.closest('[data-port],[data-wire],[data-node]')
  function activate(el){
    if(!el)return
    if(el.hasAttribute('data-port'))callbacks.port(el.dataset.port)
    else if(el.hasAttribute('data-wire'))callbacks.cut(+el.dataset.wire)
    else callbacks.select(el.dataset.node)
  }
  function nearest(p,exclude){
    let best=null,d=clamp(25/k,19,46)
    for(const pin of pins.values()){
      const delta=distance(endpoint(pin),p)
      if(pin.key!==exclude&&delta<d){best=pin;d=delta}
    }
    return best
  }
  function constrain(id,x,y,avoid){
    const fit=(x,y)=>({id,x:clamp(Math.round(x),80,1120),y:clamp(Math.round(y),65,615)})
    const valid=pos=>s.nodes.every(n=>n.id===id||Math.abs(n.x-pos.x)>2*W+31||Math.abs(n.y-pos.y)*rowScale>2*H+10)
    const pos=fit(x,y)
    if(!avoid||valid(pos))return pos
    // Snap clear of an occupied tile, preferring the closest free edge.
    const xs=[pos.x,80,1120],ys=[pos.y,65,615]
    for(const n of s.nodes)if(n.id!==id){
      xs.push(n.x-2*W-36,n.x+2*W+36);ys.push(n.y-(2*H+16)/rowScale,n.y+(2*H+16)/rowScale)
    }
    let winner=null,d=Infinity
    for(const x of xs)for(const y of ys){
      const trial=fit(x,y),cost=distance(trial,pos)
      if(cost<d&&valid(trial)){winner=trial;d=cost}
    }
    return winner||s.nodes.find(n=>n.id===id)||pos
  }
  function cleanup(){
    if(drag?.near)drag.near.g.classList.remove('fp-target')
    drag=null;preview=null
    ghost.removeAttribute('d')
    board.classList.remove('fp-dragging')
    if(s)highlight(s.pending)
  }
  function down(e){
    if(!s||e.button!==0)return
    const p=local(e)
    pointers.set(e.pointerId,p)
    board.setPointerCapture(e.pointerId)
    if(pointers.size>1){
      cleanup();layout();pinch=gesture();return
    }
    const el=target(e.target)
    const pin=el?.dataset.port, node=tiles.get(el?.dataset.node)?.node
    drag={el,p,pin,node,tx,ty,active:false,pointer:e.pointerId}
    if(pin)highlight(pin)
  }
  function move(e){
    if(!pointers.has(e.pointerId))return
    const p=local(e)
    pointers.set(e.pointerId,p)
    if(pinch&&pointers.size>1){
      const next=gesture()
      zoom(next.d/pinch.d,pinch.x,pinch.y)
      tx+=next.x-pinch.x;ty+=next.y-pinch.y;pinch=next
      apply();return
    }
    if(!drag||drag.pointer!==e.pointerId)return
    if(!drag.active&&distance(p,drag.p)<4)return
    drag.active=true
    const dx=p.x-drag.p.x,dy=p.y-drag.p.y
    if(drag.node){
      const n=drag.node
      preview=constrain(n.id,n.x+dx/k,n.y+dy/(k*rowScale),false)
      board.classList.add('fp-dragging')
      layout()
    }else if(drag.pin){
      const pin=pins.get(drag.pin)
      if(!pin)return
      if(drag.near)drag.near.g.classList.remove('fp-target')
      drag.near=nearest(scaled(p),drag.pin)
      if(drag.near)drag.near.g.classList.add('fp-target')
      const a=endpoint(pin),b=drag.near?endpoint(drag.near):scaled(p)
      ghost.setAttribute('d','M'+a.x+' '+a.y+'C'+(a.x+pin.sign*60)+' '+a.y+' '+(b.x-pin.sign*60)+' '+b.y+' '+b.x+' '+b.y)
    }else if(!drag.el){
      tx=drag.tx+dx;ty=drag.ty+dy
      board.classList.add('fp-dragging');apply()
    }
  }
  function finish(e,cancel=false){
    if(!pointers.delete(e.pointerId))return
    if(pinch){
      pinch=pointers.size>1?gesture():null
      return
    }
    if(!drag||e.pointerId!==drag.pointer)return
    const d=drag,p=preview
    cleanup()
    if(cancel){layout();return}
    if(!d.active){activate(d.el);return}
    if(d.pin){
      const a=pins.get(d.pin),b=nearest(scaled(local(e)),d.pin)
      if(a&&b){
        const pair=a.sign>0?[a.key,b.key]:[b.key,a.key]
        if(callbacks.wire)callbacks.wire(...pair)
        else {callbacks.port(pair[0]);callbacks.port(pair[1])}
      }else if(a&&s.pending!==a.key)callbacks.port(a.key)
    }else if(p){
      const r=constrain(p.id,p.x,p.y,true)
      callbacks.move(r.id,r.x,r.y)
      layout()
    }
  }
  board.onpointerdown=down
  board.onpointermove=move
  board.onpointerup=e=>finish(e)
  board.onpointercancel=e=>finish(e,true)
  board.onlostpointercapture=e=>finish(e,true)
  board.onclick=e=>{if(e.detail===0&&!e.pointerType)activate(target(e.target))}
  board.addEventListener('wheel',e=>{
    if(drag)return
    e.preventDefault()
    const p=local(e)
    zoom(Math.exp(-clamp(e.deltaY*(e.deltaMode?16:1),-100,100)*.0025),p.x,p.y)
  },{passive:false})
  board.ondblclick=e=>{
    const el=target(e.target)
    if(!el){reset();return}
    if(el.dataset.node){
      const n=tiles.get(el.dataset.node)?.node
      if(!n)return
      k=clamp(Math.min((root.clientWidth-40)/240,(root.clientHeight-100)/160),.5,1.8)
      tx=root.clientWidth/2-k*n.x;ty=root.clientHeight/2+8-k*position(n).y;apply()
    }
  }
  board.onkeydown=e=>{
    if(e.ctrlKey||e.metaKey||e.altKey||!s)return
    const el=target(e.target),node=tiles.get(el?.dataset.node)?.node
    if(e.key==='Enter'||e.key===' '){if(!e.repeat)activate(el)}
    else if(e.key==='Escape'){
      cleanup();layout()
      if(s.pending)callbacks.port(s.pending)
    }
    else if(e.key==='+'||e.key==='=')zoom(1.25)
    else if(e.key==='-')zoom(.8)
    else if(e.key==='0')reset()
    else if((e.key==='Delete'||e.key==='Backspace')&&node){if(!e.repeat)callbacks.remove?.(node.id)}
    else if(e.key.startsWith('Arrow')){
      const step=e.shiftKey?45:10
      const x=e.key==='ArrowLeft'?-step:e.key==='ArrowRight'?step:0
      const y=e.key==='ArrowUp'?-step:e.key==='ArrowDown'?step:0
      if(node){
        const pos=constrain(node.id,node.x+x,node.y+y,true)
        callbacks.move(node.id,pos.x,pos.y)
      }else{tx-=x*2;ty-=y*2;apply()}
    }else return
    e.preventDefault();e.stopPropagation()
  }
  board.onfocusin=e=>{
    if(!s||!e.target.closest('[data-node],[data-wire]')||!e.target.matches(':focus-visible'))return
    const box=e.target.getBoundingClientRect(),frame=board.getBoundingClientRect()
    const x=(box.left+box.right)/2-frame.left,y=(box.top+box.bottom)/2-frame.top
    if(x<25||x>frame.width-25||y<55||y>frame.height-40){
      tx+=frame.width/2-x;ty+=frame.height/2-y;apply()
    }
  }
  const resize=new ResizeObserver(()=>{
    const w=root.clientWidth,h=root.clientHeight
    if(w&&h&&(w!==oldWidth||h!==oldHeight)){oldWidth=w;oldHeight=h;reset()}
  })
  resize.observe(root)
  return {update,reset,zoom,dispose(){
    disposed=true;resize.disconnect();pointers.clear()
    tiles.clear();wires.clear();pins.clear();root.remove()
  }}
}
