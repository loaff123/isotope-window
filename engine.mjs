import table from './data.json' with {type:'json'}

export const scale=1e11 // 200 iodine atoms still fit safely in an integer
export const maxLines=150000
export const minTarget=1e-10
export const defaults={formula:'C8H10N4O2',target:'15N',resolution:30000,recovery:.8}

function requireValue(ok,key){
  if(!ok)throw new Error(key)
}
const logFact=[0]
for(let n=1;n<=200;n++)logFact.push(logFact[n-1]+Math.log(n))

export function parse(formula){
  requireValue(typeof formula==='string'&&formula.length>0&&formula.length<100,'formula')
  const terms=[],seen=new Set()
  let atoms=0,size=1,index=0
  for(const [word,symbol,count] of formula.matchAll(/([A-Z][a-z]?)([0-9]*)/g)){
    requireValue(formula.startsWith(word,index)&&Object.hasOwn(table,symbol)&&
      !seen.has(symbol)&&count[0]!=='0','formula')
    index+=word.length
    seen.add(symbol)
    const n=count?Number(count):1
    requireValue(Number.isSafeInteger(n)&&n>=1&&(atoms+=n)<=200,'atoms')
    // Number of ways to distribute n atoms over k isotope counts.
    for(let i=1;i<table[symbol].length;i++){
      size=Math.round(size*(n+i)/i)
      requireValue(size<=maxLines,'size')
    }
    terms.push({symbol,n})
  }
  requireValue(index===formula.length,'formula')
  return {terms,size}
}
function counts({symbol,n}){
  const rows=table[symbol],out=[]
  function visit(j,left,log,mass,id,offset){
    if(j===rows.length){
      const p=Math.exp(log+left*Math.log(rows[0][2])-logFact[left])
      out.push({id,mass:mass+left*Math.round(scale*rows[0][1]),p,offset})
      return
    }
    const [number,weight,prob]=rows[j]
    for(let i=0;i<=left;i++){
      const label=i?' '+number+symbol+(i>1?':'+i:''):''
      visit(j+1,left-i,log+i*Math.log(prob)-logFact[i],mass+i*Math.round(weight*scale),
        id+label,offset+i*(number-rows[0][0]))
    }
  }
  visit(1,n,logFact[n],0,'',0)
  return out
}
function sum(items,value){
  let s=0,c=0
  for(const item of items){
    const v=value(item)-c,next=s+v
    c=(next-s)-v
    s=next
  }
  return s
}
export function pattern(formula){
  const {terms,size}=parse(formula)
  const groups=terms.map(counts),lines=[]
  function cross(j,mass,p,id,offset){
    if(j===groups.length){
      lines.push({id:id.trim()||'light',mass:mass/scale,units:mass,p,offset})
      return
    }
    for(const v of groups[j])cross(j+1,mass+v.mass,p*v.p,id+v.id,offset+v.offset)
  }
  cross(0,0,1,'',0)
  const total=sum(lines,v=>v.p)
  requireValue(lines.length===size&&Math.abs(total-1)<1e-10,'distribution')
  for(const v of lines)v.p/=total
  return lines
}

const invRoot=1/Math.sqrt(2*Math.PI)
// Upper normal tail for nonnegative x. A positive series at the centre,
// followed by Laplace's continued fraction for the Mills ratio.
function directTail(x){
  if(x>=38.5)return 0
  const density=invRoot*Math.exp(-.5*x*x)
  if(x<1.75){
    let term=x,s=x
    for(let k=1;k<=30;k++){
      term*=x*x/(2*k+1);s+=term
      if(term<1e-18)break
    }
    return .5-density*s
  }
  let r=0
  for(let k=x>6?23:x>3.5?53:160;k>0;k--)r=k/(x+r)
  return density/(x+r)
}
// Cache nearby survival probabilities. Between nodes integrate the
// Taylor expansion of exp(-anchor*s - s²/2) over a step <= 1/32.
const anchors=Array.from({length:289},(_,i)=>directTail(i/16))
const densities=anchors.map((_,i)=>invRoot*Math.exp(-.5*(i/16)**2))
function tail(x){
  if(x>18)return directTail(x)
  const k=Math.round(16*x),a=k/16,s=x-a
  let prev=0,term=1,acc=1
  for(let i=1;i<=18;i++){
    const next=-(a*s*term+s*s*prev)/i
    acc+=next/(i+1)
    prev=term;term=next
  }
  return anchors[k]-densities[k]*s*acc
}
export function area(l,h){
  if(h<=0)return tail(-h)-tail(-l)
  if(l>=0)return tail(l)-tail(h)
  return 1-tail(-l)-tail(h)
}
function quantile(p){
  const small=Math.min(p,1-p)
  let l=0,h=4
  for(let i=0;i<50;i++){
    const mid=(h+l)/2
    if(tail(mid)>small)l=mid
    else h=mid
  }
  return (p<.5?-1:1)*(h+l)/2
}
function cut(u,f){
  return {lo:quantile(u),hi:quantile(u+f)}
}
function limits({resolution,recovery}){
  requireValue(Number.isInteger(resolution)&&resolution>=500&&resolution<=5000000,'resolution')
  requireValue(Number.isFinite(recovery)&&recovery>=.5&&recovery<=.99,'recovery')
}
function context(lines,input){
  limits(input)
  const selected=lines.find(v=>v.id===input.target)
  requireValue(selected&&selected.p>=minTarget,'target')
  const {mass,p:probability}=selected
  const sigma=mass/input.resolution/Math.sqrt(8*Math.LN2)
  const nearby=[]
  for(const v of lines){
    // At most 150000 configurations. Even if all omitted tails fell
    // in the gate, their absolute area would be at most 1.5e-22.
    if(v===selected||v.p<1e-27)continue
    const d=(v.units-selected.units)/scale/sigma
    // For |d| >= 16 the whole feasible interval is at least 12 sigma
    // from the other centre. Total omitted area is below 1.8e-33.
    if(Math.abs(d)<16)nearby.push({mass:v.mass,id:v.id,p:v.p,d})
  }
  return {mass,probability,sigma,nearby}
}
function evaluate({lo,hi},nearby,retained){
  const leak=sum(nearby,v=>v.p*area(lo-v.d,hi-v.d))
  return {lo,hi,leak,purity:retained/(retained+leak)}
}
export function centered(lines,input){
  const {probability,nearby}=context(lines,input)
  return evaluate(cut((1-input.recovery)/2,input.recovery),nearby,probability*input.recovery)
}
// A fixed-width gate recovers least at the shift farthest from its
// midpoint. On the left half of the design space that shift is +D.
// Reflect the peaks to solve the other half with exactly the same code.
function design(lines,input,ppm){
  const {mass,probability,sigma,nearby}=context(lines,input)
  const f=input.recovery,D=mass*ppm/1e6/sigma
  if(D>=4||area(-4-D,4-D)<f)return null
  let lower=0,upper=4
  for(let i=0;i<54;i++){
    const w=(lower+upper)/2
    if(area(-w-D,w-D)<f)lower=w
    else upper=w
  }
  const ref=evaluate({lo:-upper,hi:upper},nearby,probability*area(-upper,upper))
  let best=ref
  for(const sign of [1,-1]){
    function right(x){
      // Solve the binding requirement at +D. Use absolute coordinates
      // to keep the output inside the four-sigma domain.
      let low=x,high=-x
      for(let i=0;i<52;i++){
        const y=(low+high)/2
        if(area(x-D,y-D)<f)low=y
        else high=y
      }
      return high
    }
    // In shifted-target probability coordinates the derivative is the
    // difference of a convex sum of exponentials at two increasing
    // endpoints. Its sign is the sign of a nondecreasing secant slope.
    function derivative(x){
      const y=right(x)
      return sum(nearby,({d,p})=>{
        const v=sign*d-D
        const edge=v>0?y:x
        return Math.sign(v)*p*Math.exp(v*(edge-D-v/2))*(-Math.expm1(-Math.abs(v)*(y-x)))
      })
    }
    let l=-4,h=-upper
    if(derivative(h)<=0)continue
    if(derivative(l)>0)h=l
    else for(let j=0;j<52;j++){
      const mid=(l+h)/2
      if(derivative(mid)<0)l=mid
      else h=mid
    }
    const x=(l+h)/2,y=right(x)
    const edges=sign===1?{lo:x,hi:y}:{lo:-y,hi:-x}
    const candidate=evaluate(edges,nearby,probability*area(x,y))
    if(candidate.leak<best.leak)best=candidate
  }
  const retained=probability*area(best.lo,best.hi)
  const all=nearby.map(({id,d,mass,p})=>({
    id,mass,p,leak:p*area(best.lo-d,best.hi-d),centerLeak:p*area(ref.lo-d,ref.hi-d)
  })).filter(v=>v.leak>0||v.centerLeak>0).sort((a,b)=>b.leak-a.leak)
  // Keep the largest 32 contributors for each gate, with an exact
  // (up to floating point) remainder from the same summands.
  const leaders=new Set([...all.slice(0,32),...all.slice().sort((a,b)=>b.centerLeak-a.centerLeak).slice(0,32)])
  const contributors=all.filter(v=>leaders.has(v))
  const rest=all.filter(v=>!leaders.has(v))
  const other={count:rest.length,leak:sum(rest,v=>v.leak),centerLeak:sum(rest,v=>v.centerLeak)}
  return {mass,probability,sigma,...best,retained,other,
    lowDa:mass+sigma*best.lo,highDa:mass+sigma*best.hi,
    centerLo:ref.lo,centerHi:ref.hi,centerLeak:ref.leak,centerPurity:ref.purity,
    targetId:input.target,guardPPM:ppm,contributors,configurations:lines.length}
}
export const optimise=(lines,input)=>design(lines,input,0)
export const protectedGate=(lines,input)=>design(lines,input,3)
export function analyze(input){
  limits(input)
  const lines=pattern(input.formula)
  return {lines,result:optimise(lines,input)}
}
