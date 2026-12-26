import assert from 'node:assert/strict'
import {defaults,pattern,parse,area,analyze,scale} from '../engine.mjs'
import {makeReport,verify,examples} from '../report.mjs'
import data from '../data.json' with {type:'json'}
for(const rows of Object.values(data)){
  assert(Math.abs(rows.reduce((s,v)=>s+v[2],0)-1)<1e-12)
  for(const a of rows)assert(Math.abs(Math.round(a[1]*scale)/scale-a[1])<1e-13)
}
for(const bad of ['','C0','H02','C6H5OH','C2X','C(OH)2','H2O+','[Na]',' H2','H2 ','D2','C201','C1.5','C1e2','H2\n','ClCl','H_2','Ca200','C20H40N4O7','H9999999999999',null,{}])
  assert.throws(()=>parse(bad))
for(const patch of [{recovery:.49},{recovery:1},{resolution:5000001},{resolution:500.5},{target:'15N:99'},{target:'Light'},{target:42},{recovery:NaN}])
  assert.throws(()=>analyze({...defaults,...patch}))
assert.equal(parse('C8H10N4O2').size,2970)
const light=pattern(defaults.formula).find(v=>v.id==='light')
assert(Math.abs(light.mass-194.08037557)<1e-6)
const cl=pattern('Cl2')
assert.equal(cl.length,3)
assert(Math.abs(cl.find(v=>v.id==='37Cl').p-2*.7576*.2424)<1e-12)
for(const [a,b,p] of [[-1,1,.6826894921370859],[0,4,.4999683287581669],[4,9,3.167124183311981e-5],[10,12,7.6198530223841e-24]]){
  assert(Math.abs(area(a,b)-p)<p*1e-12)
}
for(const input of examples){
  const out=makeReport(input)
  verify(JSON.parse(JSON.stringify(out)))
  for(const r of [out.result,out.guard]){
    const total=r.contributors.reduce((s,v)=>s+v.leak,r.other.leak)
    assert(Math.abs(total-r.leak)<1e-13)
    assert(r.leak<=r.centerLeak)
  }
}
const p=makeReport(defaults)
assert(Math.abs(p.result.purity-.64493814246)<1e-9)
assert(p.drift[2].recovery<.74)
assert(p.guard.drift.every(v=>v.recovery>=.8-1e-10))
assert.equal(makeReport({...defaults,resolution:550000}).guard,null)
assert.equal(makeReport(examples[3]).result.purity,1)
for(const damage of [r=>r.result.purity+=.001,r=>r.input.target='13C',r=>r.guard.guardPPM=0,
 r=>r.result.lo+=.01,r=>r.drift.pop(),r=>r.result.other.count+=1e-9,
 r=>r.result.contributors.pop(),r=>r.result.leak=-1e-32,r=>r.view={guard:true,centered:1}]){
  const bad=structuredClone(p)
  damage(bad);assert.throws(()=>verify(bad))
}
console.log('Formula validation, caffeine mass, chlorine counts, Gaussian tails, drift, null case and nine report mutations passed')
