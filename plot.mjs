// Curve heights share one scale and use the same Gaussian as the integrals.
import {scale} from './engine.mjs'
export function draw(svg,r,ref,tr,lines){
  const {width:w,height:h}=svg.getBoundingClientRect()
  const a=ref?r.centerLo:r.lo,b=ref?r.centerHi:r.hi
  const x=t=>10+(w-20)*(t+5)/10,base=h-32
  const other=[]
  // Display-only filter. The sum of discarded amplitudes is below
  // 1e-12 times the target peak. The analysis uses its own bounds.
  const centre=Math.round(r.mass*scale)
  for(const v of lines){
    if(v.id===r.targetId||v.p<1e-12*r.probability/lines.length)continue
    const d=(v.units-centre)/scale/r.sigma
    if(Math.abs(d)<16)other.push([d,v.p])
  }
  const points=[]
  let high=0
  for(let i=0;i<=600;i++){
    const t=i/60-5
    const target=r.probability*Math.exp(-t*t/2)
    let background=0
    for(const [d,p] of other)background+=p*Math.exp(-((t-d)**2)/2)
    points.push([x(t),target,background])
    high=Math.max(high,target,background)
  }
  const y=v=>base-(base-32)*v/high
  function path(j){return points.map(p=>p[0].toFixed(2)+','+y(p[j]).toFixed(2)).join(' ')}
  let out='<defs>'
  for(const [id,color] of [['mint','#67e4c1'],['rose','#ffac8e']]){
    out+='<linearGradient id="'+id+'" x2="0" y2="1"><stop stop-color="'+color+'" stop-opacity=".52"/><stop offset="1" stop-color="'+color+'" stop-opacity=".08"/></linearGradient>'
  }
  out+='</defs>'
  for(let j=0;j<=4;j++)out+='<path stroke="#2a4056" d="M10 '+y(high*j/4)+'H'+(w-10)+'"/>'
  out+='<rect x="'+x(a)+'" y="24" width="'+(x(b)-x(a))+'" height="'+(base-24)+'" fill="#92abf6" opacity=".19"/>'
  const size=w>480?12:10
  for(const i of [-4,-2,0,2,4]){
    if(w<480&&Math.abs(i)===2)continue
    const tick=(r.mass+i*r.sigma).toFixed(Math.min(8,Math.max(3,Math.ceil(-Math.log10(r.sigma))+1)))
    out+='<path stroke="#597189" stroke-dasharray="3 5" d="M'+x(i)+' 26V'+base+'"/>'+
      '<text fill="#cee0f3" font-size="'+size+'" font-family="monospace" y="'+(base+20)+'" x="'+x(i)+'" text-anchor="middle">'+tick+'</text>'
  }
  for(const [j,id,color] of [[2,'rose','#ffac8e'],[1,'mint','#67e4c1']]){
    const d=path(j)
    out+='<polygon points="10,'+base+' '+d+' '+(w-10)+','+base+'" fill="url(#'+id+')"/>'+
      '<polyline points="'+d+'" stroke="'+color+'" stroke-width="2.4" fill="none"/>'
  }
  for(const bound of [a,b]){
    const at=x(bound)
    out+='<path stroke="#b4c8ff" stroke-width="1.5" stroke-dasharray="5 3" d="M'+at+' 23V'+base+'"/>'+
      '<path fill="#b4c8ff" d="M'+(at-4)+' 18h8l-4 6Z"/>'
  }
  out+='<text x="'+x(0)+'" fill="#84f8d7" font-size="12" text-anchor="middle" y="'+Math.max(14,y(r.probability)-10)+'">'+tr('Target','目标')+'</text>'
  svg.innerHTML=out+'<line id="scan" stroke="white" opacity=".74" y1="24" y2="'+base+'"/>'
  active={other,x,r}
  svg.setAttribute('aria-label',tr('Target and other signal densities on a common scale. Window in daltons ','目标和其他信号密度使用相同纵轴。窗口单位为道尔顿 ')+
    (r.mass+a*r.sigma).toFixed(8)+' – '+(r.mass+b*r.sigma).toFixed(8))
}


let active
export function probe(t){
  const {other,x,r}=active
  const marker=document.getElementById('scan')
  marker.setAttribute('x1',x(t))
  marker.setAttribute('x2',x(t))
  const target=r.probability*Math.exp(-t*t/2)
  let total=target
  for(const [d,p] of other)total+=p*Math.exp(-((t-d)**2)/2)
  return {share:target/total,mass:r.mass+t*r.sigma}
}
