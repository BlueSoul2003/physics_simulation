/* Connectable 50-ohm teaching bench. Amplifier values come only from VnaCore's
 * Python-generated data; cable propagation is a bounded matched-line model.
 * This graph never connects to hardware. Paths below contain node IDs in order.
 */
(function(root){
  "use strict";
  const core=typeof module!=="undefined"&&module.exports?require("./vna-core.js"):root.VnaCore;
  const catalog=Object.freeze({
    vna:{label:"Vector Network Analyzer",ports:[{id:"p1",label:"Port 1",role:"bidirectional"},{id:"p2",label:"Port 2",role:"bidirectional"}],twoPort:false},
    sa:{label:"Spectrum Analyzer",ports:[{id:"in",label:"RF IN",role:"sink"}],twoPort:false},
    sg:{label:"Signal Generator",ports:[{id:"out",label:"RF OUT",role:"source"}],twoPort:false},
    amp:{label:"Teaching Amplifier",ports:[{id:"in",label:"IN",role:"signal"},{id:"out",label:"OUT",role:"signal"}],twoPort:true},
    attenuator:{label:"Matched Attenuator",ports:[{id:"in",label:"IN",role:"signal"},{id:"out",label:"OUT",role:"signal"}],twoPort:true},
    phase_shifter:{label:"Ideal Phase Shifter",ports:[{id:"in",label:"IN",role:"signal"},{id:"out",label:"OUT",role:"signal"}],twoPort:true},
    load:{label:"50 Ω Load",ports:[{id:"in",label:"50 Ω",role:"sink"}],twoPort:false}
  });
  const schema="virtual-rf-lab.bench.v1",names=core.names;
  const add=(a,b)=>[a[0]+b[0],a[1]+b[1]],sub=(a,b)=>[a[0]-b[0],a[1]-b[1]],mul=(a,b)=>[a[0]*b[0]-a[1]*b[1],a[0]*b[1]+a[1]*b[0]],div=(a,b)=>{const d=b[0]**2+b[1]**2;if(d<1e-24)throw Error("Connected network has a singular feedback denominator; this model cannot resolve it.");return [(a[0]*b[0]+a[1]*b[1])/d,(a[1]*b[0]-a[0]*b[1])/d];};
  const thru=()=>({s11:[0,0],s21:[1,0],s12:[1,0],s22:[0,0]});
  function cascade(a,b){
    const d=sub([1,0],mul(a.s22,b.s11));
    return {s11:add(a.s11,div(mul(mul(a.s12,b.s11),a.s21),d)),s21:div(mul(b.s21,a.s21),d),s12:div(mul(a.s12,b.s12),d),s22:add(b.s22,div(mul(mul(b.s21,a.s22),b.s12),d))};
  }
  const reverse=s=>({s11:s.s22.slice(),s21:s.s12.slice(),s12:s.s21.slice(),s22:s.s11.slice()});
  function lookup(graph){const nodes=new Map(graph.nodes.map(n=>[n.id,n])),links=new Map();for(const c of graph.cables){links.set(c.a,c.b);links.set(c.b,c.a);}return {nodes,links};}
  function endpoint(graph,value){
    if(typeof value!=="string"||!/^[-a-zA-Z0-9_]+:[a-z0-9]+$/.test(value))throw Error("Port must be nodeId:port.");
    const [id,port]=value.split(":"),node=graph.nodes.find(n=>n.id===id);
    if(!node || node.stored || !catalog[node.type].ports.some(p=>p.id===port))throw Error(`Unknown port: ${value}`);return {node,port};
  }
  function walk(graph,start){
    const {nodes,links}=lookup(graph),first=endpoint(graph,start),path=[first.node.id],components=[],seen=new Set([start]);let outgoing=start;
    while(true){
      const incoming=links.get(outgoing);if(!incoming)return {complete:false,path,components,terminal:outgoing,message:"接線未完成：有端口未連接。"};
      if(seen.has(incoming))return {complete:false,path,components,terminal:incoming,message:"線路形成閉環，沒有接到量測端。"};seen.add(incoming);
      const cable=graph.cables.find(c=>c.a===outgoing||c.b===outgoing);components.push({node:{...cable,type:"cable"},reverse:false});
      const [id,port]=incoming.split(":"),node=nodes.get(id);path.push(id);
      if(!catalog[node.type].twoPort)return {complete:true,path,components,terminal:incoming,message:""};
      components.push({node,reverse:port==="out"});outgoing=`${id}:${port==="in"?"out":"in"}`;
      if(seen.has(outgoing))return {complete:false,path,components,terminal:outgoing,message:"線路形成閉環，沒有接到量測端。"};seen.add(outgoing);
    }
  }
  function validateGraph(raw){
    if(!raw||!Array.isArray(raw.nodes)||!Array.isArray(raw.cables)||(raw.schema!==undefined&&raw.schema!==schema))throw Error("Invalid bench graph.");
    if(raw.nodes.length>36)throw Error("設備庫最多保存 36 個設備或元件。");
    const ids=new Set(),nodes=raw.nodes.map((n,i)=>{
      if(!n||typeof n.id!=="string"||!/^[-a-zA-Z0-9_]+$/.test(n.id)||ids.has(n.id)||!Object.hasOwn(catalog,n.type))throw Error("Unknown or duplicate bench component.");ids.add(n.id);
      const x=n.x??(i%4-1.5)*1.7,z=n.z??Math.floor(i/4)*1.6;
      if(!Number.isFinite(x)||!Number.isFinite(z)||Math.abs(x)>7||Math.abs(z)>4)throw Error("Component position must be finite and within x = −7…7, z = −4…4.");
      const stored=n.stored??false;if(typeof stored!=="boolean")throw Error("Stored must be boolean.");
      const node={id:n.id,type:n.type,x,z,stored};
      if(n.type==="amp"){
        node.profile=n.profile??"balanced";if(!["balanced","high_gain"].includes(node.profile))throw Error("Unknown amplifier profile.");
        node.compression=n.compression??false;node.p1dbInputDbm=n.p1dbInputDbm??-10;node.maxInputDbm=n.maxInputDbm??0;
        if(typeof node.compression!=="boolean")throw Error("Amplifier compression must be boolean.");
        if(!Number.isFinite(node.p1dbInputDbm)||node.p1dbInputDbm<-40||node.p1dbInputDbm>0)throw Error("Teaching amplifier input P1dB must be -40 to 0 dBm.");
        if(!Number.isFinite(node.maxInputDbm)||node.maxInputDbm<-20||node.maxInputDbm>20||node.maxInputDbm<node.p1dbInputDbm)throw Error("Teaching amplifier maximum input must be -20 to 20 dBm and at least P1dB.");
      }
      if(n.type==="attenuator"){node.lossDb=n.lossDb??10;if(typeof node.lossDb!=="number"||!Number.isFinite(node.lossDb)||node.lossDb<0||node.lossDb>100)throw Error("Attenuator loss must be 0–100 dB.");}
      if(n.type==="phase_shifter"){node.phaseDeg=n.phaseDeg??90;if(!Number.isFinite(node.phaseDeg)||node.phaseDeg< -180||node.phaseDeg>180)throw Error("Phase must be finite and -180 to 180 degrees.");}
      if(n.type==="load"){
        node.termination=n.termination??"matched";node.resistanceOhm=n.resistanceOhm??50;
        if(!["matched","open","short","resistive"].includes(node.termination))throw Error("Unknown termination.");
        if(!Number.isFinite(node.resistanceOhm)||node.resistanceOhm<0||node.resistanceOhm>1e6)throw Error("Load resistance must be finite and 0–1000000 ohms.");
      }
      return node;
    });
    if(nodes.filter(n=>!n.stored).length>12)throw Error("此工作台最多放置 12 個設備或元件。");
    for(const type of ["vna","sa","sg"])if(nodes.filter(n=>n.type===type).length>1)throw Error(`工作台目前只能放一台 ${catalog[type].label}；可加入多個放大器、衰減器或負載。`);
    const graph={schema,nodes,cables:[]},used=new Set(),cableIds=new Set();
    for(const c of raw.cables){
      if(!c||typeof c.id!=="string"||!/^[-a-zA-Z0-9_]+$/.test(c.id)||cableIds.has(c.id))throw Error("Invalid or duplicate cable ID.");
      const a=endpoint(graph,c.a),b=endpoint(graph,c.b);
      if(a.node.id===b.node.id)throw Error("請連接不同設備或元件；不能把同一元件接回自己。");
      if(used.has(c.a)||used.has(c.b))throw Error("每個端口只能連接一條電纜。請先拔除原有接線。");
      used.add(c.a);used.add(c.b);cableIds.add(c.id);graph.cables.push({id:c.id,a:c.a,b:c.b,...cableSettings(c)});
    }
    // Detect source conflicts through components as well as direct cables.
    for(const node of nodes.filter(n=>!n.stored&&(n.type==="sg"||n.type==="vna")))for(const p of catalog[node.type].ports){
      const route=walk(graph,`${node.id}:${p.id}`);if(!route.complete)continue;const target=endpoint(graph,route.terminal).node;
      if((target.type==="sg"||target.type==="vna")&&!(node.type==="vna"&&target.id===node.id))throw Error("不能把 RF 來源互相連接，包括 SG OUT 與任一 VNA Port；中間有衰減器也一樣。");
    }
    return graph;
  }
  const nextId=(items,prefix)=>{let i=1;while(items.some(n=>n.id===`${prefix}-${i}`))i++;return `${prefix}-${i}`;};
  const footprints={vna:[3.25,1.7],sa:[2.6,1.5],sg:[2.6,1.5],amp:[1.45,.95],attenuator:[1.1,.7],load:[.8,.7],phase_shifter:[1.1,.7]};
  function freePosition(graph,type){
    const [width,depth]=footprints[type],large=["vna","sa","sg"].includes(type),back=[[-4,-1.7],[0,-1.7],[4,-1.7]],front=[[-5.3,3.2],[-3,3.2],[-.5,3.2],[2,3.2],[4.8,3.2]];
    const candidates=large?[...back,...front]:[...front,...back];
    for(const z of [1.3,-3,0,2.3])for(const x of [-5.5,-3.5,-1.5,.5,2.5,4.5,6])candidates.push([x,z]);
    // A small deterministic fallback grid also handles manually rearranged gear.
    for(let z=-3.5;z<=3.5;z+=.5)for(let x=-6.5;x<=6.5;x+=.5)candidates.push([x,z]);
    for(const [x,z] of candidates){
      if(Math.abs(x)+width/2>7||Math.abs(z)+depth/2>4)continue;
      if(graph.nodes.filter(n=>!n.stored).every(n=>{const [w,d]=footprints[n.type];return Math.abs(x-n.x)>=(width+w)/2+.22 || Math.abs(z-n.z)>=(depth+d)/2+.22;}))return {x,z};
    }
    throw Error("桌面沒有足夠的空位；請先移動或移除元件，再加入新的設備。");
  }
  function connect(raw,a,b){const graph=validateGraph(raw);graph.cables.push({id:nextId(graph.cables,"cable"),a,b});return validateGraph(graph);}
  function disconnect(raw,id){const graph=validateGraph(raw);if(!graph.cables.some(c=>c.id===id))throw Error("Unknown cable.");graph.cables=graph.cables.filter(c=>c.id!==id);return graph;}
  function addNode(raw,type){if(!Object.hasOwn(catalog,type))throw Error("Unknown component type.");const graph=validateGraph(raw);if(graph.nodes.filter(n=>!n.stored).length>=12)throw Error("此工作台最多放置 12 個設備或元件。");if(["vna","sa","sg"].includes(type)&&graph.nodes.some(n=>n.type===type))throw Error(`工作台目前只能放一台 ${catalog[type].label}；可加入多個放大器、衰減器或負載。`);graph.nodes.push({id:nextId(graph.nodes,type),type,...freePosition(graph,type)});return validateGraph(graph);}
  function removeNode(raw,id){const graph=validateGraph(raw);if(!graph.nodes.some(n=>n.id===id))throw Error("Unknown component.");graph.nodes=graph.nodes.filter(n=>n.id!==id);graph.cables=graph.cables.filter(c=>!c.a.startsWith(id+":")&&!c.b.startsWith(id+":"));return graph;}
  function stowNode(raw,id){
    const graph=validateGraph(raw),node=graph.nodes.find(n=>n.id===id);if(!node)throw Error("Unknown component.");
    node.stored=true;graph.cables=graph.cables.filter(c=>!c.a.startsWith(id+":")&&!c.b.startsWith(id+":"));return validateGraph(graph);
  }
  function restoreNode(raw,id){
    const graph=validateGraph(raw),node=graph.nodes.find(n=>n.id===id);if(!node)throw Error("Unknown component.");
    if(!node.stored)return graph;
    if(graph.nodes.filter(n=>!n.stored).length>=12)throw Error("此工作台最多放置 12 個設備或元件。");
    Object.assign(node,freePosition(graph,node.type),{stored:false});return validateGraph(graph);
  }
  function defaultGraph(preset="vna"){
    if(!["vna","spectrum","empty"].includes(preset))throw Error("Unknown bench preset.");
    const graph={schema,nodes:[],cables:[]};if(preset==="empty")return graph;
    const nodes=[{id:"vna-1",type:"vna",x:-4,z:-1.7},{id:"sa-1",type:"sa",x:0,z:-1.7},{id:"sg-1",type:"sg",x:4,z:-1.7},{id:"amp-1",type:"amp",x:-2,z:1.4,profile:"balanced"},{id:"attenuator-1",type:"attenuator",x:1,z:1.4,lossDb:10},{id:"load-1",type:"load",x:3.5,z:1.4}];
    if(preset==="vna")return validateGraph({schema,nodes,cables:[{id:"cable-1",a:"vna-1:p1",b:"amp-1:in"},{id:"cable-2",a:"amp-1:out",b:"vna-1:p2"}]});
    return validateGraph({schema,nodes,cables:[{id:"cable-1",a:"sg-1:out",b:"amp-1:in"},{id:"cable-2",a:"amp-1:out",b:"sa-1:in"}]});
  }
  function cableSettings(raw){
    const model=raw.model??"custom",lengthM=raw.lengthM??0,lossDbPerMAt1GHz=raw.lossDbPerMAt1GHz??0,velocityFactor=model==="lmr195"?.8:raw.velocityFactor??.66;
    if(!["custom","lmr195"].includes(model))throw Error("Unknown cable model.");
    if(!Number.isFinite(lengthM)||lengthM<0||lengthM>100)throw Error("Cable length must be finite and 0–100 m.");
    if(!Number.isFinite(lossDbPerMAt1GHz)||lossDbPerMAt1GHz<0||lossDbPerMAt1GHz>10)throw Error("Cable loss must be finite and 0–10 dB/m at 1 GHz.");
    if(!Number.isFinite(velocityFactor)||velocityFactor<.1||velocityFactor>1)throw Error("Cable velocity factor must be finite and 0.1–1.");
    return {model,lengthM,lossDbPerMAt1GHz,velocityFactor};
  }
  // Manufacturer typical loss at 25 C, VSWR 1; linear interpolation is our assumption.
  // https://timesmicrowave.com/wp-content/uploads/2022/06/lmr-195-datasheet.pdf
  const lmr195Attenuation=[[900,36.5],[1500,47.7],[1800,52.5],[2000,55.4],[2500,62.4],[5800,98.1]];
  function lmr195Loss(frequencyHz){
    const mhz=frequencyHz/1e6;
    if(mhz<900||mhz>5800)throw Error("LMR-195 interpolation supports 900–5800 MHz; no extrapolation.");
    const i=lmr195Attenuation.findIndex(point=>point[0]>=mhz);
    if(i===0)return lmr195Attenuation[0][1]/100;
    const [f0,l0]=lmr195Attenuation[i-1],[f1,l1]=lmr195Attenuation[i];return (l0+(l1-l0)*(mhz-f0)/(f1-f0))/100;
  }
  function cableNetwork(raw,frequencyHz){
    if(!Number.isFinite(frequencyHz)||frequencyHz<=0)throw Error("Cable frequency must be positive and finite.");
    const cable=cableSettings(raw),lossDb=cable.lengthM===0?0:cable.lengthM*(cable.model==="lmr195"?lmr195Loss(frequencyHz):cable.lossDbPerMAt1GHz*Math.sqrt(frequencyHz/1e9)),delaySeconds=cable.lengthM/(299792458*cable.velocityFactor),angle=-2*Math.PI*frequencyHz*delaySeconds;
    const magnitude=10**(-lossDb/20),t=[magnitude*Math.cos(angle),magnitude*Math.sin(angle)];
    return {s11:[0,0],s21:t,s12:t.slice(),s22:[0,0],lossDb,delaySeconds,phaseDeg:angle*180/Math.PI};
  }
  const compressionConstant=10**.1-1;
  const nonlinearNote="Apparent fundamental gain, not linear S parameters: opt-in teaching compression; feed-forward stage power; unchanged phase, reflections and reverse isolation; no harmonics, AM/PM or self-consistent nonlinear mismatch solve.";
  // P1dB defines a one-decibel departure from small-signal gain; this smooth law is a teaching assumption.
  // https://helpfiles.keysight.com/csg/pxivna/Tutorials/Gain_Comp.htm
  function networkFor(route,dataset,frequencyHz,powerDbm=null,enforceLimit=true){
    let total=thru(),runningPowerDbm=powerDbm;const amplifiers=[];
    for(const entry of route.components){const n=entry.node;let s;
      if(n.type==="cable")s=cableNetwork(n,frequencyHz);
      else if(n.type==="phase_shifter"){const angle=n.phaseDeg*Math.PI/180,t=[Math.cos(angle),Math.sin(angle)];s={s11:[0,0],s21:t,s12:t.slice(),s22:[0,0]};}
      else if(n.type==="amp"){
        s=core.sampleDut(dataset,n.profile,frequencyHz);
        const smallGainDb=core.db(s.s21),forward=!entry.reverse,active=runningPowerDbm!==null;
        const compressionDb=n.compression&&forward&&active?10*Math.log10(1+compressionConstant*10**((runningPowerDbm-n.p1dbInputDbm)/10)):0;
        const gainDb=forward?smallGainDb-compressionDb:core.db(s.s12),limitExceeded=!!(n.compression&&forward&&active&&runningPowerDbm>n.maxInputDbm);
        const diagnostic={id:n.id,direction:forward?"forward":"reverse",compressionEnabled:n.compression,inputDbm:runningPowerDbm,outputDbm:active?runningPowerDbm+gainDb:null,compressionDb,gainDb,p1dbInputDbm:n.p1dbInputDbm,maxInputDbm:n.maxInputDbm,saturationDbm:smallGainDb+n.p1dbInputDbm-10*Math.log10(compressionConstant),limitExceeded};
        amplifiers.push(diagnostic);
        if(limitExceeded&&enforceLimit){diagnostic.outputDbm=null;const error=Error(`AMPLIFIER MODEL_LIMIT: ${n.id} input ${runningPowerDbm.toFixed(3)} dBm exceeds ${n.maxInputDbm} dBm; no damage prediction.`);error.code="AMPLIFIER_MODEL_LIMIT";error.amplifier=diagnostic;error.amplifiers=amplifiers;throw error;}
        if(compressionDb){const factor=10**(-compressionDb/20);s={...s,s21:s.s21.map(v=>v*factor)};}
      }
      else{const t=10**(-n.lossDb/20);s={s11:[0,0],s21:[t,0],s12:[t,0],s22:[0,0]};}
      const oriented=entry.reverse?reverse(s):s;
      if(runningPowerDbm!==null)runningPowerDbm+=core.db(oriented.s21);
      total=cascade(total,oriented);
    }
    return {...total,amplifiers};
  }
  function bidirectionalNetwork(route,dataset,frequencyHz,powerDbm=null,enforceLimit=true){
    const forward=networkFor(route,dataset,frequencyHz,powerDbm,enforceLimit),backwardRoute={...route,components:route.components.slice().reverse().map(entry=>({...entry,reverse:!entry.reverse}))};
    const backward=networkFor(backwardRoute,dataset,frequencyHz,powerDbm,enforceLimit);
    return {s11:forward.s11,s21:forward.s21,s12:backward.s21,s22:backward.s11,amplifiers:forward.amplifiers,reverseAmplifiers:backward.amplifiers};
  }
  const sumDbm=values=>{const maximum=Math.max(...values);return maximum===-Infinity?null:maximum+10*Math.log10(values.reduce((sum,p)=>sum+10**((p-maximum)/10),0));};
  const distortionModel="Teaching power-only spectral redistribution; harmonics mode emits one carrier plus H2/H3; two-tone mode emits two carriers plus near-carrier IM3 only (no two-tone harmonics or IM2). IIP3=P1dB+10 dB; H2/H3 anchors -35/-40 dBc at P1dB; caps -10 dBc harmonics/-6 dBc IM3. Common compression uses total incident drive. All emitted powers share a normalization budget equal to compressed fundamental total. No waveform phase, AM/PM, harmonics above third, or manufacturer distortion claim.";
  // Product locations and weak-drive cubic growth: Keysight IMD application note.
  // https://www.keysight.com/gb/en/assets/7018-01651/application-notes/5989-7265.pdf
  // Anchors, IP3 offset, caps and power redistribution are explicit teaching assumptions.
  function spectralNetwork(route,dataset,settings){
    const fail=message=>{const error=Error("SPECTRAL MODEL_LIMIT: "+message);error.code="SPECTRAL_MODEL_LIMIT";throw error;};
    const amps=route.components.filter(e=>e.node.type==="amp");
    if(amps.length!==1||amps[0].reverse||!amps[0].node.compression)fail("distortion modes require exactly one forward, compression-enabled amplifier.");
    const ampEntry=amps[0],n=ampEntry.node,index=route.components.indexOf(ampEntry),before=route.components.slice(0,index),after=route.components.slice(index+1);
    const carrierFrequencies=settings.spectralMode==="two-tone"?[settings.frequencyHz-settings.toneSpacingHz/2,settings.frequencyHz+settings.toneSpacingHz/2]:[settings.frequencyHz];
    if(carrierFrequencies.some(f=>f<1e9||f>3e9))fail("all input carriers must lie within 1–3 GHz.");
    const passiveGain=(entries,f)=>-entries.reduce((loss,e)=>loss+(e.node.type==="cable"?cableNetwork(e.node,f).lossDb:e.node.type==="phase_shifter"?0:e.node.lossDb),0);
    const carriers=carrierFrequencies.map((f,i)=>({frequencyHz:f,inputDbm:settings.powerDbm+passiveGain(before,f),gainDb:core.db(core.sampleDut(dataset,n.profile,f).s21),label:carrierFrequencies.length===1?"Fundamental":`Tone ${i+1}`}));
    const inputDbm=sumDbm(carriers.map(c=>c.inputDbm)),compressionDb=10*Math.log10(1+compressionConstant*10**((inputDbm-n.p1dbInputDbm)/10));
    const budgetDbm=sumDbm(carriers.map(c=>c.inputDbm+c.gainDb))-compressionDb;
    const gainDb=budgetDbm-inputDbm,limitExceeded=inputDbm>n.maxInputDbm;
    const diagnostic={id:n.id,direction:"forward",compressionEnabled:true,inputDbm,outputDbm:budgetDbm,compressionDb,gainDb,p1dbInputDbm:n.p1dbInputDbm,maxInputDbm:n.maxInputDbm,saturationDbm:gainDb+compressionDb+n.p1dbInputDbm-10*Math.log10(compressionConstant),limitExceeded};
    if(limitExceeded&&settings.outputEnabled){diagnostic.outputDbm=null;const error=Error(`AMPLIFIER MODEL_LIMIT: ${n.id} total incident input ${inputDbm.toFixed(3)} dBm exceeds ${n.maxInputDbm} dBm; no damage prediction.`);error.code="AMPLIFIER_MODEL_LIMIT";error.amplifier=diagnostic;error.amplifiers=[diagnostic];throw error;}
    if(settings.spectralMode==="two-tone"&&2*carrierFrequencies[0]-carrierFrequencies[1]<=0)fail("two-tone spacing must keep modeled IM3 products at positive frequencies; no spectral folding is modeled.");
    const lines=carriers.map(c=>({frequencyHz:c.frequencyHz,powerDbm:c.inputDbm+c.gainDb-compressionDb,label:c.label}));
    if(settings.spectralMode==="harmonics"){
      const c=carriers[0],fundamental=lines[0].powerDbm;
      for(const [order,anchor] of [[2,-35],[3,-40]])lines.push({frequencyHz:order*c.frequencyHz,powerDbm:Math.min(fundamental-10,fundamental+anchor+(order-1)*(c.inputDbm-n.p1dbInputDbm)),label:`H${order}`});
    }else{
      const iip3=n.p1dbInputDbm+10;
      for(const [i,j] of [[0,1],[1,0]]){const c=carriers[i],other=carriers[j];lines.push({frequencyHz:2*c.frequencyHz-other.frequencyHz,powerDbm:Math.min(lines[i].powerDbm-6,2*c.inputDbm+other.inputDbm+c.gainDb-2*iip3),label:i===0?"IM3 lower":"IM3 upper"});}
    }
    const normalizationDb=sumDbm(lines.map(t=>t.powerDbm))-budgetDbm;
    const grouped=new Map();for(const line of lines){const key=line.frequencyHz,previous=grouped.get(key),powerDbm=line.powerDbm-normalizationDb;grouped.set(key,previous?{frequencyHz:key,powerDbm:sumDbm([previous.powerDbm,powerDbm]),label:previous.label+" + "+line.label}:{...line,powerDbm});}
    const tones=[],outOfBandTones=[];
    for(const line of grouped.values()){
      if(line.frequencyHz<9000||line.frequencyHz>3e9){outOfBandTones.push({frequencyHz:line.frequencyHz,upperBoundPowerDbm:line.powerDbm,label:line.label});continue;}
      // LMR-195 has no supported interpolation below 900 MHz. Do not invent loss.
      if(after.some(e=>e.node.type==="cable"&&e.node.model==="lmr195"&&e.node.lengthM>0)&&line.frequencyHz<900e6)fail("an in-band product is outside the output cable attenuation model (900–5800 MHz).");
      tones.push({...line,powerDbm:line.powerDbm+passiveGain(after,line.frequencyHz)});
    }
    tones.sort((a,b)=>a.frequencyHz-b.frequencyHz);
    const inBandPowerDbm=sumDbm(tones.map(t=>t.powerDbm)),totalPowerDbm=sumDbm([...tones.map(t=>t.powerDbm),...outOfBandTones.map(t=>t.upperBoundPowerDbm)]);
    return {tones,outOfBandTones,inBandPowerDbm,totalPowerDbm,powerDbm:totalPowerDbm,totalPowerIsUpperBound:outOfBandTones.length>0,spectralMode:settings.spectralMode,toneSpacingHz:settings.toneSpacingHz,distortionModel,normalizationDb,dutOutputBudgetDbm:budgetDbm,amplifiers:[diagnostic],nonlinear:true,hypothetical:!settings.outputEnabled,gainDb:totalPowerDbm-sumDbm(carriers.map(()=>settings.powerDbm))};
  }
  function measurementSettings(raw={}){
    const frequencyHz=raw.frequencyHz??2e9,powerDbm=raw.powerDbm??-30,outputEnabled=raw.outputEnabled??false,spectralMode=raw.spectralMode??"single",toneSpacingHz=raw.toneSpacingHz??20e6;
    if(!["single","harmonics","two-tone"].includes(spectralMode))throw Error("Unknown spectral mode.");
    if(!Number.isFinite(toneSpacingHz)||toneSpacingHz<=0||toneSpacingHz>2e9)throw Error("Tone spacing must be positive, finite and at most 2 GHz.");
    if(typeof frequencyHz!=="number"||!Number.isFinite(frequencyHz)||frequencyHz<=0)throw Error("CW frequency must be positive and finite.");
    if(typeof powerDbm!=="number"||!Number.isFinite(powerDbm)||powerDbm<-160||powerDbm>50)throw Error("Teaching source power must be −160 to +50 dBm.");
    if(typeof outputEnabled!=="boolean")throw Error("Output enable must be boolean.");return {frequencyHz,powerDbm,outputEnabled,spectralMode,toneSpacingHz};
  }
  function vnaRoute(graph){const node=graph.nodes.find(n=>!n.stored&&n.type==="vna");if(!node)return {node:null,complete:false,path:[],components:[],message:"工作台上沒有 VNA。"};const route=walk(graph,`${node.id}:p1`);return {...route,node,complete:route.complete&&route.terminal===`${node.id}:p2`,message:route.complete&&route.terminal!==`${node.id}:p2`?"請把 VNA Port 1 經 DUT 接回同一台 VNA Port 2。":route.message};}
  function reflectionAt(raw,dataset,rawSettings={}){
    const graph=validateGraph(raw),settings=measurementSettings(rawSettings),source=rawSettings.source??(graph.nodes.some(n=>!n.stored&&n.type==="vna")?"vna":"sg");
    if(!["vna","sg"].includes(source))throw Error("Reflection source must be vna or sg.");
    const node=graph.nodes.find(n=>!n.stored&&n.type===source),base={supported:false,source,frequencyHz:settings.frequencyHz,sourceEnabled:settings.outputEnabled,path:[],gamma:null,reflectedFraction:null};
    if(!node)return {...base,message:"桌面沒有所選的反射觀察來源。"};
    const route=walk(graph,node.id+(source==="vna"?":p1":":out"));base.path=route.path;base.sourceId=node.id;
    if(route.components.some(c=>c.node.type==="amp"))return {...base,message:"反射觀察目前只支援被動線材、衰減器與終端；不以小訊號放大器推算反射功率。"};
    const terminal=endpoint(graph,route.terminal).node;
    if(route.complete&&terminal.type!=="load")return {...base,message:"請將所選來源接到 termination；完整雙埠電路請使用 VNA Single。"};
    const termination=route.complete?terminal.termination:"open",resistanceOhm=termination==="resistive"?terminal.resistanceOhm:termination==="matched"?50:termination==="short"?0:null;
    const loadGamma=termination==="open"?1:termination==="short"?-1:termination==="matched"?0:(resistanceOhm-50)/(resistanceOhm+50),network=networkFor(route,dataset,settings.frequencyHz);
    const gamma=add(network.s11,div(mul(mul(network.s12,[loadGamma,0]),network.s21),sub([1,0],mul(network.s22,[loadGamma,0]))));
    const reflectedFraction=Math.min(1,core.magnitude(gamma)**2),incidentPowerMw=settings.outputEnabled?10**(settings.powerDbm/10):null,reflectedPowerMw=incidentPowerMw===null?null:incidentPowerMw*reflectedFraction;
    const cableValues=route.components.filter(c=>c.node.type==="cable").map(c=>cableNetwork(c.node,settings.frequencyHz)),delaySeconds=cableValues.reduce((sum,c)=>sum+c.delaySeconds,0);
    const oneWayLossDb=cableValues.reduce((sum,c)=>sum+c.lossDb,0)+route.components.filter(c=>c.node.type==="attenuator").reduce((sum,c)=>sum+c.node.lossDb,0);
    return {...base,supported:true,termination,resistanceOhm,gamma,loadGamma:[loadGamma,0],reflectedFraction,phaseDeg:reflectedFraction===0?null:core.phase(gamma),returnLossDb:reflectedFraction===0?null:-10*Math.log10(reflectedFraction),oneWayLossDb,delaySeconds,roundTripDelaySeconds:2*delaySeconds,
      incidentPowerDbm:settings.outputEnabled?settings.powerDbm:null,reflectedPowerDbm:reflectedPowerMw>0?10*Math.log10(reflectedPowerMw):null,incidentPowerMw,reflectedPowerMw,
      message:"解析反射觀察 · 來源端參考面 · 非 VNA 接收器捕獲；RF OFF 時只顯示網路性質。"};
  }
  function reflectionSweep(raw,dataset,options={}){
    const startHz=options.startHz??1e9,stopHz=options.stopHz??3e9,points=options.points??161;
    if(!Number.isFinite(startHz)||!Number.isFinite(stopHz)||startHz<=0||stopHz<=startHz||!Number.isInteger(points)||points<2||points>1001)throw Error("Reflection sweep needs positive ascending frequencies and 2–1001 points.");
    return Array.from({length:points},(_,i)=>reflectionAt(raw,dataset,{...options,frequencyHz:startHz+(stopHz-startHz)*i/(points-1)}));
  }
  function analyze(raw,dataset,rawSettings={}){
    const graph=validateGraph(raw),settings=measurementSettings(rawSettings),warnings=[],route=vnaRoute(graph);
    let vna={connected:false,status:"disconnected",message:route.message,path:route.path,nodeId:route.node?.id??null,profile:null};
    if(route.complete){try{const s=bidirectionalNetwork(route,dataset,settings.frequencyHz,measurementSettings({powerDbm:rawSettings.vnaPowerDbm??-20}).powerDbm),profiles=route.components.filter(c=>c.node.type==="amp").map(c=>c.node.profile);vna={connected:true,status:"connected",message:"完整雙埠接線 · 50 Ω 參考面 · 含線材損耗與延遲",path:route.path,nodeId:route.node.id,profile:profiles.length===1?profiles[0]:null,gainDb:core.db(s.s21),s,amplifiers:s.amplifiers,reverseAmplifiers:s.reverseAmplifiers,nonlinear:route.components.some(c=>c.node.type==="amp"&&c.node.compression)};}catch(error){vna={...vna,wired:true,status:"model-limit",modelLimit:true,message:error.message,amplifiers:error.amplifiers??[]};}}
    const sa=graph.nodes.find(n=>!n.stored&&n.type==="sa");let spectrum={connected:false,status:"disconnected",message:sa?"請把 SG OUT 經元件接到 SA RF IN。":"工作台上沒有 Spectrum Analyzer。",path:[],nodeId:sa?.id??null,frequencyHz:settings.frequencyHz,powerDbm:null,sourceEnabled:false};
    if(sa){for(const sg of graph.nodes.filter(n=>!n.stored&&n.type==="sg")){const p=walk(graph,`${sg.id}:out`);if(!p.complete||p.terminal!==`${sa.id}:in`)continue;try{if(settings.spectralMode!=="single"){spectrum={connected:true,status:settings.outputEnabled?"connected":"source-off",message:settings.outputEnabled?"教學非線性頻譜 · 每音功率 · 總入射功率壓縮":"接線完整，RF OFF；頻譜診斷為假設開啟後的模型值。",path:p.path,nodeId:sa.id,sourceId:sg.id,frequencyHz:settings.frequencyHz,sourceEnabled:settings.outputEnabled,...spectralNetwork(p,dataset,settings)};}else{const s=networkFor(p,dataset,settings.frequencyHz,settings.powerDbm,settings.outputEnabled),gainDb=core.db(s.s21);spectrum={connected:true,status:settings.outputEnabled?"connected":"source-off",message:settings.outputEnabled?(p.components.some(c=>c.node.type==="amp"&&c.node.compression)?"CW 鏈路 · 教學基頻壓縮近似":"匹配 CW 鏈路 · 線性小訊號模型"):"接線完整，Signal Generator RF Output 為 OFF。",path:p.path,nodeId:sa.id,sourceId:sg.id,frequencyHz:settings.frequencyHz,powerDbm:gainDb===null?null:settings.powerDbm+gainDb,sourceEnabled:settings.outputEnabled,gainDb,s,amplifiers:s.amplifiers,nonlinear:p.components.some(c=>c.node.type==="amp"&&c.node.compression),hypothetical:!settings.outputEnabled};}}catch(error){spectrum={...spectrum,connected:true,status:"model-limit",modelLimit:true,sourceEnabled:settings.outputEnabled,message:error.message,path:p.path,amplifiers:error.amplifiers??[]};}break;}}
    if(vna.connected&&route.components.some(c=>c.reverse&&c.node.type==="amp"))warnings.push("放大器反向接線：前向量測現在看到原放大器的 S12。");
    if(spectrum.connected&&spectrum.powerDbm>10)warnings.push("到達 SA 的基頻功率較高；SA 面板會依目前接收器設定另行檢查輸入限制。可加入輸出衰減器比較。");
    if(vna.status==="model-limit")warnings.push(vna.message);if(spectrum.status==="model-limit")warnings.push(spectrum.message);
    return {vna,spectrum,reflection:reflectionAt(graph,dataset,rawSettings),warnings,assumptions:"50-ohm matched instrument endpoints; matched cables with specified loss and velocity; LMR-195 typical table interpolation or custom square-root-frequency attenuation; no cable thermal or connector effects; full complex two-port cascade; original small-signal DUT data; opt-in teaching gain compression with feed-forward power only; optional single-carrier H2/H3 or two-carrier IM3 power spectra; no waveform phase, AM/PM, higher-order products or hardware I/O."};
  }
  function makeVnaDataset(raw,dataset,powerDbm){
    const graph=validateGraph(raw),route=vnaRoute(graph);if(!route.complete)throw Error(route.message||"Complete VNA P1 → circuit → P2 before measuring.");
    const nonlinear=route.components.some(c=>c.node.type==="amp"&&c.node.compression);
    function build(power,options={}){
      if(power!==null)power=measurementSettings({powerDbm:power}).powerDbm;
      const frequencies=options.frequencies;
      if(frequencies!==undefined&&(!Array.isArray(frequencies)||!frequencies.length||frequencies.some(f=>!Number.isFinite(f)||f<=0)))throw Error("Power evaluation frequencies must be a nonempty finite positive array.");
      if(frequencies)for(const f of frequencies)bidirectionalNetwork(route,dataset,f,power);
      const values=Object.fromEntries(names.map(n=>[n,[]]));
      for(let i=0;i<dataset.points;i++){
        const f=(dataset.start_mhz+i*dataset.step_mhz)*1e6,s=bidirectionalNetwork(route,dataset,f,power,frequencies===undefined);
        for(const n of names)values[n].push(s[n]);
      }
      return {...dataset,model:nonlinear?nonlinearNote:"Connected bench circuit; Python amplifier samples plus complex cascade",profiles:{balanced:values,high_gain:Object.fromEntries(names.map(n=>[n,values[n].map(c=>c.slice())]))},bench:{schema,path:route.path,graph,nonlinear,powerDbm:power,modelNote:nonlinear?nonlinearNote:"Linear small-signal complex two-port cascade",profileSelection:"Both dataset profile keys represent this exact connected circuit; amplifier profiles belong to bench nodes."}};
    }
    const base=build(powerDbm===undefined?null:powerDbm);base.atPower=(power,options)=>build(power,options);return base;
  }
  function spectrumTrace(result,{centerHz,spanHz,points=401}={}){
    const spectrum=result.spectrum??result;centerHz=centerHz??spectrum.frequencyHz;spanHz=spanHz??1e8;
    if(!Number.isFinite(centerHz)||!Number.isFinite(spanHz)||spanHz<=0||!Number.isInteger(points)||points<3||points>10001)throw Error("Spectrum display needs finite center/span and 3–10001 points.");
    const frequencies=Array.from({length:points},(_,i)=>centerHz-spanHz/2+spanHz*i/(points-1)),rbwHz=spanHz/80,noiseFloorDbm=-110,noiseW=10**((noiseFloorDbm-30)/10),active=spectrum.connected&&spectrum.sourceEnabled&&Number.isFinite(spectrum.powerDbm),powerDbm=frequencies.map(f=>{const toneW=active?10**((spectrum.powerDbm-30)/10)*Math.exp(-4*Math.LN2*((f-spectrum.frequencyHz)/rbwHz)**2):0;return 10*Math.log10(noiseW+toneW)+30;});
    return {frequencies,powerDbm,rbwHz,noiseFloorDbm,sourceEnabled:!!active,model:"Illustrative Gaussian resolution response, −110 dBm display floor; not a calibrated SA or broadband-noise model."};
  }
  const api={catalog,schema,defaultGraph,validateGraph,connect,disconnect,addNode,removeNode,stowNode,restoreNode,analyze,makeVnaDataset,spectrumTrace,reflectionAt,reflectionSweep,cableNetwork,cascade,reverse,thru};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.BenchCore=api;
})(globalThis);
