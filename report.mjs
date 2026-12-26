import {defaults,analyze,area,protectedGate,scale,optimise} from './engine.mjs'

export const examples=[
  defaults,
  {formula:'C12H22O11',target:'18O',resolution:120000,recovery:.85},
  {formula:'CuSO4',target:'34S',resolution:60000,recovery:.75},
  {formula:'NaF',target:'light',resolution:30000,recovery:.8}
]

export function clean(raw){
  if(!raw||Array.isArray(raw)||typeof raw!=='object')throw Error('input')
  const {formula,target,resolution,recovery}=raw
  if(Object.keys(raw).length!==4||typeof target!=='string'||target.length>260)throw Error('input')
  return {formula,target,resolution,recovery}
}

// Shift every component, hold the aperture and common width fixed.
// This sensitivity check applies to both designs.
export function drift(lines,r,ppm){
  if(!Number.isFinite(ppm)||Math.abs(ppm)>100)throw Error('drift')
  const shift=r.mass*ppm/1e6/r.sigma
  const recovery=area(r.lo-shift,r.hi-shift)
  const centerRecovery=area(r.centerLo-shift,r.centerHi-shift)
  let total=0,centerTotal=0
  for(const v of lines){
    const d=(v.units-Math.round(r.mass*scale))/scale/r.sigma+shift
    if(Math.abs(d)>44)continue
    total+=v.p*area(r.lo-d,r.hi-d)
    centerTotal+=v.p*area(r.centerLo-d,r.centerHi-d)
  }
  return {ppm,recovery,centerRecovery,purity:total?r.probability*recovery/total:null,
    centerPurity:centerTotal?r.probability*centerRecovery/centerTotal:null}
}

export function makeReport(raw,known){
  const input=clean(raw)
  const {lines,result}=known?{lines:known,result:optimise(known,input)}:analyze(input)
  const guard=protectedGate(lines,input)
  if(guard)guard.drift=[-3,0,3].map(v=>drift(lines,guard,v))
  return {guard,format:'isotope-window/1',input,result,drift:[-3,0,3].map(v=>drift(lines,result,v))}
}
function close(a,b,key){
  if(typeof a==='number'){
    if(['configurations','ppm','guardPPM','count','resolution'].includes(key)||a===0||a===1)return a===b
    if(['p','leak','centerLeak','purity','centerPurity','probability','recovery','centerRecovery','retained'].includes(key)&&!(b>=0&&b<=1))return false
    // Recomputed platform maths may differ by a few final digits.
    return Number.isFinite(b)&&Math.abs(a-b)<=1e-11*Math.max(Math.abs(a),1e-20)
  }
  if(a===null||typeof a!=='object')return a===b
  return b!==null&&typeof b==='object'&&Array.isArray(a)===Array.isArray(b)
    &&Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>Object.hasOwn(b,k)&&close(a[k],b[k],k))
}
export function verify(file){
  if(file?.format!=='isotope-window/1')throw Error('format')
  const expected=makeReport(file.input)
  if(Object.hasOwn(file,'view')){
    const v=file.view
    if(typeof v?.guard!=='boolean'||typeof v?.centered!=='boolean'||(v.guard&&!expected.guard))throw Error('view')
    expected.view={guard:v.guard,centered:v.centered}
  }
  if(!close(expected,file))throw Error('altered')
  const {result:r,input:q}=expected
  if(Math.abs(area(r.lo,r.hi)-q.recovery)>1e-9||r.leak>r.centerLeak||r.lo< -4||r.hi>4)throw Error('bounds')
  if(expected.guard){
    const g=expected.guard
    if(g.drift.some(v=>v.recovery<q.recovery-1e-9)||g.leak>g.centerLeak||g.lo< -4||g.hi>4)throw Error('drift')
  }
  return expected
}
