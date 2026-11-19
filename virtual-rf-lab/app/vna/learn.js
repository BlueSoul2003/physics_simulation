/* Original practical-learning layer. It reads completed instrument records;
 * no second physics engine, course grading or persistent progress database. */
(function(root){
  'use strict';
  const clone=value=>JSON.parse(JSON.stringify(value));
  const finite=(value,digits=2)=>Number.isFinite(value)?value.toFixed(digits):'—';
  function summarizeSa(snapshot,core){
    const index=snapshot.activeMarker,m=snapshot.markers[index],trace=snapshot.traces[m.trace],r=trace?.record;
    if(!r||trace.mode==='BLANK')return null;
    const marker=m.enabled?core.marker(r,m.frequencyHz):null;
    const reference=m.mode==='DELTA'&&marker?core.marker(r,m.referenceHz):null;
    return clone({model:'RIGOL RSA3030N + RSA3000-PA',state:snapshot.state,currentSettings:snapshot.settings,
      capture:{settings:r.settings,metadata:r.metadata,input:r.input,traceNumber:m.trace+1,markerNumber:index+1,stale:trace.stale,
        marker:marker?{...marker,mode:m.mode,...(reference?{referenceHz:reference.frequencyHz,referencePowerDbm:reference.powerDbm,deltaHz:marker.frequencyHz-reference.frequencyHz,deltaDb:marker.powerDbm-reference.powerDbm}:{})}:null}});
  }
  function validateCapture(snapshot,lang='zh'){
    const en=lang==='en';
    if(!snapshot?.capture)throw Error(en?'Press Single and wait for HOLD before recording.':'尚無完成的量測。先在儀器按 Single，等待 HOLD，再記錄。');
    if(snapshot.state!=='HOLD')throw Error(en?'Wait for the sweep to finish or press Hold.':'請先等待掃頻完成，或按 Hold；掃描中的讀值不會記入報告。');
    if(snapshot.capture.stale)throw Error(en?'Settings or connections changed. Press Single again.':'設定或接線已改變，畫面是舊資料。請重新 Single，再記錄。');
    if(!snapshot.capture.marker||snapshot.capture.marker.enabled===false)throw Error(en?'Enable the marker before recording.':'請先開啟 Marker，再記錄讀值。');
    return clone(snapshot);
  }
  function evidenceLines(snapshot,language='zh'){
    const c=snapshot.capture,m=c.marker,s=c.settings;
    const en=language==='en';
    if(m.s11)return [`M1 ${(m.frequencyHz/1e9).toFixed(6)} GHz · ${en?'Amplifier':'放大器'} ${s.profile==='balanced'?'A':s.profile==='high_gain'?'B':s.profile} · ${s.receiverMode==='ideal'?(en?'Ideal reference':'理想參考'):(en?'Receiver model':'規格／教學接收器')}`,
      `S11 ${finite(m.s11.db)} dB / ${finite(m.s11.phaseDeg)}° · S21 ${finite(m.s21.db)} dB / ${finite(m.s21.phaseDeg)}°`,
      `S12 ${finite(m.s12.db)} dB / ${finite(m.s12.phaseDeg)}° · S22 ${finite(m.s22.db)} dB / ${finite(m.s22.phaseDeg)}°`,
      ...['s11','s22'].filter(name=>m[name].reflection).map(name=>{const z=m[name].reflection;return `${name.toUpperCase()} Z ${finite(z.r)} ${z.x<0?'−':'+'} j${finite(Math.abs(z.x))} Ω · RL ${finite(z.rl)} dB · VSWR ${finite(z.vswr)}`;}),
      `IFBW ${s.ifbwHz} Hz · ${en?'Drive':'激勵'} ${s.powerDbm} dBm · ${s.temperatureC??23}°C · ${en?'Calibration':'校準'} ${snapshot.calibration?.status??'—'}`];
    return [`M${c.markerNumber} · Trace ${c.traceNumber} · ${(m.frequencyHz/1e9).toFixed(9)} GHz · ${finite(m.powerDbm)} dBm`,
      `RBW ${s.rbwHz} Hz · VBW ${s.vbwHz} Hz · ${s.temperatureC}°C · RF ${c.input.sourceEnabled?'ON':'OFF'}${en?' (at capture)':'（捕獲時）'}`,
      ...(m.mode==='DELTA'?[`Delta ${finite(m.deltaHz)} Hz / ${finite(m.deltaDb)} dB`]:[])];
  }
  function buildReport(model,lesson,draft,course,lang='zh'){
    if(lang==='en'){
      const sections=[`# ${lesson.title}`,'',model.title+' · '+model.subtitle.replace('雙埠','2 ports'),lesson.id,lesson.courseMapping,'',
        '## Question',lesson.question,'','## Prediction',draft.prediction||'No entry','',
        '## Setup',lesson.setup,'','## Measurements'];
      if(!draft.captures.length)sections.push('No readings recorded.');
      for(const [i,item] of draft.captures.entries()){
        sections.push('',`### Reading ${i+1} · ${item.recordedAt}`,...evidenceLines(item.snapshot,'en').map(x=>'- '+x),
          '','Captured settings and marker record:','```json',JSON.stringify(item.snapshot,null,2),'```');
      }
      sections.push('','## Observations',draft.observation||'No entry','','## Explanation',draft.explanation||'No entry','',
        '## Model conditions',lesson.limitations,'','## References',`- [${course.title}](${course.url})`,...lesson.references.map(r=>`- [${r.label}](${r.url})`),'');
      return sections.join('\n');
    }
    const lines=[`# ${lesson.title}`, '',`儀器：${model.title} · ${model.subtitle}`,`模組：${lesson.id}`,`課程對應：${lesson.courseMapping}`,'',
      '原創 RF 學習實驗；simulation-only，未經硬體驗證。這不是 Coursera 提交或完成證明。','',
      '## 問題',lesson.question,'','## 我的預測',draft.prediction||'尚未填寫','',
      '## 初始設定',lesson.setup,'','## 完成量測的紀錄'];
    if(!draft.captures.length)lines.push('尚未記錄量測；本報告不代表實驗已完成。');
    for(const [i,item] of draft.captures.entries()){
      lines.push('',`### 讀值 ${i+1}`,`記錄時間：${item.recordedAt}`,...evidenceLines(item.snapshot).map(x=>`- ${x}`),'',
        '捕獲設定、條件與讀值（非完整 trace；曲線請另存儀器 Session／S2P／CSV）：','```json',JSON.stringify(item.snapshot,null,2),'```');
    }
    lines.push('','## 我的觀察',draft.observation||'尚未填寫','','## 我的解釋',draft.explanation||'尚未填寫','','## 模型邊界',lesson.limitations,'',
      `課程來源：[${course.title}](${course.url})`,...lesson.references.map(r=>`- [${r.label}](${r.url})`),'',
      '請把結論與量測條件保存在自己的學習筆記。此匯出不會自動同步到任何課程平台或外部帳戶。','');
    return lines.join('\n');
  }
  const api={summarizeSa,validateCapture,evidenceLines,buildReport};
  if(typeof module!=='undefined'&&module.exports){module.exports=api;return;}
  const catalog=root.LabLearningCatalog,host=document.getElementById('learn-root'),dock=document.getElementById('learn-dock');
  if(!catalog||!host||!dock)return;
  let selectedModel=catalog.models[0],selectedLesson=selectedModel.lessons[0],active=null,currentView=location.hash.slice(1)||'vna';
  const drafts=new Map();let lastNotice='';
  const element=(tag,text='',className='')=>{const n=document.createElement(tag);n.textContent=text;if(className)n.className=className;return n;};
  const add=(parent,tag,text,className)=>{const n=element(tag,text,className);parent.append(n);return n;};
  const draftFor=lesson=>{if(!drafts.has(lesson.id))drafts.set(lesson.id,{prediction:'',observation:'',explanation:'',captures:[]});return drafts.get(lesson.id);};
  function button(parent,title,action,className=''){const b=add(parent,'button',title,className);b.type='button';b.addEventListener('click',()=>{try{action();}catch(error){notice(error.message);}});return b;}
  function link(parent,title,url){const a=add(parent,'a',title);a.href=url;a.target='_blank';a.rel='noopener';return a;}
  function notice(message){lastNotice=message;for(const id of ['learn-notice','learn-dock-notice']){const n=document.getElementById(id);if(n)n.textContent=message;}}
  function navigate(view){root.dispatchEvent(new CustomEvent('lab:panel',{detail:view}));}
  function navigateGuide(id){root.dispatchEvent(new CustomEvent('lab:guide',{detail:id}));}
  function stage(parent,number,title){const section=add(parent,'section','','learn-stage'),h=add(section,'h3');add(h,'span',number);h.append(document.createTextNode(title));return section;}
  function field(parent,key,label,placeholder){const id='learn-'+key;const l=add(parent,'label',label);l.htmlFor=id;const t=add(parent,'textarea');t.id=id;t.rows=3;t.maxLength=8000;t.placeholder=placeholder;t.value=draftFor(selectedLesson)[key];t.addEventListener('input',()=>{draftFor(selectedLesson)[key]=t.value;});}
  let language=(document.documentElement.lang || navigator.language).startsWith('zh')?'zh':'en';
  const t=(zh,en)=>language==='en'?en:zh;
  const display=lesson=>catalog.lessonText(lesson,language);
  const subtitle=model=>language==='en' ? model.subtitle.replace('雙埠','2 ports') : model.subtitle;
  function selectLesson(id) {
    const model=catalog.models.find(m=>m.lessons.some(l=>l.id===id));
    if(!model)return false;
    selectedModel=model;
    selectedLesson=model.lessons.find(l=>l.id===id);
    try { sessionStorage.setItem('rf-lab-guide-selection',id); } catch {}
    render();
    return true;
  }
  function render() {
    const model=selectedModel,lesson=display(selectedLesson),draft=draftFor(lesson);
    host.replaceChildren();
    const shell=add(host,'div','','learn-shell');
    const layout=add(shell,'div','','learn-layout');
    const sidebar=add(layout,'aside','','learn-sidebar');
    sidebar.setAttribute('aria-label',t('仪器练习','Instrument studies'));
    const modelLabel=add(sidebar,'label',t('仪器','Instrument'));modelLabel.htmlFor='learn-model';
    const models=add(sidebar,'select');models.id='learn-model';
    for(const m of catalog.models) {
      const option=add(models,'option',m.title);option.value=m.id;option.selected=m.id===model.id;
    }
    models.onchange=()=>navigateGuide(catalog.models.find(m=>m.id===models.value).lessons[0].id);
    const list=add(sidebar,'nav','','learn-module-list');
    list.setAttribute('aria-label',model.title);
    for(const entry of model.lessons) {
      const b=button(list,display(entry).title.replace(/^\d+\s*·\s*/,''),()=>navigateGuide(entry.id),'learn-module-button');
      if(entry.id===lesson.id)b.setAttribute('aria-current','page');
    }
    const detail=add(layout,'article','','learn-detail');detail.id='learn-detail';
    const meta=add(detail,'div','','learn-module-top');
    add(meta,'span',model.title+' · '+subtitle(model));
    add(meta,'span',lesson.duration);
    add(detail,'h1',lesson.title.replace(/^\d+\s*·\s*/,''));
    add(detail,'p',lesson.question,'learn-question');
    const prediction=add(detail,'details','','learn-answer');
    add(prediction,'summary',t('我的预测','Make a prediction'));
    field(prediction,'prediction',lesson.prediction,'');
    const practice=stage(detail,'01',t('操作','Measure'));
    add(practice,'p',lesson.setup,'learn-setup');
    const steps=add(practice,'ol');lesson.steps.forEach(s=>add(steps,'li',s));
    add(practice,'p',lesson.launch.target==='vna'
      ?t('载入将选择教材 DUT，并重设 VNA 测量与校准。','Loading selects the standalone DUT and resets VNA measurements and calibration.')
      :t('载入将设置 SG → AMP → SA 教学接线，并重设频谱。','Loading sets up the SG → AMP → SA teaching circuit and resets the spectrum.'),'learn-reset-note');
    const controls=add(practice,'div','','learn-actions');
    const launch=button(controls,t('载入仪器设置','Load instrument setup'),()=>launchLesson(selectedLesson),'primary');
    launch.id='learn-launch';launch.disabled=!ready(selectedLesson);
    if(active?.lesson.id===lesson.id)button(controls,t('继续测量','Resume measurement'),()=>navigate(lesson.launch.target));
    const msg=add(practice,'p',lastNotice,'learn-notice');msg.id='learn-notice';msg.setAttribute('role','status');
    const record=stage(detail,'02',t('记录','Record'));
    lesson.observations.forEach(item=>add(record,'p',item));
    const captures=add(record,'div','','learn-captures');
    if(!draft.captures.length)add(captures,'p',t('完成 Single 后，在仪器上按「记录 Marker」。','After Single completes, choose Record marker on the instrument.'));
    for(const [i,item] of draft.captures.entries()){
      const card=add(captures,'div','','learn-evidence');add(card,'strong',t('读数 ','Reading ')+(i+1)+' · '+new Date(item.recordedAt).toLocaleTimeString());
      evidenceLines(item.snapshot,language).forEach(line=>add(card,'p',line));
    }
    field(record,'observation',t('我的观察','My observations'),'');
    field(record,'explanation',lesson.explain,'');
    const answer=add(record,'details','','learn-answer');
    add(answer,'summary',t('对照读数与模型条件','Check readings and model conditions'));
    add(answer,'p',lesson.expected);add(answer,'p',lesson.limitations);
    add(answer,'p',lesson.courseMapping);
    add(answer,'p',lesson.prerequisites.join(' · '));
    const refs=add(answer,'div','','learn-reference-links');
    lesson.references.forEach(r=>link(refs,r.label+' ↗',r.url));
    button(record,t('导出学习记录 · Markdown','Export worksheet · Markdown'),()=>downloadReport(model,selectedLesson));
    add(record,'p',t('刷新前请导出草稿和读数。','Export your notes and readings before reloading.'),'learn-reset-note');
    renderDock();
  }
  function ready(lesson){return lesson.launch.target==='vna'?!!root.LabVNA:!!root.LabSA&&!!root.LabBench;}
  function launchLesson(lesson){
    if(!ready(lesson))throw Error(t('仪器正在载入。','The instrument is loading.'));
    navigateGuide(lesson.id);
    const instrument=lesson.launch.target==='vna'?root.LabVNA:root.LabSA;
    instrument.launchLesson(lesson.launch.preset);
    active={model:selectedModel,lesson};
    notice(t('设置已载入，按 Single 扫描。','Setup loaded. Press Single to sweep.'));
    navigate(lesson.launch.target);
    renderDock();
  }
  function recordCapture(){
    if(!active||currentView!==active.lesson.launch.target)throw Error(t('请先打开此练习的仪器。','Open the instrument for this study.'));
    const snapshot=validateCapture(active.lesson.launch.target==='vna'?root.LabVNA.snapshot():summarizeSa(root.LabSA.snapshot(),root.SaCore),language);
    const draft=draftFor(active.lesson);
    if(draft.captures.length>=20)throw Error(t('已记录 20 笔，请导出学习记录。','The worksheet holds 20 readings. Export it first.'));
    draft.captures.push({recordedAt:new Date().toISOString(),snapshot});
    notice(t('已记录 Marker。','Marker recorded.'));
    renderDock();
  }
  function renderDock(){
    dock.replaceChildren();dock.hidden=!active||active.lesson.launch.target!==currentView;
    if(dock.hidden)return;
    const body=add(dock,'div');
    add(body,'strong',display(active.lesson).title.replace(/^\d+\s*·\s*/,''));
    const msg=add(body,'p',lastNotice,'learn-dock-status');msg.id='learn-dock-notice';msg.setAttribute('role','status');
    const actions=add(dock,'div','','learn-dock-actions');
    const capture=button(actions,t('记录 Marker','Record marker'),recordCapture);capture.id='learn-record';
    button(actions,t('返回练习','Back to worksheet'),()=>{selectLesson(active.lesson.id);navigate('learn');});
  }
  function downloadReport(model,lesson){
    const localLesson=display(lesson),draft=draftFor(lesson);
    const content=buildReport(model,localLesson,draft,catalog.course,language);
    const url=URL.createObjectURL(new Blob([content],{type:'text/markdown;charset=utf-8'})),a=document.createElement('a');
    a.href=url;a.download=`virtual-rf-lab-${lesson.id}-${new Date().toISOString().slice(0,10)}.md`;a.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
    notice(t('已导出学习记录。','Worksheet exported.'));
  }
  root.LabLearn={
    selectLesson,
    setLanguage(lang) {
      const next=lang==='en'?'en':'zh';
      if(next!==language){language=next;lastNotice='';render();}
    },
    leaveGuide(){active=null;lastNotice='';renderDock();}
  };
  root.addEventListener('lab:view',e=>{currentView=e.detail;if(currentView==='learn')render();else renderDock();});
  root.addEventListener('lab:vna-ready',()=>{const b=document.getElementById('learn-launch');if(b&&ready(selectedLesson))b.disabled=false;});
  let remembered;
  try{remembered=sessionStorage.getItem('rf-lab-guide-selection');}catch{}
  if(!selectLesson(remembered))render();
})(typeof window!=='undefined'?window:globalThis);
