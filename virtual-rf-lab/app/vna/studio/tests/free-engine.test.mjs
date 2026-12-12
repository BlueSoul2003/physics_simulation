import test from 'node:test'
import assert from 'node:assert/strict'
import {analyze, equipment, defaults, receivers} from '../free-engine.js'

const close=(value,expected,tol=1e-8)=>assert.ok(Number.isFinite(value)&&Math.abs(value-expected)<=tol,`${value} should equal ${expected}`)
const wire=(from,to,out='out',input='in')=>({from:from+':'+out,to:to+':'+input})
function build(types,params={},loop=false){
  const nodes=types.map((type,i)=>({id:'n'+i,type,params:params[i]??{}}))
  const wires=nodes.slice(1).map(({id},i)=>wire('n'+i,id))
  if(loop) wires.push(wire(nodes.at(-1).id,'n0'))
  return {nodes,wires,receiver:loop?'n0':nodes.at(-1)?.id}
}
const loop=(types,params)=>build(['vna',...types],params,true)
const point=(o,key,x)=>o.series.find(a=>a.key===key)?.points.find(p=>Math.abs(p.x-x)<1e-10)?.y
function solve(c,receiver=c.receiver) {
  const original=JSON.stringify(c)
  const o=analyze(c,receiver)
  assert.equal(o.error,null,JSON.stringify([o.error,o.warnings]))
  assert.equal(JSON.stringify(c),original)
  assert.equal(o.warnings.length,o.warningsZh.length)
  for(const s of o.series) {
    assert.ok(s.points.length)
    assert.ok(s.points.every((p,i)=>Number.isFinite(p.x)&&(p.y===null||Number.isFinite(p.y))&&(!i||p.x>s.points[i-1].x)))
  }
  for(const t of o.tones)assert.ok(Number.isFinite(t.power)&&t.f>0)
  return o
}
function rejects(c) {
  const o=analyze(c)
  assert.ok(o.error && o.errorZh)
  assert.deepEqual(o.series,[])
  return o
}

test('Every instrument has bilingual metadata, directional ports and independent defaults',()=>{
  assert.equal(Object.keys(equipment).length,21)
  for (const [type,d] of Object.entries(equipment)) {
    assert.ok(d.name&&d.zh&&d.model&&d.limits&&d.limitsZh)
    assert.ok(!d.inputs.some(k=>d.outputs.includes(k)))
    assert.equal(receivers.includes(type),d.outputs.length===0||type==='vna')
    assert.notEqual(defaults(type),defaults(type))
    for(const p of d.params) {
      assert.ok(p.zh&&p.label&&p.step>0&&p.value>=p.min&&p.value<=p.max)
      assert.equal(defaults(type)[p.key],p.value)
    }
  }
})

test('Dual-tone generator and true average power summation through arbitrary scalar stages',()=>{
  const c=build(['source','gain','loss','meter'],{0:{second:1,delta:0},1:{gain:11},2:{loss:20}})
  const o=solve(c)
  assert.deepEqual(o.tones,[{f:200,power:-39},{f:210,power:-39}])
  assert.equal(o.readings[0].value,'−35.99 dBm')
  assert.equal(o.levels.n3,'−35.99 dBm')
  assert.deepEqual(o.path,['n0','n1','n2','n3'])
})

test('Both splitter outputs resolve separately without loading the other path',()=>{
  const c=build(['source','splitter','meter','meter'],{0:{power:0,freq:250}})
  c.wires=[wire('n0','n1'),wire('n1','n2','a'),wire('n1','n3','b')]
  const a=solve(c,'n2'),b=solve(c,'n3')
  close(a.tones[0].power,-3.33)
  close(b.tones[0].power,-3.35)
  assert.ok(!a.path.includes('n3')&&!b.path.includes('n2'))
  c.wires.pop()
  const one=solve(c,'n2')
  assert.equal(one.tones[0].power,a.tones[0].power)
  assert.match(one.warnings.join(' '),/termination/)
})

test('VNA return loop, direct through, power-dependent amplifier gain and overload',()=>{
  const through=solve(loop([]))
  close(point(through,'s21',400),0)
  const c=loop(['amp'],{0:{start:100,stop:500,freq:192.4,power:-19.49}})
  const amp=solve(c)
  close(point(amp,'s21',192.4),27.21)
  close(amp.tones[0].power,7.72)
  assert.ok(amp.warnings.some(x=>x.includes('compression')))
  c.nodes[0].params.power=6
  assert.ok(rejects(c).warnings.some(x=>x.includes('drive')))
  const two=build(['source','amp','meter'],{0:{power:3,second:1,delta:0}})
  rejects(two)
})

test('Manufacturer curves omit out-of-band intervals and preserve table samples',()=>{
  const c=loop(['filter'],{0:{start:1,stop:2000,freq:440}})
  const r=solve(c)
  close(point(r,'s21',440),-2.84)
  close(point(r,'s11',440),-5.2)
  close(point(r,'s21',580),-33.47)
  assert.equal(point(r,'s21',1),null)
  assert.equal(point(r,'s21',2000),null)
  assert.equal(r.series.some(s=>s.key==='phase'),false)
  const o=solve(loop(['filter','pad'],{0:{freq:400}}))
  close(point(o,'s21',400),-.63-(9.98+.75*(10.03-9.98)))
  assert.equal(o.series.some(s=>s.key==='s11'),false)
})

test('Quarter-wave line transforms a 100 Ω termination and preserves accepted power',()=>{
  const c=build(['vna','line','load'],{0:{start:100,stop:2000,freq:1000},1:{length:50,z0:Math.sqrt(5000)},2:{r:100,x:0}})
  const input=solve(c,'n0')
  close(point(input,'s11',1000),-160)
  close(point(input,'s11',2000),20*Math.log10(1/3))
  assert.equal(input.readings.find(r=>r.label==='Accepted power').value,'−20.00 dBm')
  const local=solve(c,'n2')
  close(point(local,'s11',1000),20*Math.log10(1/3))
  close(local.tones[0].power+10*Math.log10(8/9),-20)
})

test('Successive unmatched line sections combine coherently and support a reactive load',()=>{
  const c=loop(['line','line'],{0:{freq:1000,stop:2000},1:{length:50,z0:100},2:{length:50,z0:100}})
  const r=solve(c)
  close(point(r,'s21',1000),0)
  close(point(r,'s11',1000),-160)
  const load=build(['vna','load'],{0:{freq:1000},1:{r:50,x:50}})
  close(point(solve(load,'n0'),'s11',1000),10*Math.log10(.2))
  load.nodes[1].params={r:0,x:0}
  close(point(solve(load,'n0'),'s11',1000),0)
})

test('Coaxial attenuation and phase accrue once in transmission and twice on reflection',()=>{
  const f=900,loss=(.242080*Math.sqrt(f)+.00033*f)*10/30.48
  const o=solve(loop(['cable'],{0:{freq:f}}))
  close(point(o,'s21',f),-loss)
  close(point(o,'phase',f),97.2)
  const c=build(['vna','cable','load'],{0:{freq:f},2:{r:0,x:0}})
  close(point(solve(c,'n0'),'s11',f),-2*loss)
})

test('Matched LP, HP and BP at the correct Butterworth half-power frequencies',()=>{
  for (const type of ['lpf','hpf']) {
    const o=solve(loop([type],{0:{freq:450},1:{order:1}}))
    close(point(o,'s21',450),-10*Math.log10(2))
    close(point(o,'phase',450),type==='lpf'?-45:45)
  }
  const bp=solve(loop(['bpf'],{0:{start:1000,stop:3200,freq:2400},1:{center:2400,width:200}}))
  close(point(bp,'s21',2400),0)
  for (const edge of [Math.hypot(2400,100)-100,Math.hypot(2400,100)+100])
    close(point(bp,'s21',edge),-10*Math.log10(2))
  const rlc=solve(loop(['resonator'],{0:{start:1000,stop:3200,freq:2400}}))
  close(point(rlc,'s21',2400),-1)
})

test('Variable internal and external LO, two tones, cascaded filtering and LO validation',()=>{
  const c=build(['source','mixer','meter'],{0:{freq:100,power:-25}})
  assert.deepEqual(solve(c).tones,[{f:30,power:-31},{f:230,power:-31}])
  c.nodes.push({id:'lo',type:'source',params:{freq:150,power:7}})
  c.wires.push(wire('lo','n1','out','lo'))
  c.nodes[0].params.second=1
  const ext=solve(c)
  assert.deepEqual(ext.tones.map(t=>t.f),[40,50,250,260])
  assert.equal(ext.levels.lo,'7.00 dBm')
  c.nodes.at(-1).params.second=1
  rejects(c)
  const lowpass=build(['source','mixer','lpf','meter'],{0:{freq:100},2:{cutoff:50}})
  const t=solve(lowpass).tones
  assert.ok(t[0].power-t[1].power>50)
  rejects(loop(['mixer']))
})

test('Analyzer conserves narrow peaks and applies a half-power RBW with a thermal floor',()=>{
  const c=build(['source','sa'],{0:{freq:123.4,power:0},1:{center:500,span:1000,rbw:.002}})
  const o=solve(c)
  close(point(o,'spectrum',123.4),0,1e-7)
  close(point(o,'spectrum',123.401),-10*Math.log10(2),1e-7)
  const floor=point(o,'spectrum',0)
  c.nodes[1].params.rbw=.02
  close(point(solve(c),'spectrum',0)-floor,10)
  c.nodes[1].params.center=2000
  assert.ok(solve(c).warnings.some(w=>w.includes('No tone center')))
})

test('Touchstone uses measured knots and the shortest phase arc, without extrapolation',()=>{
  const c=loop(['custom'],{0:{start:20000,stop:40000,freq:30500.25}})
  c.nodes[1].samples=[
    {f:29000.5,s21:-1,s11:-8,phase:170},
    {f:32000,s21:-5,s11:-16,phase:-170}
  ]
  const o=solve(c)
  close(point(o,'s21',29000.5),-1)
  close(point(o,'s21',30500.25),-3)
  close(point(o,'s11',30500.25),-12)
  close(Math.abs(point(o,'phase',30500.25)),180)
  assert.equal(point(o,'s21',20000),null)
  c.nodes[1].samples.reverse()
  rejects(c)
})

test('Dipole uses the selected feed plane and declines incompatible source frequencies',()=>{
  const c=build(['source','antenna'],{0:{freq:2400}})
  const o=solve(c)
  assert.ok(point(o,'s11',2400)<-10)
  c.nodes[0].params.freq=500
  rejects(c)
})

test('Open, cyclic, misdirected, ambiguous and malformed circuits have actionable errors',()=>{
  const c=build(['source','splitter','gain','sa'])
  c.wires=[wire('n2','n1'),wire('n1','n2','a'),wire('n1','n3','b')]
  assert.match(rejects(c).error,/loop/)
  c.wires=[wire('n0','n1'),wire('n0','n3')]
  assert.match(rejects(c).error,/splitter/)
  c.wires=[wire('n0','n3','in')]
  rejects(c)
  rejects(build(['meter']))
  rejects(build(['source','vna']))
  rejects(build(['source','meter'],{0:{power:NaN}}))
  rejects(loop(['filter'],{0:{start:500,stop:200}}))
  rejects({nodes:[],wires:[]})
  rejects(null)
})

test('A rounded marker and a computed half-power edge occupy one keyboard step',()=>{
  const edge=Math.hypot(2400,100)-100
  const marker=Number(edge.toPrecision(11))
  const o=solve(loop(['bpf'],{0:{start:1500,stop:3300,freq:marker},1:{center:2400,width:200}}))
  const xs=o.series[0].points.map(p=>p.x)
  assert.equal(new Set(xs.map(x=>x.toPrecision(11))).size,xs.length)
  assert.ok(xs.includes(marker))
})

test('Lossless quadrature coupler covers the entire VNA span and conserves power at both outputs',()=>{
  const c=loop(['coupler'],{0:{start:.001,stop:110000,freq:5800,power:0}})
  for (const coupling of [3.01,3.02,10,15.5,40,60]) {
    c.nodes[1].params.coupling=coupling
    c.wires[1]=wire('n1','n0','a')
    const a=solve(c)
    c.wires[1]=wire('n1','n0','b')
    const b=solve(c)
    for(const f of [.001,5800,110000]) {
      const pa=10**(point(a,'s21',f)/10),pb=10**(point(b,'s21',f)/10)
      close(pa+pb,1,1e-13)
      close(pb,coupling===3.01?.5:10**(-coupling/10),1e-13)
      close(point(a,'phase',f),0)
      close(point(b,'phase',f),-90)
    }
  }
})
test('Microwave coupler sends both tones down independently adjustable paths',()=>{
  const c=build(['source','coupler','meter','loss','meter'],
    {0:{freq:2400,power:0,second:1,delta:-10},3:{loss:15}})
  c.wires=[wire('n0','n1'),wire('n1','n2','a'),wire('n1','n3','b'),wire('n3','n4')]
  const a=solve(c,'n2'),b=solve(c,'n4')
  close(a.tones[0].power,10*Math.log10(.9))
  close(a.tones[1].power,10*Math.log10(.09))
  close(b.tones[0].power,-25)
  close(b.tones[1].power,-35)
  assert.deepEqual(a.path,['n0','n1','n2'])
  assert.deepEqual(b.path,['n0','n1','n3','n4'])
  assert.equal(a.levels.n1,'−0.04 dBm')
  assert.equal(b.levels.n1,'−9.59 dBm')
  c.nodes[3].params.loss=35
  close(solve(c,'n4').tones[0].power,-45)
  assert.deepEqual(solve(c,'n2').tones,a.tones)
})
