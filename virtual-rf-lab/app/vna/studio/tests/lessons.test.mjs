import test from 'node:test'
import assert from 'node:assert/strict'
import {course,order,paramNames} from '../lessons.js'
import {microwave} from '../microwave.js'
import {networks} from '../network.js'
import {sample} from '../plot.js'
const goals={
 filter:[{freq:440},{freq:580}],pad:[{extra:10},{power:-10}],amp:[{power:-19.5},{power:-35}],
 splitter:[{port:2},{freq:500}],line:[{z0:70.7},{length:100}],load:[{x:0,metric:'smith'},{r:50}],
 resonator:[{q:40},{freq:2430}],antenna:[{length:58.5},{length:68,freq:2100}],
 spectrum:[{rbw:1},{freq:930}],mixer:[{freq:230},{lo:150,freq:50}]
}
for(const k of order)test(k+' · both lessons attainable with real controls and both languages',()=>{
 const m=microwave[k]||networks[k]
 for(const zh of [true,false]){
   const c=course((a,b)=>zh?b:a)[k]
   const s={freq:m.freq,power:m.power,params:Object.fromEntries(m.params.map(p=>[p.key,p.value]))}
   assert.ok(c.concept&&c.quiz[1][c.quiz[2]]&&c.quiz[3])
   assert.ok(c.quick.every(x=>x<=m.max&&x>=m.min))
   for(const p of m.params)assert.ok(paramNames[p.key].length===2)
   c.steps.forEach(([a,b,check,explain],i)=>{
     assert.ok(a&&b&&explain)
     assert.equal(check(s,m.calc(s.freq,s.power,s.params)),false)
     for(const [key,value] of Object.entries(goals[k][i])){
       if(key in s.params){
         const v=m.params.find(p=>p.key===key)
         assert.ok(value>=v.min&&value<=v.max)
         s.params[key]=value
       }else s[key]=value
     }
     assert.ok(s.freq>=m.min&&s.freq<=m.max)
     const r=m.calc(s.freq,s.power,s.params)
     assert.ok(check(s,r))
     const sweep=sample(m,s.power,s.params)
     assert.equal(sweep[0].f,m.min);assert.equal(sweep.at(-1).f,m.max)
     assert.ok(sweep.every((p,j)=>!j||sweep[j-1].f<p.f))
     assert.ok(sweep.every(p=>[p.level,p.s11,p.s21].some(Number.isFinite)))
   })
 }
})
