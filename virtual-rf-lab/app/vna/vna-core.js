/* Offline Keysight E5063A reference workflow. DUT physics remains the Python table.
 * SPEC budgets use 5991-3615EN pp. 13–15; stochastic mapping and the coupled
 * error box are original teaching models, not vendor DSP or warranted accuracy.
 */
(function(root) {
  "use strict";
  const names = ["s11", "s21", "s12", "s22"];
  const magnitude = c => Math.hypot(c[0], c[1]);
  const phase = c => Math.atan2(c[1], c[0]) * 180 / Math.PI;
  const db = c => magnitude(c) === 0 ? null : 20 * Math.log10(magnitude(c));
  function reflection(c, z0 = 50) {
    const [r, x] = c, den = (1-r)**2 + x*x, m = magnitude(c);
    return {r: den === 0 ? null : z0*(1-r*r-x*x)/den,
      x: den === 0 ? null : z0*2*x/den,
      rl: m === 0 ? null : -20*Math.log10(m), vswr: m < 1 ? (1+m)/(1-m) : null};
  }
  function settings(raw) {
    const profile = raw.profile;
    if (!["balanced","high_gain"].includes(profile)) throw Error("請選擇教學放大器 A 或 B。");
    const start = Number(raw.start), stop = Number(raw.stop), step = Number(raw.step);
    const a = Math.round(start*1000), b = Math.round(stop*1000);
    if (![start,stop,step].every(Number.isFinite) || start < 1 || stop > 3 || start >= stop || Math.abs(a-start*1000)>1e-7 || Math.abs(b-stop*1000)>1e-7) throw Error("請使用 1–3 GHz 的範圍，Start 小於 Stop，最多三位小數。");
    if (![1,2,5,10,20].includes(step) || (b-a)%step!==0) throw Error("Stop − Start 必須是所選步距的整數倍。");
    return {profile,start:a/1000,stop:b/1000,step};
  }
  function select(dataset, raw) {
    const setup = settings(raw), frequencies=[], s={s11:[],s21:[],s12:[],s22:[]};
    for(let mhz=Math.round(setup.start*1000);mhz<=Math.round(setup.stop*1000);mhz+=setup.step) {
      const i = mhz-dataset.start_mhz;
      frequencies.push(mhz*1e6);
      for(const name of names) s[name].push(dataset.profiles[setup.profile][name][i].slice());
    }
    return {settings:setup,frequencies,s};
  }
  const instrument = Object.freeze({model:"E5063A",option:"265",software:"ENA",minHz:100000,maxHz:6.5e9,frequencyStepHz:1,minPoints:2,maxPoints:10001,minPowerDbm:-20,maxPowerDbm:0,powerStepDb:0.05,maxAverage:999,maxNormalInputDbm:6,damageInputDbm:26});
  const ifbwValues = Object.freeze([10,15,20,30,40,50,70,100,150,200,300,400,500,700,1000,1500,2000,3000,4000,5000,7000,10000,15000,20000,30000,40000,50000,70000,100000,150000,200000,300000]);
  const C = {
    add:(a,b)=>[a[0]+b[0],a[1]+b[1]], sub:(a,b)=>[a[0]-b[0],a[1]-b[1]],
    mul:(a,b)=>[a[0]*b[0]-a[1]*b[1],a[0]*b[1]+a[1]*b[0]],
    scale:(a,b)=>[a[0]*b,a[1]*b],
    div:(a,b)=>{const d=b[0]*b[0]+b[1]*b[1];if(d<1e-28)throw Error("複數解接近奇異點，無法完成校正。");return [(a[0]*b[0]+a[1]*b[1])/d,(a[1]*b[0]-a[0]*b[1])/d];}
  };
  const zero=()=>[0,0], one=()=>[1,0];
  const finiteNumber=(value,label)=>{if(!["number","string"].includes(typeof value) || String(value).trim()==="" || !Number.isFinite(Number(value)))throw Error(`${label} 必須是有限數值。`);return Number(value);};
  function normalize(raw={}) {
    const profile=raw.profile??"balanced";
    if(!["balanced","high_gain"].includes(profile))throw Error("請選擇教學放大器 A 或 B。");
    let startHz=finiteNumber(raw.startHz??(raw.start===undefined?1e9:Number(raw.start)*1e9),"Start");
    let stopHz=finiteNumber(raw.stopHz??(raw.stop===undefined?3e9:Number(raw.stop)*1e9),"Stop");
    if(startHz<instrument.minHz || stopHz>instrument.maxHz || startHz>=stopHz)throw Error("E5063A Option 265 頻率範圍為 100 kHz–6.5 GHz，Start 須小於 Stop。");
    if(Math.abs(startHz-Math.round(startHz))>1e-5 || Math.abs(stopHz-Math.round(stopHz))>1e-5)throw Error("E5063A 的頻率設定解析度為 1 Hz。");
    startHz=Math.round(startHz);stopHz=Math.round(stopHz);
    if(startHz<1e9 || stopHz>3e9)throw Error("E5063A 支援 100 kHz–6.5 GHz；目前教學放大器模型只在 1–3 GHz 有效，不能外推。");
    const points=finiteNumber(raw.points??(raw.step===undefined?201:Math.round((stopHz-startHz)/(Number(raw.step)*1e6))+1),"Points");
    if(!Number.isInteger(points) || points<2 || points>instrument.maxPoints)throw Error("此 E5063A 配置的 Points 必須為 2–10001 的整數。");
    const powerDbm=finiteNumber(raw.powerDbm??-20,"Power");
    if(powerDbm < -20 || powerDbm > 0 || Math.abs(powerDbm/.05-Math.round(powerDbm/.05))>1e-7)throw Error("Source power 在 1–3 GHz 為 −20 至 0 dBm，步進 0.05 dB。");
    const ifbwHz=finiteNumber(raw.ifbwHz??1000,"IFBW");
    if(!ifbwValues.some(v=>Math.abs(v-ifbwHz)<1e-8))throw Error("請使用 E5063A 的離散 IFBW 設定值（10 Hz–300 kHz）。");
    const averageCount=finiteNumber(raw.averageCount??16,"Average count");
    if(!Number.isInteger(averageCount)||averageCount<1||averageCount>999)throw Error("Average count 必須為 1–999 的整數。");
    if(raw.averageEnabled!==undefined && typeof raw.averageEnabled!=="boolean")throw Error("Average enable 必須為 true 或 false。");
    const receiverMode=raw.receiverMode??"realistic";
    if(!["realistic","ideal"].includes(receiverMode))throw Error("Receiver mode 須為 realistic 或 ideal。");
    // Missing fields identify historical sessions, whose receiver stays unchanged.
    const realismModel=raw.realismModel??"LEGACY",specProfile=raw.specProfile??"TYPICAL";
    if(!["LEGACY","SPEC"].includes(realismModel))throw Error("Realism model 須為 LEGACY 或 SPEC。");
    if(!["TYPICAL","SPEC"].includes(specProfile))throw Error("Trace-noise profile 須為 TYPICAL 或 SPEC。");
    const temperatureC=finiteNumber(raw.temperatureC??23,"Temperature"),warmupMinutes=finiteNumber(raw.warmupMinutes??90,"Warm-up"),realizationSeed=finiteNumber(raw.realizationSeed??1,"Unit seed");
    if(temperatureC<5||temperatureC>40)throw Error("E5063A 操作溫度範圍為 5–40°C。");
    if(warmupMinutes<0||warmupMinutes>240)throw Error("Warm-up 須為 0–240 分鐘。");
    if(!Number.isInteger(realizationSeed)||realizationSeed<0||realizationSeed>4294967295)throw Error("Unit seed 須為 0–4294967295 的整數。");
    return {profile,startHz,stopHz,points,powerDbm,ifbwHz,averageEnabled:raw.averageEnabled??false,averageCount,receiverMode,realismModel,specProfile,temperatureC,warmupMinutes,realizationSeed};
  }
  const frequenciesFor=setup=>Array.from({length:setup.points},(_,i)=>i===setup.points-1?setup.stopHz:setup.startHz+(setup.stopHz-setup.startHz)*i/(setup.points-1));
  const emptyParameters=()=>Object.fromEntries(names.map(n=>[n,[]]));
  function interpolatePair(a,b,t) {return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];}
  function sampleDut(dataset,profile,frequencyHz) {
    const offset=(frequencyHz/1e6-dataset.start_mhz)/dataset.step_mhz;
    if(offset < -1e-8 || offset>dataset.points-1+1e-8)throw Error("頻率超出 Python DUT 資料範圍。");
    const low=Math.max(0,Math.min(dataset.points-1,Math.floor(offset))),high=Math.min(low+1,dataset.points-1),t=Math.max(0,Math.min(1,offset-low));
    return Object.fromEntries(names.map(n=>[n,interpolatePair(dataset.profiles[profile][n][low],dataset.profiles[profile][n][high],t)]));
  }
  function matrix(s){return [s.s11,s.s12,s.s21,s.s22];}
  function fromMatrix(a){return {s11:a[0],s21:a[2],s12:a[1],s22:a[3]};}
  function multiply(a,b){return [C.add(C.mul(a[0],b[0]),C.mul(a[1],b[2])),C.add(C.mul(a[0],b[1]),C.mul(a[1],b[3])),C.add(C.mul(a[2],b[0]),C.mul(a[3],b[2])),C.add(C.mul(a[2],b[1]),C.mul(a[3],b[3]))];}
  function inverse(a){const d=C.sub(C.mul(a[0],a[3]),C.mul(a[1],a[2]));return [C.div(a[3],d),C.div(C.scale(a[1],-1),d),C.div(C.scale(a[2],-1),d),C.div(a[0],d)];}
  /* Eight complex terms; no switch terms or transmission leakage. */
  function syntheticTerms(f) {
    const u=(f-2e9)/1e9, polar=(r,p)=>[r*Math.cos(p),r*Math.sin(p)];
    return {d1:polar(.009,.4+.45*u),d2:polar(.007,-.6+.3*u),q1:polar(.07,.5+.3*u),q2:polar(.06,-.8+.25*u),
      k11:polar(.94-.01*u,.07+.09*u),k22:polar(.96+.008*u,-.06+.07*u),k21:polar(.97-.008*u,.12+.10*u),k12:polar(.95+.006*u,-.10+.08*u)};
  }
  function lcg(seed){let state=Number(seed)>>>0;return ()=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return (state+.5)/4294967296;};}
  function receiverBudget(raw) {
    const setup=normalize(raw),effectiveNoiseFloorDbm=-127+10*Math.log10(setup.ifbwHz),additiveComplexRmsS=10**((effectiveNoiseFloorDbm-setup.powerDbm)/20);
    const referenceRms=10**((-127+10*Math.log10(70000))/20),addMag=20/Math.LN10*referenceRms/Math.SQRT2,addPhase=180/Math.PI*referenceRms/Math.SQRT2;
    const random=lcg(setup.realizationSeed),trace={};
    for(const name of names){
      const reflection=name==="s11"||name==="s22",typical=setup.specProfile==="TYPICAL";
      const traceAmplitudeRmsDb=reflection?(typical?.003:.009):(typical?.002:.005),tracePhaseRmsDeg=reflection?(typical?.020:.060):(typical?.015:.035);
      trace[name]={traceAmplitudeRmsDb,tracePhaseRmsDeg,multiplicativeAmplitudeRmsDb:Math.sqrt(Math.max(0,traceAmplitudeRmsDb**2-addMag**2)),multiplicativePhaseRmsDeg:Math.sqrt(Math.max(0,tracePhaseRmsDeg**2-addPhase**2)),magDriftDbPerC:(2*random()-1)*(reflection?.02:.01),phaseDriftDegPerC:(2*random()-1)*.2};
    }
    return {noiseFloorDbmAt1Hz:-127,noiseFloorDbmAt10Hz:-117,effectiveNoiseFloorDbm,additiveComplexRmsS,additiveIqRmsS:additiveComplexRmsS/Math.SQRT2,trace};
  }
  function trackingFactor(budget,deltaTemperatureC){const amplitude=10**(budget.magDriftDbPerC*deltaTemperatureC/20),angle=budget.phaseDriftDegPerC*deltaTemperatureC*Math.PI/180;return [amplitude*Math.cos(angle),amplitude*Math.sin(angle)];}
  function termsFor(f,raw,budget) {
    const setup=normalize(raw),terms=syntheticTerms(f);
    if(setup.realismModel==="SPEC")for(const name of names)terms[`k${name.slice(1)}`]=C.mul(terms[`k${name.slice(1)}`],trackingFactor((budget??=receiverBudget(setup)).trace[name],setup.temperatureC-23));
    return terms;
  }
  function noisyObservation(measured,raw,random,budget) {
    const setup=normalize(raw),noise=budget??receiverBudget(setup),result={};
    for(const name of names){
      const [zMag,zPhase]=gaussianPair(random),anchor=noise.trace[name],amplitude=10**(anchor.multiplicativeAmplitudeRmsDb*zMag/20),angle=anchor.multiplicativePhaseRmsDeg*zPhase*Math.PI/180;
      const multiplicative=C.mul(measured[name],[amplitude*Math.cos(angle),amplitude*Math.sin(angle)]),additive=C.scale(gaussianPair(random),noise.additiveIqRmsS);
      result[name]=C.add(multiplicative,additive);
    }
    return result;
  }
  function errorMeasurement(s,e) {
    const a=matrix(s),den=[C.sub(one(),C.mul(e.q1,a[0])),C.scale(C.mul(e.q1,a[1]),-1),C.scale(C.mul(e.q2,a[2]),-1),C.sub(one(),C.mul(e.q2,a[3]))];
    const n=fromMatrix(multiply(a,inverse(den))),m={};
    for(const name of names)m[name]=C.add(C.mul(e[`k${name.slice(1)}`],n[name]),name==="s11"?e.d1:name==="s22"?e.d2:zero());
    return m;
  }
  function applyCorrection(m,e) {
    const n={};
    for(const name of names)n[name]=C.div(C.sub(m[name],name==="s11"?e.d1:name==="s22"?e.d2:zero()),e[`k${name.slice(1)}`]);
    const a=matrix(n),den=[C.add(one(),C.mul(a[0],e.q1)),C.mul(a[1],e.q2),C.mul(a[2],e.q1),C.add(one(),C.mul(a[3],e.q2))];
    return fromMatrix(multiply(inverse(den),a));
  }
  const standardNames=["open1","short1","load1","open2","short2","load2","thru"];
  function standardNetwork(name){const s={s11:zero(),s21:zero(),s12:zero(),s22:zero()};if(name==="thru"){s.s21=one();s.s12=one();}else if(name.startsWith("open"))s[name.endsWith("1")?"s11":"s22"]=one();else if(name.startsWith("short"))s[name.endsWith("1")?"s11":"s22"]=[-1,0];return s;}
  function createCalibration(raw) {
    const setup=normalize(raw);
    return {schema:"virtual-rf-lab.e5063a-cal.v1",settings:setup,frequencies:frequenciesFor(setup),standards:{},coefficients:null,model:"coupled-eight-term-teaching",standardNoise:"none",limitations:"Ideal O/S/L and THRU; no switch terms, transmission leakage or connector repeatability; not a full vendor 12-term SOLT."};
  }
  function acquireStandard(cal,name) {
    if(!cal || cal.schema!=="virtual-rf-lab.e5063a-cal.v1" || !standardNames.includes(name))throw Error("請選擇有效的校正標準件。");
    const s=emptyParameters(),standard=standardNetwork(name);
    const setup=normalize(cal.settings),budget=setup.realismModel==="SPEC"?receiverBudget(setup):null;
    for(const f of cal.frequencies){const measured=errorMeasurement(standard,termsFor(f,setup,budget));for(const n of names)s[n].push(measured[n]);}
    cal.standards[name]={s,noise:"none"};cal.coefficients=null;return cal;
  }
  function solveCalibration(cal) {
    if(standardNames.some(n=>!cal?.standards?.[n]))throw Error("請先量測 Port 1 / 2 的 Open、Short、Load 和 THRU。");
    const coefficients=cal.frequencies.map((_,i)=>{
      const e={};
      for(const port of [1,2]){
        const name=`s${port}${port}`,d=cal.standards[`load${port}`].s[name][i],o=C.sub(cal.standards[`open${port}`].s[name][i],d),h=C.sub(cal.standards[`short${port}`].s[name][i],d),difference=C.sub(o,h);
        e[`d${port}`]=d.slice();e[`q${port}`]=C.div(C.add(o,h),difference);e[`k${port}${port}`]=C.div(C.scale(C.mul(o,h),-2),difference);
      }
      const factor=C.sub(one(),C.mul(e.q1,e.q2));
      e.k21=C.mul(cal.standards.thru.s.s21[i],factor);e.k12=C.mul(cal.standards.thru.s.s12[i],factor);return e;
    });
    cal.coefficients=coefficients;return cal;
  }
  function calibrationStatus(cal,raw,enabled=true) {
    if(!enabled || !cal)return "---";
    const setup=normalize(raw);
    const calibrated=normalize(cal.settings);
    if(setup.realismModel!==calibrated.realismModel || setup.realismModel==="SPEC"&&setup.realizationSeed!==calibrated.realizationSeed)return "INCOMPATIBLE";
    if(!cal.coefficients || cal.coefficients.length!==cal.frequencies.length)return "INCOMPLETE";
    if(setup.startHz<cal.frequencies[0] || setup.stopHz>cal.frequencies.at(-1))return "OUT OF RANGE";
    if(setup.startHz!==cal.settings.startHz || setup.stopHz!==cal.settings.stopHz || setup.points!==cal.settings.points)return "INTERPOLATED";
    return setup.powerDbm!==calibrated.powerDbm || setup.ifbwHz!==calibrated.ifbwHz || setup.realismModel==="SPEC"&&(setup.specProfile!==calibrated.specProfile||setup.temperatureC!==calibrated.temperatureC) ? "SETTINGS CHANGED":"MATCH";
  }
  function coefficientsAt(cal,f) {
    const start=cal.frequencies[0],stop=cal.frequencies.at(-1),offset=(f-start)/(stop-start)*(cal.frequencies.length-1),lo=Math.max(0,Math.min(cal.frequencies.length-1,Math.floor(offset))),hi=Math.min(lo+1,cal.frequencies.length-1),t=Math.max(0,Math.min(1,offset-lo));
    return Object.fromEntries(Object.keys(cal.coefficients[lo]).map(k=>[k,interpolatePair(cal.coefficients[lo][k],cal.coefficients[hi][k],t)]));
  }
  function randomGenerator(seed){let state=(Number(seed)>>>0)||1;return ()=>{state=(state+0x6D2B79F5)>>>0;let t=state;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296;};}
  function gaussianPair(random){const radius=Math.sqrt(-2*Math.log(Math.max(Number.MIN_VALUE,random()))),angle=2*Math.PI*random();return [radius*Math.cos(angle),radius*Math.sin(angle)];}
  function realismMetadata(setup,budget,cal,status,noiseEnabled) {
    const applied=setup.realismModel==="SPEC"&&setup.receiverMode!=="ideal",calSetup=cal?normalize(cal.settings):null;
    const calibrationCompatible=!!calSetup&&calSetup.realismModel===setup.realismModel&&(setup.realismModel!=="SPEC"||setup.realizationSeed===calSetup.realizationSeed);
    const corrected=["MATCH","INTERPOLATED","SETTINGS CHANGED"].includes(status),calTemperatureC=calibrationCompatible&&setup.realismModel==="SPEC"?calSetup.temperatureC:null;
    const deltaTemperatureC=calTemperatureC===null?null:setup.temperatureC-calTemperatureC,trackingReferenceTemperatureC=corrected&&calTemperatureC!==null?calTemperatureC:23;
    const warmedUp=setup.warmupMinutes>=90,specTemperatureInRange=setup.temperatureC>=18&&setup.temperatureC<=28,calibrationTemperatureInRange=deltaTemperatureC===null?null:Math.abs(deltaTemperatureC)<1;
    const warnings=[];
    if(applied){
      if(!warmedUp)warnings.push("未達資料表 90 分鐘暖機條件；本模型沒有推測暖機期間的漂移曲線。");
      if(!specTemperatureInRange)warnings.push("目前溫度超出一般規格的 23±5°C 條件；溫度斜率為 typical 教學映射，不代表此溫度下的保證準確度。");
      if(cal&&!calibrationCompatible)warnings.push("校準使用不同 receiver model 或 unit seed，未套用該組係數；請重新校準。");
      if(corrected&&calibrationTemperatureInRange===false)warnings.push("與校準溫度相差至少 1°C，超出校正系統規格的溫差條件。");
      if(setup.powerDbm!==0||setup.ifbwHz!==70000)warnings.push("Trace-noise RMS 錨點的條件為 0 dBm / 70 kHz；其他設定使用明示的白雜訊與固定殘餘 jitter 近似。");
    }
    const trace=Object.fromEntries(names.map(name=>[name,{...budget.trace[name],trackingDeltaMagnitudeDb:applied?(budget.trace[name].magDriftDbPerC*(setup.temperatureC-trackingReferenceTemperatureC)||0):0,trackingDeltaPhaseDeg:applied?(budget.trace[name].phaseDriftDegPerC*(setup.temperatureC-trackingReferenceTemperatureC)||0):0}]));
    return {realismModel:setup.realismModel,specProfile:setup.specProfile,applied,noiseApplied:applied&&noiseEnabled,temperatureC:setup.temperatureC,warmupMinutes:setup.warmupMinutes,realizationSeed:setup.realizationSeed,referenceTemperatureC:23,trackingReferenceTemperatureC,warmedUp,specTemperatureInRange,
      noiseFloorDbmAt1Hz:budget.noiseFloorDbmAt1Hz,noiseFloorDbmAt10Hz:budget.noiseFloorDbmAt10Hz,effectiveNoiseFloorDbm:budget.effectiveNoiseFloorDbm,additiveComplexRmsS:budget.additiveComplexRmsS,additiveIqRmsS:budget.additiveIqRmsS,
      traceNoiseReferenceIfbwHz:70000,traceNoiseReferencePowerDbm:0,calTemperatureC,deltaTemperatureC,calibrationCompatible,calibrationTemperatureInRange,trace,warnings,
      floorProvenance:"Specified RMS floor −127 dBm at normalized 1 Hz IFBW, 100 MHz–4.34 GHz; shared by both trace-noise profiles; no thermal kT added",
      traceNoiseModel:"Published total RMS anchors at 0 dBm / 70 kHz; subtract additive variance at |S|=1, then hold residual multiplicative RMS constant versus IFBW (original approximation)",
      trackingModel:"Seeded signed typical temperature-stability slopes, constant with frequency; apply only to K tracking, referenced to 23°C; no D/Q or warm-up drift law"};
  }
  function capture(dataset,raw,options={}) {
    const setup=normalize(raw),frequencies=frequenciesFor(setup),s=emptyParameters(),seed=Number(options.seed??1)>>>0,spec=setup.realismModel==="SPEC",random=spec?lcg(seed):randomGenerator(seed),budget=receiverBudget(setup);
    const status=setup.receiverMode==="ideal"?"---":calibrationStatus(options.calibration,setup,options.correctionEnabled!==false),corrected=["MATCH","INTERPOLATED","SETTINGS CHANGED"].includes(status);
    // noiseEnabled=false is a numerical oracle: keep tracking/error-box effects
    // while disabling stochastic terms. The user-facing Ideal mode bypasses both.
    const noiseEnabled=setup.receiverMode!=="ideal"&&options.noiseEnabled!==false,noiseRms=!noiseEnabled?0:spec?budget.additiveComplexRmsS:10**((-110-setup.powerDbm)/20)*Math.sqrt(setup.ifbwHz/1000);
    let maxGain=-Infinity;
    for(const f of frequencies){
      const ideal=sampleDut(dataset,setup.profile,f);maxGain=Math.max(maxGain,db(ideal.s21));
      let measured=setup.receiverMode==="ideal"?ideal:errorMeasurement(ideal,termsFor(f,setup,budget));
      if(noiseEnabled&&spec)measured=noisyObservation(measured,setup,random,budget);
      else if(noiseRms)for(const n of names)measured[n]=C.add(measured[n],C.scale(gaussianPair(random),noiseRms/Math.SQRT2));
      if(corrected)measured=applyCorrection(measured,coefficientsAt(options.calibration,f));
      for(const n of names)s[n].push(measured[n]);
    }
    const predictedForwardInputDbm=setup.powerDbm+maxGain;
    return {settings:setup,frequencies,s,metadata:{seed,averageSamples:1,calibrationStatus:status,calibrationApplied:corrected,noiseRms,
      sweepTimeSeconds:2*setup.points*(.0001+1/setup.ifbwHz),predictedForwardInputDbm,inputLimitExceeded:predictedForwardInputDbm>instrument.maxNormalInputDbm,damageLimitExceeded:predictedForwardInputDbm>instrument.damageInputDbm,
      receiverModel:setup.receiverMode==="ideal"?"ideal":spec?"E5063A specification-derived teaching receiver":"original synthetic receiver",noiseReference:spec?"Specified −127 dBm RMS receiver floor normalized to 1 Hz IFBW; published total trace jitter with residual-variance subtraction":"Synthetic −110 dBm equivalent receiver noise at 1 kHz IFBW; not E5063A specification",
      realism:realismMetadata(setup,budget,options.calibration,status,noiseEnabled),
      timingModel:"Synthetic two-direction estimate; 0.1 ms per point + 1/IFBW per point; not measured instrument timing",calibrationModel:corrected?options.calibration.model:null,outputEnabled:false}};
  }
  function accumulateAverage(previous,next,count) {
    if(!Number.isInteger(count)||count<1||count>999)throw Error("平均計數必須為 1–999。");
    if(!previous || count===1)return {...next,metadata:{...next.metadata,averageSamples:1}};
    if((previous.metadata?.averageSamples??1)!==count-1 || JSON.stringify(previous.settings)!==JSON.stringify(next.settings) || previous.frequencies.length!==next.frequencies.length || previous.metadata?.calibrationStatus!==next.metadata?.calibrationStatus)throw Error("量測設定或校正狀態改變，請重置平均。");
    const s=emptyParameters();
    for(const n of names)for(let i=0;i<next.frequencies.length;i++)s[n].push(C.add(previous.s[n][i],C.scale(C.sub(next.s[n][i],previous.s[n][i]),1/count)));
    return {...next,s,metadata:{...next.metadata,averageSamples:count}};
  }
  function averageRecords(records){if(!records.length)throw Error("沒有可平均的量測。");return records.reduce((p,r,i)=>accumulateAverage(p,r,i+1),null);}
  function validateRecord(record){
    if(!record || !record.settings || !Array.isArray(record.frequencies))throw Error("量測記錄格式不正確。");
    const setup=normalize(record.settings),expected=frequenciesFor(setup);
    if(record.frequencies.length!==setup.points || !names.every(n=>Array.isArray(record.s?.[n]) && record.s[n].length===setup.points))throw Error("量測記錄的點數不一致。");
    expected.forEach((f,i)=>{if(typeof record.frequencies[i]!=="number" || !Number.isFinite(record.frequencies[i]) || Math.abs(record.frequencies[i]-f)>1e-5)throw Error("量測頻率網格不正確。");for(const n of names)if(!Array.isArray(record.s[n][i])||record.s[n][i].length!==2||!record.s[n][i].every(v=>typeof v==="number"&&Number.isFinite(v)))throw Error("量測複數資料不正確。");});
    return record;
  }
  function validateCalibration(cal){
    if(cal===null || cal===undefined)return null;
    if(cal.schema!=="virtual-rf-lab.e5063a-cal.v1")throw Error("校正資料版本不正確。");
    const setup=normalize(cal.settings),expected=frequenciesFor(setup),finitePair=c=>Array.isArray(c)&&c.length===2&&c.every(v=>typeof v==="number"&&Number.isFinite(v));
    if(!Array.isArray(cal.frequencies)||cal.frequencies.length!==setup.points||expected.some((f,i)=>typeof cal.frequencies[i]!=="number"||!Number.isFinite(cal.frequencies[i])||Math.abs(f-cal.frequencies[i])>1e-5))throw Error("校正頻率網格不正確。");
    for(const n of Object.keys(cal.standards??{})){if(!standardNames.includes(n))throw Error("未知校正標準件。");validateRecord({settings:setup,frequencies:cal.frequencies,s:cal.standards[n].s});}
    if(cal.coefficients!==null && (!Array.isArray(cal.coefficients)||cal.coefficients.length!==setup.points||cal.coefficients.some(e=>!["d1","d2","q1","q2","k11","k21","k12","k22"].every(k=>finitePair(e[k])))))throw Error("校正係數不正確。");
    return cal;
  }
  function serializeSession(payload){
    const data={schema:"virtual-rf-lab.e5063a-session.v1",...payload};data.schema="virtual-rf-lab.e5063a-session.v1";
    restoreSession(data);return JSON.stringify(data);
  }
  function restoreSession(input){
    const data=typeof input==="string"?JSON.parse(input):input;
    if(!data || data.schema!=="virtual-rf-lab.e5063a-session.v1")throw Error("請使用本實驗匯出的 E5063A session。");
    normalize(data.settings);if(data.record)validateRecord(data.record);if(data.held)validateRecord(data.held);if(data.calibration)validateCalibration(data.calibration);
    return data;
  }
  function touchstone(record) {
    const setup=record.settings,power=setup.powerDbm??-30,mode=setup.receiverMode??"ideal",cal=record.metadata?.calibrationStatus??"---";
    const lines=["! Synthetic teaching model; no measured hardware data",`! Profile: ${setup.profile}; fixed bias; ${power} dBm; receiver=${mode}; correction=${cal}`,`! Average samples: ${record.metadata?.averageSamples??1}; E5063A reference workflow, not vendor accuracy`,"# Hz S RI R 50"];
    if(record.metadata?.nonlinear)lines.splice(1,0,"! POWER-DEPENDENT FUNDAMENTAL RESPONSE: teaching AM/AM approximation, not linear S parameters or a complete nonlinear model");
    record.frequencies.forEach((f,i)=>lines.push([f,...names.flatMap(name=>record.s[name][i])].map(n=>n.toPrecision(16)).join(" ")));
    return lines.join("\n")+"\n";
  }
  const api={names,magnitude,phase,db,reflection,settings,select,touchstone,instrument,ifbwValues,normalize,frequenciesFor,sampleDut,syntheticTerms,termsFor,receiverBudget,trackingFactor,noisyObservation,lcg,errorMeasurement,applyCorrection,standardNames,createCalibration,acquireStandard,solveCalibration,calibrationStatus,capture,accumulateAverage,averageRecords,validateRecord,validateCalibration,serializeSession,restoreSession};
  if(typeof module!=="undefined" && module.exports) module.exports=api;
  else root.VnaCore=api;
})(globalThis);
