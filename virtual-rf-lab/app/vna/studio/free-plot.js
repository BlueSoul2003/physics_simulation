import {bound,round} from './free-data.js'
const finite=Number.isFinite
export const valText=(v,places=2)=>finite(v)?Number(v.toFixed(places)).toString().replace('-','−'):'—'
export function closest(points,x){
 if(!points.length)return null
 let a=0,b=points.length-1
 while(b-a>1){const i=(a+b)>>1;if(points[i].x<x)a=i;else b=i}
 return Math.abs(points[a].x-x)<=Math.abs(points[b].x-x)?points[a]:points[b]
}
export function plotBench(canvas,move){
 const ctx=canvas.getContext('2d')
 let series,pin,cursor,oldX,readOnly=false,hit=null,drag=false
 function draw(){
  if(!series?.points?.length||!canvas.clientWidth||!canvas.clientHeight)return
  const w=canvas.clientWidth,h=canvas.clientHeight,d=Math.min(devicePixelRatio||1,2)
  canvas.width=Math.round(w*d);canvas.height=Math.round(h*d)
  ctx.scale(d,d)
  const left=43,right=w-16,top=16,bottom=h-26
  const trace=series.points
  const min=trace[0].x,max=trace.at(-1).x
  if(min>=max)return
  const X=x=>left+(right-left)*(x-min)/(max-min)
  let lo=Infinity,hi=-Infinity
  for(const a of [series,pin])if(a)for(const p of a.points)if(finite(p.y)&&p.x>=min&&p.x<=max){lo=Math.min(lo,p.y);hi=Math.max(hi,p.y)}
  if(!finite(lo)){lo=-50;hi=0}
  const angle=series.key==='phase'
  if(angle){lo=-180;hi=180}
  else if(hi-lo<.5){lo-=.5;hi+=.5}
  const step=angle?90:[.1,.2,.25,.5,1,2,3,5,10,15,20,25,30,40,50,75,100,150,200,250,500,1000,2000].find(i=>i>=(hi-lo)/4.1)||Math.ceil((hi-lo)/4)
  hi=Math.ceil(hi/step)*step;lo=Math.floor(lo/step)*step
  const Y=y=>bottom-(y-lo)/(hi-lo)*(bottom-top)
  const path=(c,width=1,dash=[])=>{ctx.beginPath();ctx.lineWidth=width;ctx.strokeStyle=c;ctx.setLineDash(dash)}
  const line=(x1,y1,x2,y2,c='#263844',dash)=>{path(c,1,dash);ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke()}
  const txt=(str,x,y,align='left',color='#99afbe')=>{ctx.fillStyle=color;ctx.font='11px Plex,monospace';ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillText(str,x,y)}
  const count=w<460?3:6
  for(let i=0;i<=count;i++){
    const f=min+(max-min)*i/count,x=X(f)
    line(x,top,x,bottom)
    const precision=max-min<1?4:max-min<10?3:1
    txt(valText(f,precision)+(i===count?' MHz':''),x,bottom+16,i===0?'left':i===count?'right':'center')
  }
  for(let i=0;i<=Math.round((hi-lo)/step);i++){const v=lo+step*i;line(left,Y(v),right,Y(v));txt(valText(v),left-7,Y(v),'right')}
  ctx.save()
  ctx.beginPath();ctx.rect(left-1,top-2,right-left+2,bottom-top+4);ctx.clip()
  for(const a of [pin,series]){
   if(!a)continue
   const active=a===series
   path(active?'#56e6d2':'#afa3ff',active?2:1.6,active?[]:[5,4])
   let prev=null
   for(const p of a.points){
    if(!finite(p.y)){prev=null;continue}
    if(!prev||angle&&Math.abs(prev.y-p.y)>180)ctx.moveTo(X(p.x),Y(p.y))
    else ctx.lineTo(X(p.x),Y(p.y))
    prev=p
   }
   ctx.stroke()
   if(active&&!angle&&a.points.every(p=>finite(p.y))){
    const grad=ctx.createLinearGradient(0,top,0,bottom)
    grad.addColorStop(0,'#48e6d336');grad.addColorStop(1,'#48e6d302')
    ctx.lineTo(right,bottom);ctx.lineTo(left,bottom);ctx.fillStyle=grad;ctx.fill()
   }
  }
  ctx.restore()
  for(const [f,color,tag] of [[oldX,'#beb0ff','B'],[cursor,'#ffb463','A']]){
   if(!finite(f)||f<min||f>max)continue
   const p=closest(trace,f),x=X(p.x)
   line(x,top,x,bottom,color,[3,3])
   if(finite(p.y)){
    ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,Y(p.y),4,0,Math.PI*2);ctx.fill()
    ctx.fillStyle='#101722';ctx.beginPath();ctx.arc(x,Y(p.y),1.5,0,Math.PI*2);ctx.fill()
   }
   txt(tag,x,7,'center',color)
  }
  hit=x=>closest(trace,min+bound((x-left)/(right-left),0,1)*(max-min)).x
  canvas.setAttribute('aria-valuemin',min);canvas.setAttribute('aria-valuemax',max);canvas.setAttribute('aria-valuenow',cursor)
 }
 const pick=e=>{if(!readOnly&&hit)move(round(hit(e.clientX-canvas.getBoundingClientRect().left)))}
 canvas.onpointerdown=e=>{drag=true;canvas.setPointerCapture(e.pointerId);pick(e)}
 canvas.onpointermove=e=>{if(drag)pick(e)}
 canvas.onlostpointercapture=()=>drag=false
 canvas.onkeydown=e=>{
  if(!series||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(e.key))return
  e.preventDefault()
  const pts=series.points,px=closest(pts,cursor),len=pts.length-1
  const delta=(e.key==='ArrowLeft'||e.key==='ArrowDown'?-1:1)*(e.shiftKey?10:1)
  move(pts[e.key==='Home'?0:e.key==='End'?len:bound(pts.indexOf(px)+delta,0,len)].x)
 }
 const ro=new ResizeObserver(draw);ro.observe(canvas)
 return {update(s,c,p,b){series=s;cursor=c;pin=p;oldX=b;hit=null;draw()},dispose(){ro.disconnect()}}
}
