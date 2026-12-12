import {equipment,defaults,receivers} from './free-engine.js'
export const MAX_NODES=16, MAX_SAMPLES=20000
export const bound=(n,a,b)=>Math.min(b,Math.max(a,n))
const clean=(v,len)=>typeof v==='string'?v.trim().replace(/[\x00-\x1f\x7f]/g,'').slice(0,len):''
const number=v=>Number.isFinite(v)
const check=(ok,msg)=>{if(!ok)throw Error(msg)}
export const round=v=>Number(v.toPrecision(11))
export function node(type,num,x,y,params={}){
  const q={id:'n'+num,type,x,y,params:defaults(type),label:''}
  for(const p of equipment[type].params)if(number(params[p.key]))q.params[p.key]=bound(params[p.key],p.min,p.max)
  return q
}
export function portInfo(c,addr){
 if(typeof addr!=='string')return null
 const [id,key,...rest]=addr.split(':')
 if(rest.length)return null
 const n=c.nodes.find(v=>v.id===id)
 if(!n)return null
 const dev=equipment[n.type]
 if(dev.inputs.includes(key))return {n,key,dir:'in'}
 if(dev.outputs.includes(key))return {n,key,dir:'out'}
 return null
}
export function link(c,a,b){
 const x=portInfo(c,a),y=portInfo(c,b)
 if(!x||!y)return {error:'port'}
 if(x.dir===y.dir)return {error:'direction'}
 const [from,to]=x.dir==='out'?[a,b]:[b,a]
 if(x.n.id===y.n.id&&x.n.type!=='vna')return {error:'self'}
 if(c.wires.some(w=>w.from===from||w.to===to))return {error:'used'}
 // A VNA's receiver terminates a path. Other directed loops have no source.
 const visit=(v,seen=new Set())=>{
  if(c.nodes.find(n=>n.id===v)?.type==='vna')return false
  if(v===from.split(':')[0]||seen.has(v))return true
  const next=new Set([...seen,v])
  return c.wires.some(w=>w.from.startsWith(v+':')&&visit(w.to.split(':')[0],next))
 }
 if(visit(to.split(':')[0]))return {error:'loop'}
 return {from,to}
}
const blank=()=>({version:1,title:'',nodes:[],wires:[],selected:null,receiver:null,marker:null,metric:''})
export function parseProject(data){
 check(data?.version===1&&Array.isArray(data.nodes)&&data.nodes.length<=MAX_NODES&&Array.isArray(data.wires)&&data.wires.length<=MAX_NODES*2,'project')
 const c=blank()
 c.title=clean(data.title,48);let total=0
 for(const a of data.nodes){
  check(a&&typeof a.id==='string'&&/^n[1-9]\d{0,3}$/.test(a.id)&&!c.nodes.some(q=>q.id===a.id)&&typeof a.type==='string'&&Object.hasOwn(equipment,a.type),'device')
  check(number(a.x)&&number(a.y)&&a.params&&typeof a.params==='object','settings')
  const q=node(a.type,+a.id.slice(1),bound(a.x,80,1120),bound(a.y,65,615))
  q.label=clean(a.label,30)
  for(const p of equipment[q.type].params){
   const v=a.params[p.key]
   check(number(v)&&v>=p.min&&v<=p.max,'range')
   if(Number.isInteger(p.step)&&Number.isInteger(p.min))check(Number.isInteger(v),'range')
   q.params[p.key]=v
  }
  if(a.type==='custom'){
   check(Array.isArray(a.samples)&&a.samples.length>=2&&(total+=a.samples.length)<=MAX_SAMPLES,'samples')
   q.samples=a.samples.map(({f,s11,s21,phase},i)=>{
    check([f,s11,s21,phase].every(number)&&f>=0&&f<1e8&&(!i||f>a.samples[i-1].f)&&s11>=-400&&s21>=-400&&s21<=150&&s11<=150&&Math.abs(phase)<=180.001,'samples')
    return {f,s11,s21,phase}
   })
  }
  c.nodes.push(q)
 }
 for(const w of data.wires){
  const result=link(c,w?.from,w?.to)
  check(!result.error,'wiring')
  c.wires.push(result)
 }
 c.selected=c.nodes.find(q=>q.id===data.selected)?.id??c.nodes[0]?.id??null
 const readings=c.nodes.filter(q=>receivers.includes(q.type))
 c.receiver=readings.find(q=>q.id===data.receiver)?.id??readings[0]?.id??null
 c.marker=number(data.marker)&&data.marker>=0?data.marker:null
 c.metric=clean(data.metric,24).replace(/[^a-z0-9_]/gi,'')
 return c
}
export function freeSpot(nodes,target){
 const positions=[]
 for(const y of [340,135,545,65,615])for(const x of [108,354,600,846,1092])positions.push({x,y})
 for(let y=65;y<=615;y+=25)for(let x=80;x<=1120;x+=20)positions.push({x,y})
 if(target)positions.unshift(target)
 const cost=({x,y})=>{
  let separation=Infinity
  for(const n of nodes)separation=Math.min(separation,Math.max(Math.abs(x-n.x)/242,Math.abs(y-n.y)/192))
  return Math.max(0,1-separation)*100000+(target?Math.hypot(x-target.x,y-target.y):0)
 }
 let best=positions[0],min=cost(best)
 for(const p of positions){if(!min)break;const v=cost(p);if(v<min){min=v;best=p}}
 return best
}
export const presets=[
 ['blank','Blank bench','空白實驗桌','Start with any instrument','從任一儀器開始'],
 ['split','Two-tone receiver','雙音接收機','Generator → LNA → splitter → analyzer + meter','訊號源 → 放大器 → 分配器 → 頻譜儀及功率計'],
 ['vna','Filter sweep','濾波器掃頻','VNA → low-pass filter → pad → VNA','網路分析儀 → 低通濾波器 → 衰減器 → 網路分析儀'],
 ['mixer','Downconverter','降頻混頻器','RF + external LO → mixer → spectrum analyzer','射頻 + 外部本振 → 混頻器 → 頻譜分析儀'],
 ['match','Quarter-wave match','四分之一波長匹配','VNA → transmission line → complex load','網路分析儀 → 傳輸線 → 複數負載'],
 ['power','Cable loss','同軸電纜損耗','Generator → coax → variable loss → power meter','訊號源 → 同軸線 → 可調衰減器 → 功率計'],
 ['tap','Monitor a 2.4 GHz link','監測 2.4 GHz 鏈路','Sample a coupler with a meter while watching the spectrum','在量測頻譜的同時用功率計監測耦合端'],
 ['micro','Microwave band-pass','微波帶通','Sweep a 2.4 GHz filter with adjustable bandwidth','掃描頻寬可調的 2.4 GHz 濾波器']
]
function wire(a,b,out='out',input='in'){return {from:'n'+a+':'+out,to:'n'+b+':'+input}}
export function preset(k){
 const c=blank()
 const populate=(nodes,wires,receiver,marker)=>{
  c.nodes=nodes.map(([type,x,y,p],i)=>node(type,i+1,x,y,p))
  c.wires=wires.map(w=>wire(...w));c.selected='n1';c.receiver='n'+receiver;c.marker=marker
 }
 if(k==='split')populate([['source',115,340,{freq:200,power:-42,second:1,offset:18}],['amp',425,340],['splitter',735,340],['sa',1060,190,{center:210,span:100,rbw:1}],['meter',1060,485]],[[1,2],[2,3],[3,4,'a'],[3,5,'b']],4,200)
 if(k==='vna')populate([['vna',240,375,{start:10,stop:900,freq:400}],['filter',600,375],['pad',950,375]],[[1,2],[2,3],[3,1]],1,400)
 if(k==='mixer')populate([['source',190,190,{freq:100,power:-25}],['source',190,490,{freq:130,power:7}],['mixer',590,340],['sa',990,340,{center:150,span:300,rbw:2}]],[[1,3],[2,3,'out','lo'],[3,4]],4,30)
 if(k==='match')populate([['vna',210,340,{start:200,stop:1800,freq:1000}],['line',600,340,{length:50,z0:70.7}],['load',985,340,{r:100,x:0}]],[[1,2],[2,3]],1,1000)
 if(k==='power')populate([['source',130,340,{freq:900,power:-5}],['cable',440,340],['loss',760,340],['meter',1070,340]],[[1,2],[2,3],[3,4]],4,900)
 if(k==='tap')populate([['source',190,340,{freq:2400,power:0}],['coupler',565,340],['sa',965,200,{center:2400,span:100,rbw:1}],['meter',965,480]],[[1,2],[2,3,'a'],[2,4,'b']],3,2400)
 if(k==='micro')populate([['vna',350,360,{start:1500,stop:3300,freq:2400}],['bpf',820,360,{center:2400,width:200,order:3}]],[[1,2],[2,1]],1,2400)
 return c
}
export function fromLesson(s,m){
 const type=s.device,p=s.params
 if(type==='mixer'||type==='spectrum'){
   const c=preset(type==='mixer'?'mixer':'split')
   const spectrum=type==='spectrum'
   c.nodes=[node('source',1,175,330,{freq:p.rf,power:s.power,second:spectrum?1:0,offset:p.spacing})]
   if(!spectrum)c.nodes.push(node('mixer',2,585,330,{lo:p.lo,loss:5}))
   c.nodes.push(node('sa',3,990,330,{center:(m.max+m.min)/2,span:m.max-m.min,rbw:p.rbw}))
   c.wires=spectrum?[wire(1,3)]:[wire(1,2),wire(2,3)]
   c.receiver='n3';c.marker=s.freq
   return c
 }
 const c=blank()
 const one=['load','antenna','line'].includes(type)
 c.nodes=[node('vna',1,type==='line'?205:335,350,{freq:s.freq,start:m.min,stop:m.max,power:s.power}),node(type,2,type==='line'?600:830,350,p)]
 c.wires=[wire(1,2)]
 if(!one)c.wires.push(wire(2,1,type==='splitter'?(p.port===2?'b':'a'):'out'))
 if(type==='line'){c.nodes.push(node('load',3,990,350,{r:p.load,x:0}));c.wires.push(wire(2,3))}
 c.receiver='n1';c.selected='n2';c.marker=s.freq;c.metric=s.metric
 return c
}

// Touchstone v1 S2P, normal two-port ordering. Only the input reflection
// magnitude and the complex forward transfer are used by the free bench.
export function readS2P(text){
 const factors={HZ:1e-6,KHZ:1e-3,MHZ:1,GHZ:1e3}
 let scale=1000,format='MA',option=false,buffer=[],result=[]
 const parse=v=>{
  check(/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[ED][+-]?\d+)?$/i.test(v),'numbers')
  const x=Number(v.replace(/[dD]/,'e'));check(number(x),'numbers');return x
 }
 const db=v=>{
  check(v>=0&&number(v),'numbers');return 20*Math.log10(Math.max(v,1e-20))
 }
 for(const raw of text.split(/\r\n?|\n/)){
  const line=raw.split('!')[0].trim().toUpperCase()
  if(!line)continue
  if(line.startsWith('['))throw Error('version')
  if(line.startsWith('#')){
    check(!option&&!result.length&&!buffer.length,'option')
    option=true
    const tokens=line.slice(1).trim().split(/\s+/).filter(Boolean)
    for(let i=0;i<tokens.length;i++){
      const token=tokens[i]
      if(Object.hasOwn(factors,token))scale=factors[token]
      else if(['DB','MA','RI'].includes(token))format=token
      else if(token==='R')check(parse(tokens[++i])===50,'impedance')
      else check(token==='S','option')
    }
    continue
  }
  check(option,'option')
  for(const v of line.split(/\s+/)){
   buffer.push(parse(v))
   if(buffer.length!==9)continue
   const [freq,r,r2,t,t2,rr,rr2,z,z2]=buffer;buffer=[]
   const f=round(freq*scale)
   check(f>=0&&f<1e8&&(!result.length||f>result.at(-1).f),'frequency')
   if(format==='MA')check(rr>=0&&z>=0,'numbers')
   const s11=format==='DB'?r:db(format==='RI'?Math.hypot(r,r2):r)
   const s21=format==='DB'?t:db(format==='RI'?Math.hypot(t,t2):t)
   check(s11<=150&&s21<=150&&s11>=-400&&s21>=-400,'range')
   const ph=format==='RI'?Math.atan2(t2,t)*180/Math.PI:t2
   const phase=((ph%360)+540)%360-180
   result.push({f,s11,s21,phase})
   check(result.length<=MAX_SAMPLES,'samples')
  }
 }
 check(result.length>=2&&!buffer.length,'samples')
 return result
}
export function measuredBench(samples,label){
 const last=samples.at(-1).f,first=samples[0].f
 const model=equipment.vna.params
 const a=Math.max(first,model.find(p=>p.key==='start').min),b=Math.min(last,model.find(p=>p.key==='stop').max)
 check(a<b,'frequency')
 const marker=round((a+b)/2)
 const c=blank()
 c.nodes=[node('vna',1,335,355,{start:a,stop:b,freq:marker}),{...node('custom',2,820,355),samples,label:clean(label,30)}]
 c.wires=[wire(1,2),wire(2,1)];c.receiver='n1';c.selected='n2';c.marker=marker
 return c
}
