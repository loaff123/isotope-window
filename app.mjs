import {pattern,minTarget} from './engine.mjs'
import {examples,makeReport,verify,clean} from './report.mjs'
import {draw,probe} from './plot.mjs'

const $=id=>document.getElementById(id)
const put=(id,t)=>{$(id).textContent=t}
let requested=false,available=[]
let zh=false,index=0,ref=false,guard=false,report,lines,imported
const tr=(e,z)=>zh?z:e
const fmt=n=>n.toLocaleString('en-US')
const pct=v=>v===null?'—':(v>0&&v<.00005?'<0.005%':v<1&&v>.99995?'>99.995%':(v*100).toFixed(2)+'%')
const idName=id=>id==='light'?tr('All light','全轻同位素'):id
function names(){return [tr('Caffeine','咖啡因'),tr('Sucrose','蔗糖'),tr('Copper sulfate','硫酸铜'),tr('Sodium fluoride','氟化钠'),tr('Custom formula','自定义分子式')]}
function message(text=''){
  $('notice').hidden=!text
  put('notice',text)
}
function localise(){
  document.documentElement.lang=zh?'zh-CN':'en'
  document.querySelectorAll('[data-en]').forEach(e=>e.textContent=zh?e.dataset.zh:e.dataset.en)
  put('lang',tr('简中','English'))
  const choices=names().slice(0,imported?5:4)
  $('example').replaceChildren(...choices.map((s,i)=>new Option(s,i)))
  $('example').value=index
}
function controls(){
  const input=report.input
  $('target').value=input.target
  $('resolution').value=input.resolution
  $('rslider').value=Math.round(250*Math.log10(input.resolution/500))
  $('rslider').setAttribute('aria-valuetext',fmt(input.resolution))
  $('recovery').value=100*input.recovery
  put('fraction',Number((100*input.recovery).toFixed(5))+'%')
  $('guard').disabled=!report.guard
  $('guard').checked=guard
}
function options(){
  $('filter').hidden=available.length<=150
  const query=$('search').value.trim().toLowerCase()
  const matches=available.filter(v=>v.id.toLowerCase().includes(query))
  const shown=matches.slice(0,150)
  for(const id of [query,report.input.target]){
    const v=available.find(v=>v.id.toLowerCase()===id.toLowerCase())
    if(v&&!shown.includes(v))shown.unshift(v)
  }
  put('matches',tr(matches.length+' matches. Showing up to 150, plus the current and exact match.',matches.length+' 项匹配。最多显示 150 项及当前和精确匹配项。'))
  $('target').replaceChildren(...shown.map(v=>new Option(idName(v.id)+'  ·  M+'+v.offset,v.id)))
  $('target').value=report.input.target
}
function selected(){return guard?report.guard:report.result}
function inspect(){
  const pos=probe(Number($('probe').value)/100)
  const mass=pos.mass.toFixed(8)+' Da'
  const text=tr('Point share ','单点占比 ')+pct(pos.share)
  put('mass',mass);put('instant',text)
  $('probe').setAttribute('aria-valuetext',mass+' · '+text)
}
function redraw(){
  if(!report)return
  draw($('spectrum'),selected(),ref,tr,lines)
  inspect()
}
$('probe').oninput=inspect
function locate(e){
  const box=$('spectrum').getBoundingClientRect()
  $('probe').value=Math.round(1000*(e.clientX-box.left-10)/(box.width-20))-500
  inspect()
}
$('spectrum').onclick=locate
$('spectrum').onpointermove=e=>{if(e.pointerType==='mouse')locate(e)}
function render(){
  const r=selected(),q=report.input,stress=guard?r.drift:report.drift
  const name=names()[index]
  put('name',name)
  const formula=document.createElement('span')
  formula.textContent=q.formula.replace(/[0-9]/g,d=>'₀₁₂₃₄₅₆₇₈₉'[+d])
  $('name').append(formula)
  for(const id of ['opt','ref'])$(id).setAttribute('aria-pressed',(id==='ref')===ref)
  put('targetname',idName(q.target))
  put('fwhm','FWHM '+(r.sigma*Math.sqrt(8*Math.LN2)*1000).toPrecision(4)+' mDa')
  put('weight',tr('Natural share ','天然占比 ')+pct(r.probability)+'  ·  '+r.mass.toFixed(7)+' Da')
  put('window',(r.mass+(ref?r.centerLo:r.lo)*r.sigma).toFixed(8)+' – '+(r.mass+(ref?r.centerHi:r.hi)*r.sigma).toFixed(8)+' Da')
  const gain=(r.purity-r.centerPurity)*100
  put('gain',(gain>0?'+':'')+gain.toFixed(2)+tr(' pp',' 个百分点'))
  const bars=[]
  for(const [v,key] of [[r.purity,'opt'],[r.centerPurity,'ref']]){
    const el=document.createElement('div'),bar=document.createElement('i'),fill=document.createElement('b'),val=document.createElement('strong')
    fill.style.width=(v*100)+'%';bar.append(fill)
    val.textContent=pct(v)
    el.append($(key).textContent,bar,val)
    bars.push(el)
  }
  $('bars').replaceChildren(...bars)
  put('announce',idName(q.target)+' · '+$(ref?'ref':'opt').textContent+' · '+pct(ref?r.centerPurity:r.purity)+' · '+$('window').textContent)
  put('caption',guard?tr('Zero-drift shares. Both windows guarantee the requested recovery through ±3 ppm. They may recover different amounts at zero.',
    '显示零漂移占比。两个窗口在 ±3 ppm 内均满足要求，零漂移回收率可能不同。'):
    tr('Both windows recover '+$('fraction').textContent+' of the target at zero drift. Share measures how much of the collected signal belongs to it.',
       '零漂移时，两个窗口均回收目标信号的 '+$('fraction').textContent+'。占比指目标在窗口全部信号中的比例。'))
  put('guardnote',!report.guard?tr('Protection off. Infeasible within ±4σ. Reduce resolving power or recovery to enable drift protection.',
    '未启用保护，±4σ 范围内无解。请降低分辨本领或回收率以启用保护。'):
    guard?tr('Protection on. Minimise zero-drift interference while meeting the recovery floor at every shift.',
      '已启用保护。在所有偏移均满足最低回收率时，最小化零漂移的干扰。'):
      tr('Assumes exact calibration. Test a shift below or protect recovery over the full range.',
        '假设校准准确。下方可查偏移影响，也可启用全范围回收率保护。'))
  put('spec',fmt(lines.length)+tr(' count patterns · ±4σ limit',' 个构型 · 边界 ±4σ'))
  put('mode',$(ref?'ref':'opt').textContent)
  const key=ref?'centerLeak':'leak'
  const total=r.probability*(ref?stress[1].centerRecovery:stress[1].recovery)+r[key]
  const list=r.contributors.slice().sort((a,b)=>b[key]-a[key])
  const items=list.slice(0,5).map(v=>[v.id,v[key]])
  if(list.length>5||r.other.count)items.push([tr('Remaining','其他'),list.slice(5).reduce((s,v)=>s+v[key],r.other[key])])
  $('leaks').replaceChildren(...items.map(([id,p])=>{
    const row=document.createElement('div'),label=document.createElement('span'),val=document.createElement('span')
    label.textContent=idName(id);val.textContent=pct(p/total);row.append(label,val);return row
  }))
  if(!items.length)put('leaks',tr('No retained neighbours within 16σ.','16σ 内无保留的其他构型。'))
  $('stress').replaceChildren(...stress.map(v=>{
    const row=document.createElement('tr')
    for(const s of [(v.ppm>0?'+':'')+v.ppm+' ppm',pct(ref?v.centerRecovery:v.recovery),pct(ref?v.centerPurity:v.purity)]){
      const cell=document.createElement('td')
      cell.textContent=s;row.append(cell)
    }
    return row
  }))
  redraw()
}
function change(next,newIndex=index,prepared){
  try{
    const refresh=!report||report.input.formula!==next.formula
    const spectrum=prepared??(refresh?pattern(next.formula):lines)
    const proof=makeReport(next,spectrum)
    if(refresh||report.input.target!==next.target)$('probe').value=0
    report=proof;lines=spectrum;index=newIndex
    guard=requested&&!!proof.guard
    $('formula').value=next.formula
    localise()
    if(refresh){
      available=lines.filter(v=>v.p>=minTarget).sort((a,b)=>b.p-a.p)
      $('search').value=''
    }
    options()
    controls();render();message()
    return true
  }catch(e){
    if(report)controls()
    message(e.message==='size'?tr('More than 150,000 count patterns. Use a smaller formula.','超过 150,000 个构型，请缩小分子式。'):
      tr('Check the formula, target and model limits. The last valid result is still displayed.','请核对分子式、目标及参数范围。保留上次有效结果。'))
    return false
  }
}
function choose(i,view={}){
  requested=view.guard??false;ref=view.centered??false
  $('probe').value=0
  $('search').value=''
  const q=i===4?imported:examples[i]
  $('formula').value=q.formula
  change(q,i)
}
$('lang').onclick=()=>{zh=!zh;localise();options();render()}
$('example').onchange=e=>choose(+e.target.value)
$('reset').onclick=()=>choose(index)
$('chem').onsubmit=e=>{
  e.preventDefault()
  const formula=$('formula').value.trim()
  const q={...report.input,formula,target:'light'}
  try{
    const prepared=pattern(formula)
    q.target=prepared.reduce((a,b)=>a.p>b.p?a:b).id
    imported=q
    if(change(q,4,prepared))$('formula').value=formula
  }catch(err){
    $('formula').value=report.input.formula
    message(err.message==='size'?tr('Over 150,000 patterns. Use a smaller formula.','超过 150,000 个构型，请缩小分子式。'):
      tr('Use the supported symbols once each, without brackets or charges. Maximum 200 atoms.','请使用支持的元素，各写一次，不带括号及电荷。最多 200 个原子。'))
  }
}
$('search').oninput=options
$('target').onchange=e=>change({...report.input,target:e.target.value})
$('rslider').oninput=e=>{$('resolution').value=Math.round(500*10**(e.target.value/250))}
$('recovery').oninput=e=>put('fraction',e.target.value+'%')
$('rslider').onchange=e=>change({...report.input,resolution:Math.round(500*10**(e.target.value/250))})
$('resolution').onchange=e=>change({...report.input,resolution:e.target.valueAsNumber})
$('recovery').onchange=e=>change({...report.input,recovery:+e.target.value/100})
$('guard').onchange=e=>{requested=e.target.checked;guard=requested&&!!report.guard;render()}
for(const key of ['ref','opt'])$(key).onclick=()=>{ref=key==='ref';render()}
$('export').onclick=()=>{
  const url=URL.createObjectURL(new Blob([JSON.stringify({...report,view:{guard,centered:ref}},null,2)],{type:'application/json'}))
  const link=document.createElement('a');link.href=url;link.download='isotope-window.json';link.click()
  setTimeout(()=>URL.revokeObjectURL(url),1000)
}
$('import').onclick=()=>$('file').click()
$('file').onchange=async e=>{
  const f=e.target.files[0]
  if(!f)return
  e.target.value=''
  try{
    if(f.size>8388608)throw Error('size')
    const obj=JSON.parse(await f.text())
    const q=Object.hasOwn(obj,'format')?verify(obj).input:clean(obj)
    if(!obj.format)makeReport(q)
    imported=q;choose(4,obj.view)
  }catch{
    message(tr('Invalid model or altered report. Previous result kept.','模型无效或报告已篡改。保留此前结果。'))
  }
}
choose(0)
new ResizeObserver(redraw).observe($('spectrum'))
