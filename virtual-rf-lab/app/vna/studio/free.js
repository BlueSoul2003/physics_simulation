import {equipment,analyze,receivers,defaults} from './free-engine.js'
import {parseProject,readS2P,measuredBench,preset,presets,fromLesson,node,link,portInfo,freeSpot,round,bound,MAX_NODES,MAX_SAMPLES} from './free-data.js'
import {createPatch} from './free-patch.js'
import {plotBench,closest,valText} from './free-plot.js'
import {icon} from './icons.js'

const id=k=>document.getElementById(k)
const finite=Number.isFinite
const two=n=>String(n).padStart(2,'0')
const copy=c=>({...c,nodes:c.nodes.map(n=>({...n,params:{...n.params}})),wires:c.wires.map(w=>({...w}))})
const groups=[['source','vna','sa','meter'],['gain','loss','coupler','lpf','hpf','bpf','resonator','mixer'],['filter','pad','amp','splitter','cable'],['line','load','antenna','custom']]
const symbols={source:'wave',sa:'signal',vna:'graph',meter:'target',filter:'wave',amp:'signal',splitter:'wiring',line:'chain',cable:'wiring',antenna:'signal',mixer:'x',custom:'download',pad:'minus',gain:'plus',loss:'minus',lpf:'graph',hpf:'graph',bpf:'graph',load:'settings',resonator:'wave'}
symbols.coupler='wiring'
const motionFlag='(prefers-reduced-motion: reduce)'
export function mountFree(root,env){
 const {storage,notify,close,download,modal,esc,t}=env
 let zh=env.zh,mode='2d',view=null,viewId=0,plot=null,alive=true
 let circuit,measurement,monitorMap={},series,pin=null,delta=null,playing=!matchMedia(motionFlag).matches,pending=null,editor='device',insert=null
 let undo=[],redo=[],lastInput='',lastAt=0,writeTimer=null,readFile=null
 const abort=new AbortController()
 const on=(el,type,handle)=>el.addEventListener(type,handle,{signal:abort.signal})
 const detect=k=>circuit.nodes.find(n=>n.id===k)
 const selected=()=>detect(circuit.selected)
 const receiver=()=>detect(circuit.receiver)
 const deviceName=type=>zh?equipment[type].zh:equipment[type].name
 const name=n=>n.label||deviceName(n.type)
 const head=n=>two(n.id.slice(1))+' · '+name(n)
 const side=adj=>adj.split(':')[1].toUpperCase()
 const endpoint=addr=>head(detect(addr.split(':')[0]))+' '+side(addr)
 const wireAt=addr=>circuit.wires.findIndex(o=>[o.from,o.to].includes(addr))
 const monitors=()=>circuit.nodes.filter(n=>receivers.includes(n.type))
 const btn=(act,svg,text,css='outline',extra='')=>`<button type="button" data-fb="${act}" title="${esc(text)}" aria-label="${esc(text)}" class="${css}" ${extra}>${svg?icon(svg):''}${css.split(' ').includes('icon')?'':'<span>'+esc(text)+'</span>'}</button>`
 const setDialog=(title,body)=>modal(title,'<div class="fbDialog">'+body+'<div role="alert" class="gold" id="fbErr"></div></div>')
 const emptyMsg=()=>t('Start by adding a signal generator or a network analyzer.','先加入訊號產生器或網路分析儀。')
 const fmtTitle=()=>circuit.title||t('Untitled bench','未命名實驗桌')
 const sampleCount=()=>circuit.nodes.reduce((v,n)=>v+(n.samples?.length||0),0)
 function snapshotError(text){if(id('fbErr'))id('fbErr').textContent=text;else notify(text)}
 function loadDraft(){
  try{return parseProject(storage.get('free.draft',null))}catch{return null}
 }
 function init(){
  const prev=loadDraft()
  circuit=prev||preset('split')
  if(env.lesson||env.payload){
   try{
    const next=env.lesson?fromLesson(env.lesson.s,env.lesson.m):parseProject(JSON.parse(new URLSearchParams(env.payload).get('c')))
    if(prev)undo.push(prev)
    circuit=next
    if(env.payload)history.replaceState(null,'','#free')
    if(env.lesson)notify(env.lesson.s.device==='mixer'?t('Opened with the adjustable ideal mixer. Undo restores your last bench.','使用理想可調混頻器。復原可返回先前設定。'):t('Copied the setup. Undo restores your last bench.','已複製設定，復原可返回先前設定。'))
   }catch{notify(t('This setup link is invalid. Your current bench was kept.','設定連結無效，已保留目前實驗桌。'))}
  }
  layout()
 }
 function remember(){
  clearTimeout(writeTimer)
  const ok=storage.set('free.draft',circuit)
  if(id('fbLocal'))id('fbLocal').textContent=ok?t('Autosaved on this device','已自動儲存在本機'):t('Storage full · export JSON','儲存空間已滿，請匯出 JSON')
 }
 function schedule(){clearTimeout(writeTimer);writeTimer=setTimeout(remember,450)}
 function checkpoint(key=''){
  const stamp=performance.now()
  if(!key||key!==lastInput||stamp-lastAt>700){
   undo.push(copy(circuit));if(undo.length>50)undo.shift()
  }
  lastInput=key;lastAt=stamp;redo=[]
 }
 function transact(fn,resetView=false){
  checkpoint();fn();pending=null;refresh()
  if(resetView)view?.reset?.()
 }
 function restore(src,dst){
  if(!src.length)return
  dst.push(copy(circuit));circuit=src.pop();lastInput='';pending=null;editor='device';pin=delta=null
  refresh();view?.reset?.()
 }
 function replace(next){
  close();pin=delta=null;editor='device'
  transact(()=>{circuit=next},true)
  notify(t('Bench opened. Undo returns to your previous layout.','已開啟實驗桌，按復原可回到先前狀態。'))
 }
 function layout(){
  document.title=t('Free Bench · Virtual RF Lab','自由實驗桌 · Virtual RF Lab')
  plot?.dispose()
  root.innerHTML=`<div class="fbTitle spread">
   <div class="flex fbName"><button data-fb="projects" class="fbFolder" aria-label="${t('Open benches','開啟實驗桌')}">${icon('layers',23)}</button>
   <div><h1><button data-fb="rename" id="fbName"></button></h1><div class="subhead"><span id="fbCount"></span><i class="sep"></i><span id="fbLocal">${t('Local workspace','本機工作區')}</span></div></div></div>
   <div class="flex fbActions">${btn('undo','reset',t('Undo','復原'),'icon outline','id="fbUndo"')}${btn('redo','reset',t('Redo','重做'),'icon outline fbRedo','id="fbRedo"')}
   ${btn('new','grid',t('New / Examples','新建 / 範例'))}${btn('save','save',t('Save','儲存'))}${btn('files','share',t('Import / Export','匯入 / 匯出'))}${btn('add','plus',t('Add equipment','加入設備'),'primary')}</div></div>
   <div class="fbMain">
    <section class="panel stage fbStage" id="fbStage">
     <div id="fbMat"></div>
     <div class="stage-top"><div class="switch" id="fbMode"></div><div class="flex" id="fbTools">${btn('minus','minus',t('Zoom out','縮小'),'icon')}${btn('plus','plus',t('Zoom in','放大'),'icon')}${btn('reset','target',t('Fit to view','恢復視角'),'icon')}${btn('expand','expand',t('Enlarge bench','放大實驗桌'),'icon')}</div></div>
     <div id="fbBottom" class="spread"></div>
    </section>
    <section class="panel fbInspector">
     <div class="fbTabs" id="fbTabs"></div>
     <div id="fbControls"></div>
     ${btn('toPatch','wiring',t('Back to bench','回到實驗桌'),'link fbJump')}
    </section>
    <section class="panel fbResults" id="fbResults">
     <div id="fbToolbar"></div>
     <div id="fbError"></div>
     <div id="fbGraph"><canvas id="fbPlot" tabindex="0" role="slider" aria-label="${t('Frequency marker','頻率標記')}"></canvas></div>
     <div id="fbMarker" class="flex wrap"></div>
     <div id="fbReadings"></div>
     <div id="fbWarn"></div>
    </section>
   </div>
   <div class="fbFoot spread wrap"><span>${t('50 Ω educational simulator · Signal flow is calculated along the selected measurement path.','50 Ω 教學模擬器 · 沿選定的量測路徑計算訊號流。')}</span>
   <div class="flex">${btn('help','book',t('Free Bench guide','自由實驗桌指南'),'link')}${btn('projects','note',t('My benches','我的實驗桌'),'link')}</div></div>`
  plot=plotBench(id('fbPlot'),mark)
  refresh();mountView(mode)
 }
 async function mountView(next){
  const serial=++viewId
  mode=next;view?.dispose();view=null;id('fbMat').replaceChildren()
  topTools()
  const callbacks={select,port,wire:connect,cut,move,remove,add:()=>palette()}
  try{
   const build=mode==='3d'?(await import('./free-3d.js')).createFree3D:createPatch
   if(!alive||serial!==viewId)return
   view=build(id('fbMat'),callbacks);draw()
  }catch(e){
   console.warn(e)
   if(next==='3d'){mountView('2d');notify(t('Switched to the wiring diagram because 3D is unavailable.','無法使用 3D，已切換至接線圖。'))}
   else throw e
  }
 }
 function draw(){
  view?.update({...circuit,zh,pending,playing,equipment,measurement,monitors:monitorMap})
 }
 function topTools(){
  id('fbMode').innerHTML=btn('2d','wiring',t('Patch bay','接線圖'),mode==='2d'?'active':'')+btn('3d','cube',t('3D bench','3D 實驗桌'),mode==='3d'?'active':'')
  id('fbBottom').innerHTML=pending?
    `<button class="glass fbPending" data-fb="cancel">${icon('x',15)}${esc(endpoint(pending))} · ${t('Select another port','請選另一埠')}</button>`:
    `${btn('motion',playing?'pause':'play',playing?t('Flow','訊號動畫'):t('Paused','已暫停'),'glass')}<span class="fbHint">${mode==='2d'?t('Drag a device to move it. Select two ports to wire.','拖曳移動設備，點選兩個端口接線。'):t('Drag to orbit · Pick a device or port','拖曳旋轉，點選設備或端口')}</span>${btn('toControls','settings',t('Controls','控制台'),'glass fbJump')}${btn('help','info',t('How to use Free Bench','使用說明'),'glass icon')}`
 }
 function refresh(){
  if(!detect(circuit.selected))circuit.selected=circuit.nodes[0]?.id??null
  if(!monitors().some(n=>n.id===circuit.receiver)){circuit.receiver=monitors()[0]?.id??null;circuit.metric='';pin=delta=null}
  if(pending&&!portInfo(circuit,pending))pending=null
  id('fbName').innerHTML=esc(fmtTitle())+' '+icon('down',16)
  id('fbCount').textContent=circuit.nodes.length+t(circuit.nodes.length===1?' device · ':' devices · ',' 部設備 · ')+circuit.wires.length+t(circuit.wires.length===1?' cable':' cables',' 條線')
  topTools();inspector();measure()
 }
 function measure(){
  measurement=receiver()?analyze(circuit,circuit.receiver):{error:null,readings:[],series:[],levels:{},path:[],warnings:[],tones:[]}
  monitorMap=Object.fromEntries(monitors().map(n=>[n.id,n===receiver()?measurement:analyze(circuit,n.id)]))
  series=measurement.series.find(a=>a.key===circuit.metric)||measurement.series[0]
  if(series?.points.length){
   const pts=series.points
   if(circuit.metric!==series.key){circuit.metric=series.key;pin=delta=null}
   if(receiver().type==='vna')circuit.marker=receiver().params.freq
   if(!finite(circuit.marker))circuit.marker=pts.reduce((a,b)=>finite(b.y)&&(!finite(a.y)||b.y>a.y)?b:a).x
   circuit.marker=bound(circuit.marker,pts[0].x,pts.at(-1).x)
   if(delta!=null&&(delta<pts[0].x||delta>pts.at(-1).x))delta=null
  }
  id('fbUndo').disabled=!undo.length;id('fbRedo').disabled=!redo.length
  resultView();draw();schedule()
 }
 function watch(id){
  if(id===circuit.receiver)return
  circuit.receiver=id;circuit.metric='';circuit.marker=null;pin=delta=null
 }
 function select(key){
  if(!detect(key))return
  const n=detect(key);circuit.selected=key;editor='device'
  if(receivers.includes(n.type))watch(key)
  refresh()
 }
 function move(key,x,y){
  const n=detect(key)
  if(!n||!finite(x)||!finite(y))return
  transact(()=>{n.x=bound(Math.round(x),80,1120);n.y=bound(Math.round(y),65,615);circuit.selected=key})
 }
 function remove(key){
  if(!detect(key))return
  transact(()=>{
   circuit.nodes=circuit.nodes.filter(n=>n.id!==key)
   circuit.wires=circuit.wires.filter(w=>![w.from,w.to].some(s=>s.startsWith(key+':')))
  })
 }
 function cut(i){
  if(circuit.wires[i])transact(()=>circuit.wires.splice(i,1))
 }
 function bridge(n){
  if(n.type==='vna')return null
  const input=circuit.wires.find(w=>w.to===n.id+':in')
  const output=circuit.wires.find(w=>w.from===n.id+':out')
  if(!input||!output)return null
  const keep=circuit.wires.filter(w=>w!==input&&w!==output)
  const lead=link({...circuit,wires:keep},input.from,output.to)
  return lead.error?null:[...keep,lead]
 }
 function port(addr){
  if(!portInfo(circuit,addr))return
  if(addr===pending){pending=null;refresh();return}
  if(pending){connect(pending,addr);return}
  const i=wireAt(addr)
  if(i!==-1){cut(i);return}
  pending=addr;topTools();inspector();draw()
 }
 function connect(a,b){
  const result=link(circuit,a,b)
  if(result.error){
   const message={
    direction:t('Connect an output to an input.','請將輸出連到輸入。'),
    loop:t('This would create a feedback loop. Use a VNA for a return path.','此接線會形成回授迴路。請使用網路分析儀作為返回端。'),
    self:t('Choose a port on another device.','請選另一部設備的端口。'),
    used:t('Port in use. Unplug that cable first or add a splitter.','端口已連接。請先拔除電纜或加入分配器。')
   }[result.error]
   notify(message||t('Choose a valid port.','請選有效端口。'));pending=null;refresh();return
  }
  transact(()=>{
   circuit.wires.push(result)
   const sink=portInfo(circuit,result.to).n
   if(receivers.includes(sink.type)&&!(circuit.receiver&&receiver()?.type==='vna'&&['load','antenna'].includes(sink.type)))watch(sink.id)
  })
 }
 function add(type,template=null){
  if(circuit.nodes.length>=MAX_NODES)return snapshotError(t('The bench holds 16 devices. Remove a device to make room.','實驗桌可放置 16 部設備，請先移除一部。'))
  if(template?.samples&&sampleCount()+template.samples.length>MAX_SAMPLES)return snapshotError(t('This bench can hold 20,000 imported points in total.','本實驗桌最多支援 20,000 個匯入點。'))
  if(type==='custom'&&!template)return files('s2p')
  const original=insert==null?null:circuit.wires[insert]
  let next=1
  while(detect('n'+next))next++
  const a=original?portInfo(circuit,original.from).n:pending?portInfo(circuit,pending).n:selected()
  const b=original&&portInfo(circuit,original.to).n
  const target=a?{x:b?(a.x+b.x)/2:bound(a.x+(pending&&portInfo(circuit,pending).dir==='in'?-270:270),95,1100),y:b?(a.y+b.y)/2:bound(a.y,90,590)}:null
  const pos=freeSpot(circuit.nodes,target)
  const newNode=node(type,next,pos.x,pos.y,template?.params)
  if(template?.samples){newNode.samples=template.samples;newNode.label=template.label||''}
  const d=equipment[type]
  editor='device';close()
  transact(()=>{
   circuit.nodes.push(newNode)
   if(original){
    circuit.wires.splice(insert,1,{from:original.from,to:newNode.id+':in'},{from:newNode.id+':'+d.outputs[0],to:original.to})
   }else if(pending){
    const need=portInfo(circuit,pending).dir==='out'?d.inputs[0]:d.outputs[0]
    if(need){
     const w=link(circuit,pending,newNode.id+':'+need)
     if(!w.error)circuit.wires.push(w)
    }
   }
   circuit.selected=newNode.id
   if(receivers.includes(type)&&!(receiver()?.type==='vna'&&['load','antenna'].includes(type)))watch(newNode.id)
   insert=null
  })
 }
 function choices(nodes,active){
  return nodes.map(n=>`<option value="${n.id}" ${n.id===active?'selected':''}>${esc(head(n))}</option>`).join('')
 }
 function deviceParams(n){
  const d=equipment[n.type]
  return d.params.map(p=>{
   if(n.type==='source'&&!n.params.second&&['offset','delta'].includes(p.key))return ''
   if(n.type==='mixer'&&p.key==='lo'&&wireAt(n.id+':lo')!==-1)return `<small class="mint">${t('LO supplied through the external port','本振由外部端口提供')}</small>`
   const key=p.key,v=n.params[key],label=zh?p.zh:p.label
   if(key==='second')return `<div class="spread fbTone"><label for="freeSecond">${t('Second tone','第二音')}</label><input id="freeSecond" type="checkbox" data-toggle="second" ${v?'checked':''}></div>`
   const scale=paramScale(p,v,n)
   return `<div class="control fbParam"><div class="spread"><label for="fr-${key}">${label}</label>
    <div class="value"><input id="fn-${key}" aria-label="${label} ${p.unit}" type="number" step="${p.step}" min="${p.min}" max="${p.max}" value="${v}" data-field="${key}"><small>${p.unit}</small></div></div>
    <input type="range" id="fr-${key}" data-slide="${key}" min="0" max="10000" step="1" value="${scale.slider}" aria-valuetext="${v} ${p.unit}" style="--pct:${scale.slider/100}%">
    <div class="rangeEnds"><span>${scale.min}</span>${scale.log?'<span>log</span>':''}<span>${scale.max} ${p.unit}</span></div></div>`
  }).join('')
 }
 function paramScale(p,v,n){
  const scoped=n.type==='vna'&&p.key==='freq'&&n.params.stop>n.params.start
  const min=scoped?n.params.start:p.min,max=scoped?n.params.stop:p.max
  const log=!scoped&&min>0&&max/min>=5000
  const slider=Math.round(10000*bound(log?Math.log(v/min)/Math.log(max/min):(v-min)/(max-min),0,1))
  return {min,max,slider,log,from:i=>log?min*(max/min)**(i/10000):min+(max-min)*i/10000}
 }
 function params(key,value,slide=false){
  const n=selected(),p=equipment[n.type].params.find(p=>p.key===key)
  if(!p)return
  if(!finite(value))value=n.params[key]
  const sc=paramScale(p,n.params[key],n)
  let v=slide?sc.from(value):value
  if(!slide&&(v<sc.min||v>sc.max))notify(t('Clamped to the supported range.','已調整至支援的範圍。'))
  v=round(bound(Math.round(v/p.step)*p.step,sc.min,sc.max))
  if(n.params[key]!==v){
   checkpoint(n.id+key)
   n.params[key]=v
   if(n.type==='vna'&&n.params.start<n.params.stop){
    n.params.freq=bound(n.params.freq,n.params.start,n.params.stop)
   }
  }
  if(key==='second')inspector()
  else syncFields(n,slide?key:null)
  measure()
 }
 function syncFields(n,active){
  for(const p of equipment[n.type].params){
   const k=p.key,field=id('fn-'+k),range=id('fr-'+k)
   if(!field||!range)continue
   const value=n.params[k],sc=paramScale(p,value,n)
   field.value=value
   if(k!==active)range.value=sc.slider
   range.style.setProperty('--pct',range.value/100+'%')
   range.setAttribute('aria-valuetext',value+' '+p.unit)
   if(n.type==='vna'&&k==='freq'){
    const ends=range.nextElementSibling
    ends.firstElementChild.textContent=sc.min
    ends.lastElementChild.textContent=sc.max+' '+p.unit
    field.min=sc.min;field.max=sc.max
   }
  }
 }
 function inspector(){
  const n=selected(),d=n&&equipment[n.type]
  id('fbTabs').innerHTML=btn('device','settings',t('Device','設備'),editor==='device'?'active':'')+btn('wires','wiring',t('Cables','接線')+' ('+circuit.wires.length+')',editor==='wires'?'active':'')+btn('list','list',t('All','全部')+' ('+circuit.nodes.length+')',editor==='list'?'active':'')
  const el=id('fbControls')
  if(!circuit.nodes.length){
   el.innerHTML=`<div class="fbEmpty"><p>${emptyMsg()}</p>${btn('add','plus',t('Add equipment','加入設備'),'primary')}${btn('new','grid',t('Load an example','載入範例'))}</div>`;return
  }
  if(editor==='wires'){
   const open=direction=>circuit.nodes.flatMap(n=>equipment[n.type][direction].map(p=>n.id+':'+p)).filter(k=>wireAt(k)===-1)
   const outs=open('outputs'),ins=open('inputs')
   const menu=(a,label,k)=>`<label>${label}<select id="${k}">${a.map(v=>`<option value="${v}" ${v===pending?'selected':''}>${esc(endpoint(v))}</option>`).join('')||'<option>—</option>'}</select></label>`
   el.innerHTML=`<div class="fbCableForm">${menu(outs,t('From output','來源輸出'),'fbOutput')}${menu(ins,t('To input','目標輸入'),'fbInput')}
    ${btn('wire','wiring',t('Connect','連接'),'primary',!outs.length||!ins.length?'disabled':'')}</div>
    <div class="cap">${t('Connections','連線')}</div>
    ${circuit.wires.map((w,i)=>`<div class="fbWire"><div class="grow"><b>${esc(endpoint(w.from))}</b><br>↳ ${esc(endpoint(w.to))}</div>
    ${btn('insert','plus',t('Insert device','插入設備'),'icon outline','data-i="'+i+'"')}${btn('cut','x',t('Disconnect','拔線'),'icon','data-i="'+i+'"')}</div>`).join('')||'<p class="muted">'+t('No cables yet.','尚未接線。')+'</p>'}
    <small>${t('Use + to insert equipment. For a splitter or coupler, A stays on the path and B is free.','按線旁的 + 可串接設備。分配器或耦合器會接上 A，B 留空。')}</small>`
   return
  }
  if(editor==='list'){
   el.innerHTML=circuit.nodes.map(a=>`<button class="fbList ${n===a?'selected':''}" data-fb="select" data-key="${a.id}"><span class="fbGlyph">${icon(symbols[a.type]||'cube')}</span><span class="grow">${esc(head(a))}<small>${equipment[a.type].model}</small></span>${icon('right',15)}</button>`).join('')+btn('add','plus',t('Add equipment','加入設備'),'outline')
   return
  }
  const ports=[...d.inputs,...d.outputs]
  el.innerHTML=`<div class="flex fbDevice"><select aria-label="${t('Selected device','目前設備')}" id="fbDevice">${choices(circuit.nodes,n.id)}</select>
   ${btn('edit','settings',t('Rename or reset device','重新命名或重設設備'),'icon')}${btn('duplicate','layers',t('Duplicate','複製設備'),'icon')}${btn('delete','trash',t('Remove device','移除設備'),'icon')}</div>
   <div class="spread"><span class="mono muted">${esc(d.model)}</span>${btn('limits','info',t('Details','詳細資料'),'link')}</div>
   ${deviceParams(n)}
   ${n.samples?`<div class="fbImportInfo">${n.samples.length} ${t('points','點')} · ${n.samples[0].f} – ${n.samples.at(-1).f} MHz</div>`:''}
   ${!d.params.length?'<p class="reading">'+esc(zh?d.limitsZh:d.limits)+'</p>':''}
   <div class="fbPorts"><div class="spread"><span class="cap">${t('Ports','端口')}</span>${btn('wires','wiring',t('Wire manually','手動接線'),'link')}</div>
   ${ports.map(p=>{
    const addr=n.id+':'+p,j=wireAt(addr),w=circuit.wires[j],to=w?.from===addr?w.to:w?.from
    const term=pending===addr?t('Cancel','取消'):w?endpoint(to):t('Connect…','連接…')
    return `<div class="flex"><button class="fbPort ${pending===addr?'selected':''}" data-fb="port" data-key="${addr}"><b class="mono ${d.outputs.includes(p)?'gold':'mint'}">${p.toUpperCase()}</b><span>${esc(term)}</span>${icon(w?'x':'plus',14)}</button>
      ${w?btn('insert','plus',t('Insert device','插入設備'),'icon outline','data-i="'+j+'"'):''}</div>`
   }).join('')}
   ${bridge(n)?btn('bridge','wiring',t('Bypass and reconnect','旁路並重新接線'),'outline'):''}</div>`
 }
 function resultView(){
  const all=monitors(),ok=!!series?.points?.length
  const err=!receiver()?t('Add a spectrum analyzer, network analyzer, power meter, antenna or load to measure.','請加入頻譜分析儀、網路分析儀、功率計、天線或負載來量測。'):zh?measurement.errorZh:measurement.error
  id('fbToolbar').innerHTML=`<div class="flex fbResultName">${icon('wave',20)}<select id="fbReceiver" aria-label="${t('Measurement instrument','量測儀器')}" ${all.length?'':'disabled'}>${choices(all,circuit.receiver)||'<option>'+t('No receiver','尚無儀器')+'</option>'}</select></div>
  <div class="flex fbOps">${measurement.series.length>1?`<select id="fbMetric" aria-label="${t('Trace','曲線')}">${measurement.series.map(a=>`<option value="${a.key}" ${a.key===series.key?'selected':''}>${esc(zh?a.zh:a.label)}</option>`).join('')}</select>`:''}
  ${ok?btn('pin','pin',pin?t('Clear reference','移除參考線'):t('Pin reference trace','固定參考線'),pin?'icon pinned':'icon')+btn('bigplot','expand',t('Enlarge plot','放大圖表'),'icon'):''}
  ${btn('csv','download',t('Export readings CSV','匯出讀值 CSV'),'icon',err?'disabled':'')}</div>`
  id('fbGraph').hidden=!ok
  if(!ok)id('fbResults').classList.remove('enlarged')
  id('fbMarker').hidden=!ok
  id('fbError').hidden=!err;id('fbError').innerHTML=err?`<div class="fbEmpty">${icon('wiring',28)}<p>${esc(err)}</p>${btn(!all.length?'add':'wires',!all.length?'plus':'wiring',!all.length?t('Add equipment','加入設備'):t('Edit cabling','編輯接線'),'outline')}</div>`:''
  if(ok){
   markerRow()
  }else{
   plot.update(null)
  }
  const tones=measurement.tones||[]
  id('fbReadings').innerHTML=`${!ok&&!err&&tones.length?`<div class="fbPowers">${tones.map(a=>`<div class="fbBar"><span>${valText(a.f,5)} MHz</span><i><b style="width:${bound((a.power+120)/1.5,0,100)}%"></b></i><strong>${valText(a.power)} dBm</strong></div>`).join('')}</div>`:''}
   ${!err?`<div class="fbStats">${measurement.readings.map(q=>`<div><small>${esc(zh?q.zh:q.label)}</small><strong>${esc(q.value)}</strong></div>`).join('')}</div>`:''}`
  const warnings=zh?measurement.warningsZh:measurement.warnings
  id('fbWarn').hidden=!warnings?.length
  id('fbWarn').innerHTML=warnings?.map(w=>'<p>'+esc(w)+'</p>').join('')||''
 }
 function markerRow(){
  const p=closest(series.points,circuit.marker),b=finite(delta)?closest(series.points,delta):null
  const x=p.x
  id('fbMarker').innerHTML=`<span class="mono gold">A</span><div class="value"><input id="fbFreq" aria-label="${t('Plot marker frequency','曲線標記頻率')}" type="number" step="any" value="${round(x)}"><small>MHz</small></div>
  <strong class="gold mono">${valText(p.y)} ${series.unit}</strong>${btn('reference','target',b?t('Clear B','清除 B'):t('Set B','設定 B'),'outline')}
  ${b?`<span class="fbDelta mono">Δ ${valText(x-b.x,5)} MHz · ${finite(p.y)&&finite(b.y)?valText(p.y-b.y):'—'} ${series.unit==='dBm'?'dB':series.unit}</span>`:''}
  ${btn('peak','graph',series.key==='s11'?t('Minimum','最低點'):t('Peak','峰值'),'link')}`
  plot.update(series,x,pin,delta)
 }
 function mark(x){
  if(!series||!finite(x))return
  const range=series.points
  x=bound(x,range[0].x,range.at(-1).x)
  circuit.marker=x
  if(receiver()?.type==='vna'){
   receiver().params.freq=round(x)
   if(receiver()===selected())syncFields(receiver())
   measure()
  }else {markerRow();draw();schedule()}
 }
 function palette(index=null){
  insert=index
  const names=[t('Instruments','量測儀器'),t('Tunable devices','可調設備'),t('Datasheet models','資料表模型'),t('Lines, loads & data','傳輸線、負載與資料')]
  const text=index!=null?t('Insert in cable','串接設備'):t('Add equipment','加入設備')
  const filter=type=>{const d=equipment[type]
   if(index!=null)return d.inputs.includes('in')&&d.outputs.length&&type!=='vna'
   if(pending)return portInfo(circuit,pending).dir==='out'?d.inputs.length:d.outputs.length
   return true
  }
  setDialog(text,`<div class="spread wrap"><p class="reading">${index!=null?esc(endpoint(circuit.wires[index].from))+' → '+esc(endpoint(circuit.wires[index].to)):pending?t('Connect to ','將連接至 ')+esc(endpoint(pending)):t('Choose a device, then connect its ports on the bench.','選擇設備後，在實驗桌連接端口。')}</p><small>${circuit.nodes.length} / ${MAX_NODES}</small></div>
   ${groups.map((g,i)=>{const types=g.filter(filter);return types.length?`<div class="fbShelf"><p class="cap">${names[i]}</p><div>${types.map(k=>`<button class="fbPart" data-fb="addType" data-key="${k}"><span class="fbGlyph">${icon(symbols[k])}</span><span>${deviceName(k)}<small>${equipment[k].model}</small></span>${icon('plus',14)}</button>`).join('')}</div></div>`:''}).join('')}`)
 }
 function examples(){
  setDialog(t('New bench or example','新實驗桌或範例'),`<p class="reading">${t('Every example is editable. Use Undo to return to your previous wiring.','所有範例都可編輯。按復原可返回先前接線。')}</p>
   <div class="cards">${presets.map(([k,en,cn,des,desc],i)=>`<button class="card" data-fb="preset" data-key="${k}"><span class="glyph">${icon(['plus','signal','graph','wave','target','wiring','settings'][i],22)}</span>
   <span><b>${t(en,cn)}</b><small>${t(des,desc)}</small></span></button>`).join('')}</div>
   <div class="spread wrap">${btn('projects','note',t('My benches','我的實驗桌'),'outline')}${btn('files','download',t('Import project or S2P','匯入專案或 S2P'),'outline')}</div>`)
 }
 function edit(){
  const n=selected()
  setDialog(t('Device options','設備選項'),`<p>${esc(deviceName(n.type))} · ${equipment[n.type].model}</p>
   <div class="flex wrap block"><input class="editor grow" maxlength="30" id="fbLabel" aria-label="${t('Device label','設備名稱')}" value="${esc(n.label)}" placeholder="${esc(deviceName(n.type))}">${btn('setLabel','check',t('Apply','套用'),'primary')}</div>
   <div class="spread wrap">${btn('resetNode','reset',t('Reset settings','重設參數'))}${btn('duplicate','layers',t('Duplicate device','複製設備'))}${btn('delete','trash',t('Remove device','移除設備'))}</div>`)
 }
 function limits(){
  const n=selected(),d=equipment[n.type]
  setDialog(deviceName(n.type),`<div class="cap">${esc(d.model)}</div><div class="block"><p>${esc(zh?d.limitsZh:d.limits)}</p>
   ${d.url?`<a href="${esc(d.url)}" target="_blank" rel="noopener noreferrer">${t('Open reference','開啟參考資料')} ${icon('external',13)}</a>`:''}</div>
   ${d.params.map(q=>`<div class="data"><span>${zh?q.zh:q.label}</span><b>${q.min} – ${q.max} ${q.unit}</b></div>`).join('')}
   ${btn('help','book',t('How measurements work','量測原理'),'link')}`)
 }
 function save(renameOnly=false){
  setDialog(renameOnly?t('Name this bench','命名實驗桌'):t('Save a bench','儲存實驗桌'),`<label for="fbTitleInput">${t('Bench name','實驗桌名稱')}</label>
  <div class="flex wrap" style="margin-top:10px"><input type="text" class="editor grow" maxlength="48" id="fbTitleInput" value="${esc(circuit.title)}" placeholder="${t('e.g. 2.4 GHz front end','例如 2.4 GHz 前端')}">${btn(renameOnly?'title':'store','check',renameOnly?t('Apply','套用'):t('Save a copy','儲存副本'),'primary')}</div>
  <p class="reading" style="margin-top:14px">${t('Edits are autosaved on this device. Named copies keep a separate snapshot of the equipment, settings, data and cabling. Export a JSON file for another browser.','編輯會在本機自動儲存。命名的副本會另存設備、設定、資料及連線，可匯出 JSON 至其他瀏覽器。')}</p>
  ${btn('json','download',t('Download project','下載專案'),'link')}`)
  id('fbTitleInput').focus();id('fbTitleInput').select()
 }
 function projects(){
  const list=storage.get('free.projects',[])
  setDialog(t('My benches','我的實驗桌'),`<div class="spread wrap"><p class="reading">${t('Saved copies in this browser. Opening one keeps your last edit in Undo.','此瀏覽器中的副本，開啟後可復原先前的編輯。')}</p>${btn('save','save',t('Save a copy','儲存副本'),'primary')}</div>
   ${list.length?list.map((o,i)=>`<div class="spread block wrap"><div class="grow"><h3>${esc(o.circuit.title)}</h3><small>${new Date(o.date).toLocaleString()} · ${o.circuit.nodes.length} ${t(o.circuit.nodes.length===1?'device':'devices','部設備')}</small></div>
   ${btn('open','arrow',t('Open','開啟'),'outline','data-i="'+i+'"')}${btn('drop','trash',t('Remove copy','移除副本'),'icon','data-i="'+i+'"')}</div>`).join(''):`<div class="block"><p>${t('No named benches yet. Save a copy to compare layouts later.','尚無命名的實驗桌，可儲存副本以便比較。')}</p></div>`}
   <div class="flex wrap">${btn('files','share',t('Import / Export','匯入 / 匯出'))}${btn('new','grid',t('Examples','範例'))}</div>`)
 }
 function files(choice=''){
  readFile=null
  if(choice!=='s2p')insert=null
  const shareAllowed=!sampleCount()
  setDialog(t('Import / Export','匯入 / 匯出'),`<h3>${t('Move a bench between devices','在不同裝置間轉移實驗桌')}</h3>
   <p class="reading" style="margin:8px 0">${t('Project files include settings, cables and any imported response data. They stay on this device until you share them.','專案檔包含設定、接線和匯入的響應資料，分享前只留在此裝置。')}</p>
   <div class="flex wrap">${btn('json','download',t('Export JSON','匯出 JSON'),'primary')}${btn('chooseJson','layers',t('Open JSON','開啟 JSON'))}${shareAllowed?btn('share','share',t('Share link','分享連結')):''}</div>
   <input id="fbJsonFile" type="file" accept=".json,application/json" hidden>
   <div id="fbShareField"></div><div class="block"><h3>${t('Use your own RF measurements','使用自己的射頻量測資料')}</h3>
   <p class="reading">${t('Load a 50 Ω Touchstone 1.x .s2p file. Up to 20,000 frequency points, in DB, MA or RI format. S₁₁ magnitude and S₂₁ magnitude and phase are read locally. No reverse terms are used.','匯入 50 Ω 的 Touchstone 1.x .s2p 檔案。支援 DB、MA 或 RI 格式，最多 20,000 個頻率點。僅在本機讀取 S₁₁ 幅度及 S₂₁ 幅度與相位，不計反向參數。')}</p>
   <div class="flex wrap">${btn('chooseS2p','plus',t('Choose .s2p','選取 .s2p'))}${btn('sample','wave',t('Try sample data','試用範例資料'),'link')}</div>
   <input id="fbDataFile" type="file" accept=".s2p,.txt" hidden><div id="fbDataStatus"></div></div>
   ${!shareAllowed?'<p class="reading">'+t('Benches with imported measurements use JSON export only. No imported measurements enter the URL.','含匯入資料的實驗桌僅能用 JSON 匯出，不會將量測資料放入網址。')+'</p>':''}`)
 }
 function dataReady(samples,label){
  readFile={samples,label:label.slice(0,30)}
  id('fbDataStatus').innerHTML=`<div class="data"><b>${esc(readFile.label)}</b><span>${samples.length} ${t('points','點')} · ${samples[0].f} – ${samples.at(-1).f} MHz</span></div>
   <div class="flex wrap" style="margin-top:12px">${btn('autoTest','graph',t('Open on a new VNA bench','使用新網路分析儀量測'),'primary')}
   ${btn('addCustom','plus',insert!=null?t('Insert in cable','串接設備'):t('Add to current bench','加入目前實驗桌'))}</div>`
 }
 async function readInput(file,json){
  if(!file)return
  const mark=id('fbDataStatus')
  try{
   if(file.size>6000000)throw Error('size')
   const content=await file.text()
   if(!alive||!mark.isConnected)return
   if(json)return replace(parseProject(JSON.parse(content)))
   const samples=readS2P(content)
   dataReady(samples,file.name.replace(/\.s2p$/i,''))
  }catch(e){
   if(mark?.isConnected)mark.textContent=''
   readFile=null
   const msg={size:t('The file exceeds 6 MB.','檔案超過 6 MB。'),impedance:t('Use data referenced to 50 Ω.','請使用 50 Ω 參考阻抗。'),version:t('Please convert to Touchstone 1.x.','請轉換為 Touchstone 1.x。'),frequency:t('Frequencies must increase.','頻率必須遞增。'),samples:t('Provide 2–20,000 complete two-port samples.','請提供 2 至 20,000 筆完整雙埠資料。')}[e.message]
   snapshotError(msg||(json?t('Invalid RF Studio project. Your current layout is unchanged.','專案無效，保留原本實驗桌。'):t('Use a 50 Ω Touchstone v1 S-parameter file with a # option line.','請使用附有 # 格式列的 50 Ω Touchstone v1 S 參數檔案。')))
  }
 }
 function csv(){
  const columns=measurement.series
  let out=''
  if(columns.length){
   const grid=new Set()
   const traces=columns.map(a=>new Map(a.points.map(p=>{grid.add(p.x);return [p.x,p.y]})))
   out=['frequency_MHz,'+columns.map(a=>a.key+'_'+(a.unit==='°'?'deg':a.unit)).join(','),...[...grid].sort((a,b)=>a-b).map(f=>[round(f),...traces.map(a=>a.get(f)??'')].join(','))].join('\r\n')
  }else{
   out=['frequency_MHz,tone_power_dBm',...measurement.tones.map(t=>t.f+','+t.power)].join('\r\n')
  }
  download(out,'RF-'+receiver().type+'-'+circuit.receiver+'.csv','text/csv;charset=utf-8')
 }
 function help(){
  const items=[
   [t('Build a circuit','搭建電路'),t('New / Examples opens an empty bench or a working circuit. Choose Add equipment and place as many copies as you need, up to 16 devices. Drag devices to rearrange them. Use the menu next to the selected name to rename one.','從新建 / 範例選擇空白桌或現成電路。「加入設備」可放入最多 16 部設備，可重複使用。拖曳移動設備，按選取名稱旁的按鈕來重新命名。')],
   [t('Make connections','連接端口'),t('Select an output, then an input. You can drag between jacks in the patch bay or use the Cables panel. Click a cable to unplug it. Use + beside a connected port to insert another device. Add a splitter or coupler to keep the original path on A and measure a second branch on B. Bypass and reconnect skips a stage. Undo puts it back.','依序點選輸出和輸入，或在接線圖中拖曳端口。接線面板也可手動連接。點擊電纜拔除，按已連線端口旁的 + 可串接設備。分配器及耦合器的 A 延續原路徑，B 可接另一儀器。可旁路設備並按復原恢復原接線。')],
   [t('Choose a measurement','選擇量測'),t('Connect the generator to a meter for total tone power or to a spectrum analyzer for a frequency plot. Select another receiver in the plot menu to inspect a different branch. Click Peak to find the strongest signal. Set B, then drag A to read the difference. Pin a trace before adjusting settings.','將產生器接到功率計來量總功率，或接到頻譜分析儀看頻譜。在圖表選取不同儀器即可查看另一支路。按峰值找最強訊號。設定 B 後拖曳 A 可讀取差值。調整前可固定曲線以便比較。')],
   [t('Measure with a VNA','網路分析儀量測'),t('Sweep a two-port by connecting VNA OUT → device IN and device OUT → VNA IN. For a one-port measurement connect VNA OUT to a load or antenna, directly or through a line. Leave VNA IN open. The marker measures one frequency within your sweep.','量測雙埠時，由 VNA OUT 接元件 IN，再從元件 OUT 接回 VNA IN。單埠量測時，VNA OUT 直接或經傳輸線接負載或天線，VNA IN 留空。標記顯示掃頻範圍內單一頻率的量測值。')],
   [t('What the models include','模型範圍'),t('Patch leads are ideal. Add an LMR-240 cable for loss and delay. The simulator accounts for reflections in supported analytical networks and uses matched gain and loss for scalar stages. It flags missing data, open paths and unsupported combinations. The mixer uses ideal sum and difference products. Check Details on any device for its assumptions.','接線視為理想導線，加入 LMR-240 可模擬損耗及延遲。支援的解析網路計算反射，純量模型使用匹配增益與損耗。缺少數據、斷路及未支援的組合會有提示。混頻器採理想和頻及差頻模型。請在設備詳細資料查看假設。')],
   [t('Keep your own work','保存你的實驗'),t('Save a named copy or export your project as JSON. Project links include names, wiring and values in the URL fragment. Imported response data stays out of links. The CSV download exports measurements from the selected receiver.','可儲存命名副本或匯出 JSON 專案。分享連結的網址片段會包含名稱、線路與數值，不含匯入的量測檔。CSV 會匯出所選儀器的量測資料。')]
  ]
  setDialog(t('Free Bench guide','自由實驗桌指南'),items.map(([a,b])=>`<div class="listRow"><h3>${a}</h3><p class="reading" style="margin-top:7px">${b}</p></div>`).join('')+`<div class="spread wrap" style="margin-top:14px">${btn('new','grid',t('Open an example','載入範例'))}${btn('add','plus',t('Add equipment','加入設備'),'primary')}</div>`)
 }
 function events(e){
  const b=e.target.closest('[data-fb]')
  if(!b||!alive)return
  const act=b.dataset.fb,key=b.dataset.key,i=+b.dataset.i
  const n=selected()
  switch(act){
   case 'undo':restore(undo,redo);break
   case 'redo':restore(redo,undo);break
   case 'new':examples();break
   case 'preset':replace(preset(key));break
   case 'save':save();break
   case 'rename':save(true);break
   case 'projects':projects();break
   case 'title':case 'store':{
    const title=id('fbTitleInput').value.trim()||t('Bench ','實驗桌 ')+new Date().toLocaleTimeString()
    if(act==='store'){
     const list=storage.get('free.projects',[])
     list.unshift({circuit:{...circuit,title},date:Date.now()})
     if(!storage.set('free.projects',list))return snapshotError(t('Storage is unavailable. Download the project instead.','無法使用儲存空間，請下載專案。'))
    }
    transact(()=>{circuit.title=title});close()
    notify(act==='store'?t('Saved to My benches','已儲存到我的實驗桌'):t('Bench renamed','已重新命名實驗桌'));break
   }
   case 'open':case 'drop':case 'deleteCopy':{
    const arr=storage.get('free.projects',[])
    if(act==='open'){try{replace(parseProject(arr[i].circuit))}catch{snapshotError(t('This copy could not be read.','無法讀取此副本。'))}}
    if(act==='drop'){b.dataset.fb='deleteCopy';b.className='outline';b.textContent=t('Delete?','刪除？')}
    if(act==='deleteCopy'){arr.splice(i,1);storage.set('free.projects',arr);projects()}
    break
   }
   case 'files':files();break
   case 'json':download(JSON.stringify(circuit),'rf-bench.json','application/json');break
   case 'chooseJson':id('fbJsonFile').click();break
   case 'chooseS2p':id('fbDataFile').click();break
   case 'sample':dataReady(readS2P('# MHz S DB R 50\n50 -28 0 -0.2 -12 -0.2 -12 -28 0\n150 -22 0 -0.4 -35 -0.4 -35 -22 0\n250 -12 0 -1 -69 -1 -69 -12 0\n350 -4 0 -3.01 -90 -3.01 -90 -4 0\n450 -1 0 -12 -140 -12 -140 -1 0\n550 -0.5 0 -24 -170 -24 -170 -0.5 0'),t('Synthetic low-pass','合成低通範例'));break
   case 'autoTest':try{replace(measuredBench(readFile.samples,readFile.label))}catch{snapshotError(t('No overlap with the VNA frequency range.','超出網路分析儀頻率範圍。'))}break
   case 'addCustom':add('custom',readFile);break
   case 'share':{
    if(sampleCount())return
    const href=env.base+'#free?'+new URLSearchParams({c:JSON.stringify(circuit)})
    id('fbShareField').innerHTML=`<p class="reading" style="margin-top:12px">${t('Includes device labels, bench name and all settings.','包含設備標籤、實驗桌名稱及所有設定。')}</p><div class="flex"><input class="editor grow" style="min-width:0" readonly aria-label="URL" id="fbLink" value="${esc(href)}">${btn('copy','share',t('Copy link','複製連結'),'primary')}</div>`;break
   }
   case 'copy':{const f=id('fbLink');f.select()
    if(navigator.clipboard?.writeText)navigator.clipboard.writeText(f.value).then(()=>b.textContent=t('Copied','已複製')).catch(()=>f.select())
    else b.textContent=t('Select & copy','請手動複製')
    break}
   case 'add':palette();break
   case 'insert':palette(i);break
   case 'addType':add(key);break
   case 'edit':edit();break
   case 'setLabel':{const v=id('fbLabel').value.trim();transact(()=>n.label=v);close();break}
   case 'resetNode':transact(()=>n.params=defaults(n.type));close();break
   case 'delete':close();remove(n.id);break
   case 'duplicate':insert=null;pending=null;add(n.type,n);break
   case 'limits':limits();break
   case 'help':help();break
   case 'toControls':id('fbStage').classList.remove('enlarged');id('fbTabs').scrollIntoView({block:'start'});break
   case 'toPatch':id('fbStage').scrollIntoView({block:'start'});break
   case 'motion':playing=!playing;topTools();draw();break
   case 'expand':id('fbStage').classList.toggle('enlarged');break
   case 'bigplot':id('fbResults').classList.toggle('enlarged');break
   case '3d':case '2d':if(act!==mode)mountView(act);break
   case 'plus':case 'minus':view?.zoom?.(act==='plus'?1.2:1/1.2);break
   case 'reset':view?.reset?.();break
   case 'cancel':pending=null;refresh();break
   case 'device':case 'list':case 'wires':editor=act;inspector();break
   case 'port':port(key);break
   case 'wire':connect(id('fbOutput').value,id('fbInput').value);break
   case 'cut':cut(i);break
   case 'bridge':{
    const leads=bridge(n)
    if(leads)transact(()=>{circuit.wires=leads})
    break
   }
   case 'select':select(key);break
   case 'pin':pin=pin?null:series;resultView();notify(pin?t('Pinned the current trace for comparison.','固定目前曲線以便比較。'):t('Reference removed','已移除參考線'));break
   case 'reference':delta=delta==null?closest(series.points,circuit.marker).x:null;markerRow();break
   case 'peak':{
    const direction=series.key==='s11'?-1:1
    const pt=series.points.reduce((a,p)=>finite(p.y)&&(!a||direction*p.y>direction*a.y)?p:a,null)
    if(pt)mark(pt.x);break
   }
   case 'csv':csv();break
  }
 }
 on(document,'click',events)
 on(document,'input',e=>{if(e.target.dataset.slide)params(e.target.dataset.slide,+e.target.value,true)})
 on(document,'change',e=>{
  const a=e.target
  if(a.dataset.field)params(a.dataset.field,a.valueAsNumber)
  if(a.dataset.slide)syncFields(selected())
  if(a.dataset.toggle)params(a.dataset.toggle,+a.checked)
  if(a.id==='fbDevice')select(a.value)
  if(a.id==='fbReceiver'){watch(a.value);measure()}
  if(a.id==='fbMetric'){circuit.metric=a.value;pin=delta=null;measure()}
  if(a.id==='fbFreq'){if(finite(a.valueAsNumber))mark(a.valueAsNumber);else markerRow()}
  if(a.id==='fbJsonFile'||a.id==='fbDataFile'){
    const file=a.files[0];a.value='';if(id('fbErr'))id('fbErr').textContent=''
    readInput(file,a.id==='fbJsonFile')
  }
 })
 on(document,'keydown',e=>{
  if(e.target.dataset.slide&&['ArrowRight','ArrowUp','ArrowLeft','ArrowDown'].includes(e.key)){
   e.preventDefault()
   const n=selected(),key=e.target.dataset.slide,p=equipment[n.type].params.find(p=>p.key===key)
   const direction=['ArrowRight','ArrowUp'].includes(e.key)?1:-1
   params(key,n.params[key]+direction*p.step*(e.shiftKey?10:1))
   return
  }
  if(e.key==='Enter'&&(e.target.dataset.field||e.target.id==='fbFreq'))e.target.blur()
  if(e.key==='Enter'&&['fbTitleInput','fbLabel'].includes(e.target.id))e.target.nextElementSibling?.click()
  if(id('modal').open||e.target.closest('input,textarea,select,[contenteditable]'))return
  if(e.key==='Escape'&&pending){pending=null;refresh()}
  if((e.ctrlKey||e.metaKey)&&['z','y'].includes(e.key.toLowerCase())){
   e.preventDefault();if(e.shiftKey||e.key.toLowerCase()==='y')restore(redo,undo);else restore(undo,redo)
  }
 })
 on(window,'pagehide',remember)
 init()
 return {dispose(){alive=false;abort.abort();remember();plot?.dispose();view?.dispose()},save,projects,language(value){zh=value;layout()}}
}
