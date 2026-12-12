// Free Bench renders the circuit's node positions and graph edges, independently
// of the electrical model. Curves, jacket colors and pulse speed are visual cues.
import * as T from '../vendor/three.module.js'
import {benchParts} from './bench3d.js?v=free1'
const {V,clamp,group,put,paint,text,label,box,cyl,ring,path,batch,disposeGroup,softboxes,
  materials,screw,ridges,socket,buildInstrument,drawScreen,buildDevice,field,stand,cableJacket}=benchParts
const pi=Math.PI,rad=pi/180,sides=[-1,1]
const W=60,D=44 // virtual mat pixels per scene unit
const position=(x,y)=>V((x-600)/W,0,(y-340)/D)
const ink='#64f0d3',amber='#ffb560',paper='#edfafb',mono='Menlo, Consolas, monospace'
const colors=['#ff731e','#08cdbd','#7c90ff','#f7ad2f','#e975bc','#7ed8ff','#b8cf40']
const instrument=['source','sa','meter','vna']
const shared=['filter','pad','amp','line','load','antenna','resonator']
const names={
  source:['RF source','訊號源'],vna:['VNA','向量分析儀'],sa:['Spectrum','頻譜儀'],meter:['Power meter','功率計'],
  filter:['SLP-450+','低通濾波器'],pad:['10 dB pad','固定衰減器'],amp:['RF amplifier','放大器'],
  splitter:['Splitter','分配器'],coupler:['Coupler','方向耦合器'],mixer:['Mixer','混頻器'],line:['Line','傳輸線'],cable:['Coax','同軸電纜'],
  resonator:['Resonator','諧振器'],load:['Load','負載'],antenna:['Dipole','偶極天線'],
  gain:['Gain','增益'],loss:['Attenuator','衰減器'],lpf:['Low-pass','低通'],hpf:['High-pass','高通'],
  bpf:['Band-pass','帶通'],custom:['S2P','S2P']
}
const title=(n,zh)=>names[n.type]?.[zh?1:0]||n.type
const num=x=>Number.isFinite(x)?String(+x.toFixed(3)):'—'
const coord=(x,y,z,yaw=0)=>({p:V(x,y,z),d:V(Math.sin(yaw),0,Math.cos(yaw)),yaw})
const port=(k,z=0)=>coord(k*1.295,.95,z,k*pi/2)
function profile(key){
  if(key==='vna')return {w:6.27,h:3.16,d:3.04,ports:{out:coord(-1.78,.835,1.47),in:coord(.71,.835,1.47)}}
  if(key==='sa')return {w:5.54,h:2.97,d:2.78,ports:{in:coord(-1.95,.795,1.39)}}
  if(key==='meter')return {w:4.29,h:2.39,d:2.22,ports:{in:coord(-1.46,.772,1.11)}}
  if(key==='source')return {w:5.16,h:2.78,d:2.68,ports:{out:coord(1.882,.803,1.34)}}
  let z=['filter','amp'].includes(key)?.488:0
  const ports={in:port(-1,z)}
  if(key==='splitter'||key==='coupler'){
    ports.a=port(1,-.521);ports.b=port(1,.521)
  }else if(!['load','antenna'].includes(key))ports.out=port(1,z)
  if(key==='mixer')ports.lo=coord(0,.654,.995)
  const h=({antenna:3.21,amp:2.19,pad:1.52,resonator:1.62,line:1.21,cable:1.53})[key]||1.79
  return {w:2.59,h,d:2,ports}
}
function ports(g,m,p){
  for(const [k,{p:v,yaw}] of Object.entries(p.ports)){
    const n=group(g,v.x,v.y,v.z);n.rotation.y=yaw
    socket(n,m,k==='in'?m.cold:k==='lo'?m.purple:m.hot)
  }
}
function dial(g,m,x,y,z,r,letter){
  const p=group(g,x,y,z);p.scale.setScalar(r/.31)
  cyl(p,0,0,0,.359,.092,m.black)
  cyl(p,0,0,.146,.303,.202,m.rubber)
  ridges(p,.161,.306,.169,m.edge,28,.016,.014)
  cyl(p,0,0,.251,.306,.067,m.chrome,36,.25)
  cyl(p,0,0,.293,.25,.046,m.steel,36,.231)
  ring(p,0,0,.316,.186,.01,m.chrome)
  box(p,.112,.112,.319,.061,.025,.006,m.black,0).rotation.z=pi/4
  if(letter)label(p,0,0,.323,.18,.18,paint(128,128,c=>text(c,letter,64,64,105,'#223340')))
}
function chassis(g,m,n,p){
  const {w,h,d}=p,front=d/2,mid=(h+.21)/2
  const dark=n.type==='meter',sa=n.type==='sa'
  const shell=dark?m.rubber:m.body,panel=dark?m.edge:m.face
  box(g,0,mid,-.08,w-.165,h-.26,d-.17,shell,.117,3)
  box(g,0,mid,front-.213,w,h-.18,.308,m.rubber,.122,3)
  box(g,0,mid,front-.076,w-.188,h-.374,.153,panel,.068,3)
  box(g,0,mid,-front+.116,w-.046,h-.26,.235,m.edge,.085)
  for(const k of sides){
    for(const j of sides) {
      box(g,k*(w/2-.418),.128,j*(front-.413),.485,.245,.404,m.black,.066)
      screw(g,k*(w/2-.244),mid+j*(h/2-.331),front+.006,m,.047,k*j)
    }
    box(g,k*(w/2-.103),mid,front-.161,.211,h-.16,.421,m.edge,.069)
    for(let j=0;j<14;j++)box(g,k*w*.232+(j-6.5)*.09,h-.023,-.25,.037,.011,.801,m.edge,0)
    for(let j=0;j<11;j++)box(g,k*(w/2-.08),mid,(j-5)*.116-.167,.01,.936,.05,m.rubber,0)
  }
  const pw=w-(dark?1.673:1.976),ph=h-1.475,x=-w/2+pw/2+.424,y=h-ph/2-.398
  box(g,x,y,front+.047,pw+.185,ph+.178,.12,m.black,.056)
  const screen=paint(896,384,()=>{})
  label(g,x,y,front+.111,pw,ph,screen)
  const caption=dark?'RF  POWER   METER':sa?'SPECTRUM   ANALYZER':'RF   SIGNAL   GENERATOR'
  label(g,dark?.399:sa?.131:-.318,.719,front+.009,dark?1.371:1.975,.526,paint(660,180,c=>{
    text(c,'VECTOR',330,54,77,dark?paper:'#203648',632)
    text(c,caption,330,135,48,dark?'#bbdfdf':'#12546b',632)
  }))
  const dx=w/2-(dark?.81:.93),dy=h-(dark?.697:.817)
  dial(g,m,dx,dy,front+.024,dark?.283:.348)
  const rows=sa?3:dark?2:1
  for(let j=0;j<rows;j++)for(let i=0;i<3;i++){
    const x=dx+(i-1)*.311,y=dy-.625-j*.231
    box(g,x,y,front+.031,.253,.169,.074,m.black,.023,1)
    box(g,x,y,front+.079,.224,.142,.072,i===0&&j===0?m.tint:i===2&&j===0?m.amber:m.keycap,.023,1)
  }
  const light=sa?w/2-.713:dark?w/2-.758:-w/2+.773
  cyl(g,light,.722,front+.031,.145,.077,m.black)
  ring(g,light,.722,front+.075,.084,.018,m.live)
  box(g,light,.802,front+.088,.032,.104,.009,m.live,0)
  const portName=sa||dark?'RF IN':'RF OUT',portX=sa||dark?-w/2+1.424:w/2-1.435
  label(g,portX,.782,front+.008,.773,.301,paint(317,139,c=>{
    text(c,portName,158,40,61,dark?paper:'#20304a',278)
    text(c,'50 Ω',158,104,46,dark?ink:'#14616a',202)
  }))
  ports(g,m,p)
  batch(g)
  return screen
}
function panel(g,m,n,p){
  const id=n.type
  const color=({lpf:m.blue,hpf:m.purple,bpf:m.tint,gain:m.red,loss:m.darkSteel,custom:m.navy,
    splitter:m.green,coupler:m.amber,mixer:m.purple,cable:m.side})[id]||m.edge
  stand(g,m)
  if(id==='cable'){
    box(g,0,.455,0,2.493,.43,1.73,m.edge,.069)
    const points=[[-1.24,.949,0],[-1.11,.949,0],[-1.026,.88,.133]]
    for(let i=0;i<=153;i++){
      const a=pi+i*2*pi/34
      points.push([.998*Math.cos(a),.795+.00434*i,.748*Math.sin(a)])
    }
    points.push([1.088,1.102,-.118],[1.237,.949,0])
    path(g,points,.071,m.amber,184,9)
    for(const k of sides){
      box(g,1.132*k,.822,0,.279,.558,.492,m.steel,.036)
      box(g,0,1.09,k*.744,.167,.853,.237,m.black,.045)
    }
  }else{
    box(g,0,.918,0,2.55,1.391,1.956,color,.081)
    box(g,0,1.568,0,2.538,.068,1.971,m.black,.026)
    box(g,0,1.678,0,2.59,.165,2.023,color,.054)
    box(g,0,1.754,0,2.462,.032,1.873,m.steel,.016)
    box(g,0,1.769,0,2.413,.027,1.814,color,.013)
    for(const j of sides)for(const k of sides){
      const s=group(g,j*1.047,1.782,k*.726);s.rotation.x=-pi/2
      screw(s,0,0,0,m,.074,j*.5+k)
      screw(g,j*1.104,.927+k*.458,.982,m,.049,j*.24+k)
    }
    if(id==='coupler'){
      // Recessed charcoal lid and machined flanges on the sampling head.
      box(g,0,1.785,0,1.954,.031,1.415,m.black,.014)
      box(g,0,.951,.989,2.065,.78,.036,m.rubber,.017)
      for(const j of sides){
        box(g,0,.952+j*.363,1.009,1.937,.022,.007,m.brass,0)
        const cap=group(g,-1.258,.95,0);cap.rotation.y=-pi/2
        box(cap,0,j*.317,0,.627,.042,.071,m.steel,.017)
      }
      for(const lead of Object.values(p.ports)){
        const base=group(g,lead.p.x,lead.p.y,lead.p.z)
        base.rotation.y=lead.yaw
        box(base,0,0,-.017,.55,.54,.052,m.darkSteel,.023)
        for(const k of sides)screw(base,.209*k,.204*k,.011,m,.037)
      }
    }
    const icon=paint(720,400,c=>{
      c.strokeStyle='#e2ffff';c.fillStyle='#e2ffff';c.lineWidth=12;c.lineJoin='round';c.lineCap='round'
      c.beginPath()
      if(id==='coupler'){
        // A carries the through signal. B samples the forward-travelling wave.
        c.moveTo(46,202);c.lineTo(140,202);c.lineTo(229,100);c.lineTo(635,100)
        c.moveTo(579,60);c.lineTo(635,100);c.lineTo(579,140);c.stroke()
        c.beginPath();c.strokeStyle=amber;c.setLineDash([18,21])
        c.moveTo(263,124);c.lineTo(427,277);c.stroke()
        c.setLineDash([]);c.beginPath()
        c.moveTo(216,296);c.lineTo(635,296)
        c.moveTo(579,256);c.lineTo(635,296);c.lineTo(579,336)
        text(c,'IN',90,143,62,paper)
        text(c,'A',684,101,74,ink)
        text(c,'B',684,297,74,amber)
      }else if(id==='splitter'){
        c.moveTo(65,200);c.lineTo(265,200);c.lineTo(455,66);c.lineTo(640,66)
        c.moveTo(265,200);c.lineTo(455,334);c.lineTo(640,334)
        text(c,'A',603,134,61);text(c,'B',603,266,61)
      }else if(id==='mixer'){
        c.arc(360,170,126,0,pi*2)
        for(const k of sides){
          c.moveTo(360+k*126,170);c.lineTo(360+k*300,170)
          c.moveTo(270,170+k*90);c.lineTo(450,170-k*90)
        }
        c.moveTo(360,296);c.lineTo(360,365)
        text(c,'LO',441,354,57)
      }else if(['lpf','hpf','bpf'].includes(id)){
        let high=id==='lpf'
        c.moveTo(60,high?69:335);c.lineTo(208,high?69:335);c.lineTo(322,69)
        c.lineTo(424,69);c.lineTo(538,id==='hpf'?69:335);c.lineTo(662,id==='hpf'?69:335)
      }else if(id==='gain'){
        c.moveTo(202,48);c.lineTo(533,202);c.lineTo(202,353);c.closePath()
        c.moveTo(62,202);c.lineTo(202,202);c.moveTo(533,202);c.lineTo(657,202)
      }else if(id==='loss'){
        c.rect(199,88,324,225);c.moveTo(672,202);c.lineTo(523,202);c.moveTo(60,202);c.lineTo(199,202)
        c.moveTo(238,273);c.lineTo(493,121)
      }else text(c,'S₂₁',360,202,209,paper)
      c.stroke()
    })
    label(g,0,id==='coupler'?1.805:1.789,0,1.804,1.267,icon).rotation.x=-pi/2
    if(id==='gain')for(const k of sides)for(let j=0;j<8;j++)box(g,k*1.02,1.853,j*.144-.502,.211,.193,.069,m.rubber,.022)
  }
  ports(g,m,p)
  batch(g)
  const screen=paint(696,216,()=>{})
  label(g,0,id==='cable'?.455:id==='mixer'?1.224:.951,id==='cable'?.877:id==='coupler'?1.014:.984,2.036,id==='cable'?.337:id==='mixer'?.446:.691,screen)
  return screen
}
function createModel(parent,m,n){
  const g=group(parent),p=profile(n.type),type=n.type
  let screen=null
  if(type==='vna'){
    screen=buildInstrument(group(g,2.2,0,1),m)
  }else if(instrument.includes(type))screen=chassis(g,m,n,p)
  else if(shared.includes(type)){
    const root=group(g,0,0,type==='filter'||type==='amp'?.488:0)
    buildDevice(root,m,{device:type,params:n.params,band:type==='filter'?'DC – 400 MHz':'15 V'})
  }else screen=panel(g,m,n,p)
  const dynamic=group(g)
  return {g,p,screen,dynamic,kind:type,id:n.id,setting:null}
}

function display(item,n,s,m,keep){
  const p=n.params||{},type=n.type
  const target=s.receiver===n.id
  const r=target?(s.measurement||{}):(s.monitors?.[n.id]||s.measurement||{})
  const monitored=target||Boolean(s.monitors?.[n.id])
  const trace=(target&&r.series?.find(q=>q.key===s.metric))||r.series?.[0]
  if(type==='antenna'||type==='load'){
    const f=r.tones?.[0]?.f||s.marker
    const ready=type==='antenna'&&monitored&&!r.error&&f>=1800&&f<=3000
    const code=JSON.stringify([p,ready,ready?f:0])
    if(item.setting===code)return
    item.setting=code
    disposeGroup(item.dynamic,keep)
    if(type==='antenna')field(item.dynamic,{params:p,freq:f},m,ready)
    else for(const k of sides){
      const d=group(item.dynamic,k*.577,1.022,1.256)
      d.rotation.z=k<0?(140-280*(p.r??100)/250)*rad:-140*(p.x??0)*rad/150
      box(d,0,.169,0,.028,.091,.016,m.white,.006)
    }
    return
  }
  if(!item.screen)return
  const tex=item.screen,c=tex.image.getContext('2d')
  const {width:w,height:h}=tex.image
  const value=r.levels?.[n.id]||''
  if(type==='sa'||type==='vna'){
    const active=monitored&&!r.error&&trace?.points?.length>1
    const pts=active?trace.points:[]
    const lo=pts[0]?.x??0,span=(pts[pts.length-1]?.x??1)-lo||1
    const freq=(target?s.marker:null)??p.freq??p.center
    let marker
    for(const q of pts)if(!marker||Math.abs(freq-q.x)<Math.abs(freq-marker.x))marker=q
    const metric=({spectrum:'Power',phase:'Phase'})[trace?.key]||trace?.key?.toUpperCase()||type.toUpperCase()
    const reading=Number.isFinite(marker?.y)?marker.y.toFixed(2)+' '+trace.unit:'—'
    drawScreen(tex,{freq,metric,reading,power:p.power,label:type==='sa'?'SPECTRUM':'NETWORK',
      points:pts.map(a=>a.y),fractions:pts.map(a=>(a.x-lo)/span),fraction:(freq-lo)/span},Boolean(active))
    if(!active){
      c.fillStyle='#071923';c.fillRect(0,0,w,h)
      text(c,type==='sa'?'SPECTRUM ANALYZER':'NETWORK ANALYZER',w/2,h*.22,65,ink,w*.89)
      text(c,monitored?'CHECK RF PATH':'SELECT TO READ',w/2,h*.54,71,amber,w*.92)
      text(c,type==='sa'?num(p.center)+' MHz   ·   RBW '+num(p.rbw)+' MHz':num(p.start)+' – '+num(p.stop)+' MHz',w/2,h*.82,46,paper,w*.9)
    }
    return
  }
  const code=JSON.stringify([p,value,n.label,target,Boolean(r.error)])
  if(item.setting===code)return
  item.setting=code
  c.clearRect(0,0,w,h)
  if(type==='source'||type==='meter'){
    c.fillStyle='#071722';c.fillRect(0,0,w,h)
    if(type==='source'){
      text(c,p.second?'DUAL TONE':'CW',44,56,58,ink,504,'left')
      text(c,'RF   ●',w-42,56,48,amber,215,'right')
      c.fillStyle='#205463';c.fillRect(36,103,w-72,5)
      for(let i=0;i<(p.second?2:1);i++){
        const y=p.second?177+130*i:235
        text(c,num(p.freq+(i?p.offset:0))+' MHz',37,y,85,i?ink:paper,425,'left',mono)
        text(c,num(p.power+(i?p.delta:0))+' dBm',w-37,y,80,i?ink:amber,346,'right',mono)
      }
    }else{
      text(c,'RF  POWER',44,66,61,ink,514,'left')
      text(c,value||(monitored?'—':'STANDBY'),w/2,213,138,paper,w*.9,'center',mono)
      c.fillStyle='#1d4150';c.fillRect(45,330,w-90,19)
      if(Number.isFinite(parseFloat(String(value).replace('−','-')))){
        c.fillStyle=amber;c.fillRect(45,330,(w-90)*clamp((parseFloat(String(value).replace('−','-'))+100)/130,0,1),19)
      }
    }
  }else{
    if(type==='coupler'){
      text(c,num(p.coupling??10)+' dB',w/2,72,121,paper,w*.91,'center',mono)
      text(c,'A  THRU',156,171,47,ink,280)
      text(c,'B  COUPLED',492,171,47,amber,351)
      tex.needsUpdate=true
      return
    }
    const config={
      cable:[num(p.meters)+' m   /   COAX',''],gain:['GAIN',num(p.gain)+' dB'],loss:['LOSS',num(p.loss)+' dB'],
      lpf:['LOW PASS',num(p.cutoff)+' MHz'],hpf:['HIGH PASS',num(p.cutoff)+' MHz'],bpf:['BAND PASS',num(p.center)+' MHz'],
      mixer:['RF    ×    LO    →    IF',''],splitter:['ZFSC-2-1+','2-WAY     /     50 Ω'],custom:['S2P',n.label||'TWO-PORT']
    }[type]||[type.toUpperCase(),'']
    text(c,config[0],w/2,config[1]?65:h/2,101,paper,w*.94)
    if(config[1])text(c,config[1],w/2,166,77,paper,w*.93)
  }
  tex.needsUpdate=true
}
function floorMap(c,w,h){
  const bg=c.createRadialGradient(w*.49,h*.49,0,w*.5,h*.5,w*.42)
  bg.addColorStop(0,'#2b4756');bg.addColorStop(.57,'#1a313f');bg.addColorStop(1,'#111d28')
  c.fillStyle=bg;c.fillRect(0,0,w,h)
  for(let i=0;i<128;i++){
    const x=i*w/128
    c.strokeStyle=i%4?'#90c6dc1c':'#90c6dc32';c.lineWidth=i%4?.84:1.23
    c.beginPath();c.moveTo(x,0);c.lineTo(x,h);c.moveTo(0,x);c.lineTo(w,x);c.stroke()
    if(i%4===0)for(let j=0;j<128;j+=4){
      const y=j*h/128
      c.fillStyle='#a8eff55e';c.fillRect(x-3,y-.7,6,1.4);c.fillRect(x-.7,y-3,1.4,6)
    }
  }
}
function contact(c,w,h){
  for(let i=0;i<23;i++){
    const f=i/23,a=(.042+f*.194)*w
    c.fillStyle='rgba(0,6,10,'+(.067-.065*f)+')'
    c.fillRect(a,a,w-2*a,h-2*a)
  }
}
function clearPath(a,b,blocks){
  for(const [l,r,u,v] of blocks) {
    let lo=0,hi=1
    for(const [x,y,min,max] of [[a.x,b.x,l,r],[a.z,b.z,u,v]]){
      if(Math.abs(y-x)<1e-6){if(x<=min||x>=max){hi=0;break}continue}
      const a=(min-x)/(y-x),b=(max-x)/(y-x)
      lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b))
    }
    if(hi-lo>1e-4)return false
  }
  return true
}
// Visibility graph over the rectangular equipment footprints. A shortest
// clear route is smoothed between the straight strain-relief sections.
function route(a,b,blocks) {
  if(clearPath(a,b,blocks))return []
  const nodes=[a,b]
  for(const [l,r,u,v] of blocks)for(const x of [l,r])for(const z of [u,v])nodes.push(V(x,0,z))
  const visited=new Set(),before=[],dist=nodes.map(()=>Infinity)
  dist[0]=0
  for(let count=0;count<nodes.length;count++){
    let cur=-1
    for(let j=0;j<nodes.length;j++)if(!visited.has(j)&&Number.isFinite(dist[j])&&(cur<0||dist[j]<dist[cur]))cur=j
    if(cur===-1)return null
    if(cur===1){
      const pts=[]
      for(let i=before[1];i>0;i=before[i])pts.unshift(nodes[i])
      return pts
    }
    visited.add(cur)
    for(let j=1;j<nodes.length;j++)if(!visited.has(j)){
      const p=nodes[cur],q=nodes[j],total=dist[cur]+Math.hypot(p.x-q.x,p.z-q.z)
      if(total<dist[j]&&clearPath(p,q,blocks)){dist[j]=total;before[j]=cur}
    }
  }
  return null
}
function cordCurve(a,b,blocks,index) {
  const tip=(a,l)=>a.point.clone().addScaledVector(a.dir,l*a.scale)
  const start=tip(a,.722),end=tip(b,.722)
  // First try tangent-continuous leads with smooth slack in the middle.
  // For a return around other devices, use obstacle corners instead.
  const distance=start.distanceTo(end),bottom=.107+(index%3)*.049
  const flat=Math.abs(a.dir.x*b.dir.x)>.99
  const receding=Math.abs(a.dir.x)>.99&&b.dir.z>.99&&end.z<start.z
  for(const k of [.54,.37,.245]) {
    const L=clamp(k*distance,.286,2.22)
    const curve=new T.CubicBezierCurve3(start,start.clone().addScaledVector(a.dir,L),
      end.clone().addScaledVector(b.dir,L),end)
    const direct=curve.getPoints(24)
    const span=receding?-.127*distance:Math.min(1.41,.048+distance*(flat?.252:.093))
    let clear=true
    for(let j=0;j<direct.length;j++){
      const f=j/24,soft=Math.sin(pi*f)**2
      const v=direct[j]
      v.z+=span*soft
      v.y=Math.max(bottom,v.y-soft*Math.min((start.y+end.y)*.5-bottom,distance*(flat?.226:receding?.057:.128)))
      if(j&&!clearPath(direct[j-1],v,blocks)){clear=false;break}
    }
    if(clear)return new T.CatmullRomCurve3(direct)
  }
  const p=tip(a,1.26),q=tip(b,1.26),sag=p.distanceTo(q)
  const dir=q.clone().sub(p).normalize()
  function loop(x,y,dir){
    if(x.dir.dot(dir)>=-.31)return
    if(Math.abs(x.dir.x)>.1)y.z+=.95
    else y.x+=Math.sign(dir.x||1)*1.1
  }
  const stopA=p.clone(),stopB=q.clone()
  loop(a,p,dir);loop(b,q,dir.clone().negate())
  let bends=route(p,q,blocks)
  if(bends===null){
    const mid=p.clone().lerp(q,.5)
    mid.y=Math.max(2.5,a.height,b.height)+.95+index*.062
    return new T.CatmullRomCurve3([start,p,mid,q,end])
  }
  const slack=Math.min(.825,sag*.213)
  if(!bends.length) {
    const bend=p.clone().lerp(q,.5)
    bend.z+=slack
    if(clearPath(p,bend,blocks)&&clearPath(bend,q,blocks))bends=[bend]
  }
  const points=[stopA,p,...bends,q,stopB],spaced=[]
  let total=0
  for(let j=0;j<points.length-1;j++) {
    const from=points[j],to=points[j+1],len=Math.hypot(to.x-from.x,to.z-from.z)
    if(len<.05)continue
    const n=Math.max(2,Math.ceil(len/1.29))
    for(let i=0;i<n;i++)spaced.push([from.clone().lerp(to,i/n),total+len*i/n])
    total+=len
  }
  const clipped=spaced.map(([pt,len])=>{
    const t=len/(total||1)
    pt.y=Math.max(.105+index%3*.048,(1-t)*p.y+t*q.y-Math.min(1.2,total*.194)*Math.sin(t*pi))
    return pt
  })
  let list=[start,...clipped,stopB,end].filter((p,i,a)=>!i||p.distanceTo(a[i-1])>.015)
  for(let round=0;round<2;round++) {
    const smooth=[list[0]]
    for(let i=1;i<list.length;i++){
      const a=list[i-1],b=list[i]
      smooth.push(a.clone().lerp(b,.25),a.clone().lerp(b,.75))
    }
    list=[...smooth,list.at(-1)]
  }
  return new T.CatmullRomCurve3(list)
}
function plug(parent,m,color) {
  const g=group(parent)
  cyl(g,0,0,.191,.204,.163,m.brass,6)
  cyl(g,0,0,.341,.18,.179,m.gold,18)
  ridges(g,.341,.177,.153,m.brass,24,.018,.014)
  cyl(g,0,0,.445,.165,.076,m.brass,18)
  cyl(g,0,0,.596,.147,.249,m.rubber,16,.093)
  cyl(g,0,0,.527,.151,.076,color,16)
  batch(g);return g
}
function makeLead(scene,m,color,k){
  const g=group(scene),mat=cableJacket(color)
  const plugs=[plug(g,m,mat),plug(g,m,mat)]
  const pulses=[]
  const light=new T.MeshBasicMaterial({color:new T.Color(color).lerp(new T.Color(0xffffff),.59)})
  const shade=new T.MeshBasicMaterial({color:0x02090e,transparent:true,opacity:.39,depthWrite:false})
  let curve,length,geo,body,shadow,width
  function rewire(a,b,blocks) {
    if(!a||!b){g.visible=false;return}
    g.visible=true
    ;[a,b].forEach((e,i)=>{
      const obj=plugs[i]
      obj.position.copy(e.point);obj.rotation.y=e.yaw;obj.scale.setScalar(e.scale)
    })
    curve=cordCurve(a,b,blocks,k);length=curve.getLength()
    width=.083*Math.max(.82,Math.min(a.scale,b.scale))
    mat.map.repeat.x=Math.max(1,length*1.7)
    geo?.dispose()
    geo=new T.TubeGeometry(curve,clamp(Math.ceil(length*11),28,130),width,10,false)
    if(!body){
      body=put(g,geo,mat);shadow=put(g,geo,shade);shadow.scale.y=.015;shadow.position.y=.014
    }else body.geometry=shadow.geometry=geo
    const count=clamp(Math.ceil(length/3.64),1,6)
    while(pulses.length<count)pulses.push(cyl(g,0,0,0,.087,.125,light,12))
    pulses.forEach((p,i)=>{p.visible=false;p.scale.setScalar(width/.083);p.userData.enabled=i<count})
  }
  function animate(t,active){
    if(!g.visible||!curve)return
    const count=clamp(Math.ceil(length/3.64),1,6)
    pulses.forEach((o,i)=>{
      o.visible=active&&o.userData.enabled
      if(!o.visible)return
      const u=(t*1.43/Math.max(length,.14)+i/count)%1
      o.position.copy(curve.getPointAt(u))
      o.quaternion.setFromUnitVectors(V(0,0,1),curve.getTangentAt(u))
    })
  }
  return {g,mat,rewire,animate,get body(){return body}}
}
export function createFree3D(host,callbacks={}) {
  const engine=new T.WebGLRenderer({antialias:true,alpha:false,powerPreference:'low-power'})
  const canvas=engine.domElement,overlay=document.createElement('div')
  Object.assign(canvas.style,{display:'block',width:'100%',height:'100%',touchAction:'none',cursor:'grab',userSelect:'none'})
  Object.assign(overlay.style,{position:'absolute',inset:'0',overflow:'hidden',pointerEvents:'none'})
  canvas.tabIndex=0
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-12,12,6,-6,.1,145)
  const m=materials(),env=softboxes(),ray=new T.Raycaster()
  scene.background=new T.Color(0x111d28);scene.environment=env;scene.environmentIntensity=1.03
  scene.add(new T.HemisphereLight(0xe8f5ff,0x506778,.71))
  for(const [color,p,x,y,z] of [[0xfff4df,1.61,-3,6,4.5],[0xeffaff,1.1,4,2,6],[0x8ed9ff,1.76,2.3,4,-4]]){
    const light=new T.DirectionalLight(color,p)
    light.position.set(x,y,z);scene.add(light)
  }
  const floor=put(scene,new T.PlaneGeometry(64,64),new T.MeshBasicMaterial({map:paint(2048,2048,floorMap)}))
  floor.rotation.x=-pi/2
  const shadowMat=new T.MeshBasicMaterial({map:paint(256,256,contact),transparent:true,depthWrite:false})
  const borderMat=new T.MeshBasicMaterial({color:0x58efd3,transparent:true,opacity:.92,depthWrite:false})
  const keep=new Set([...Object.values(m),shadowMat,borderMat])
  const entries=new Map(),leads=[],ends=new Map(),pointers=new Map()
  let state={},width=0,height=0,dpr=0,zoomLevel=1,yaw=4*rad,elevation=33*rad
  let disposed=false,visible=true,raf=0,lastTime=0,moving=null,drag=false,hover=null,signature='',running=false
  const labels=document.createElement('div')
  overlay.append(labels)
  const words=(en,zh)=>state.zh?zh:en
  function tag(click){
    const b=document.createElement('button')
    b.type='button'
    Object.assign(b.style,{
      cursor:'pointer',display:'flex',alignItems:'center',justifyContent:'center',position:'absolute',
      left:'0',top:'0',padding:'0 7px',margin:'0',whiteSpace:'nowrap',font:'600 11px Inter, Arial,sans-serif',
      letterSpacing:'.015em',height:'23px',minHeight:'0',borderRadius:'6px',border:'1px solid #718b9a88',
      background:'#0d1a25ee',boxShadow:'0 2px 6px #06142444',color:'#eef9ff',pointerEvents:'auto',
      lineHeight:'1',transformOrigin:'center',transition:'none',touchAction:'manipulation'
    })
    b.onclick=e=>{e.stopPropagation();click()}
    labels.append(b)
    return b
  }
  const empty=tag(()=>callbacks.add?.())
  Object.assign(empty.style,{left:'50%',top:'50%',transform:'translate(-50%,-50%)',height:'38px',
    display:'none',borderColor:ink,color:ink,fontSize:'14px',padding:'0 15px'})
  function add(n){
    const node=group(scene)
    const item=createModel(node,m,n)
    item.node=node
    const {w,d}=item.p
    const base=put(node,new T.PlaneGeometry(w*1.81,d*1.94),shadowMat,.04,.008,-.045)
    base.rotation.x=-pi/2
    item.foot=group(node)
    for(const sign of sides)for(const j of sides){
      const x=(w/2+.19)*sign,z=(d/2+.19)*j
      box(item.foot,x-sign*.219,.031,z,.491,.017,.058,borderMat,0)
      box(item.foot,x,.031,z-j*.218,.058,.017,.486,borderMat,0)
    }
    batch(item.foot)
    item.tag=tag(()=>callbacks.select?.(n.id))
    item.ports=[]
    for(const [key,coord] of Object.entries(item.p.ports)){
      const id=n.id+':'+key,b=tag(()=>callbacks.port?.(id))
      b.textContent=key.toUpperCase()
      Object.assign(b.style,{height:'23px',font:'bold 10px Menlo, monospace',padding:'0 5px',minWidth:'23px',borderRadius:'16px'})
      const e={...coord,id,key,b,item}
      item.ports.push(e);ends.set(id,e)
    }
    entries.set(n.id,item);return item
  }
  function remove(item){
    item.tag.remove()
    for(const e of item.ports){e.b.remove();ends.delete(e.id)}
    disposeGroup(item.node,keep);item.node.removeFromParent();entries.delete(item.id)
  }
  function locate(item,v,scale){
    item.node.position.copy(v);item.node.scale.setScalar(scale)
    item.scale=scale
    const {w,h,d}=item.p
    item.x=v.x;item.z=v.z
    item.bounds=new T.Box3(V(v.x-w*scale/2,.04,v.z-d*scale/2),V(v.x+w*scale/2,h*scale,v.z+d*scale/2))
    for(const e of item.ports){
      e.point=e.p.clone().multiplyScalar(scale).add(v);e.scale=scale;e.dir=e.d;e.height=h*scale
      e.mark=e.point.clone().addScaledVector(e.dir,.326*scale)
    }
  }
  function layout(){
    for(const n of state.nodes){
      const a=entries.get(n.id),v=position(n.x,n.y)
      let scale=1
      for(const other of state.nodes)if(other!==n){
        const b=entries.get(other.id),u=position(other.x,other.y)
        const kx=Math.abs(v.x-u.x)/((a.p.w+b.p.w)/2+1.75)
        const kz=Math.abs(v.z-u.z)/((a.p.d+b.p.d)/2+1.51)
        scale=Math.min(scale,Math.max(kx,kz))
      }
      locate(a,v,clamp(scale,.51,1))
    }
    reconnect()
  }
  function reconnect(only){
    const blocks=Array.from(entries.values(),item=>{
      const {min,max}=item.bounds
      return [min.x-.185,max.x+.185,min.z-.185,max.z+.185]
    })
    state.wires.forEach(({from,to},i)=>{
      const a=ends.get(from),b=ends.get(to)
      if(!only||a?.item===only||b?.item===only)leads[i].rewire(a,b,blocks)
    })
  }
  function project(v){
    const q=v.clone().project(camera)
    return [width*(1+q.x)/2,height*(1-q.y)/2]
  }
  function place(button,x,y){
    button.style.transform='translate(-50%,-50%) translate('+Math.round(x)+'px,'+Math.round(y)+'px)'
  }
  function captions(){
    if(!width||!height)return
    const compact=width<610||entries.size>8
    for(const item of entries.values()){
      const b=item.tag,sel=item.id===state.selected
      const label=title(item.meta,state.zh),num=item.id.slice(1).padStart(2,'0')
      b.textContent=compact?num:num+'  '+label
      b.title=num+' · '+(item.meta.label||label)
      b.setAttribute('aria-label',b.title)
      b.setAttribute('aria-pressed',String(sel))
      b.style.height=compact?'19px':'23px';b.style.padding=compact?'0 4px':'0 7px'
      b.style.color=sel?ink:paper;b.style.borderColor=sel?ink:'#718b9a88'
      const {x,z,p:{w,h,d},scale}=item
      const corner=V(x-w*scale*.5*Math.sign(Math.sin(yaw)),h*scale,z-d*scale*.5*Math.sign(Math.cos(yaw)))
      const [cx]=project(V(x,0,z)),[,cy]=project(corner)
      place(b,cx,cy-(compact?10:14))
      for(const e of item.ports){
        const active=state.pending===e.id
        const output=['out','a','b'].includes(e.key)
        const tint=output?amber:ink
        e.b.style.display=e.linked?'none':'flex'
        if(e.linked)continue
        e.b.setAttribute('aria-label',b.title+' '+e.key.toUpperCase())
        e.b.style.borderColor=tint
        e.b.style.background=active?tint:'#08141ef5';e.b.style.color=active?'#08141e':tint
        e.b.style.boxShadow=active?'0 0 0 3px #ffffffcc':'0 1px 5px #0007'
        const [px,py]=project(e.mark)
        // Keep the two output targets touchable even on narrow displays.
        if(e.key==='a'||e.key==='b') {
          const peer=ends.get(item.id+(e.key==='a'?':b':':a'))
          const q=peer&&project(peer.mark)
          const split=q&&Math.abs(q[0]-px)<28?Math.max(0,27-Math.abs(q[1]-py))*.5:0
          const dir=q&&q[1]!==py?Math.sign(py-q[1]):e.key==='a'?-1:1
          place(e.b,px,py+dir*split)
        }else place(e.b,px,py)
      }
    }
  }
  function render(time=performance.now(),force=true){
    if(disposed||!visible||!width||!height)return
    const play=running&&!document.hidden
    if(force||!play||time-lastTime>=(entries.size>8?61:33)){
      leads.forEach(a=>a.animate(time/1000,play&&a.active))
      engine.render(scene,camera)
      lastTime=time
    }
    if(play&&!raf)raf=requestAnimationFrame(t=>{raf=0;render(t,false)})
  }
  function fit(){
    if(!width||!height)return
    camera.position.set(Math.sin(yaw)*Math.cos(elevation),Math.sin(elevation),Math.cos(yaw)*Math.cos(elevation)).multiplyScalar(68)
    camera.lookAt(0,0,0);camera.updateMatrixWorld()
    const points=[]
    for(const item of entries.values()){
      const {min:a,max:b}=item.bounds
      for(const x of [a.x,b.x])for(const y of [0,b.y])for(const z of [a.z,b.z])points.push(V(x,y,z))
    }
    for(const l of leads)if(l.body&&l.g.visible){
      const curve=l.body.geometry.parameters.path
      for(let i=0;i<=23;i++)points.push(curve.getPointAt(i/23))
    }
    if(!points.length)points.push(V(-8,0,-3),V(8,0,3))
    const vv=points.map(p=>p.applyMatrix4(camera.matrixWorldInverse))
    const xx=vv.map(p=>p.x),yy=vv.map(p=>p.y)
    const xMin=Math.min(...xx),xMax=Math.max(...xx),yMin=Math.min(...yy),yMax=Math.max(...yy)
    const top=Math.min(78,height*.206),bottom=Math.min(38,height*.127)
    const ratio=Math.max(Math.max(7.4,xMax-xMin)/(width*.922),Math.max(4.84,yMax-yMin)/Math.max(1,height-top-bottom))/zoomLevel
    const cx=(xMin+xMax)/2,cy=(yMin+yMax+ratio*(top-bottom))/2
    camera.left=cx-width*ratio/2;camera.right=cx+width*ratio/2
    camera.top=cy+height*ratio/2;camera.bottom=cy-height*ratio/2
    camera.updateProjectionMatrix()
    captions();render()
  }
  function resize(){
    if(disposed)return
    const w=host.clientWidth,h=host.clientHeight,r=clamp(window.devicePixelRatio||1,1,entries.size>8?1.35:2)
    if(!w||!h||w===width&&h===height&&r===dpr)return
    width=w;height=h;dpr=r
    engine.setPixelRatio(r);engine.setSize(width,height,false);fit()
  }
  function update(s){
    if(disposed)return
    state=s
    canvas.setAttribute('aria-label',words('3D bench. Drag components to move, drag the mat to orbit. Click ports to wire and cables to remove.','3D 實驗桌。拖曳元件調整位置，拖曳桌面旋轉視角。點選連接埠接線，點選電纜拔除。'))
    empty.style.display=!s.nodes.length&&callbacks.add?'flex':'none'
    empty.textContent=words('+  Add equipment','＋ 新增設備')
    const ids=new Set(s.nodes.map(a=>a.id))
    for(const item of entries.values())if(!ids.has(item.id))remove(item)
    for(const n of s.nodes){
      let item=entries.get(n.id)
      if(item&&item.kind!==n.type){remove(item);item=null}
      if(!item)item=add(n)
      item.meta=n;item.foot.visible=n.id===s.selected
      display(item,n,s,m,keep)
    }
    const next=JSON.stringify([s.nodes.map(n=>[n.id,n.type,n.x,n.y]),s.wires])
    if(signature!==next){
      signature=next
      while(leads.length>s.wires.length){const l=leads.pop();disposeGroup(l.g,keep);l.g.removeFromParent()}
      while(leads.length<s.wires.length)leads.push(makeLead(scene,m,colors[leads.length%colors.length],leads.length))
      for(const e of ends.values())e.linked=false
      for(const wire of s.wires)for(const id of [wire.from,wire.to])if(ends.has(id))ends.get(id).linked=true
      layout();resize();fit()
    }
    const route=new Set(s.measurement?.path||[])
    leads.forEach((l,i)=>{
      const w=s.wires[i],a=w.from.split(':')[0],b=w.to.split(':')[0]
      l.active=!s.measurement?.error&&route.has(a)&&route.has(b)
    })
    running=Boolean(s.playing&&leads.some(l=>l.active))
    captions();render()
  }
  function reset(){yaw=4*rad;elevation=33*rad;zoomLevel=1;fit()}
  function zoom(factor){zoomLevel=clamp(zoomLevel*factor,.66,3.6);fit()}
  function pointer(e){
    const rect=canvas.getBoundingClientRect(),x=(e.clientX-rect.left)*width/rect.width,y=(e.clientY-rect.top)*height/rect.height
    ray.setFromCamera(new T.Vector2(2*x/width-1,1-2*y/height),camera)
    return {x,y,mat:ray.ray.intersectPlane(new T.Plane(V(0,1,0),0),V())}
  }
  function hit(p){
    let best=null,dist=Infinity
    for(const o of ends.values()){
      const [x,y]=project(o.mark),r=Math.hypot(p.x-x,p.y-y)
      if(r<dist&&r<(width<550?12:10)){
        dist=r
        const idx=o.linked?state.wires.findIndex(w=>w.from===o.id||w.to===o.id):-1
        best=idx>=0&&!state.pending?{kind:'wire',index:idx}:{kind:'port',id:o.id}
      }
    }
    if(best)return best
    dist=Infinity
    for(const item of entries.values()){
      const point=ray.ray.intersectBox(item.bounds,V())
      if(!point)continue
      const d=point.distanceTo(ray.ray.origin)
      if(d<dist){dist=d;best={kind:'node',item}}
    }
    leads.forEach((lead,index)=>{
      if(!lead.g.visible||!lead.body)return
      const h=ray.intersectObject(lead.body,false)[0]
      if(h&&h.distance<dist){dist=h.distance;best={kind:'wire',index}}
    })
    return best
  }
  function highlight(t){
    const index=t?.kind==='wire'?t.index:null
    if(index!==hover){
      if(leads[hover])leads[hover].mat.emissiveIntensity=.12
      if(leads[index])leads[index].mat.emissiveIntensity=.65
      hover=index;render()
    }
    canvas.style.cursor=t?.kind==='node'?'move':t?'pointer':'grab'
    canvas.title=t?.kind==='wire'?words('Remove this cable','拔除此電纜'):t?.kind==='node'?words('Click to select · drag to move','點選元件或拖曳移動'):''
  }
  function spread(){
    const [a,b]=pointers.values()
    return a&&b?Math.hypot(a.x-b.x,a.y-b.y):0
  }
  canvas.onpointerdown=e=>{
    if(e.button!==0)return
    const p=pointer(e)
    canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,p)
    if(pointers.size>1){
      if(moving?.hit?.item&&drag){layout();fit()}
      drag=true;moving=null;return
    }
    const hitTarget=hit(p)
    moving={p,hit:hitTarget,initial:hitTarget?.item?.node.position.clone()}
    drag=false
  }
  canvas.onpointermove=e=>{
    const p=pointer(e),last=pointers.get(e.pointerId)
    if(!last){if(e.pointerType!=='touch')highlight(hit(p));return}
    if(!drag&&moving&&Math.hypot(p.x-moving.p.x,p.y-moving.p.y)<4)return
    const a=spread();drag=true
    pointers.set(e.pointerId,p)
    if(a){zoom(spread()/a);return}
    if(!moving)return
    const item=moving.hit?.item
    if(item&&callbacks.move&&p.mat&&moving.p.mat){
      const v=p.mat.sub(moving.p.mat).add(moving.initial)
      v.x=clamp(v.x,-520/W,520/W);v.z=clamp(v.z,-275/D,275/D)
      locate(item,v,item.scale);reconnect(item);captions();render()
    }else{
      yaw-=(p.x-last.x)*.007;elevation=clamp(elevation+(p.y-last.y)*.006,.198,1.492)
      canvas.style.cursor='grabbing';fit()
    }
  }
  function release(e,cancel=false){
    if(!pointers.delete(e.pointerId))return
    if(pointers.size)return
    const t=moving?.hit
    moving=null;highlight(null)
    if(cancel){layout();fit();return}
    if(drag){
      if(t?.item&&callbacks.move)callbacks.move(t.item.id,Math.round(600+t.item.x*W),Math.round(340+t.item.z*D))
      return
    }
    if(t?.kind==='node')callbacks.select?.(t.item.id)
    if(t?.kind==='wire')callbacks.cut?.(t.index)
    if(t?.kind==='port')callbacks.port?.(t.id)
  }
  canvas.onpointerup=e=>release(e)
  canvas.onlostpointercapture=canvas.onpointercancel=e=>release(e,true)
  canvas.onpointerleave=()=>{if(!pointers.size)highlight(null)}
  canvas.onwheel=e=>{
    if(!e.ctrlKey&&document.activeElement!==canvas)return
    e.preventDefault();zoom(Math.exp(-clamp(e.deltaY,-110,110)*.0017))
  }
  canvas.onkeydown=e=>{
    const key=e.key
    if(key==='Home')reset()
    else if(key==='+'||key==='=')zoom(1.13)
    else if(key==='-')zoom(1/1.13)
    else if(key.startsWith('Arrow')){
      yaw+=key==='ArrowRight'?.14:key==='ArrowLeft'?-.14:0
      elevation=clamp(elevation+(key==='ArrowUp'?.11:key==='ArrowDown'?-.11:0),.198,1.492)
      fit()
    }else return
    e.preventDefault()
  }
  const invalidate=()=>render()
  const ro=new ResizeObserver(resize),io=typeof IntersectionObserver==='function'?new IntersectionObserver(([item])=>{
    visible=item.isIntersecting;if(visible)render()
  }):null
  function dispose(){
    if(disposed)return
    disposed=true;cancelAnimationFrame(raf);ro.disconnect();io?.disconnect()
    document.removeEventListener('visibilitychange',invalidate)
    canvas.removeEventListener('webglcontextrestored',invalidate)
    disposeGroup(scene,keep)
    for(const mat of keep){mat.map?.dispose();mat.dispose()}
    env.dispose();engine.dispose();overlay.remove();canvas.remove()
    entries.clear();ends.clear();leads.length=0
  }
  host.append(canvas,overlay)
  ro.observe(host);io?.observe(host)
  document.addEventListener('visibilitychange',invalidate)
  canvas.addEventListener('webglcontextrestored',invalidate)
  resize()
  return {update,dispose,reset,zoom,resize}
}
