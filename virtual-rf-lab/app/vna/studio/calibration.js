// Ideal one-port OSL. Complex values are [real, imaginary] in linear units.
const add=([a,b],[c,d])=>[a+c,b+d]
const sub=([a,b],[c,d])=>[a-c,b-d]
const mul=([a,b],[c,d])=>[a*c-b*d,a*d+b*c]
function div(a,[r,x]){
  const d=r*r+x*x
  if(d<1e-24) throw new RangeError('Singular calibration or infinite impedance')
  return mul(a,[r/d,-x/d])
}
const one=[1,0], z0=[50,0]
export const standards={open:[1,0],short:[-1,0],load:[0,0]}
export const gamma=z=>div(sub(z,z0),add(z,z0))
export const impedance=g=>mul(z0,div(add(one,g),sub(one,g)))
export const measure=(g,{D,S,T})=>add(D,div(mul(T,g),sub(one,mul(S,g))))
export function solveOSL({open,short,load}){
  // a=T/(1−S), b=−T/(1+S). Their ratio separates tracking from match.
  const a=sub(open,load), b=sub(short,load)
  const S=div(add(a,b),sub(a,b))
  return {D:load,S,T:mul(a,sub(one,S))}
}
export function correct(m,{D,S,T}){
  const a=sub(m,D)
  return div(a,add(T,mul(S,a)))
}
const errors={D:[.045,-.03],S:[.10,.07],T:[.78,-.37]}
const fmt=(z,n=3)=>z[0].toFixed(n)+(z[1]<0?' − j':' + j')+Math.abs(z[1]).toFixed(n)
export function mountCalibration(container,zh=false){
  const t=(en,cn)=>zh?cn:en
  const labels={open:t('Open','開路'),short:t('Short','短路'),load:t('50 Ω load','50 Ω 負載')}
  const raw=t('Raw','原始'),truth=t('True','真值'),adjusted=t('Corrected','校正後')
  const params=[['r',t('Resistance','電阻'),5,200,100],['x',t('Reactance','電抗'),-150,150,50]]
  container.innerHTML=`
  <style>
    .osl-lab{display:grid;gap:14px;line-height:1.5;font-size:14px}
    .osl-lab .osl-kit{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px}
    .osl-lab .osl-kit button{flex-direction:column;padding:12px 2px;gap:5px;line-height:1.25}
    .osl-lab .osl-kit small{font-weight:400;color:#b9cbdb}
    .osl-lab .osl-body{display:flex;flex-wrap:wrap;align-items:center;gap:12px}
    .osl-lab .osl-body svg{flex:1 1 185px;max-height:212px;min-width:0}
    .osl-lab .osl-controls{flex:1.4 1 258px;min-width:0;display:grid;gap:10px}
    .osl-lab label{display:grid;grid-template-columns:1fr auto;gap:6px}
    .osl-lab input{grid-column:1/-1;width:100%;margin:0}
    .osl-lab .osl-result{display:grid;gap:4px}
    .osl-lab .osl-result>div{display:flex;justify-content:space-between;gap:7px;flex-wrap:wrap;border-bottom:1px solid #2a3d4e;padding:6px 0}
    .osl-lab .osl-result .mono{text-align:right;font-size:12px}
    .osl-lab details{font-size:13px}
    .osl-lab summary{cursor:pointer}
    .osl-lab a{color:#70dec8;text-decoration:underline}
  </style>
  <div class="osl-lab">
    <div>${t('At 1 GHz, a cable and an imperfect analyzer shift the measured reflection Γ. Click each known standard to record its response at the cable tip.','在 1 GHz，電纜與分析儀的誤差會改變反射係數 Γ。請依序點擊各標準件，記錄其在電纜末端的量測值。')}</div>
    <div class="osl-kit">${Object.keys(labels).map((key,i)=>`<button type="button" class="outline" data-osl="${key}"><b>${labels[key]}</b><small>Γ = ${['+1','−1','0'][i]}</small></button>`).join('')}</div>
    <div class="spread"><span class="mint" data-log role="status"></span><button class="outline" type="button" data-reset>${t('Reset','重設')}</button></div>
    <div class="osl-body">
      <svg viewBox="0 0 212 212" role="img" aria-label="${t('Reflection coefficient in the complex plane','複數平面上的反射係數')}">
        <circle cx="106" cy="106" r="87" fill="#0b1721" stroke="#56748c"/>
        <circle cx="106" cy="106" r="43.5" fill="none" stroke="#3c5467" stroke-dasharray="3 4"/>
        <path d="M19 106H193M106 19V193" stroke="#3c5467"/>
        <g text-anchor="middle" fill="#9eb4c6" font-size="11"><text x="106" y="13">+j</text><text x="106" y="207">−j</text><text x="8" y="110">−1</text><text x="204" y="110">+1</text><text x="97" y="119">0</text></g>
        <g data-points></g>
      </svg>
      <div class="osl-controls">
        ${params.map(([id,name,min,max,v])=>`<label>${name}<span class="mono" data-val="${id}"></span><input type="range" name="${id}" min="${min}" max="${max}" value="${v}"></label>`).join('')}
        <div class="osl-result"></div>
      </div>
    </div>
    <div class="muted">${t('Move the sliders. The white ring is the true load. After calibration the green dot should land inside it. This model uses ideal standards and stable, simulated errors at one frequency. Real calibrations need characterized standards at every sweep point and leave residual errors.','拖曳滑桿。白圈代表真實負載，校正後綠點應落在白圈內。此模擬採用理想標準件與單一頻率下的固定誤差。實際校正需在各掃頻點使用已知特性的標準件，且仍會有殘餘誤差。')}</div>
    <details><summary>${t('Measurements and equations','量測值與公式')}</summary>
      <p class="mono">m = D + TΓ / (1 − SΓ)<br>Γ = (m − D) / [T + S(m − D)]</p>
      ${t('D is directivity leakage, S is source mismatch and T is reflection tracking. The load reveals D. The open and short separate S and T.','D 為方向性洩漏，S 是訊號源失配，T 是反射追蹤。匹配負載可求出 D，再利用開路與短路分別求出 S 和 T。')}
      <p class="mono" data-fit></p>
      <a href="https://www.keysight.com/content/dam/keysight/en/doc/gate/white-papers/5988-9478.pdf#page=3" target="_blank" rel="noopener">Keysight · Fig. 1</a> · <a href="https://scikit-rf.readthedocs.io/en/latest/api/calibration/generated/skrf.calibration.calibration.OnePort.html" target="_blank" rel="noopener">scikit-rf · OnePort</a>
    </details>
  </div>`
  const q=sel=>container.querySelector(sel)
  let samples={}
  function render(){
    const count=Object.keys(samples).length
    const fit=count===3?solveOSL(samples):null
    q('[data-log]').textContent=count+'/3 · '+(fit?t('Correction applied','已套用校正'):t('Record the standards','請量測標準件'))
    const z=params.map(([id])=>{
      const value=+q('[name="'+id+'"]').value
      q('[data-val="'+id+'"]').textContent=value+' Ω'
      return value
    })
    const g=gamma(z), m=measure(g,errors), fixed=fit?correct(m,fit):null
    const rows=[[raw,m,'#ffb66e'],[truth,g,'#f1f7ff'],[adjusted,fixed,'#54e1bf']]
    const xy=([x,y])=>[106+87*x,106-87*y]
    q('[data-points]').innerHTML='<path d="M'+xy(m)+'L'+xy(g)+'" stroke="#afc0cd" stroke-dasharray="3 2"/>'+rows.map(([,v,col],i)=>{
      if(!v)return ''
      const [x,y]=xy(v)
      return `<circle cx="${x}" cy="${y}" r="${i===1?8:4}" fill="${i===1?'none':col}" stroke="${col}" stroke-width="2"/>`
    }).join('')
    q('.osl-result').innerHTML=rows.map(([name,v,col],i)=>`<div><b style="color:${col}">${i===1?'○':'●'} ${name}</b><span class="mono">${v?'Γ '+fmt(v)+'<br>'+fmt(impedance(v),1)+' Ω':'—'}</span></div>`).join('')
    q('[data-fit]').innerHTML=[...Object.entries(samples).map(([k,v])=>'m ('+labels[k]+') = '+fmt(v)),...Object.entries(fit||{}).map(([k,v])=>k+' = '+fmt(v))].join('<br>')
  }
  const keys=container.querySelectorAll('[data-osl]')
  for(const b of keys){
    const key=b.dataset.osl
    b.onclick=()=>{
      samples[key]=measure(standards[key],errors)
      b.querySelector('b').textContent='✓ '+labels[key]
      b.classList.add('mint')
      render()
    }
  }
  for(const input of container.querySelectorAll('.osl-lab input'))input.oninput=render
  q('[data-reset]').onclick=()=>{
    samples={}
    for(const b of keys){b.querySelector('b').textContent=labels[b.dataset.osl];b.classList.remove('mint')}
    for(const [id,,, ,v] of params)q('[name="'+id+'"]').value=v
    render()
  }
  render()
}
