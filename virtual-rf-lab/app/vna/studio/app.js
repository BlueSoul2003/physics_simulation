import {mountCalibration} from './calibration.js'
import {networks} from './network.js'
import {microwave} from './microwave.js'
import {course,labels,order,singles,spectral,paramNames} from './lessons.js'
import {icon} from './icons.js'
import {graph,sample,fmt,plain,clamp} from './plot.js'
import {createSchematic} from './schematic.js'
import {mountChain} from './chain.js'

const $=id=>document.getElementById(id), all={...networks,...microwave}
const esc=str=>String(str).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const storage={
  get(key,fallback){try{return JSON.parse(localStorage.getItem('vrf.studio.'+key))??fallback}catch{return fallback}},
  set(key,value){try{localStorage.setItem('vrf.studio.'+key,JSON.stringify(value));return true}catch{return false}}
}
let zh=storage.get('zh',false), done=storage.get('done',{}), records=storage.get('records',[])
const t=(en,cn)=>zh?cn:en
const labName=k=>labels[k][zh?1:0],pad=n=>String(n).padStart(2,'0')
const btn=(action,svg,title,cls='icon',show=false)=>`<button class="${cls}" data-do="${action}" title="${esc(title)}" aria-label="${esc(title)}">${svg?icon(svg):''}${show?'<span>'+title+'</span>':''}</button>`
const name=k=>({s11:'S₁₁',s21:s.device==='amp'?t('Gain','增益'):'S₂₁',level:t('Power','功率'),phase:t('Phase','相位'),smith:t('Smith','史密斯圖')})[k]
const unit=k=>k==='level'?'dBm':k==='phase'?'°':'dB'
const ports=k=>k==='spectrum'?[false,true]:singles.includes(k)?[true,false]:[true,true]
const live=()=>ports(s.device).every((v,i)=>!v||s.connected[i])
const readout=()=>s.metric==='smith'?'s11':s.metric
const metrics=k=>spectral.includes(k)?['level']:[...(singles.includes(k)?[]:['s21']),'s11',...(microwave[k]?['smith','phase']:[])]
let sandbox=null,openId=0
let m,s,r,lesson,trace=[],pin=null,stage,stageMode='3d',seq=0,stageData,quizStep=0,verified=false,timer,feedback='',quizFail=-1
const redraw=graph($('plot'),f=>adjust('freq',f))
function notify(str){
 clearTimeout(timer);$('toast').textContent=str;$('toast').classList.add('on')
 timer=setTimeout(()=>$('toast').classList.remove('on'),3100)
}
function modal(title,html=''){
 $('modalTitle').textContent=title;$('content').innerHTML=html
 if(!$('modal').open)$('modal').showModal()
 $('modal').scrollTop=0
}
const close=()=>$('modal').close()
$('modal').addEventListener('click',e=>{if(e.target===$('modal')){const b=e.target.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)close()}})
$('closeModal').onclick=close
$('closeModal').innerHTML=icon('x',21)
function bounds(key){
 if(key==='freq')return {min:m.min,max:m.max,step:.01}
 if(key==='power')return {min:-60,max:s.device==='mixer'?-10:s.device==='amp'||s.device==='spectrum'?0:10,step:.1}
 return m.params.find(x=>x.key===key)
}
function normalize(key,value){
 const {min,max,step}=bounds(key)
 return +clamp(Math.round(value/step)*step,min,max).toFixed(4)
}
function val(k){return k==='freq'||k==='power'?s[k]:s.params[k]}
function change(k,value){if(k==='freq'||k==='power')s[k]=value;else s.params[k]=value}
function start(k,data={},restore=false){
 leaveFree()
 if(!order.includes(k))k='filter'
 close();m=all[k];lesson=course(t)[k]
 const options=metrics(k)
 s={device:k,params:Object.fromEntries(m.params.map(x=>[x.key,x.value])),freq:m.freq,power:m.power,metric:k==='line'?'smith':options[0],connected:ports(k),selected:null,playing:!matchMedia('(prefers-reduced-motion: reduce)').matches}
 if(restore && done[k]===1)data=storage.get('resume.'+k,{})
 if(options.includes(data.metric))s.metric=data.metric
 for(const key of ['freq','power',...m.params.map(p=>p.key)]){
   if(data[key]!==undefined&&Number.isFinite(+data[key]))change(key,normalize(key,+data[key]))
 }
 pin=null;verified=false;quizStep=restore?Math.min(3,done[k]||0):0;feedback='';quizFail=-1
 history.replaceState(null,'','#'+k)
 render()
 stage?.reset?.()
 if(!stage)selectStage(stageMode)
}
function leaveFree(){
 ++openId
 if(!sandbox)return
 sandbox.dispose();sandbox=null
 document.body.classList.remove('free-open')
 $('freeRoot').replaceChildren();$('freeRoot').hidden=true
}
function resumeGuided(){
 leaveFree()
 if(!s)return start('filter',{},true)
 history.replaceState(null,'','#'+s.device);render();selectStage(stageMode)
}
async function openFree(payload='',fromGuided=false){
 close();exitBig()
 const token=++openId
 try{
   const {mountFree}=await import('./free.js')
   if(token!==openId)return
   ++seq;stage?.dispose();stage=null
   sandbox?.dispose();sandbox=null
   document.body.classList.add('free-open');$('freeRoot').hidden=false
   renderNav(true)
   sandbox=mountFree($('freeRoot'),{storage,modal,close,notify,download,zh,t,esc,btn,payload,lesson:fromGuided&&s?{s,m}:null,base:location.href.split('#')[0]})
   if(!payload)history.replaceState(null,'','#free')
   window.scrollTo(0,0)
 }catch(e){
   console.error(e);document.body.classList.remove('free-open');$('freeRoot').hidden=true
   resumeGuided();notify(t('Free Bench could not load. Reload to retry.','無法載入自由實驗桌，請重新整理。'))
 }
}
function fromUrl(){
 const [k,q]=location.hash.slice(1).split('?')
 if(k==='free')return openFree(q||'')
 const props=Object.fromEntries(new URLSearchParams(q||''))
 start(k||'filter',props,!q)
}
window.addEventListener('hashchange',fromUrl)
function renderNav(free){
 document.documentElement.lang=zh?'zh-Hant':'en'
 $('nav').innerHTML=btn('home','cube',t('Guided','引導實驗'),free?'':'active',true)+btn('free','layers',t('Free Bench','自由實驗桌'),free?'active':'navFree',true)+btn('library','grid',t('Experiments','實驗課程'),'',true)+btn('chain','chain',t('Signal chain','訊號鏈'),'',true)+btn('guide','book',t('Field guide','學習指南'),'',true)
 $('utility').innerHTML=btn('notebook','note',free?t('My benches','我的實驗桌'):t('Notebook','筆記本'),'outline',true)+`<button id="lang" data-do="lang">${t('繁中','EN')}</button>`
}
function render(){
 document.documentElement.lang=zh?'zh-Hant':'en'
 lesson=course(t)[s.device]
 const k=s.device,n=order.indexOf(k)
 document.title=labName(k)+' · Virtual RF Lab'
 renderNav(false)
 $('titleRow').innerHTML=`<div class="titleHead"><button data-do="library" class="index" aria-label="${t('All experiments','所有實驗')}"><small>LAB</small>${pad(n+1)}</button>
 <div><h1><button data-do="library" class="pickTitle">${labName(k)} ${icon('down',19)}</button></h1>
 <div class="subhead"><span class="model">${labels[k][2]}</span><i class="sep"></i><span class="band">${m.min} – ${m.max} MHz</span><i class="sep"></i>
 <button data-do="info">${icon('info',13)} ${t('Model details','模型說明')}</button></div></div></div>
 <div class="titleActions">${btn('prev','left',t('Previous experiment','上一個實驗'),'icon outline')}${btn('next','right',t('Next experiment','下一個實驗'),'icon outline')}
 ${btn('share','share',t('Share setup','分享設定'),'outline',true)}${btn('save','save',t('Save reading','儲存讀值'),'outline',true)}</div>`
 $('foot').innerHTML=`<div class="flex wrap">${btn('fork','layers',t('Edit this setup in Free Bench','在自由實驗桌編輯此設定'),'outline',true)}<span>${t('Educational simulation · No hardware required','教學模擬 · 無需實體儀器')}</span></div><div class="flex"><button class="link" data-do="refs">${t('Sources & limits','參考資料與限制')}</button> <i class="sep"></i><a href="../">${t('Classic lab','原版實驗室')} ${icon('external',13)}</a></div>`
 renderControls();renderLesson();renderGraphHead();renderOverlay();measure(true)
}
function renderOverlay(){
 const dim=stageMode==='3d'
 $('mode').innerHTML=`<button class="${dim?'active':''}" data-do="3d">${icon('cube',15)}${t('3D bench','3D 實驗桌')}</button><button class="${!dim?'active':''}" data-do="2d">${icon('wiring',16)}${t('Schematic','電路圖')}</button>`
 $('camera').innerHTML=(dim?btn('zoom-','minus',t('Zoom out','縮小'))+btn('zoom+','plus',t('Zoom in','放大'))+btn('camera','rotate',t('Reset view','恢復視角')):'')+btn('full','expand',t('Toggle full view','全螢幕切換'))
 const ok=live(),status=ok?(s.playing?t('Signal flow','訊號流向'):t('Flow paused','動畫暫停')):t('Open circuit','尚未連接')
 $('stage-bottom').innerHTML=`<button data-do="${ok?'motion':'wiring'}" class="glass"><i class="status ${ok?'':'off'}"></i>${status}${icon(ok?(s.playing?'pause':'play'):'wiring',12)}</button>
 <div class="hint">${!ok?t('Select matching cable ends','選取對應的兩端'):dim?icon('rotate')+' '+t('Drag to rotate','拖曳以旋轉'):t('Select a cable to unplug','選取電纜以拔除')}</div>${btn('wiring','wiring',t('Wiring','接線'),'glass',true)}`
}
async function selectStage(mode){
 const id=++seq
 stageMode=mode;renderOverlay()
 stage?.dispose();stage=null
 $('host').replaceChildren()
 try{
   if(mode==='3d'){
     const {createBench}=await import('./bench3d.js?v=free1')
     if(id!==seq)return
     stage=createBench($('host'),pick,f=>adjust('freq',f))
   }else stage=createSchematic($('host'),pick)
   stage.update(stageData)
 }catch(e){
  console.warn(e)
  if(mode==='3d'){selectStage('2d');notify(t('3D unavailable. The schematic keeps every measurement active.','無法使用 3D，電路圖仍可操作所有量測。'))}
 }
}
function pick(id){
 if(id==='device')return info()
 if(id==='knob'){$('n-freq').focus();$('n-freq').select();return}
 const a=['out','dutIn'].includes(id)?0:1
 if(!ports(s.device)[a])return
 if(s.connected[a]){s.connected[a]=false;s.selected=null;notify(t('Cable removed. Select its two ports to reconnect.','已拔除電纜。選擇兩埠以重新連接。'))}
 else if(s.selected===id)s.selected=null
 else if(!s.selected)s.selected=id
 else if(['out','dutIn'].includes(s.selected)!==(a===0))notify(t('Choose the other end of the same cable.','請選擇同一條電纜的另一端。'))
 else{s.connected[a]=true;s.selected=null;notify(t('Cable connected','已連接電纜'))}
 renderOverlay();measure()
}
function control(key,label,unitText){
 const {min,max,step}=bounds(key),value=val(key),v=key==='freq'?(m.max-m.min>100?1:.1):step
 return `<div class="control"><div class="spread"><label for="r-${key}">${label}</label>
 <div class="value"><input type="number" id="n-${key}" data-number="${key}" min="${min}" max="${max}" step="${step}" value="${value}" aria-label="${label} ${unitText}"><small>${unitText}</small></div></div>
 <input type="range" id="r-${key}" data-range="${key}" min="${min}" max="${max}" step="${v}" value="${value}">
 <div class="rangeEnds"><span>${min} ${unitText}</span><span>${max} ${unitText}</span></div>
 ${key==='freq'?`<div class="quick">${lesson.quick.map(f=>`<button data-do="set" data-f="${f}">${f}</button>`).join('')}</div>`:''}</div>`
}
function renderControls(){
 $('tune').innerHTML=`<div class="spread"><h3>${icon('settings',18)}${t('Controls','儀器控制')}</h3>${btn('reset','reset',t('Reset','重設'),'reset',true)}</div>`+
 control('freq',t('Marker frequency','標記頻率'),'MHz')+control('power',t(s.device==='spectrum'?'First tone power':'Source power',s.device==='spectrum'?'第一訊號功率':'訊號源功率'),'dBm')+
 m.params.map(p=>control(p.key,paramNames[p.key][zh?1:0],p.unit)).join('')+
 `<div id="sourceLink"></div>`
}
function updateValues(){
 for(const range of $('tune').querySelectorAll('[data-range]')){
   const key=range.dataset.range, v=val(key)
   range.value=v;range.style.setProperty('--pct',100*(v-range.min)/(range.max-range.min)+'%')
   $('n-'+key).value=plain(v)
 }
 $('tune').querySelectorAll('[data-f]').forEach(b=>b.classList.toggle('marked',+b.dataset.f===s.freq))
 const evidence=m.anchors?(r.isAnchor?t('Table frequency','表列頻率'):t('Interpolated','插值估算')):s.device==='mixer'?t('Hybrid model','混合模型'):t('Analytical model','解析模型')
 $('sourceLink').innerHTML=`<span class="flex">${icon('ruler',15)}${evidence}</span><button data-do="info">${t('View source','查看來源')}${icon('right',13)}</button>`
}
function adjust(key,value){
 if(!Number.isFinite(value))return updateValues()
 const v=normalize(key,value)
 if(v!==val(key)){change(key,v);measure(key!=='freq')}
 else updateValues()
}
$('tune').addEventListener('input',e=>{if(e.target.dataset.range)adjust(e.target.dataset.range,+e.target.value)})
$('tune').addEventListener('change',e=>{if(e.target.dataset.number)adjust(e.target.dataset.number,e.target.valueAsNumber)})
$('tune').addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.dataset.number)e.target.blur()})
function renderGraphHead(){
 const modes=metrics(s.device)
 $('scopeTop').innerHTML=`<h3>${icon('wave',20)}${spectral.includes(s.device)?t('Spectrum','頻譜'):t('Frequency response','頻率響應')}</h3>
 <div class="flex">${modes.length>1?`<div class="switch">${modes.map(k=>`<button data-do="metric" data-k="${k}" class="${k===s.metric?'active':''}">${name(k)}</button>`).join('')}</div>`:''}
 ${btn('pin','pin',pin?t('Remove reference trace','移除參考曲線'):t('Pin a reference trace','固定參考曲線'),pin?'icon pinned':'icon')}
 ${btn('csv','download',t('Download CSV sweep','匯出掃頻 CSV'))}${btn('plotfull','expand',t('Toggle full plot','切換圖表全螢幕'))}</div>`
}
function measures(){
 const p=s.params
 const db=(n,v,u='dB',d=2)=>[n,fmt(v,d),u]
 const spec=db(t('Level','功率'),r.level,'dBm')
 const vin=db('VSWR',r.vswr,''), s11=db(t('S₁₁ reflection','S₁₁ 反射'),r.s11)
 const s21=db(t('S₂₁ transmission','S₂₁ 傳輸'),r.s21)
 const reflected=db(t('Reflected','反射功率比'),100*r.reflected,'%')
 const out=db(t('Output power','輸出功率'),r.pout??r.delivered,'dBm')
 const z=[t('Input Z','輸入阻抗'),fmt(r.zinR,1)+(r.zinX<-.05?'−':'+')+'j'+fmt(Math.abs(r.zinX),1),'Ω']
 const floor=db(t('Noise floor','雜訊底'),r.floor,'dBm')
 const ph=db((singles.includes(s.device)?'S₁₁':'S₂₁')+t(' phase',' 相位'),r.phase,'°')
 const a={
 filter:[s21,s11,out,db(t('Group delay','群延遲'),r.delay,'ns'),vin],
 pad:[s21,out,db(t('Fixed loss','固定損耗'),r.fixedLoss),s11,vin],
 amp:[db(t('Gain','增益'),r.s21),db(t('Compression','壓縮量'),r.compression),out,db(t('Small-signal NF','小訊號雜訊指數'),r.nf),db('IP₁dB',r.p1in,'dBm'),db('OP₁dB',r.p1out,'dBm'),s11,vin],
 splitter:[db(t('Path loss','路徑損耗'),-r.s21),out,db(t('Other output','另一路輸出'),r.otherPout,'dBm'),db(t('Excess loss','額外損耗'),r.excessLoss),db(t('Isolation','隔離度'),r.isolation),s11,vin],
 load:[s11,reflected,vin,z,ph,db(t('Accepted','接受功率'),r.acceptedMW*1000,'µW')],
 line:[s11,s21,z,db(t('Wavelength','波長'),r.wavelength,'mm',1),ph,vin,out,db(t('Electrical length','電氣長度'),r.electricalLength,'°')],
 antenna:[s11,vin,db(t('Directivity','指向性'),r.directivityDBi,'dBi'),z,ph,reflected,db(t('Wavelength','波長'),r.wavelength,'mm'),db(t('Realized gain','實現增益'),r.realizedGainDBi,'dBi')],
 resonator:[s21,db(t('Bandwidth','頻寬'),r.bandwidth,'MHz',1),s11,out,ph,db('L',r.inductanceNH,'nH'),db('C',r.capacitancePF,'pF',3),db('R',r.seriesR,'Ω')],
 spectrum:[spec,floor,db(t('Second tone','第二訊號'),p.rf+p.spacing,'MHz',0),db('ENBW',r.bandwidthHz/1e6,'MHz')],
 mixer:[spec,db(t('Difference','差頻'),r.difference,'MHz',0),db(t('Sum','和頻'),r.sum,'MHz',0),db(t('Conversion loss','轉換損耗'),r.loss),floor]
 }[s.device]
 const promote=s.metric==='s11'||s.metric==='smith'?s11:s.metric==='phase'?ph:s.metric==='s21'&&s.device==='line'?s21:null
 if(promote&&a.includes(promote))a.unshift(...a.splice(a.indexOf(promote),1))
 return a
}
function measure(recompute=false){
 if(recompute)trace=sample(m,s.power,s.params)
 r=m.calc(s.freq,s.power,s.params)
 const ok=live(),k=readout()
 updateValues()
 const cv=$('plot')
 for(const [key,v] of Object.entries({min:m.min,max:m.max,now:s.freq,text:plain(s.freq)+' MHz, '+(ok?fmt(r[k])+' '+unit(k):t('disconnected','尚未連接'))}))cv.setAttribute('aria-value'+key,v)
 redraw({m,s,trace,r,unit:unit(k),name:name(k),pin,t,online:ok,quick:lesson.quick})
 $('summary').innerHTML=measures().slice(0,4).map(([a,b,c])=>`<div class="stat"><small>${a}</small><strong>${ok?b:'—'} <span>${c}</span></strong></div>`).join('')
 const ratio=a=>(a-m.min)/(m.max-m.min)
 const metric=s.metric==='smith'?'Smith':s.metric==='level'?'Power':s.metric==='phase'?'Phase':s.device==='amp'&&k==='s21'?'Gain':k.toUpperCase()
 stageData={...s,result:r,zh,metric,label:labels[s.device][2],band:labels[s.device][3],reading:fmt(r[k])+' '+unit(k),points:trace.map(q=>q[k]),trace,fractions:trace.map(q=>ratio(q.f)),fraction:ratio(s.freq)}
 stage?.update(stageData)
 const msg=$('feedback')
 if(msg&&!verified)msg.textContent=!ok?t('Connect the cables before measuring.','請先接線再量測。'):quizStep<2&&lesson.steps[quizStep][2](s,r)?t('Target reached. Check your reading.','已達目標，請檢查讀值。'):''
}
function renderLesson(){
 const step=lesson.steps[quizStep],quiz=lesson.quiz,doneNow=quizStep>=3
 let html=`<div class="spread"><span class="cap">${icon('grad',18)}${t('Lab guide','實驗指引')}</span><span class="step">${t('Step','步驟')} ${Math.min(quizStep+1,3)} / 3</span></div>
 <div class="progress">${[0,1,2].map(i=>'<b class="'+(i<=quizStep?'current':'')+'"></b>').join('')}</div>`
 if(doneNow){
   html+=`<h2>${t('Experiment complete','實驗完成')}</h2><p class="success">${quiz[3]}</p>${btn('next','arrow',t('Next experiment','下一個實驗'),'primary',true)}<button class="link" data-do="again">${t('Repeat lesson','再做一次')}</button>`
 }else if(verified){
   html+=`<h2 class="mint">${t('Measurement verified','量測正確')}</h2><p class="success">${step[3]}</p>${btn('continue','arrow',t('Continue','繼續'),'primary',true)}`
 }else if(step){
   html+=`<h2>${step[0]}</h2><p>${lesson.concept}</p><div class="task">${icon('target',18)}<span>${step[1]}</span></div>
   ${btn('check','check',t('Check measurement','檢查量測'),'primary',true)}`
 }else{
   html+=`<h2>${t('Quick check','小測驗')}</h2><p style="margin-bottom:12px">${quiz[0]}</p>`+
   quiz[1].map((v,i)=>`<button data-do="answer" data-n="${i}" class="answer outline"><b>${String.fromCharCode(65+i)}</b>${v}</button>`).join('')
 }
 $('lesson').innerHTML=html+'<div id="feedback" class="feedback" role="status">'+feedback+'</div>'
}
function advance(){
 quizStep++;verified=false;feedback='';quizFail=-1
 done[s.device]=Math.max(done[s.device]||0,quizStep)
 if(quizStep===1)storage.set('resume.'+s.device,setup())
 storage.set('done',done);renderLesson()
}
function go(k){exitBig();start(k,{},true);window.scrollTo(0,0)}
const art={
 filter:'M3 10h11q4 0 5 4l5 15q1 3 4 3h9',
 pad:'M2 20h6m24 0h6M8 11h24v18H8zM5 35 35 5m-6 0h6v6',
 splitter:'M3 20h11l12-11h11M14 20l12 11h11M3 18v4m34-15v4m0 18v4',
 amp:'M2 20h7m0-13v26l22-13zM31 20h7M15 14v12m-4-6h8',
 load:'M2 20h5l3-7 5 14 5-14 5 14 4-7h9M33 14v12M37 14v12',
 line:'M4 12h32M4 28h32M8 6v28M32 6v28M12 20q4-11 8 0t8 0',
 resonator:'M2 20h4a4 6 0 0 1 8 0 4 6 0 0 1 8 0h5m0-9v18m5-18v18m0-9h6',
 antenna:'M20 36V17M8 5l12 12L32 5M7 12a18 18 0 0 0 0 15M33 12a18 18 0 0 1 0 15M13 15a10 10 0 0 0 0 9m14-9a10 10 0 0 1 0 9',
 spectrum:'M2 32h5l3-12 3 12h4L20 5l3 27h5l3-17 3 17h4',
 mixer:'M2 18h7m22 0h7M20 29v9M31 18a11 11 0 1 1-22 0 11 11 0 0 1 22 0M12 10l16 16m0-16L12 26'
}
function library(){
 const n=order.filter(k=>done[k]===3).length
 const c=course(t)
 modal(t('Experiments','實驗課程'),`<div class="spread wrap"><p class="reading">${t('Choose any bench, or follow the sequence from the first filter to frequency conversion.','自由選擇實驗，或從第一個濾波器依序學到混頻。')}</p><b class="mint mono">${n} / 10</b></div>
 <div class="cards">${order.map((k,i)=>`<button class="card ${k===s?.device&&!sandbox?'here':''}" data-do="go" data-k="${k}">
 <span class="glyph"><svg viewBox="0 0 40 40" width="34" height="34" stroke="currentColor" fill="none" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="${art[k]}"/></svg></span>
 <span class="grow"><small class="mono">${pad(i+1)} · ${labels[k][2]}</small><b>${labName(k)}</b><small>${c[k].steps[0][0]}</small></span>
 ${done[k]===3?'<span class="mint">'+icon('check')+'</span>':icon('right',15)}</button>`).join('')}</div>
 <div class="spread wrap">${btn('cal','target',t('Practice one-port calibration','單埠校正練習'),'outline',true)}${btn('guide','book',t('New to RF? Start here','射頻入門指南'),'link',true)}</div>`)
}
function wiring(){
 const a=ports(s.device),tx=s.device==='spectrum',one=singles.includes(s.device)
 const wires=[one?t('Port 1 ↔ device','第 1 埠 ↔ 元件'):t('Port 1 → device input','第 1 埠 → 元件輸入'),tx?t('Two-tone source → RF input','雙音源 → 射頻輸入'):t('Device output → port 2','元件輸出 → 第 2 埠')]
 const extra=one?t('The same port sends the wave and senses its reflection.','同一埠送出訊號並量測反射。'):tx?t('The analyzer measures power in each frequency bin.','分析儀量測各頻帶的訊號功率。'):t('The analyzer sends a signal through the orange lead and measures the output through the teal lead.','分析儀由橘色線送出訊號，透過青色線量測輸出。')
 modal(t('Bench wiring','實驗桌接線'),`<p class="reading">${extra} ${t('On the bench, click a connected port to unplug it. Select both matching ends to reconnect.','按一下已連接的埠即可拔除。依序點選對應的兩端來重新連線。')}</p>
 ${a.map((v,i)=>v?`<div class="spread block wrap"><b class="${i?'mint':'gold'}">${wires[i]}</b><button class="outline" data-do="toggleWire" data-n="${i}">${s.connected[i]?t('Disconnect','拔除'):t('Connect','連接')}</button></div>`:'').join('')}
 <div class="spread">${btn('unplug','wiring',t('Practice wiring','練習接線'),'outline',true)}${btn('plug','check',t('Connect all','全部連接'),'primary',true)}</div>`)
}
const source=m=>`<a href="${m.url}" target="_blank" rel="noopener noreferrer">${m.source} ${icon('external',13)}</a>`
const limits=k=>zh?{
 filter:'50 Ω。依原廠典型表格對分貝值作線性插值。440 MHz 的典型損耗為 2.84 dB，下一個樣點為 545 MHz，因此無法確定精確截止位置。群延遲只到 1112.5 MHz。',
 pad:'50 Ω 固定衰減器，使用典型衰減及駐波比資料。附加損耗來自後級理想匹配衰減器，故不改變輸入匹配。',
 splitter:'兩個輸出皆接 50 Ω。各路總損耗已包含理想分配的 3.01 dB，隔離度是共同埠匹配時兩輸出之間的數值。',
 amp:'15 V，50 Ω 端接。小訊號增益、輸入駐波比和壓縮點來自典型表格。單音壓縮為平滑擬合，未計諧波，駐波比不隨輸入變化。雜訊指數從 53.3 MHz 起提供。',
 line:'理想無損線，波速 200 mm/ns。輸入參考為 50 Ω，輸出以選定負載為參考。|S₂₁|² 等於負載接收到的入射功率比例。',
 load:'電抗以 1 GHz 為基準。正電抗代表電感，負電抗代表電容。S₁₁ 顯示下限為 −160 dB。',
 resonator:'兩個 50 Ω 埠間的等效串聯 RLC 電路。負載 Q 包含兩端負載。峰值損耗決定電阻，調整時會重新計算 L 與 C 來保持指定諧振頻率。忽略寄生效應。',
 antenna:'自由空間中理想導體細線，使用正弦電流感應電動勢近似。半波長附近最可靠，忽略饋電間隙、平衡器、周遭物體和導線損耗。',
 mixer:'本振 +7 dBm。以 30 MHz 中頻的典型數據估算轉換損耗及洩漏。其他中頻與和頻的等功率假設屬教學近似。忽略壓縮和高階產物。',
 spectrum:'連續雙音，第二音低 6 dB。高斯半功率濾波，平均功率檢波。溫度 290 K，示例雜訊指數 18 dB。忽略相位雜訊、隨機抖動與檢波器偏差。'
}[k]:all[k].limits
function info(){
 const k=s.device
 modal(labName(k)+' · '+labels[k][2],`<div class="infoGrid">
 <section class="block"><h3>${t('At the marker','標記處的讀值')}</h3><p class="gold mono">${plain(s.freq)} MHz · ${plain(s.power)} dBm</p>
 ${live()?measures().map(([label,v,u])=>`<div class="data"><span>${label}</span><b>${v} ${u}</b></div>`).join(''):btn('wiring','wiring',t('Connect the circuit','連接電路'),'outline',true)}</section>
 <section class="block"><h3>${t('How it works','運作原理')}</h3><p class="reading">${lesson.concept}</p><p class="mono mint">${lesson.formula}</p>
 <p class="reading">${limits(k)}</p>${source(m)}</section></div>
 ${m.anchors?`<div class="block"><h3>${t('Typical table frequencies','表列頻率')}</h3><p class="reading">${t('Choose a sample in MHz. Dots mark table frequencies. Between them the model interpolates. Unpublished phase is left blank.','選擇頻率（MHz）。圓點為表列頻率，中間值以插值估算。未公布的相位保留空白。')}</p><div class="flex wrap">${m.anchors.map(f=>`<button class="outline mono" data-do="set" data-f="${f}">${f}</button>`).join('')}</div></div>`:''}
 <div class="spread wrap">${btn('refs','book',t('All sources & limits','全部來源與限制'),'link',true)}${btn('csv','download',t('Download sweep CSV','下載掃頻資料'),'outline',true)}</div>`)
}
function refs(){
 modal(t('Sources & model limits','資料來源與模型限制'),`<p class="reading">${t('The virtual instrument uses ideal reference planes at the device connectors. The animated cables indicate the path and add no loss. Pulse speed, hardware shapes and circuit symbols are illustrative. These simulations have not been validated against physical units.','模擬儀器將參考面設在元件接頭。電纜動畫只指示路徑，沒有額外損耗。脈衝速度、儀器外形和電路符號均為示意。模擬結果未經實體儀器驗證。')}</p>
 <div class="block"><h3>${t('Reading the results','判讀量測結果')}</h3>
 <p class="reading">${t('Typical data represent a sample response, not a guarantee for every unit. Table models interpolate in the listed dB or VSWR units. No phase is inferred from magnitude. For the amplifier the transmission reading is effective fundamental gain.','典型值反映樣本，實際個體可能不同。表格模型依 dB 或駐波比內插，沒有從振幅推算相位。放大器顯示基頻有效增益。')}</p>
 <a target="_blank" rel="noopener" href="https://www.rohde-schwarz.com/au/products/test-and-measurement/essentials-test-equipment/spectrum-analyzers/understanding-s-parameters_257831.html">Rohde & Schwarz · S-parameters ↗</a><br>
 <a target="_blank" rel="noopener" href="https://www.keysight.com/us/en/learn/hubs/measurement-fundamentals/network-analysis.html">Keysight · Network analysis & calibration ↗</a></div>
 ${order.map(k=>`<div class="listRow"><div class="spread wrap"><h3>${labName(k)}</h3>${source(all[k])}</div><p class="reading" style="margin-top:8px">${limits(k)}</p></div>`).join('')}
 <div class="listRow muted">Three.js · <a href="../vendor/THREE-LICENSE.txt">MIT</a> &nbsp; Inter · <a href="fonts/inter-LICENSE.txt">OFL</a> &nbsp; IBM Plex Mono · <a href="fonts/ibmplexmono-LICENSE.txt">OFL</a></div>`)
}
function guide(){
 const glossary=[
 [t('How to read the graph','如何看圖'),t('Frequency increases to the right. The vertical scale shows the selected quantity. Drag the amber marker, type a value, or tap a preset. Arrow keys change MHz. Hold Alt for tenths or Shift for tens. Pin a trace before changing a component to see the old response as a dashed line.','頻率由左向右增加，縱軸顯示選定的量。拖曳橘色標記、輸入數值或點選預設值。方向鍵以 1 MHz 移動，Alt 為 0.1，Shift 為 10。調整元件前固定曲線，便可與虛線比較。')],
 [t('Frequency and wavelength','頻率與波長'),t('1 MHz means one million cycles per second. 1 GHz is 1000 MHz. Wavelength is the distance a wave travels in one cycle. At 2.4 GHz it is about 125 mm in air and shorter in most cables.','1 MHz 是每秒一百萬次週期，1 GHz 等於 1000 MHz。波長是波在一個週期內行進的距離。在 2.4 GHz，空氣中的波長約為 125 mm，電纜中通常更短。')],
 [t('VNA, S₁₁ and S₂₁','網路分析儀、S₁₁ 與 S₂₁'),t('A vector network analyzer (VNA) sweeps a source and compares waves at its ports. S₁₁ measures reflection at the driven port. S₂₁ measures forward transmission to port 2. A value of −20 dB means 1% of incident power for that path. Return loss is the negative of S₁₁ in dB.','向量網路分析儀掃描頻率並比較各埠的波。S₁₁ 量測輸入埠反射，S₂₁ 量測向第 2 埠的傳輸。−20 dB 代表入射功率的 1%。回波損耗等於 S₁₁ 分貝值的負值。')],
 [t('Impedance and the Smith chart','阻抗與史密斯圖'),t('Impedance is resistance plus imaginary reactance. On the Smith chart the horizontal axis is purely resistive. Inductive loads sit above it and capacitive loads below. The distance to the center is |Γ|. Select the complex load and vary R and X.','阻抗由電阻與虛部電抗組成。史密斯圖的水平軸代表純電阻，上半部為電感性，下半部為電容性。到中心的距離為 |Γ|。選擇複數負載並調整 R 和 X。')],
 [t('Resolution bandwidth and noise','解析頻寬與雜訊'),t('A spectrum analyzer reports power versus frequency. Its resolution filter blurs each tone. In this model a Gaussian filter with a smaller RBW collects less white noise and separates nearby tones. Real analyzers can require longer sweeps at narrow RBW.','頻譜分析儀顯示每個頻率的功率。解析濾波器讓每個訊號展寬。此處高斯濾波器的 RBW 越小，接收的白雜訊越少，也越能分辨相近訊號。真實儀器可能需更長掃描時間。')],
 [t('Calibration and the reference plane','校正與參考面'),t('A fixture or cable can add loss, delay and mismatch. A real two-port calibration can use short, open, load and thru standards to estimate systematic errors. Here the reference planes are already at the device. Add cable loss explicitly in Signal chain.','夾具及電纜會帶來損耗、延遲與失配。雙埠校正可使用短路、開路、負載和直通標準件估算系統誤差。此處參考面已在元件端。可在訊號鏈另加電纜損耗。')],
 [t('Phase, group delay and missing data','相位、群延遲與缺少的資料'),t('Phase gives relative angle. It wraps at ±180°. Group delay describes the local slope of unwrapped phase versus angular frequency with a minus sign. The filter has a separate group-delay table with a limited frequency span. A dash means there is no supported value.','相位代表相對角度，在 ±180° 處繞回。群延遲等於展開相位對角頻率的斜率取負值。濾波器有獨立群延遲資料表，頻率範圍有限。破折號表示沒有支援的數值。')]]
 modal(t('Field guide','學習指南'),`<h3>${t('Your first measurement','第一次量測')}</h3>
 <p class="reading" style="margin-top:8px">${t('Start with the low-pass filter. Select 400 MHz, then 440 MHz, then 580 MHz. Watch how the output falls as your tone moves out of the passband. The bench is prewired so you can measure right away.','從低通濾波器開始。依序選擇 400、440、580 MHz。觀察當訊號離開通帶時，輸出如何降低。實驗桌已接好線，可直接量測。')}</p>
 <div class="block"><h3>${t('Try the power converter','試試功率換算')}</h3><p class="reading">${t('dBm is power relative to 1 mW. dB compares two powers. Every +10 dB multiplies power by ten.','dBm 以 1 mW 為基準，dB 比較兩個功率。每增加 10 dB，功率變為十倍。')}</p>
 <div class="spread wrap"><label for="watts" id="wattLabel" class="mono gold"></label><strong class="mint mono" id="wattAnswer"></strong></div><input style="width:100%" type="range" id="watts" min="-60" max="30" value="0">
 <div class="spread muted mono"><small>−60 dBm</small><small>+30 dBm</small></div></div>
 ${glossary.map(([a,b],i)=>`<details ${i===0?'open':''}><summary>${a}</summary><p>${b}</p></details>`).join('')}
 <div class="spread wrap" style="margin-top:16px">${btn('cal','target',t('Try one-port calibration','單埠校正練習'),'outline',true)}${btn('refs','book',t('Sources & limits','資料來源與限制'),'link',true)}${btn('library','grid',t('Choose an experiment','選擇實驗'),'primary',true)}</div>`)
 const update=()=>{const v=+$('watts').value,w=10**(v/10)
 $('wattLabel').textContent=v+' dBm';$('wattAnswer').textContent=(w<.1?Number((w*1000).toPrecision(4))+' µW':Number(w.toPrecision(4))+' mW')+'  ·  '+Number(Math.sqrt(w*.05).toPrecision(4))+' V RMS @ 50 Ω'}
 $('watts').oninput=update;update()
}
function setup(){return {freq:s.freq,power:s.power,metric:s.metric,...s.params}}
function shareUrl(){return location.href.split('#')[0]+'#'+s.device+'?'+new URLSearchParams(setup())}
function share(){
 modal(t('Share this setup','分享實驗設定'),`<p class="reading">${t('This link opens a connected bench with your device, settings and marker. Your notebook and lesson progress stay private.','連結會開啟已接線的實驗桌並保留元件、設定與標記。筆記和進度只留在本機。')}</p>
 <div class="flex wrap" style="margin-top:16px"><input class="editor grow" style="min-width:0" aria-label="URL" id="setupUrl" value="${esc(shareUrl())}" readonly>${btn('copy','share',t('Copy link','複製連結'),'primary',true)}</div>`)
}
const formatRec=rec=>`<div class="spread wrap"><h3>${labName(rec.device)} · ${rec.settings.freq} MHz</h3><span class="mono mint">${esc(rec.reading)}</span></div>`
function current(){
 const k=readout()
 return {device:s.device,settings:setup(),time:new Date().toISOString(),reading:(s.metric==='phase'?(singles.includes(s.device)?'S₁₁ ':'S₂₁ '):'')+name(k)+'  '+fmt(r[k])+' '+unit(k),measurements:measures().map(q=>q.join(' ')),source:m.url}
}
function save(){
 if(!live())return wiring()
 modal(t('Save reading','儲存讀值'),`${formatRec(current())}<div class="block">${measures().map(([label,v,u])=>`<div class="data"><span>${label}</span><b>${v} ${u}</b></div>`).join('')}</div>
 <label for="memo">${t('What did you observe?','你觀察到什麼？')}</label><textarea id="memo" maxlength="2000" placeholder="${t('Optional notes…','選填實驗筆記…')}"></textarea>
 <div class="spread wrap" style="margin-top:12px"><small>${t('Saved in this browser only.','只儲存在這個瀏覽器。')}</small>${btn('record','save',t('Save to notebook','加入筆記本'),'primary',true)}</div>`)
}
function notebook(){
 modal(t('Lab notebook','實驗筆記本'),`<div class="spread wrap"><p class="reading">${t('Saved locally in this browser. Reopen a setup to repeat the measurement.','筆記儲存在本機瀏覽器。開啟設定即可重做量測。')}</p>
 ${records.length?btn('export','download',t('Export notes','匯出筆記'),'outline',true):''}</div>`+
 (records.length?records.map((rec,i)=>`<div class="block">${formatRec(rec)}<small>${new Date(rec.time).toLocaleString()} · ${rec.settings.power} dBm</small><p style="white-space:pre-wrap;margin:10px 0">${esc(rec.memo)}</p>
 <div class="spread"><button class="outline" data-do="load" data-n="${i}">${icon('reset')} ${t('Restore setup','恢復設定')}</button><button class="icon" aria-label="${t('Delete note','刪除筆記')}" data-do="remove" data-n="${i}">${icon('trash')}</button></div></div>`).join(''):`<div class="block"><h3>${t('No readings yet','尚未儲存讀值')}</h3><p class="reading">${t('Record a measurement to keep the frequency, power, settings, readings and your observations together.','儲存頻率、功率、設定、讀值及你的觀察。')}</p>${btn('save','save',t('Save current reading','儲存目前讀值'),'primary',true)}</div>`))
}
function download(str,filename,type){
 const url=URL.createObjectURL(new Blob([str],{type}))
 const a=document.createElement('a');a.href=url;a.download=filename;document.body.append(a);a.click();a.remove()
 setTimeout(()=>URL.revokeObjectURL(url),3000)
}
function csv(){
 if(!live())return wiring()
 const cols={s21:s.device==='amp'?'fundamental_gain_dB':'s21_dB',s11:'s11_dB',phase:singles.includes(s.device)?'s11_phase_deg':'s21_phase_deg',re:'gamma_real',im:'gamma_imag',zinR:'r_in_ohm',zinX:'x_in_ohm',vswr:'VSWR',pout:'output_dBm',delivered:'delivered_dBm',level:'level_dBm',floor:'noise_dBm',delay:'group_delay_ns',compression:'compression_dB',nf:'noise_figure_dB',otherPout:'other_output_dBm',realizedGainDBi:'realized_gain_dBi',isAnchor:'table_frequency'}
 const keys=Object.keys(cols).filter(k=>trace.some(row=>row[k]!=null))
 const data=trace.some(a=>a.f===s.freq)?trace:[...trace,{f:s.freq,...r}].sort((a,b)=>a.f-b.f)
 const str=[['device','source_dBm',...m.params.map(p=>p.key+'_'+p.unit),'frequency_MHz','marker',...keys.map(k=>cols[k])],
 ...data.map(row=>[s.device,s.power,...m.params.map(p=>s.params[p.key]),+row.f.toFixed(9),row.f===s.freq?1:0,...keys.map(k=>row[k]??'')])].map(row=>row.join(',')).join('\r\n')
 download(str,'rf-'+s.device+'-'+s.freq+'MHz.csv','text/csv;charset=utf-8')
}
function exitBig(){document.querySelectorAll('.enlarged').forEach(e=>e.classList.remove('enlarged'))}
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('modal').open)exitBig()})
document.querySelector('.skip').onclick=e=>{e.preventDefault();if(sandbox)$('freeRoot').querySelector('button')?.focus();else $('n-freq').focus()}
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-do]')
 if(!b)return
 const action=b.dataset.do,ix=+b.dataset.n,k=b.dataset.k
 switch(action){
 case 'home':exitBig();if(sandbox)resumeGuided();window.scrollTo(0,0);break
 case 'free':if(!sandbox)openFree();else window.scrollTo(0,0);break
 case 'fork':openFree('',true);break
 case 'library':library();break
 case 'cal':modal(t('One-port calibration','單埠校正'));mountCalibration($('content'),zh);break
 case 'chain':modal(t('Signal chain','訊號鏈'));mountChain($('content'),zh);break
 case 'go':go(k);break
 case 'next':case 'prev':go(order[(order.indexOf(s.device)+(action==='next'?1:-1)+order.length)%order.length]);break
 case 'lang':zh=!zh;storage.set('zh',zh);feedback='';if(sandbox){renderNav(true);sandbox.language(zh)}else render();break
 case 'set':close();adjust('freq',+b.dataset.f);break
 case 'metric':s.metric=k;renderGraphHead();measure();break
 case 'pin':if(!live())return wiring();pin=pin?null:trace;renderGraphHead();measure();notify(pin?t('Reference pinned. Change a control to compare.','已固定參考曲線。調整控制項進行比較。'):t('Reference removed','已移除參考曲線'));break
 case 'again':start(s.device);break
 case 'reset':{const previousStep=quizStep;start(s.device);quizStep=previousStep;renderLesson();notify(t('Settings reset','設定已重設'));break}
 case 'check':
   if(!live())return wiring()
   if(lesson.steps[quizStep][2](s,r)){feedback='';verified=true;renderLesson()}
   else $('feedback').textContent=t('Check the target above. You can type exact numbers into the controls.','請比對上方目標，可在控制欄輸入精確數值。')
   break
 case 'continue':advance();break
 case 'answer':if(ix===lesson.quiz[2])advance()
   else{$('feedback').textContent=t('Try again. ','再試一次。')+lesson.quiz[3];b.style.borderColor='var(--gold)'}
   break
 case 'guide':guide();break
 case 'refs':refs();break
 case 'info':info();break
 case 'wiring':wiring();break
 case 'toggleWire':s.connected[ix]=!s.connected[ix];s.selected=null;measure();renderOverlay();wiring();break
 case 'plug':case 'unplug':s.connected=action==='plug'?ports(s.device):[false,false];s.selected=null;close();renderOverlay();measure();break
 case 'motion':s.playing=!s.playing;renderOverlay();measure();break
 case '2d':case '3d':if(stageMode!==action)selectStage(action);break
 case 'zoom-':case 'zoom+':stage?.zoom?.(action==='zoom+'?1.16:1/1.16);break
 case 'camera':stage?.reset?.();break
 case 'full':case 'plotfull':$(action==='full'?'stage':'scope').classList.toggle('enlarged');break
 case 'csv':csv();break
 case 'share':share();break
 case 'copy':try{await navigator.clipboard.writeText($('setupUrl').value);b.textContent=t('Copied','已複製')}catch{$('setupUrl').select();b.textContent=t('Select & copy','請手動複製')}break
 case 'save':if(sandbox){close();sandbox.save()}else save();break
 case 'record':records.unshift({...current(),memo:$('memo').value});close();notify(storage.set('records',records)?t('Reading saved to Notebook','已加入筆記本'):t('Storage unavailable. Export notes before leaving.','無法儲存，請在離開前匯出筆記。'));break
 case 'notebook':if(sandbox)sandbox.projects();else notebook();break
 case 'load':{const rec=records[ix];start(rec.device,rec.settings);break}
 case 'remove':b.textContent=t('Delete?','確認刪除？');b.className='outline';b.dataset.do='confirmRemove';break
 case 'confirmRemove':records.splice(ix,1);storage.set('records',records);notebook();break
 case 'export':download(JSON.stringify(records,null,2),'rf-notebook.json','application/json');break
 }
})
fromUrl()
