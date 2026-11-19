import {initBenchShell} from './bench-shell.js?v=20261026-fullheight';
import {createGraphHistory,electricalEqual,connectionCandidates} from './bench-history.js?v=20261026-actions';
import {initCourseShell} from './course-shell.js?v=20261120';
const shell = initBenchShell();
let course, bankKey, restoringBank=false, desiredVnaSettings=null;
const B=window.BenchCore, C=window.VnaCore, el=id=>document.getElementById(id);
const storageKey='virtual-rf-lab.bench.v1';
const descriptors={
 vna:{short:'VNA',title:'Keysight E5063A',detail:'ENA · Option 265',color:'#77cafa',note:'2-port · 100 kHz–6.5 GHz。與詳細面板共用接線、接收器與捕獲；放大器範圍 1–3 GHz。'},
 sa:{short:'SA',title:'RIGOL RSA3030N',detail:'GPSA · PA option',color:'#f0bd72',note:'9 kHz–3 GHz · RSA3000-PA。GPSA 接收器與 SA 儀器面板共用設定和曲線；訊號來自此桌面的 RF IN。'},
 sg:{short:'SG',title:'Signal Generator',detail:'Generic CW source',color:'#ada9f6',note:'通用連續波訊號產生器。頻率與功率在量測區設定；RF 預設關閉。'},
 amp:{short:'AMP',title:'Amplifier',detail:'1–3 GHz · A / B',color:'#ed9b93',note:'原創 1–3 GHz 放大器。可選線性參考或教學增益壓縮；IN／OUT 方向會改變量測。'},
 phase_shifter:{short:'PH',title:'Phase Shifter',detail:'Ideal · −180° to 180°',color:'#9bd4cb',note:'理想匹配、互易移相器。可比較 S21 相位；固定相位模型不等於真實寬頻延遲線。'},
 attenuator:{short:'ATT',title:'Attenuator',detail:'Matched · 10 dB',color:'#9ebfad',note:'理想匹配、雙向等衰減的元件。可設定 0–100 dB；不包含頻率色散或功率限制。'},
 load:{short:'50Ω',title:'50 Ω Load',detail:'Matched termination',color:'#bcc7d4',note:'可選 50 Ω、Open、Short 或電阻負載。在下方解析視圖觀察來源平面的反射。'}
};
function starterGraph(){let next={...B.defaultGraph('vna'),cables:[]};for(const node of next.nodes)if(!['vna','amp'].includes(node.type))next=B.stowNode(next,node.id);return next;}
let graph=starterGraph(), settings={frequencyHz:2e9,powerDbm:-30,outputEnabled:false};
const graphHistory=createGraphHistory(graph,{validate:B.validateGraph});
let statusTimer,statusSource=null,quickNode=null,candidates=new Set(),lastProtection=false;
let selected=graph.nodes[0]?.id??null,pending=null,scene=null,data=null,sceneReady=false,result=null,activeView='bench',flowTimer,saSnapshot=null,measurementRevision=0,vnaReady=false;
const observationPainters={reflection:paintReflection,compression:paintCompression,spectral:paintSpectral};
const dirtyObservations=new Set();let observationFrame=0,cabinetSignature='';
const activeNodes=()=>graph.nodes.filter(n=>!n.stored);
const workspaceViews=['bench','vna','sa','learn'];
const text=(tag,value,className)=>{const n=document.createElement(tag);n.textContent=value;if(className)n.className=className;return n;};
const format=(value,digits=2)=>Number.isFinite(value)?value.toFixed(digits):'—';
const nodeLabel=id=>{const n=graph.nodes.find(n=>n.id===id);return n?descriptors[n.type].short+' '+id.split('-').at(-1):id;};
const portLabel=value=>{const[id,p]=value.split(':'),n=graph.nodes.find(n=>n.id===id);return nodeLabel(id)+' · '+(n?B.catalog[n.type].ports.find(x=>x.id===p)?.label:p);};
function status(message,error=false,persistent=false,source=null){clearTimeout(statusTimer);if(message&&!error&&window.LabVNA?.instrumentSnapshot().protection){message='VNA 過載保護 · RF OFF';error=true;source='protection';}statusSource=source;const label=el('bench-status');label.textContent=message;label.hidden=!message;label.classList.toggle('error',error);if(message&&!error&&!persistent&&!pending)statusTimer=setTimeout(()=>{label.hidden=true;},3200);}
function syncProtectionStatus(snapshot){
 if(snapshot.protection&&!lastProtection)status('VNA 過載保護 · RF OFF',true,false,'protection');
 else if(!snapshot.protection&&lastProtection&&statusSource==='protection')status('');
 lastProtection=!!snapshot.protection;
}
function safe(fn){return(...args)=>{try{const r=fn(...args);if(r?.catch)r.catch(e=>status(e.message,true));}catch(e){status(e.message,true);}};}
function saveLocal(){if(restoringBank)return;try{localStorage.setItem(bankKey ?? storageKey,JSON.stringify({schema:storageKey,graph,settings:{...settings,outputEnabled:false},vnaSettings:window.LabVNA?.instrumentSnapshot().settings??desiredVnaSettings,saSettings:window.LabSA?.exportSettings()}));}catch{status('無法自動保存，請匯出桌面。',true);}}
function loadState(raw){
 if(!raw||raw.schema!==storageKey)throw Error('這不是 Virtual RF Lab 的 3D 桌面檔案。');
 const g=B.validateGraph(raw.graph),s=raw.settings;
 if(!s||!Number.isFinite(s.frequencyHz)||s.frequencyHz<1e9||s.frequencyHz>3e9||!Number.isFinite(s.powerDbm)||s.powerDbm<-80||s.powerDbm>0)throw Error('桌面頻率須為 1–3 GHz，SG 功率須為 −80 至 0 dBm。');
 const saSettings=raw.saSettings&&window.LabSA?window.LabSA.validateSettings(raw.saSettings):null;
 graph=g;settings=sourceSettings({...s,outputEnabled:false});selected=activeNodes()[0]?.id??null;pending=null;if(saSettings)window.LabSA.restoreSettings(saSettings);
}
function invalidate(message='接線或設定已變更，請重新量測。'){
 measurementRevision++;result=null;clearTimeout(flowTimer);scene?.setFlow({active:false});window.LabSA?.inputChanged();
 el('bench-measure-status').textContent=message;
 document.querySelector('.bench-results').classList.add('is-stale');
 el('bench-s-readouts').replaceChildren();
 for(const name of C.names){const n=text('div','');n.append(text('small',name.toUpperCase()),text('strong','— dB'),text('span','—°'));el('bench-s-readouts').append(n);}
 el('bench-sa-power').textContent='—';el('bench-sa-frequency').textContent=settings.outputEnabled?'等待量測':'SG RF OFF';
 el('bench-vna-path').textContent='等待量測';el('bench-sa-path').textContent='等待量測';
 drawSmith(null);drawLine(el('bench-gain'),[],[],{color:'#9edbb6',ylabel:'S21 / dB',empty:'尚無量測資料'});
 drawLine(el('bench-spectrum'),[],[],{color:'#f0bd72',ylabel:'Power / dBm',empty:'尚無量測資料'});
 syncSceneReadouts();renderReflection();renderCompression();renderSpectral();
}
function changeGraph(next,message,{record=true,forceElectrical=false}={}){
 const valid=B.validateGraph(next),electrical=forceElectrical||!electricalEqual(graph,valid);
 if(record)graphHistory.commit(valid);
 graph=valid;pending=null;candidates=new Set();hideQuickActions();
 if(!activeNodes().some(n=>n.id===selected))selected=activeNodes()[0]?.id??null;
 scene?.setConnectionCandidates(null,candidates);scene?.setGraph(graph);scene?.setSelection(selected,pending);renderInspector();
 if(electrical){invalidate();syncVnaInput();}saveLocal();if(message)status(message);course?.update();
}
function loadPreset(next,message){changeGraph(next,message,{forceElectrical:true});}
function travelHistory(direction){
 scene?.finishInteraction();const next=graphHistory[direction]();if(!next)return;
 const electrical=!electricalEqual(graph,next);if(electrical){settings.outputEnabled=false;window.LabSA?.hold();}
 changeGraph(next,(direction==='undo'?'已復原':'已重做')+(electrical?' · SG RF OFF，請重新量測':''),{record:false});
}
function hideQuickActions(){quickNode=null;el('bench-quick-actions').hidden=true;}
function showQuickActions(id){
 selectNode(id);const node=activeNodes().find(n=>n.id===id);
 if(!node||pending||activeView!=='bench'||el('view-bench').dataset.drawer){hideQuickActions();return;}
 quickNode=id;el('bench-quick-name').textContent=descriptors[node.type].title;
 el('bench-quick-panel').hidden=!['vna','sa'].includes(node.type);el('bench-quick-actions').hidden=false;
}
function syncConnections(){candidates=connectionCandidates(graph,pending,B.catalog,B.connect);scene?.setSelection(selected,pending);scene?.setConnectionCandidates(pending,candidates);}
function cancelConnection(){pending=null;syncConnections();renderInspector();status('已取消接線');course?.update();}
function syncVnaInput(){
 if(!window.LabVNA||!data)return;
 let input;
 try{const network=B.makeVnaDataset(graph,data);input={dataset:network,graph:network.bench.graph,path:network.bench.path.map(nodeLabel),message:'已接通 · '+network.bench.path.map(nodeLabel).join(' → ')};}
 catch(error){input={dataset:null,path:[],message:error.message};}
 vnaReady=!!input.dataset;window.LabVNA.setBenchInput(input);el('bench-single').disabled=!vnaReady||!!window.LabVNA.instrumentSnapshot().protection;
}
function openInstrument(id){
 const node=graph.nodes.find(n=>n.id===id);
 if(node?.type==='vna'){window.LabVNA?.setInputSource('bench');switchView('vna');}
 if(node?.type==='sa')switchView('sa');
 if(node&&!['vna','sa'].includes(node.type))shell.show('tools',true,'bench-selected');
}
function renderVnaSnapshot(snapshot){
 syncProtectionStatus(snapshot);
 el('bench-vna-state').textContent=snapshot.source==='bench'?(snapshot.message+' · '+snapshot.state):'VNA 正在使用獨立教材 DUT；按 Single 切回桌面。';
 const r=snapshot.source==='bench'&&!snapshot.stale?snapshot.record:null;
 const busy=['P1','P2','WAITING'].includes(snapshot.state);el('bench-single').disabled=!vnaReady||busy||!!snapshot.protection;el('bench-reset-protection').hidden=!snapshot.protection;el('bench-vna-power').value=snapshot.settings.powerDbm;if(snapshot.protection)el('bench-vna-state').textContent='Ovld Protection · RF OFF · '+snapshot.protection.reason;
 if(!r){result=null;el('bench-s-readouts').replaceChildren();for(const name of C.names){const n=text('div','');n.append(text('small',name.toUpperCase()),text('strong','— dB'));el('bench-s-readouts').append(n);}drawSmith(null);drawLine(el('bench-gain'),[],[],{color:'#9edbb6',ylabel:'S21 / dB',empty:snapshot.message});syncSceneReadouts();return;}
 const i=r.frequencies.reduce((best,f,index)=>Math.abs(f-settings.frequencyHz)<Math.abs(r.frequencies[best]-settings.frequencyHz)?index:best,0);
 const values=Object.fromEntries(C.names.map(n=>[n,r.s[n][i]]));result={...(result??{}),vna:{connected:true,s:values,gainDb:C.db(values.s21),path:r.metadata?.input?.path??[]}};
 el('bench-vna-path').textContent=(r.metadata?.input?.path??[]).join(' → ');
 el('bench-s-readouts').replaceChildren();for(const name of C.names){const n=text('div','');n.append(text('small',name.toUpperCase()),text('strong',format(C.db(values[name]),3)+' dB'),text('span',format(C.phase(values[name]),1)+'°'));el('bench-s-readouts').append(n);}
 drawSmith(r.frequencies.map((_,j)=>Object.fromEntries(C.names.map(n=>[n,r.s[n][j]]))));
 drawLine(el('bench-gain'),r.frequencies,r.s.s21.map(C.db),{color:'#9edbb6',ylabel:'S21 / dB'});
 document.querySelector('.bench-results').classList.remove('is-stale');
 el('bench-measure-status').textContent='共用 E5063A 捕獲 · '+format(r.frequencies[i]/1e9,6)+' GHz · '+r.settings.receiverMode+' · IFBW '+r.settings.ifbwHz+' Hz';
 syncSceneReadouts();renderReflection();renderCompression();renderSpectral();
}
function selectNode(id){selected=id;hideQuickActions();scene?.setSelection(selected,pending);renderInspector();}
function syncSceneReadouts(){scene?.setReadouts?.({...settings,vna:window.LabVNA?.instrumentSnapshot().protection?{protection:true}:result?.vna??null,spectrum:result?.spectrum??null,saCapture:saSnapshot?.stale?null:saSnapshot?.capture??null,saSettings:saSnapshot?.settings??window.LabSA?.exportSettings()});}
function liveSaInput(){if(!data)return {connected:false,sourceEnabled:false,frequencyHz:settings.frequencyHz,powerDbm:null,path:[],message:'放大器模型仍在載入。'};const input=B.analyze(graph,data,settings).spectrum;return {...input,pathText:input.path?.map(nodeLabel).join(' → ')};}
function renderSaSnapshot(snapshot){
 saSnapshot=snapshot;const record=snapshot.capture;
 if(!record||snapshot.stale){el('bench-sa-power').textContent='—';el('bench-sa-frequency').textContent=snapshot.stale?'SA 舊資料 · 請重新掃描':'等待 SA 掃描';drawLine(el('bench-spectrum'),[],[],{color:'#f0bd72',ylabel:'Power / dBm',empty:snapshot.stale?'設定或輸入已變更':'尚無量測資料'});}
 else{const i=record.powerDbm.indexOf(Math.max(...record.powerDbm)),power=record.powerDbm[i],history=['MAX','MIN','VIEW'].includes(record.metadata?.traceMode);el('bench-sa-power').textContent=format(power)+' dBm';el('bench-sa-frequency').textContent=format(record.frequencies[i]/1e9,6)+' GHz · '+(history?'歷史保持峰值':'Trace Peak');el('bench-sa-path').textContent=(record.input?.sourceEnabled?'RSA3030N GPSA':record.input?.connected?'SG RF OFF':'RF 路徑未接通')+' · '+(history?record.metadata.traceMode+' 歷史保持曲線':record.input?.sourceEnabled?'目前曲線':'接收器噪聲');drawLine(el('bench-spectrum'),record.frequencies,record.powerDbm,{color:'#f0bd72',ylabel:'Power / dBm',ymin:record.settings.refLevelDbm-10*record.settings.scaleDb,ymax:record.settings.refLevelDbm});document.querySelector('.bench-results').classList.remove('is-stale');}
 if(data)el('bench-measure').disabled=snapshot.state==='SWEEP';syncSceneReadouts();renderReflection();renderCompression();renderSpectral();
}
function choosePort(endpoint){
 hideQuickActions();selected=endpoint.split(':')[0];
 try{
  if(pending===endpoint){cancelConnection();return;}
  if(!pending){if(graph.cables.some(c=>c.a===endpoint||c.b===endpoint))throw Error('這個埠已接線，請先拔除。');pending=endpoint;status('選擇亮起的目標埠',false,true);}
  else{const next=B.connect(graph,pending,endpoint);Object.assign(next.cables.at(-1),{model:'lmr195',lengthM:1});changeGraph(next,'接線完成');}
 }finally{syncConnections();renderInspector();course?.update();}
}
function moveNode(id,x,z){const next=structuredClone(graph),n=next.nodes.find(n=>n.id===id);if(!n)return;n.x=Math.max(-7,Math.min(7,x));n.z=Math.max(-4,Math.min(4,z));changeGraph(next);}
function renderInspector(){
 el('bench-undo').disabled=!graphHistory.canUndo;el('bench-redo').disabled=!graphHistory.canRedo;
 el('bench-node-count').textContent=activeNodes().length+' / 12 在桌上';renderCabinet();
 const list=el('bench-selected');list.replaceChildren();
 for(const n of activeNodes()){const o=text('option',nodeLabel(n.id)+' · '+descriptors[n.type].title);o.value=n.id;list.append(o);}list.value=selected??'';list.disabled=!activeNodes().length;
 for(const b of document.querySelectorAll('[data-add]')){const type=b.dataset.add,stored=graph.nodes.find(n=>n.type===type&&n.stored);b.disabled=activeNodes().length>=12||(!stored&&(graph.nodes.length>=36||(['vna','sa','sg'].includes(type)&&graph.nodes.some(n=>n.type===type))));b.setAttribute('aria-label',(stored?'取出 ':'加入 ')+descriptors[type].title);b.querySelector('b').textContent=stored?'↗':'＋';}
 const node=activeNodes().find(n=>n.id===selected);
 el('bench-selected-title').textContent=node?descriptors[node.type].title:activeNodes().length?'選擇一個元件':'桌面是空的';el('bench-selected-note').textContent=node?descriptors[node.type].note:activeNodes().length?'點選 3D 儀器，或從上方選單查看接線埠。':'從左側儀器櫃取出或加入器材。';
 el('bench-node-settings').replaceChildren();el('bench-ports').replaceChildren();
 if(node){
  if(node.type==='vna'){const button=text('button','操作 E5063A 面板 ↗');button.type='button';button.onclick=()=>openInstrument(node.id);el('bench-node-settings').append(button);}
  if(node.type==='sa'){const button=text('button','操作 RSA3030N 面板 ↗');button.type='button';button.onclick=()=>switchView('sa');el('bench-node-settings').append(button);}
  if(node.type==='amp'){const label=text('label','Amplifier profile');label.htmlFor='bench-amp-profile';const sel=document.createElement('select');sel.id='bench-amp-profile';for(const [value,name]of [['balanced','A · 20 dB / match 較好'],['high_gain','B · 26 dB / match 較差']]){const o=text('option',name);o.value=value;sel.append(o);}sel.value=node.profile;sel.onchange=safe(()=>{const next=structuredClone(graph);next.nodes.find(n=>n.id===selected).profile=sel.value;changeGraph(next,'放大器模型已變更。');});el('bench-node-settings').append(label,sel);}
  if(node.type==='phase_shifter')editField(el('bench-node-settings'),'Phase · degrees',node.phaseDeg,{min:-180,max:180,step:1},value=>{const next=structuredClone(graph);next.nodes.find(n=>n.id===selected).phaseDeg=value;changeGraph(next,'移相量已變更；請重新量測。');});
  if(node.type==='amp')renderAmplifierEditor(node);
  if(node.type==='load')renderLoadEditor(node);
  if(node.type==='attenuator'){const label=text('label','Attenuation · dB');label.htmlFor='bench-loss';const input=document.createElement('input');input.id='bench-loss';input.type='number';input.min='0';input.max='100';input.step='1';input.value=node.lossDb;input.onchange=safe(()=>{if(!input.value.trim())throw Error('請輸入衰減量。');const next=structuredClone(graph);next.nodes.find(n=>n.id===selected).lossDb=Number(input.value);changeGraph(next,'衰減量已變更。');});el('bench-node-settings').append(label,input);}
  for(const p of B.catalog[node.type].ports){const endpoint=node.id+':'+p.id,used=graph.cables.some(c=>c.a===endpoint||c.b===endpoint);const b=text('button','');b.type='button';b.setAttribute('aria-label','接線 '+portLabel(endpoint));b.setAttribute('aria-pressed',String(pending===endpoint));const state=pending?(pending===endpoint?'source':candidates.has(endpoint)?'valid':'invalid'):'idle';b.dataset.connectionState=state;b.setAttribute('aria-disabled',String(state==='invalid'));b.append(text('span','◉ '+p.label),text('small',pending===endpoint?'已選擇':used?'已連接':state==='invalid'?'不可接':'可連接'));b.onclick=safe(()=>choosePort(endpoint));b.onmouseenter=b.onfocus=()=>scene?.previewConnection(endpoint);b.onmouseleave=b.onblur=()=>scene?.previewConnection(null);el('bench-ports').append(b);}
 }
 el('bench-remove').disabled=!node;el('bench-stow').disabled=!node;for(const b of document.querySelectorAll('[data-move]'))b.disabled=!node;
 el('bench-cancel').hidden=!pending;el('bench-connect-cancel').hidden=!pending;el('bench-cable-count').textContent=graph.cables.length;
 const cables=el('bench-cables');cables.replaceChildren();
 if(!graph.cables.length)cables.append(text('p','還沒有同軸線。點兩個埠開始。','bench-note'));
 for(const cable of graph.cables){const row=text('div','','bench-cable-row'),description=text('span',portLabel(cable.a)+' ↔ '+portLabel(cable.b)),button=text('button','拔除');button.type='button';button.setAttribute('aria-label','拔除 '+portLabel(cable.a)+' 至 '+portLabel(cable.b));button.onclick=safe(()=>changeGraph(B.disconnect(graph,cable.id),'已拔除同軸線。'));row.append(description,button);cables.append(row);cables.append(cableEditor(cable));}
 el('bench-frequency').value=settings.frequencyHz/1e9;el('bench-power').value=settings.powerDbm;el('bench-output').textContent=settings.outputEnabled?'SG RF ON':'SG RF OFF';el('bench-output').setAttribute('aria-pressed',String(settings.outputEnabled));el('bench-output').disabled=!activeNodes().some(n=>n.type==='sg');
 syncSceneReadouts();
}
function stow(id){
 const node=graph.nodes.find(n=>n.id===id);if(!node)throw Error('找不到這個儀器。');
 const next=B.stowNode(graph,id);if(node.type==='sg')settings.outputEnabled=false;
 changeGraph(next,'已收納 · 相連電纜已拔除'+(node.type==='sg'?' · SG RF OFF':''));
 (el('view-bench').dataset.drawer==='tools'?(el('bench-selected').disabled?el('bench-tools-title'):el('bench-selected')):el('bench-undo')).focus({preventScroll:true});
}
function restore(id){
 const body=el('bench-drawer-tools').querySelector('.bench-drawer-body'),top=body.scrollTop;
 selected=id;changeGraph(B.restoreNode(graph,id),'已取出 · 請重新接線');
 (el('bench-stored').querySelector('button')??el('bench-tools-title')).focus({preventScroll:true});body.scrollTop=top;
}
function renderCabinet(){
 const stored=graph.nodes.filter(n=>n.stored),signature=JSON.stringify([activeNodes().length,stored.map(n=>[n.id,n.type])]);
 if(signature===cabinetSignature)return;cabinetSignature=signature;
 const shelf=el('bench-stored');shelf.replaceChildren();
 el('bench-stored-count').textContent=stored.length+' 件';
 if(!stored.length)shelf.append(text('p','選取桌上儀器，按「收入櫃內」。','bench-note'));
 for(const node of stored){const d=descriptors[node.type],row=text('div','','cabinet-item'),label=text('span',nodeLabel(node.id));label.append(text('small',d.title));const button=text('button','取出');button.type='button';button.dataset.restore=node.id;button.setAttribute('aria-label','取出 '+nodeLabel(node.id)+' '+d.title);button.disabled=activeNodes().length>=12;button.onclick=safe(()=>restore(node.id));row.append(label,button);shelf.append(row);}
}
function svgEl(parent,tag,attrs={},content){const n=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const[k,v]of Object.entries(attrs))n.setAttribute(k,v);if(content!==undefined)n.textContent=content;parent.append(n);return n;}
function drawLine(svg,xs,ys,{color,ylabel,empty='',ymin,ymax}){
 svg.replaceChildren();const W=svg.viewBox.baseVal.width,H=250,L=46,R=W-13,T=26,D=211,finite=ys.filter(Number.isFinite),floor=-110;
 let low=finite.length?Math.floor((Math.min(...finite)-5)/10)*10:-100,high=finite.length?Math.ceil((Math.max(...finite)+5)/10)*10:20;if(high-low<20){low-=10;high+=10;}
 if(ylabel==='Power / dBm'){low=Number.isFinite(ymin)?ymin:floor-10;high=Number.isFinite(ymax)?ymax:Math.max(-10,high);}
 const xmin=xs.length?xs[0]:1e9,xmax=xs.length?xs.at(-1):3e9,x=f=>L+(f-xmin)/(xmax-xmin)*(R-L),y=v=>D-(Math.max(low,Math.min(high,v))-low)/(high-low)*(D-T);
 for(let i=0;i<=4;i++){const py=T+(D-T)*i/4;svgEl(svg,'line',{x1:L,y1:py,x2:R,y2:py,stroke:'#233446'});svgEl(svg,'text',{x:L-7,y:py+3,fill:'#8fa5bb','text-anchor':'end','font-size':9,'font-family':'Consolas'},Math.round(high-(high-low)*i/4));}
 for(let i=0;i<=4;i++){const px=L+(R-L)*i/4;svgEl(svg,'line',{x1:px,y1:T,x2:px,y2:D,stroke:'#233446'});svgEl(svg,'text',{x:px,y:229,fill:'#8fa5bb','text-anchor':'middle','font-size':9,'font-family':'Consolas'},((xmin+(xmax-xmin)*i/4)/1e9).toFixed(2));}
 svgEl(svg,'text',{x:L,y:12,fill:color,'font-size':10,'font-family':'Consolas'},ylabel);svgEl(svg,'text',{x:R,y:247,fill:'#8fa5bb','text-anchor':'end','font-size':9},'GHz');
 if(xs.length){let d='';xs.forEach((f,i)=>{const v=ys[i];if(Number.isFinite(v))d+=(d?'L':'M')+x(f).toFixed(2)+','+y(v).toFixed(2)+' ';});svgEl(svg,'path',{d,fill:'none',stroke:color,'stroke-width':2});}
 else svgEl(svg,'text',{x:(L+R)/2,y:125,fill:'#8fa5bb','text-anchor':'middle','font-size':11},empty);
}
function drawSmith(sweep){
 const svg=el('bench-smith');svg.replaceChildren();const cx=150,cy=120,r=95,p=c=>[cx+r*c[0],cy-r*c[1]];
 const defs=svgEl(svg,'defs'),clip=svgEl(defs,'clipPath',{id:'bench-smith-clip'});svgEl(clip,'circle',{cx,cy,r});
 svgEl(svg,'circle',{cx,cy,r,stroke:'#38506a',fill:'none'});const grid=svgEl(svg,'g',{'clip-path':'url(#bench-smith-clip)',stroke:'#263b51',fill:'none'});
 for(const q of [.2,.5,1,2,5]){svgEl(grid,'circle',{cx:cx+r*q/(1+q),cy,r:r/(1+q)});for(const sign of [-1,1])svgEl(grid,'circle',{cx:cx+r,cy:cy-sign*r/q,r:r/q});}
 svgEl(grid,'line',{x1:cx-r,y1:cy,x2:cx+r,y2:cy});
 if(sweep){const d=sweep.map((s,i)=>(i?'L':'M')+p(s.s11).join(',')).join(' ');svgEl(svg,'path',{d,stroke:'#77cafa',fill:'none','stroke-width':2});const q=p(result.vna.s.s11);svgEl(svg,'circle',{cx:q[0],cy:q[1],r:4,fill:'#0c1420',stroke:'#e9f3ff','stroke-width':2});}
 svgEl(svg,'text',{x:150,y:237,fill:'#8fa5bb','text-anchor':'middle','font-size':10},'S11 · Smith / 50 Ω');
}
function updateSettings(){const f=el('bench-frequency').value,p=el('bench-power').value;if(!f.trim()||!p.trim())throw Error('請輸入頻率與 SG 功率。');const frequencyHz=Number(f)*1e9,powerDbm=Number(p);if(!Number.isFinite(frequencyHz)||frequencyHz<1e9||frequencyHz>3e9)throw Error('本實驗頻率範圍是 1–3 GHz。');if(!Number.isFinite(powerDbm)||powerDbm<-80||powerDbm>0)throw Error('SG 功率範圍是 −80 至 0 dBm。');settings=sourceSettings({...settings,frequencyHz,powerDbm});}
async function measure(){
 if(!data)throw Error('模型仍在載入，請稍候。');updateSettings();
 const analysis=B.analyze(graph,data,{...settings,vnaPowerDbm:window.LabVNA?.instrumentSnapshot().settings.powerDbm??-20});
 if(analysis.vna.connected){await window.LabVNA.single();renderVnaSnapshot(window.LabVNA.instrumentSnapshot());}
 if(analysis.spectrum.connected&&window.LabSA){await window.LabSA.single();const error=window.LabSA.snapshot().error;if(error)throw Error(error);}
 if(!analysis.vna.connected&&!analysis.spectrum.connected)throw Error(analysis.vna.message);
 saveLocal();status('量測完成；3D 桌面與儀器面板使用同一筆捕獲。');
}
function syncLabelButton(allVisible,count){
 const button=el('bench-labels-show');
 button.disabled=count===0;
 const action=allVisible?'hide':'show';
 if(button.dataset.action===action)return;
 button.dataset.action=action;
 button.textContent=allVisible?'隱藏全部標籤':'顯示全部標籤';
 button.title=allVisible?'隱藏全部連接埠標籤':'顯示全部連接埠標籤';
 button.setAttribute('aria-label',button.title);
}
async function ensureScene(){if(sceneReady)return;sceneReady=true;try{const {BenchScene}=await import('./bench-scene.js?v=20261120');el('bench-stage').replaceChildren();scene=new BenchScene(el('bench-stage'),{onPort:safe(choosePort),onSelect:selectNode,onOpen:showQuickActions,onScreen:openInstrument,onMove:moveNode,onLabelsChange:syncLabelButton,onError:message=>status(typeof message==='string'?message:message.message,true)});scene.setLessonFraming(!!course?.activeLesson());scene.setGraph(graph);syncConnections();syncSceneReadouts();scene.setVisible(activeView==='bench');course?.update();}catch(error){el('bench-stage').replaceChildren(text('div','3D 顯示無法啟動。可從「器材」選擇元件、接線與量測。','bench-fallback'));status('3D 無法使用；可用器材面板接線。',true);}}
function switchView(view,writeHash=true){
 if(writeHash && course){course.panel(view);return;}
 hideQuickActions();
 activeView=workspaceViews.includes(view)?view:'bench';
 for(const key of workspaceViews){el('view-'+key).hidden=activeView!==key;el('tab-'+key).setAttribute('aria-selected',String(activeView===key));el('tab-'+key).tabIndex=activeView===key?0:-1;}
 window.dispatchEvent(new CustomEvent('lab:view',{detail:activeView}));
 if(activeView==='bench')ensureScene();else if(['vna','learn'].includes(activeView)&&settings.outputEnabled){settings.outputEnabled=false;renderInspector();invalidate('已離開 SG／SA 實驗，SG 回到 RF OFF。');}
 scene?.setVisible(activeView==='bench');if(writeHash)history.replaceState(null,'','#'+activeView);
}
function wire(){
 window.addEventListener('lab:drawer',()=>{hideQuickActions();queueObservation();});
 el('bench-undo').onclick=safe(()=>travelHistory('undo'));el('bench-redo').onclick=safe(()=>travelHistory('redo'));
 el('bench-quick-close').onclick=hideQuickActions;
 el('bench-quick-settings').onclick=()=>{hideQuickActions();shell.show('tools',true,'bench-selected');};
 el('bench-quick-panel').onclick=()=>openInstrument(quickNode);
 el('bench-quick-stow').onclick=safe(()=>stow(quickNode));
 el('bench-quick-labels').onclick=()=>scene?.toggleNodeLabels(quickNode);
 el('bench-quick-focus').onclick=()=>scene?.focusNode(quickNode);
 for(const key of Object.keys(observationPainters))el('bench-'+key+'-details').addEventListener('toggle',()=>queueObservation(key));
 el('bench-labels-show').onclick=()=>scene?.toggleAllLabels();
 el('bench-harmonics').onclick=safe(()=>spectralPreset('harmonics'));
 el('bench-imd').onclick=safe(()=>spectralPreset('two-tone'));
 el('bench-open-sa').onclick=()=>switchView('sa');
 el('bench-spectral-mode').onchange=safe(()=>window.LabBench.setSource({spectralMode:el('bench-spectral-mode').value}));
 el('bench-tone-spacing').onchange=safe(()=>window.LabBench.setSource({toneSpacingHz:Number(el('bench-tone-spacing').value)*1e6}));

 el('bench-compression-vna').onclick=safe(()=>compressionPreset('vna'));
 el('bench-compression-sa').onclick=safe(()=>compressionPreset('sg'));
 el('compression-source').onchange=renderCompression;
 for(const button of document.querySelectorAll('[data-compression-power]'))button.onclick=safe(()=>{const powerDbm=Number(button.dataset.compressionPower);if(el('compression-source').value==='vna')window.LabVNA.setPower(powerDbm);else window.LabBench.setSource({powerDbm});renderCompression();renderSpectral();status('來源功率已變更；請重新 Single。');});

 el('bench-vna-power').onchange=safe(()=>window.LabVNA.setPower(el('bench-vna-power').value));
 el('bench-reset-protection').onclick=safe(()=>{window.LabVNA.resetProtection();status('保護已重設；RF OFF。確認設定後再 Single。');});
 el('reflection-source').onchange=renderReflection;
 el('reflection-frequency').onchange=safe(()=>{el('bench-frequency').value=el('reflection-frequency').value;updateSettings();invalidate();saveLocal();});
 el('bench-preset-reflection').onclick=safe(()=>{const next=B.defaultGraph('vna');next.cables=[{id:'reflection-cable',a:'sg-1:out',b:'load-1:in',model:'lmr195',lengthM:1}];settings.outputEnabled=false;selected='load-1';el('reflection-source').value='sg';loadPreset(next,'選擇 termination，再開啟 SG RF 觀察反射功率。');});
 el('bench-preset-protection').onclick=safe(()=>{const next=B.defaultGraph('vna');next.nodes.find(n=>n.type==='amp').profile='high_gain';next.cables.forEach(c=>Object.assign(c,{model:'lmr195',lengthM:1}));settings.outputEnabled=false;loadPreset(next,'按 Single 觸發預估過載；降低 VNA Power 後重設保護。');window.LabVNA?.setPower(0);});

 el('bench-start-amplifier').onclick=safe(()=>{settings.outputEnabled=false;loadPreset(starterGraph(),'先接 VNA Port 1 → AMP IN，再接 AMP OUT → VNA Port 2。');window.LabVNA?.setInputSource('bench');scene?.resetView();});
 el('bench-open-vna').onclick=()=>{window.LabVNA?.setInputSource('bench');switchView('vna');};
 el('bench-single').onclick=safe(async()=>{await window.LabVNA.single();renderVnaSnapshot(window.LabVNA.instrumentSnapshot());});
 window.addEventListener('lab:vna-ready',()=>{const saved=desiredVnaSettings;syncVnaInput();if(saved)window.LabVNA.restoreSettings(saved);});
 window.addEventListener('lab:vna-state',event=>{
   const snapshot=event.detail;
   if(bankKey&&!restoringBank&&window.LabVNA&&snapshot.source==='bench'&&JSON.stringify(desiredVnaSettings)!==JSON.stringify(snapshot.settings)){
     desiredVnaSettings={...snapshot.settings};saveLocal();
   }
   renderVnaSnapshot(snapshot);renderCompression();renderSpectral();course?.update();});

 const views=workspaceViews;for(const key of views){el('tab-'+key).onclick=()=>switchView(key);el('tab-'+key).onkeydown=e=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){e.preventDefault();const next=e.key==='Home'?views[0]:e.key==='End'?views.at(-1):views[(views.indexOf(key)+(e.key==='ArrowRight'?1:views.length-1))%views.length];switchView(next);el('tab-'+next).focus();}};}
 for(const[type,d]of Object.entries(descriptors)){const b=text('button','');b.type='button';b.dataset.add=type;b.setAttribute('aria-label','加入 '+d.title);const icon=text('i',d.short);icon.style.color=d.color;const title=text('span',d.title);title.append(text('small',d.detail));b.append(icon,title,text('b','＋'));b.onclick=safe(()=>{const stored=graph.nodes.find(n=>n.type===type&&n.stored);if(stored){restore(stored.id);return;}const next=B.addNode(graph,type);selected=next.nodes.at(-1).id;changeGraph(next,'已加入 '+d.title+'。');});el('bench-catalog').append(b);}
 for(const[id,preset]of[['bench-preset-vna','vna'],['bench-preset-sa','spectrum'],['bench-empty','empty']])el(id).onclick=safe(()=>{settings.outputEnabled=false;loadPreset(B.defaultGraph(preset),preset==='empty'?'從上方加入儀器，開始自己的實驗。':'已載入接線示範；SG RF 保持關閉。');scene?.resetView();});
 el('bench-selected').onchange=()=>showQuickActions(el('bench-selected').value);
 el('bench-cancel').onclick=cancelConnection;el('bench-connect-cancel').onclick=cancelConnection;
 el('bench-stow').onclick=safe(()=>stow(selected));
 el('bench-run-experiment').onclick=()=>course.preset(el('bench-experiment').value);
 el('bench-remove').onclick=safe(()=>changeGraph(B.removeNode(graph,selected),'已移除元件與相連電纜。'));
 for(const b of document.querySelectorAll('[data-move]'))b.onclick=safe(()=>{const n=graph.nodes.find(n=>n.id===selected);if(!n)return;const[dx,dz]=b.dataset.move.split(',').map(Number);moveNode(n.id,n.x+dx,n.z+dz);});
 el('bench-view-reset').onclick=()=>scene?.resetView();el('bench-zoom-in').onclick=()=>scene?.zoom(.85);el('bench-zoom-out').onclick=()=>scene?.zoom(1.18);
 for(const id of['bench-frequency','bench-power'])el(id).onchange=safe(()=>{updateSettings();invalidate();saveLocal();});
 el('bench-output').onclick=safe(()=>{updateSettings();settings.outputEnabled=!settings.outputEnabled;renderInspector();invalidate();saveLocal();status(settings.outputEnabled?'SG 虛擬 RF 已開啟；按量測查看訊號。':'SG 虛擬 RF 已關閉。');});el('bench-measure').onclick=safe(measure);
 el('bench-save').onclick=safe(()=>{updateSettings();const value={schema:storageKey,graph,settings:{...settings,outputEnabled:false},saSettings:window.LabSA?.exportSettings()},url=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='virtual-rf-lab-3d-bench.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);status('桌面與 SA 設定已匯出。載入時 SG 會回到 RF OFF。');});
 el('bench-load').onclick=()=>el('bench-file').click();el('bench-file').onchange=safe(async()=>{try{const file=el('bench-file').files[0];if(!file)return;if(file.size>200000)throw Error('桌面檔案超過 200 KB。');scene?.finishInteraction();loadState(JSON.parse(await file.text()));graphHistory.reset(graph);window.LabSA?.hold();changeGraph(graph,'桌面已載入 · SG RF OFF',{record:false,forceElectrical:true});scene?.resetView();}finally{el('bench-file').value='';}});
 window.addEventListener('lab:panel',event=>course?.panel(event.detail));
 window.addEventListener('lab:sa-capture',event=>renderSaSnapshot(event.detail));
 window.addEventListener('pagehide',()=>{settings.outputEnabled=false;scene?.setVisible(false);clearTimeout(flowTimer);});
 window.addEventListener('pageshow',event=>{if(event.persisted){settings.outputEnabled=false;renderInspector();invalidate('桌面已恢復；SG RF OFF，請重新量測。');scene?.setVisible(activeView==='bench');}});
 document.addEventListener('visibilitychange',()=>scene?.setVisible(activeView==='bench'&&!document.hidden));
 window.addEventListener('keydown',e=>{
  if(activeView!=='bench'||el('course-dialog').open)return;
  if(e.key==='Escape'){if(pending)cancelConnection();hideQuickActions();return;}
  if(!(e.ctrlKey||e.metaKey)||e.altKey||e.target?.closest?.('input,textarea,select,[contenteditable]:not([contenteditable="false"])'))return;
  const key=e.key.toLowerCase(),direction=key==='z'?(e.shiftKey?'redo':'undo'):key==='y'?'redo':null;
  if(direction){e.preventDefault();safe(()=>travelHistory(direction))();}
 });
}
function courseGraph(){
 const next=starterGraph();
 Object.assign(next.nodes.find(n=>n.type==='vna'),{x:-1.55,z:0});
 Object.assign(next.nodes.find(n=>n.type==='amp'),{x:1.7,z:.55});
 return next;
}
function activateWorkspace(bank,preset){
 const nextKey=bank==='free'?storageKey:storageKey+'.'+bank;
 if(bankKey===nextKey)return;
 scene?.finishInteraction();
 if(bankKey)saveLocal();
 bankKey=nextKey;restoringBank=true;
 desiredVnaSettings=C.normalize({realismModel:'SPEC',powerDbm:preset==='bench-preset-protection'?0:-20});
 scene?.setLessonFraming(bank==='course.amplifier');
 settings={frequencyHz:2e9,powerDbm:-30,outputEnabled:false};window.LabSA?.hold();
 graph=bank==='course.amplifier'?courseGraph():starterGraph();
 let restored=false;
 try{
   const saved=localStorage.getItem(bankKey);
   if(saved){const stored=JSON.parse(saved);loadState(stored);if(stored.vnaSettings)desiredVnaSettings=C.normalize(stored.vnaSettings);restored=true;}
 }catch{status('舊桌面資料不能載入，已使用預設接線。',true);}
 if(!restored){window.LabSA?.restoreSettings(window.LabSA.validateSettings({}));if(preset)el(preset)?.click();}
 window.LabVNA?.restoreSettings(desiredVnaSettings);
 selected=activeNodes()[0]?.id??null;
 changeGraph(graph,'',{record:false,forceElectrical:true});graphHistory.reset(graph);renderInspector();
 window.LabVNA?.setInputSource('bench');
 restoringBank=false;scene?.resetView();
}
async function init(){
 window.LabBench={graph:()=>structuredClone(graph),experimentSignature:()=>JSON.stringify({nodes:graph.nodes.map(({x,z,...node})=>node),cables:graph.cables}),stow,restore,input:liveSaInput,settings:()=>({...settings}),setSource(patch){const next={...settings,...patch};if(next.outputEnabled&&!activeNodes().some(n=>n.type==='sg'))throw Error('請先從儀器櫃取出 Signal Generator。');if(!Number.isFinite(next.frequencyHz)||next.frequencyHz<1e9||next.frequencyHz>3e9||!Number.isFinite(next.powerDbm)||next.powerDbm<-80||next.powerDbm>0||typeof next.outputEnabled!=='boolean')throw Error('SG 須為 1–3 GHz、−80 至 0 dBm。');settings=sourceSettings(next);renderInspector();invalidate();saveLocal();},presetSA(){settings={frequencyHz:2e9,powerDbm:-30,outputEnabled:false};loadPreset(B.defaultGraph('spectrum'),'已載入 RSA3030N 的 2 GHz 教學接線；SG RF OFF。');scene?.resetView();}};
 window.LabSA?.setInputProvider(liveSaInput);
 wire();
 course=initCourseShell({
   view:panel=>switchView(panel,false),
   activate:activateWorkspace,
   openExperiment(id){
     const detail=id.includes('harmonics')||id.includes('imd')?'spectral':id.includes('compression')?'compression':id.includes('reflection')?'reflection':null;
     if(detail)el('bench-'+detail+'-details').open=true;
     shell.show('data',false);
   },
   lesson:{
     getState:()=>({graph,pending,snapshot:window.LabVNA?.instrumentSnapshot(),signature:window.LabBench.experimentSignature()}),
     highlightPort(endpoint){
       const last=el('bench-stage').querySelector('.course-target');
       if(last?.dataset.endpoint===endpoint)return;
       last?.classList.remove('course-target');
       if(endpoint)el('bench-stage').querySelector('.bench-port-marker[data-endpoint="'+CSS.escape(endpoint)+'"]')?.classList.add('course-target');
     },
     choosePort:safe(choosePort),
     single:()=>window.LabVNA?.single(),
     measureWithNoise(){
       const vna=window.LabVNA;
       vna.restoreSettings({...vna.instrumentSnapshot().settings,receiverMode:'realistic'});
       return vna.single();
     },
     extendCable(id,length){const next=structuredClone(graph);next.cables.find(c=>c.id===id).lengthM=length;changeGraph(next);},
     openPanel(parameter,format){window.LabVNA?.setInputSource('bench');window.LabVNA?.showTrace(parameter,format);switchView('vna');},
     disconnectCable:id=>changeGraph(B.disconnect(graph,id)),restoreNode:restore,
     resetLesson:()=>loadPreset(courseGraph())
   }
 });
 course.start();
 try{const response=await fetch('amplifier-data.json');if(!response.ok)throw Error('放大器模型載入失敗。');data=await response.json();if(data.schema!=='virtual-rf-lab.vna.v1')throw Error('放大器模型版本不正確。');el('bench-measure').disabled=false;window.LabSA?.inputChanged();syncVnaInput();renderReflection();renderCompression();renderSpectral();}catch(error){el('bench-measure').disabled=true;status(error.message,true);}
}
init();

function editField(parent,label,value,options,onchange){
 const wrapper=text('label',label),input=document.createElement(options.choices?'select':'input');
 if(options.choices)for(const [v,t] of options.choices){const o=text('option',t);o.value=v;input.append(o);}
 else Object.assign(input,{type:'number',min:options.min,max:options.max,step:options.step??'any'});
 input.value=value;input.setAttribute('aria-label',label);input.onchange=safe(()=>{if(!input.value.trim())throw Error('請輸入數值。');onchange(options.choices?input.value:Number(input.value));});wrapper.append(input);parent.append(wrapper);
}
function renderLoadEditor(node){
 const parent=el('bench-node-settings'),change=(key,value)=>{const next=structuredClone(graph);next.nodes.find(n=>n.id===node.id)[key]=value;changeGraph(next,'Termination 已變更。');};
 editField(parent,'Termination',node.termination,{choices:[['matched','50 Ω matched'],['open','Open'],['short','Short'],['resistive','Resistive']]},v=>change('termination',v));
 if(node.termination==='resistive')editField(parent,'Resistance / Ω',node.resistanceOhm,{min:0,max:1000000},v=>change('resistanceOhm',v));
}
function cableEditor(cable){
 const parent=text('details','','cable-editor');parent.append(text('summary',(cable.model==='lmr195'?'LMR-195':'Custom')+' · '+cable.lengthM+' m'));
 const change=(key,value)=>{const next=structuredClone(graph);next.cables.find(c=>c.id===cable.id)[key]=value;changeGraph(next,'線材參數已變更；請重新 Single。');};
 editField(parent,'Cable model',cable.model,{choices:[['lmr195','Times Microwave LMR-195'],['custom','Custom / ideal']]},v=>change('model',v));
 editField(parent,'Length / m',cable.lengthM,{min:0,max:100},v=>change('lengthM',v));
 if(cable.model==='custom'){editField(parent,'Loss at 1 GHz / dB per m',cable.lossDbPerMAt1GHz,{min:0,max:10},v=>change('lossDbPerMAt1GHz',v));editField(parent,'Velocity factor',cable.velocityFactor,{min:.1,max:1},v=>change('velocityFactor',v));}
 const n=B.cableNetwork(cable,settings.frequencyHz);parent.append(text('output',format(n.lossDb,3)+' dB · '+format(n.delaySeconds*1e9,3)+' ns 單程'));return parent;
}
function renderReflection(){queueObservation('reflection');}
function renderCompression(){queueObservation('compression');}
function renderSpectral(){queueObservation('spectral');}
function queueObservation(name){
 if(name)dirtyObservations.add(name);
 const drawer=el('bench-drawer-data');
 if(observationFrame||activeView!=='bench'||el('view-bench').dataset.drawer!=='data'||drawer.dataset.dragging==='true')return;
 if(![...dirtyObservations].some(key=>el('bench-'+key+'-details').open))return;
 observationFrame=requestAnimationFrame(()=>{
  observationFrame=0;
  if(activeView!=='bench'||el('view-bench').dataset.drawer!=='data'||drawer.dataset.dragging==='true')return;
  for(const key of dirtyObservations)if(el('bench-'+key+'-details').open){dirtyObservations.delete(key);try{observationPainters[key]();}catch(error){status(error.message,true);}}
 });
}
function paintReflection(){
 if(!data)return;
 const source=el('reflection-source').value;el('reflection-frequency').value=settings.frequencyHz/1e9;
 const options={...settings,source,powerDbm:source==='sg'?settings.powerDbm:window.LabVNA?.instrumentSnapshot().settings.powerDbm??-20,outputEnabled:source==='sg'&&settings.outputEnabled};
 const r=B.reflectionAt(graph,data,options),svg=el('reflection-smith');svg.replaceChildren();el('reflection-readouts').replaceChildren();
 svgEl(svg,'circle',{cx:150,cy:120,r:95,stroke:'#38506a',fill:'none'});svgEl(svg,'line',{x1:55,y1:120,x2:245,y2:120,stroke:'#38506a'});
 for(const q of [.2,.5,1,2,5])svgEl(svg,'circle',{cx:150+95*q/(1+q),cy:120,r:95/(1+q),stroke:'#263b51',fill:'none'});
 el('reflection-status').textContent=r.supported?'來源平面 Γ · '+r.termination+' · '+(source==='vna'?'解析預覽，無 VNA RF 輸出':settings.outputEnabled?'SG RF ON':'SG RF OFF'):r.message;
 el('reflection-incident').value=r.supported&&r.sourceEnabled?1:0;el('reflection-returned').value=r.supported&&r.sourceEnabled?r.reflectedFraction:0;
 if(!r.supported)return;
 const sweep=B.reflectionSweep(graph,data,{...options,startHz:1e9,stopHz:3e9,points:601});
 svgEl(svg,'path',{d:sweep.map((v,i)=>(i?'L':'M')+(150+95*v.gamma[0])+','+(120-95*v.gamma[1])).join(' '),stroke:'#77cafa',fill:'none','stroke-width':1.5});svgEl(svg,'circle',{cx:150+95*r.gamma[0],cy:120-95*r.gamma[1],r:4,fill:'#f0bd72'});
 svgEl(svg,'text',{x:150,y:240,fill:'#9bb2c9','text-anchor':'middle','font-size':11},'1–3 GHz · Marker '+format(settings.frequencyHz/1e9,3)+' GHz');
 for(const [label,value] of [['反射功率比例',format(r.reflectedFraction*100,2)+' %'],['Γ 相位',format(r.phaseDeg,2)+'°'],['單程損耗',format(r.oneWayLossDb,3)+' dB'],['往返延遲',format(r.roundTripDelaySeconds*1e9,3)+' ns'],['入射功率',format(r.incidentPowerDbm)+' dBm'],['返回功率',format(r.reflectedPowerDbm)+' dBm']]){const item=text('div','');item.append(text('small',label),text('strong',value));el('reflection-readouts').append(item);}
}

function compressionPreset(source){
 const next=B.defaultGraph(source==='vna'?'vna':'spectrum');
 Object.assign(next.nodes.find(n=>n.type==='amp'),{compression:true,p1dbInputDbm:-10,maxInputDbm:0});
 const end=source==='vna'?'vna-1:p2':'sa-1:in';
 next.cables=[{id:'cable-1',a:source==='vna'?'vna-1:p1':'sg-1:out',b:'amp-1:in'},{id:'cable-2',a:'amp-1:out',b:'attenuator-1:in'},{id:'cable-3',a:'attenuator-1:out',b:end}].map(c=>({...c,model:'lmr195',lengthM:1}));
 selected='amp-1';settings={frequencyHz:2e9,powerDbm:-20,outputEnabled:false};el('compression-source').value=source;
 loadPreset(next,'教學壓縮實驗：Amp A → 10 dB 衰減器。比較 −20、−10、0 dBm，每次重新量測。');
 if(source==='vna'){window.LabVNA?.setPower(-20);window.LabVNA?.setInputSource('bench');}
 else window.LabSA?.restoreSettings({...window.LabSA.exportSettings(),centerHz:2e9,spanHz:1e8,attenuationAuto:false,attenuationDb:30,preamp:false,refLevelDbm:10});
 scene?.resetView();renderCompression();renderSpectral();
}
function renderAmplifierEditor(node){
 const parent=el('bench-node-settings'),change=(key,value)=>{const next=structuredClone(graph);next.nodes.find(n=>n.id===node.id)[key]=value;changeGraph(next,'Amplifier 教學模型已變更；請重新量測。');};
 editField(parent,'Amplifier model',node.compression?'compression':'linear',{choices:[['linear','Linear reference'],['compression','Compression · 教學假設']]},v=>change('compression',v==='compression'));
 if(node.compression){editField(parent,'Input P1dB / dBm',node.p1dbInputDbm,{min:-40,max:0},v=>change('p1dbInputDbm',v));editField(parent,'Model input limit / dBm',node.maxInputDbm,{min:-20,max:20},v=>change('maxInputDbm',v));parent.append(text('p','以上為通用 DUT 教學參數。超過輸入上限會停止模型量測，不表示實體損壞或原廠保護。','bench-note'));}
}
function paintCompression(){
 if(!data||!el('compression-status'))return;
 const source=el('compression-source').value,power=window.LabVNA?.instrumentSnapshot().settings.powerDbm??-20;
 const a=B.analyze(graph,data,{...settings,vnaPowerDbm:power}),r=source==='vna'?a.vna:a.spectrum;
 const parent=el('compression-readouts');parent.replaceChildren();
 el('compression-status').textContent=(source==='vna'?'VNA P1 模型預覽 · ':'SG '+(settings.outputEnabled?'RF ON · ':'RF OFF · 假設開啟後的預覽 · '))+(r.nonlinear?'Compression · 教學假設 · ':'')+(r.message??'');
 const amps=(r.amplifiers??[]).filter(v=>v.direction!=='reverse');
 if(!amps.length){parent.append(text('p',r.status==='model-limit'?r.message:'載入上方壓縮實驗，或在 Amplifier 設定開啟 Compression。','bench-note'));return;}
 for(const amp of amps){for(const[label,value]of [[amp.id+' 輸入',format(amp.inputDbm)+' dBm'],[source==='sg'&&settings.spectralMode&&settings.spectralMode!=='single'?'總輸出預算':'基頻輸出',format(amp.outputDbm)+' dBm'],['增益下降',format(amp.limitExceeded?null:amp.compressionDb,3)+' dB'],['基頻增益',format(amp.limitExceeded?null:amp.gainDb)+' dB'],['Input P1dB · 假設',format(amp.p1dbInputDbm)+' dBm'],['模型輸入上限',format(amp.maxInputDbm)+' dBm']]){const item=text('div','');item.append(text('small',label),text('strong',value));parent.append(item);}}
}

function sourceSettings(raw){
 const next={...raw,spectralMode:raw.spectralMode??'single',toneSpacingHz:raw.toneSpacingHz??20e6};
 if(!['single','harmonics','two-tone'].includes(next.spectralMode))throw Error('未知 SG 模式。');
 if(!Number.isFinite(next.toneSpacingHz)||next.toneSpacingHz<1e5||next.toneSpacingHz>1e9)throw Error('雙音間距須為 0.1–1000 MHz。');
 if(next.spectralMode==='two-tone'&&(next.frequencyHz-next.toneSpacingHz/2<1e9||next.frequencyHz+next.toneSpacingHz/2>3e9))throw Error('兩個基頻都必須在 amplifier 的 1–3 GHz 範圍。');
 return next;
}
function spectralPreset(mode){
 compressionPreset('sg');
 const next=structuredClone(graph);next.nodes.find(n=>n.type==='amp').maxInputDbm=5;
 settings=sourceSettings({...settings,frequencyHz:mode==='harmonics'?1e9:1.5e9,spectralMode:mode,toneSpacingHz:20e6,outputEnabled:false});
 loadPreset(next,'SG RF OFF。開啟後按量測接線，並比較 −20、−10、0 dBm 每音功率。');
 const setup={...window.LabSA.exportSettings(),centerHz:mode==='harmonics'?1.99e9:1.5e9,spanHz:mode==='harmonics'?2.02e9:1e8,points:1001,rbwAuto:false,rbwHz:mode==='harmonics'?100000:10000,vbwAuto:false,vbwHz:mode==='harmonics'?100000:10000,sweepTimeAuto:true,attenuationAuto:false,attenuationDb:30,preamp:false,refLevelDbm:10};
 delete setup.startHz;delete setup.stopHz;window.LabSA.restoreSettings(setup);renderSpectral();
}
function paintSpectral(){
 if(!data||!el('spectral-lines'))return;
 el('bench-spectral-mode').value=settings.spectralMode??'single';el('bench-tone-spacing').value=(settings.toneSpacingHz??20e6)/1e6;el('bench-tone-spacing').disabled=settings.spectralMode!=='two-tone';
 const r=B.analyze(graph,data,settings).spectrum,box=el('spectral-lines');box.replaceChildren();
 el('spectral-status').textContent=(settings.outputEnabled?'SG RF ON · ':'SG RF OFF · 假設開啟後的預覽 · ')+(r.message??'');
 if(!r.tones){box.append(text('p','選擇「SA 單音諧波」或「SA 雙音互調」載入實驗。','bench-note'));return;}
 for(const t of r.tones){const row=text('div','');row.append(text('strong',t.label),text('span',format(t.frequencyHz/1e9,6)+' GHz'),text('span',format(t.powerDbm)+' dBm'));box.append(row);}
 for(const t of r.outOfBandTones??[]){const row=text('div','','bench-note');row.append(text('strong',t.label+' · 帶外'),text('span',format(t.frequencyHz/1e9,6)+' GHz'),text('span','SA 不顯示'));box.append(row);}
 box.append(text('p','SA 總輸入'+(r.totalPowerIsUpperBound?'上界':'')+'：'+format(r.totalPowerDbm)+' dBm。IIP3 = Input P1dB + 10 dB；H2/H3 在 P1dB 的錨點為 −35/−40 dBc，均為教學假設。','bench-note'));
}
