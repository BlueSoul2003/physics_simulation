"use strict";
const core=VnaCore,$=id=>document.getElementById(id);
const colors={s11:"#77cafa",s21:"#9edbb6",s12:"#b7a7f1",s22:"#f0bd72"};
const formatNames={SMIT:"Smith · R + jX",MLOG:"Log Mag · dB",PHAS:"Phase · deg",MLIN:"Linear magnitude"};
let inputSource="bench",benchInput={dataset:null,message:"等待 3D 接線資料。",path:[]},lastRecord=null;
let controller=null,dataset=null,calDraft=null,connection="dut",traceMax=false,dirty=false,renderFrame=0;
const fmt=(n,d=2)=>n===null||!Number.isFinite(n)?"—":n.toFixed(d);
const profileName=p=>p==="balanced"?"A · 20 dB":"B · 26 dB";
const val=(c,f)=>f==="PHAS"?core.phase(c):f==="MLIN"||f==="SMIT"?core.magnitude(c):core.db(c);
function notify(message){$("status").textContent=message;}
function fail(error){$("error").hidden=false;$("error").textContent=error.message??String(error);}
function safe(action){return (...args)=>{try{const r=action(...args);if(r?.catch)r.catch(fail);}catch(e){fail(e);}};}
function bindInput(){
 if(!controller)return;
 controller.setInput(inputSource==="bench"?benchInput.dataset:dataset,{kind:inputSource,message:inputSource==="bench"?benchInput.message:"獨立教材 DUT",path:inputSource==="bench"?benchInput.path:[],graph:inputSource==="bench"?benchInput.graph:null});
 calDraft=null;connection="dut";dirty=true;syncInputs();
}
function setInputSource(source){
 if(!["bench","lesson"].includes(source))throw Error("未知量測來源。");
 if(inputSource!==source){inputSource=source;bindInput();}render();
}
function setBenchInput(input){benchInput=input;if(inputSource==="bench"){bindInput();render();}}
function singleFromBench(){setInputSource("bench");if(connection!=="dut")throw Error("請先接回 DUT。");controller.single();return controller.pending;}
function instrumentSnapshot(){return {protection:controller.protection,source:inputSource,state:controller.state,outputEnabled:controller.outputEnabled,record:controller.record,stale:dirty,settings:{...controller.settings},message:benchInput.message};}
function newInstrument(){const protection=controller?.protection??null;controller?.hold();const next=new VnaControl.Controller(dataset,{onChange:drawLater,sweepSeed:Math.floor(Math.random()*0xffffffff)+1});next.protection=protection;return next;}
function resetProtection(){controller.resetProtection();$("error").hidden=true;render();}
function setPower(value){controller.setSettings({powerDbm:Number(value)});dirty=true;syncInputs();render();}
function drawLater(){if(!renderFrame)renderFrame=requestAnimationFrame(()=>{renderFrame=0;render();});}
function add(svg,tag,attrs={},text=""){const e=document.createElementNS("http://www.w3.org/2000/svg",tag);for(const[k,v]of Object.entries(attrs))e.setAttribute(k,v);if(text)e.textContent=text;svg.append(e);return e;}
const path=points=>points.map((p,i)=>(i?"L":"M")+p[0].toFixed(3)+","+p[1].toFixed(3)).join(" ");
const smithPoint=c=>[250+128*c[0],144-128*c[1]];
function indices(length){const step=Math.max(1,Math.ceil(length/1200)),a=[];for(let i=0;i<length;i+=step)a.push(i);if(a.at(-1)!==length-1)a.push(length-1);return a;}
function drawSmith(svg,trace,index){
 add(svg,"circle",{cx:250,cy:144,r:128,class:"grid-line"});add(svg,"line",{x1:122,y1:144,x2:378,y2:144,class:"grid-line"});
 for(const r of [.2,.5,1,2,5])add(svg,"circle",{cx:250+128*r/(1+r),cy:144,r:128/(1+r),class:"grid-line"});
 for(const x of [-5,-2,-1,-.5,-.2,.2,.5,1,2,5]){const a=[];for(let k=0;k<=70;k++){const r=k===70?1e5:Math.tan(k/70*Math.PI/2),d=(r+1)**2+x*x;a.push(smithPoint([(r*r+x*x-1)/d,2*x/d]));}add(svg,"path",{d:path(a),class:"grid-line"});}
 add(svg,"text",{x:250,y:159,class:"axis-text","text-anchor":"middle"},"1 · 50 Ω");add(svg,"text",{x:115,y:159,class:"axis-text"},"0");add(svg,"text",{x:375,y:159,class:"axis-text"},"∞");
 add(svg,"text",{x:395,y:43,class:"axis-text"},"+jX");add(svg,"text",{x:395,y:250,class:"axis-text"},"−jX");
 const defs=add(svg,"defs"),clip=add(defs,"clipPath",{id:"smith-clip-"+index});add(clip,"rect",{x:1,y:1,width:498,height:280});
 const layer=add(svg,"g",{"clip-path":"url(#smith-clip-"+index+")"});
 for(const[data,held]of[[controller.held,true],[controller.record,false]])if(data)add(layer,"path",{d:path(indices(data.frequencies.length).map(i=>smithPoint(data.s[trace.parameter][i]))),class:"trace"+(held?" held":""),stroke:colors[trace.parameter]});
 if(controller.record&&controller.markerEnabled){const [x,y]=smithPoint(controller.record.s[trace.parameter][controller.markerIndex()]);add(layer,"circle",{cx:x,cy:y,r:4,class:"marker-dot",stroke:colors[trace.parameter]});add(layer,"text",{x:x+8,y:y-8,class:"marker-text"},"M1");}
 add(svg,"text",{x:250,y:294,class:"axis-text","text-anchor":"middle"},"z = Z / 50 Ω · "+(controller.held?"┄ Memory  /  ":"")+"實線 Data");
}
function drawRect(svg,trace,index){
 const data=controller.record,setup=data?.settings??controller.settings,L=45,R=480,T=20,B=264;
 const low=trace.reference-5*trace.scale,high=trace.reference+5*trace.scale;
 const x=f=>L+(f-setup.startHz)/(setup.stopHz-setup.startHz)*(R-L),y=v=>B-(v-low)/(high-low)*(B-T);
 for(let i=0;i<=10;i++){const v=low+(high-low)*i/10,px=L+(R-L)*i/10;add(svg,"line",{x1:L,y1:y(v),x2:R,y2:y(v),class:"grid-line"});add(svg,"line",{x1:px,y1:T,x2:px,y2:B,class:"grid-line"});if(i%2===0){add(svg,"text",{x:L-7,y:y(v)+4,class:"axis-text","text-anchor":"end"},fmt(v,Math.abs(trace.scale)<.1?3:1));add(svg,"text",{x:px,y:B+17,class:"axis-text","text-anchor":"middle"},fmt((setup.startHz+(setup.stopHz-setup.startHz)*i/10)/1e9,2));}}
 add(svg,"text",{x:R,y:298,class:"axis-text","text-anchor":"end"},"GHz");
 const defs=add(svg,"defs"),clip=add(defs,"clipPath",{id:"rect-clip-"+index});add(clip,"rect",{x:L,y:T,width:R-L,height:B-T});const layer=add(svg,"g",{"clip-path":"url(#rect-clip-"+index+")"});
 for(const[d,held]of[[controller.held,true],[data,false]]){if(!d)continue;let curve="",previous=null;for(const i of indices(d.frequencies.length)){const v=val(d.s[trace.parameter][i],trace.format);if(v===null){previous=null;continue;}const move=previous===null||(trace.format==="PHAS"&&Math.abs(v-previous)>180);curve+=(move?"M":"L")+x(d.frequencies[i]).toFixed(3)+","+y(v).toFixed(3)+" ";previous=v;}add(layer,"path",{d:curve,class:"trace"+(held?" held":""),stroke:colors[trace.parameter]});}
 if(data&&controller.markerEnabled){const i=controller.markerIndex(),px=x(data.frequencies[i]),v=val(data.s[trace.parameter][i],trace.format);add(layer,"line",{x1:px,y1:T,x2:px,y2:B,class:"cursor-line"});if(v!==null)add(layer,"circle",{cx:px,cy:y(v),r:4,class:"marker-dot",stroke:colors[trace.parameter]});add(svg,"text",{x:Math.max(L,Math.min(px+6,R-20)),y:13,class:"marker-text"},"M1");}
}
function formatReadout(c,trace){if(trace.format==="SMIT"){const z=core.reflection(c);return fmt(z.r)+(z.x<0?" − j":" + j")+fmt(Math.abs(z.x))+" Ω";}return fmt(val(c,trace.format),trace.format==="MLIN"?4:3)+(trace.format==="PHAS"?"°":trace.format==="MLOG"?" dB":"");}
function makePlots(){
 for(let index=0;index<4;index++){const section=document.createElement("section");section.className="plot";section.id="trace-"+index;const head=document.createElement("div");head.className="plot-heading";const button=document.createElement("button");button.type="button";button.className="trace-select";button.id="trace-title-"+index;button.onclick=()=>{controller.activeTrace=index;syncTraceInputs();render();};const readout=document.createElement("output");readout.id="trace-readout-"+index;readout.className="trace-readout";head.append(button,readout);const label=document.createElement("span");label.id="trace-format-"+index;label.className="format-label";section.append(head,label);const svg=add(section,"svg",{id:"trace-svg-"+index,viewBox:"0 0 500 305",role:"img","aria-label":"Trace "+(index+1)+" 量測曲線"});svg.addEventListener("click",e=>plotClick(index,e));svg.addEventListener("dblclick",()=>{controller.activeTrace=index;traceMax=!traceMax;syncTraceInputs();render();});$("trace-grid").append(section);}
}
function render(){
 if(!controller)return;const c=controller,r=c.record,mi=c.markerIndex(),s=r?.settings??c.settings;
 if(r&&r!==lastRecord){dirty=false;lastRecord=r;}
 $("vna-input-source").value=inputSource;$("profile").disabled=inputSource==="bench";
 for(const option of $("profile").options)option.textContent=inputSource==="bench"?"由 3D 桌面元件決定":option.value==="balanced"?"A · 20 dB / 輸入匹配較好":"B · 26 dB / 輸入匹配較差";
 $("vna-input-status").textContent=inputSource==="bench"?benchInput.message:"獨立教材 DUT · 不使用 3D 桌面接線";
 window.dispatchEvent(new CustomEvent("lab:vna-state",{detail:instrumentSnapshot()}));
 $("acquisition-state").textContent=c.state==="P1"?"SWEEP P1":c.state==="P2"?"SWEEP P2":c.state;
 $("live-dot").classList.toggle("running",c.outputEnabled);
 $("capture-label").textContent=r?(r.metadata?.input?.kind==="bench"?"3D 接線電路":profileName(s.profile))+(dirty?" · 設定待量測":""):"等待量測";
 $("average-status").textContent=c.settings.averageEnabled?"AVG "+c.averageCounter+"/"+c.settings.averageCount:"AVG OFF";
 const cs=core.calibrationStatus(c.calibration,c.settings,c.correctionEnabled);
 $("cal-status").textContent=c.settings.receiverMode==="ideal"?"IDEAL":!c.correctionEnabled?"Off":cs==="MATCH"?"Cor · 教學":["INTERPOLATED","SETTINGS CHANGED"].includes(cs)?"C? · 教學":cs==="OUT OF RANGE"?"超出 Cal · 未校正":cs==="INCOMPATIBLE"?"Cal 不相容 · 未校正":"UNCAL";
 $("cal-status").title="目前設定："+cs+"；畫面資料："+(r?.metadata?.calibrationStatus??"---");
 $("sweep-range").textContent="START "+fmt(s.startHz/1e9,6)+" · STOP "+fmt(s.stopHz/1e9,6)+" GHz";
 $("point-count").textContent=s.points+" PTS";$("capture-settings").textContent=s.powerDbm+" dBm · IFBW "+s.ifbwHz+" Hz";
 $("timing").textContent="每次雙向掃頻估算 "+fmt(2*c.settings.points*(.0001+1/c.settings.ifbwHz),3)+" s · 教學速度 ×"+c.speed;
 $("port1").classList.toggle("active",c.activePort===1);$("port2").classList.toggle("active",c.activePort===2);
 $("direction").textContent=c.activePort===1?"P1 → DUT → P2 · S11 / S21":c.activePort===2?"P2 → DUT → P1 · S22 / S12":"P1 ↔ DUT ↔ P2";
 $("connection-label").textContent=connection==="dut"?(inputSource==="bench"?"3D 實驗桌 · "+benchInput.path.join(" → "):"Amplifier "+(c.settings.profile==="balanced"?"A":"B")+" · 固定 bias"):connectionLabel(connection);
 $("connection-note").textContent=connection==="dut"?"前向：S11 / S21　反向：S22 / S12":"教學理想標準件 · 校準參考平面在 DUT 兩端";
 $("trigger").disabled=c.state!=="WAITING"||c.triggerSource!=="MAN";
 $("single").disabled=!!c.protection||!c.dataset||connection!=="dut";$("run").disabled=!!c.protection||!c.dataset||connection!=="dut";$("vna-reset-protection").hidden=!c.protection;$("vna-protection").textContent=c.protection?c.protection.reason:"";
 $("trace-grid").classList.toggle("maximized",traceMax);$("trace-max").setAttribute("aria-pressed",traceMax);
 for(let i=0;i<4;i++){const t=c.traces[i],panel=$("trace-"+i);panel.hidden=traceMax&&i!==c.activeTrace;panel.classList.toggle("active",i===c.activeTrace);panel.style.setProperty("--trace-color",colors[t.parameter]);$("trace-title-"+i).textContent="Tr"+(i+1)+"  "+t.parameter.toUpperCase();$("trace-title-"+i).setAttribute("aria-pressed",i===c.activeTrace);$("trace-format-"+i).textContent=formatNames[t.format]+(t.format!=="SMIT"?" · "+fmt(t.scale,3)+"/div":"");$("trace-readout-"+i).textContent=r&&c.markerEnabled?formatReadout(r.s[t.parameter][mi],t):"—";const svg=$("trace-svg-"+i);svg.replaceChildren();if(t.format==="SMIT")drawSmith(svg,t,i);else drawRect(svg,t,i);}
 for(const id of["marker","marker-knob"]){$(id).disabled=!r||!c.markerEnabled;$(id).max=r?r.frequencies.length-1:200;$(id).value=Math.max(0,mi);}
 $("marker-frequency").textContent=r?fmt(r.frequencies[mi]/1e9,6)+" GHz":"—";$("sample-index").textContent=r?(mi+1)+" / "+r.frequencies.length:"—";
 if(r){for(const[prefix,name]of[["input","s11"],["output","s22"]]){const m=core.reflection(r.s[name][mi]);$(prefix+"-z").textContent=fmt(m.r)+(m.x<0?" − j":" + j")+fmt(Math.abs(m.x))+" Ω";$(prefix+"-rl").textContent="RL "+fmt(m.rl)+" dB";$(prefix+"-vswr").textContent="VSWR "+fmt(m.vswr);}
 $("gain-value").textContent=fmt(core.db(r.s.s21[mi]),3)+" dB";$("isolation").textContent="Reverse isolation "+fmt(-core.db(r.s.s12[mi]),3)+" dB";
 const input=r.metadata?.predictedForwardInputDbm,warning=[];
 if(r.metadata?.nonlinear)warning.push("DUT 使用教學增益壓縮模型：曲線為此激勵功率的基頻等效響應，並非完整非線性 S 參數；未模擬諧波或 AM–PM。");
 if(input>=5.99)warning.push("預估 Port 2 輸入 "+fmt(input)+" dBm；"+(input>6?"已超出":"已達")+" E5063A +6 dBm 量測輸入範圍。此線性模型未模擬接收器壓縮，讀數不能視為可靠實機結果。");
 if(r.metadata?.damageLimitExceeded)warning.push("亦超出 +26 dBm 損壞界限。");
 if(r.metadata?.calibrationStatus==="OUT OF RANGE")warning.push("掃頻超出校準範圍；本模擬器未做外推，這次資料未套用校正。");
 $("measurement-warning").hidden=!warning.length;$("measurement-warning").textContent=warning.join(" ");
 }else{
  for(const prefix of["input","output"]){$(prefix+"-z").textContent="— Ω";$(prefix+"-rl").textContent="RL — dB";$(prefix+"-vswr").textContent="VSWR —";}
  $("gain-value").textContent="— dB";$("isolation").textContent="Reverse isolation — dB";$("measurement-warning").hidden=true;
 }
 $("clear").hidden=!c.held;
 if(c.state==="P1"||c.state==="P2")notify("量測中 · "+(c.state==="P1"?"前向":"反向")+"激勵；Hold 可中止並保留上一筆完整資料。");
 else if(c.state==="WAITING")notify("WAITING · 等待 "+c.triggerSource+" trigger；按 Hold 可取消。");
 else if(calDraft)notify("校準進行中 · "+Object.keys(calDraft.standards).length+"/7 · 選擇標準件、Measure，完成後 Done，再接回 Amplifier。");
 else if(dirty)notify(r?"設定已改變 · 按 Single 重新量測。圖形與匯出保留上一筆完整資料。":"設定已就緒 · 按 Single 取得新的量測。");
 else if(r&&!calDraft&&connection==="dut")notify("掃頻完成 · "+(r.metadata?.calibrationApplied?"已套用教學校正":"未套用校正")+" · "+(s.receiverMode==="ideal"?"理想參考":s.realismModel==="SPEC"?"E5063A 規格約束模型":"舊版合成誤差與噪聲")+" · 虛擬激勵已關閉。");
 renderCal();renderEnvironment();
}
function renderEnvironment(){
 const c=controller,r=c.record,m=r?.metadata?.realism,box=$("ena-model-summary"),cal=c.calibration;
 $("ena-calibration-context").textContent=cal?"校準記錄："+(cal.settings.temperatureC??23)+"°C · 個體 "+(cal.settings.realizationSeed??1)+" · "+(cal.settings.realismModel??"LEGACY")+"。目前狀態："+core.calibrationStatus(cal,c.settings,c.correctionEnabled):"尚未建立校準。先到 Cal 量測兩埠的 OSL 與 Thru。";
 box.replaceChildren();const note=document.createElement("p");
 if(!m||r?.settings.realismModel!=="SPEC"||r?.settings.receiverMode==="ideal"){
  note.textContent=!r?"完成掃頻後，顯示該次量測使用的規格與誤差預算。":r.settings.receiverMode==="ideal"?"本次是理想參考；未施加接收器誤差、雜訊或溫漂。":"本次為舊版合成教學模型；此記錄沒有 E5063A 規格誤差預算。";box.append(note);return;
 }
 note.textContent=(dirty?"歷史量測 · ":"本次量測 · ")+m.temperatureC+"°C · 暖機 "+m.warmupMinutes+" 分鐘 · 個體 "+m.realizationSeed+" · "+(m.specProfile==="SPEC"?"Specification trace noise":"Typical trace noise");box.append(note);
 function metric(label,value,help){const e=document.createElement("div"),a=document.createElement("span"),b=document.createElement("strong"),d=document.createElement("small");a.textContent=label;b.textContent=value;d.textContent=help;e.append(a,b,d);box.append(e);}
 const name=c.traces[c.activeTrace].parameter,t=m.trace?.[name];
 metric("接收器 RMS 底噪",fmt(m.effectiveNoiseFloorDbm)+" dBm","原廠 −127 dBm @ 1 Hz；按本次 IFBW 外推，兩種 trace profile 共用此規格錨點。");
 metric("加性雜訊／入射波",fmt(20*Math.log10(m.additiveComplexRmsS))+" dB","相對本次 "+r.settings.powerDbm+" dBm 激勵；非完整動態範圍或不確定度。");
 metric(name.toUpperCase()+" trace noise 錨點",fmt(t?.traceAmplitudeRmsDb,3)+" dB / "+fmt(t?.tracePhaseRmsDeg,3)+"°","RMS @ 70 kHz、最大輸出 0 dBm；剩餘乘性噪聲的頻寬形狀為假設。");
 metric(name.toUpperCase()+" tracking 溫漂",fmt(t?.trackingDeltaMagnitudeDb,4)+" dB / "+fmt(t?.trackingDeltaPhaseDeg,3)+"°",r.metadata.calibrationApplied?"相對校準 "+m.trackingReferenceTemperatureC+"°C，ΔT = "+fmt(m.temperatureC-m.trackingReferenceTemperatureC,1)+"°C；固定個體的模型係數。":"相對 23°C 參考；本次未套用校正。");
 const issues=[];if(!m.warmedUp)issues.push("暖機未達 90 分鐘");if(!m.specTemperatureInRange)issues.push("超出一般規格的 18–28°C 条件");if(m.calTemperatureC!==null&&m.calTemperatureC!==undefined&&!m.calibrationTemperatureInRange)issues.push("與校準溫差不滿足 < 1°C 的條件");if(cal&&!m.calibrationCompatible)issues.push("校準與目前模型／個體不相容，本次未套用校正");
 if(issues.length){const p=document.createElement("p");p.textContent=issues.join("；")+"。目前曲線是模擬情境，不能當作原廠精度保證。";box.append(p);}
 const h=c.held,i=c.markerIndex();if(h&&c.markerEnabled&&h.frequencies[i]===r.frequencies[i]&&h.settings.profile===r.settings.profile){const a=r.s[name][i],b=h.s[name][i],deltaDb=core.db(a)-core.db(b),deltaPhase=((core.phase(a)-core.phase(b)+540)%360)-180;const p=document.createElement("p");p.className="ena-drift-readout";p.textContent="與 Memory 的實際讀值比較 · "+name.toUpperCase()+" / M1：Δ "+fmt(deltaDb,4)+" dB，Δ "+fmt(deltaPhase,3)+"° · Memory "+(h.settings.temperatureC??23)+"°C。包含隨機噪聲與模型殘差。";box.append(p);}
}
function syncTraceInputs(){if(!controller)return;const t=controller.traces[controller.activeTrace];$("active-trace").value=controller.activeTrace;$("format").value=t.format;$("scale").value=t.scale;$("reference").value=t.reference;$("scale").disabled=$("reference").disabled=t.format==="SMIT";}
function syncInputs(){const c=controller,s=c.settings;for(const[id,value]of Object.entries({profile:s.profile,start:s.startHz/1e9,stop:s.stopHz/1e9,center:(s.startHz+s.stopHz)/2e9,span:(s.stopHz-s.startHz)/1e9,points:s.points,power:s.powerDbm,ifbw:s.ifbwHz,"avg-count":s.averageCount,receiver:s.receiverMode,speed:c.speed,"trigger-source":c.triggerSource,"marker-entry":c.markerHz/1e9,"ena-model":s.realismModel??"LEGACY","ena-profile":s.specProfile??"TYPICAL","ena-temperature":s.temperatureC??23,"ena-warmup":s.warmupMinutes??90,"ena-unit":s.realizationSeed??1}))$(id).value=value;$("avg-enabled").checked=s.averageEnabled;$("avg-trigger").checked=c.averageTrigger;$("correction").checked=c.correctionEnabled;$("marker-enabled").checked=c.markerEnabled;syncTraceInputs();}
function rawSettings(){return{...controller.settings,profile:$("profile").value,startHz:Number($("start").value)*1e9,stopHz:Number($("stop").value)*1e9,points:$("points").value,powerDbm:$("power").value,ifbwHz:$("ifbw").value,averageEnabled:$("avg-enabled").checked,averageCount:$("avg-count").value,receiverMode:$("receiver").value,realismModel:$("ena-model").value,specProfile:$("ena-profile").value,temperatureC:$("ena-temperature").value,warmupMinutes:$("ena-warmup").value,realizationSeed:$("ena-unit").value};}
function applySettings(){const setup=core.normalize(rawSettings());if(JSON.stringify(setup)!==JSON.stringify(controller.settings)){controller.setSettings(setup);dirty=true;}if(!setup.averageEnabled){controller.averageTrigger=false;$("avg-trigger").checked=false;}syncInputs();$("error").hidden=true;render();}
function panel(name){for(const b of document.querySelectorAll("[data-panel]"))b.setAttribute("aria-pressed",b.dataset.panel===name);for(const p of document.querySelectorAll(".softpanel"))p.hidden=p.id!=="panel-"+name;syncTraceInputs();}
function setMarker(index){const r=controller.record;if(!r)return;index=Math.max(0,Math.min(r.frequencies.length-1,index));controller.markerHz=r.frequencies[index];$("marker-entry").value=controller.markerHz/1e9;render();}
function plotClick(index,event){if(!controller?.record)return;controller.activeTrace=index;syncTraceInputs();const svg=$("trace-svg-"+index),pt=svg.createSVGPoint();pt.x=event.clientX;pt.y=event.clientY;const p=pt.matrixTransform(svg.getScreenCTM().inverse()),t=controller.traces[index];if(t.format==="SMIT"){let best=0,distance=Infinity;controller.record.s[t.parameter].forEach((c,i)=>{const[x,y]=smithPoint(c),d=(x-p.x)**2+(y-p.y)**2;if(d<distance){best=i;distance=d;}});setMarker(best);}else setMarker(Math.round((p.x-45)/(480-45)*(controller.record.frequencies.length-1)));}
function autoScale(){const t=controller.traces[controller.activeTrace],r=controller.record;if(!r||t.format==="SMIT")return;const values=r.s[t.parameter].map(c=>val(c,t.format)).filter(Number.isFinite),lo=Math.min(...values),hi=Math.max(...values);t.reference=(lo+hi)/2;t.scale=Math.max((hi-lo)*1.2/10,t.format==="MLOG"?.01:.001);syncTraceInputs();render();}
function connectionLabel(name){return name==="thru"?"Port 1 ━ Thru ━ Port 2":({open:"Open",short:"Short",load:"50 Ω Load"})[name.slice(0,-1)]+" → Port "+name.slice(-1);}
function renderCal(){const done=calDraft?Object.keys(calDraft.standards).length:0;for(const name of core.standardNames){const b=$("cal-"+name);b.disabled=!calDraft;b.classList.toggle("connected",connection===name);b.classList.toggle("measured",!!calDraft?.standards[name]);b.textContent=(calDraft?.standards[name]?"✓ ":"")+connectionLabel(name);}$("cal-measure").disabled=!calDraft||connection==="dut";$("cal-apply").disabled=done!==7;$("cal-cancel").disabled=!calDraft;}
function download(name,text,type){const url=URL.createObjectURL(new Blob([text],{type})),a=document.createElement("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function statePayload(){const c=controller;return{settings:c.settings,record:c.record,held:c.held,calibration:c.calibration,ui:{traces:c.traces,activeTrace:c.activeTrace,markerHz:c.markerHz,markerEnabled:c.markerEnabled,triggerSource:c.triggerSource,averageTrigger:c.averageTrigger,correctionEnabled:c.correctionEnabled,speed:c.speed,sweepSeed:c.sweepSeed,traceMax}};}
function validateUi(ui,s){if(!ui||!Array.isArray(ui.traces)||ui.traces.length!==4)throw Error("Session 缺少曲線設定。");for(const t of ui.traces)if(!core.names.includes(t.parameter)||!VnaControl.formats.includes(t.format)||!Number.isFinite(t.scale)||t.scale<=0||!Number.isFinite(t.reference)||(t.format==="SMIT"&&!["s11","s22"].includes(t.parameter)))throw Error("Session 曲線設定不正確。");if(!Number.isInteger(ui.activeTrace)||ui.activeTrace<0||ui.activeTrace>3||!Number.isFinite(ui.markerHz)||ui.markerHz<s.startHz||ui.markerHz>s.stopHz||!["INT","MAN","BUS"].includes(ui.triggerSource)||![1,20,1000].includes(ui.speed)||!Number.isInteger(ui.sweepSeed)||ui.sweepSeed<1)throw Error("Session 控制設定不正確。");for(const key of["markerEnabled","averageTrigger","correctionEnabled","traceMax"])if(typeof ui[key]!=="boolean")throw Error("Session 狀態不正確。");}
function restore(text){let data=JSON.parse(text);if(data.schema==="virtual-rf-lab.vna-session.v1"){const old=core.settings(data.settings),settings=core.normalize({...old,receiverMode:"ideal",powerDbm:-20});const defaults=new VnaControl.Controller(dataset);if(typeof data.phase!=="boolean")throw Error("舊版 Session 格式不正確。");if(data.phase)for(const i of [1,2])Object.assign(defaults.traces[i],{format:"PHAS",scale:36,reference:0});data={settings,record:core.capture(dataset,settings),held:data.held_settings?core.capture(dataset,core.normalize({...core.settings(data.held_settings),receiverMode:"ideal",powerDbm:-20})):null,calibration:null,ui:{traces:defaults.traces,activeTrace:0,markerHz:data.marker_hz,markerEnabled:true,triggerSource:"INT",averageTrigger:false,correctionEnabled:true,speed:20,sweepSeed:1,traceMax:false}};}else data=core.restoreSession(data);const s=core.normalize(data.settings);validateUi(data.ui,s);controller.hold();controller.settings=s;controller.record=data.record??null;controller.held=data.held??null;controller.calibration=data.calibration??null;for(const key of ["traces","activeTrace","markerHz","markerEnabled","triggerSource","averageTrigger","correctionEnabled","speed","sweepSeed"])controller[key]=data.ui[key];traceMax=data.ui.traceMax;controller.clearAverage();connection="dut";calDraft=null;lastRecord=controller.record;dirty=!!data.record;syncInputs();render();notify("已載入歷史 Session · 不更改桌面接線；下一次 Single 量測上方所選來源。歷史曲線需重新量測。");}
function entryPad(){
 const target=$("entry-target"),entry=$("entry-value");let fresh=true;
 target.onchange=()=>{entry.value=$(target.value).value;fresh=true;};
 for(const key of["7","8","9","Bk Sp","4","5","6","+/−","1","2","3","Clear","0",".","G/n","M/u","k/m","x1"]){const b=document.createElement("button");b.type="button";b.textContent=key;
 b.onclick=safe(()=>{if(key==="Clear"){entry.value="";fresh=false;return;}if(key==="Bk Sp"){entry.value=entry.value.slice(0,-1);fresh=false;return;}if(key==="+/−"){entry.value=String(-(Number(entry.value)||0));fresh=false;return;}
 if(["G/n","M/u","k/m","x1"].includes(key)){const frequency=["start","stop","center","span"].includes(target.value),n=Number(entry.value);if(!entry.value.trim()||!Number.isFinite(n))throw Error("請輸入有效數值。");if(!frequency&&key!=="x1")throw Error("Points / Power 請使用 x1。");
 const factor={"G/n":1e9,"M/u":1e6,"k/m":1e3,x1:1}[key];$(target.value).value=frequency?n*factor/1e9:n;$(target.value).dispatchEvent(new Event("change"));fresh=true;return;}
 entry.value=(fresh?"":entry.value)+key;fresh=false;});$("entry-keys").append(b);}
}
function realismLesson(temperature){
 setInputSource("lesson");
 controller.hold();controller.setSettings({profile:"balanced",startHz:temperature?1e9:1.99e9,stopHz:temperature?3e9:2.01e9,points:201,powerDbm:-20,ifbwHz:temperature?10:70000,averageEnabled:false,averageCount:16,receiverMode:"realistic",realismModel:"SPEC",specProfile:"TYPICAL",temperatureC:23,warmupMinutes:90,realizationSeed:temperature?42:1});
 controller.calibration=null;controller.held=null;controller.record=null;controller.clearAverage();controller.setTriggerSource("INT");controller.averageTrigger=false;controller.correctionEnabled=true;controller.markerHz=2e9;controller.markerEnabled=true;controller.activeTrace=temperature?1:2;traceMax=false;connection="dut";dirty=true;
 Object.assign(controller.traces[0],{format:"SMIT"});Object.assign(controller.traces[1],{format:"MLOG",scale:5,reference:20});Object.assign(controller.traces[2],{format:"MLOG",scale:temperature?5:1,reference:-40});Object.assign(controller.traces[3],{format:"SMIT"});
 calDraft=temperature?core.createCalibration(controller.settings):null;syncInputs();panel(temperature?"calibration":"average");render();
 $("ena-lesson-status").textContent=temperature?"已重設為 23°C、IFBW 10 Hz、個體 42。先在 Cal 完成 7 個標準件 → Done → 接回 Amplifier → Single；在 Save / Recall 按 Data → Memory。再改成 33°C、Single，比較增益、相位與 Smith Chart。重新校準可移除模型中的 tracking 漂移。":"已重設為 1.99–2.01 GHz、−20 dBm、70 kHz IFBW。按 Single，再到 Save / Recall → Data → Memory；改 IFBW 10 Hz 重掃，觀察 S12。兩個實驗按鈕會重設量測、Memory 與校準。";
 notify(temperature?"溫漂實驗：請先依序量測 7 個校準標準件。":"IFBW 實驗：按 Single 取得 70 kHz 曲線。");
}
// The learning workspace prepares this same instrument; it does not calculate
// substitute measurements or mark a lesson complete. Captures remain explicit.
function launchLearningLesson(id){
 setInputSource("lesson");
 if(!["sparameters","smith","gain-match","calibration","ifbw","temperature"].includes(id))throw Error("未知的 VNA 學習實驗。");
 if(id==="ifbw"||id==="temperature")realismLesson(id==="temperature");
 else{
  controller.hold();controller=newInstrument();
  controller.setSettings({profile:"balanced",startHz:1e9,stopHz:3e9,points:201,powerDbm:-20,ifbwHz:id==="calibration"?10:1000,receiverMode:id==="calibration"?"realistic":"ideal",realismModel:"SPEC",specProfile:"TYPICAL",temperatureC:23,warmupMinutes:90,realizationSeed:1});
  connection="dut";traceMax=false;dirty=true;calDraft=id==="calibration"?core.createCalibration(controller.settings):null;
  controller.activeTrace=id==="gain-match"?1:0;syncInputs();panel(id==="calibration"?"calibration":id==="smith"?"marker":"stimulus");render();
  $("ena-lesson-status").textContent=id==="calibration"?"校準實驗已就緒：依序連接並量測 7 個標準件 → Done → 接回 Amplifier → Single。可切換 Correction 比較；尚未自動取得任何標準件或量測。":"學習實驗已重設為 A、1–3 GHz、201 點、理想參考。按 Single 取得資料；用 2 GHz 的 M1 比較四個 S 參數、Smith Chart，以及 A／B 增益與匹配。";
 }
 $("error").hidden=true;return learningSnapshot();
}
function learningSnapshot(){
 const c=controller,r=c.record,cal=c.calibration;let capture=null;
 if(r){
  const i=c.markerIndex(),marker={frequencyHz:r.frequencies[i],enabled:c.markerEnabled};
  for(const name of core.names){const value=r.s[name][i];marker[name]={real:value[0],imag:value[1],magnitude:core.magnitude(value),db:core.db(value),phaseDeg:core.phase(value)};if(name==="s11"||name==="s22")marker[name].reflection=core.reflection(value);}
  capture={settings:r.settings,metadata:r.metadata,marker,stale:dirty};
 }
 return structuredClone({model:"Keysight E5063A ENA Option 265",state:c.state,outputEnabled:c.outputEnabled,currentSettings:c.settings,connection,calibration:{status:core.calibrationStatus(cal,c.settings,c.correctionEnabled),temperatureC:cal?.settings.temperatureC??null,model:cal?.settings.realismModel??null,unit:cal?.settings.realizationSeed??null,standardCount:calDraft?Object.keys(calDraft.standards).length:cal?7:0},capture});
}
function wire(){entryPad();
 $("vna-back-bench").onclick=()=>{window.dispatchEvent(new CustomEvent('lab:panel',{detail:'bench'}));};
 $("vna-input-source").onchange=safe(()=>setInputSource($("vna-input-source").value));
 for(const b of document.querySelectorAll("[data-panel]"))b.addEventListener("click",()=>panel(b.dataset.panel));
 for(const id of["profile","start","stop","points","power","ifbw","avg-enabled","avg-count","receiver","ena-model","ena-profile","ena-temperature","ena-warmup","ena-unit"])$(id).addEventListener("change",safe(applySettings));
 $("ena-noise-lesson").onclick=safe(()=>realismLesson(false));$("ena-temperature-lesson").onclick=safe(()=>realismLesson(true));
 for(const id of["center","span"])$(id).addEventListener("change",safe(()=>{const center=Number($("center").value),span=Number($("span").value);$("start").value=center-span/2;$("stop").value=center+span/2;applySettings();}));
 $("setup").addEventListener("submit",safe(e=>{e.preventDefault();applySettings();if(connection!=="dut")throw Error("請先接回 Amplifier。");controller.single();}));
 $("run").onclick=safe(()=>{applySettings();if(connection!=="dut")throw Error("請先接回 Amplifier。");controller.run();});
 $("stop-run").onclick=()=>controller.hold();
 $("trigger").onclick=safe(()=>{if(!controller.trigger("MAN"))throw Error("請先以 Manual 模式 Single 或 Continuous，讓通道進入 WAITING。");});
 $("trigger-source").onchange=safe(()=>{controller.setTriggerSource($("trigger-source").value);render();});
 $("avg-trigger").onchange=safe(()=>{if($("avg-trigger").checked&&!controller.settings.averageEnabled){$("avg-trigger").checked=false;throw Error("請先開啟 Averaging。");}controller.hold();controller.averageTrigger=$("avg-trigger").checked;controller.clearAverage();});
 $("avg-clear").onclick=()=>{controller.hold();controller.clearAverage();};
 $("speed").onchange=()=>{controller.hold();controller.speed=Number($("speed").value);render();};
 $("active-trace").onchange=()=>{controller.activeTrace=Number($("active-trace").value);syncTraceInputs();render();};
 $("format").onchange=safe(()=>{const t=controller.traces[controller.activeTrace],f=$("format").value;if(f==="SMIT"&&!["s11","s22"].includes(t.parameter)){syncTraceInputs();throw Error("此實驗的阻抗 Smith 格式用於 S11 / S22。");}t.format=f;if(f==="PHAS"){t.scale=36;t.reference=0;}else if(f==="MLOG"){t.scale=5;t.reference=t.parameter==="s21"?20:t.parameter==="s12"?-40:-15;}else if(f==="MLIN"){t.scale=.2;t.reference=1;}syncTraceInputs();render();});
 for(const id of["scale","reference"])$(id).onchange=safe(()=>{const scale=Number($("scale").value),reference=Number($("reference").value);if(!Number.isFinite(scale)||scale<=0||!Number.isFinite(reference))throw Error("請輸入有限數值，Scale 必須大於 0。");Object.assign(controller.traces[controller.activeTrace],{scale,reference});render();});
 $("autoscale").onclick=autoScale;$("trace-max").onclick=()=>{traceMax=!traceMax;render();};
 for(const id of["marker","marker-knob"])$(id).oninput=()=>setMarker(Number($(id).value));
 $("marker-minus").onclick=()=>setMarker(controller.markerIndex()-1);$("marker-plus").onclick=()=>setMarker(controller.markerIndex()+1);
 $("marker-enabled").onchange=()=>{controller.markerEnabled=$("marker-enabled").checked;render();};
 $("marker-entry").onchange=safe(()=>{const f=Number($("marker-entry").value)*1e9,r=controller.record;if(!r||!Number.isFinite(f)||f<r.frequencies[0]||f>r.frequencies.at(-1))throw Error("Marker 頻率須在已捕獲的掃頻範圍内。");controller.setMarkerHz(f);setMarker(controller.markerIndex());});
 for(const [id,sign]of[["marker-min",-1],["marker-max",1]])$(id).onclick=()=>{const r=controller.record,t=controller.traces[controller.activeTrace];if(!r)return;let best=0;r.s[t.parameter].forEach((c,i)=>{if(sign*val(c,t.format)>sign*val(r.s[t.parameter][best],t.format))best=i;});setMarker(best);};
 $("cal-start").onclick=safe(()=>{applySettings();controller.hold();calDraft=core.createCalibration(controller.settings);connection="dut";render();notify("新校準已開始；選擇 Reflection 標準件並 Measure。原校準會保留至 Done。");});
 for(const name of core.standardNames){const b=document.createElement("button");b.type="button";b.id="cal-"+name;b.onclick=()=>{controller.hold();connection=name;render();notify("已連接 "+connectionLabel(name)+"，按 Measure 取得標準件資料。");};$("cal-steps").append(b);}
 $("cal-measure").onclick=safe(()=>{if(!calDraft||connection==="dut")throw Error("請先選擇標準件。");if(JSON.stringify(calDraft.settings)!==JSON.stringify(controller.settings))throw Error("校準中設定已變更，請開始新的校準。");core.acquireStandard(calDraft,connection);render();notify("已量測 "+connectionLabel(connection)+" · "+Object.keys(calDraft.standards).length+"/7。");});
 $("cal-apply").onclick=safe(()=>{core.solveCalibration(calDraft);controller.hold();controller.calibration=calDraft;controller.correctionEnabled=true;$("correction").checked=true;calDraft=null;controller.clearAverage();dirty=true;render();notify("教學校準已完成。請接回 Amplifier，再按 Single。");});
 $("cal-cancel").onclick=()=>{calDraft=null;connection="dut";render();notify("已取消新校準；保留先前已套用的校準。");};
 $("connect-dut").onclick=()=>{controller.hold();connection="dut";render();};
 $("correction").onchange=()=>{controller.hold();controller.correctionEnabled=$("correction").checked;controller.clearAverage();dirty=true;render();};
 $("hold").onclick=()=>{if(controller.record)controller.held=structuredClone(controller.record);render();};
 $("clear").onclick=()=>{controller.held=null;render();};
 $("export-s2p").onclick=()=>{if(controller.record)download("E5063A-simulation-"+controller.record.settings.profile+".s2p",core.touchstone(controller.record),"text/plain");};
 $("save").onclick=safe(()=>download("virtual-rf-lab-E5063A-session.json",core.serializeSession(statePayload()),"application/json"));
 $("load").onclick=()=>$("session-file").click();
 $("session-file").onchange=safe(async()=>{try{const f=$("session-file").files[0];if(!f)return;if(f.size>35000000)throw Error("Session 超過 35 MB，請選擇本實驗的檔案。");restore(await f.text());$("error").hidden=true;}finally{$("session-file").value="";}});
 $("vna-reset-protection").onclick=safe(resetProtection);
 $("lab-reset").onclick=()=>{controller.hold();controller=newInstrument();connection="dut";calDraft=null;traceMax=false;dirty=false;bindInput();syncInputs();render();};
 $("scpi-send").onclick=safe(async()=>{if(connection!=="dut")throw Error("請先接回 Amplifier 再練習 SCPI 量測。");$("scpi-send").disabled=true;try{const result=await controller.execute($("scpi-input").value);$("scpi-output").textContent=result.length?result.join("\n"):"Commands accepted.";dirty=!!controller.record&&JSON.stringify(controller.settings)!==JSON.stringify(controller.record.settings);syncInputs();render();$("error").hidden=true;}catch(e){$("scpi-output").textContent="ERROR: "+e.message+"\n用 SYST:ERR? 讀取 error queue。";throw e;}finally{$("scpi-send").disabled=false;}});
 window.addEventListener("pagehide",()=>controller?.hold());
 window.addEventListener("lab:view",event=>{if(!["vna","bench"].includes(event.detail))controller?.hold();});
}
async function init(){try{for(const f of core.ifbwValues){const o=document.createElement("option");o.value=f;o.textContent=f>=1000?(f/1000)+" kHz":f+" Hz";$("ifbw").append(o);}const response=await fetch("amplifier-data.json");if(!response.ok)throw Error("模型載入失敗 ("+response.status+")");dataset=await response.json();if(dataset.schema!=="virtual-rf-lab.vna.v1"||dataset.points!==2001)throw Error("模型資料版本不正確。");controller=newInstrument();makePlots();wire();syncInputs();render();bindInput();window.LabVNA=Object.freeze({launchLesson:launchLearningLesson,snapshot:learningSnapshot,setBenchInput,setInputSource,restoreSettings(settings){controller.setSettings(core.normalize(settings));dirty=true;syncInputs();render();},showTrace(parameter,format){const index=controller.traces.findIndex(t=>t.parameter===parameter);if(index<0)return;controller.activeTrace=index;controller.traces[index].format=format;controller.markerHz=2e9;controller.markerEnabled=true;syncTraceInputs();render();},single:singleFromBench,instrumentSnapshot,setPower,resetProtection});window.dispatchEvent(new CustomEvent("lab:vna-ready"));}catch(e){fail(e);}}
init();

