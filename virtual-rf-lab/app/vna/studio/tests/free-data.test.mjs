import test from 'node:test'
import assert from 'node:assert/strict'
import {readS2P,measuredBench,parseProject,link,node,fromLesson,preset,presets,MAX_SAMPLES} from '../free-data.js'
import {analyze} from '../free-engine.js'
import {order} from '../lessons.js'
import {networks} from '../network.js'
import {microwave} from '../microwave.js'

const dbText='! two-port test\r\n# GHz S dB R 50\n.1 -15 120 -3 170 -20 0 -22 32 ! sample one\n.3 -25 0 -7 -170 -22 0 -25 13'
const roundTrip=c=>parseProject(JSON.parse(JSON.stringify(c)))
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,a+' ≠ '+b)
test('Free Bench examples and blank projects round-trip through JSON and sharing',()=>{
 for(const [id] of presets){
  const c=preset(id)
  c.title='Test & test + 2 / 中文'
  if(c.nodes.length)c.nodes[0].label='RX & input #1'
  const q=new URLSearchParams({c:JSON.stringify(c)})
  const saved=JSON.parse(new URLSearchParams(q.toString()).get('c'))
  assert.deepEqual(parseProject(saved),c,id)
  if(c.nodes.length)assert.equal(analyze(roundTrip(c)).error,null,id)
 }
})
test('All ten lessons can be converted to editable circuits',()=>{
 for(const device of order){
  const m=networks[device]||microwave[device]
  const s={device,freq:m.freq,power:m.power,params:Object.fromEntries(m.params.map(p=>[p.key,p.value]))}
  const c=roundTrip(fromLesson(s,m))
  assert.equal(analyze(c).error,null,device)
  assert.equal(c.marker,s.freq)
  assert.equal(c.nodes[0].params.power,s.power)
 }
})
test('Port validation supports either order, VNA thru and occupied-port checks',()=>{
 const c=preset('blank')
 c.nodes=[node('source',1,100,300),node('meter',2,400,300),node('vna',3,800,300)]
 assert.equal(link(c,'n1:out','n3:out').error,'direction')
 assert.equal(link(c,'n1:out','n2:other').error,'port')
 const wire=link(c,'n2:in','n1:out')
 assert.deepEqual(wire,{from:'n1:out',to:'n2:in'})
 c.wires.push(wire)
 assert.equal(link(c,'n1:out','n3:in').error,'used')
 c.wires.push(link(c,'n3:out','n3:in'))
 assert.equal(analyze(roundTrip(c),'n3').error,null)
})
test('Graph validation rejects feedback and unsupported self-connections',()=>{
 const c=preset('blank')
 c.nodes=[node('loss',1,100,200),node('loss',2,420,200)]
 assert.equal(link(c,'n1:in','n1:out').error,'self')
 c.wires.push(link(c,'n1:out','n2:in'))
 assert.equal(link(c,'n2:out','n1:in').error,'loop')
 c.wires.push({from:'n2:out',to:'n1:in'})
 assert.throws(()=>roundTrip(c),/wiring/)
})
test('Project validation rejects invalid types, ranges, IDs and wiring',()=>{
 for(const edit of [
  c=>c.nodes[0].type='__proto__',c=>c.nodes[0].params.freq=5e5,
  c=>c.nodes[0].params.second=.5,c=>c.nodes[0].id='n2',
  c=>c.wires[0].from='n1:in',c=>c.nodes=Array(17).fill(c.nodes[0])
 ]){
  const c=preset('split');edit(c)
  assert.throws(()=>roundTrip(c))
 }
})
test('Touchstone DB import maps S11 and S21 and crosses the phase wrap correctly',()=>{
 const samples=readS2P(dbText)
 assert.deepEqual(samples[0],{f:100,s11:-15,s21:-3,phase:170})
 const c=measuredBench(samples,'Data')
 const o=analyze(roundTrip(c))
 assert.equal(o.error,null)
 const at=k=>o.series.find(a=>a.key===k).points.find(p=>p.x===200).y
 near(at('s11'),-20);near(at('s21'),-5);near(Math.abs(at('phase')),180)
 c.nodes[1].samples[0].phase=300
 assert.throws(()=>roundTrip(c),/samples/)
})
test('Touchstone RI and MA use voltage ratios, SI prefixes and multiline records',()=>{
 const a=readS2P('# hz s ri r 50\n1.0D8 0 0 0 -0.5\n0 0 0 0\n2e8 0 .1 .5 0 0 0 0 0')
 const b=readS2P('# kHz S MA R 50\n100000 0 0 0.5 -90 0 0 0 0\n200000 .1 90 .5 0 0 0 0 0')
 assert.deepEqual(a,b);near(a[0].s21,-6.02059991328);near(a[1].s11,-20)
 near(a[0].f,100);near(a[0].phase,-90)
})
test('Invalid or unsupported measurement files fail before opening a bench',()=>{
 for(const str of ['[Version] 2.0',dbText.replace('R 50','R 75'),dbText.replace('.3 ','.1 '),dbText.replace('S dB','Y RI'),dbText.replace('-7','NaN'),dbText.slice(0,-3)])assert.throws(()=>readS2P(str))
 assert.throws(()=>readS2P('# MHz S DB R 50\n'+Array.from({length:MAX_SAMPLES+1},(_,i)=>i+' -20 0 -3 0 -3 0 -20 0').join('\n')),/samples/)
})
test('Monitoring a microwave signal keeps independent analyzer and meter readings',()=>{
 const c=preset('tap')
 const sa=analyze(c,'n3'),pm=analyze(c,'n4')
 assert.equal(sa.error,null);assert.equal(pm.error,null)
 near(pm.tones[0].power,-10)
 near(sa.tones[0].power,10*Math.log10(.9))
})
