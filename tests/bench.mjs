import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {pattern,centered,optimise,protectedGate,area} from '../engine.mjs'
import {examples,makeReport,verify} from '../report.mjs'

const stress=[
  {formula:'C20H40N4O6',target:'15N',resolution:60000,recovery:.8},
  {formula:'I175Ca25',target:'light',resolution:500,recovery:.8},
  {formula:'I100Br25Cl25K19',target:'81Br:12 37Cl:6 41K',resolution:500,recovery:.8}
]
if(process.argv[2]!==undefined){
  const q=stress[+process.argv[2]]
  const start=performance.now(),proof=makeReport(q),ms=performance.now()-start
  const rssKiB=process.resourceUsage().maxRSS
  const text=JSON.stringify(proof,null,2)
  assert(text.length<8388608)
  verify(JSON.parse(text))
  const r=proof.result
  assert(Math.abs(r.leak-r.other.leak-r.contributors.reduce((s,c)=>s+c.leak,0))<1e-12)
  console.log(JSON.stringify({input:q,count:r.configurations,ms,rssKiB,bytes:Buffer.byteLength(text),roundtrip:true}))
  process.exit(0)
}
function bench(input){
  const t=performance.now(),lines=pattern(input.formula),buildMs=performance.now()-t
  const methods=[centered,optimise,protectedGate],times=methods.map(()=>[])
  // Rotate call order to share warm-up and cache effects.
  for(let i=0;i<36;i++)for(let j=0;j<3;j++){
    const k=(i+j)%3,t0=performance.now()
    const r=methods[k](lines,input)
    const dt=performance.now()-t0
    if(i>=6)times[k].push(dt)
    if(r)assert(area(r.lo,r.hi)>=input.recovery-1e-9)
  }
  const r=optimise(lines,input),b=centered(lines,input),g=protectedGate(lines,input)
  assert(Math.abs(r.centerLeak-b.leak)<1e-12&&r.leak<=b.leak+1e-12)
  const timing=Object.fromEntries(times.map((v,i)=>{
    v.sort((a,b)=>a-b)
    return [methods[i].name,{medianMs:(v[14]+v[15])/2,p95Ms:v[28]}]
  }))
  return {input,lines:lines.length,buildMs,timing,centerShare:b.purity,share:r.purity,
    leak:r.leak,centerLeak:b.leak,guardShare:g?.purity??null,guardCenter:g?.centerPurity??null}
}
const results={node:process.version,os:process.platform,arch:process.arch,
  runs:examples.map(bench),
  stress:stress.map((_,i)=>JSON.parse(execFileSync(process.execPath,[fileURLToPath(import.meta.url),String(i)],{encoding:'utf8'})))}
console.log(JSON.stringify(results,null,2))
assert(results.stress[0].ms<2000&&results.stress[0].rssKiB<512*1024)
