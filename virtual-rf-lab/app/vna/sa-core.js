/* RIGOL RSA3030N GPSA learning receiver, RSA3000-PA installed. No hardware I/O.
 * Controls: official RSA3000 datasheet and User Guide, sections 2/5.
 * Receiver math is original: Gaussian RBW, independent complex Gaussian noise,
 * capped linear video averaging and eight observations per detector bucket.
 * It is not a vendor DSP implementation or a calibrated instrument twin.
 */
(function(root){
  "use strict";
  const instrument=Object.freeze({model:"RIGOL RSA3030N",mode:"GPSA",options:["RSA3000-PA"],minHz:9000,maxHz:3e9,minPoints:101,maxPoints:10001});
  const bandwidths=max=>{const a=[];for(let v=1;v<=max;v*=10){a.push(v);if(v*3<=max)a.push(v*3);}return Object.freeze(a);};
  const rbwValues=bandwidths(3e6),vbwValues=bandwidths(1e7),detectors=Object.freeze(["POS","NEG","SAMP","RMS","VOLT","NORM"]),averageTypes=Object.freeze(["LOG","RMS","VOLTAGE"]);
  const ENBW_FACTOR=Math.sqrt(Math.PI/(4*Math.log(2))),LOG_NOISE_CORRECTION_DB=2.50682;
  const realismDefaults=Object.freeze({phaseNoiseEnabled:false,referenceErrorEnabled:false,danlProfile:"TYPICAL",temperatureC:25,warmupMinutes:40,acclimationHours:2,calibrationAgeYears:0,referenceOption:"STANDARD",realizationSeed:1});
  const labDefaults=Object.freeze({centerHz:2e9,spanHz:1e8,rbwHz:1e5,rbwAuto:false,vbwHz:1e5,vbwAuto:true,refLevelDbm:0,scaleDb:10,attenuationDb:10,attenuationAuto:true,preamp:false,points:801,sweepTimeAuto:true,sweepTimeSeconds:.01,averageCount:100,averageType:"LOG",...realismDefaults});
  const phaseNoiseAnchors=Object.freeze([[1000,-90],[10000,-102],[100000,-102],[1000000,-112]].map(Object.freeze));
  const referenceOptions=Object.freeze({STANDARD:Object.freeze({calibrationPpm:1,temperaturePpm:.5,agingPpmPerYear:1}),OCXO_C08:Object.freeze({calibrationPpm:.1,temperaturePpm:.005,agingPpmPerYear:.03})});
  const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
  function finite(value,name,lo,hi){if(typeof value!=="number"||!Number.isFinite(value)||value<lo||value>hi)throw Error(`${name} must be ${lo}…${hi}.`);return value;}
  function flag(value,name){if(typeof value!=="boolean")throw Error(`${name} must be boolean.`);return value;}
  function nearest(values,value){return values.reduce((a,b)=>Math.abs(Math.log(b/value))<Math.abs(Math.log(a/value))?b:a);}
  function estimatedSweepSeconds(s){
    // Original timing estimate, not RIGOL acquisition-speed specifications.
    const videoFactor=Math.max(1,s.rbwHz/s.vbwHz);
    const seconds=s.rbwHz<1000?Math.max(s.points/s.rbwHz,1/s.vbwHz):Math.max(s.points/s.rbwHz,2.5*s.spanHz/(s.rbwHz*s.rbwHz))*videoFactor;
    return clamp(seconds,.001,4000);
  }
  function normalize(raw={}){
    if(!raw||typeof raw!=="object"||Array.isArray(raw))throw Error("Invalid spectrum analyzer settings.");
    const s={...labDefaults,...raw};
    // Start/stop is an alternate input pair; the controller removes stale aliases.
    if(Object.hasOwn(raw,"startHz")||Object.hasOwn(raw,"stopHz")){
      const start=raw.startHz??(s.centerHz-s.spanHz/2),stop=raw.stopHz??(s.centerHz+s.spanHz/2);
      finite(start,"Start frequency",instrument.minHz,instrument.maxHz);finite(stop,"Stop frequency",instrument.minHz,instrument.maxHz);
      s.centerHz=(start+stop)/2;s.spanHz=stop-start;
    }
    finite(s.centerHz,"Center frequency",instrument.minHz,instrument.maxHz);finite(s.spanHz,"Span",100,instrument.maxHz-instrument.minHz);
    if(Math.abs(s.spanHz/2-Math.round(s.spanHz/2))>1e-6)throw Error("Frequency span uses 2 Hz steps.");
    s.startHz=s.centerHz-s.spanHz/2;s.stopHz=s.centerHz+s.spanHz/2;
    if(s.startHz<instrument.minHz||s.stopHz>instrument.maxHz)throw Error("This GPSA teaching profile covers 9 kHz–3 GHz; zero span is not implemented.");
    for(const name of ["rbwAuto","vbwAuto","attenuationAuto","preamp","sweepTimeAuto","phaseNoiseEnabled","referenceErrorEnabled"])flag(s[name],name);
    finite(s.temperatureC,"Operating temperature °C",0,50);finite(s.warmupMinutes,"Warmup minutes",0,240);finite(s.acclimationHours,"Acclimation hours",0,24);finite(s.calibrationAgeYears,"Years since calibration",0,10);
    finite(s.realizationSeed,"Realization seed",0,0xffffffff);if(!Number.isInteger(s.realizationSeed))throw Error("Realization seed must be uint32.");
    if(!Object.hasOwn(referenceOptions,s.referenceOption))throw Error("Reference option must be STANDARD or OCXO_C08.");
    if(!["TYPICAL","LIMIT"].includes(s.danlProfile))throw Error("DANL profile must be TYPICAL or LIMIT.");
    if(s.danlProfile==="LIMIT"&&s.startHz<1e5)throw Error("The datasheet gives only typical DANL below 100 kHz; use TYPICAL or raise Start.");
    s.rbwHz=s.rbwAuto?nearest(rbwValues,s.spanHz/106):s.rbwHz;
    s.vbwHz=s.vbwAuto?nearest(vbwValues,s.rbwHz):s.vbwHz;
    if(!rbwValues.includes(s.rbwHz))throw Error("Standard RBW is 1 Hz–3 MHz in the 1–3–10 sequence (no BW1 option).");
    if(!vbwValues.includes(s.vbwHz))throw Error("VBW is 1 Hz–10 MHz in the 1–3–10 sequence.");
    finite(s.refLevelDbm,"Reference level",-170,30);s.refLevelDbm=Math.round(s.refLevelDbm*100)/100;
    finite(s.scaleDb,"Scale dB/div",.1,20);
    if(s.preamp&&s.startHz<1e5)throw Error("The installed preamplifier is specified from 100 kHz; raise Start frequency before enabling it.");
    if(s.attenuationAuto)s.attenuationDb=clamp(Math.ceil(s.refLevelDbm+(s.preamp?20:0)+10),0,50);
    finite(s.attenuationDb,"Input attenuation",0,50);if(!Number.isInteger(s.attenuationDb))throw Error("Input attenuation uses 1 dB steps.");
    finite(s.points,"Sweep points",101,10001);if(!Number.isInteger(s.points))throw Error("Sweep points must be an integer.");
    finite(s.averageCount,"Sweep/average count",1,10000);if(!Number.isInteger(s.averageCount))throw Error("Sweep count must be an integer.");
    if(!averageTypes.includes(s.averageType))throw Error("Average type must be LOG, RMS or VOLTAGE.");
    if(s.rbwHz<1000&&!s.sweepTimeAuto)throw Error("RBW below 1 kHz uses the FFT sweep profile; manual sweep time is unavailable.");
    if(s.sweepTimeAuto)s.sweepTimeSeconds=estimatedSweepSeconds(s);else finite(s.sweepTimeSeconds,"Sweep time (seconds)",.001,4000);
    return Object.fromEntries([...Object.keys(labDefaults),"startHz","stopHz"].map(k=>[k,s[k]]));
  }
  function preset(){return normalize({...labDefaults,centerHz:(3e9+9000)/2,spanHz:3e9-9000,rbwAuto:true,vbwAuto:true});}
  const frequenciesFor=s=>Array.from({length:s.points},(_,i)=>s.startHz+i*(s.stopHz-s.startHz)/(s.points-1));
  const gaussianPower=(offsetHz,rbwHz)=>Math.exp(-4*Math.log(2)*(offsetHz/rbwHz)**2);
  const dbmToMw=dbm=>10**(dbm/10),mwToDbm=mw=>10*Math.log10(Math.max(mw,1e-30));
  function danlDensity(frequencyHz,preamp,profile="TYPICAL"){
    if(profile==="LIMIT"){
      if(frequencyHz<1e5)throw Error("No non-typical DANL limit is published below 100 kHz.");
      return frequencyHz<2e7?(preamp?-152:-135):frequencyHz<2.7e9?(preamp?-158:-138):(preamp?-156:-136);
    }
    return frequencyHz<1e5?-120:frequencyHz<2e7?(preamp?-160:-140):(preamp?-161:-141);
  }
  const thermalDeltaDb=temperatureC=>10*Math.log10((temperatureC+273.15)/298.15);
  function noiseMeanMw(frequencyHz,s){return dbmToMw(danlDensity(frequencyHz,s.preamp,s.danlProfile)+LOG_NOISE_CORRECTION_DB+10*Math.log10(s.rbwHz*ENBW_FACTOR)+s.attenuationDb+thermalDeltaDb(s.temperatureC??25));}
  function random(seed){let state=seed>>>0;return ()=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return (state+.5)/4294967296;};}
  function referenceError(rawSettings,frequencyHz){
    const s={...realismDefaults,...rawSettings},limits=referenceOptions[s.referenceOption],rng=random(s.realizationSeed),r=[2*rng()-1,2*rng()-1,2*rng()-1];
    const biasPpm=s.referenceErrorEnabled?r[0]*limits.calibrationPpm+r[1]*s.calibrationAgeYears*limits.agingPpmPerYear+r[2]*limits.temperaturePpm*(s.temperatureC-25)/25:0;
    const boundPpm=limits.calibrationPpm+limits.temperaturePpm+s.calibrationAgeYears*limits.agingPpmPerYear,indicatedHz=frequencyHz/(1+biasPpm*1e-6);
    return {biasPpm,boundPpm,indicatedHz,biasHz:indicatedHz-frequencyHz,boundHz:Math.abs(frequencyHz)*boundPpm*1e-6};
  }
  function phaseNoiseDensity(offsetHz){
    const u=Math.abs(offsetHz);if(u<1000||u>1e6)return 0;
    for(let i=1;i<phaseNoiseAnchors.length;i++)if(u<=phaseNoiseAnchors[i][0]){
      const [a,la]=phaseNoiseAnchors[i-1],[b,lb]=phaseNoiseAnchors[i],db=la+(lb-la)*Math.log(u/a)/Math.log(b/a);return 10**(db/10);
    }return 0;
  }
  const PHASE_NOISE_ETA=2*phaseNoiseAnchors.slice(1).reduce((sum,[b,lb],i)=>{
    const [a,la]=phaseNoiseAnchors[i],p=(lb-la)/(10*Math.log10(b/a)),integral=Math.abs(p+1)<1e-12?Math.log(b/a):((b/a)**(p+1)-1)/(p+1);return sum+10**(la/10)*a*integral;
  },0);
  const GL16_NODES=[.09501250983763744,.2816035507792589,.4580167776572274,.6178762444026438,.755404408355003,.8656312023878318,.9445750230732326,.9894009349916499];
  const GL16_WEIGHTS=[.1894506104550685,.1826034150449236,.16915651939500254,.14959598881657673,.12462897125553387,.09515851168249278,.06225352393864789,.027152459411754095];
  function phaseNoiseConvolution(offsetHz,rbwHz){
    // Integrate the two-sided SSB density through the power RBW filter. Split
    // at its piecewise anchors and Gaussian shoulders, independent of pixels.
    const d=Math.abs(offsetHz),lo=Math.max(1000,d-6*rbwHz),hi=Math.min(1e6,d+6*rbwHz);if(lo>=hi)return 0;
    const splits=[lo,hi];for(const [x] of phaseNoiseAnchors)if(x>lo&&x<hi)splits.push(x);
    for(const factor of [0,.5,1,2,4,6])for(const x of [d-factor*rbwHz,d+factor*rbwHz,-d+factor*rbwHz])if(x>lo&&x<hi)splits.push(x);
    const boundaries=[...new Set(splits)].sort((a,b)=>a-b);let integral=0;
    const value=u=>phaseNoiseDensity(u)*(gaussianPower(d-u,rbwHz)+gaussianPower(d+u,rbwHz));
    for(let j=1;j<boundaries.length;j++){
      const mid=(boundaries[j]+boundaries[j-1])/2,half=(boundaries[j]-boundaries[j-1])/2;let sum=0;
      for(let i=0;i<8;i++){const x=half*GL16_NODES[i];sum+=GL16_WEIGHTS[i]*(value(mid-x)+value(mid+x));}integral+=half*sum;
    }return integral;
  }
  function realismMetadata(settings,input,noiseEnabled=true){
    const known=Number.isFinite(input.frequencyHz),trueFrequency=known?input.frequencyHz:settings.centerHz,reference=referenceError(settings,trueFrequency),applied=settings.phaseNoiseEnabled&&input.sourceEnabled&&noiseEnabled;
    return {danlProfile:settings.danlProfile,danlAnchorDbmHz:danlDensity(settings.centerHz,settings.preamp,settings.danlProfile),thermalDeltaDb:thermalDeltaDb(settings.temperatureC),temperatureC:settings.temperatureC,warmupMinutes:settings.warmupMinutes,acclimationHours:settings.acclimationHours,noiseTemperatureInRange:settings.temperatureC>=20&&settings.temperatureC<=30,warmedUp:settings.warmupMinutes>=40,acclimatized:settings.acclimationHours>=2,phaseNoiseEnabled:settings.phaseNoiseEnabled,phaseNoiseApplied:applied,phaseNoiseReferenceCarrierHz:5e8,phaseNoiseOffsetMinHz:1000,phaseNoiseOffsetMaxHz:1e6,phaseNoiseCarrierReused:known&&Math.abs(trueFrequency-5e8)>1,phaseNoiseProfile:"TYPICAL_500MHZ",phaseNoiseIntegratedRatio:PHASE_NOISE_ETA,coherentCarrierFraction:applied?1/(1+PHASE_NOISE_ETA):1,referenceOption:settings.referenceOption,referenceErrorEnabled:settings.referenceErrorEnabled,realizationSeed:settings.realizationSeed,referenceBiasPpm:reference.biasPpm,referenceBiasHz:known?reference.biasHz:null,referenceBoundPpm:reference.boundPpm,referenceBoundHz:reference.boundHz,indicatedCarrierHz:known?reference.indicatedHz:null,calibrationAgeYears:settings.calibrationAgeYears};
  }
  function receiverPower(toneMw,noiseMw,rng,repeats=1){
    let sum=0;for(let j=0;j<repeats;j++){
      if(noiseMw===0){sum+=toneMw;continue;}
      const radius=Math.sqrt(-2*Math.log(rng())),angle=2*Math.PI*rng(),sigma=Math.sqrt(noiseMw/2);
      const re=Math.sqrt(toneMw)+sigma*radius*Math.cos(angle),im=sigma*radius*Math.sin(angle);sum+=re*re+im*im;
    }return sum/repeats;
  }
  function normalizeInput(raw={}){
    if(!raw||typeof raw!=="object"||Array.isArray(raw))throw Error("Invalid analyzer input.");
    const connected=raw.connected===true,sourceEnabled=connected&&raw.sourceEnabled===true;
    const multiline=Object.hasOwn(raw,"tones"),extra={};let total=raw.powerDbm;
    if(multiline){
      const lines=(items,outside=false)=>{
        if(!Array.isArray(items)||items.length>32)throw Error("Spectrum requires at most 32 lines.");
        return items.map(t=>{
          if(!t||typeof t!=="object")throw Error("Invalid spectral line.");
          finite(t.frequencyHz,"Line frequency",Number.MIN_VALUE,1e12);
          if(!outside&&(t.frequencyHz<instrument.minHz||t.frequencyHz>instrument.maxHz))throw Error("In-band line must be within 9 kHz–3 GHz.");
          if(outside&&t.frequencyHz>=instrument.minHz&&t.frequencyHz<=instrument.maxHz)throw Error("Out-of-band line must be outside 9 kHz–3 GHz.");
          const key=outside?"upperBoundPowerDbm":"powerDbm";finite(t[key],"Line power",-3000,100);
          if(t.label!==undefined&&(typeof t.label!=="string"||t.label.length>120))throw Error("Line label must be at most 120 characters.");
          return {frequencyHz:t.frequencyHz,[key]:t[key],label:t.label??""};
        });
      };
      extra.tones=lines(raw.tones);extra.outOfBandTones=lines(raw.outOfBandTones??[],true);
      if(extra.tones.length+extra.outOfBandTones.length>32)throw Error("Spectrum requires at most 32 total lines.");
      const sum=extra.tones.reduce((s,t)=>s+dbmToMw(t.powerDbm),0)+extra.outOfBandTones.reduce((s,t)=>s+dbmToMw(t.upperBoundPowerDbm),0);
      if(total!==undefined&&total!==null)finite(total,"Total input power",-300,120);
      total=sum?Math.max(mwToDbm(sum),total??-300):(total??null);
      extra.totalPowerDbm=total;extra.totalPowerIsUpperBound=raw.totalPowerIsUpperBound===true||extra.outOfBandTones.length>0;
      if(raw.toneSpacingHz!==undefined){finite(raw.toneSpacingHz,"Tone spacing",Number.MIN_VALUE,3e9);extra.toneSpacingHz=raw.toneSpacingHz;}
      for(const key of ["spectralMode","distortionModel"]){if(raw[key]!==undefined){if(typeof raw[key]!=="string"||raw[key].length>1000)throw Error("Invalid spectral description.");extra[key]=raw[key];}}
    }
    if(sourceEnabled&&raw.modelLimit!==true&&raw.status!=="model-limit"&&!multiline){finite(raw.frequencyHz,"Input tone frequency",0,1e12);finite(raw.powerDbm,"Input tone power",-300,100);}
    return {modelLimit:raw.modelLimit===true||raw.status==="model-limit",nonlinear:raw.nonlinear===true,connected,sourceEnabled,frequencyHz:Number.isFinite(raw.frequencyHz)?raw.frequencyHz:(extra.tones?.[0]?.frequencyHz??null),powerDbm:Number.isFinite(total)?total:null,...extra,path:Array.isArray(raw.path)?raw.path.filter(x=>typeof x==="string").slice(0,12):[],status:sourceEnabled?"connected":connected?"source-off":"disconnected",message:typeof raw.message==="string"?raw.message.slice(0,500):""};
  }
  function capture(rawInput,rawSettings,{seed=1,detector="POS",noiseEnabled=true}={}){
    const settings=normalize(rawSettings),input=normalizeInput(rawInput);if(!detectors.includes(detector))throw Error("Unsupported GPSA detector.");
    if(input.modelLimit)throw Error(input.message||"Amplifier teaching model limit exceeded.");
    if(!Number.isInteger(seed)||seed<0||seed>0xffffffff)throw Error("Seed must be uint32.");
    const rng=random(seed),frequencies=frequenciesFor(settings),step=settings.spanHz/(settings.points-1),repeats=Math.max(1,Math.min(64,Math.round(settings.rbwHz/settings.vbwHz)));
    const realism=realismMetadata(settings,input,noiseEnabled),carrierHz=realism.indicatedCarrierHz;
    const tones=(input.tones??[{frequencyHz:input.frequencyHz,powerDbm:input.powerDbm}]).map(t=>({...t,indicatedHz:referenceError(settings,t.frequencyHz).indicatedHz,carrierMw:input.sourceEnabled?dbmToMw(t.powerDbm)*realism.coherentCarrierFraction:0,pnCache:new Map()}));
    if(input.tones){realism.spectralLineCount=tones.length;realism.multiline=tones.length>1;realism.phaseNoiseCarrierReused=tones.some(t=>Math.abs(t.frequencyHz-5e8)>1);realism.indicatedLines=tones.map(t=>({frequencyHz:t.frequencyHz,indicatedHz:t.indicatedHz,label:t.label}));}
    const pnMean=f=>{
      if(!realism.phaseNoiseApplied)return 0;
      return tones.reduce((sum,t)=>{const d=Math.abs(f-t.indicatedHz);if(!t.pnCache.has(d))t.pnCache.set(d,t.carrierMw*phaseNoiseConvolution(d,settings.rbwHz));return sum+t.pnCache.get(d);},0);
    };
    const sample=f=>receiverPower(tones.reduce((sum,t)=>sum+(t.carrierMw?t.carrierMw*gaussianPower(f-t.indicatedHz,settings.rbwHz):0),0),noiseEnabled?noiseMeanMw(f,settings)+pnMean(f):0,rng,repeats);
    let precedingNormalPeak=null;
    const powerDbm=frequencies.map((f,i)=>{
      if(detector==="SAMP")return mwToDbm(sample(f));
      const left=Math.max(settings.startHz,f-step/2),right=Math.min(settings.stopHz,f+step/2),values=Array.from({length:8},(_,j)=>sample(left+(right-left)*j/7));
      const positive=detector==="POS";
      let bucketPeak=Math.max(...values);
      if((positive||detector==="NORM")&&input.sourceEnabled)for(const t of tones)if(t.indicatedHz>=left&&t.indicatedHz<=right)bucketPeak=Math.max(bucketPeak,sample(t.indicatedHz));
      let value;
      if(positive)value=bucketPeak;
      else if(detector==="NORM"){
        // The manual specifies alternating min/max. This original paired-bucket
        // extension carries peaks into the next max point so a narrow CW does
        // not vanish in a min bucket; frequency may shift by one display step.
        if(i%2===0){precedingNormalPeak=bucketPeak;value=i===frequencies.length-1?bucketPeak:Math.min(...values);}
        else value=Math.max(bucketPeak,precedingNormalPeak??bucketPeak);
      }else if(detector==="NEG")value=Math.min(...values);
      else if(detector==="VOLT")value=(values.reduce((a,b)=>a+Math.sqrt(b),0)/values.length)**2;
      else value=values.reduce((a,b)=>a+b,0)/values.length;
      return mwToDbm(value);
    });
    const warnings=[];
    if(input.tones)warnings.push("Spectral lines sum in linear power. Coherent interference and phase correlations between lines are not modeled; legacy carrier metadata refers to the reference carrier.");
    if(input.outOfBandTones?.length)warnings.push("Out-of-band products are not plotted or aliased. Their conservative power upper bounds are included in receiver protection total power.");
    if(!realism.noiseTemperatureInRange)warnings.push("DANL and phase-noise rows are specified at 20–30 °C. Noise here uses a constant-noise-figure kT scaling assumption, not a measured temperature curve.");
    if(!realism.warmedUp)warnings.push("Warmup is below the datasheet 40-minute condition; additional warmup drift is unknown and not simulated.");
    if(!realism.acclimatized)warnings.push("Acclimation is below the stated two-hour condition; no extra stabilization error has been invented.");
    if(realism.phaseNoiseApplied){
      warnings.push("Phase-noise redistribution models only 1 kHz–1 MHz offsets; other offsets remain unmodeled.");
      if(realism.phaseNoiseCarrierReused)warnings.push("The typical 500 MHz phase-noise profile is reused at this carrier as an explicit extrapolation, not a verified model-specific specification.");
    }
    if(detector==="NORM")warnings.push("Normal uses an original paired-bucket min/max approximation; narrow CW peaks may shift by one display step. Use Positive Peak for the CW lesson.");
    if(!settings.sweepTimeAuto&&settings.sweepTimeSeconds<estimatedSweepSeconds(settings))warnings.push("UNCAL: selected sweep time is below this simulator's estimated settling time; no vendor sweep-error curve is modeled.");
    if(input.sourceEnabled){
      if(input.powerDbm>settings.refLevelDbm)warnings.push("Signal is above the display reference level.");
      if(input.powerDbm-settings.attenuationDb+(settings.preamp?20:0)>-10)warnings.push("Predicted mixer level exceeds the −10 dBm teaching target; overload distortion is not simulated.");
      if(input.powerDbm>=33)warnings.push("Input reaches the datasheet +33 dBm damage level; this is a simulation only.");
      if(settings.preamp&&settings.attenuationDb===20&&input.powerDbm>-10)warnings.push("Input exceeds the stated −10 dBm safe-input condition for preamp ON at 20 dB attenuation.");
      if(input.tones?tones.some(t=>t.indicatedHz<settings.startHz||t.indicatedHz>settings.stopHz):(carrierHz<settings.startHz||carrierHz>settings.stopHz))warnings.push(input.tones?"One or more spectral lines are outside the displayed frequency span.":"CW source is outside the displayed frequency span.");
    }
    const components={receiverNoiseDbm:frequencies.map(f=>noiseEnabled?mwToDbm(noiseMeanMw(f,settings)):null),phaseNoiseDbm:frequencies.map(f=>{const p=pnMean(f);return p>0?mwToDbm(p):null;})};
    return {frequencies,powerDbm,components,settings,input,metadata:{model:instrument.model,mode:"GPSA",detector,seed,noiseEnabled,realism,vbwObservations:repeats,detectorObservations:detector==="SAMP"?1:8,enbwHz:settings.rbwHz*ENBW_FACTOR,nominalNoiseFloorDbm:realism.danlAnchorDbmHz+10*Math.log10(settings.rbwHz*ENBW_FACTOR)+settings.attenuationDb+realism.thermalDeltaDb,noiseMeanDbm:mwToDbm(noiseMeanMw(settings.centerHz,settings)),effectiveSweepTimeSeconds:settings.sweepTimeSeconds,estimatedSweepTimeSeconds:estimatedSweepSeconds(settings),warnings,receiverModel:"Original Gaussian RBW and synthetic noise; 64-observation VBW cap, not vendor DSP",sweepTimeModel:"Original settling estimate, not RIGOL timing specifications"}};
  }
  function marker(record,frequencyHz){
    if(!record||!record.frequencies.length)throw Error("No completed trace.");finite(frequencyHz,"Marker frequency",0,1e12);
    const index=record.frequencies.reduce((best,f,i)=>Math.abs(f-frequencyHz)<Math.abs(record.frequencies[best]-frequencyHz)?i:best,0);
    return {index,frequencyHz:record.frequencies[index],powerDbm:record.powerDbm[index]};
  }
  function accumulate(previous,next,count,type="LOG"){
    if(!averageTypes.includes(type)||!Number.isInteger(count)||count<1)throw Error("Invalid trace average.");
    if(!previous||count===1)return {...next,powerDbm:next.powerDbm.slice()};
    if(previous.frequencies.length!==next.frequencies.length||previous.frequencies.some((f,i)=>f!==next.frequencies[i]))throw Error("Trace average requires the same sweep grid.");
    const powerDbm=next.powerDbm.map((x,i)=>{
      const old=previous.powerDbm[i];if(type==="LOG")return old+(x-old)/count;
      const scale=type==="RMS"?10:20;return scale*Math.log10(10**(old/scale)+(10**(x/scale)-10**(old/scale))/count);
    });return {...next,powerDbm};
  }
  function validateRecord(raw){
    if(!raw||!Array.isArray(raw.frequencies)||!Array.isArray(raw.powerDbm))throw Error("Invalid SA trace record.");
    const settings=normalize(raw.settings),grid=frequenciesFor(settings);
    if(raw.frequencies.length!==grid.length||raw.powerDbm.length!==grid.length||grid.some((f,i)=>!Number.isFinite(raw.frequencies[i])||Math.abs(raw.frequencies[i]-f)>1e-4)||raw.powerDbm.some(x=>!Number.isFinite(x)||x< -3000||x>200))throw Error("Invalid SA trace values or sweep grid.");
    let components;
    if(raw.components!==undefined){components={};for(const name of ["receiverNoiseDbm","phaseNoiseDbm"]){const a=raw.components?.[name];if(!Array.isArray(a)||a.length!==grid.length||a.some(x=>x!==null&&(!Number.isFinite(x)||x< -3000||x>200)))throw Error("Invalid SA component powers.");components[name]=a.slice();}}
    return {frequencies:grid,powerDbm:raw.powerDbm.slice(),...(components?{components}:{}),settings,input:normalizeInput(raw.input),metadata:{...(raw.metadata??{}),warnings:Array.isArray(raw.metadata?.warnings)?raw.metadata.warnings.filter(x=>typeof x==="string").slice(0,20):[]}};
  }
  const api={instrument,rbwValues,vbwValues,detectors,averageTypes,ENBW_FACTOR,LOG_NOISE_CORRECTION_DB,realismDefaults,referenceOptions,phaseNoiseAnchors,PHASE_NOISE_ETA,labDefaults,normalize,preset,frequenciesFor,estimatedSweepSeconds,gaussianPower,danlDensity,thermalDeltaDb,noiseMeanMw,random,referenceError,phaseNoiseDensity,phaseNoiseConvolution,realismMetadata,receiverPower,normalizeInput,capture,marker,accumulate,validateRecord};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.SaCore=api;
})(globalThis);
