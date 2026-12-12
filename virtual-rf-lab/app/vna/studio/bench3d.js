// Original teaching hardware. All dimensions and visible cable pulses are illustrative.
import * as T from '../vendor/three.module.js'

const V = (x=0,y=0,z=0) => new T.Vector3(x,y,z)
const PI = Math.PI, rad = PI/180
const clamp = (n,a,b) => Math.max(a,Math.min(b,n))
const side = [-1,1]
const names = {
  filter:'LOW PASS', pad:'ATTENUATOR', amp:'AMPLIFIER', line:'COAXIAL LINE',
  load:'VARIABLE LOAD', splitter:'POWER DIVIDER', mixer:'MIXER',
  antenna:'DIPOLE', resonator:'SERIES LC', spectrum:'TWO-TONE SOURCE'
}
const enclosed = type => ['filter','amp','mixer','spectrum','splitter'].includes(type)
const onePort = type => type==='load' || type==='antenna'
const input = V(-3.98,.835,.47), output = V(-1.49,.835,.47)
const dutAngle=.524, dutPosition=V(3.21,0,-.43)
const atDut = (x,y,z=0) => V(x,y,z).applyAxisAngle(V(0,1),dutAngle).add(dutPosition)

function group(parent,x=0,y=0,z=0) {
  const g=new T.Group()
  g.position.set(x,y,z)
  parent.add(g)
  return g
}
function put(g,geo,material,x=0,y=0,z=0) {
  const m=new T.Mesh(geo,material)
  m.position.set(x,y,z)
  g.add(m)
  return m
}
function paint(w,h,draw) {
  const el=document.createElement('canvas')
  el.width=w;el.height=h
  draw(el.getContext('2d'),w,h)
  const tex=new T.CanvasTexture(el)
  tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4
  return tex
}
function text(c,value,x,y,size,color='#fff',max=1000,align='center',font='Arial, sans-serif') {
  c.font='bold '+size+'px '+font
  c.textBaseline='middle';c.textAlign=align
  c.fillStyle=color
  c.fillText(value,x,y,max)
}
function label(g,x,y,z,w,h,tex,lit=false) {
  const m=lit ? new T.MeshStandardMaterial({map:tex,roughness:.47,metalness:.09,alphaTest:.18}) :
    new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,toneMapped:false})
  return put(g,new T.PlaneGeometry(w,h),m,x,y,z)
}
// Eight corners rounded in three dimensions. Split each face into short curved
// strips with a wide flat centre rather than scaling a single bevel shape.
function box(g,x,y,z,w,h,d,m,r=.02,steps=2) {
  if(!r) return put(g,new T.BoxGeometry(w,h,d),m,x,y,z)
  const a=[w/2,h/2,d/2]
  r=Math.min(...a,r)
  const N=steps*2+1, geo=new T.BoxGeometry(2,2,2,N,N,N)
  const {position:p,normal:n}=geo.attributes
  const vals=[],normals=[]
  for(let i=0;i<p.count;i++) {
    for(let j=0;j<3;j++) {
      const u=p.getComponent(i,j),f=(Math.round(Math.abs(u)*N)-1)/(N-1)
      vals[j]=Math.sign(u)*(a[j]-r);normals[j]=Math.sign(u)*f
    }
    const scale=1/Math.hypot(...normals)
    for(let j=0;j<3;j++) {
      n.setComponent(i,j,normals[j]*scale)
      p.setComponent(i,j,vals[j]+r*normals[j]*scale)
    }
  }
  return put(g,geo,m,x,y,z)
}
// Rotary parts point along local +Z.
function cyl(g,x,y,z,r,d,m,count=32,r2=r) {
  return put(g,new T.CylinderGeometry(r2,r,d,count).rotateX(PI/2),m,x,y,z)
}
function ring(g,x,y,z,r,t,m) {
  return put(g,new T.TorusGeometry(r,t,8,36),m,x,y,z)
}
function path(g,arr,r,m,N=48,sides=12) {
  const curve=new T.CatmullRomCurve3(arr.map(v=>Array.isArray(v)?V(...v):v))
  return put(g,new T.TubeGeometry(curve,N,r,sides,false),m)
}
// Batch the many little screws, serrations and keys into one draw per finish.
// The texture coordinates and the indexed faces of each component are retained.
function batch(g) {
  g.updateWorldMatrix(true,true)
  const inv=g.matrixWorld.clone().invert(),mats=new Map()
  g.traverse(o=>{
    if(!o.isMesh)return
    let list=mats.get(o.material)
    if(!list)mats.set(o.material,list=[])
    list.push(o)
  })
  for(const [mat,list] of mats) {
    if(list.length===1)continue
    let n=0,k=0
    for(const {geometry:b} of list){n+=b.attributes.position.count;k+=b.index.count}
    const xyz=new Float32Array(n*3), normals=new Float32Array(n*3), uv=new Float32Array(n*2)
    const indices=n>65535?new Uint32Array(k):new Uint16Array(k)
    n=k=0
    for(const o of list) {
      const b=o.geometry
      b.applyMatrix4(new T.Matrix4().multiplyMatrices(inv,o.matrixWorld))
      xyz.set(b.attributes.position.array,n*3)
      normals.set(b.attributes.normal.array,n*3)
      uv.set(b.attributes.uv.array,n*2)
      for(let i=0;i<b.index.count;i++)indices[k++]=b.index.array[i]+n
      n+=b.attributes.position.count
      o.removeFromParent()
      b.dispose()
    }
    const b=new T.BufferGeometry()
    b.setAttribute('position',new T.BufferAttribute(xyz,3))
    b.setAttribute('normal',new T.BufferAttribute(normals,3))
    b.setAttribute('uv',new T.BufferAttribute(uv,2))
    b.setIndex(new T.BufferAttribute(indices,1))
    put(g,b,mat)
  }
}
function disposeGroup(g,keep=new Set()) {
  const mats=new Set()
  g.traverse(o=>{
    o.geometry?.dispose()
    if(o.material&&!keep.has(o.material))mats.add(o.material)
  })
  for(const m of mats) {
    m.map?.dispose()
    m.normalMap?.dispose()
    m.dispose()
  }
  g.clear()
}
// A self-contained studio reflection map with strip lights and two black flags.
function softboxes() {
  const tex=paint(1024,512,(c,w,h)=>{
    const s=c.createLinearGradient(0,0,0,h)
    for(const [p,color] of [[0,'#3e464b'],[.35,'#182633'],[.48,'#5b6a71'],[.54,'#182530'],[.75,'#596c73'],[1,'#a4b1b7']])s.addColorStop(p,color)
    c.fillStyle=s;c.fillRect(0,0,w,h)
    for(const [x,y,dx,dy,clr] of [
      [0,266,76,161,'#f2faff'],[179,216,64,151,'#b7deff'],[275,242,70,116,'#020911'],
      [384,284,185,151,'#fffdf8'],[618,225,20,174,'#eefaff'],[701,232,58,165,'#05090d'],
      [763,231,65,201,'#f4faff'],[888,195,30,206,'#7f9095'],[946,312,78,115,'#ffffff']
    ]){c.fillStyle=clr;c.fillRect(x,y,dx,dy)}
  })
  tex.mapping=T.EquirectangularReflectionMapping
  return tex
}
function finish(color,metalness=.1,roughness=.45) {
  return new T.MeshStandardMaterial({color,metalness,roughness})
}
function materials() {
  const m={
    body:finish(0xa8b3bc,.36,.41),face:finish(0xd0d4d5,.19,.44),
    side:finish(0x738189,.35),edge:finish(0x45505b,.26),rubber:finish(0x26323c,.12,.52),
    black:finish(0x11181e),slot:finish(0x060c0f),key:finish(0x41505b,.17,.4),
    keycap:finish(0x99a5aa,.2,.32),tint:finish(0x127481,.18,.38),
    darkSteel:finish(0x718089,.79,.3),steel:finish(0xc9d2d4,.82,.24),
    chrome:finish(0xeff1eb,.95,.155),gold:finish(0xeaa044,.82,.22),
    brass:finish(0xffcc72,.84,.22),bronze:finish(0x9b5826,.75,.27),
    coil:finish(0xe5783e,.62,.29), blue:finish(0x0664ba,.5,.29),
    sky:finish(0x318cd6,.52,.29),navy:finish(0x073f7a,.63,.29),
    purple:finish(0x634e9b,.45,.32),green:finish(0x177a68,.52,.31),
    red:finish(0xb73d36,.5,.31), amber:finish(0xe78225,.32,.29),
    orange:finish(0xff6715,.12,.36),teal:finish(0x07c6b6,.15,.35),
    live:new T.MeshBasicMaterial({color:0x38ffb8}),
    white:new T.MeshBasicMaterial({color:0xd7ece9}),
    hot:new T.MeshBasicMaterial({color:0xff8e35}),cold:new T.MeshBasicMaterial({color:0x39f6e1})
  }
  return m
}
function screw(g,x,y,z,m,r=.047,angle=.5) {
  cyl(g,x,y,z,r,.016,m.darkSteel,16)
  cyl(g,x,y,z+.009,r*.8,.014,m.steel,16)
  for(let i=0;i<2;i++)box(g,x,y,z+.017,r*1.15,r*.23,.003,m.rubber,0).rotation.z=angle+i*PI/2
}
function ridges(g,z,r,len,m,num=30,width=.012,thick=.012) {
  for(let j=0;j<num;j++) {
    const a=2*PI*j/num
    box(g,Math.sin(a)*r,Math.cos(a)*r,z,width,thick,len,m,0).rotation.z=-a
  }
}
function socket(g,m,accent,scale=1) {
  g.scale.setScalar(scale)
  cyl(g,0,0,.018,.232,.044,m.black)
  cyl(g,0,0,.043,.213,.035,accent)
  cyl(g,0,0,.086,.194,.07,m.steel,6)
  cyl(g,0,0,.147,.143,.08,m.gold)
  for(let j=0;j<6;j++)cyl(g,0,0,.166+j*.017,.151,.011,m.brass)
  cyl(g,0,0,.257,.14,.02,m.gold)
  cyl(g,0,0,.269,.101,.01,m.black)
  cyl(g,0,0,.276,.077,.009,m.face)
  cyl(g,0,0,.284,.035,.018,m.gold)
  cyl(g,0,0,.295,.016,.007,m.slot,16)
}
function plug(g,m,accent,scale=1) {
  g.scale.setScalar(scale)
  cyl(g,0,0,.172,.195,.129,m.brass,6)
  cyl(g,0,0,.277,.169,.08,m.bronze)
  cyl(g,0,0,.342,.175,.16,m.gold)
  ridges(g,.333,.175,.134,m.brass,34,.014,.013)
  for(const z of [.267,.414])cyl(g,0,0,z,.184,.022,m.brass)
  cyl(g,0,0,.455,.145,.067,m.steel)
  cyl(g,0,0,.536,.151,.129,m.black,28,.129)
  cyl(g,0,0,.506,.153,.042,accent)
  for(let j=0;j<3;j++)cyl(g,0,0,.599+j*.037,.131-.011*j,.032,m.rubber)
  cyl(g,0,0,.718,.107,.088,m.black,24,.089)
}
function buildInstrument(g,m) {
  const cx=-2.2,cy=1.7
  // Die-cast chassis, rubber end protectors, ventilation and folded rear cover.
  box(g,cx,cy,-1.063,6.02,2.69,2.70,m.body,.116,4)
  box(g,cx,cy,-2.35,6.13,2.77,.24,m.edge,.10,3)
  box(g,cx,cy,-2.476,5.79,2.41,.054,m.side,.025)
  box(g,cx,cy,.15,6.25,2.85,.465,m.rubber,.147,4)
  box(g,cx,cy,.305,6.05,2.741,.264,m.body,.106,4)
  box(g,cx,cy,.402,5.927,2.63,.136,m.face,.063,3)
  for(const s of side) {
    const gx=cx+s*2.98
    box(g,gx,cy,.118,.29,2.88,.578,m.edge,.099,3)
    box(g,gx,cy,.39,.245,2.81,.083,m.rubber,.041)
    for(const k of side) {
      box(g,cx+s*2.64,.19,-1.01+1.09*k,.53,.294,.42,m.black,.071)
      box(g,cx+s*2.64,.12,-1.01+1.09*k,.536,.115,.428,m.rubber,.045)
      screw(g,cx+s*2.834,cy+k*1.203,.474,m,.044,.43+s*k)
    }
    const panel=group(g,cx+s*3.013,cy,-1.25)
    panel.rotation.y=s*PI/2
    for(let j=0;j<14;j++)for(const k of side) {
      box(panel,-.759+j*.114,k*.389,0,.062,.656,.012,m.edge,0)
      box(panel,-.759+j*.114,k*.389,.006,.035,.64,.006,m.black,0)
    }
    for(const k of side)for(const t of side)screw(panel,k*.901,t*1.03,.004,m,.057,k*.8+t)
    for(let j=0;j<21;j++) {
      const xx=cx+s*1.52+(j-10)*.095
      box(g,xx,3.047,-1.421,.043,.006,.935,m.side,0)
      box(g,xx,3.051,-1.421,.025,.005,.922,m.rubber,0)
    }
  }
  for(let i=0;i<2;i++) {
    const p=i?output:input
    socket(group(g,p.x,p.y,p.z),m,i?m.cold:m.hot)
  }
  // Screen gasket and four stepped glass edges.
  box(g,-3.027,2.042,.49,3.893,1.828,.142,m.rubber,.066,3)
  box(g,-3.027,2.042,.533,3.789,1.737,.081,m.black,.033)
  box(g,-3.027,2.042,.573,3.704,1.651,.016,m.slot,.007)
  const screen=paint(1024,458,()=>{})
  label(g,-3.027,2.042,.585,3.66,1.607,screen)
  // Soft keys and numeric keypad.
  const keys=[]
  function key(x,y,w,h,mat,title) {
    box(g,x,y,.481,w+.04,h+.04,.051,m.edge,.022,1)
    box(g,x,y,.527,w,h,.094,mat,.027,2)
    keys.push([x,y,w,h,title,mat===m.keycap?'#182433':'#f1fbff'])
  }
  const shortcuts=['FREQ','SPAN','BW','SCALE','MKR','TRACE','SWEEP','MEAS','DATA']
  for(let j=0;j<9;j++)key(-.68+(j%3)*.475,2.608-Math.floor(j/3)*.252,.391,.165,j===0?m.tint:m.key,shortcuts[j])
  const chars=['7','8','9','4','5','6','1','2','3','−','0','.']
  for(let j=0;j<12;j++)key(-.805+(j%3)*.245,1.699-Math.floor(j/3)*.261,.177,.173,m.keycap,chars[j])
  key(-.697,.65,.393,.17,m.key,'PRESET')
  key(-.233,.65,.391,.17,m.tint,'ENTER')
  key(.213,.65,.3,.17,m.key,'◀')
  key(.614,.65,.305,.17,m.key,'▶')
  function artwork(printKeys) {
    return paint(1460,640,(c,w,h)=>{
      c.translate(w/2-cx*250,h/2+cy*250)
      const write=(str,x,y,s,col='#1f3441',max=5)=>text(c,str,x*250,-y*250,s*250,col,max*250)
      if(printKeys) {
        for(const [x,y,w,h,t,col] of keys)write(t,x,y,t.length>1?.074:.113,col,w*.96)
      } else {
        write('VECTOR',-.314,2.846,.161,'#142937',1.06)
        write('VX  •  LAB',.422,2.842,.089,'#395568',.505)
        write('CONTROL',.344,1.819,.074)
        write('1   RF OUT',-3.292,.853,.115)
        write('2   RF IN',-2.117,.853,.115)
        write('50 Ω',-3.292,.694,.084,'#557184')
        write('50 Ω',-2.117,.694,.084,'#557184')
        write('POWER',-4.703,.582,.069)
        write('VECTOR  /  ANALYZER',-2.731,.516,.073,'#52616c')
        c.scale(250,250);c.lineCap='round';c.strokeStyle='#137e82';c.lineWidth=.037
        c.beginPath();c.moveTo(-.919,-2.836);c.lineTo(-.859,-2.836);c.lineTo(-.827,-2.937)
        c.lineTo(-.765,-2.776);c.lineTo(-.734,-2.848);c.lineTo(-.706,-2.848);c.stroke()
        c.lineWidth=.011;c.strokeStyle='#6c828e'
        for(const yy of [1.947,.838]){c.beginPath();c.moveTo(-.929,-yy);c.lineTo(.646,-yy);c.stroke()}
        c.fillStyle='#cf581c';c.fillRect(-3.58,-1.026,.581,.034)
        c.fillStyle='#077d7a';c.fillRect(-2.37,-1.026,.504,.034)
      }
    })
  }
  label(g,cx,cy,.473,5.84,2.56,artwork(false))
  label(g,cx,cy,.577,5.84,2.56,artwork(true))
  // Tactile power button with illuminated ring.
  cyl(g,-4.703,.841,.49,.174,.066,m.black)
  cyl(g,-4.703,.841,.53,.118,.059,m.key)
  ring(g,-4.703,.841,.556,.096,.016,m.live)
  box(g,-4.703,.933,.562,.055,.094,.009,m.key,0)
  box(g,-4.703,.933,.572,.019,.093,.009,m.live,0)
  // Main encoder.
  const knob=group(g,.308,1.351,.475)
  cyl(knob,0,0,.02,.395,.068,m.rubber,52)
  cyl(knob,0,0,.057,.36,.047,m.darkSteel,52)
  cyl(knob,0,0,.187,.332,.268,m.black,52)
  ridges(knob,.182,.335,.217,m.edge,36,.028,.021)
  cyl(knob,0,0,.312,.335,.055,m.chrome,52,.303)
  cyl(knob,0,0,.342,.30,.036,m.steel,52,.281)
  ring(knob,0,0,.361,.251,.008,m.chrome)
  for(let j=0;j<22;j++){
    const a=(-137+j*13)*rad
    box(knob,.432*Math.sin(a),.432*Math.cos(a),.004,.013,j%3===0?.065:.033,.006,m.rubber,0).rotation.z=-a
  }
  for(let j=0;j<8;j++)ring(knob,0,0,.362,.056+j*.025,.0025,m.chrome)

  // Rear I/O and fan make the orbit view useful from the back.
  const rear=group(g,cx,cy,-2.506);rear.rotation.y=PI
  cyl(rear,-1.947,0,0,.711,.021,m.black,52)
  for(let j=0;j<7;j++)ring(rear,-1.947,0,.032,.14+j*.091,.019,m.steel)
  for(let i=0;i<3;i++)box(rear,-1.947,0,.036,.046,1.38,.035,m.steel,0).rotation.z=i*PI/3
  for(let j=0;j<3;j++)socket(group(rear,-.353+j*.626,.28,0),m,m.darkSteel,.85)
  box(rear,2.1,.146,0,.794,.621,.126,m.rubber,.062)
  box(rear,2.1,.146,.054,.665,.51,.05,m.slot,.025)
  for(const s of [-1,0,1])box(rear,2.1+.151*s,s?.066:.242,.105,.046,.144,.09,m.steel,.018)
  batch(g)
  return screen
}
function smithScreen(c,s,index,cyan,amber) {
  const x=292,y=240,r=145
  function circle(x,y,r,color,lw=2){
    c.strokeStyle=color;c.lineWidth=lw
    c.beginPath();c.arc(x,y,r,0,2*PI);c.stroke()
  }
  c.save()
  circle(x,y,r,'#93afbb',4);c.clip()
  for(const t of [.2,.5,1,2,5]) {
    circle(x+r*t/(1+t),y,r/(1+t),'#335567',2.4)
    for(const j of side)circle(x+r,y+j*r/t,r/t,'#335567',2.4)
  }
  c.beginPath();c.moveTo(x-r,y);c.lineTo(x+r,y);c.stroke()
  c.beginPath();c.lineWidth=6;c.strokeStyle=cyan
  for(const a of s.trace)if(Number.isFinite(a.re)&&Number.isFinite(a.im))c.lineTo(x+a.re*r,y-a.im*r)
  c.stroke()
  c.restore()
  const p=s.result||s.trace[index]
  if(!p||!Number.isFinite(p.re)||!Number.isFinite(p.im))return
  c.fillStyle=amber;c.beginPath();c.arc(x+p.re*r,y-p.im*r,12,0,PI*2);c.fill()
  const fmt=x=>Number.isFinite(x)?x.toFixed(2):'∞'
  const str=(a,b)=>fmt(a)+(b<0?' − j':' + j')+fmt(Math.abs(b))
  text(c,'Γ   '+str(p.re,p.im),718,154,46,cyan,472)
  text(c,'Z   '+str(p.zinR,p.zinX)+' Ω',718,242,44,'#e8f5ff',476)
  text(c,'VSWR   '+fmt(p.vswr),718,325,44,'#c6dfe4',462)
}
function drawScreen(tex,s,ready) {
  const c=tex.image.getContext('2d'),w=tex.image.width,h=tex.image.height
  const points=Array.from(s.points||[])
  const valid=points.filter(Number.isFinite)
  const bg=c.createLinearGradient(0,0,w,h)
  bg.addColorStop(0,'#122332');bg.addColorStop(.5,'#07131d');bg.addColorStop(1,'#061321')
  c.fillStyle=bg;c.fillRect(0,0,w,h)
  const cyan='#4ef4d4', amber='#ffb347',sub='#a5bfcb'
  const mono='Menlo, Consolas, monospace'
  const graph={x:81,y:100,w:905,h:284}
  const high=valid.length?Math.max(...valid):1,low=valid.length?Math.min(...valid):0
  const step=[.1,.2,.5,1,2,5,10,20,30,50,80,100,200].find(v=>v>=(high-low)/5)||1000
  const top=Math.ceil((high+.15*step)*2/step)*step/2
  const yOf=p=>graph.y+clamp((top-p)/(6*step),0,1)*graph.h
  const xOf=i=>graph.x+graph.w*i
  const line=(x,y,x2,y2,color='#295063',size=2)=>{
    c.strokeStyle=color;c.lineWidth=size
    c.beginPath();c.moveTo(x,y);c.lineTo(x2,y2);c.stroke()
  }
  const fraction=clamp(Number(s.fraction)||0,0,1)
  const pos=i=>s.fractions?.[i]??i/(points.length-1)
  const idx=s.fractions?.length?s.fractions.reduce((n,v,i)=>Math.abs(v-fraction)<Math.abs(pos(n)-fraction)?i:n,0):Math.round(fraction*(points.length-1))
  const smith=s.metric==='Smith'&&s.trace?.length&&ready
  if(!smith){
  for(let i=0;i<=12;i++)line(xOf(i/12),100,xOf(i/12),384)
  for(let i=0;i<=6;i++) {
    const y=100+i*284/6
    line(81,y,986,y)
    if(ready&&valid.length&&i%2===0)text(c,(top-i*step).toFixed(step<.2?2:step<2?1:0),67,y,27,sub,60,'right',mono)
  }
  for(let i=0;i<60;i++)line(xOf(i/60),384,xOf(i/60),378,'#708694')
  }
  const freq=Number.isFinite(s.freq)?(Number(s.freq.toFixed(4))+' MHz'):''
  text(c,String(s.metric||'RF'),39,51,49,cyan,285,'left')
  text(c,freq,484,53,42,'#d5ecfa',338,'center',mono)
  text(c,ready?s.reading||'': 'RF OPEN',986,52,48,amber,321,'right',mono)
  const hasData=ready&&valid.length>1
  if(smith)smithScreen(c,s,idx,cyan,amber)
  else if(hasData) {
    c.save()
    c.beginPath()
    let up=true,last=null
    points.forEach((v,i)=>{
      if(!Number.isFinite(v)){up=true;return}
      const x=xOf(pos(i))
      if(s.metric==='Phase'&&last!=null&&Math.abs(v-last)>180)up=true
      last=v
      if(up)c.moveTo(x,yOf(v));else c.lineTo(x,yOf(v))
      up=false
    })
    c.strokeStyle=cyan;c.lineJoin='round';c.shadowColor='#31ffba';c.shadowBlur=13;c.lineWidth=7;c.stroke()
    c.restore()
    const mx=xOf(fraction)
    line(mx,91,mx,385,amber,3)
    if(Number.isFinite(points[idx])) {
      const actual=s.result?.[({Power:'level',Phase:'phase',Gain:'s21',S21:'s21',S11:'s11'})[s.metric]]
      const my=yOf(Number.isFinite(actual)?actual:points[idx])
      c.fillStyle=amber;c.beginPath();c.moveTo(mx-17,my-28);c.lineTo(mx+17,my-28);c.lineTo(mx,my);c.fill()
    }
  } else {
    text(c,ready?'NO TRACE':'CONNECT RF PATH',531,244,56,amber,831)
  }
  text(c,ready?'●  LIVE':'○  OPEN',38,424,30,ready?cyan:amber,225,'left')
  text(c,s.label||names[s.device]||'',547,424,29,sub,400)
  const level=Number.isFinite(s.power)?'SRC  '+s.power+' dBm':''
  text(c,level,986,424,30,'#e8f2f7',274,'right',mono)
  tex.needsUpdate=true
}

const modelCodes={filter:'SLP-450+',pad:'VAT-10A+',amp:'ZFL-500LN+',splitter:'ZFSC-2-1+',mixer:'ADE-1+'}
const titles={filter:'Low-pass filter',pad:'10 dB',amp:'Low-noise amplifier',splitter:'Power divider',mixer:'Mixer',antenna:'Dipole',load:'Complex load',line:'Transmission line',resonator:'LC resonator',spectrum:'Two-tone source'}
function symbol(c,type,x,y) {
  c.save()
  c.translate(x,y);c.lineWidth=8;c.strokeStyle='#f1fbfe';c.lineJoin='round';c.lineCap='round'
  c.beginPath()
  if(type==='filter') {
    for(const dy of [-39,0,39]){
      c.moveTo(-71,dy);c.bezierCurveTo(-25,dy-49,15,dy+49,71,dy)
    }
    c.moveTo(-26,-84);c.lineTo(18,-16)
  } else if(type==='amp') {
    c.moveTo(-64,-71);c.lineTo(71,0);c.lineTo(-64,71);c.closePath()
  } else if(type==='splitter'){
    c.moveTo(-82,0);c.lineTo(-22,0);c.lineTo(52,-58);c.lineTo(90,-58)
    c.moveTo(-22,0);c.lineTo(52,58);c.lineTo(90,58)
  } else if(type==='mixer') {
    c.arc(0,0,68,0,2*PI)
    for(const k of side){c.moveTo(-46,k*46);c.lineTo(46,-k*46)}
  } else if(type==='spectrum') {
    c.moveTo(-75,54);c.lineTo(-42,54);c.lineTo(-36,-62);c.lineTo(-30,54)
    c.lineTo(29,54);c.lineTo(35,-29);c.lineTo(41,54);c.lineTo(79,54)
  }
  c.stroke();c.restore()
}
function faceArt(s,fontColor='#f5ffff') {
  const id=s.device
  return paint(800,396,c=>{
    c.strokeStyle='#ffffff99';c.lineWidth=3
    c.beginPath();c.moveTo(52,238);c.lineTo(748,238);c.stroke()
    symbol(c,id,142,122)
    const title=modelCodes[id]||titles[id]
    text(c,title,489,103,93,fontColor,484)
    text(c,names[id],488,187,47,'#cfeaf8',479)
    const ports=id==='mixer'?['RF','IF']:id==='spectrum'?['','OUT']:id==='splitter'?['Σ',String(s.params?.port||1)]:['IN','OUT']
    if(ports[0])text(c,'▸  '+ports[0],110,313,41,'#fff',155)
    text(c,ports[1]+'  ▸',686,313,41,'#fff',157)
    text(c,id==='amp'?'+15 V':id==='mixer'?'LO  +7 dBm':id==='splitter'?(3-(s.params?.port||1))+'  ·  50 Ω':'50 Ω',400,313,47,fontColor,334)
  })
}
function nameplate(g,y,z,w,h,top,bottom,color='#f4f9ff',bg='#1e3342') {
  label(g,0,y,z,w,h,paint(736,240,c=>{
    c.fillStyle=bg;c.fillRect(0,0,736,240)
    text(c,top,368,bottom?83:120,95,color,675)
    if(bottom)text(c,bottom,368,180,51,color,682)
  }))
}
function stand(g,m) {
  box(g,0,.117,0,2.55,.183,1.82,m.rubber,.066)
  box(g,0,.205,0,2.48,.066,1.755,m.steel,.026)
  for(const j of side)for(const k of side)box(g,j*.981,.039,k*.713,.35,.077,.315,m.black,.025)
}
function moduleBox(g,m,s){
  const id=s.device
  const mat=({amp:m.red,splitter:m.green,mixer:m.purple,spectrum:m.tint})[id]||m.blue
  const highlight=id==='filter'?m.sky:m.steel
  box(g,0,.939,0,2.53,1.436,1.947,mat,.092,3)
  box(g,0,.304,0,2.572,.148,1.992,mat,.042)
  box(g,0,.377,0,2.526,.027,1.951,id==='filter'?m.navy:m.darkSteel,.013)
  box(g,0,1.59,0,2.539,.056,1.962,m.black,.025)
  box(g,0,1.674,0,2.578,.142,2.001,mat,.042)
  box(g,0,1.738,0,2.501,.04,1.914,highlight,.02)
  box(g,0,1.749,0,2.407,.033,1.824,mat,.016)
  for(const k of side){
    const p=group(g,1.26*k,.95,.488);p.rotation.y=k*PI/2
    box(p,0,0,.022,.678,.664,.077,m.steel,.037)
    for(const a of side)for(const b of side)screw(p,.246*a,.241*b,.061,m,.047,a*b)
    for(const a of side){
      const top=group(g,k*1.055,1.764,a*.749);top.rotation.x=-PI/2
      screw(top,0,0,0,m,.072,k+a*.347)
      screw(g,1.103*k,.976+a*.471,.979,m,.043,k-a*.36)
    }
    if(id==='amp'){
      for(let i=0;i<12;i++)box(g,k*.698,1.844,-.78+i*.139,.583,.163,.068,m.black,.022)
    }
  }
  if(id==='spectrum'){
    box(g,-.198,1.028,.989,1.566,.809,.088,m.black,.044)
    for(const k of side) {
      const y=1.034+.221*k
      const dial=group(g,.766,y,.987)
      cyl(dial,0,0,.053,.181,.11,m.black)
      cyl(dial,0,0,.13,.149,.091,m.steel)
      cyl(dial,0,0,.182,.113,.028,m.rubber)
      box(dial,k*.051,.069,.203,.023,.055,.018,m.white,.006).rotation.z=-k*.56
      cyl(g,.404,y,.99,.04,.041,k===1?m.cold:m.hot)
    }
  } else label(g,0,.979,.98,2.119,1.046,faceArt(s))
  const hasTop=id!=='filter'&&id!=='spectrum'
  const topLabel=label(g,0,1.771,hasTop?.628:0,hasTop?1.384:1.853,hasTop?.312:1.08,paint(836,482,c=>{
    if(hasTop) {
      text(c,id==='splitter'?'LOAD  '+(3-(s.params?.port||1)):id==='mixer'?'LO':'＋15 V   GND',418,240,259,'#eaf4f2',760)
      return
    }
    text(c,modelCodes[id]||titles[id],418,152,122,'#fff',770)
    text(c,typeof s.band==='string'?s.band:names[id],418,273,73,'#e7f2ff',761)
    c.fillStyle='#f7ffff';c.fillRect(136,377,482,11)
    c.beginPath();c.moveTo(600,338);c.lineTo(697,382);c.lineTo(600,426);c.fill()
  }))
  topLabel.rotation.x=-PI/2
  if(id==='amp'||id==='mixer') {
    const n=group(g,0,1.766,0);n.rotation.x=-PI/2
    const count=id==='mixer'?1:2
    for(let i=0;i<count;i++) {
      const x=i*.44-(count-1)*.22
      cyl(n,x,0,.041,.155,.083,m.black)
      cyl(n,x,0,.109,.14,.124,m.steel)
      cyl(n,x,0,.224,.131,.146,i?m.black:id==='amp'?m.red:m.brass)
      cyl(n,x,0,.317,.084,.058,m.darkSteel)
      cyl(n,x,0,.348,.045,.014,m.slot)
    }
    if(id==='mixer') {
      box(g,0,2.216,0,1.33,.28,.572,m.rubber,.054)

    }
  } else if(id==='splitter') {
    const n=group(g,0,1.768,0);n.rotation.x=-PI/2
    socket(n,m,m.cold)
    cyl(n,0,0,.291,.241,.287,m.gold,6)
    cyl(n,0,0,.517,.233,.248,m.rubber)
    ridges(n,.531,.231,.197,m.edge,30,.021,.018)
    cyl(n,0,0,.673,.239,.058,m.steel)
    label(n,0,0,.705,.36,.212,paint(280,165,c=>text(c,'50 Ω',140,82,96,'#172b33',267)))
  }
}
function pad(g,m) {
  for(const k of side)box(g,.893*k,.431,0,.25,.464,.817,m.edge,.048)
  const n=group(g,0,.95,0);n.rotation.y=PI/2
  cyl(n,0,0,0,.519,1.881,m.darkSteel,48)
  cyl(n,0,0,0,.538,1.521,m.black,48)
  for(const k of side) {
    cyl(n,0,0,k*1.066,.322,.432,m.chrome,6)
    for(let i=0;i<4;i++)cyl(n,0,0,k*(.675+.087*i),.562,.069,m.steel,48)
    cyl(n,0,0,k*.603,.551,.073,m.amber,48)
  }
  nameplate(g,1.009,.544,1.14,.409,'10 dB','VAT-10A+','#f5f9fa','#131e23')
}
function openBoard(g,m,s) {
  const id=s.device
  box(g,0,.432,0,2.444,.394,1.723,m.edge,.069)
  box(g,0,.641,0,2.48,.092,1.761,m.green,.039)
  for(const k of side) {
    const block=group(g,1.094*k,.935,0);block.rotation.y=k*PI/2
    box(block,0,0,0,.628,.544,.337,m.steel,.052)
    for(const a of side) {
      const n=group(g,1.068*k,.691,a*.688)
      n.rotation.x=-PI/2;screw(n,0,0,0,m,.067,k*a+.05)
    }
  }
  if(id==='resonator') {
    const wire=[[-.943,.95,0],[-.774,.95,0]]
    for(let j=0;j<=140;j++) {
      const theta=j*2*PI/20
      wire.push([-.758+j*.0072,1.246-.296*Math.cos(theta),.296*Math.sin(theta)])
    }
    wire.push([.445,.95,0])
    path(g,wire,.043,m.coil,185)
    box(g,.638,.935,0,.27,.458,.451,m.amber,.051)
    for(const k of side)box(g,.638+.189*k,.937,0,.118,.493,.461,m.steel,.031)
    box(g,.896,.951,0,.138,.087,.09,m.brass,.022)
    nameplate(g,.43,.866,1.896,.292,'SERIES   R · L · C','')
  } else {
    // A cutaway of the line from both end launches, dielectric and inner conductor exposed.
    const n=group(g,0,.954,0);n.rotation.y=PI/2
    cyl(n,0,0,0,.073,1.87,m.brass)
    for(const k of side) {
      cyl(n,0,0,k*.655,.152,.612,m.face)
      cyl(n,0,0,k*.769,.189,.401,m.gold)
      cyl(n,0,0,k*.883,.213,.208,m.rubber)
      for(let j=0;j<7;j++)cyl(n,0,0,k*(.582+j*.031),.194,.016,m.brass)
    }
    for(let j=0;j<31;j++)box(g,(j-15)*.061,.692,.601,.012,.009,j%5===0?.244:.11,m.face,0)
    nameplate(g,.43,.866,1.999,.296,'TRANSMISSION LINE','')
  }
}
function loadBox(g,m) {
  box(g,0,.973,0,2.526,1.469,1.794,m.edge,.081)
  box(g,0,.967,.893,2.411,1.344,.069,m.body,.029)
  for(const k of side) {
    const n=group(g,k*.577,1.022,.928)
    cyl(n,0,0,.05,.351,.088,m.black)
    cyl(n,0,0,.159,.289,.23,m.rubber)
    ridges(n,.156,.285,.203,m.edge,26,.033,.018)
    cyl(n,0,0,.283,.257,.036,m.steel)
    cyl(n,0,0,.307,.199,.024,k===-1?m.blue:m.green)

    for(const j of side)screw(g,k*1.063,.964+j*.529,.933,m,.051,k+j+.32)
  }
  nameplate(g,.517,.935,1.813,.238,'R               X','')
  nameplate(g,1.499,.935,1.941,.19,'VARIABLE LOAD','')
}
function dipole(g,m) {
  box(g,0,.496,0,2.208,.527,1.37,m.edge,.078)
  box(g,-.987,.802,0,.559,.705,.559,m.steel,.062)
  nameplate(g,.495,.69,1.857,.37,'DIPOLE','')
  path(g,[[-.91,.951,0],[-.523,.957,0],[-.213,1.316,0],[0,1.963,0]],.054,m.black)
  box(g,0,1.954,0,.274,.145,.254,m.rubber,.048)
}
function field(g,s,m,ready) {
  const len=s.params?.length||60,diam=s.params?.diameter||1
  const R=diam*.019+.006,L=len*.016
  const center=group(g,0,1.955,0)
  const p=group(center);p.rotation.x=-PI/2
  for(const k of side) {
    cyl(p,0,0,k*(L/2+.033),R,L-.061,m.brass)
    cyl(p,0,0,k*.114,.072,.101,m.chrome)
  }
  if(!ready)return
  // Free-space far-field magnitude, normalized to broadside, with θ from the element axis.
  const u=PI*len*(s.freq||2400)/299792.458
  const points=[]
  for(let j=0;j<=36;j++){
    const t=j*PI/36,sn=Math.sin(t),cs=Math.cos(t)
    const r=(j===0||j===36)?0:1.53*Math.abs((Math.cos(u*cs)-Math.cos(u))/((1-Math.cos(u))*sn))
    points.push(new T.Vector2(r*sn,r*cs))
  }
  points.reverse()
  const mesh=new T.LatheGeometry(points,48)
  put(center,mesh,new T.MeshBasicMaterial({color:0x3bf4ce,transparent:true,depthWrite:false,opacity:.135,side:T.DoubleSide}))
  const vertices=[]
  for(let i=0;i<48;i++){
    for(let j=0;j<36;j++) {
      if(i%3===0)vertices.push(i*37+j,i*37+j+1)
      if(j%3===0)vertices.push(i*37+j,(i+1)*37+j)
    }
  }
  const grid=mesh.clone()
  grid.setIndex(vertices)
  center.add(new T.LineSegments(grid,new T.LineBasicMaterial({color:0x7cfff1,transparent:true,opacity:.42,depthWrite:false})))
}
function auxiliaryDisplay(g,s) {
  if(s.device==='spectrum'){
    const f=s.params?.rf??925,delta=s.params?.spacing??5
    label(g,-.198,1.028,.55,1.47,.71,paint(612,294,c=>{
      c.fillStyle='#091823';c.fillRect(0,0,612,294)
      const face='Menlo,Consolas,monospace'
      text(c,'CW  /  MHz           dBm',306,42,35,'#95b8c7',548,'center',face)
      for(let i=0;i<2;i++) {
        const col=i?'#ffbd71':'#70ffdf',y=127+i*101
        text(c,f+i*delta,42,y,86,col,264,'left',face)
        text(c,Number((s.power-6*i).toFixed(1)),572,y,78,col,235,'right',face)
      }
    }))
  } else if(s.device==='mixer') {
    nameplate(g,2.228,-.199,1.18,.215,'LO  '+(s.params?.lo??130)+' MHz','','#64f7dc','#061623')
  }
}
function buildDevice(g,m,s) {
  const mount=group(g,0,0,enclosed(s.device)?-.488:0)
  stand(mount,m)
  switch(s.device) {
    case 'pad': pad(g,m);break
    case 'line':case 'resonator': openBoard(g,m,s);break
    case 'antenna': dipole(g,m);break
    case 'load': loadBox(g,m);break
    default: moduleBox(mount,m,s)
  }
  for(const k of side) {
    if(k===1&&onePort(s.device)||k===-1&&s.device==='spectrum')continue
    const n=group(g,k*1.295,.95,0);n.rotation.y=k*PI/2
    socket(n,m,k<0?m.hot:m.cold)
  }
  batch(g)
}
function cableJacket(col) {
  const tex=paint(512,128,(c,w,h)=>{
    c.fillStyle=col;c.fillRect(0,0,w,h)
    for(let j=-9;j<43;j++)for(const s of side) {
      c.lineWidth=4;c.strokeStyle=s===1?'rgba(14,12,3,.24)':'rgba(255,255,244,.19)'
      c.beginPath();c.moveTo(j*16,0);c.lineTo(j*16+h*s,h);c.stroke()
    }
  })
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.repeat.set(8,1)
  const mat=finish(0xffffff,.08,.38)
  mat.map=tex
  mat.emissive.set(col);mat.emissiveIntensity=.12
  return mat
}
function cable(g,m,i) {
  const q=group(g)
  const p=i?output:input, k=i?1:-1,accent=i?m.teal:m.orange
  plug(group(q,p.x,p.y,p.z),m,accent)
  const port=atDut(k*1.295,.95)
  const n=group(q,port.x,port.y,port.z)
  n.rotation.y=dutAngle+k*PI/2
  plug(n,m,accent)
  const pts=i?[
    [5.254,.918,-1.508],[5.57,.689,-1.346],[5.613,.399,-.656],[5.28,.185,.684],
    [4.883,.116,1.402],[4.201,.096,1.845],[2.747,.094,2.126],[1.15,.096,2.528],
    [.083,.099,2.633],[-.67,.122,2.542],[-1.115,.209,2.244],[-1.427,.583,1.817],[-1.489,.821,1.369]
  ]:[
    [1.026,.79,1.052],[.241,.546,1.912],[-.82,.558,2.369],[-1.77,.192,2.778],[-2.752,.091,2.783],
    [-3.581,.199,2.478],[-3.922,.579,1.842],[-3.979,.827,1.378]
  ]
  const arr=[atDut(k*2.025,.95),...pts.map(a=>V(...a)),V(p.x,p.y,p.z+.724)]
  if(!i)arr.reverse()
  const curve=new T.CatmullRomCurve3(arr)
  const mat=cableJacket(i?'#00d5cb':'#ff6812')
  mat.map.repeat.x=curve.getLength()*1.54
  put(q,new T.TubeGeometry(curve,135,.084,16,false),mat)
  batch(q)
  const pulses=[]
  const light=new T.MeshBasicMaterial({color:i?0xa4fff0:0xffe9b2})
  for(let j=0;j<(i?4:2);j++)pulses.push(cyl(g,0,0,0,.087,.118,light,20))
  return {curve,highlight(active){mat.emissiveIntensity=active?.52:.12},animate(t,running){
    pulses.forEach((p,j)=>{
      p.visible=running
      if(!running)return
      const u=(t*1.54/curve.getLength()+j/pulses.length)%1
      p.position.copy(curve.getPointAt(u))
      p.quaternion.setFromUnitVectors(V(0,0,1),curve.getTangentAt(u))
    })
  }}
}
// The anti-static mat is also a soft contact-shadow atlas. Repaint it only
// when the wiring changes, avoiding expensive dynamic shadow maps on mobile.
function paintMat(c,lines,kind) {
  const n=c.canvas.width,s=n/30
  c.fillStyle='#111d28';c.fillRect(0,0,n,n)
  c.save()
  c.translate(n/2,n/2);c.scale(s,s)
  const light=c.createRadialGradient(1.08,-.54,.4,0,0,13)
  light.addColorStop(0,'#2f4754');light.addColorStop(.5,'#1a303f');light.addColorStop(1,'#111d28')
  c.fillStyle=light;c.fillRect(-15,-15,30,30)
  for(let j=-37;j<=37;j++){
    const p=.375*j
    const v=(1-Math.min(1,p*p/184))
    c.lineWidth=(j%4===0?1.36:.93)/s
    c.strokeStyle='rgba(114,207,219,'+(v*(j%4===0?.214:.107))+')'
    c.beginPath();c.moveTo(p,-14);c.lineTo(p,14)
    c.moveTo(-14,p);c.lineTo(14,p);c.stroke()
  }
  for(let i=-6;i<=6;i++)for(let j=-6;j<=6;j++) {
    c.strokeStyle='rgba(154,220,227,.36)';c.lineWidth=.016
    c.beginPath();c.moveTo(1.5*i-.066,1.5*j);c.lineTo(1.5*i+.066,1.5*j)
    c.moveTo(1.5*i,1.5*j-.066);c.lineTo(1.5*i,1.5*j+.066);c.stroke()
  }
  const depth=(x,z,w,h,alpha,blur,angle=0)=>{
    c.save()
    c.translate(x,z);c.rotate(angle)
    c.shadowColor='rgba(0,5,9,'+alpha+')'
    c.shadowBlur=blur*s;c.shadowOffsetY=n
    c.fillStyle='black'
    c.translate(-n/s*Math.sin(angle),-n/s*Math.cos(angle))
    c.fillRect(-w/2,-h/2,w,h);c.restore()
  }
  depth(-1.89,-1.315,6.36,3.31,.8,.66)
  depth(-2.176,-.999,6.12,2.89,.91,.232)
  for(const k of side)for(const t of side)depth(-2.2+k*2.64,-1.01+1.09*t,.66,.56,.91,.088)
  const foot=atDut(0,0,enclosed(kind)?-.488:0)
  depth(foot.x+.29,foot.z-.2,2.84,2.24,.81,.48,-dutAngle)
  depth(foot.x,foot.z,2.64,1.952,.94,.139,-dutAngle)
  for(const crv of lines) {
    if(!crv)continue
    const pts=crv.getSpacedPoints(116)
    for(const k of [0,1]) {
      c.shadowOffsetY=n
      c.strokeStyle='#000';c.lineCap='round'
      for(let j=0;j<pts.length-1;j++) {
        const a=pts[j],b=pts[j+1]
        c.lineWidth=.132+a.y*.044
        c.shadowBlur=s*(k?.075+.21*a.y:.035+.12*a.y)
        c.shadowColor='rgba(0,4,6,'+(k?.58:.65)*(1.015-a.y*.65)+')'
        c.beginPath();c.moveTo(a.x+.125*a.y,a.z-.12*a.y-n/s);c.lineTo(b.x+.125*b.y,b.z-.12*b.y-n/s);c.stroke()
      }
    }
  }
  c.restore()
}
export function createBench(host,onPick=()=>{},onTune=null) {
  const renderer=new T.WebGLRenderer({antialias:true,alpha:false,powerPreference:'low-power'})
  const canvas=renderer.domElement
  Object.assign(canvas.style,{width:'100%',height:'100%',display:'block',touchAction:'none',cursor:'grab',userSelect:'none'})
  canvas.setAttribute('aria-label','3D RF bench. Drag or press arrow keys to orbit. Use + and − to zoom. Home resets the view.')
  canvas.tabIndex=0
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(18,2,.15,70)
  const m=materials(),keep=new Set(Object.values(m))
  const env=softboxes()
  scene.environment=env;scene.environmentIntensity=1.02
  scene.background=new T.Color(0x111d28)
  const sun=(color,intensity,x,y,z)=>{
    const obj=new T.DirectionalLight(color,intensity)
    obj.position.set(x,y,z);scene.add(obj)
  }
  scene.add(new T.HemisphereLight(0xe8f5ff,0x506778,.71))
  sun(0xfff4df,1.61,-3,6,4.5)
  sun(0xeffaff,1.1,4,2,6)
  sun(0x8ed9ff,1.76,2.3,4,-4)
  const mat=paint(2048,2048,()=>{})
  const floor=put(scene,new T.PlaneGeometry(30,30),new T.MeshBasicMaterial({map:mat}))
  floor.rotation.x=-PI/2
  const screen=buildInstrument(group(scene),m)
  const needle=group(scene,.308,1.351,.85)
  box(needle,0,.228,0,.033,.104,.013,m.black,.006)
  const device=group(scene),pattern=group(scene),loadDial=group(scene),auxiliary=group(scene)
  const loadIndicators=side.map(k=>{
    const g=group(loadDial,k*.577,1.022,1.256)
    box(g,0,.169,0,.028,.091,.016,m.white,0)
    return g
  })
  for(const n of [device,pattern,loadDial,auxiliary]){n.position.copy(dutPosition);n.rotation.y=dutAngle}
  const cables=[group(scene),group(scene)]
  const paths=cables.map((g,i)=>cable(g,m,i))
  const ports=[
    ['out',input.clone().add(V(0,0,.303)),0,'P1'],['dutIn',atDut(-1.612,.95),0,'IN'],
    ['in',output.clone().add(V(0,0,.303)),1,'P2'],['dutOut',atDut(1.673,.95),1,'OUT']
  ]
  const knobs=V(.308,1.351,.839)
  const overlay=document.createElement('div')
  Object.assign(overlay.style,{position:'absolute',inset:'0',overflow:'hidden',pointerEvents:'none'})
  const buttons=ports.map(([id,pos,i,txt])=>{
    const button=document.createElement('button')
    button.type='button';button.textContent=txt
    const col=i?'#55eedb':'#ff9b58'
    button.setAttribute('aria-label',['out','in'].includes(id)?'Analyzer '+txt:'Device '+txt)
    Object.assign(button.style,{position:'absolute',left:0,top:0,width:'37px',height:'33px',padding:0,
      font:'bold 11px/1.1 Arial,sans-serif',border:'2px solid '+col,background:'#0b1a26ed',color:col,
      borderRadius:'16px',boxShadow:'0 0 0 5px '+col+'24,0 3px 10px #00122099',pointerEvents:'auto',cursor:'pointer'})
    button.onclick=()=>onPick(id)
    button.style.display='none'
    overlay.append(button)
    return button
  })
  const ray=new T.Raycaster()
  let width=0,height=0,scale=1,el=24*rad,yaw=11*rad,disposed=false,visible=true
  let state={},lastKind='',lastPort=1,lastField='',lastAux='',live=false,raf=0,lastTime=0
  const project=v=>{
    const p=v.clone().project(camera)
    return [(p.x+1)*width/2,(1-p.y)*height/2]
  }
  function hasPath(i){return i?!onePort(state.device):state.device!=='spectrum'}
  function showPorts() {
    ports.forEach(([id,pos,i],j)=>{
      const b=buttons[j],active=id===state.selected
      const show=hasPath(i)&&(!cables[i].visible||active)
      b.style.display=show?'block':'none'
      b.setAttribute('aria-label',(['out','in'].includes(id)?(state.zh?'分析儀 ':'Analyzer '):(state.zh?'待測元件 ':'Device '))+b.textContent)
      if(!show)return
      const [x,y]=project(pos)
      b.style.transform='translate('+Math.round(x-18.5)+'px,'+Math.round(y-16.5)+'px)'
      b.style.outline=active?'2px solid white':''
      b.style.outlineOffset='3px'
    })
  }
  function render(t=performance.now(),force=true) {
    if(disposed||!visible||!width||!height||!state.device)return
    // The host initializes playing from prefers-reduced-motion and offers an explicit override.
    const active=live&&!document.hidden
    if(force||!active||t-lastTime>=33) {
      paths.forEach(a=>a.animate(t/1000,active))
      renderer.render(scene,camera);lastTime=t
    }
    if(active&&!raf)raf=requestAnimationFrame(time=>{raf=0;render(time,false)})
  }
  const invalidate=()=>render()
  function position(){
    if(!width||!height)return
    const aspect=width/height,distance=18
    const baseHeight=Math.max(6.37,12.12/aspect)
    const fitOrbit=1+.29*clamp((Math.abs(Math.sin(yaw))-.2)/.8,0,1)+.12*clamp((el-.65)/.6,0,1)
    camera.aspect=aspect;camera.fov=2*Math.atan(baseHeight*fitOrbit/(2*distance*scale))/rad
    const center=V(.14,1.46,.36)
    camera.position.set(distance*Math.sin(yaw)*Math.cos(el),distance*Math.sin(el),distance*Math.cos(yaw)*Math.cos(el)).add(center)
    camera.lookAt(center)
    camera.updateProjectionMatrix();camera.updateMatrixWorld()
    showPorts();render()
  }
  function resize(){
    if(disposed)return
    const w=host.clientWidth,h=host.clientHeight
    if(!w||!h||w===width&&h===height)return
    width=w;height=h
    renderer.setPixelRatio(clamp(window.devicePixelRatio||1,1,2))
    renderer.setSize(width,height,false)
    position()
  }
  function update(s) {
    if(disposed)return
    state=s
    const a11y=s.zh?'3D 射頻實驗桌。拖曳或使用方向鍵旋轉，按加減鍵縮放，按 Home 恢復視角。按 1 或 2 選擇對應連接埠，按 Enter 檢視元件。':'3D RF bench. Drag or press arrow keys to orbit. Use + and − to zoom. Home resets the view. Press 1 or 2 to select the corresponding ports. Enter opens device details.'
    if(canvas.getAttribute('aria-label')!==a11y)canvas.setAttribute('aria-label',a11y)
    const movedMat=enclosed(lastKind)!==enclosed(s.device)
    if(lastKind!==s.device||s.device==='splitter'&&lastPort!==(s.params?.port||1)) {
      lastPort=s.params?.port||1
      disposeGroup(device,keep);disposeGroup(pattern,keep)
      buildDevice(device,m,s)
      lastField='';lastKind=s.device
    }
    let ready=true,changed=!mat.userData.painted
    for(let i=0;i<2;i++) {
      const plugged=hasPath(i)&&Boolean(s.connected?.[i])
      if(hasPath(i)&&!plugged)ready=false
      if(cables[i].visible!==plugged)changed=true
      cables[i].visible=plugged
    }
    if(changed||movedMat) {
      paintMat(mat.image.getContext('2d'),paths.map((p,i)=>cables[i].visible?p.curve:null),s.device)
      mat.needsUpdate=true;mat.userData.painted=true
    }
    const auxKey=s.device==='spectrum'?[s.device,s.params?.rf,s.params?.spacing,s.power].join('/'):
      s.device==='mixer'?s.device+s.params?.lo:''
    if(auxKey!==lastAux){
      disposeGroup(auxiliary,keep);auxiliaryDisplay(auxiliary,s);lastAux=auxKey
    }
    loadDial.visible=s.device==='load'
    if(loadDial.visible){
      loadIndicators[0].rotation.z=(140-280*(s.params?.r??100)/250)*rad
      loadIndicators[1].rotation.z=-140*(s.params?.x??50)/150*rad
    }
    if(s.device==='antenna') {
      const key=[s.freq,s.params?.length,s.params?.diameter,ready].join('/')
      if(key!==lastField) {
        disposeGroup(pattern,keep)
        field(pattern,s,m,ready);lastField=key
      }
    }
    live=ready&&s.playing
    needle.rotation.z=(138-276*(s.fraction||0))*rad
    drawScreen(screen,s,ready)
    showPorts()
    render()
  }
  function reset(){scale=1;el=24*rad;yaw=11*rad;position()}
  function zoom(factor){scale=clamp(scale*factor,.69,2.53);position()}
  function orbit(dx,dy){yaw+=dx;el=clamp(el+dy,.1,1.43);position()}
  function setPointerRay(e) {
    const r=canvas.getBoundingClientRect()
    ray.setFromCamera(new T.Vector2(2*(e.clientX-r.left)/r.width-1,1-2*(e.clientY-r.top)/r.height),camera)
  }
  function screenFraction() {
    if(!onTune||state.metric==='Smith'||!state.trace?.length||!cables.every((g,i)=>g.visible||!hasPath(i)))return null
    if(ray.ray.direction.z>=-1e-5)return null
    const point=ray.ray.intersectPlane(new T.Plane(V(0,0,1),-.585),V())
    if(!point||point.x< -4.857||point.x> -1.197||point.y<1.239||point.y>2.845)return null
    return clamp(((point.x+4.857)/3.66*1024-81)/905,0,1)
  }
  function tune(fraction) {
    if(!onTune||!state.trace?.length||!Number.isFinite(fraction))return
    const a=state.trace[0].f,b=state.trace[state.trace.length-1].f
    onTune(a+clamp(fraction,0,1)*(b-a))
  }
  function hit(e){
    const r=canvas.getBoundingClientRect()
    const x=(e.clientX-r.left)*width/r.width,y=(e.clientY-r.top)*height/r.height
    const near=(v,radius)=>{const [u,vv]=project(v);return Math.hypot(u-x,vv-y)<radius}
    const radius=clamp(Math.min(width/12.05,height/6.1)*.36*scale,15,51)
    for(const [id,p,i] of ports)if(hasPath(i)&&near(p,radius))return id
    if(near(knobs,radius*1.02))return 'knob'
    setPointerRay(e)
    const deviceHit=ray.intersectObject(device,true)[0]
    for(let i=0;i<2;i++)if(cables[i].visible){
      const cableHit=ray.intersectObject(cables[i],true)[0]
      if(cableHit&&(!deviceHit||cableHit.distance<deviceHit.distance))return i?'in':'out'
    }
    if(screenFraction()!=null)return 'screen'
    if(deviceHit)return 'device'
    if(state.device==='antenna'&&ray.intersectObject(pattern,true).length)return 'device'
    return null
  }
  const pointers=new Map()
  let moved=false,origin=null,turning=false,lastHover=null
  function hover(id) {
    if(id===lastHover)return
    lastHover=id
    paths[0].highlight(id==='out'||id==='dutIn')
    paths[1].highlight(id==='in'||id==='dutOut')
    const title={
      device:state.zh?'模型說明':'Device details',screen:state.zh?'按一下選取頻率':'Click to place marker',
      knob:state.zh?'拖曳調整頻率，按一下輸入數值':'Drag to tune · click for direct entry'
    }
    canvas.title=id?(title[id]||(state.zh?'按一下拔除電纜':'Click to unplug cable')):''
    canvas.style.cursor=!id?'grab':id==='knob'&&onTune?'ew-resize':id==='screen'?'crosshair':'pointer'
    render()
  }
  canvas.onpointerleave=()=>{if(!pointers.size)hover(null)}
  function spread(){
    const [a,b]=pointers.values()
    return a&&b?Math.hypot(a.x-b.x,a.y-b.y):0
  }
  canvas.onpointerdown=e=>{
    if(e.button!==0)return
    canvas.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY})
    origin={x:e.clientX,y:e.clientY}
    turning=Boolean(onTune)&&pointers.size===1&&hit(e)==='knob'
    moved=pointers.size>1;canvas.style.cursor='grabbing'
  }
  canvas.onpointermove=e=>{
    const last=pointers.get(e.pointerId)
    if(!last){
      if(e.pointerType!=='touch')hover(hit(e))
      return
    }
    moved=moved||Math.hypot(e.clientX-origin.x,e.clientY-origin.y)>4
    if(!moved)return
    const a=spread()
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY})
    if(a>0){zoom(spread()/a);return}
    const dx=e.clientX-last.x,dy=e.clientY-last.y
    if(turning)tune(state.fraction+(dx-dy)/(e.shiftKey?2400:264))
    else orbit(-dx*.008,dy*.007)
  }
  canvas.onpointerup=e=>{
    if(!pointers.has(e.pointerId))return
    pointers.delete(e.pointerId);canvas.style.cursor='grab'
    if(!moved){
      const id=hit(e)
      if(id==='screen')tune(screenFraction())
      else if(id)onPick(id)
    }
    if(!pointers.size){turning=false;hover(null)}
  }
  canvas.onlostpointercapture=canvas.onpointercancel=e=>{pointers.delete(e.pointerId);canvas.style.cursor='grab'}
  canvas.ondblclick=e=>{if(!hit(e))reset()}
  canvas.onkeydown=e=>{
    const key=e.key
    if(key==='Home')reset()
    else if(key==='Enter')onPick('device')
    else if((key==='1'||key==='2')&&hasPath(Number(key)-1)){
      const pair=key==='1'?['out','dutIn']:['in','dutOut']
      onPick(state.selected===pair[0]?pair[1]:pair[0])
    }
    else if(key==='+'||key==='=')zoom(1.13)
    else if(key==='-')zoom(1/1.13)
    else if(key.startsWith('Arrow'))orbit(key==='ArrowRight'?.14:key==='ArrowLeft'?-.14:0,key==='ArrowUp'?.11:key==='ArrowDown'?-.11:0)
    else return
    e.preventDefault()
  }
  canvas.onwheel=e=>{
    if(lastHover==='knob'&&onTune&&document.activeElement===canvas){
      e.preventDefault();tune(state.fraction-Math.sign(e.deltaY)*(e.shiftKey?.0005:.005));return
    }
    if(!e.ctrlKey&&document.activeElement!==canvas)return
    e.preventDefault();zoom(Math.exp(-clamp(e.deltaY,-125,125)*.0016))
  }
  function dispose(){
    if(disposed)return
    disposed=true
    cancelAnimationFrame(raf)
    ro.disconnect();io?.disconnect()
    document.removeEventListener('visibilitychange',invalidate)
    canvas.removeEventListener('webglcontextrestored',invalidate)
    disposeGroup(scene,keep)
    for(const q of keep)q.dispose()
    env.dispose();renderer.dispose();canvas.remove();overlay.remove()
  }
  const ro=new ResizeObserver(resize)
  const io=typeof IntersectionObserver==='function'?new IntersectionObserver(([item])=>{
    visible=item.isIntersecting
    if(visible)render()
  }):null
  host.append(canvas,overlay)
  ro.observe(host);io?.observe(host)
  document.addEventListener('visibilitychange',invalidate)
  canvas.addEventListener('webglcontextrestored',invalidate)
  resize()
  return {update,reset,zoom,dispose,resize}
}

// Free Bench shares these original meshes and finishes with the guided lab.
export const benchParts = {
  V, clamp, group, put, paint, text, label, box, cyl, ring, path, batch, disposeGroup, softboxes,
  materials, screw, ridges, socket, buildInstrument, drawScreen, buildDevice, field, stand, cableJacket
}
