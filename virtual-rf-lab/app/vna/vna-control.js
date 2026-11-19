/* One offline instrument state shared by the front panel and a bounded SCPI subset.
 * No transports or hardware I/O. Unsupported commands are explicit queue errors.
 */
(function(root){
  "use strict";
  const core=typeof module!=="undefined"&&module.exports?require("./vna-core.js"):root.VnaCore;
  const formats=["SMIT","MLOG","PHAS","MLIN"];
  const bool=value=>{if(["1","ON"].includes(value.toUpperCase()))return true;if(["0","OFF"].includes(value.toUpperCase()))return false;throw Error("Expected ON, OFF, 1 or 0");};
  const number=value=>{if(value.trim()==="" || !Number.isFinite(Number(value)))throw Error("Expected finite numeric parameter in SI units");return Number(value);};
  function shortHeader(header){
    return header.toUpperCase().replace(/^:/,"").split(":").map(token=>{
      const m=token.match(/^([A-Z]+)(\d*)$/);if(!m)return token;
      const words={SENSE:"SENS",FREQUENCY:"FREQ",START:"STAR",STOP:"STOP",CENTER:"CENT",SPAN:"SPAN",SWEEP:"SWE",POINTS:"POIN",BANDWIDTH:"BAND",RESOLUTION:"RES",AVERAGE:"AVER",COUNT:"COUN",CLEAR:"CLE",STATE:"STAT",TRIGGER:"TRIG",SEQUENCE:"SEQ",SOURCE:"SOUR",POWER:"POW",LEVEL:"LEV",IMMEDIATE:"IMM",AMPLITUDE:"AMPL",CONTINUOUS:"CONT",INITIATE:"INIT",SINGLE:"SING",CALCULATE:"CALC",PARAMETER:"PAR",SELECT:"SEL",DEFINE:"DEF",FORMAT:"FORM",MARKER:"MARK",SYSTEM:"SYST",ERROR:"ERR",NEXT:"NEXT",DATA:"DATA",SDATA:"SDAT",DISPLAY:"DISP",WINDOW:"WIND",TRACE:"TRAC",Y:"Y",SCALE:"SCAL",RLEVEL:"RLEV",POSITION:"POS",OUTPUT:"OUTP"};
      return (words[m[1]]??m[1])+m[2];
    }).join(":").replace(/^TRIG:SEQ:/,"TRIG:");
  }
  class Controller {
    constructor(dataset,{onChange=()=>{},delay,sweepSeed=1}={}){
      this.dataset=dataset;this.onChange=onChange;this.delay=delay;this.input={kind:"lesson",message:"Standalone teaching DUT"};this.protection=null;
      this.settings=core.normalize({averageCount:16,realismModel:"SPEC"});this.record=null;this.held=null;this.calibration=null;this.correctionEnabled=true;
      this.traces=[{parameter:"s11",format:"SMIT",scale:10,reference:0},{parameter:"s21",format:"MLOG",scale:5,reference:20},{parameter:"s12",format:"MLOG",scale:5,reference:-40},{parameter:"s22",format:"SMIT",scale:10,reference:0}];
      this.activeTrace=0;this.markerHz=2e9;this.markerEnabled=true;this.triggerSource="INT";this.continuous=false;this.state="HOLD";this.averageTrigger=false;this.averageCounter=0;this.speed=20;
      this.outputEnabled=false;this.activePort=0;this.sweepSeed=sweepSeed;this.errors=[];this.pending=Promise.resolve();this._token=0;this._average=null;this._cancelWait=null;this._resolvePending=null;this._sweepDataset=null;
    }
    _notify(){this.onChange(this);}
    _error(message,code=-222){this.errors.push({code,message:String(message).replace(/"/g,"'")});if(this.errors.length>20)this.errors.shift();}
    clearAverage(){this._average=null;this.averageCounter=0;this._notify();}
    setSettings(patch){const validated=core.normalize({...this.settings,...patch});this.hold();this.settings=validated;if(!validated.averageEnabled)this.averageTrigger=false;this.markerHz=Math.max(validated.startHz,Math.min(validated.stopHz,this.markerHz));this.clearAverage();this._notify();return this.settings;}
    setTriggerSource(source){source=String(source).toUpperCase();source=({INTERNAL:"INT",MANUAL:"MAN"})[source]??source;if(!["INT","MAN","BUS"].includes(source))throw Error("Trigger source must be INT, MAN or BUS");this.hold();this.triggerSource=source;this._notify();}
    hold(){this._token++;this.continuous=false;if(this._cancelWait)this._cancelWait();this._cancelWait=null;if(this._resolvePending)this._resolvePending();this._resolvePending=null;this.pending=Promise.resolve();this.state="HOLD";this.outputEnabled=false;this.activePort=0;this._sweepDataset=null;this._notify();}
    setInput(dataset,input={kind:"lesson",message:"Standalone teaching DUT"}){
      this.hold();this.dataset=dataset;this.input=structuredClone(input);
      this.record=null;this.held=null;this.calibration=null;this.clearAverage();this._notify();
    }
    resetProtection(){this.hold();this.protection=null;this._notify();}
    _checkInput(){
      if(this.protection)throw Error(this.protection.reason+" 請先降低輸入並明確重設保護。");
      if(!this.dataset)throw Error(this.input.message||"VNA input is disconnected");
      let resolved;
      try{resolved=typeof this.dataset.atPower==="function"?this.dataset.atPower(this.settings.powerDbm,{frequencies:core.frequenciesFor(this.settings)}):this.dataset;}
      catch(error){this.hold();this.record=null;this.held=null;this.clearAverage();throw error;}
      if(this.input.kind!=="bench")return resolved;
      let worst=null;
      for(const frequencyHz of core.frequenciesFor(this.settings)){
        const sample=core.sampleDut(resolved,this.settings.profile,frequencyHz);
        for(const [parameter,sourcePort,receiverPort]of [["s21",1,2],["s12",2,1]]){
          const gain=core.db(sample[parameter]);if(gain===null)continue;
          const predictedInputDbm=this.settings.powerDbm+gain;
          if(!worst||predictedInputDbm>worst.predictedInputDbm)worst={predictedInputDbm,frequencyHz,sourcePort,receiverPort};
        }
      }
      if(!worst||worst.predictedInputDbm<=20)return resolved;
      // The manual defines the threshold/action, not detection latency or a latch.
      // Preflight and explicit reset are conservative simulation policies.
      this.protection={code:"OVERLOAD",label:"Ovld Protection",thresholdDbm:20,...worst,
        reason:`Ovld Protection · 預估 Port ${worst.receiverPort} 輸入 ${worst.predictedInputDbm.toFixed(2)} dBm > +20 dBm，已中止量測並關閉 VNA RF。`,
        sourceUrl:"https://helpfiles.keysight.com/csg/e5063a/setting_control_functions/overload_detection_and_power_trip_function.htm",
        simulationPolicy:"Instantaneous preflight at sweep sample frequencies using the current-power effective S21/S12; latched explicit reset is a lab policy, not a claim about OEM recovery or timing."};
      this.record=null;this.held=null;this.clearAverage();this._notify();
      throw Error(this.protection.reason);
    }
    single(){this.hold();this._arm(this._checkInput());}
    run(){this.hold();const resolved=this._checkInput();this.continuous=true;this._arm(resolved);}
    _arm(resolved=this._checkInput()){
      this._sweepDataset=resolved;
      const token=++this._token;this.pending=new Promise(resolve=>{this._resolvePending=resolve;});this.state="WAITING";this.outputEnabled=false;this.activePort=0;this._notify();
      if(this.triggerSource==="INT")void this._acquire(token);
    }
    trigger(source){if(this.state!=="WAITING" || source!==this.triggerSource || !["MAN","BUS"].includes(source))return false;void this._acquire(this._token);return true;}
    triggerSingle(){if(this.state!=="WAITING")return false;void this._acquire(this._token);return true;}
    async _sleep(ms,token){
      let abort,timer;const cancelled=new Promise(resolve=>{abort=resolve;});const cancel=()=>{if(timer!==undefined)clearTimeout(timer);abort();};this._cancelWait=cancel;
      const elapsed=this.delay?this.delay(Math.max(0,ms)):new Promise(resolve=>{timer=setTimeout(resolve,Math.max(0,ms));});
      await Promise.race([elapsed,cancelled]);if(this._cancelWait===cancel)this._cancelWait=null;return token===this._token;
    }
    _addAverage(next){
      if(!this.settings.averageEnabled){this._average=null;this.averageCounter=1;return next;}
      const limit=this.settings.averageCount;
      if(this.averageCounter<limit || !this._average){this.averageCounter=this._average?this.averageCounter+1:1;this._average=core.accumulateAverage(this._average,next,this.averageCounter);}
      else{
        const s={};for(const n of core.names)s[n]=next.s[n].map((c,i)=>c.map((v,j)=>this._average.s[n][i][j]+(v-this._average.s[n][i][j])/limit));
        this._average={...next,s,metadata:{...next.metadata,averageSamples:limit,averagingMethod:"rolling complex exponential after initial arithmetic mean",averageWeight:1/limit}};
      }
      return this._average;
    }
    async _acquire(token){
      if(token!==this._token || this.state!=="WAITING")return;
      const settings={...this.settings},sweepDataset=this._sweepDataset,count=settings.averageEnabled&&this.averageTrigger?settings.averageCount:1;
      // ENA average trigger starts a fresh N-sweep accumulation for each trigger.
      if(settings.averageEnabled&&this.averageTrigger)this.clearAverage();
      try{
        for(let i=0;i<count;i++){
          for(const port of [1,2]){
            if(token!==this._token)return;this.state=`P${port}`;this.activePort=port;this.outputEnabled=true;this._notify();
            if(!await this._sleep(settings.points*(.0001+1/settings.ifbwHz)*1000/Math.max(.01,this.speed),token))return;
          }
          if(token!==this._token)return;
          const next=core.capture(sweepDataset,settings,{seed:this.sweepSeed++,calibration:this.calibration,correctionEnabled:this.correctionEnabled});
          next.metadata.input=structuredClone(this.input);
          if(sweepDataset.bench?.nonlinear){
            next.metadata.nonlinear=true;
            next.metadata.amplifierModel={nonlinear:true,powerDbm:sweepDataset.bench.powerDbm,modelNote:sweepDataset.bench.modelNote};
          }
          this.record=this._addAverage(next);this.outputEnabled=false;this.activePort=0;this._notify();
        }
      }catch(error){this._error(error.message,-310);this.continuous=false;}
      if(token!==this._token)return;
      this.state="HOLD";this.outputEnabled=false;this.activePort=0;const resolve=this._resolvePending;this._resolvePending=null;if(resolve)resolve();this._notify();
      if(this.continuous)queueMicrotask(()=>{if(token===this._token&&this.continuous)try{this._arm();}catch(error){this.hold();this._error(error.message,-310);this._notify();}});
    }
    markerIndex(){if(!this.record)return -1;return this.record.frequencies.reduce((best,f,i)=>Math.abs(f-this.markerHz)<Math.abs(this.record.frequencies[best]-this.markerHz)?i:best,0);}
    setMarkerHz(value){
      if(!Number.isFinite(value))throw Error("Marker frequency must be finite");
      value=Math.max(this.settings.startHz,Math.min(this.settings.stopHz,value));
      const sameGrid=this.record&&["startHz","stopHz","points"].every(k=>this.record.settings[k]===this.settings[k]);
      const grid=sameGrid?this.record.frequencies:core.frequenciesFor(this.settings),index=grid.reduce((best,f,i)=>Math.abs(f-value)<Math.abs(grid[best]-value)?i:best,0);
      // Marker interpolation is off in this teaching profile: X and Y identify
      // the same completed sample rather than reporting a requested frequency.
      this.markerHz=grid[index];this._notify();return this.markerHz;
    }
    markerValue(){
      if(!this.markerEnabled || !this.record)throw Error("No enabled marker with completed measurement");
      const trace=this.traces[this.activeTrace],c=this.record.s[trace.parameter][this.markerIndex()];
      if(trace.format==="SMIT"){
        if(!["s11","s22"].includes(trace.parameter))throw Error("Impedance Smith readout requires S11 or S22 in this lab");
        const z=core.reflection(c);return [z.r,z.x];
      }
      return [trace.format==="MLOG"?core.db(c):trace.format==="PHAS"?core.phase(c):core.magnitude(c),0];
    }
    async execute(text){
      if(typeof text!=="string"||!text.trim()){this._error("Missing command",-109);throw Error("Missing command");}
      const responses=[];
      for(const command of text.split(/[;\r\n]+/).map(x=>x.trim()).filter(Boolean)){
        try{const response=await this._command(command);if(response!==undefined)responses.push(String(response));}
        catch(error){this._error(error.message,error.code??-222);throw error;}
      }
      return responses;
    }
    async _command(command){
      const match=command.match(/^(\S+)(?:\s+(.*))?$/),raw=match[1],query=raw.endsWith("?"),header=shortHeader(query?raw.slice(0,-1):raw),arg=(match[2]??"").trim();
      if(query&&arg)throw Error("Query parameter not allowed");
      if(header==="*IDN"&&query)return "Virtual RF Lab,E5063A-265 SIMULATION,NO-HARDWARE,1.0";
      if(!query&&["*CLS","*TRG","TRIG:SING","INIT1","INIT","INIT1:IMM","INIT:IMM","SENS1:AVER:CLE"].includes(header)&&arg)throw Error("Parameter not allowed");
      if(header==="*CLS"&&!query){this.errors=[];return;}
      if(header==="*OPC"&&query){await this.pending;return "1";}
      if((header==="SYST:ERR"||header==="SYST:ERR:NEXT")&&query){const e=this.errors.shift();return e?`${e.code},"${e.message}"`:'0,"No error"';}
      if(header==="*TRG"&&!query){if(!this.trigger("BUS"))throw Error("*TRG requires BUS source and an armed WAITING channel");return;}
      if(header==="TRIG:SING"&&!query){if(!this.triggerSingle())throw Error("TRIG:SING requires an armed WAITING channel");await this.pending;return;}
      if(header==="TRIG:SOUR"){if(query)return this.triggerSource;this.setTriggerSource(arg.toUpperCase());return;}
      if(header==="INIT1:CONT"||header==="INIT:CONT"){
        if(query)return this.continuous?"1":"0";
        if(bool(arg))this.run();else this.hold();return;
      }
      if((header==="INIT1"||header==="INIT"||header==="INIT1:IMM"||header==="INIT:IMM")&&!query){if(this.state!=="HOLD"||this.continuous)throw Error("INIT1 requires an idle channel with continuous initiation OFF");this.single();return;}
      const settingHeaders={"SENS1:FREQ:STAR":"startHz","SENS1:FREQ:STOP":"stopHz","SENS1:SWE:POIN":"points","SOUR1:POW":"powerDbm","SOUR1:POW:LEV:IMM:AMPL":"powerDbm","SENS1:BAND":"ifbwHz","SENS1:BAND:RES":"ifbwHz","SENS1:AVER:COUN":"averageCount"};
      const setting=settingHeaders[header];
      if(setting){if(query)return this.settings[setting];this.setSettings({[setting]:number(arg)});return;}
      if(header==="SENS1:FREQ:CENT"||header==="SENS1:FREQ:SPAN"){
        const center=(this.settings.startHz+this.settings.stopHz)/2,span=this.settings.stopHz-this.settings.startHz;
        if(query)return header.endsWith("CENT")?center:span;
        const value=number(arg),nextCenter=header.endsWith("CENT")?value:center,nextSpan=header.endsWith("SPAN")?value:span;
        this.setSettings({startHz:nextCenter-nextSpan/2,stopHz:nextCenter+nextSpan/2});return;
      }
      if(header==="SENS1:AVER"||header==="SENS1:AVER:STAT"){if(query)return this.settings.averageEnabled?"1":"0";this.setSettings({averageEnabled:bool(arg)});return;}
      if(header==="SENS1:AVER:CLE"&&!query){this.hold();this.clearAverage();return;}
      if(header==="TRIG:AVER"){if(query)return this.averageTrigger?"1":"0";const enabled=bool(arg);if(enabled&&!this.settings.averageEnabled)throw Error("Enable sweep averaging before average trigger");this.hold();this.averageTrigger=enabled;this.clearAverage();return;}
      const parameter=header.match(/^CALC1:PAR([1-4]):(SEL|DEF)$/);
      if(parameter){const index=Number(parameter[1])-1;if(parameter[2]==="SEL"&&!query){if(arg)throw Error("Trace selection takes no parameter");this.activeTrace=index;this._notify();return;}if(parameter[2]==="DEF"){if(query)return this.traces[index].parameter.toUpperCase();const value=arg.replace(/^['"]|['"]$/g,"").toLowerCase();if(!core.names.includes(value))throw Error("Trace parameter must be S11, S21, S12 or S22");this.traces[index].parameter=value;if(!["s11","s22"].includes(value)&&this.traces[index].format==="SMIT"){this.traces[index].format="MLOG";this.traces[index].scale=5;this.traces[index].reference=value==="s21"?20:-40;}this._notify();return;}}
      if(header==="CALC1:FORM"){if(query)return this.traces[this.activeTrace].format;const value=arg.toUpperCase();if(!formats.includes(value))throw Error("Supported formats: MLOG, PHAS, MLIN, SMIT");if(value==="SMIT"&&!["s11","s22"].includes(this.traces[this.activeTrace].parameter))throw Error("This lab exposes impedance Smith format for S11/S22 only");this.traces[this.activeTrace].format=value;this._notify();return;}
      if(header==="CALC1:MARK1"||header==="CALC1:MARK1:STAT"){if(query)return this.markerEnabled?"1":"0";this.markerEnabled=bool(arg);this._notify();return;}
      if(header==="CALC1:MARK1:X"){if(query)return this.record?this.record.frequencies[this.markerIndex()]:this.markerHz;this.setMarkerHz(number(arg));return;}
      if(header==="CALC1:MARK1:Y"&&query)return this.markerValue().map(v=>v===null?"9.9E37":v).join(",");
      if(header==="CALC1:DATA:SDAT"&&query){if(!this.record)throw Error("No completed measurement");return this.record.s[this.traces[this.activeTrace].parameter].flat().join(",");}
      const error=Error(`Unsupported offline command: ${raw}`);error.code=-113;throw error;
    }
  }
  const api={Controller,formats};if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.VnaControl=api;
})(globalThis);
