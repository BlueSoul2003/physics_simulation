/* Offline RSA3030N front-panel state. Source input is supplied by the live bench;
 * acquisition never enables a generator and restored sessions cannot enable RF.
 */
(function(root){
  "use strict";
  const core=typeof module!=="undefined"&&module.exports?require("./sa-core.js"):root.SaCore;
  const modes=Object.freeze(["CLEAR","MAX","MIN","AVERAGE","VIEW","BLANK"]),schema="virtual-rf-lab.rsa3030n.v1";
  const freshTraces=detector=>Array.from({length:6},(_,i)=>({mode:i===0?"CLEAR":"BLANK",detector,record:null,count:0,stale:false}));
  const freshMarkers=()=>Array.from({length:8},(_,i)=>({enabled:i===0,mode:"NORMAL",frequencyHz:2e9,referenceHz:2e9,trace:0}));
  const validIndex=(index,count)=>{if(!Number.isInteger(index)||index<0||index>=count)throw Error("Invalid trace or marker index.");return index;};
  class Controller{
    constructor({getInput=()=>({connected:false,sourceEnabled:false}),onChange=()=>{},delay}={}){
      this.getInput=getInput;this.onChange=onChange;this.delay=delay;this.settings=core.normalize({phaseNoiseEnabled:true,referenceErrorEnabled:true});this.traces=freshTraces("POS");this.markers=freshMarkers();this.activeTrace=0;this.activeMarker=0;this.state="HOLD";this.continuous=false;this.stale=false;this.speed=20;this.sweepSeed=1;this.completedSweeps=0;this.targetSweeps=1;this.error=null;this.pending=Promise.resolve(null);this._token=0;this._cancelWait=null;this._resolvePending=null;
    }
    get record(){return this.traces[this.activeTrace]?.mode==="BLANK"?null:this.traces[this.activeTrace]?.record??null;}
    get stale(){return this.traces[this.activeTrace]?.stale??false;}
    set stale(value){for(const t of this.traces)if(t.record)t.stale=value;}
    get input(){return core.normalizeInput(this.getInput());}
    _notify(){this.onChange(this);}
    getSnapshot(){return {settings:this.settings,traces:this.traces,markers:this.markers,activeTrace:this.activeTrace,activeMarker:this.activeMarker,state:this.state,continuous:this.continuous,stale:this.stale,record:this.record,input:this.input,completedSweeps:this.completedSweeps,targetSweeps:this.targetSweeps,error:this.error,nextAcquisitionSeed:this.sweepSeed};}
    setSettings(patch){
      if(!patch||typeof patch!=="object"||Array.isArray(patch))throw Error("Invalid settings patch.");
      const base={...this.settings};delete base.startHz;delete base.stopHz;
      if(Object.hasOwn(patch,"startHz")||Object.hasOwn(patch,"stopHz")){base.startHz=this.settings.startHz;base.stopHz=this.settings.stopHz;}
      const next={...base,...patch};
      if(Object.hasOwn(patch,"rbwHz")&&!Object.hasOwn(patch,"rbwAuto"))next.rbwAuto=false;
      if(Object.hasOwn(patch,"vbwHz")&&!Object.hasOwn(patch,"vbwAuto"))next.vbwAuto=false;
      if(Object.hasOwn(patch,"attenuationDb")&&!Object.hasOwn(patch,"attenuationAuto"))next.attenuationAuto=false;
      if(Object.hasOwn(patch,"sweepTimeSeconds")&&!Object.hasOwn(patch,"sweepTimeAuto"))next.sweepTimeAuto=false;
      const changesFrequency=["rbwHz","rbwAuto","centerHz","spanHz","startHz","stopHz"].some(k=>Object.hasOwn(patch,k));
      if(changesFrequency&&!Object.hasOwn(patch,"sweepTimeAuto")&&!Object.hasOwn(patch,"sweepTimeSeconds")&&core.normalize({...next,sweepTimeAuto:true}).rbwHz<1000)next.sweepTimeAuto=true;
      const normalized=core.normalize(next),resume=this.continuous,displayOnly=Object.keys(normalized).every(k=>normalized[k]===this.settings[k]||["scaleDb","refLevelDbm"].includes(k));
      if(!displayOnly){this.hold();this.stale=this.traces.some(t=>t.record!==null);for(const t of this.traces)t.count=0;}
      this.settings=normalized;
      for(const marker of this.markers){marker.frequencyHz=Math.max(normalized.startHz,Math.min(normalized.stopHz,marker.frequencyHz));marker.referenceHz=Math.max(normalized.startHz,Math.min(normalized.stopHz,marker.referenceHz));}
      this._notify();if(!displayOnly&&resume)this.run();return this.settings;
    }
    setTrace(index,patch){
      index=validIndex(index,6);if(!patch||typeof patch!=="object")throw Error("Invalid trace patch.");
      const trace=this.traces[index],mode=patch.mode??trace.mode,detector=patch.detector??trace.detector;
      if(!modes.includes(mode)||!core.detectors.includes(detector))throw Error("Unsupported trace mode or detector.");
      this.hold();const changed=mode!==trace.mode||detector!==trace.detector;
      this.traces[index]={mode,detector,record:detector!==trace.detector||mode==="BLANK"?null:trace.record,count:changed?0:trace.count,stale:trace.stale};
      this._notify();return this.traces[index];
    }
    clearTraces(index){if(index!==undefined)validIndex(index,6);this.hold();for(const [i,t] of this.traces.entries())if(index===undefined||i===index){t.record=null;t.count=0;t.stale=false;}this.completedSweeps=0;this._notify();}
    setMarker(index,patch){
      index=validIndex(index,8);if(!patch||typeof patch!=="object")throw Error("Invalid marker patch.");
      const old=this.markers[index],next={...old,...patch};validIndex(next.trace,6);
      if(typeof next.enabled!=="boolean"||!["NORMAL","DELTA"].includes(next.mode))throw Error("Invalid marker mode.");
      const record=this.traces[next.trace].record,limits=record?.settings??this.settings;
      for(const key of ["frequencyHz","referenceHz"]){if(!Number.isFinite(next[key]))throw Error("Marker frequency must be finite.");next[key]=Math.max(limits.startHz,Math.min(limits.stopHz,next[key]));}
      if(next.mode==="DELTA"&&old.mode!=="DELTA"&&!Object.hasOwn(patch,"referenceHz"))next.referenceHz=old.frequencyHz;
      if(record){next.frequencyHz=core.marker(record,next.frequencyHz).frequencyHz;next.referenceHz=core.marker(record,next.referenceHz).frequencyHz;}
      this.markers[index]={enabled:next.enabled,mode:next.mode,frequencyHz:next.frequencyHz,referenceHz:next.referenceHz,trace:next.trace};this._notify();return this.markers[index];
    }
    markerValue(index=this.activeMarker){
      const m=this.markers[validIndex(index,8)],trace=this.traces[m.trace];if(!m.enabled||!trace.record||trace.mode==="BLANK")return null;
      const current=core.marker(trace.record,m.frequencyHz);if(m.mode!=="DELTA")return current;
      const reference=core.marker(trace.record,m.referenceHz);return {...current,referenceHz:reference.frequencyHz,referencePowerDbm:reference.powerDbm,deltaHz:current.frequencyHz-reference.frequencyHz,deltaDb:current.powerDbm-reference.powerDbm};
    }
    peak(kind="MAX",index=this.activeMarker){
      index=validIndex(index,8);if(!["MAX","NEXT","LEFT","RIGHT","MIN"].includes(kind))throw Error("Unknown peak search.");
      const m=this.markers[index],trace=this.traces[m.trace],r=trace.record;if(!r||trace.mode==="BLANK")throw Error("Peak search needs a completed visible trace.");
      const current=core.marker(r,m.frequencyHz).index,all=r.powerDbm.map((power,i)=>({power,i}));let candidates=all;
      if(["NEXT","LEFT","RIGHT"].includes(kind)){
        candidates=all.filter(({power,i})=>(i===0||power>=r.powerDbm[i-1])&&(i===all.length-1||power>=r.powerDbm[i+1]));
        if(kind==="LEFT")candidates=candidates.filter(x=>x.i<current);else if(kind==="RIGHT")candidates=candidates.filter(x=>x.i>current);else candidates=candidates.filter(x=>x.i!==current&&x.power<=r.powerDbm[current]);
      }
      if(!candidates.length)return null;
      const winner=candidates.reduce((best,x)=>kind==="MIN"?(x.power<best.power?x:best):(x.power>best.power?x:best));
      this.setMarker(index,{enabled:true,frequencyHz:r.frequencies[winner.i]});return this.markerValue(index);
    }
    hold(){this._token++;this.continuous=false;if(this._cancelWait)this._cancelWait();this._cancelWait=null;if(this._resolvePending)this._resolvePending(this.record);this._resolvePending=null;this.state="HOLD";this.pending=Promise.resolve(this.record);this._notify();return this.record;}
    inputChanged(){const resume=this.continuous;this.hold();this.stale=this.traces.some(t=>t.record!==null);for(const t of this.traces)if(["AVERAGE","CLEAR"].includes(t.mode))t.count=0;this._notify();if(resume)this.run();}
    single(){this.hold();return this._start(false);}
    run(){this.hold();return this._start(true);}
    _start(continuous){
      if(!this.traces.some(t=>!["VIEW","BLANK"].includes(t.mode)))throw Error("Enable an acquiring trace before starting a sweep.");
      this.continuous=continuous;this.error=null;this.completedSweeps=0;this.targetSweeps=this.traces.some(t=>["AVERAGE","MAX","MIN"].includes(t.mode))?this.settings.averageCount:1;
      // Single resets the sequence counter, not MAX/MIN history. Explicit Clear
      // removes accumulated extrema. An AVG Single starts a new teaching mean.
      if(!continuous)for(const trace of this.traces)if(["CLEAR","AVERAGE"].includes(trace.mode))trace.count=0;
      const token=++this._token;this.pending=new Promise(resolve=>{this._resolvePending=resolve;});void this._acquire(token);return this.pending;
    }
    async _sleep(ms,token){
      let timer,abort;const cancelled=new Promise(resolve=>{abort=resolve;}),cancel=()=>{if(timer!==undefined)clearTimeout(timer);abort();};this._cancelWait=cancel;
      const elapsed=this.delay?this.delay(ms):new Promise(resolve=>{timer=setTimeout(resolve,ms);});await Promise.race([cancelled,elapsed]);if(this._cancelWait===cancel)this._cancelWait=null;return token===this._token;
    }
    _merge(trace,next){
      const count=trace.count+1,old=trace.count===0?null:trace.record;
      if(trace.mode==="AVERAGE")trace.record=core.accumulate(old,next,Math.min(count,this.settings.averageCount),this.settings.averageType);
      else if(old&&(trace.mode==="MAX"||trace.mode==="MIN"))trace.record={...next,powerDbm:next.powerDbm.map((p,i)=>trace.mode==="MAX"?Math.max(p,old.powerDbm[i]):Math.min(p,old.powerDbm[i]))};
      else trace.record=next;
      trace.count=trace.mode==="CLEAR"?1:Math.min(count,this.settings.averageCount);trace.stale=false;
      trace.record={...trace.record,metadata:{...trace.record.metadata,traceMode:trace.mode,traceCount:trace.count,averageType:this.settings.averageType,averagingMethod:trace.mode==="AVERAGE"?"Initial arithmetic domain mean; exponential weight 1/N after N":"none"}};
    }
    async _acquire(token){
      try{
        do{
          if(token!==this._token)return;const settings={...this.settings},input=this.input,inputKey=JSON.stringify(input);if(input.modelLimit){this.stale=true;throw Error(input.message||"Amplifier teaching model limit exceeded.");}this.state="SWEEP";this._notify();if(token!==this._token)return;
          if(!await this._sleep(Math.max(16,settings.sweepTimeSeconds*1000/Math.max(.01,this.speed)),token))return;
          if(JSON.stringify(this.input)!==inputKey){this.inputChanged();return;}
          const records=new Map(),seed=this.sweepSeed>>>0;this.sweepSeed=(seed+1)>>>0;
          for(const trace of this.traces){if(["VIEW","BLANK"].includes(trace.mode))continue;if(!records.has(trace.detector))records.set(trace.detector,core.capture(input,settings,{seed,detector:trace.detector}));this._merge(trace,records.get(trace.detector));}
          this.completedSweeps++;for(const m of this.markers){const r=this.traces[m.trace].record;if(r){m.frequencyHz=core.marker(r,m.frequencyHz).frequencyHz;m.referenceHz=core.marker(r,m.referenceHz).frequencyHz;}}this._notify();
        }while(token===this._token&&(this.continuous||this.completedSweeps<this.targetSweeps));
      }catch(error){this.error=String(error.message);this.continuous=false;}
      if(token!==this._token)return;this.state="HOLD";this.continuous=false;const resolve=this._resolvePending;this._resolvePending=null;if(resolve)resolve(this.record);this._notify();
    }
    _reset(settings,detector){this.hold();this.settings=settings;this.traces=freshTraces(detector);this.markers=freshMarkers();for(const m of this.markers){m.frequencyHz=settings.centerHz;m.referenceHz=settings.centerHz;}this.activeTrace=0;this.activeMarker=0;this.completedSweeps=0;this.stale=false;this.error=null;this._notify();return this.settings;}
    preset(){const environment=Object.fromEntries(Object.keys(core.realismDefaults).map(k=>[k,this.settings[k]]));return this._reset(core.normalize({...core.preset(),...environment,danlProfile:"TYPICAL"}),"NORM");}
    labSetup(){return this._reset(core.normalize({phaseNoiseEnabled:true,referenceErrorEnabled:true}),"POS");}
    serialize(){return JSON.stringify({schema,settings:this.settings,traces:this.traces,markers:this.markers,activeTrace:this.activeTrace,activeMarker:this.activeMarker,speed:this.speed,sweepSeed:this.sweepSeed});}
    restore(value){
      const raw=typeof value==="string"?JSON.parse(value):value;if(!raw||raw.schema!==schema||!Array.isArray(raw.traces)||raw.traces.length!==6||!Array.isArray(raw.markers)||raw.markers.length!==8)throw Error("Invalid RSA3030N teaching session.");
      const settings=core.normalize(raw.settings),traces=raw.traces.map(t=>{if(!t||!modes.includes(t.mode)||!core.detectors.includes(t.detector)||!Number.isInteger(t.count)||t.count<0||t.count>10000)throw Error("Invalid saved SA trace.");return {mode:t.mode,detector:t.detector,count:0,record:t.record?core.validateRecord(t.record):null,stale:!!t.record};});
      const markers=raw.markers.map(m=>{if(!m||typeof m.enabled!=="boolean"||!["NORMAL","DELTA"].includes(m.mode)||!Number.isFinite(m.frequencyHz)||!Number.isFinite(m.referenceHz))throw Error("Invalid saved SA marker.");validIndex(m.trace,6);const bounds=traces[m.trace].record?.settings??settings;if(m.frequencyHz<Math.min(settings.startHz,bounds.startHz)||m.frequencyHz>Math.max(settings.stopHz,bounds.stopHz)||m.referenceHz<Math.min(settings.startHz,bounds.startHz)||m.referenceHz>Math.max(settings.stopHz,bounds.stopHz))throw Error("Invalid saved SA marker.");return {enabled:m.enabled,mode:m.mode,frequencyHz:m.frequencyHz,referenceHz:m.referenceHz,trace:m.trace};});
      validIndex(raw.activeTrace,6);validIndex(raw.activeMarker,8);if(!Number.isFinite(raw.speed)||raw.speed<.01||raw.speed>1000)throw Error("Invalid simulator speed.");const sweepSeed=raw.sweepSeed??1;if(!Number.isInteger(sweepSeed)||sweepSeed<0||sweepSeed>0xffffffff)throw Error("Invalid acquisition seed.");
      this.hold();Object.assign(this,{settings,traces,markers,activeTrace:raw.activeTrace,activeMarker:raw.activeMarker,speed:raw.speed,sweepSeed,stale:traces.some(t=>t.record!==null),error:null,completedSweeps:0});this._notify();return this.getSnapshot();
    }
  }
  const api={Controller,modes,schema};if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.SaControl=api;
})(globalThis);
