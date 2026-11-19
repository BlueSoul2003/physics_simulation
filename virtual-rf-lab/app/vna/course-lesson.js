/* The instrument owns live data. Only a labelled comparison trace is saved here. */
const pairs = [['vna-1:p1', 'amp-1:in'], ['amp-1:out', 'vna-1:p2']];
const portName = {'vna-1:p1':'VNA Port 1', 'amp-1:in':'AMP IN', 'amp-1:out':'AMP OUT', 'vna-1:p2':'VNA Port 2'};
const comparisonKey = 'virtual-rf-lab.course.amplifier.comparison.v1';
const lastSweepKey = 'virtual-rf-lab.course.amplifier.saved-sweep.v1';
const svgNS = 'http://www.w3.org/2000/svg';

export function lessonWiring(graph, pending) {
  for (const id of ['vna-1', 'amp-1']) {
    const node = graph.nodes.find(item => item.id === id);
    if (!node || node.stored) return {action:node ? 'restore' : 'reset', id};
  }
  const connected = pairs.map(([a,b]) => graph.cables.find(c => (c.a === a && c.b === b) || (c.a === b && c.b === a)));
  if (connected.every(Boolean)) return {action:'measure', input:connected[0]};
  const remaining = pairs.filter((_,i) => !connected[i]);
  const next = remaining.find(pair => pair.includes(pending)) || remaining[0];
  const conflict = graph.cables.find(c => next.includes(c.a) || next.includes(c.b));
  if (conflict) return {action:'disconnect', id:conflict.id, endpoint:next.find(e => e === conflict.a || e === conflict.b)};
  if (pending && !next.includes(pending)) return {action:'cancel', endpoint:pending};
  return {action:'port', endpoint:next.find(e => e !== pending), joined:connected.filter(Boolean).length};
}

function traceSummary(record) {
  const f = record.frequencies;
  if (!f?.length || !record.s?.s21 || !record.s?.s11) return null;
  const marker = f.reduce((nearest,hz,i) => Math.abs(hz-2e9) < Math.abs(f[nearest]-2e9) ? i : nearest, 0);
  const gain = c => window.VnaCore.db(c);
  const samples = [];
  const stride = Math.max(1,Math.ceil(f.length/320));
  for (let i=0;i<f.length;i++) {
    if (i % stride === 0 || i === marker || i === f.length-1) {
      samples.push([f[i],gain(record.s.s21[i]),...record.s.s11[i]]);
    }
  }
  return {samples, hz:f[marker], gain:gain(record.s.s21[marker]), gamma:record.s.s11[marker],
    impedance:window.VnaCore.reflection(record.s.s11[marker]), includesTarget:f[0]<=2e9 && f.at(-1)>=2e9};
}

function svg(parent, tag, attrs, label) {
  const node = document.createElementNS(svgNS,tag);
  for (const [key,value] of Object.entries(attrs)) node.setAttribute(key,value);
  if (label !== undefined) node.textContent = label;
  parent.append(node);
  return node;
}
function curve(parent,points,kind) {
  let d='', start=true;
  for (const [x,y] of points) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) { start=true; continue; }
    d += (start?'M':'L')+x.toFixed(2)+' '+y.toFixed(2)+' '; start=false;
  }
  svg(parent,'path',{d,class:'cl-line '+kind});
}
function chart(container,current,history,smith,label) {
  const plot=svg(container,'svg',{viewBox:'0 0 296 117',role:'img','aria-label':label});
  if (smith) {
    const x=147,y=57,r=49;
    svg(plot,'circle',{cx:x,cy:y,r,class:'cl-grid'});
    svg(plot,'line',{x1:x-r,x2:x+r,y1:y,y2:y,class:'cl-grid'});
    for (const a of [.5,1,2]) {
      svg(plot,'circle',{cx:x+r*a/(1+a),cy:y,r:r/(1+a),class:'cl-grid'});
    }
    for (const reactance of [-2,-1,-.5,.5,1,2]) {
      const arc=[];
      for(let i=0;i<=40;i++){
        const resistance=i===40?1e6:Math.tan(Math.PI*i/80);
        const denominator=(resistance+1)**2+reactance**2;
        arc.push([x+r*(resistance**2+reactance**2-1)/denominator,y-r*2*reactance/denominator]);
      }
      curve(plot,arc,'cl-grid');
    }
    curve(plot,current.samples.map(p => [x+p[2]*r,y-p[3]*r]),'cl-live');
    svg(plot,'circle',{cx:x+r*current.gamma[0],cy:y-r*current.gamma[1],r:3,class:'cl-marker'});
    svg(plot,'text',{x:x+r+6,y:y+3},'∞');
    svg(plot,'text',{x:12,y:17},'S11');
    svg(plot,'text',{x:214,y:105},'Z₀ = 50 Ω');
    return;
  }
  const traces=[current,history].filter(Boolean);
  const samples=traces.flatMap(s=>s.samples), values=samples.map(p=>p[1]).filter(Number.isFinite);
  if (!values.length) return;
  const left=36,right=285,top=12,bottom=91;
  const loF=Math.min(...traces.map(t=>t.samples[0][0])), hiF=Math.max(...traces.map(t=>t.samples.at(-1)[0]));
  const low=Math.floor(Math.min(...values)), high=Math.max(low+1,Math.ceil(Math.max(...values)));
  const x=f=>left+(right-left)*(f-loF)/(hiF-loF || 1);
  const y=v=>bottom-(bottom-top)*(v-low)/(high-low);
  for (const v of [low,high]) {
    svg(plot,'line',{x1:left,x2:right,y1:y(v),y2:y(v),class:'cl-grid'});
    svg(plot,'text',{x:left-5,y:y(v)+3,'text-anchor':'end'},v+'');
  }
  svg(plot,'text',{x:left,y:108},Number((loF/1e9).toFixed(3))+' GHz');
  svg(plot,'text',{x:right,y:108,'text-anchor':'end'},Number((hiF/1e9).toFixed(3))+' GHz');
  for (const [trace,style] of [[history,'cl-history'],[current,'cl-live']]) {
    if(trace) curve(plot,trace.samples.map(p=>[x(p[0]),Number.isFinite(p[1])?y(p[1]):NaN]),style);
  }
  if (current && Number.isFinite(current.gain)) svg(plot,'circle',{cx:x(current.hz),cy:y(current.gain),r:3,class:'cl-marker'});
}

function readSweep(key){
  try {
    const saved=JSON.parse(localStorage.getItem(key));
    if(typeof saved?.signature==='string' && typeof saved.settings==='string' &&
      Array.isArray(saved.trace?.samples) && saved.trace.samples.length>1 && saved.trace.samples.length<=325 &&
      saved.trace.samples.every(p=>Array.isArray(p)&&p.length===4&&Number.isFinite(p[0])&&(p[1]===null||Number.isFinite(p[1]))) &&
      Number.isFinite(saved.trace.hz) && Array.isArray(saved.trace.gamma) && saved.trace.gamma.length===2 &&
      saved.trace.impedance && typeof saved.trace.includesTarget==='boolean' && Number.isFinite(saved.length)) return saved;
  } catch { /* Storage is optional. */ }
  return null;
}

export function mountLesson(host, options) {
  let lang=options.lang || 'en', smith=options.lesson==='smith', history=readSweep(comparisonKey);
  let savedSweep=readSweep(lastSweepKey), lastRecord=null, liveTrace=null;
  let lastRender='', lastRenderedTrace=null, issue='', explanation=false, destroyed=false;
  const tr=(zh,en)=>lang==='zh'?zh:en;
  function node(tag,className,content) {
    const element=document.createElement(tag);
    element.className=className;
    if(content!==undefined)element.textContent=content;
    return element;
  }
  function button(id,label,run,primary=false) {
    const b=node('button',primary?'cl-primary':'cl-secondary',label);
    b.type='button'; b.dataset.lessonAction=id;
    b.onclick=async()=>{
      issue='';
      try { await run(); } catch {issue=tr('操作未完成，请检查仪器状态。','Action incomplete. Check the instrument status.');}
      if(!destroyed)update();
    };
    return b;
  }
  function update() {
    if(destroyed)return;
    const {graph,pending,snapshot,signature}=options.getState();
    if(!graph)return;
    const wiring=lessonWiring(graph,pending);
    options.highlightPort?.(wiring.action==='port'?wiring.endpoint:null);
    const record=snapshot?.source==='bench' && !snapshot.stale && snapshot.record?.metadata?.input?.kind==='bench'
      && wiring.action==='measure' ? snapshot.record : null;
    if (record!==lastRecord) {
      liveTrace=record?traceSummary(record):null;lastRecord=record;
      if (liveTrace) {
        savedSweep={signature,settings:JSON.stringify(record.settings),length:wiring.input.lengthM,trace:liveTrace};
        try{localStorage.setItem(lastSweepKey,JSON.stringify(savedSweep));}catch{}
      }
    }
    const busy=!!snapshot && snapshot.state!=='HOLD';
    const currentSettings=JSON.stringify(snapshot?.settings);
    const restored=!liveTrace && wiring.action==='measure' && !snapshot?.protection && savedSweep?.signature===signature &&
      savedSweep.settings===currentSettings ? savedSweep : null;
    const trace=liveTrace || restored?.trace || null;
    const memory=!smith && history?.signature===signature && history.settings===currentSettings ? history : null;
    const renderKey=JSON.stringify([lang,smith,wiring,pending,!!snapshot,busy,!!snapshot?.protection,
      !!memory,!!restored,issue,explanation]);
    if(lastRender===renderKey && lastRenderedTrace===trace)return;
    lastRender=renderKey;lastRenderedTrace=trace;
    const focused=host.contains(document.activeElement)?document.activeElement.dataset.lessonAction:null;
    const wrap=node('section','cl-strip');
    const copy=node('div','cl-copy'), controls=node('div','cl-controls');
    const header=smith?tr('读懂输入匹配','Read input matching'):tr('测量放大器增益','Measure amplifier gain');
    copy.append(node('h2','cl-heading',header));
    let prompt='', primary=null;
    if(wiring.action==='port') {
      prompt=pending?tr('接到 ','Connect to ')+portName[wiring.endpoint]:tr('点选 ','Select ')+portName[wiring.endpoint];
      primary=button('port',portName[wiring.endpoint],()=>options.choosePort(wiring.endpoint),true);
    } else if(wiring.action==='cancel') {
      prompt=tr('取消当前端口，再连接放大器。','Clear the selected port to wire the amplifier.');
      primary=button('cancel',tr('取消选择','Clear selection'),()=>options.choosePort(wiring.endpoint),true);
    } else if(wiring.action==='disconnect') {
      prompt=portName[wiring.endpoint]+tr(' 接错了线。',' has a different connection.');
      primary=button('disconnect',tr('拔除这根线','Unplug this cable'),()=>options.disconnectCable(wiring.id),true);
    } else if(wiring.action==='restore' || wiring.action==='reset') {
      const name=wiring.id==='amp-1'?'AMP':'VNA';
      prompt=tr('工作台需要 ','Add to the bench: ')+name;
      primary=wiring.action==='restore'?button('restore',tr('取出 ','Retrieve ')+name,()=>options.restoreNode(wiring.id),true)
        :button('reset',tr('重置本课桌面','Reset lesson bench'),()=>options.resetLesson(),true);
    } else if(snapshot?.protection) {
      prompt=tr('VNA 已触发保护。降低功率后重设保护。','VNA protection tripped. Reduce power and reset protection.');
      primary=button('panel',tr('打开 VNA','Open VNA'),()=>options.openPanel('s21','MLOG'),true);
    } else if(!trace || busy) {
      prompt=busy?(snapshot.state==='WAITING'?tr('等待触发','Waiting for trigger'):tr('正在扫描','Sweeping')):
        memory?tr('输入线已加长。再扫一次，比较两条曲线。','The input cable is longer. Sweep again to compare.'):
        tr('接线完成。按 Single 扫描。','Both cables are connected. Run a single sweep.');
      primary=button('single','Single',options.single,true);primary.disabled=busy || !snapshot;
      if(busy && snapshot.state==='WAITING')controls.append(button('trigger',tr('打开触发面板','Open VNA controls'),()=>options.openPanel('s21','MLOG')));
    } else if(!trace.includesTarget) {
      prompt=tr('把 2 GHz 包含在扫频范围内，再按 Single。','Include 2 GHz in the sweep and run Single.');
      primary=button('panel',tr('打开 VNA','Open VNA'),()=>options.openPanel(smith?'s11':'s21',smith?'SMIT':'MLOG'),true);
    } else {
      prompt=smith?tr('在 Smith Chart 上找到 Marker。','Locate the marker on the Smith chart.'):
        memory?tr('比较两次扫描在 Marker 处的增益。','Compare the two sweeps at the marker.'):
        tr('加长输入线，观察增益怎样变化。','Lengthen the input cable and see how gain changes.');
      if(smith)primary=button('panel','S11 · Smith Chart',()=>options.openPanel('s11','SMIT'),true);
      else if(memory || wiring.input.lengthM>=100)primary=button('smith',tr('下一课 · Smith Chart','Next · Smith chart'),()=>options.goLesson('smith'),true);
      else primary=button('extend',tr('输入线 +1 m','Input cable +1 m'),()=>{
        const before=trace, length=wiring.input.lengthM, settings=currentSettings;
        options.extendCable(wiring.input.id,Math.min(100,length+1));
        const after=options.getState();
        if(after.graph.cables.find(c=>c.id===wiring.input.id)?.lengthM===Math.min(100,length+1)){
          history={signature:after.signature,settings,length,trace:before};
          try{localStorage.setItem(comparisonKey,JSON.stringify(history));}catch{}
        }
      },true);
      controls.append(button('single','Single',options.single));
      if(snapshot.settings.receiverMode==='ideal'){
        controls.append(button('enable-noise',tr('启用接收器噪声','Enable receiver noise'),options.measureWithNoise));
      }
    }
    const status=node('p','cl-prompt',issue||prompt);status.setAttribute('role','status');
    copy.append(status);
    if(primary)controls.prepend(primary);
    copy.append(controls);wrap.append(copy);
    if(trace || memory){
      const result=node('div','cl-result'),visual=node('div','cl-chart');
      if(smith && trace)chart(visual,trace,null,true,tr('S11 实测轨迹，圆心为 50 Ω','Captured S11 trace, centered on 50 Ω'));
      else if(!smith)chart(visual,trace,memory?.trace,false,tr('增益对频率，纵轴 dB','Gain versus frequency, vertical scale in dB'));
      if(trace){
        const {hz,gain,impedance}=trace;
        const value=smith?(Number.isFinite(impedance.r)&&Number.isFinite(impedance.x)?impedance.r.toFixed(1)+(impedance.x<0?' − j':' + j')+Math.abs(impedance.x).toFixed(1)+' Ω':'∞ Ω')
          :Number.isFinite(gain)?gain.toFixed(3)+' dB':'−∞ dB';
        const reading=button('reading',value,()=>{explanation=!explanation;});
        reading.className='cl-reading';reading.setAttribute('aria-expanded',explanation);
        result.append(node('span','cl-marker-label',(restored?tr('已存扫描 · ','Saved sweep · '):'')+
          (smith?'S11':'S21')+' · '+Number((hz/1e9).toFixed(6))+' GHz'+
          (memory?tr(' · 输入线 ',' · input ')+wiring.input.lengthM+' m':'')),reading);
        if(explanation)result.append(node('p','cl-explain',smith?
          tr('阻抗换算使用 50 Ω 参考阻抗。轨迹越靠近圆心，输入匹配越好。','Impedance uses a 50 Ω reference. A point closer to the center indicates a closer input match.'):
          tr('S21 是从 Port 1 到 Port 2 的传输增益。读数包含放大器和两根线材。','S21 is the transmission gain from Port 1 to Port 2, including the amplifier and both cables.')+' '+
          (snapshot.settings.receiverMode==='ideal'?
            tr('理想模式下，相同设置会得到相同读数。','In ideal mode, identical settings give identical readings.'):
            tr('保持接线不变，再按 Single，观察接收器噪声引起的末位波动。','Keep the wiring fixed and press Single again to see receiver noise in the last digits.'))));
      }
      if(memory){
        const delta=trace?.hz===memory.trace.hz && Number.isFinite(trace?.gain) && Number.isFinite(memory.trace.gain)?trace.gain-memory.trace.gain:null;
        const previous=tr('虚线 · 原输入线 ','Dashed · previous cable ')+memory.length+' m';
        result.append(node('small','cl-legend',previous+(delta!==null?' · Δ '+(delta>0?'+':'')+delta.toFixed(3)+' dB':'')));
      }
      wrap.append(result,visual);
    }
    host.replaceChildren(wrap);
    if(focused){
      const nextFocus=host.querySelector('[data-lesson-action="'+focused+'"]:not(:disabled)') ||
        host.querySelector('.cl-primary:not(:disabled)');
      nextFocus?.focus({preventScroll:true});
    }
  }
  update();
  return {update,setLanguage(value){lang=value;update();},destroy(){
    destroyed=true;options.highlightPort?.(null);host.replaceChildren();
  }};
}
