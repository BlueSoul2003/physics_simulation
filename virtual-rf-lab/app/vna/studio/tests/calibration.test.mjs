import test from 'node:test'
import assert from 'node:assert/strict'
import {standards,gamma,impedance,measure,solveOSL,correct} from '../calibration.js'
function near(a,b){assert.ok(Math.hypot(a[0]-b[0],a[1]-b[1])<1e-9)}
const errors={D:[.045,-.03],S:[.1,.07],T:[.78,-.37]}
test('Ideal and offset standards recover complex one-port error coefficients',()=>{
  for(const e of [errors,{D:[0,0],S:[0,0],T:[1,0]},{D:[-.1,.1],S:[.2,-.13],T:[0,-.7]}]){
    const m=Object.fromEntries(Object.entries(standards).map(([k,g])=>[k,measure(g,e)]))
    near(m.load,e.D)
    const fit=solveOSL(m)
    for(const key of ['D','S','T'])near(fit[key],e[key])
  }
})
test('Non-standard complex loads recover Γ and impedance across the slider range',()=>{
  const fit=solveOSL({open:measure([1,0],errors),short:measure([-1,0],errors),load:errors.D})
  near(gamma([100,50]),[.4,.2])
  near(gamma([50,0]),[0,0])
  for(let r=5;r<=200;r+=5)for(let x=-150;x<=150;x+=5){
    const z=[r,x], g=gamma(z), raw=measure(g,errors), fixed=correct(raw,fit)
    near(fixed,g)
    near(impedance(fixed),z)
    assert.ok(impedance(raw).every(Number.isFinite))
  }
})
test('Singular calibration is rejected',()=>{
  assert.throws(()=>solveOSL({short:[.2,0],open:[.2,0],load:[.1,0]}),RangeError)
})
