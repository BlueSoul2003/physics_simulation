const teal='#58e7d1', orange='#ffb362', blue='#a2b6c9', grid='#233442', font='11px Plex,monospace'
export const clamp=(v,min,max)=>Math.min(max,Math.max(min,v))
export function fmt(n,d=2){
 if(n===Infinity)return '∞'
 if(!Number.isFinite(n))return '—'
 return (Math.abs(n)<.5*10**(-d)?0:n).toFixed(d).replace('-','−')
}
export const plain=n=>Number(n.toFixed(3)).toString()
export function sample(m,power,params){
 const a=Array.from({length:801},(_,i)=>m.min+(m.max-m.min)*i/800)
 const extra=[...(m.anchors||[]),...(m.calc(m.freq,power,params).peaks||[])]
 if(params.f0)extra.push(params.f0)
 if(params.length&&params.z0)for(let i=1;i<=13;i++)extra.push(50000*i/params.length)
 return [...new Set(a.concat(extra.filter(f=>f>=m.min&&f<=m.max)))].sort((x,y)=>x-y).map(f=>({f,...m.calc(f,power,params)}))
}
export function graph(canvas,pick){
 let state,track,drag=false
 const ctx=canvas.getContext('2d')
 const path=(color,width=1,dash=[])=>{ctx.beginPath();ctx.setLineDash(dash);ctx.strokeStyle=color;ctx.lineWidth=width}
 function line(x,y,a,b,color=grid,dash=[]){path(color,1,dash);ctx.moveTo(x,y);ctx.lineTo(a,b);ctx.stroke()}
 function dot(x,y,r,c){ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=c;ctx.fill()}
 function label(str,x,y,color=blue,align='left',f=font){ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline='middle';ctx.font=f;ctx.fillText(str,x,y)}
 function marker(x,y){dot(x,y,9,'#ffaf6036');dot(x,y,5,orange);dot(x,y,2,'#101820')}
 function draw(){
  if(!state)return
  const {m,s,trace,r,unit,name,pin,t,online}=state
  const w=canvas.clientWidth,h=canvas.clientHeight,d=Math.min(window.devicePixelRatio||1,2.5)
  if(w<20||h<20)return
  canvas.width=Math.round(w*d);canvas.height=Math.round(h*d);ctx.scale(d,d)
  ctx.lineJoin='round'
  track=null
  if(!online){label(t('Connect the signal path to measure','完成接線以開始量測'),w/2,h/2,blue,'center');return}
  if(s.metric==='smith'){
    const rr=Math.min(h/2-6,w*.29),x=w*.32,y=h/2, tau=2*Math.PI
    const circle=(a,b,c)=>{ctx.beginPath();ctx.arc(a,b,c,0,tau);ctx.stroke()}
    ctx.save()
    path('#527185');circle(x,y,rr);ctx.clip()
    line(x-rr,y,x+rr,y,'#476072')
    path('#345060')
    for(const j of [.2,.5,1,2,5]){
      circle(x+rr*j/(1+j),y,rr/(1+j))
      for(const k of [-1,1])circle(x+rr,y+k*rr/j,rr/j)
    }
    for(const a of [pin,trace]){
      if(!a)continue
      path(a===trace?teal:'#aca6ff',2,a===trace?[]:[4,4])
      for(const q of a)ctx.lineTo(x+q.re*rr,y-q.im*rr)
      ctx.stroke()
    }
    ctx.restore();marker(x+rr*r.re,y-rr*r.im)
    const tx=w*.64
    label(t('Impedance','阻抗'),tx,y-48)
    label(fmt(r.zinR,1)+(r.zinX<-.05?' − j':' + j')+fmt(Math.abs(r.zinX),1)+' Ω',tx,y-26,teal,'left',w<500?'11px Plex':'14px Plex')
    label('Γ = '+fmt(r.re)+(r.im<-.005?' − j':' + j')+fmt(Math.abs(r.im)),tx,y+1)
    label('VSWR  '+fmt(r.vswr),tx,y+23)
    label(plain(s.freq)+' MHz',tx,y+48,orange)
    track=(a,b)=>{
      let closest=Infinity,f=s.freq
      for(const q of trace){const v=(x+q.re*rr-a)**2+(y-q.im*rr-b)**2;if(v<closest){closest=v;f=q.f}}
      return f
    }
    return
  }
  const k=s.metric,left=w<460?37:46,right=w-13,top=16,bottom=h-27
  const values=(pin||[]).concat(trace).map(a=>a[k]).filter(Number.isFinite)
  let min=Math.min(...values),max=Math.max(...values)
  if(k==='s21'&&s.device!=='amp'){max=0;min=Math.min(-1,min)}
  if(k==='s11'){max=0;min=Math.min(min,-10)}
  if(k==='level'){min=-100;max=Math.max(0,max)}
  if(k==='phase'){min=-180;max=180}
  if(!Number.isFinite(min+max)){min=-1;max=1}
  if(max-min<.2){min-=.2;max+=.2}
  let step=[.05,.1,.2,.25,.5,1,2,2.5,5,10,15,20,25,30,40,50,90,100].find(v=>v>=(max-min)/4.01)||100
  let hi=Math.ceil(max/step)*step,lo=Math.floor(min/step)*step
  if(hi===lo)hi+=step
  const X=f=>left+(f-m.min)/(m.max-m.min)*(right-left)
  const Y=v=>bottom-(v-lo)/(hi-lo)*(bottom-top)
  const count=w<500?3:6
  for(let i=0;i<=count;i++){
    const base=(m.max-m.min)/count
    const stepX=10**Math.floor(Math.log10(base))/2
    const f=i===0?m.min:i===count?m.max:Math.round((m.min+base*i)/stepX)*stepX,x=X(f)
    line(x,top,x,bottom)
    label(plain(+f.toFixed(1))+(i===count?' MHz':''),x,bottom+16,blue,i===count?'right':i===0?'left':'center')
  }
  for(let i=0;i<=Math.round((hi-lo)/step);i++){
    const v=lo+i*step,y=Y(v)
    line(left,y,right,y)
    label(plain(v).replace('-','−'),left-8,y,blue,'right')
  }
  function sweep(a,c,isPin){
    ctx.save()
    ctx.beginPath();ctx.rect(left-2,top-3,right-left+4,bottom-top+5);ctx.clip()
    path(c,isPin?1.5:2.2,isPin?[5,5]:[])
    let last=null
    for(const p of a){
      const v=p[k]
      if(!Number.isFinite(v)){last=null;continue}
      if(last===null||(k==='phase'&&Math.abs(last-v)>180))ctx.moveTo(X(p.f),Y(v))
      else ctx.lineTo(X(p.f),Y(v))
      last=v
    }
    ctx.stroke()
    if(!isPin&&k!=='phase'){
      ctx.lineTo(right,bottom);ctx.lineTo(left,bottom);ctx.closePath()
      const grad=ctx.createLinearGradient(0,top,0,bottom)
      grad.addColorStop(0,'#4debd52a');grad.addColorStop(1,'#4debd502')
      ctx.fillStyle=grad;ctx.fill()
    }
    if(!isPin&&m.anchors)for(const p of trace)if(p.isAnchor)dot(X(p.f),Y(p[k]),2.3,teal)
    ctx.restore()
  }
  if(pin)sweep(pin,'#c0afff',true)
  sweep(trace,teal,false)
  const x=X(s.freq),y=Y(r[k])
  line(x,top,x,bottom,orange,[4,3])
  if(Number.isFinite(r[k]))marker(x,y)
  const info=plain(s.freq)+' MHz   '+fmt(r[k])+' '+unit
  ctx.font='11px Plex,monospace'
  const tw=ctx.measureText(info).width+19
  const places=[x+13,x-tw-13,left+4,right-tw-4].flatMap(pos=>[top+7,bottom-32,(bottom+top)/2-12].map(ty=>{
    const tx=clamp(pos,left,right-tw)
    let cost=Math.abs(tx+tw/2-x)/w+Math.abs(ty+12-y)/h
    if(x>tx-6&&x<tx+tw+6)cost+=4
    if(!Number.isFinite(cost))cost=0
    for(const p of trace){
      const ax=X(p.f),ay=Y(p[k])
      if(ax>tx-4&&ax<tx+tw+4&&ay>ty-5&&ay<ty+30)cost+=2
    }
    return {tx,ty,cost}
  }))
  const {tx,ty}=places.sort((a,b)=>a.cost-b.cost)[0]
  ctx.fillStyle='#2c2a27';ctx.beginPath();ctx.roundRect(tx,ty,tw,25,5);ctx.fill()
  label(info,tx+9,ty+12.5,orange)
  track=a=>m.min+clamp((a-left)/(right-left),0,1)*(m.max-m.min)
 }
 function move(e){if(!track)return
   const rect=canvas.getBoundingClientRect()
   const f=track(e.clientX-rect.left,e.clientY-rect.top)
   const {m,s,r}=state
   const snap=[...(m.anchors||[]),...(r.peaks||[]),...(state.quick||[])]
   const nearest=snap.sort((a,b)=>Math.abs(a-f)-Math.abs(b-f))[0]
   pick(!e.altKey&&Math.abs(nearest-f)<(m.max-m.min)*5/rect.width?nearest:+f.toFixed(2))
 }
 canvas.addEventListener('pointerdown',e=>{drag=true;canvas.setPointerCapture(e.pointerId);move(e)})
 canvas.addEventListener('pointermove',e=>{if(drag)move(e)})
 canvas.addEventListener('lostpointercapture',()=>drag=false)
 canvas.addEventListener('keydown',e=>{
   const {s,m}=state, d=e.shiftKey?10:e.altKey?.1:1
   const dest={ArrowLeft:s.freq-d,ArrowDown:s.freq-d,ArrowUp:s.freq+d,ArrowRight:s.freq+d,Home:m.min,End:m.max}[e.key]
   if(dest!==undefined){e.preventDefault();pick(dest)}
 })
 new ResizeObserver(draw).observe(canvas)
 document.fonts.ready.then(draw)
 return data=>{state=data;draw()}
}
