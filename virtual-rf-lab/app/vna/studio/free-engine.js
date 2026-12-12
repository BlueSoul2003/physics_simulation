// Free bench. Connections are directed, unbranched port-to-port edges.
// Analyze only the selected receiver's RF and LO paths. A VNA generator
// terminates the backwards walk, so a return to its own input is legal.
// MHz, dBm, dB and degrees throughout. No external runtime or I/O.
import {networks} from './network.js'
import {microwave} from './microwave.js'

const P = (key,label,zh,unit,min,max,step,value) => ({key,label,zh,unit,min,max,step,value})
const device = (name,zh,model,params,limits,limitsZh,url,inputs=['in'],outputs=['out']) =>
  ({name,zh,model,inputs,outputs,params,limits,limitsZh,url})
const adapt = (d,labels) => d.params.map(p => ({...p,zh:labels[p.key]}))
const butterRef = 'https://www.analog.com/media/en/training-seminars/design-handbooks/Application-Manual-for-computing-amplifiers/application-manual-computing_amplifiers.pdf#page=80'
const freq = (key,label,zh,value) => P(key,label,zh,'MHz',.1,6000,.1,value)
const wide = (key,label,zh,value) => P(key,label,zh,'MHz',.001,110000,.001,value)
const order = n => P('order','Prototype order','原型階數','',1,8,1,n)
const cutoff = () => wide('cutoff','Cutoff','截止頻率',450)
const butter = 'Ideal matched Butterworth response. The cutoff passes half the power. The filter absorbs rejected power.'
const butterZh = '理想匹配的巴特沃斯濾波器。截止點的通過功率減半，其餘功率被吸收。'
const inputOnly = [['in'],[]]
export const receivers = ['vna','sa','meter','load','antenna']
export const equipment = {
  source:device('Signal generator','訊號產生器','CW / 2-tone',[
    freq('freq','Frequency','頻率',200),P('power','First tone','主訊號功率','dBm',-120,20,.1,-30),
    P('second','Second tone (0 off, 1 on)','第二音（0 關，1 開）','',0,1,1,0),
    P('offset','Tone spacing','雙音間隔','MHz',.001,6000,.001,10),
    P('delta','Relative level','相對功率','dBc',-100,0,.1,-6)],
    '50 Ω CW source. Tone 2 is above the first by the spacing. Power is set per tone.',
    '50 Ω 連續波訊號源。第二音的頻率比第一音高出設定的間隔。功率按每個訊號分別指定。',null,[],['out']),
  vna:device('Network analyzer','網路分析儀','VNA · 50 Ω',[
    wide('start','Sweep start','起始頻率',10),wide('stop','Sweep stop','終止頻率',1000),
    wide('freq','Marker','標記頻率',400),P('power','Test power','測試功率','dBm',-100,10,.1,-20)],
    'Loop OUT back to IN through your network to see S₂₁. For S₁₁, connect OUT to a load or antenna and leave IN free. Analytical S₁₁ has a −160 dB display floor.',
    '由 OUT 經待測電路接回 IN 以測量 S₂₁。單埠 S₁₁ 測試請將 OUT 接到負載或天線，IN 留空。解析模型的 S₁₁ 顯示下限為 −160 dB。'),
  sa:device('Spectrum analyzer','頻譜分析儀','SA · Gaussian RBW',[
    P('center','Center','中心頻率','MHz',0,12000,.1,200),P('span','Span','掃描範圍','MHz',.1,24000,.1,500),
    P('rbw','Resolution BW','解析頻寬','MHz',.001,100,.001,1)],
    'Gaussian power response, 3 dB RBW. Mean receiver noise assumes 290 K and an 18 dB noise figure. Source and stage noise are omitted.',
    '高斯功率響應，解析頻寬以 3 dB 計。接收器平均雜訊採 290 K、18 dB 雜訊指數，未計入訊號源和各級雜訊。',
    microwave.spectrum.url,...inputOnly),
  meter:device('Power meter','功率計','Broadband · RMS',[],
    'Ideal matched sensor. Adds the average power of all tones in linear units. Excludes noise.',
    '理想匹配功率感測器。以線性單位加總各個訊號的平均功率，不計雜訊。',null,...inputOnly),
  filter:device('Low-pass filter','低通濾波器',networks.filter.model,[],
    'Typical response, 10–1800 MHz. Nominal 440 MHz cutoff. Frequency samples are interpolated in dB.',
    '典型響應範圍 10–1800 MHz，標稱截止頻率 440 MHz。取樣點之間以 dB 內插。',networks.filter.url),
  pad:device('Fixed attenuator','固定衰減器',networks.pad.model,adapt(networks.pad,{extra:'額外輸出損耗'}),
    'Typical 10 dB pad, 10–6000 MHz. Extra loss models an ideal second attenuator after the device.',
    '10 dB 衰減器的典型值，10–6000 MHz。額外損耗模擬後接的理想衰減器。',networks.pad.url),
  amp:device('Low-noise amplifier','低雜訊放大器',networks.amp.model,[],
    '15 V, 1–500 MHz. Smooth compression fitted to typical P1dB. Total input limit +5 dBm. No intermodulation.',
    '15 V，1–500 MHz。增益壓縮依典型 P1dB 擬合，總輸入上限 +5 dBm。未模擬互調失真。',networks.amp.url),
  splitter:device('Power splitter','功率分配器',networks.splitter.model,[],
    'Typical A and B path losses include the power split, 20–500 MHz. The other output always sees 50 Ω.',
    '20–500 MHz。A、B 路徑的典型損耗均已包含功率分配，另一輸出埠視為接上 50 Ω。',networks.splitter.url,['in'],['a','b']),
  coupler:device('Directional coupler','方向耦合器','Ideal · 90°',[
    P('coupling','Coupling','耦合度','dB',3.01,60,.01,10)],
    'A is through. B lags A by 90°. At 10 dB, B receives 10% of the power and A receives 90%. Set 3.01 dB for equal power. Ideal lossless model with 50 Ω on the isolated and unmeasured ports.',
    'A 為直通埠，B 為耦合埠，相位落後 A 90°。耦合度為 10 dB 時，B 分得 10% 功率，A 分得 90%。設為 3.01 dB 可等分功率。理想無損模型，隔離埠與未量測埠均接 50 Ω。',
    'https://eng.libretexts.org/Bookshelves/Electrical_Engineering/Electronics/Microwave_and_RF_Design_III_-_Networks_%28Steer%29/02%3A_Chapter_2/2.9%3A_Scattering_Parameters_and_Coupled_Lines',['in'],['a','b']),
  line:device('Transmission line','傳輸線','Lossless line',[
    P('length','Length','長度','mm',0,1000,.1,50),P('z0','Impedance','特性阻抗','Ω',5,300,.1,50)],
    'Lossless, 200 mm/ns. Connect a load at OUT to transform its impedance. A matched instrument terminates the line in 50 Ω.',
    '無損線，波速 200 mm/ns。OUT 接負載即可變換阻抗。匹配儀器的終端阻抗為 50 Ω。',microwave.line.url),
  load:device('Complex load','複數負載','R + jX',[
    P('r','Resistance','電阻','Ω',0,1000,.1,100),P('x','Reactance at 1 GHz','1 GHz 電抗','Ω',-500,500,.1,0)],
    'Series resistance and reactance. Positive X models an inductor and negative X a capacitor. X is specified at 1 GHz.',
    '串聯電阻與電抗。正電抗代表電感，負電抗代表電容。電抗以 1 GHz 的值指定。',microwave.load.url,...inputOnly),
  antenna:device('Dipole antenna','偶極天線','Thin dipole',adapt(microwave.antenna,{length:'全長',diameter:'導線直徑'}),
    'Center-fed thin wire in free space, 1800–3000 MHz. Induced-EMF approximation. Omits the feed and wire loss.',
    '1800–3000 MHz，採自由空間中心饋電細線的感應電動勢近似。未計入饋線與導線損耗。',microwave.antenna.url,...inputOnly),
  resonator:device('LC resonator','LC 諧振器','Series RLC',[
    wide('f0','Resonance','諧振頻率',2400),P('q','Loaded Q','負載 Q 值','',1,200,1,20),
    P('loss','Peak loss','峰值損耗','dB',0,30,.1,1)],
    'Series RLC between 50 Ω ports. Q includes both terminations. No parasitics.',
    '兩個 50 Ω 埠之間的串聯 RLC。Q 值已包含兩端負載，不含寄生效應。',microwave.resonator.url),
  mixer:device('Mixer','混頻器','Ideal · RF × LO',[
    freq('lo','Internal LO','內部本振',130),P('loss','Loss per product','每個產物損耗','dB',3.1,40,.1,6)],
    'An external single tone overrides the internal LO. Only its frequency is used. Each input tone creates a sum and a difference tone. No leakage or higher orders.',
    '外接單音會取代內部本振，僅取其頻率。各輸入音產生和頻及差頻，不含洩漏或高階產物。',null,['in','lo'],['out']),
  cable:device('Coaxial cable','同軸電纜','LMR-240',[P('meters','Length','長度','m',0,100,.1,10)],
    '30–8000 MHz. Typical attenuation at 25 °C, 3.97 ns/m delay. Assume matched connectors.',
    '30–8000 MHz。採 25 °C 典型衰減，延遲每米 3.97 ns，假設接頭匹配。',
    'https://timesmicrowave.com/wp-content/uploads/2022/06/lmr-240-datasheet.pdf#page=2'),
  gain:device('Variable amplifier','可調放大器','Ideal gain',[P('gain','Gain','增益','dB',0,60,.1,20)],
    'Ideal matched, unilateral linear gain with zero phase shift. No saturation or added noise.',
    '理想匹配單向線性放大，零相移，無飽和及附加雜訊。'),
  loss:device('Variable attenuator','可調衰減器','Ideal pad',[P('loss','Loss','損耗','dB',0,100,.1,10)],
    'Ideal matched reciprocal attenuator with zero phase shift.','理想匹配雙向衰減器，零相移。'),
  lpf:device('Tunable low-pass','可調低通','Butterworth LP',[cutoff(),order(4)],butter,butterZh,butterRef),
  hpf:device('Tunable high-pass','可調高通','Butterworth HP',[cutoff(),order(4)],butter,butterZh,butterRef),
  bpf:device('Tunable band-pass','可調帶通','Butterworth BP',[
    wide('center','Center','中心頻率',450),P('width','3 dB width','3 dB 頻寬','MHz',.001,110000,.001,100),order(3)],
    'Matched Butterworth band-pass. The center is the geometric mean of the two half-power frequencies. Filter order is twice the prototype order.',
    '匹配的巴特沃斯帶通。中心頻率為兩個半功率頻率的幾何平均值。實際階數為原型階數的兩倍。',butterRef),
  custom:device('Imported two-port','匯入雙埠','Touchstone S2P',[],
    '50 Ω. Interpolate S₂₁ and S₁₁ magnitudes in dB, S₂₁ phase along the shorter arc. No extrapolation, reverse transmission or output mismatch.',
    '50 Ω。以 dB 內插 S₂₁ 和 S₁₁ 大小，相位沿最短弧內插。無外推，未計入反向傳輸和輸出失配。')
}
export const defaults = type => Object.fromEntries(equipment[type].params.map(p => [p.key,p.value]))

const { PI, log10, hypot, atan2, cos, sin, sqrt, abs, max, min } = Math
const finite = Number.isFinite
const rad = PI / 180
const wrap = a => (a % 360 + 540) % 360 - 180
const fmt = (x,n=2) => !finite(x) ? '—' : (abs(x) < .5*10**(-n) ? 0 : x).toFixed(n).replace('-','−')
const dBm = x => fmt(x) + ' dBm'
const MHz = f => Number(f.toFixed(6)) + ' MHz'
const lin = dB => 10**(dB/10)
const db = p => 10 * log10(p)
const sumDB = values => {
  const highest = max(...values)
  return highest + db(values.reduce((acc,x) => acc + lin(x-highest),0))
}
const total = tones => sumDB(tones.map(t=>t.power))
const levelsOf = tones => tones.length ? dBm(total(tones)) : null
const isTerminal = n => ['load','antenna'].includes(n.type)
const named = n => equipment[n.type].model
const fail = (en,zh) => { throw {en,zh} }
const warn = (o,en,zh) => {
  if (!o.warnings.includes(en)) {o.warnings.push(en);o.warningsZh.push(zh)}
}
const read = (o,label,zh,value) => o.readings.push({label,zh,value})
const ranges = {filter:[10,1800],amp:[1,500],pad:[10,6000],splitter:[20,500],cable:[30,8000],antenna:[1800,3000]}
const integral = new Set(['second','order','extra'])

function graph(c,receiverId,o) {
  if (!Array.isArray(c?.nodes) || !Array.isArray(c?.wires))
    fail('Invalid bench data.','實驗桌資料格式有誤。')
  const nodes = new Map(), inputs = new Map(), outputs = new Map()
  for (const n of c.nodes) {
    if (!n?.id || typeof n.id !== 'string' || n.id.includes(':') || nodes.has(n.id) || !Object.hasOwn(equipment,n.type))
      fail('Unknown or duplicate instrument.','儀器類型不明或編號重複。')
    nodes.set(n.id,{...n,params:{...defaults(n.type),...n.params}})
  }
  const receiver = nodes.get(receiverId)
  if (!receiver || !receivers.includes(receiver.type))
    fail('Select an analyzer, meter, load or antenna to measure.','請選擇分析儀、功率計、負載或天線進行量測。')
  for (const w of c.wires) {
    const [a,out,aRest] = String(w?.from).split(':')
    const [b,input,bRest] = String(w?.to).split(':')
    if (aRest !== undefined || bRest !== undefined ||
        !equipment[nodes.get(a)?.type]?.outputs.includes(out) ||
        !equipment[nodes.get(b)?.type]?.inputs.includes(input))
      fail('Connect an output to an input on a device on this bench.','請將實驗桌上元件的輸出連接至輸入。')
    if (inputs.has(w.to) || outputs.has(w.from))
      fail('One cable per port. Use a splitter to branch a signal.','每個埠只能接一條線，分接訊號請使用功率分配器。')
    inputs.set(w.to,{node:nodes.get(a),port:out})
    outputs.set(w.from,nodes.get(b))
  }
  const checked = new Set()
  function check(n) {
    if (checked.has(n.id)) return
    checked.add(n.id)
    for (const p of equipment[n.type].params) {
      const v=n.params[p.key]
      if (!finite(v) || v < p.min || v > p.max || (integral.has(p.key) && !Number.isInteger(v)))
        fail(named(n)+' · Check '+p.label+'.',named(n)+' · 請檢查'+p.zh+'。')
    }
    if (n.type==='custom') {
      if (!Array.isArray(n.samples) || n.samples.length < 2 ||
          !n.samples.every((s,i) => s && [s.f,s.s21,s.s11,s.phase].every(finite) && s.f>=0 && (!i || s.f>n.samples[i-1].f)))
        fail('Import a valid 50 Ω S2P file with increasing frequencies.','請匯入頻率遞增的有效 50 Ω S2P 檔。')
    }
  }
  function walk(end,port='in',ancestors=new Set()) {
    const entry = inputs.get(end.id + ':' + port)
    if (!entry) fail(named(end)+' · Connect '+port.toUpperCase()+' to a source or an upstream output.',
      named(end)+' · 請將 '+port.toUpperCase()+' 接至訊號源或前級輸出。')
    const n=entry.node
    check(n)
    if (n.type==='vna' || n.type==='source') return [entry]
    if (ancestors.has(n.id)) fail('A feedback loop has no unique forward path. Disconnect one cable.','回授環路無法唯一決定正向路徑。請斷開其中一條連線。')
    const seen = new Set(ancestors).add(n.id)
    const path=walk(n,'in',seen)
    const lo = n.type==='mixer' && inputs.has(n.id+':lo') ? walk(n,'lo',seen) : null
    if (n.type==='splitter' && (!outputs.has(n.id+':a') || !outputs.has(n.id+':b')))
      warn(o,'The unused splitter port has an automatic 50 Ω termination.','分配器未使用的埠自動接上 50 Ω 終端。')
    if (n.type==='coupler' && (!outputs.has(n.id+':a') || !outputs.has(n.id+':b')))
      warn(o,'The unused coupler output has an automatic 50 Ω termination.','耦合器未使用的輸出埠自動接上 50 Ω 終端。')
    path.push({...entry,lo})
    return path
  }
  check(receiver)
  let end=receiver
  if (receiver.type==='vna') {
    if (receiver.params.stop <= receiver.params.start)
      fail('Sweep stop must exceed sweep start.','掃描終止頻率須高於起始頻率。')
    if (!inputs.has(receiver.id+':in')) {
      const visited = new Set()
      while (!isTerminal(end)) {
        if (visited.has(end.id) || end.type==='splitter' || !outputs.has(end.id+':out'))
          fail('Return the path to VNA IN, or connect VNA OUT to a load or antenna.','請將路徑接回 VNA IN，或將 VNA OUT 接到負載或天線。')
        visited.add(end.id)
        end=outputs.get(end.id+':out')
      }
      check(end)
    }
  }
  const route=walk(end)
  if (receiver.type==='vna' && route[0].node.id!==receiver.id)
    fail('Return the signal from this VNA’s OUT to its own IN. Use the spectrum analyzer for an independent source.',
      '請從此網路分析儀的 OUT 接回本機 IN。獨立訊號源請改用頻譜分析儀。')
  if (receiver.type==='vna' && route.some(e=>e.node.type==='mixer'))
    fail('This VNA measures the same frequency at both ports. Use a spectrum analyzer for mixer products.',
      '此網路分析儀僅量測同頻訊號。混頻器產物請使用頻譜分析儀。')
  const ids = new Set()
  function collect(path) {
    for (const e of path) {
      if (e.lo) collect(e.lo)
      ids.add(e.node.id)
    }
  }
  collect(route); ids.add(end.id);o.path=[...ids]
  return {route,receiver,end}
}

// Frequency-dependent matched two-port measurements. Fields with unavailable
// phase stay null. The Touchstone phase is interpolated over the shortest arc.
function imported(rows,f) {
  let i=0,j=rows.length-1
  if (f<rows[0].f || f>rows[j].f) return null
  while (j-i>1) {
    const m=(i+j)>>1
    if (rows[m].f<=f) i=m
    else j=m
  }
  const a=rows[i],b=rows[j],t=(f-a.f)/(b.f-a.f)
  return {s21:a.s21+t*(b.s21-a.s21),s11:a.s11+t*(b.s11-a.s11),phase:wrap(a.phase+t*wrap(b.phase-a.phase))}
}

function butterworth(type,f,p) {
  // Analog prototype H(jΩ): poles at -sin θ + j cos θ. BP maps to
  // Ω=(f²−f₀²)/(B f), hence half-power edges differ by exactly B.
  const u=type==='lpf'? f/p.cutoff : type==='hpf'? -p.cutoff/f : (f-p.center)*(1+p.center/f)/p.width
  let phase=0
  for (let k=0;k<p.order;k++) {
    const theta=PI*(2*k+1)/(2*p.order)
    phase-=atan2(u-cos(theta),sin(theta))
  }
  const exponent=2*p.order*log10(abs(u))
  return {s21:exponent>30?-10*exponent:-db(1+10**exponent),phase:wrap(phase/rad)}
}

function transfer(entry,f,power) {
  const {node:n,port}=entry, {type,params:p}=n
  if (type in networks) {
    const r=networks[type].calc(f,power,type==='splitter'?{port:port==='b'?2:1}:p)
    return r.valid ? r : null
  }
  if (type==='custom') return imported(n.samples,f)
  if (type==='coupler') {
    // Lossless quadrature model. The 3.01 dB control endpoint denotes
    // exactly −10 log10(1/2), avoiding rounding above 50% on port B.
    const fraction=min(.5,lin(-p.coupling))
    return port==='b' ? {s21:db(fraction),phase:-90} : {s21:db(1-fraction),phase:0}
  }
  if (type==='line') return microwave.line.calc(f,power,{...p,load:50})
  if (type==='resonator') return microwave.resonator.calc(f,power,p)
  if (type==='gain') return {s21:p.gain,phase:0}
  if (type==='loss') return {s21:-p.loss,phase:0}
  if (type==='cable') {
    if (f<30 || f>8000) return null
    return {s21:-(.242080*sqrt(f)+.00033*f)*p.meters/30.48,phase:wrap(-.36*f*3.97*p.meters)}
  }
  return butterworth(type,f,p)
}

const analytic = new Set(['line','resonator','loss','cable','lpf','hpf','bpf','coupler'])
const mag = a => hypot(a[0],a[1])
const arg = a => atan2(a[1],a[0])/rad
const product = ([a,b],[c,d]) => [a*c-b*d,a*d+b*c]
const quotient = ([a,b],[c,d]) => [(a*c+b*d)/(c*c+d*d),(b*c-a*d)/(c*c+d*d)]

// Terminate reciprocal symmetric networks from the right. If g is the
// next input reflection, t=S21 and r=S11=S22, then b2/a1=t/(1−r g)
// and Γin=r+t²g/(1−r g). This retains repeated reflections, including
// quarter-wave matching and multiple sections of unlike impedances.
function cascade(stages,f,terminal) {
  let g=terminal ? [terminal.re,terminal.im] : [0,0]
  const gains = Array(stages.length)
  let phase=0
  for (let i=stages.length-1;i>=0;i--) {
    const stage=transfer(stages[i],f,0)
    if (!stage) return null
    const r=[stage.re??0,stage.im??0], a=10**(stage.s21/20)
    const t=[a*cos(stage.phase*rad),a*sin(stage.phase*rad)]
    const rg=product(r,g),den=[1-rg[0],-rg[1]]
    if (mag(den)<1e-14) return null
    const correction=quotient(product(product(t,t),g),den)
    g=[r[0]+correction[0],r[1]+correction[1]]
    gains[i]=stage.s21-20*log10(mag(den))
    phase=wrap(phase+stage.phase-arg(den))
  }
  const rho=min(1,mag(g))
  return {gains,phase,s11:20*log10(max(rho,1e-8)),angle:rho<1e-9?null:arg(g),
    vswr:rho>1-1e-12?Infinity:(1+rho)/(1-rho),gamma:g}
}

function invalidStage(o,n,power) {
  const spec=networks[n.type]
  if (spec && power>spec.maxPower) {
    warn(o,named(n)+' · Total drive exceeds '+dBm(spec.maxPower)+'. Lower the input level.',
      named(n)+' · 總輸入超過 '+dBm(spec.maxPower)+'，請降低輸入功率。')
    return
  }
  const [a,b] = n.type==='custom' ? [n.samples[0].f,n.samples.at(-1).f] : ranges[n.type] || []
  if (a!=null) warn(o,named(n)+' · Only '+a+'–'+b+' MHz is modeled. Other frequencies are omitted.',
    named(n)+' · 模型範圍僅涵蓋 '+a+'–'+b+' MHz，已略過其他頻率。')
}
function compression(o,r) {
  if (r.compression>=.1)
    warn(o,'Amplifier compression ≥ 0.1 dB. The indicated gain is the fundamental power ratio.',
      '放大器增益壓縮達 0.1 dB 以上，顯示的增益為基頻功率比。')
}
function matchedWarning(o) {
  warn(o,'Scalar cascade assumes matched 50 Ω interfaces. Interstage reflections are omitted.',
    '純量串接假設各級為 50 Ω 匹配，忽略級間反射。')
}
function pickup(n,f,power,o) {
  if (n.type==='antenna' && (f<1800 || f>3000)) {
    invalidStage(o,n,power)
    return null
  }
  return microwave[n.type].calc(f,power,n.params)
}
function impedance(r,x) {
  return fmt(r,1)+(x<-.05?' − j':' + j')+fmt(abs(x),1)+' Ω'
}
function reflectionReadings(o,r,local=true) {
  read(o,'S₁₁','S₁₁',fmt(r.s11)+' dB')
  read(o,'VSWR','駐波比',r.vswr===Infinity?'∞':fmt(r.vswr,3))
  if (local) read(o,'Load impedance','負載阻抗',impedance(r.zinR,r.zinX))
  else {
    const [a,b]=r.gamma, d=(1-a)**2+b*b
    read(o,'Input impedance','輸入阻抗',d<1e-20?'∞ Ω':impedance(50*(1-a*a-b*b)/d,100*b/d))
  }
}
function series(o,samples,key,label,zh,unit) {
  const points=samples.map(([x,r])=>({x,y:finite(r?.[key])?r[key]:null}))
  if (points.some(p=>p.y!==null)) o.series.push({key,label,zh,unit,points})
}

// Preserve insertion priority if two bins round to the same marker setting.
// Otherwise an arrow key can repeatedly select the same rounded frequency.
function ordered(grid) {
  const unique=new Map()
  for (const f of grid) {
    const key=f.toPrecision(11)
    if (!unique.has(key)) unique.set(key,f)
  }
  return [...unique.values()].sort((a,b)=>a-b)
}

// Keep native table frequencies, band edges, sharp resonances and the exact
// marker in addition to a uniform grid. Rendering large files is decimated
// but interpolation always uses every row of the original data.
function sweepGrid(start,stop,marker,stages,o) {
  const grid=new Set([start,stop,marker])
  const add=f=>{if(finite(f) && f>start && f<stop) grid.add(f)}
  let intervals=640
  for (const {node:n} of stages) {
    const p=n.params
    if (n.type==='custom') {
      const rows=n.samples.filter(s=>s.f>=start&&s.f<=stop)
      const stride=max(1,Math.ceil(rows.length/1600))
      for (let i=0;i<rows.length;i+=stride) add(rows[i].f)
      add(rows.at(-1)?.f)
      if (stride>1) warn(o,'Dense S2P trace reduced for display. Marker interpolation uses all samples.',
        '為便於顯示已精簡 S2P 曲線，標記內插仍使用所有樣本。')
    }
    if (networks[n.type]) networks[n.type].anchors.forEach(add)
    if (ranges[n.type]) ranges[n.type].forEach(add)
    if (p.cutoff) add(p.cutoff)
    if (n.type==='bpf' || n.type==='resonator') {
      const f=p.center??p.f0,bw=p.width??(p.f0/p.q)
      add(f);add(hypot(f,bw/2)-bw/2);add(hypot(f,bw/2)+bw/2)
      for(let k=-50;k<=50;k++) add(f+bw*k/20)
    }
    const delay=n.type==='cable'?3.97*p.meters:n.type==='line'?p.length/200:0
    intervals=max(intervals,Math.ceil((stop-start)*delay*.01))
  }
  if (intervals>4096) {
    warn(o,'The electrical delay is long for this span. Narrow the sweep for finer detail.',
      '相對目前掃描範圍，電氣延遲過長。縮小範圍可查看細節。')
    intervals=4096
  }
  for(let i=1;i<intervals;i++) add(start+(stop-start)*i/intervals)
  return ordered(grid)
}

function vna(o,route,receiver,end) {
  const {start,stop,freq,power}=receiver.params, f0=max(start,min(stop,freq))
  const reflection=isTerminal(end), stages=route.slice(1)
  const exact=stages.every(e=>analytic.has(e.node.type))
  if (reflection && !exact)
    fail('Full reverse-port data are needed for that reflection path. Connect the VNA directly, or use a line, cable, ideal attenuator or analytical filter.',
      '此反射路徑缺少完整反向埠資料。請將網路分析儀直接接到負載，或使用傳輸線、同軸線、理想衰減器或解析濾波器。')
  if (freq!==f0) warn(o,'Marker is outside the sweep. Readings use the nearer edge.',
    '標記超出掃描範圍，讀數採較近的邊界。')
  if (!exact && stages.length>1) matchedWarning(o)
  const grid=sweepGrid(start,stop,f0,reflection?[...stages,{node:end}]:stages,o)
  const sample=f=>{
    const marker=f===f0
    let level=power,phase=0,s11=null
    if (marker) o.levels[receiver.id]=dBm(power)
    if (exact) {
      const load=reflection ? pickup(end,f,power,o) : null
      if (reflection && !load) return null
      const net=cascade(stages,f,load)
      if (!net) {
        for (const {node} of stages) if (node.type==='cable') invalidStage(o,node,power)
        return null
      }
      for (let i=0;i<stages.length;i++) {
        level+=net.gains[i]
        if (marker) o.levels[stages[i].node.id]=dBm(level)
      }
      if (reflection) {
        if (marker) o.levels[end.id]=dBm(level)
        return {...net,phase:net.angle,level,absorbed:load.reflected>=1?null:level+db(1-load.reflected)}
      }
      phase=net.phase
      if (stages.some(e=>['line','resonator'].includes(e.node.type))) s11=net.s11
    } else {
      for (const entry of stages) {
        const r=transfer(entry,f,level)
        if (!r) {invalidStage(o,entry.node,level);return null}
        compression(o,r)
        if (stages.length===1) s11=r.s11
        phase=phase==null || r.phase==null ? null : wrap(phase+r.phase)
        level+=r.s21
        if (marker) o.levels[entry.node.id]=dBm(level)
      }
    }
    return {s21:level-power,s11,phase,level}
  }
  const samples=grid.map(f=>[f,sample(f)])
  if (!reflection) series(o,samples,'s21','S₂₁','S₂₁','dB')
  series(o,samples,'s11','S₁₁','S₁₁','dB')
  series(o,samples,'phase',reflection?'S₁₁ phase':'S₂₁ phase',reflection?'S₁₁ 相位':'S₂₁ 相位','°')
  if (!o.series.length) fail('No valid sweep samples. Check frequency limits and input power.',
    '無有效掃描點，請檢查頻率範圍及輸入功率。')
  const at=samples.find(([f])=>f===f0)?.[1]
  read(o,'Marker','標記',MHz(f0))
  if (!at) {
    warn(o,'Marker outside valid data. Move it onto the visible trace.','標記處無有效資料。請移至可見曲線。')
    return
  }
  o.tones=[{f:f0,power:at.level}]
  if (reflection) {
    reflectionReadings(o,at,false)
    if (at.absorbed!=null) read(o,'Accepted power','吸收功率',dBm(at.absorbed))
  } else {
    o.levels[receiver.id]=dBm(at.level)
    read(o,'S₂₁','S₂₁',fmt(at.s21)+' dB')
    read(o,'Received','接收功率',dBm(at.level))
    if (at.s11!=null) read(o,'S₁₁','S₁₁',fmt(at.s11)+' dB')
    if (at.phase!=null) read(o,'S₂₁ phase','S₂₁ 相位',fmt(at.phase,1)+'°')
  }
}

// Coincident spectral components are combined incoherently. Phase-locked
// cancellation and intermodulation are deliberately outside this solver.
function mergeTones(tones,o) {
  const merged=[]
  for (const tone of tones.sort((a,b)=>a.f-b.f)) {
    const prev=merged.at(-1)
    if (prev && abs(prev.f-tone.f)<1e-9) {
      prev.power=sumDB([prev.power,tone.power])
      warn(o,'Coincident tones are summed as uncorrelated powers.','同頻訊號以不相關功率相加。')
    } else merged.push(tone)
  }
  if (merged.length>128) fail('More than 128 distinct tones. Use fewer mixer stages.',
    '目前超過 128 個不同頻率，請減少混頻級數。')
  return merged
}
function forward(route,o,end=null) {
  const source=route[0].node,p=source.params
  let tones=[{f:p.freq,power:p.power}]
  if (source.type==='source' && p.second===1)
    tones.push({f:p.freq+p.offset,power:p.power+p.delta})
  if (source.type==='vna') warn(o,'The VNA drives this path at its marker frequency.',
    '網路分析儀以標記頻率驅動此路徑。')
  o.levels[source.id]=levelsOf(tones)
  const stages=route.slice(1), terminal=end && isTerminal(end)
  if (stages.every(e=>analytic.has(e.node.type))) {
    // A complete analytical chain supports an exact transformed termination.
    const all=stages.map(()=>[])
    const valid=[]
    for(const tone of tones) {
      const load=terminal?pickup(end,tone.f,tone.power,o):null
      if (terminal && !load) continue
      const net=cascade(stages,tone.f,load)
      if (!net) {
        for (const {node} of stages) if(node.type==='cable') invalidStage(o,node,tone.power)
        continue
      }
      let level=tone.power
      net.gains.forEach((g,i)=>{level+=g;all[i].push({f:tone.f,power:level})})
      valid.push({f:tone.f,power:level})
    }
    all.forEach((a,i)=>{if(a.length) o.levels[stages[i].node.id]=levelsOf(a)})
    return valid
  }
  if (terminal || (stages.length>1 && stages.some(e=>e.node.type!=='mixer'))) matchedWarning(o)
  for (const entry of stages) {
    if (!tones.length) break
    const n=entry.node,params=n.params
    if (n.type==='mixer') {
      let lo=params.lo
      if (entry.lo) {
        const ref=forward(entry.lo,o)
        if (ref.length!==1) fail('External LO needs exactly one valid tone.','外部本振需要一個有效單音。')
        lo=ref[0].f
        warn(o,'External LO sets the frequency. LO drive level and leakage are omitted.',
          '外部本振決定混頻頻率。未模擬本振功率和洩漏。')
      }
      const products=[]
      for (const {f,power} of tones) {
        for (const x of [abs(f-lo),f+lo]) {
          if (x<1e-9) warn(o,'The DC mixer product is omitted.','已略過混頻器的直流產物。')
          else products.push({f:x,power:power-params.loss})
        }
      }
      tones=mergeTones(products,o)
    } else {
      const power=total(tones)
      if (n.type==='amp' && tones.length>1)
        warn(o,'Multi-tone gain compression uses total drive. No intermodulation products are generated.',
          '多音增益壓縮採用總輸入功率，不產生互調產物。')
      const next=[]
      for (const tone of tones) {
        const r=transfer(entry,tone.f,power)
        if (!r) {invalidStage(o,n,power);continue}
        compression(o,r)
        next.push({f:tone.f,power:tone.power+r.s21})
      }
      tones=next
    }
    if (tones.length) o.levels[n.id]=levelsOf(tones)
  }
  if (terminal) tones=tones.filter(t=>pickup(end,t.f,t.power,o))
  return tones
}

function spectrum(o,receiver,tones) {
  const {center,span,rbw}=receiver.params
  const start=max(0,center-span/2),stop=center+span/2
  const bandwidthHz=rbw*1e6*sqrt(PI/(4*Math.LN2))
  const floor=db(1.380649e-23*290*bandwidthHz*1e3)+18
  const xs=new Set([start,stop,center])
  for(let i=1;i<640;i++) xs.add(start+(stop-start)*i/640)
  // Sample the filter skirts even when RBW is far smaller than the span.
  for (const {f} of tones) for(let k=-48;k<=48;k++) {
    const x=f+k*rbw/12
    if (x>=start && x<=stop) xs.add(x)
  }
  if (tones.every(t=>t.f<start || t.f>stop))
    warn(o,'No tone center in view. Retune the analyzer or increase the span.',
      '掃描範圍內沒有訊號中心，請調整中心頻率或增加範圍。')
  const factor=40*log10(2)
  let peak={y:-Infinity}
  const points=ordered(xs).map(x=>{
    const y=sumDB([floor,...tones.map(t=>t.power-factor*((x-t.f)/rbw)**2)])
    if (y>peak.y) peak={x,y}
    return {x,y}
  })
  o.series.push({key:'spectrum',label:'Spectrum',zh:'頻譜',unit:'dBm',points})
  read(o,'Peak frequency','峰值頻率',peak.y-floor<1e-5?'—':MHz(peak.x))
  read(o,'Peak level','峰值功率',dBm(peak.y))
  read(o,'Noise floor','雜訊底',dBm(floor))
  read(o,'Total input','總輸入',dBm(total(tones)))
}

function terminalResponse(o,receiver,tones) {
  const first=tones[0]
  const r=pickup(receiver,first.f,first.power,o)
  read(o,'First tone','第一音',MHz(first.f))
  reflectionReadings(o,r)
  read(o,receiver.type==='antenna'?'Radiated':'Accepted',receiver.type==='antenna'?'輻射功率':'吸收功率',
    r.reflected>=1?'0 mW':dBm(first.power+db(1-r.reflected)))
  if (receiver.type==='antenna') read(o,'Realized gain','實現增益',fmt(r.realizedGainDBi)+' dBi')
  if (tones.length>1) warn(o,'Load readings use the lowest frequency present.','負載讀數採用最低頻率。')
  // A load selected as the receiver refers to its own connector. Only a
  // VNA measurement refers to the input of the entire matching network.
  const [start,stop]=receiver.type==='antenna'?[1800,3000]:[max(.000001,first.f*.1),first.f*2]
  const samples=sweepGrid(start,stop,first.f,[],o).map(f=>[f,pickup(receiver,f,first.power,o)])
  series(o,samples,'s11','Load S₁₁','負載 S₁₁','dB')
  series(o,samples,'phase','S₁₁ phase','S₁₁ 相位','°')
}

function measure(o,circuit,receiverId) {
  const {route,receiver,end}=graph(circuit,receiverId,o)
  if (receiver.type==='vna') return vna(o,route,receiver,end)
  const tones=forward(route,o,end).sort((a,b)=>a.f-b.f)
  if (!tones.length)
    fail('No valid tones reach this receiver. Check the source and the device limits.',
      '沒有有效訊號到達接收器。請檢查訊號源及各元件的限制。')
  o.tones=tones
  o.levels[receiver.id]=levelsOf(tones)
  if (receiver.type==='sa') return spectrum(o,receiver,tones)
  if (isTerminal(receiver)) return terminalResponse(o,receiver,tones)
  const power=total(tones),mw=lin(power)
  const strongest=tones.reduce((a,t)=>t.power>a.power?t:a)
  read(o,'Total power','總功率',dBm(power))
  read(o,'Linear power','線性功率',mw>0 && finite(mw)?Number(mw.toPrecision(5))+' mW':'—')
  read(o,'Strongest tone','最強訊號',MHz(strongest.f))
  read(o,'Tone count','訊號數量',String(tones.length))
}

// Errors describe editable circuit states, e.g. open leads during rewiring.
// Missing sweep data uses null, never a fictitious value at the edge of a table.
export function analyze(circuit,receiverId=circuit?.receiver) {
  const o={error:null,errorZh:null,warnings:[],warningsZh:[],readings:[],series:[],
    levels:Object.create(null),path:[],tones:[]}
  try {measure(o,circuit,receiverId)}
  catch (e) {
    o.error=e?.en??'Check the circuit and component values.'
    o.errorZh=e?.zh??'請檢查電路連線及元件參數。'
  }
  return o
}
