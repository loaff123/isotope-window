const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const {chromium}=require('playwright')
const files=['data.json','app.mjs','engine.mjs','report.mjs','plot.mjs','site.css','index.html','LICENSE']
const root=process.env.STATIC_ROOT||path.resolve(__dirname,'..')
const server=require('node:http').createServer((req,res)=>{
  const name=req.url.slice('/isotope-window/'.length)||'index.html'
  if(!req.url.startsWith('/isotope-window/')||!files.includes(name))return res.writeHead(404).end()
  res.setHeader('Content-Type',({mjs:'text/javascript',html:'text/html',css:'text/css',json:'application/json'})[name.split('.').at(-1)]||'text/plain')
  res.end(fs.readFileSync(path.join(root,name)))
})
async function run(browser,url,width){
 const mobile=width<500
 const p=await browser.newPage({viewport:{width,height:mobile?844:940},isMobile:mobile,hasTouch:mobile})
 p.setDefaultTimeout(24000)
 const errors=[],issues=[],requests=[]
 p.on('pageerror',e=>{console.error(e.message);errors.push(e.message)})
 p.on('console',e=>{if(e.type()==='error')errors.push(e.text())})
 p.on('requestfailed',r=>errors.push(r.url()))
 p.on('request',r=>requests.push(r.url()))
 p.on('response',r=>{if(!r.ok()&&r.status()!==304)errors.push(r.url())})
 const shot=async name=>{if(process.env.CAPTURE)await p.screenshot({path:path.join(process.env.CAPTURE,width+'-'+name+'.png'),fullPage:true})}
 const scan=async()=>{
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
   issues.push(...await p.evaluate(async()=> (await window.axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa']}})).violations.map(v=>[v.id,v.nodes.map(n=>n.target)])))
 }
 const get=id=>p.textContent('#'+id)
 const file=obj=>p.setInputFiles('#file',{name:'data.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(obj))})
 const click=id=>mobile?p.tap('#'+id):p.click('#'+id)
 const preset=id=>p.selectOption('#example',String(id))
 const ready=()=>p.waitForFunction(()=>document.querySelector('#bars').textContent.includes('64.49%'))
 const resolution=async n=>{await p.fill('#resolution',String(n));await p.press('#resolution','Tab')}
 const {verify}=await import('../report.mjs')
 async function download(name){
    const event=p.waitForEvent('download')
    await click('export')
    const data=fs.readFileSync(await (await event).path(),'utf8')
    assert(data.length<8388608)
    const result=JSON.parse(data)
    verify(result)
    if(process.env.CAPTURE)fs.writeFileSync(path.join(process.env.CAPTURE,width+name+'.json'),data)
    return result
 }
 await p.goto(url);await ready()
 await p.evaluate(require('axe-core').source)
 assert.match(await get('bars'),/46.12%/)
 assert.match(await get('stress'),/73.56%/)
 await scan();await shot('caffeine')
 const old=await get('mass')
 await p.press('#probe','ArrowRight')
 assert.notEqual(await get('mass'),old)
 await p.click('#spectrum',{position:{x:65,y:90}})
 assert(Number(await p.inputValue('#probe'))<0)
 await click('reset')
 assert.equal(await p.inputValue('#probe'),'0')
 await click('guard');await click('lang')
 assert.match(await get('bars'),/56.94%/)
 assert.match(await get('caption'),/零漂移/)
 await scan();await shot('guard')
 await resolution(550000)
 assert(await p.isDisabled('#guard'))
 assert.match(await get('guardnote'),/无解/)
 await resolution(30000);assert(await p.isChecked('#guard'))
 await click('ref')
 const interval=await get('window')
 const saved=await download('')
 assert(saved.view.guard&&saved.view.centered)
 await preset(1);assert.match(await get('bars'),/93.78%/)
 await preset(2);assert.match(await get('name'),/硫酸铜/)
 await preset(3);assert.match(await get('bars'),/100.00%/)
 assert(await p.locator('#spectrum polyline').first().evaluate(el=>new Set(Array.from(el.points,v=>v.y)).size===1))
 await file(saved)
 await p.waitForFunction(()=>document.querySelector('#example').value==='4')
 assert.equal(await get('window'),interval);assert(await p.isChecked('#guard'))
 saved.result.purity=0
 await file(saved);await p.waitForSelector('#notice')
 assert.equal(await get('window'),interval)
 await p.fill('#formula','C6H12O6');await p.press('#formula','Enter')
 assert.equal(await p.inputValue('#target'),'light')
 await p.selectOption('#target','13C')
 await p.press('#recovery','ArrowRight')
 assert.match(await get('fraction'),/80.1/)
 await p.fill('#formula','Ca200');await p.press('#formula','Enter')
 assert(await p.isVisible('#notice'))
 assert.equal(await p.inputValue('#formula'),'C6H12O6')
 await resolution(1);assert.equal(await p.inputValue('#resolution'),'30000')
 if(!mobile){
   await resolution(500)
   await p.fill('#formula','I175Ca25');await p.press('#formula','Enter')
   assert.match(await get('spec'),/142,506/)
   await p.fill('#search','42Ca')
   assert(await p.locator('#target option').count()<=152)
   const dense=await download('-dense')
   await preset(0);await file(dense)
   await p.waitForFunction(()=>document.querySelector('#spec').textContent.includes('142,506'))
 }
 await p.reload();await ready();assert.match(await get('name'),/Caffeine/)
 assert(requests.every(s=>s.startsWith(url)),requests.join(','))
 console.log(JSON.stringify({width,requests:requests.length,errors,issues}))
 assert.deepEqual(errors,[]);assert.deepEqual(issues,[])
 await p.close()
}
async function main(){
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'})
 try{
   if(!process.argv[2])await new Promise(ok=>server.listen(0,'127.0.0.1',ok))
   const url=process.argv[2]||'http://127.0.0.1:'+server.address().port+'/isotope-window/'
   for(const width of [1280,390])await run(browser,url,width)
 }finally{await browser.close();server.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
