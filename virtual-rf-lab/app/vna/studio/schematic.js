// An accessible, WebGL-independent representation of the same measurement.
// Symbols express function. They are not manufacturer circuit schematics.
const orange = '#ffab5b', mint = '#50dfc4';
const styles = `
.rf-map {
  position:absolute; inset:0; overflow:hidden; display:grid; place-items:center;
  container:rfmap / size; isolation:isolate; background-color:#111d28;
  background-image:radial-gradient(ellipse at center,#28506b33,transparent 75%),
    linear-gradient(#9eb8d509 1px,transparent 1px),linear-gradient(90deg,#9eb8d509 1px,transparent 1px),
    linear-gradient(#9eb8d50d 1px,transparent 1px),linear-gradient(90deg,#9eb8d50d 1px,transparent 1px);
  background-size:auto,24px 24px,24px 24px,120px 120px,120px 120px;
  background-position:center; color:#eef6fa;
}
.rf-map *, .rf-map *::before,.rf-map *::after { box-sizing:border-box }
.rf-map button {
  appearance:none; -webkit-appearance:none; border:0; padding:0; margin:0; display:block;
  border-radius:0; background:transparent; color:inherit; font:inherit; cursor:pointer;
  min-width:0; min-height:0; touch-action:manipulation; box-shadow:none;
}
.rf-map [hidden]{display:none!important}
.rf-map button:focus-visible { outline:2px solid white;outline-offset:2px;z-index:8 }
.rf-map .rm-desk {
  width:min(90cqw,1000px); height:min(calc(100cqh - 100px),clamp(154px,33cqw,300px));
  display:flex; align-items:stretch; justify-content:space-between; position:relative; margin-top:15px;
  --case:37%; --gap:26%; --radius:clamp(9px,1.6cqw,15px);
  --small:clamp(11px,1.6cqw,14px); --mono:ui-monospace,SFMono-Regular,Consolas,monospace;
}
.rf-map .rm-unit {
  position:relative; width:var(--case); height:100%; min-width:0;
  background:linear-gradient(145deg,#2b4155,#182a3b 75%);
  box-shadow:inset 0 0 0 1px #536c80,inset 0 2px 0 #8298aa55,0 5px 0 #0a141f,0 10px 20px #020b1466;
  border-radius:var(--radius);
}
.rf-map .rm-title, .rf-map .rm-spec {
  position:absolute; left:7%; right:7%; height:20%; display:flex; align-items:center; justify-content:center;
  font-size:clamp(12px,2.2cqw,19px); font-weight:600; white-space:nowrap; text-overflow:ellipsis;
  overflow:hidden; color:#edf6ff; letter-spacing:-.02em; line-height:1;
}
.rf-map .rm-title { top:0 }
.rf-map .rm-spec { bottom:0; font:500 var(--small)/1 var(--mono); color:#c4d6e2; letter-spacing:0 }
.rf-map .rm-analyzer .rm-title { justify-content:flex-start; gap:.5em }
.rf-map .rm-led { height:.47em; width:.47em; border-radius:50%; background:#8390a0; flex-shrink:0 }
.rf-map .rm-live .rm-led { background:#61f0c6; box-shadow:0 0 9px #50dfc488 }
.rf-map .rm-screen {
  position:absolute; display:flex; flex-direction:column; gap:2px;
  left:6%; right:9%; top:20%; height:60%; overflow:hidden; background:#071923;
  border:1px solid #00111d; box-shadow:0 1px 0 #6b849433,inset 0 3px 10px #0003;
  border-radius:calc(var(--radius) * .55);
}
.rf-map .rm-screen .rm-values {
  display:flex; align-items:center; flex-wrap:wrap; justify-content:space-between; gap:3px;
  padding:4% 5% 0; color:#7df2d4; font:600 clamp(13px,2.3cqw,22px)/1.15 var(--mono);
  font-variant-numeric:tabular-nums; white-space:nowrap;
}
.rf-map .rm-screen .rm-metric { font:500 var(--small)/1 var(--mono); color:#bad2e3 }
.rf-map .rm-trace {
  flex:1; min-height:0; width:90%; display:block; margin:2% auto 5%;
  background-image:linear-gradient(#6189a534 1px,transparent 1px),linear-gradient(90deg,#6189a534 1px,transparent 1px);
  background-size:12.5% 25%; box-shadow:inset -1px -1px 0 #6189a534;
}
.rf-map .rm-trace path { vector-effect:non-scaling-stroke; stroke-linecap:round; stroke-linejoin:round }
.rf-map .rm-read { overflow:hidden; text-overflow:ellipsis; max-width:100% }
.rf-map .rm-open { position:absolute; inset:0; display:grid; place-items:center; font-size:var(--small); color:#c8d6e2; text-align:center; padding:6px }
.rf-map .rm-dut { background:linear-gradient(150deg,#234252,#183344 70%) }
.rf-map .rm-dut:hover,.rf-map .rm-dut:focus-visible { box-shadow:inset 0 0 0 2px #69e6ce,0 5px 0 #0a141f,0 10px 20px #020b1466 }
.rf-map .rm-circuit { position:absolute; left:0; top:20%; width:100%; height:60%; overflow:visible }
.rf-map .rm-circuit :is(path,circle,rect,line,polygon,polyline) { vector-effect:non-scaling-stroke }
.rf-map .rm-circuit text { font:600 15px var(--mono); fill:#dcebf7; stroke:none; text-anchor:middle }
.rf-map .rm-row {
  position:absolute; left:var(--case); width:var(--gap); top:var(--y);
  height:0; z-index:2; color:var(--wire);
}
.rf-map .rm-port {
  position:absolute; top:0; width:44px; height:44px; border-radius:50%;
  display:grid; place-items:center; transform:translate(-50%,-50%); left:var(--x); z-index:3;
}
.rf-map .rm-port::after {
  content:''; width:clamp(16px,3.1cqw,26px); aspect-ratio:1; border-radius:50%;
  background:radial-gradient(circle,#071723 27%,currentColor 30% 41%,#293f51 44%);
  border:2px solid currentColor; box-shadow:0 0 0 3px #071622,0 2px 7px #0007;
}
.rf-map .rm-connected .rm-port::after {
  background:radial-gradient(circle,#fff0d6 0% 17%,currentColor 20% 48%,#0b202d 51%);
}
.rf-map .rm-port:is(:hover,[aria-pressed=true],.rm-target)::after { box-shadow:0 0 0 3px #0c1823,0 0 0 5px currentColor,0 0 19px currentColor }
.rf-map .rm-port[aria-pressed=true]::after { border-color:white }
.rf-map .rm-cable {
  position:absolute; width:100%; left:0; height:40px; top:-20px;
  background:transparent; border-radius:6px; color:inherit;
}
.rf-map .rm-cable::before {
  content:''; position:absolute; inset:calc(50% - 1px) 0 auto; border-top:2px dashed currentColor; opacity:.33;
}
.rf-map .rm-connected .rm-cable::before {
  border:0; inset:calc(50% - 2px) 0 auto; height:4px; background:currentColor; opacity:.9;
  box-shadow:0 1px 2px #020d18,0 0 9px #152934;
}
.rf-map .rm-cable:hover::before { opacity:1; box-shadow:0 0 10px currentColor }
.rf-map .rm-flow {
  display:none; position:absolute; width:100%; top:calc(50% - 1px); height:2px;
  background:repeating-linear-gradient(90deg,#fff 0 8px,transparent 8px 36px);
}
.rf-map .rm-animate .rm-connected .rm-flow { display:block; animation:rmFlow 1s linear infinite }
.rf-map .rm-animate .rm-reverse .rm-flow { animation-direction:reverse }
.rf-map .rm-caption {
  position:absolute; top:calc(50% - 2.25em); left:50%; transform:translateX(-50%);
  font:600 var(--small)/1 var(--mono); white-space:nowrap; color:inherit;
}
.rf-map .rm-arrow { display:inline-block; transform:translateY(-50%); position:absolute; top:50%; left:calc(50% - 11px); width:22px; height:22px;
  line-height:20px; font-size:17px; text-align:center; border-radius:50%; border:1px solid currentColor; background:#0f202e }
.rf-map .rm-connected .rm-arrow { background:var(--wire); color:#0f202e; border-color:var(--wire) }
.rf-map .rm-reverse .rm-arrow { transform:translateY(-50%) rotate(180deg) }
.rf-map .rm-cable:hover .rm-arrow { outline:2px solid #fff; outline-offset:2px }
@keyframes rmFlow { from {background-position:0 0} to {background-position:36px 0} }
@media(prefers-reduced-motion:reduce){.rf-map .rm-animate .rm-connected .rm-flow{animation:none;display:none}}
@container rfmap (max-width:510px){
  .rf-map .rm-desk { width:94cqw; --case:38%; --gap:24%; --small:10px }
  .rf-map .rm-port {width:38px;height:42px}
  .rf-map .rm-screen { left:5%;right:10% }
  .rf-map .rm-title {font-size:clamp(10px,3.1cqw,14px)}
  .rf-map .rm-screen .rm-values {flex-direction:column; flex-wrap:nowrap; align-items:flex-start; font-size:clamp(10px,3.2cqw,14px)}
  .rf-map .rm-screen .rm-metric {font-size:10px}
  .rf-map .rm-circuit text { font-size:18px }
  .rf-map .rm-spec {font-size:clamp(9px,2.8cqw,12px)}
  .rf-map .rm-caption {font-size:10px; top:calc(50% - 2.6em)}
}
@container rfmap (max-height:228px){
  .rf-map .rm-title {font-size:11px}
  .rf-map .rm-screen .rm-metric { display:none }
  .rf-map .rm-screen .rm-values {font-size:11px}
  .rf-map .rm-caption {display:none}
  .rf-map .rm-spec {font-size:10px}
}
`;

// The top device terminal is y=20. The lower output terminal is y=100.
// Single-port devices use y=60. Wiring colors match the actual bench.
function diagram(s) {
  const p = s.params || {}, zh = s.zh, t = (en, cn) => zh ? cn : en;
  const n = (name, fallback) => Number.isFinite(+p[name]) ? +p[name] : fallback;
  const path = (d,col = '#dcebf7',w = 1.7) =>
    '<path d="'+d+'" stroke="'+col+'" stroke-width="'+w+'"/>';
  const label = (x,y,value) => '<text x="'+x+'" y="'+y+'">'+value+'</text>';
  const dot = (x,y) => '<circle cx="'+x+'" cy="'+y+'" r="3.5" fill="#dcebf7" stroke="none"/>';
  const ground = (x,y) => path('M'+x+' '+y+'v5m-12 0h24m-20 5h16m-12 5h8');
  const resistor = (x,y) => path('M'+x+' '+y+'h3l4 -7 8 14 8 -14 8 14 8 -14 4 7h3');
  const coil = (x,y) => path('M'+x+' '+y+'a6 9 0 0 1 12 0a6 9 0 0 1 12 0a6 9 0 0 1 12 0a6 9 0 0 1 12 0');
  const stub = (x,y) => path('M'+x+' '+y+'v10m-11 0h22m-22 8h22m-11 0V68')+ground(x,68);
  const source = (x,y) => '<circle cx="'+x+'" cy="'+y+'" r="17" stroke="#dcebf7"/>'+
    path('M'+(x-11)+' '+y+'q5 -14 11 0t11 0',mint);
  const input = path('M0 20H35',orange,2);
  const output = path('M175 20H189Q196 20 196 27V93Q196 100 189 100H0',mint,2);
  let symbol = '', detail = '';
  switch (s.device) {
    case 'filter':
      symbol = input + path('M35 20H78M126 20H175') + coil(78,20)
        + stub(51,20) + stub(153,20) + dot(51,20) + dot(153,20) + output
        + path('M78 75V43M78 75H130','#7895a9',1)
        + path('M82 49H100Q109 49 114 61T128 70',mint,2);
      detail = t('440 MHz knee','440 MHz 截止點'); break;
    case 'pad':
      symbol = input + path('M35 20H82M128 20H175M52 20V31M158 20V31')
        + resistor(82,20) + dot(52,20) + dot(158,20)
        + path('M52 31l6 4 -12 6 12 6 -12 6 12 6 -6 4v4M158 31l6 4 -12 6 12 6 -12 6 12 6 -6 4v4')
        + ground(52,67) + ground(158,67) + output + label(105,61,'−10 dB');
      detail = n('extra',0) ? t('Extra ','附加 ') + n('extra',0) + ' dB' : '50 Ω · π'; break;
    case 'amp':
      symbol = input + path('M35 20H52V44H78M78 7V80L146 44Z M146 44H164V20H175')
        + output + path('M110 26V10H129',orange) + label(146,14,'15V')
        + path('M91 51V34M85 40L91 34L97 40',mint,2);
      detail = (s.power > 0 ? '+' : '') + s.power + ' dBm · IN'; break;
    case 'splitter': {
      const which = n('port',1), pick = which === 1 ? 20 : 68, other = 88 - pick;
      symbol = input + path('M35 20H45V44H90M90 20V68M90 20H120M90 68H120') + dot(90,44)
        + path('M120 '+pick+'H175V20',mint,2) + output
        + path('M120 '+other+'H131 M165 '+other+'H170')
        + '<rect x="131" y="'+(other-12)+'" width="38" height="24" rx="4" stroke="#879bac"/>'
        + label(150,other+5,'50Ω') + label(105,40,'1') + label(105,88,'2');
      detail = t('Output ','輸出埠 ') + which + ' · 50 Ω'; break;
    }
    case 'load': {
      const x = n('x',50), r = n('r',100);
      symbol = path('M0 60H36',orange,2) + resistor(36,60) + path('M82 60H102M150 60H178V76') + ground(178,76)
        + (x > 0 ? coil(102,60) : x < 0 ? path('M102 60H121M121 44V76M131 44V76M131 60H150') : path('M102 60H150'))
        + label(59,32,'R') + label(126,32,x > 0 ? 'L' : x < 0 ? 'C' : '');
      const reactance = x * (x < 0 ? 1000 / s.freq : s.freq / 1000);
      detail = r+(x < 0 ? ' − j' : ' + j')+Number(Math.abs(reactance).toFixed(1))+' Ω'; break;
    }
    case 'line':
      symbol = input + output + path('M35 20H54M156 20H175M54 7H156M54 33H156M54 20H156')
        + '<ellipse cx="54" cy="20" rx="5" ry="13" stroke="#dcebf7"/><ellipse cx="156" cy="20" rx="5" ry="13" stroke="#dcebf7"/>'
        + path('M59 84H151M64 79L59 84L64 89M146 79L151 84L146 89','#a0b7cc',1.2)
        + label(105,63,n('z0',50)+'Ω');
      detail = n('length',50)+' mm · '+n('load',100)+' Ω'; break;
    case 'resonator':
      symbol = input + resistor(35,20) + path('M81 20H89M137 20H150M150 7V33M160 7V33M160 20H175')
        + coil(89,20) + output + path('M40 82H170M40 82V50','#7895a9',1)
        + path('M44 78C93 78 95 69 100 55Q105 37 110 55C115 69 117 78 166 78',mint,2);
      detail = n('f0',2400)+' MHz · Q'+n('q',20); break;
    case 'antenna': {
      const d = Math.round(n('length',60)*0.75);
      symbol = path('M0 60H48',orange,2) + path('M48 60L62 54H110V'+(60-d)+'M48 60L62 66H110V'+(60+d))
        + path('M110 52V'+(60-d)+'M110 68V'+(60+d),orange,3)
        + path('M124 46Q141 60 124 74M137 34Q166 60 137 86M150 23Q192 60 150 97',mint,1.8);
      detail = n('length',60)+' · Ø'+n('diameter',1)+' mm'; break;
    }
    case 'mixer':
      symbol = input + path('M35 20H50V30H87M123 30H160V20H175M105 48V57M93 18L117 42M117 18L93 42')
        + '<circle cx="105" cy="30" r="18" stroke="#dcebf7"/>' + source(105,74)
        + label(142,80,'LO') + output;
      detail = '|Δf| '+Math.abs(n('lo',130)-n('rf',100))+' MHz'; break;
    case 'spectrum':
      symbol = path('M0 60H67',mint,2) + path('M98 60H123V27H147M123 60V93H147M75 60H90M82.5 52V68')
        + '<circle cx="82.5" cy="60" r="15.5" stroke="#dcebf7"/>'
        + source(164,27) + source(164,93) + label(85,31,'f₁') + label(85,99,'f₂');
      detail = n('rf',925)+' · '+(n('rf',925)+n('spacing',5))+' MHz'; break;
  }
  return { symbol, detail };
}

function cable(i) {
  const port = (id,x) => '<button type="button" class="rm-port" data-pick="'+id+'" style="--x:'+x+'%"></button>';
  return '<div class="rm-row '+(i ? 'rm-reverse' : '')+'" style="--wire:'+(i ? mint : orange)+'">'+
    '<button type="button" class="rm-cable" data-pick="'+(i ? 'in':'out')+'">'+
    '<span class="rm-flow"></span><span class="rm-caption"></span><span class="rm-arrow" aria-hidden="true">➜</span></button>'+
    port(i ? 'in':'out',0) + port(i ? 'dutOut':'dutIn',100) + '</div>';
}

export function createSchematic(host, onPick) {
  const root = document.createElement('div');
  root.className = 'rf-map';
  root.setAttribute('role','group');
  root.innerHTML = '<style>'+styles+'</style>'+ `
    <div class="rm-desk">
      <div class="rm-analyzer rm-unit">
        <div class="rm-title"><span class="rm-led"></span><span class="rm-inst"></span></div>
        <div class="rm-screen">
          <div class="rm-values"><span class="rm-metric"></span><span class="rm-read"></span></div>
          <svg class="rm-trace" viewBox="0 0 200 80" preserveAspectRatio="none" aria-hidden="true">
            <path fill="#50dfc41a" class="rm-area"></path>
            <path stroke="#59ebcc" stroke-width="1.7" fill="none" class="rm-line"></path>
            <path stroke="#ffbb73" stroke-width="1.5" stroke-dasharray="3 3" class="rm-marker"></path>
            <path fill="#ffbb73" class="rm-cursor"></path>
          </svg>
          <span class="rm-open" hidden></span>
        </div>
        <span class="rm-spec rm-frequency"></span>
      </div>
      <button type="button" class="rm-unit rm-dut" data-pick="device">
        <span class="rm-title rm-model"></span>
        <svg class="rm-circuit" viewBox="0 0 220 120" preserveAspectRatio="none" fill="none"
          stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"></svg>
        <span class="rm-spec rm-detail"></span>
      </button>
      ${cable(0)}${cable(1)}
    </div>`;
  host.append(root);
  const find = name => root.querySelector('.rm-'+name);
  const els = Object.fromEntries('desk inst values read metric trace line area marker cursor open frequency dut model circuit detail'.split(' ').map(name => [name,find(name)]));
  const rows = [...root.querySelectorAll('.rm-row')].map(el => ({
    el, button:el.querySelector('.rm-cable'), caption:el.querySelector('.rm-caption'),
    ports:[...el.querySelectorAll('.rm-port')]
  }));
  const onClick = event => {
    const btn = event.target.closest('[data-pick]');
    if (btn && root.contains(btn)) onPick(btn.dataset.pick);
  };
  root.addEventListener('click',onClick);
  const write = (el,value) => { if (el.textContent !== String(value)) el.textContent = value; };
  const describe = (el,description) => {
    if (el.title === description) return;
    el.title = description;
    el.setAttribute('aria-label',description);
  };
  let oldSymbol = '', oldPoints = null;
  function update(s) {
    const t = (en,zh) => s.zh ? zh : en;
    const spectrum = s.device === 'spectrum', one = s.device === 'antenna' || s.device === 'load';
    const ready = (spectrum || s.connected[0]) && (one || s.connected[1]);
    const selected = s.selected;
    root.setAttribute('aria-label',t('Interactive wiring diagram','互動接線圖'));
    els.desk.classList.toggle('rm-live',ready);
    els.desk.classList.toggle('rm-animate',!!s.playing);
    write(els.inst,spectrum ? t('Analyzer','頻譜分析儀') : s.device === 'mixer' ? t('RF + SA','訊號源及頻譜儀') : 'VNA');
    write(els.frequency,Number((+s.freq).toFixed(2))+' MHz');
    write(els.read,s.reading);
    write(els.metric,s.metric==='Smith'?'S11':s.metric);
    write(els.model,s.label);
    describe(els.dut,t('Inspect ','查看 ')+s.label+' · '+s.band);
    const {symbol, detail} = diagram(s);
    if (oldSymbol !== symbol) {
      els.circuit.innerHTML = symbol;
      oldSymbol = symbol;
    }
    write(els.detail,detail);
    els.values.hidden = !ready;
    els.trace.style.visibility = ready ? '' : 'hidden';
    els.open.hidden = ready;
    write(els.open,t('Connect the ports','請連接埠口'));

    if (ready && oldPoints !== s.points) {
      const data = (s.points || []).filter(Number.isFinite);
      const low = Math.min(...data), high = Math.max(...data);
      const span = Math.max(high-low,1);
      let curve = '', fill = '', started = false;
      const w = 200/Math.max(1,(s.points || []).length-1);
      let x0, x1, sub = '';
      const finish = () => {
        if (started) fill += sub + 'L'+x1+' 80H'+x0+'Z';
        sub = ''; started = false;
      };
      (s.points || []).forEach((v,i) => {
        if (!Number.isFinite(v)) return finish();
        if (s.metric === 'Phase' && i && Math.abs(v - s.points[i - 1]) > 180) finish();
        x1 = +(s.fractions ? 200 * s.fractions[i] : i*w).toFixed(2);
        if (!started) x0 = x1;
        const y = (40-68*(v-(high+low)/2)/span).toFixed(2);
        const cmd = (started ? 'L':'M')+x1+' '+y;
        curve += cmd; sub += cmd; started = true;
      });
      finish();
      els.line.setAttribute('d',curve);
      els.area.setAttribute('d',fill);
      oldPoints = s.points;
    }
    const x = Math.max(0,Math.min(200,(s.fraction || 0)*200));
    els.marker.setAttribute('d','M'+x+' 0V80');
    els.cursor.setAttribute('d','M'+(x-5)+' 0h10l-5 7Z');
    rows.forEach(({el,button,caption,ports},i) => {
      el.hidden = i ? one : spectrum;
      if (el.hidden) return;
      el.style.setProperty('--y',(one || spectrum ? 50 : i ? 70 : 30)+'%');
      const connected = !!s.connected[i], from = i ? 'in' : 'out', to = i ? 'dutOut':'dutIn';
      el.classList.toggle('rm-connected',connected);
      const short = i ? s.device === 'mixer' ? 'IF' : spectrum ? 'RF' : 'P2' : s.device === 'mixer' ? 'RF' : 'P1';
      const left = i ? t('Receiver','接收器') : t('Source','訊號源');
      const right = i ? t('Device output','裝置輸出') : one ? t('Test port','測試埠') : t('Device input','裝置輸入');
      write(caption,short);
      describe(button,(connected ? t('Disconnect ','中斷連接 ') : t('Wire ','接線 '))+short+' · '+left+' ↔ '+right);
      button.dataset.pick = !connected && selected === from ? to : from;
      const ids = [from,to];
      ports.forEach((port,index) => {
        const active = selected === ids[index], target = selected === ids[1-index];
        describe(port,short+' · '+(index ? right : left)+' · '+(connected ? t('connected','已連接') : t('open','未連接')));
        port.setAttribute('aria-pressed',String(active));
        port.classList.toggle('rm-target',target);
      });
    });
  }
  return { update, dispose() { root.removeEventListener('click',onClick); root.remove(); } };
}
