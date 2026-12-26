import fs from 'node:fs'
import {defaults} from './engine.mjs'
import {makeReport,verify} from './report.mjs'
const read=f=>{
  if(fs.statSync(f).size>8*1024*1024)throw Error('size')
  return JSON.parse(fs.readFileSync(f,'utf8'))
}
try{
  const [action,file,...rest]=process.argv.slice(2)
  if(rest.length)throw Error('usage')
  if(action==='--check'&&file){
    const r=verify(read(file))
    console.log(JSON.stringify({verified:true,input:r.input,purity:r.result.purity}))
  }else if(action==='--input'&&file)console.log(JSON.stringify(makeReport(read(file))))
  else if(!file&&(!action||action==='--json')){
    const proof=makeReport(defaults)
    if(action)console.log(JSON.stringify(proof))
    else {
      const r=proof.result
      console.log('Caffeine   C8H10N4O2   one 15N   R = 30000')
      console.log('Neutral mass interval (Da)',r.lowDa.toFixed(8),r.highDa.toFixed(8))
      console.log('Target recovery (%)',100*defaults.recovery)
      console.log('Centred / optimised share (%)',(100*r.centerPurity).toFixed(4),(100*r.purity).toFixed(4))
      console.log('Shift (ppm) / optimised recovery (%)')
      for(const row of proof.drift)console.log(row.ppm,(row.recovery*100).toFixed(4))
    }
  }else throw Error('usage')
}catch(e){
  console.error('Analysis failed:',e instanceof SyntaxError?'JSON':e.code||e.message)
  process.exitCode=1
}
