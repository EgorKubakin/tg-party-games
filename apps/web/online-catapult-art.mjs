const ns='http://www.w3.org/2000/svg'
const palette=['#f48666','#9adacb','#ffd67e','#b2a1ff']
const cap=(x)=>Math.max(0,Math.min(1,x))
const make=(tag,attrs={})=>{
  const n=document.createElementNS(ns,tag)
  for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v))
  return n
}
const pos=(x,y)=>(Number(x).toFixed(2)+' '+Number(y).toFixed(2))

/** Renders server snapshots only; all launch and score decisions stay in the round engine. */
export function createOnlineCatapult(mount,selfSeat){
  mount.innerHTML=`<svg class="party-online-catapult-art" xmlns="${ns}" viewBox="0 0 364 374" width="100%" height="100%" role="img" aria-label="Двор катапульт: цвета игроков, цели и шкалы силы" style="display:block;pointer-events:none">
  <path fill="#2f263a" d="M0 0h364v374H0z"/>
  <path opacity=".6" fill="#50364b" d="M0 124 31 94l22 17 58-38 37 37 28-25 46 21 55-32 58 45 29-19v113H0z"/>
  <circle cx="181" cy="63" r="29" fill="#f3b473" opacity=".91"/>
  <path stroke="#b87764" opacity=".72" d="M166 64h30m-25 5h20m-16 4h12"/>
  <path fill="#705059" d="M0 134h23v-16h12v17h14v-20h12v19h20v-11h11v18h177v-20h12v13h14v-21h13v21h14v-17h11v17h31v84H0z"/>
  <path fill="#3a2a3b" opacity=".77" d="M15 151h12v24H15zm31 2h13v23H46zm264 0h13v23h-13zm31 0h13v23h-13z"/>
  <path fill="#795250" d="M0 181h364v193H0z"/>
  <path fill="#a96c57" d="M19 200h326l16 174H3z"/>
  <path fill="#6d4749" d="M0 352h364v22H0z"/>
  <path fill="none" stroke="#dd9c70" stroke-width="1" opacity=".43" d="M6 352h352M9 310h346M13 272h338M16 238h332M18 219h328M182 201v173m-82-172-24 172m187-172 24 172"/>
  <g fill="#e1ae78" opacity=".46"><path d="M11 202h28v3H11zm314 0h28v3h-28zm-299 31h30v2H26zm275 0h30v2h-30z"/><path d="M0 355h364v.9H0z"/></g>
  <g data-layer="archers"></g><g data-layer="shots"></g>
  <path fill="none" stroke="#2a2337" stroke-width="3" d="M.6.6h362.8v372.8H.6z"/>
  </svg>`
  const svg=mount.querySelector('svg')
  const rows=svg.querySelector('[data-layer="archers"]')
  const shots=svg.querySelector('[data-layer="shots"]')
  const refs=[]
  let total=0

  function setup(count){
    rows.replaceChildren();shots.replaceChildren();refs.length=0
    const unit=314/count
    for(let i=0;i<count;i++){
      const left=25+i*unit,center=left+unit*.5,color=palette[i],self=i===selfSeat
      const scale=count===4?.91:count===3?1:1.04
      const g=make('g',{'data-catapult-seat':i})
      const tint=make('path',{d:'M'+pos(left+2,91)+'h'+(unit-4)+'v258H'+(left+2)+'z',fill:'#2b2235',opacity:self?.34:.17})
      const arches=make('path',{d:'M'+pos(center-23,187)+'V144q0-30 23-39 23 9 23 39v43z',fill:'#342c3f',stroke:color,'stroke-width':self?2:1,opacity:self?.94:.65})
      const target=make('g',{transform:'translate('+pos(center,151)+')'})
      const outer=make('path',{d:'M0-12 11 0 0 12-11 0Z',fill:color,stroke:'#372c3b','stroke-width':1.4})
      target.append(outer,make('circle',{r:5,fill:'#fff1d2'}),make('circle',{r:2,fill:'#633e44'}))
      const pedestal=make('path',{d:'M'+pos(center-17,179)+'h34v11h-34z',fill:'#673e45',stroke:'#c68362','stroke-width':1.4})
      const track=make('rect',{x:left+6,y:207,width:8,height:78,rx:1.5,fill:'#322637',stroke:'#c99372','stroke-width':.85})
      const fill=make('rect',{x:left+7,y:285,width:6,height:0,fill:color})
      const sweet=make('rect',{x:left+5,y:237,width:10,height:20,rx:1.2,fill:'#fff0c1',opacity:.75})
      const arrow=make('path',{d:'M0 0l6-3v6z',fill:'#ffeab5',transform:'translate('+pos(left+13,241)+')'})
      const arm=make('path',{fill:'none',stroke:'#382735','stroke-width':7,'stroke-linecap':'round'})
      const wooden=make('path',{fill:'none',stroke:'#e8a977','stroke-width':3.7,'stroke-linecap':'round'})
      const frame=make('g',{transform:'translate('+pos(center,316)+') scale('+scale+')'})
      frame.append(make('ellipse',{rx:26,ry:7,cy:22,fill:'#44303b',opacity:.7}),make('path',{d:'M-24 15h48v7h-48z',fill:'#523341',stroke:'#372c39','stroke-width':2}),make('path',{d:'M-15 17 0-12l15 29z',fill:color,stroke:'#3c2b38','stroke-width':2}),arm,wooden,make('circle',{r:5,cy:-4,fill:'#edd2a0',stroke:'#472e3e','stroke-width':1.5}))
      const em=make('path',{d:'M'+pos(center-11,347)+'h22',stroke:color,'stroke-width':self?4:2.5,'stroke-linecap':'round'})
      const flight=make('g',{opacity:0,'data-flight-seat':i})
      const tail=make('path',{fill:'none',stroke:color,'stroke-width':2,'stroke-dasharray':'3 4','stroke-linecap':'round'})
      const stone=make('circle',{r:5,fill:color,stroke:'#432d40','stroke-width':1.4})
      const bloom=make('path',{fill:'#fff0c1',d:'M0-17 1-5 10-12 6-4 17 0 6 3 12 11 3 7 0 17-3 7-11 12-7 3-17 0-7-3-12-11-3-6z',opacity:0})
      g.append(tint,arches,pedestal,target,track,fill,sweet,arrow,frame,em)
      flight.append(tail,stone,bloom)
      rows.append(g);shots.append(flight)
      refs.push({center,left,scale,fill,sweet,arrow,arm,wooden,flight,stone,tail,bloom,target})
    }
  }

  return function update({elapsed,archers}){
    if(!Array.isArray(archers)||archers.length<2||archers.length>4||!Number.isFinite(elapsed))return
    if(total!==archers.length){total=archers.length;setup(total)}
    for(let i=0;i<total;i++){
      const a=archers[i]
      const r=refs[i]
      const p=Number.isFinite(a.power)?cap(a.power):0,g=Number.isFinite(a.goal)?cap(a.goal):.5
      const top=285-78*cap(g+.135),bottom=285-78*cap(g-.135)
      r.fill.setAttribute('y',(285-78*p).toFixed(2))
      r.fill.setAttribute('height',(p*78).toFixed(2))
      r.sweet.setAttribute('y',top.toFixed(2))
      r.sweet.setAttribute('height',(bottom-top).toFixed(2))
      r.arrow.setAttribute('transform','translate('+pos(r.left+14,(top+bottom)/2)+')')
      const lever='M'+pos(-15-5*p,9+4*p)+' Q0 -4 '+pos(16-4*p,-17-9*p)
      r.arm.setAttribute('d',lever);r.wooden.setAttribute('d',lever)
      const shot=a.shot
      if(!shot||elapsed<shot.launched||elapsed>shot.until+.19){r.flight.setAttribute('opacity','0');r.target.setAttribute('opacity','1');continue}
      const span=Math.max(.08,shot.until-shot.launched),f=cap((elapsed-shot.launched)/span)
      const toX=r.center+(shot.hit?0:((shot.power>(shot.goal??a.goal))?17:-17))
      const point=(t)=>[r.center+15*r.scale+(toX-r.center-15*r.scale)*t,298-147*t-96*Math.sin(t*Math.PI)]
      const [x,y]=point(f)
      const after=elapsed>=shot.until
      r.flight.setAttribute('opacity',after?'.86':'1')
      r.stone.setAttribute('cx',x.toFixed(2));r.stone.setAttribute('cy',y.toFixed(2));r.stone.setAttribute('opacity',after?'0':'1')
      r.tail.setAttribute('d','M'+pos(...point(Math.max(0,f-.25)))+' L'+pos(...point(Math.max(0,f-.13)))+' L'+pos(x,y))
      r.tail.setAttribute('opacity',after?'0':'.75')
      r.bloom.setAttribute('transform','translate('+pos(toX,151)+') scale('+(shot.hit?1:.56)+')')
      r.bloom.setAttribute('opacity',after?'1':'0')
      r.target.setAttribute('opacity',after&&shot.hit?'.4':'1')
    }
  }
}
