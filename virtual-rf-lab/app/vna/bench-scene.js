/* Original, schematic lab geometry. No vendor artwork or measured screen data.
 * Three.js 0.186.0, unmodified MIT modules: see vendor/three-provenance.json.
 * Public API: new BenchScene(container, {onPort,onSelect,onMove,onError}).
 * onMove commits (nodeId,x,z) on drag release; rendering while dragging is local.
 */
import * as THREE from './vendor/three.module.js';

const TYPES = {
  vna: { label:'VNA', title:'KEYSIGHT E5063A', subtitle:'ENA · OPTION 265', color:0x59d1ef, w:3.25, h:1.65, d:1.7, ports:['p1','p2'] },
  sa: { label:'SA', title:'RIGOL RSA3030N', subtitle:'GPSA · RSA3000-PA', color:0xf4b65e, w:2.85, h:1.56, d:.94, ports:['in'] },
  sg: { label:'SG', title:'SIGNAL GENERATOR', subtitle:'GENERIC LEARNING MODEL', color:0x7e9bff, w:2.6, h:1.35, d:1.5, ports:['out'] },
  amp: { label:'AMP', title:'TEACHING AMPLIFIER', subtitle:'SYNTHETIC DUT', color:0xe87972, w:1.45, h:.55, d:.95, ports:['in','out'] },
  phase_shifter: { label:'PHASE', title:'PHASE SHIFTER', subtitle:'IDEAL · FIXED PHASE', color:0x9bd4cb, w:1.25, h:.48, d:.8, ports:['in','out'] },
  attenuator: { label:'ATT', title:'ATTENUATOR', subtitle:'MATCHED · 50 Ω', color:0xb9adf1, w:1.1, h:.45, d:.7, ports:['in','out'] },
  load: { label:'LOAD', title:'50 Ω LOAD', subtitle:'IDEAL TERMINATION', color:0x9aaab5, w:.8, h:.48, d:.7, ports:['in'] },
};
const clamp = (n,lo,hi) => Math.min(hi,Math.max(lo,n));
const colorHex = n => '#'+n.toString(16).padStart(6,'0');
const setStyle = (node,values) => Object.assign(node.style,values);
const material = (color,options={}) => new THREE.MeshStandardMaterial({color,roughness:.42,metalness:.3,...options});
const axisY = new THREE.Vector3(0,1,0);

function mesh(group,geometry,mat,position=[0,0,0]) {
  const object=new THREE.Mesh(geometry,mat);object.position.set(...position);
  object.castShadow=true;object.receiveShadow=true;group.add(object);return object;
}
function box(group,w,h,d,mat,position) { return mesh(group,new THREE.BoxGeometry(w,h,d),mat,position); }
function roundedBody(w,h,d,r=.055) {
  const x=-w/2,y=0,s=new THREE.Shape();
  s.moveTo(x+r,y);s.lineTo(x+w-r,y);s.quadraticCurveTo(x+w,y,x+w,y+r);
  s.lineTo(x+w,y+h-r);s.quadraticCurveTo(x+w,y+h,x+w-r,y+h);
  s.lineTo(x+r,y+h);s.quadraticCurveTo(x,y+h,x,y+h-r);
  s.lineTo(x,y+r);s.quadraticCurveTo(x,y,x+r,y);
  const g=new THREE.ExtrudeGeometry(s,{depth:d-.035,bevelEnabled:true,bevelSize:.018,bevelThickness:.018,bevelSegments:2,steps:1,curveSegments:3});
  g.translate(0,0,-d/2+.018);return g;
}
function textureCanvas(width,height,paint) {
  const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
  const ctx=canvas.getContext('2d');paint(ctx,width,height);
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
  texture.anisotropy=4;return texture;
}
function textPlate(group,width,height,position,title,subtitle,color='#dce7ed',background='#202830') {
  const texture=textureCanvas(1024,256,(c,w,h)=>{
    c.fillStyle=background;c.fillRect(0,0,w,h);c.fillStyle=color;c.font='600 68px Arial, sans-serif';
    c.textBaseline='middle';c.fillText(title,30,87,964);c.fillStyle='#9daebc';c.font='38px Arial, sans-serif';c.fillText(subtitle,30,181,964);
  });
  const surface=mesh(group,new THREE.PlaneGeometry(width,height),new THREE.MeshBasicMaterial({map:texture}),position);
  surface.castShadow=false;return surface;
}
function rsaKeyTexture() {
  // Original schematic key artwork; labels follow RSA3000 User Guide 1-8/1-9.
  return textureCanvas(600,520,(c,w,h)=>{
    c.fillStyle='#a4b0bb';c.fillRect(0,0,w,h);
    const rows=[['FREQ','SPAN','AMPT'],['BW','Sweep','Trace'],['Marker','Peak','Mkr →'],['Mode','Cont','Single']];
    rows.forEach((row,r)=>row.forEach((name,k)=>{
      const x=10+k*196,y=10+r*126;c.fillStyle=r===3&&k===2?'#4b697a':'#4e5b68';c.fillRect(x,y,180,103);
      c.fillStyle='#edf2f6';c.font='26px Arial';c.textAlign='center';c.fillText(name,x+90,y+62,168);
    }));
  });
}
function screenState(type,readouts) {
  const f=Number.isFinite(readouts.frequencyHz)?readouts.frequencyHz:null;
  if(type==='sg')return {frequencyHz:f,powerDbm:Number.isFinite(readouts.powerDbm)?readouts.powerDbm:null,on:readouts.outputEnabled===true};
  if(type==='vna')return {protection:!!readouts.vna?.protection,frequencyHz:f,waiting:!readouts.vna,connected:readouts.vna?.connected===true,gainDb:readouts.vna?.gainDb??null,s11:readouts.vna?.s?.s11??null};
  const capture=readouts.saCapture;
  return {waiting:!capture,settings:capture?.settings??readouts.saSettings??{},frequencies:capture?.frequencies??[],powerDbm:capture?.powerDbm??[],
    connected:capture?.input?.connected===true,on:capture?.input?.sourceEnabled===true,marker:capture?.marker??null,
    detector:capture?.metadata?.detector??null,traceMode:capture?.metadata?.traceMode??'CLEAR',traceCount:capture?.metadata?.traceCount??0,warnings:capture?.metadata?.warnings??[]};
}
function paintSaScreen(c,w,h,accent,state) {
  const settings=state.settings,number=(value,digits=1)=>Number.isFinite(value)?value.toFixed(digits):'—';
  const held=['MAX','MIN','VIEW'].includes(state.traceMode),traceLabel={MAX:'MAX HOLD',MIN:'MIN HOLD',VIEW:'VIEW'}[state.traceMode]??state.traceMode;
  const frequency=value=>!Number.isFinite(value)?'—':Math.abs(value)>=1e9?number(value/1e9,5)+' GHz':Math.abs(value)>=1e6?number(value/1e6,3)+' MHz':Math.abs(value)>=1e3?number(value/1e3,3)+' kHz':number(value,0)+' Hz';
  const ref=Number.isFinite(settings.refLevelDbm)?settings.refLevelDbm:0,scale=Number.isFinite(settings.scaleDb)&&settings.scaleDb>0?settings.scaleDb:10;
  const frequencies=state.frequencies,powers=state.powerDbm,hasTrace=frequencies.length>1&&frequencies.length===powers.length;
  const x0=64,y0=110,pw=w-87,ph=214,start=hasTrace?frequencies[0]:settings.startHz,stop=hasTrace?frequencies.at(-1):settings.stopHz;
  const xAt=f=>x0+clamp((f-start)/(stop-start),0,1)*pw,yAt=p=>y0+clamp((ref-p)/(scale*10),0,1)*ph;
  c.fillStyle='#090e17';c.fillRect(0,0,w,h);c.fillStyle='#dde5ee';c.font='bold 24px Arial';c.fillText('RSA3030N',20,30);
  c.fillStyle=accent;c.font='22px Arial';c.fillText('GPSA',232,30);c.fillStyle='#91a5b8';c.font='19px Arial';c.fillText('SYNTHETIC',589,30);
  c.fillStyle='#c0ccd8';c.font='21px Arial';c.fillText('Ref '+number(ref)+' dBm',20,61);c.fillText(number(scale)+' dB/div',242,61);
  c.fillStyle='#8ea3b6';c.font='19px Arial';c.fillText('Att '+number(settings.attenuationDb,0)+' dB  ·  PA '+(settings.preamp?'ON':'OFF'),460,61,284);
  const marker=state.marker,marked=hasTrace&&Number.isFinite(marker?.frequencyHz)&&Number.isFinite(marker?.powerDbm);
  const markerNumber=Number.isInteger(marker?.number)&&marker.number>=1&&marker.number<=8?marker.number:1;
  const delta=marked&&marker.mode==='DELTA'&&Number.isFinite(marker.deltaHz)&&Number.isFinite(marker.deltaDb);
  const markerText=marked?(delta?'Δ'+markerNumber+'  '+frequency(marker.deltaHz)+'   '+number(marker.deltaDb,2)+' dB':'M'+markerNumber+'  '+frequency(marker.frequencyHz)+'   '+number(marker.powerDbm,2)+' dBm'):'';
  c.fillStyle=marked?accent:'#92a3b2';c.font='20px Arial';
  c.fillText(marked?markerText:state.waiting?'WAITING · acquire a sweep':!state.connected?'NO SIGNAL PATH · '+(held?'held history':'receiver noise'):!state.on?'RF OFF · '+(held?'held history':'receiver noise'):String(state.detector??'TRACE 1'),20,91,724);
  c.strokeStyle='#263344';c.lineWidth=1;
  for(let i=0;i<=10;i++){
    c.beginPath();c.moveTo(x0+i*pw/10,y0);c.lineTo(x0+i*pw/10,y0+ph);c.stroke();
    c.beginPath();c.moveTo(x0,y0+i*ph/10);c.lineTo(x0+pw,y0+i*ph/10);c.stroke();
    if(i%2===0){c.fillStyle='#7d93a8';c.font='16px Arial';c.fillText(number(ref-scale*i,0),6,y0+i*ph/10+5,53);}
  }
  if(hasTrace&&stop>start){
    c.strokeStyle=accent;c.lineWidth=2;c.beginPath();let drawing=false;
    for(let i=0;i<powers.length;i++){
      if(!Number.isFinite(powers[i])||!Number.isFinite(frequencies[i])){drawing=false;continue;}
      const x=xAt(frequencies[i]),y=yAt(powers[i]);drawing?c.lineTo(x,y):c.moveTo(x,y);drawing=true;
    }c.stroke();
    if(marked&&marker.frequencyHz>=start&&marker.frequencyHz<=stop){const x=xAt(marker.frequencyHz),y=yAt(marker.powerDbm);c.fillStyle='#ffe8a4';c.beginPath();c.moveTo(x,y-3);c.lineTo(x-6,y-14);c.lineTo(x+6,y-14);c.closePath();c.fill();}
  }
  c.fillStyle='#a8baca';c.font='19px Arial';c.fillText('RBW '+frequency(settings.rbwHz)+'   VBW '+frequency(settings.vbwHz),20,354,724);
  c.fillStyle='#8c9fb2';c.font='18px Arial';c.fillText('Center '+frequency(settings.centerHz)+'   Span '+frequency(settings.spanHz),20,382,724);
  c.fillStyle=state.warnings.length?'#efbd77':'#627b90';c.font='16px Arial';
  c.fillText(held?traceLabel+' · HELD HISTORY · '+state.traceCount+' SWEEPS'+(state.warnings.length?' · WARNING':''):state.warnings.length?'MODEL WARNINGS · SEE INSTRUMENT PANEL':'GPSA LEARNING MODEL · LIVE ACQUIRED TRACE',20,409,724);
}
function paintScreen(c,w,h,type,accent,state) {
  if(type==='sa'){paintSaScreen(c,w,h,accent,state);return;}
  const number=(value,digits=2)=>Number.isFinite(value)?value.toFixed(digits):'—';
  c.fillStyle='#08121b';c.fillRect(0,0,w,h);c.fillStyle='#8ba1b2';c.font='23px Arial';
  c.fillText(type==='vna'?'ENA · S-PARAMETERS':'SG · GENERIC LEARNING',24,33);
  c.strokeStyle='#20303c';c.lineWidth=1;
  for(let i=0;i<9;i++){c.beginPath();c.moveTo(24+i*90,55);c.lineTo(24+i*90,362);c.stroke();}
  for(let i=0;i<7;i++){c.beginPath();c.moveTo(24,55+i*49);c.lineTo(742,55+i*49);c.stroke();}
  c.lineWidth=3;
  if(type==='sg'){
    c.fillStyle=accent;c.font='64px Arial';c.fillText(number(state.frequencyHz===null?null:state.frequencyHz/1e9,4)+' GHz',50,151);
    c.fillStyle='#dce8ee';c.font='53px Arial';c.fillText(number(state.powerDbm)+' dBm',50,230);
    c.fillStyle=state.on?'#a0e9d4':'#7e8fa0';c.font='bold 35px Arial';c.fillText(state.on?'RF ON':'RF OFF',50,310);
  }else if(type==='vna'){
    c.strokeStyle='#3c5363';c.beginPath();c.arc(209,211,107,0,Math.PI*2);c.stroke();
    for(const r of [.5,1,2]){c.beginPath();c.arc(209+107*r/(1+r),211,107/(1+r),0,Math.PI*2);c.stroke();}
    c.fillStyle=accent;c.font='24px Arial';c.fillText('S11',39,84);
    if(state.protection){c.fillStyle='#ffb265';c.font='32px Arial';c.fillText('Ovld Protection',350,190);c.fillText('RF OFF',390,245);}else if(state.connected){
      if(Array.isArray(state.s11)&&state.s11.length===2&&state.s11.every(Number.isFinite)){c.beginPath();c.arc(209+107*state.s11[0],211-107*state.s11[1],7,0,Math.PI*2);c.fill();}
      c.fillStyle='#95afbf';c.font='29px Arial';c.fillText('S21 / GAIN',387,140);
      c.fillStyle='#e6b36c';c.font='53px Arial';c.fillText(number(state.gainDb,3)+' dB',387,210,340);
      c.fillStyle='#a3bed0';c.font='27px Arial';c.fillText(number(state.frequencyHz===null?null:state.frequencyHz/1e9,4)+' GHz',387,267,340);
    }else{
      c.fillStyle='#adc3d2';c.font='48px Arial';c.fillText(state.waiting?'READY':'NO PATH',378,191);
      c.fillStyle='#738d9e';c.font='23px Arial';c.fillText('Measure the connected circuit',362,239,362);
    }
  }
  c.fillStyle='#6f899c';c.font='19px Arial';c.fillText('SYNTHETIC BENCH · LIVE VALUES / SCHEMATIC PLOT',24,397,718);
}
function screenTexture(type,accent,state) { return textureCanvas(768,420,(c,w,h)=>paintScreen(c,w,h,type,accent,state)); }
function disposeTree(group) {
  const geometries=new Set(),materials=new Set(),textures=new Set();
  group.traverse(o=>{if(o.geometry)geometries.add(o.geometry);for(const m of(Array.isArray(o.material)?o.material:o.material?[o.material]:[])){materials.add(m);for(const v of Object.values(m))if(v?.isTexture)textures.add(v);}});
  for(const g of geometries)g.dispose();for(const t of textures)t.dispose();for(const m of materials)m.dispose();
}

export class BenchScene {
  constructor(container,{onPort=()=>{},onSelect=()=>{},onOpen=()=>{},onScreen=onOpen,onMove=()=>{},onLabelsChange=()=>{},onError=()=>{}}={}) {
    if(!(container instanceof HTMLElement))throw new TypeError('BenchScene requires an HTML container');
    this.container=container;this.callbacks={onPort,onSelect,onOpen,onScreen,onMove,onLabelsChange,onError};this.nodes=new Map();this.dormant=new Map();this.cables=new Map();this.ports=new Map();
    this.hiddenLabels=new Set();this.labelsDirty=true;this.labelSizesDirty=true;
    try{const saved=JSON.parse(localStorage.getItem('virtual-rf-lab.labels.v1')||'[]');if(Array.isArray(saved))for(const value of saved.slice(0,72))if(typeof value==='string'&&/^[a-z_]+-\d+:[a-z0-9]+$/.test(value))this.hiddenLabels.add(value);}catch{}
    this.graph={nodes:[],cables:[]};this.selectedNode=null;this.selectedPort=null;this.flow={active:false,cableIds:null};
    this.connectionSource=null;this.connectionTargets=new Set();this.connectionPreview=null;this.previewTarget=null;
    this.readouts={frequencyHz:2e9,powerDbm:-30,outputEnabled:false,vna:null,spectrum:null,saCapture:null,saSettings:null};
    this.visible=true;this.inView=true;this.disposed=false;this.failed=false;this.frame=0;this.lastFrame=0;this.dirty=true;
    this.pointer=null;this.pointers=new Map();this.gesture=null;this._cleanup=[];this._width=0;this._height=0;
    this.yaw=-.14;this.elevation=.63;this.zoomLevel=1;this.target=new THREE.Vector3(0,.4,.25);
    this._originalPosition=container.style.position;
    if(getComputedStyle(container).position==='static')container.style.position='relative';
    this.mount=document.createElement('div');this.mount.className='bench-scene-renderer';
    setStyle(this.mount,{position:'absolute',inset:'0',overflow:'hidden',borderRadius:'inherit',background:'#f3eadf'});container.append(this.mount);
    this.labels=document.createElement('div');this.labels.className='bench-scene-labels';
    setStyle(this.labels,{position:'absolute',inset:'0',pointerEvents:'none',overflow:'hidden'});
    this.leaders=document.createElementNS('http://www.w3.org/2000/svg','svg');
    this.leaders.setAttribute('aria-hidden','true');setStyle(this.leaders,{position:'absolute',inset:'0',width:'100%',height:'100%',pointerEvents:'none'});
    this.labels.append(this.leaders);
    this._media=window.matchMedia('(prefers-reduced-motion: reduce)');this.reducedMotion=this._media.matches;
    const mediaChange=e=>{this.reducedMotion=e.matches;this._requestRender();};this._media.addEventListener('change',mediaChange);this._cleanup.push(()=>this._media.removeEventListener('change',mediaChange));
    try { this._setupRenderer();this.mount.append(this.labels);this._setupEvents();this._resize(); }
    catch(error) { this._fallback(error); }
  }

  _report(error) { try{this.callbacks.onError(error);}catch(_ignored){} }
  _fallback(error) {
    this.failed=true;this._stop();
    if(this.renderer){this.renderer.domElement.style.display='none';try{this.renderer.dispose();}catch(_ignored){}}
    this.labels.style.display='none';
    if(!this.fallback){this.fallback=document.createElement('p');this.fallback.className='bench-webgl-fallback';this.fallback.setAttribute('role','status');
      setStyle(this.fallback,{position:'absolute',inset:'0',display:'grid',placeContent:'center',margin:'0',padding:'32px',color:'#422c40',font:'15px/1.8 system-ui,sans-serif',textAlign:'center'});
      this.fallback.textContent='這個瀏覽器暫時無法顯示 3D 工作台。仍可使用儀器清單與連接埠控制完成接線、設定和量測。';this.mount.append(this.fallback);}
    this._report(error instanceof Error?error:new Error(String(error)));
  }

  _setupRenderer() {
    this.renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:'low-power'});
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.75));this.renderer.outputColorSpace=THREE.SRGBColorSpace;
    this.renderer.toneMapping=THREE.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.15;
    this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=THREE.PCFShadowMap;this.renderer.shadowMap.autoUpdate=false;
    this.canvas=this.renderer.domElement;this.canvas.className='bench-webgl-canvas';this.canvas.tabIndex=0;
    this.canvas.setAttribute('role','img');this.canvas.setAttribute('aria-label','3D RF 工作台。拖動儀器可移動，拖動空白可旋轉，滾輪或雙指可縮放。連接埠按鈕可用鍵盤操作。');
    setStyle(this.canvas,{display:'block',width:'100%',height:'100%',touchAction:'none',cursor:'grab',outlineOffset:'-4px'});this.mount.append(this.canvas);
    this.scene=new THREE.Scene();this.scene.background=new THREE.Color(0xf3eadf);
    this.camera=new THREE.PerspectiveCamera(40,1,.1,120);this.raycaster=new THREE.Raycaster();this.ndc=new THREE.Vector2();
    this.dragPlane=new THREE.Plane(axisY,0);this.models=new THREE.Group();this.wires=new THREE.Group();this.scene.add(this.models,this.wires);
    this.scene.add(new THREE.HemisphereLight(0xdceaff,0x27313c,2.3));
    const key=new THREE.DirectionalLight(0xfff0da,4);key.position.set(-6,10,7);key.castShadow=true;
    Object.assign(key.shadow.camera,{left:-10,right:10,top:8,bottom:-8,near:.5,far:30});key.shadow.mapSize.set(1536,1536);key.shadow.bias=-.0004;key.shadow.normalBias=.025;
    this.scene.add(key);const fill=new THREE.DirectionalLight(0x90bfff,2.3);fill.position.set(5,5,-5);this.scene.add(fill);
    this.desk=new THREE.Group();this.scene.add(this.desk);
    box(this.desk,14.6,.22,9,material(0xe0cbb5,{roughness:.82,metalness:.08}),[0,-.13,0]);
    box(this.desk,14.63,.04,9.02,material(0x87676e,{roughness:.46}),[0,-.26,0]);
    const grid=new THREE.GridHelper(14,28,0x976c73,0xb99889);grid.position.y=.002;grid.scale.z=.59;grid.material.transparent=true;grid.material.opacity=.32;this.desk.add(grid);
    const tableWord=textPlate(this.desk,4.3,.3,[0,.013,3.94],'VIRTUAL RF LAB','CONNECT  ·  CONFIGURE  ·  MEASURE','#536d80','#26343f');tableWord.rotation.x=-Math.PI/2;
    this.focusRing=new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1,.035,1)),new THREE.LineBasicMaterial({color:0xbe472e,transparent:true,opacity:.9}));
    this.focusRing.visible=false;this.scene.add(this.focusRing);
  }

  _listen(target,name,fn,options) { target.addEventListener(name,fn,options);this._cleanup.push(()=>target.removeEventListener(name,fn,options)); }
  _setupEvents() {
    this._listen(this.canvas,'pointerdown',e=>this._pointerDown(e));this._listen(this.canvas,'pointermove',e=>this._pointerMove(e));
    this._listen(this.canvas,'pointerup',e=>this._pointerUp(e));this._listen(this.canvas,'pointercancel',e=>this._pointerUp(e,true));
    this._listen(this.canvas,'pointerleave',()=>this.previewConnection(null));
    this._listen(this.canvas,'wheel',e=>{e.preventDefault();this.zoom(Math.exp(clamp(e.deltaY,-150,150)*.0015));},{passive:false});
    this._listen(this.canvas,'dblclick',()=>this.resetView());
    this._listen(this.canvas,'keydown',e=>{
      if(e.target!==this.canvas)return;
      if(e.key==='Home'){this.resetView();e.preventDefault();return;}
      if(e.key==='+'||e.key==='='){this.zoom(.88);e.preventDefault();return;}
      if(e.key==='-'){this.zoom(1.14);e.preventDefault();return;}
      if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){
        e.preventDefault();const node=this.nodes.get(this.selectedNode);
        if(node&&e.shiftKey){const dx=e.key==='ArrowLeft'?-.2:e.key==='ArrowRight'?.2:0,dz=e.key==='ArrowUp'?-.2:e.key==='ArrowDown'?.2:0;
          this._moveNode(node,node.group.position.x+dx,node.group.position.z+dz);this._commitMove(node);}
        else {this.yaw+=e.key==='ArrowLeft'?-.08:e.key==='ArrowRight'?.08:0;this.elevation=clamp(this.elevation+(e.key==='ArrowUp'?.06:e.key==='ArrowDown'?-.06:0),.28,1.25);this._updateCamera();}
      }
    });
    this._listen(this.canvas,'webglcontextlost',e=>{e.preventDefault();this._fallback(new Error('WebGL context lost; accessible bench controls remain available'));});
    this._listen(document,'visibilitychange',()=>{if(document.hidden)this._stop();else this._requestRender();});
    if(typeof ResizeObserver!=='undefined'){this.resizeObserver=new ResizeObserver(()=>this._resize());this.resizeObserver.observe(this.container);}
    else this._listen(window,'resize',()=>this._resize());
    if(typeof IntersectionObserver!=='undefined'){this.intersectionObserver=new IntersectionObserver(entries=>{this.inView=entries[0].isIntersecting;if(this.inView)this._requestRender();else this._stop();});this.intersectionObserver.observe(this.container);}
  }

  _addConnector(group,port,x,y,z,color) {
    const shell=material(0xcfaa55,{metalness:.85,roughness:.28});
    const metal=mesh(group,new THREE.CylinderGeometry(.115,.115,.15,20),shell,[x,y,z]);metal.rotation.x=Math.PI/2;
    const nut=mesh(group,new THREE.CylinderGeometry(.14,.14,.065,6),shell,[x,y,z-.055]);nut.rotation.x=Math.PI/2;
    const insulator=mesh(group,new THREE.CylinderGeometry(.078,.078,.015,20),material(0x272b2d,{metalness:.05}),[x,y,z+.083]);insulator.rotation.x=Math.PI/2;
    const contact=mesh(group,new THREE.CylinderGeometry(.018,.018,.028,10),shell,[x,y,z+.098]);contact.rotation.x=Math.PI/2;
    const ring=mesh(group,new THREE.TorusGeometry(.126,.014,6,24),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.7}),[x,y,z+.008]);ring.castShadow=false;
    const endpoint=new THREE.Vector3(x,y,z+.117);
    for(const object of[metal,nut,insulator,contact,ring])object.userData.endpoint=port;
    return {local:endpoint,ring};
  }

  _buildNode(node) {
    const spec=TYPES[node.type];if(!spec)throw new Error('Unsupported 3D instrument type: '+node.type);
    const group=new THREE.Group();group.name=node.id;
    const accent=colorHex(spec.color),big=['vna','sa','sg'].includes(node.type),h=spec.h,w=spec.w,d=spec.d,front=d/2+.035;
    let displayTexture=null,displaySignature=null;
    mesh(group,roundedBody(w,h,d),material(big?0x56636e:node.type==='amp'?0x883d3b:0x64717c,{metalness:.48,roughness:.4}));
    box(group,w-.075,h-.09,.055,material(big?0xa4b0bb:0x35434f,{metalness:.36}),[0,h/2,front]);
    for(const x of[-w/2+.17,w/2-.17])for(const z of[-d/2+.16,d/2-.16])box(group,.22,.07,.24,material(0x141c23,{metalness:.05}),[x,.025,z]);
    // Original ventilation geometry and fasteners establish scale without texture assets.
    if(big){for(let i=0;i<12;i++){box(group,.016,.035,d*.46,material(0x202a33),[-w/2+.02,.39+i*.077,-.06]);box(group,.016,.035,d*.46,material(0x202a33),[w/2-.02,.39+i*.077,-.06]);}
      for(const x of[-w/2+.1,w/2-.1])for(const y of[.12,h-.12]){const screw=mesh(group,new THREE.CylinderGeometry(.028,.028,.009,10),material(0x65737f),[x,y,front+.035]);screw.rotation.x=Math.PI/2;}
      const screenW=w*(node.type==='sa'?.60:.58),screenH=h*(node.type==='sa'?.60:.58),screenX=-w*(node.type==='sa'?.16:.13),screenY=h*.52;
      box(group,screenW+.12,screenH+.1,.05,material(0x18242d),[screenX,screenY,front+.055]);
      const displayState=screenState(node.type,this.readouts);displayTexture=screenTexture(node.type,accent,displayState);displaySignature=JSON.stringify(displayState);
      const screen=mesh(group,new THREE.PlaneGeometry(screenW,screenH),new THREE.MeshBasicMaterial({map:displayTexture}),[screenX,screenY,front+.083]);screen.castShadow=false;screen.userData.instrumentScreen=['vna','sa'].includes(node.type);
      textPlate(group,w*.87,h*.12,[0,h*.9,front+.07],spec.title,spec.subtitle,'#e5edf2','#293640');
      const knobX=w*(node.type==='sa'?.375:.32),knobY=h*(node.type==='sa'?.365:.57),knobScale=node.type==='sa'?.79:1;
      const knob=mesh(group,new THREE.CylinderGeometry(.17*knobScale,.185*knobScale,.14,28),material(0x313c46,{metalness:.62}),[knobX,knobY,front+.12]);knob.rotation.x=Math.PI/2;
      const knobCap=mesh(group,new THREE.CylinderGeometry(.136*knobScale,.136*knobScale,.015,28),material(0x7d8d9a,{metalness:.65}),[knobX,knobY,front+.197]);knobCap.rotation.x=Math.PI/2;
      box(group,.014,.055,.008,new THREE.MeshBasicMaterial({color:0xe2eaf0}),[knobX,knobY+.09*knobScale,front+.211]);
      if(node.type==='sa'){
        const controls=mesh(group,new THREE.PlaneGeometry(w*.237,h*.33),new THREE.MeshBasicMaterial({map:rsaKeyTexture()}),[w*.32,h*.67,front+.089]);controls.castShadow=false;
        // Menu softkeys beside the touchscreen; numeric keys and knob below hardkeys.
        for(let i=0;i<7;i++)box(group,.075,.074,.028,material(0x596776),[w*.18,h*.255+i*h*.081,front+.083]);
        for(let row=0;row<4;row++)for(let col=0;col<3;col++)box(group,.062,.052,.028,material(0x4b5965),[w*.245+col*.075,h*.24+row*.066,front+.07]);
        box(group,.155,.045,.017,material(0x192733),[-w*.39,.17,front+.07]);
        const power=mesh(group,new THREE.CylinderGeometry(.038,.038,.02,16),material(0x57b6d0),[-w*.45,.17,front+.071]);power.rotation.x=Math.PI/2;
      }else{
        for(let row=0;row<3;row++)for(let col=0;col<3;col++)box(group,.088,.055,.034,material(row===2&&col===2?spec.color:0x4b5965),[w*.225+col*.105,h*.29+row*.074,front+.07]);
      }
      box(group,.045,h*.48,.13,material(0x202c36),[-w/2+.075,h*.48,front+.095]);box(group,.045,h*.48,.13,material(0x202c36),[w/2-.075,h*.48,front+.095]);
    }else{
      const top=textPlate(group,w*.86,d*.36,[0,h+.04,d*.17],spec.title,node.type==='amp'?'PROFILE '+(node.profile==='high_gain'?'B · 26 dB':'A · 20 dB'):node.type==='attenuator'?(Number.isFinite(node.lossDb)?node.lossDb:10)+' dB · 50 Ω':spec.subtitle,accent,'#20303a');top.rotation.x=-Math.PI/2;
      if(node.type==='amp')for(let i=0;i<8;i++)box(group,.055,.065,d*.35,material(0x222e37),[-w*.39+i*w*.11,h+.025,-d*.28]);
      if(node.type==='load'){for(let i=0;i<3;i++)box(group,w*.8,.025,.045,material(0x18232c),[0,h+.02,-d*.35+i*.07]);}
    }
    const portData=new Map();
    if(node.type==='sa'){
      // The N model physically has a TG output. It is not a connectable simulation port.
      const tgX=w*.06;this._addConnector(group,null,tgX,.17,front+.10,0x6b7885);
      const cap=mesh(group,new THREE.CylinderGeometry(.084,.084,.025,20),material(0x53606b),[tgX,.17,front+.20]);cap.rotation.x=Math.PI/2;
      textPlate(group,.47,.075,[tgX,.355,front+.041],'TG OFF','', '#536472','#a4b0bb');
    }
    spec.ports.forEach((port,i)=>{
      const x=spec.ports.length===2?(i===0?-1:1)*w*(big?.29:.31):big?w*(node.type==='sa'?.39:.30):0;
      const y=big?.17:h*.45,endpoint=node.id+':'+port;
      const part=this._addConnector(group,endpoint,x,y,front+.10,spec.color);portData.set(endpoint,part);
      const label=textPlate(group,node.type==='sa'?.52:big?.42:.32,big?.07:.065,[x,y+.17,front+.041],node.type==='sa'?'RF INPUT':port.toUpperCase(),'',big?'#334552':accent,big?'#a4b0bb':'#35434f');label.userData.endpoint=endpoint;
    });
    group.traverse(o=>{if(o.isMesh)o.userData.nodeId=node.id;});
    group.position.set(Number(node.x)||0,.075,Number(node.z)||0);this.models.add(group);
    const entry={group,spec,data:{...node},signature:JSON.stringify([node.type,node.profile,node.lossDb]),ports:portData,labelPorts:new Map(),displayTexture,displaySignature};
    for(const[endpoint,p]of portData){const button=document.createElement('button');button.type='button';button.className='bench-port-label';button.dataset.endpoint=endpoint;
      button.textContent=spec.label+' '+endpoint.split(':').at(-1).toUpperCase();button.setAttribute('aria-label','連接 '+endpoint+' · '+spec.title);button.title=endpoint+' · 點選兩個連接埠接線';
      setStyle(button,{position:'absolute',left:'0',top:'0',pointerEvents:'auto',minHeight:'34px',padding:'4px 9px',margin:'0',border:'1px solid '+accent+'99',borderRadius:'6px',background:'#101b26ed',color:'#e4edf3',font:'600 12px/1.2 system-ui,sans-serif',letterSpacing:'.02em',whiteSpace:'nowrap',boxShadow:'0 3px 12px #0008',cursor:'pointer',touchAction:'manipulation',zIndex:'2'});
      button.addEventListener('click',e=>{e.stopPropagation();this.callbacks.onPort(endpoint);});
      button.addEventListener('focus',()=>{button.style.outline='2px solid '+accent;button.style.outlineOffset='2px';this.previewConnection(endpoint);});button.addEventListener('blur',()=>{button.style.outline='';this.previewConnection(null);});
      button.addEventListener('mouseenter',()=>this.previewConnection(endpoint));button.addEventListener('mouseleave',()=>this.previewConnection(null));
      const wrapper=document.createElement('div');wrapper.className='bench-port-marker';wrapper.dataset.endpoint=endpoint;
      setStyle(button,{position:'static',boxShadow:'none',borderRadius:'6px 0 0 6px'});
      const toggle=document.createElement('button');toggle.type='button';toggle.className='bench-label-toggle';toggle.title='收起這個標籤';
      toggle.addEventListener('click',e=>{e.stopPropagation();this.setLabelVisible(endpoint,this.hiddenLabels.has(endpoint),true);});
      wrapper.append(button,toggle);
      const line=document.createElementNS('http://www.w3.org/2000/svg','line');line.setAttribute('stroke',accent);line.setAttribute('stroke-width','1');line.setAttribute('opacity','.65');this.leaders.append(line);this.labels.append(wrapper);
      const labelPort={...p,endpoint,nodeId:node.id,button,toggle,wrapper,line,accent,world:new THREE.Vector3()};
      this.ports.set(endpoint,labelPort);entry.labelPorts.set(endpoint,labelPort);this._styleLabel(labelPort);
    }
    return entry;
  }

  setGraph(graph) {
    if(this.disposed)return;
    const nodes=Array.isArray(graph?.nodes)?graph.nodes.filter(n=>!n.stored):[],cables=Array.isArray(graph?.cables)?graph.cables:[];
    this.graph={nodes:nodes.map(n=>({...n})),cables:cables.map(c=>({...c}))};if(this.failed)return;
    try{
      const inventory=new Map((graph.nodes??[]).map(n=>[n.id,n]));
      for(const entries of [this.nodes,this.dormant])for(const[id,entry]of entries){const node=inventory.get(id);if(!node||entry.signature!==JSON.stringify([node.type,node.profile,node.lossDb]))this._removeNode(id,entry);}
      const live=new Set(nodes.map(n=>n.id));for(const[id,entry]of this.nodes)if(!live.has(id))this._parkNode(id,entry);
      for(const node of nodes){if(!TYPES[node.type]||typeof node.id!=='string')continue;let entry=this.nodes.get(node.id);
        if(!entry&&this.dormant.has(node.id)){entry=this.dormant.get(node.id);this.dormant.delete(node.id);this.models.add(entry.group);for(const[endpoint,p]of entry.labelPorts){this.ports.set(endpoint,p);this.labels.append(p.wrapper);this.leaders.append(p.line);}this.nodes.set(node.id,entry);}
        if(!entry){entry=this._buildNode(node);this.nodes.set(node.id,entry);}entry.data={...node};entry.group.position.x=Number(node.x)||0;entry.group.position.z=Number(node.z)||0;
      }
      for(const endpoint of this.hiddenLabels)if(!inventory.has(endpoint.split(':')[0]))this.hiddenLabels.delete(endpoint);
      this._notifyLabelState();
      this.labelsDirty=true;this.labelSizesDirty=true;
      this.scene.updateMatrixWorld(true);this._syncCables();this._syncSelection();this.renderer.shadowMap.needsUpdate=true;this._requestRender();
    }catch(error){this._report(error);}
  }
  _removeNode(id,entry) {
    for(const[endpoint,p]of entry.labelPorts){p.wrapper.remove();p.line.remove();this.ports.delete(endpoint);}
    this.models.remove(entry.group);disposeTree(entry.group);this.nodes.delete(id);this.dormant.delete(id);
  }
  _parkNode(id,entry) {
    for(const[endpoint,p]of entry.labelPorts){p.wrapper.remove();p.line.remove();this.ports.delete(endpoint);}
    this.models.remove(entry.group);this.nodes.delete(id);this.dormant.set(id,entry);
  }
  _styleLabel(p) {
    const collapsed=this.hiddenLabels.has(p.endpoint);
    p.wrapper.classList.toggle('is-collapsed',collapsed);p.button.hidden=collapsed;
    p.toggle.textContent=collapsed?'●':'−';p.toggle.setAttribute('aria-label',(collapsed?'顯示 ':'隱藏 ')+p.endpoint+' 標籤');p.toggle.title=collapsed?'顯示標籤':'收起這個標籤';p.toggle.setAttribute('aria-expanded',String(!collapsed));
  }
  _allLabelsVisible() {
    return this.ports.size > 0 && [...this.ports.keys()].every(id=>!this.hiddenLabels.has(id));
  }
  _notifyLabelState() {
    this.callbacks.onLabelsChange(this._allLabelsVisible(),this.ports.size);
  }
  _setLabels(ports,visible) {
    for(const p of ports){
      if(visible)this.hiddenLabels.delete(p.endpoint);else this.hiddenLabels.add(p.endpoint);
      this._styleLabel(p);
    }
    this.labelsDirty=true;this.labelSizesDirty=true;this._requestRender();
    try{localStorage.setItem('virtual-rf-lab.labels.v1',JSON.stringify([...this.hiddenLabels]));}catch{}
    this._notifyLabelState();
  }
  setLabelVisible(endpoint,visible,focus=false) {
    const p=this.ports.get(endpoint);if(!p)return;
    this._setLabels([p],visible);
    if(focus)p.toggle.focus({preventScroll:true});
  }
  toggleAllLabels() {
    this._setLabels(this.ports.values(),!this._allLabelsVisible());
  }
  toggleNodeLabels(id) {
    const ports=[...(this.nodes.get(id)?.labelPorts.values()??[])];
    this._setLabels(ports,ports.some(p=>this.hiddenLabels.has(p.endpoint)));
  }
  setConnectionCandidates(source,targets=new Set()) {
    this.connectionSource=source;this.connectionTargets=new Set(targets);this.previewConnection(null);
    if(!this.failed){this._syncSelection();this._requestRender();}
  }
  previewConnection(endpoint) {
    const target=this.connectionSource&&this.connectionTargets?.has(endpoint)?endpoint:null;
    if(target===this.previewTarget)return;
    if(this.connectionPreview){this.scene.remove(this.connectionPreview);disposeTree(this.connectionPreview);this.connectionPreview=null;}
    this.previewTarget=target;if(this.failed||!this.scene)return;
    if(target){const a=this._worldPort(this.connectionSource),b=this._worldPort(target);if(a&&b){
      const front=Math.max(a.z,b.z)+.6;
      const curve=new THREE.CatmullRomCurve3([a,new THREE.Vector3(a.x,.18,front),new THREE.Vector3(b.x,.18,front),b]);
      const line=new THREE.Line(new THREE.BufferGeometry().setFromPoints(curve.getPoints(40)),new THREE.LineDashedMaterial({color:0xa5e8f7,dashSize:.13,gapSize:.09,transparent:true,opacity:.9}));
      line.computeLineDistances();line.name='connection-preview';this.connectionPreview=line;this.scene.add(line);
    }}this._requestRender();
  }
  _worldPort(endpoint) {
    const p=this.ports.get(endpoint),entry=p&&this.nodes.get(p.nodeId);if(!entry)return null;
    return entry.group.localToWorld(p.local.clone());
  }
  _cablePoints(a,b,index) {
    const front=Math.max(a.z,b.z)+.5+(index%4)*.12,midX=(a.x+b.x)/2;
    return [a,a.clone().add(new THREE.Vector3(0,0,.23)),new THREE.Vector3(a.x,.15,front),new THREE.Vector3(midX,.115,front+.16),new THREE.Vector3(b.x,.15,front),b.clone().add(new THREE.Vector3(0,0,.23)),b];
  }
  _makeCable(cable,index,a=this._worldPort(cable.a),b=this._worldPort(cable.b)) {
    if(!a||!b)return null;
    const curve=new THREE.CatmullRomCurve3(this._cablePoints(a,b,index),false,'centripetal');
    const group=new THREE.Group(),mat=material(index%2?0xa94e42:0x5b4068,{roughness:.53,metalness:.18});
    const tube=mesh(group,new THREE.TubeGeometry(curve,64,.035,7,false),mat);tube.userData.cableId=cable.id;
    tube.geometry.attributes.position.setUsage(THREE.DynamicDrawUsage);tube.geometry.attributes.normal.setUsage(THREE.DynamicDrawUsage);
    const collars=[];for(const p of[a,b]){const collar=mesh(group,new THREE.CylinderGeometry(.067,.067,.12,10),material(0xb9b6a4,{metalness:.8,roughness:.3}),p.toArray());collar.rotation.x=Math.PI/2;collars.push(collar);}
    const beads=[];for(let i=0;i<3;i++){const bead=mesh(group,new THREE.SphereGeometry(.05,8,6),new THREE.MeshBasicMaterial({color:0xa8f0ff}));bead.castShadow=false;bead.visible=false;beads.push(bead);}
    this.wires.add(group);return {group,curve,tube,collars,mat,beads,data:{...cable},signature:[index,cable.a,cable.b,...a.toArray(),...b.toArray()].join('|')};
  }
  _updateCable(entry,cable,index,a,b,signature) {
    const {curve,tube}=entry,geometry=tube.geometry,{tubularSegments,radius,radialSegments}=geometry.parameters;
    curve.points=this._cablePoints(a,b,index);curve.updateArcLengths();
    const frames=curve.computeFrenetFrames(tubularSegments,false),point=new THREE.Vector3(),normal=new THREE.Vector3();
    const positions=geometry.attributes.position,normals=geometry.attributes.normal;
    for(let i=0;i<=tubularSegments;i++){
      curve.getPointAt(i/tubularSegments,point);const n=frames.normals[i],b=frames.binormals[i];
      for(let j=0;j<=radialSegments;j++){
        const angle=j/radialSegments*Math.PI*2,sin=Math.sin(angle),cos=-Math.cos(angle),offset=i*(radialSegments+1)+j;
        normal.set(cos*n.x+sin*b.x,cos*n.y+sin*b.y,cos*n.z+sin*b.z).normalize();
        normals.setXYZ(offset,normal.x,normal.y,normal.z);
        positions.setXYZ(offset,point.x+radius*normal.x,point.y+radius*normal.y,point.z+radius*normal.z);
      }
    }
    geometry.tangents=frames.tangents;geometry.normals=frames.normals;geometry.binormals=frames.binormals;
    positions.needsUpdate=true;normals.needsUpdate=true;geometry.computeBoundingSphere();if(geometry.boundingBox)geometry.computeBoundingBox();
    entry.collars[0].position.copy(a);entry.collars[1].position.copy(b);entry.mat.color.set(index%2?0xa94e42:0x5b4068);
    entry.data={...cable};entry.signature=signature;
  }
  _syncCables() {
    const ids=new Set(this.graph.cables.map(c=>c.id));for(const[id,entry]of this.cables)if(!ids.has(id)){this.wires.remove(entry.group);disposeTree(entry.group);this.cables.delete(id);}
    this.graph.cables.forEach((c,i)=>{
      const a=this._worldPort(c.a),b=this._worldPort(c.b),sig=a&&b?[i,c.a,c.b,...a.toArray(),...b.toArray()].join('|'):null,old=this.cables.get(c.id);
      if(old&&old.signature===sig)return;
      if(old&&sig)this._updateCable(old,c,i,a,b,sig);
      else{if(old){this.wires.remove(old.group);disposeTree(old.group);this.cables.delete(c.id);}if(sig){const entry=this._makeCable(c,i,a,b);if(entry)this.cables.set(c.id,entry);}}
    });this._syncFlow();
  }

  setReadouts({frequencyHz=null,powerDbm=null,outputEnabled=false,vna=null,spectrum=null,saCapture=null,saSettings=null}={}) {
    this.readouts={frequencyHz,powerDbm,outputEnabled,vna,spectrum,saCapture,saSettings};if(this.failed||this.disposed)return;
    let changed=false;
    for(const entry of this.nodes.values()){
      if(!entry.displayTexture)continue;const state=screenState(entry.data.type,this.readouts),signature=JSON.stringify(state);
      if(signature===entry.displaySignature)continue;
      const canvas=entry.displayTexture.image;paintScreen(canvas.getContext('2d'),canvas.width,canvas.height,entry.data.type,colorHex(entry.spec.color),state);
      entry.displaySignature=signature;entry.displayTexture.needsUpdate=true;changed=true;
    }
    if(changed)this._requestRender();
  }
  setSelection(nodeId,selectedPort=null) { this.selectedNode=nodeId;this.selectedPort=selectedPort;if(!this.failed){this._syncSelection();this._requestRender();} }
  _syncFocusRing() {
    const entry=this.nodes.get(this.selectedNode);this.focusRing.visible=!!entry;
    if(entry){this.focusRing.scale.set(entry.spec.w+.18,1,entry.spec.d+.2);this.focusRing.position.set(entry.group.position.x,.035,entry.group.position.z);this.focusRing.material.color.set(entry.spec.color);}
  }
  _syncSelection() {
    this._syncFocusRing();
    const occupied=new Set(this.graph.cables.flatMap(c=>[c.a,c.b]));
    for(const[endpoint,p]of this.ports){const active=endpoint===this.selectedPort;
      const state=this.connectionSource?(endpoint===this.connectionSource?'source':this.connectionTargets?.has(endpoint)?'valid':'invalid'):'idle';
      p.wrapper.dataset.connectionState=state;p.button.dataset.connectionState=state;p.button.setAttribute('aria-disabled',String(state==='invalid'));
      p.button.setAttribute('aria-pressed',String(active));p.button.dataset.connected=String(occupied.has(endpoint));
      p.button.style.background=active?p.accent:'#101b26ed';p.button.style.color=active?'#0a1721':'#e4edf3';
      const borderWidth=active?'2px':'1px';if(p.button.style.borderWidth!==borderWidth){p.button.style.borderWidth=borderWidth;this.labelSizesDirty=true;}
      const label=(occupied.has(endpoint)?'● ':'')+TYPES[this.nodes.get(p.nodeId).data.type].label+' '+p.nodeId.split('-').at(-1)+' · '+endpoint.split(':').at(-1).toUpperCase();
      if(p.button.textContent!==label){p.button.textContent=label;this.labelSizesDirty=true;}p.ring.material.opacity=state==='invalid'?.12:active||state==='valid'?1:occupied.has(endpoint)?.85:.45;
    }
    this.labelsDirty=true;
  }
  setFlow({active=false,cableIds=null}={}) { this.flow={active:!!active,cableIds:Array.isArray(cableIds)?new Set(cableIds):null};if(!this.failed){this._syncFlow();this._requestRender();} }
  _syncFlow() {
    for(const[id,entry]of this.cables){entry.active=this.flow.active&&(!this.flow.cableIds||this.flow.cableIds.has(id));entry.mat.emissive.set(entry.active?0x145777:0x000000);entry.mat.emissiveIntensity=entry.active?.65:0;for(const bead of entry.beads)bead.visible=entry.active;}
  }
  _animateFlow(time) { for(const entry of this.cables.values())if(entry.active)entry.beads.forEach((bead,i)=>bead.position.copy(entry.curve.getPointAt((this.reducedMotion?i/3:(time*.00012+i/3)%1)))); }

  _resize() {
    if(this.failed||this.disposed)return;const width=this.container.clientWidth,height=this.container.clientHeight;
    if(width<2||height<2){this._stop();return;}
    if(width!==this._width||height!==this._height){this._width=width;this._height=height;this.renderer.setSize(width,height,false);this.camera.aspect=width/height;this.camera.updateProjectionMatrix();this._updateCamera();}
    this._requestRender();
  }
  _updateCamera() {
    if(!this.camera)return;const tangent=Math.tan(THREE.MathUtils.degToRad(this.camera.fov/2));
    const lesson=this.lessonFraming;
    const fit=Math.max(lesson?8:12.4,(lesson?7:14)/(2*tangent*Math.max(.25,this.camera.aspect)),(lesson?4.5:7.5)/(2*tangent));this.distance=fit*this.zoomLevel;
    this.camera.position.set(this.target.x+this.distance*Math.cos(this.elevation)*Math.sin(this.yaw),this.target.y+this.distance*Math.sin(this.elevation),this.target.z+this.distance*Math.cos(this.elevation)*Math.cos(this.yaw));
    this.camera.lookAt(this.target);this.camera.updateMatrixWorld();this.labelsDirty=true;this._requestRender();
  }
  setLessonFraming(enabled) { this.lessonFraming=enabled;this._updateCamera(); }
  resetView() { this.yaw=-.14;this.elevation=.63;this.zoomLevel=1;this.target.set(0,.4,.25);this._updateCamera(); }
  focusNode(id) { const entry=this.nodes.get(id);if(!entry)return;this.target.set(entry.group.position.x,entry.spec.h/2,entry.group.position.z);this.zoomLevel=.5;this._updateCamera(); }
  finishInteraction() { this._cancelDrag(); }
  zoom(factor) { if(!Number.isFinite(factor)||factor<=0)return;this.zoomLevel=clamp(this.zoomLevel*factor,.5,2.1);this._updateCamera(); }
  setVisible(value) { this.visible=!!value;this.mount.hidden=!this.visible;if(this.visible){this._resize();this._requestRender();}else{this._cancelDrag();this._stop();} }

  _setRay(event) { const r=this.canvas.getBoundingClientRect();this.ndc.set((event.clientX-r.left)/r.width*2-1,-(event.clientY-r.top)/r.height*2+1);this.raycaster.setFromCamera(this.ndc,this.camera); }
  _ground(event) { this._setRay(event);return this.raycaster.ray.intersectPlane(this.dragPlane,new THREE.Vector3()); }
  _pointerDown(event) {
    if(this.failed||event.button>0)return;event.preventDefault();this.canvas.focus({preventScroll:true});this.canvas.setPointerCapture(event.pointerId);
    this.previewConnection(null);
    this.pointers.set(event.pointerId,{x:event.clientX,y:event.clientY});
    if(this.pointers.size===2){this._commitCurrentDrag();this.pointer=null;const pts=[...this.pointers.values()];this.gesture={distance:Math.hypot(pts[1].x-pts[0].x,pts[1].y-pts[0].y),zoom:this.zoomLevel};return;}
    if(this.pointers.size!==1)return;
    this.scene.updateMatrixWorld(true);this._setRay(event);const hit=this.raycaster.intersectObjects(this.models.children,true)[0];
    const endpoint=hit?.object.userData.endpoint,nodeId=hit?.object.userData.nodeId,ground=this._ground(event),entry=this.nodes.get(nodeId);
    this.pointer={id:event.pointerId,startX:event.clientX,startY:event.clientY,lastX:event.clientX,lastY:event.clientY,nodeId,endpoint,screen:hit?.object.userData.instrumentScreen,moved:false,ground,origin:entry?.group.position.clone()};
    if(nodeId){this.setSelection(nodeId,this.selectedPort);this.callbacks.onSelect(nodeId);}
    this.canvas.style.cursor=nodeId?'move':'grabbing';
  }
  _pointerMove(event) {
    if(!this.pointers.has(event.pointerId)){if(this.connectionSource&&!this.failed){this._setRay(event);const hit=this.raycaster.intersectObjects(this.models.children,true)[0];this.previewConnection(hit?.object.userData.endpoint??null);}return;}
    this.pointers.set(event.pointerId,{x:event.clientX,y:event.clientY});
    if(this.gesture&&this.pointers.size>=2){const pts=[...this.pointers.values()],d=Math.hypot(pts[1].x-pts[0].x,pts[1].y-pts[0].y);this.zoomLevel=clamp(this.gesture.zoom*this.gesture.distance/Math.max(12,d),.5,2.1);this._updateCamera();return;}
    const p=this.pointer;if(!p||p.id!==event.pointerId)return;
    const dx=event.clientX-p.lastX,dy=event.clientY-p.lastY;p.lastX=event.clientX;p.lastY=event.clientY;
    if(Math.hypot(event.clientX-p.startX,event.clientY-p.startY)>5)p.moved=true;if(!p.moved)return;
    if(p.nodeId&&p.ground){const next=this._ground(event),entry=this.nodes.get(p.nodeId);if(next&&entry)this._moveNode(entry,p.origin.x+next.x-p.ground.x,p.origin.z+next.z-p.ground.z);}
    else{this.yaw-=dx*.006;this.elevation=clamp(this.elevation+dy*.004,.28,1.25);this._updateCamera();}
  }
  _moveNode(entry,x,z) {
    const half=entry.spec.w/2,depth=entry.spec.d/2;entry.group.position.x=clamp(x,-7+half,7-half);entry.group.position.z=clamp(z,-3.8+depth,3.35-depth);
    entry.data.x=entry.group.position.x;entry.data.z=entry.group.position.z;this.scene.updateMatrixWorld(true);this._syncCables();this._syncFocusRing();this.labelsDirty=true;this.renderer.shadowMap.needsUpdate=true;this._requestRender();
  }
  _commitMove(entry) { this.callbacks.onMove(entry.data.id,Number(entry.group.position.x.toFixed(3)),Number(entry.group.position.z.toFixed(3))); }
  _commitCurrentDrag() { const p=this.pointer;if(p?.moved&&p.nodeId){const entry=this.nodes.get(p.nodeId);if(entry)this._commitMove(entry);} }
  _pointerUp(event,cancel=false) {
    if(this.canvas.hasPointerCapture(event.pointerId))this.canvas.releasePointerCapture(event.pointerId);this.pointers.delete(event.pointerId);
    if(this.gesture){if(this.pointers.size===0)this.gesture=null;this.pointer=null;this.canvas.style.cursor='grab';return;}
    const p=this.pointer;if(!p||p.id!==event.pointerId)return;
    if(p.moved&&p.nodeId)this._commitCurrentDrag();else if(!cancel&&p.endpoint)this.callbacks.onPort(p.endpoint);else if(!cancel&&p.nodeId){(p.screen?this.callbacks.onScreen:this.callbacks.onOpen)(p.nodeId);}else if(!cancel&&!p.nodeId){this.setSelection(null,null);this.callbacks.onSelect(null);}
    this.pointer=null;this.canvas.style.cursor='grab';
  }
  _cancelDrag() { this._commitCurrentDrag();this.pointer=null;this.gesture=null;for(const id of this.pointers.keys())if(this.canvas?.hasPointerCapture(id))this.canvas.releasePointerCapture(id);this.pointers.clear();if(this.canvas)this.canvas.style.cursor='grab'; }

  _placeLabels() {
    if(!this.labelsDirty)return;this.labelsDirty=false;
    const w=this._width,h=this._height,items=[];
    if(this.labelSizesDirty){for(const p of this.ports.values()){p.width=p.wrapper.offsetWidth||32;p.height=p.wrapper.offsetHeight||34;}this.labelSizesDirty=false;}
    for(const p of this.ports.values()){
      const entry=this.nodes.get(p.nodeId);entry.group.localToWorld(p.world.copy(p.local));const v=p.world.clone().project(this.camera);
      const onScreen=v.z>-1&&v.z<1&&Math.abs(v.x)<1.06&&Math.abs(v.y)<1.06;
      p.wrapper.style.visibility=onScreen?'visible':'hidden';p.line.style.display=onScreen&&!this.hiddenLabels.has(p.endpoint)?'':'none';if(!onScreen)continue;
      const collapsed=this.hiddenLabels.has(p.endpoint),x=(v.x*.5+.5)*w,y=(-v.y*.5+.5)*h,bw=p.width,bh=p.height;
      items.push({p,x,y,left:clamp(x-bw/2,6,w-bw-6),top:clamp(collapsed?y-bh/2:y+16,6,h-bh-6),bw,bh});
    }
    // Keep visible buttons separated; leader lines preserve each exact 3D anchor.
    items.sort((a,b)=>a.y-b.y||a.x-b.x);const placed=[];
    for(const item of items){let tries=0;
      while(placed.some(a=>item.left<a.left+a.bw+5&&item.left+item.bw+5>a.left&&item.top<a.top+a.bh+5&&item.top+item.bh+5>a.top)&&tries++<16){item.top+=item.bh+6;if(item.top+item.bh>h-5){item.top=clamp(item.y-42-tries*16,6,h-item.bh-6);item.left=clamp(item.left+(tries%2?1:-1)*(item.bw*.65),6,w-item.bw-6);}}
      const {p}=item;p.wrapper.style.transform=`translate(${Math.round(item.left)}px,${Math.round(item.top)}px)`;
      p.line.setAttribute('x1',item.x.toFixed(1));p.line.setAttribute('y1',item.y.toFixed(1));p.line.setAttribute('x2',(item.left+item.bw/2).toFixed(1));p.line.setAttribute('y2',(item.top<item.y?item.top+item.bh:item.top).toFixed(1));placed.push(item);
    }
  }
  _canRender() { return !this.disposed&&!this.failed&&this.visible&&this.inView&&!document.hidden&&this._width>1&&this._height>1; }
  _requestRender() { this.dirty=true;if(this._canRender()&&!this.frame)this.frame=requestAnimationFrame(t=>this._render(t)); }
  _render(time) {
    this.frame=0;if(!this._canRender())return;
    const animated=this.flow.active&&!this.reducedMotion&&[...this.cables.values()].some(c=>c.active);
    if(this.dirty||time-this.lastFrame>=32){this.dirty=false;this.lastFrame=time;try{this._animateFlow(time);this.renderer.render(this.scene,this.camera);this._placeLabels();}catch(error){this._fallback(error);return;}}
    if(animated)this.frame=requestAnimationFrame(t=>this._render(t));
  }
  _stop() { if(this.frame)cancelAnimationFrame(this.frame);this.frame=0; }
  dispose() {
    if(this.disposed)return;this.disposed=true;this._stop();this.resizeObserver?.disconnect();this.intersectionObserver?.disconnect();
    for(const off of this._cleanup)off();this._cleanup=[];for(const entry of this.dormant.values())disposeTree(entry.group);if(this.scene)disposeTree(this.scene);this.renderer?.dispose();this.mount.remove();this.container.style.position=this._originalPosition;
    this.nodes.clear();this.dormant.clear();this.ports.clear();this.cables.clear();
  }
}
