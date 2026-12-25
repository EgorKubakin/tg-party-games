import {createHarbor} from './local-duel-harbor.mjs'

const ns='http://www.w3.org/2000/svg'
const colors=['#f48666','#9adacb','#ffd67e','#b2a1ff']
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v))
const mk=(tag, attrs={})=>{
  const n=document.createElementNS(ns,tag)
  for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v))
  return n
}

/**
 * Online 2–4 player version of the harbor course.
 * Only draws state: no input routing, fake rivals, prediction of scores, or clocks.
 * Individual slots have own two parallel lanes; one pad calls the existing local-player handler.
 */
export function createOnlineHarbor(mount,selfSeat) {
  createHarbor(mount)
  const field=mount.querySelector('.party-harbor-art')
  field.classList.add('party-online-harbor-art')
  field.setAttribute('aria-label','Онлайн-арена «Пролив»: катера проходят между плавучими ящиками')
  const boats=field.querySelectorAll('[data-player]')
  const boat=boats[0].querySelector('use').getAttribute('href')
  const crate=field.querySelector('defs > g[id$="-crate"]').id
  for(const node of [...boats,field.querySelector('[data-layer="highlights"]'),field.querySelector('[data-layer="crates"]'),field.querySelector('g[stroke-dasharray="5 6"]'),field.querySelector('path[d="M84 12h92v420H84zm104 0h92v420h-92z"]')])node?.remove()
  const strips=mk('g',{'data-online-harbor':'tracks'})
  const hazards=mk('g',{'data-online-harbor':'hazards'})
  const hulls=mk('g',{'data-online-harbor':'boats'})
  const subjects=new Map(), obstacleNodes=new Map()
  field.append(strips,hazards,hulls)
  let seatCount=0, clock=0, self=-1

  const xLane=(seat,lane,count)=>{
    const step=219/count
    const base=72+(seat+.5)*step
    return base+(lane===1?1:-1)*Math.min(18,step*.24)
  }

  function build(count,localSeat) {
    strips.replaceChildren()
    hulls.replaceChildren()
    hazards.replaceChildren()
    subjects.clear()
    obstacleNodes.clear()
    const step=219/count
    for(let i=0;i<count;i++){
      const left=72+i*step
      const color=colors[i]
      const own=i===localSeat
      const track=mk('g',{'data-course-seat':i})
      track.append(mk('path',{d:'M'+left.toFixed(2)+' 70v307h'+step.toFixed(2)+'V70z', fill:'#152d44',opacity:own?.51:.38}))
      if(i>0)track.append(mk('path',{d:'M'+left.toFixed(2)+' 70v307',stroke:'#9baed4','stroke-width':'.9','stroke-dasharray':'4 5',opacity:'.6'}))
      const marker=mk('path',{
        d:'M'+(left+5).toFixed(2)+' 90h'+(step-10).toFixed(2),
        stroke:color,'stroke-width':own?3:2,opacity:own?'.95':'.63',
      })
      track.append(marker)
      for(let lane=0;lane<2;lane++){
        const x=xLane(i,lane,count)
        track.append(mk('path',{d:'M'+x.toFixed(2)+' 99v229',stroke:color,opacity:own?'.38':'.28','stroke-width':own?'1.4':'1','stroke-dasharray':'2 8'}))
      }
      strips.append(track)
      const group=mk('g',{color,'data-player-seat':i})
      const selection=mk('rect',{x:-23,y:-31,width:46,height:64,rx:9,fill:'none',stroke:'#f9edbd','stroke-width':2,'stroke-dasharray':'2 3',opacity:own?'.85':'0'})
      const hit=mk('path',{d:'M0-36 -6-42m13 7 6-7m10 11 8-3m-46 6 -8-4',fill:'none',stroke:'#ffb38d','stroke-width':2.8,'stroke-linecap':'round',opacity:0})
      const hull=mk('use',{href:boat})
      const status=mk('circle',{cy:39,r:4.7,fill:color,stroke:'#101a28','stroke-width':1.4})
      group.append(selection,hull,hit,status)
      hulls.append(group)
      subjects.set(i,{group,hit,hull,status,x:null})
    }
  }

  return function update(view) {
    const {racers,barriers,elapsed}=view
    if(!Array.isArray(racers)||racers.length<2||racers.length>4||!Number.isFinite(elapsed))return
    const count=racers.length, user=Number.isInteger(selfSeat)&&selfSeat>=0&&selfSeat<count?selfSeat:-1
    const first=count!==seatCount||user!==self||elapsed<clock
    const step=first?1:1-2**(-Math.max(0,elapsed-clock)*16)
    if(first)build(count,user)
    seatCount=count
    self=user
    clock=elapsed
    const size=count===4?.57:count===3?.67:.82
    const seen=new Set()
    for(const [seat,subject] of subjects){
      const racer=racers[seat]
      const target=xLane(seat,racer?.lane,count)
      subject.x=subject.x===null||Math.abs(target-subject.x)<.45 ? target : subject.x+(target-subject.x)*step
      const takingHit=Number.isFinite(racer?.hit)&&racer.hit>elapsed
      const clear=Number.isFinite(racer?.dodge)&&racer.dodge>elapsed
      subject.group.setAttribute('transform','translate('+subject.x.toFixed(2)+' '+(clear?346:350)+') scale('+size+')')
      subject.hull.setAttribute('opacity',takingHit?'.45':'1')
      subject.hit.setAttribute('opacity',takingHit?'1':'0')
      subject.status.setAttribute('r',clear?'7':'4.7')
    }
    for(const b of barriers??[]){
      const seat=b.player
      if(!Number.isInteger(seat)||seat<0||seat>=count||!Number.isFinite(b.at))continue
      if(b.at-elapsed>2.5||elapsed-b.at>.28)continue
      const key=seat+':'+b.id
      seen.add(key)
      let n=obstacleNodes.get(key)
      if(!n){n=mk('use',{href:'#'+crate,'aria-hidden':true,'data-hazard-seat':seat});hazards.append(n);obstacleNodes.set(key,n)}
      const f=clamp(1-(b.at-elapsed)/2.5,0,1)
      const x=xLane(seat,b.lane,count), y=106+244*f+Math.max(0,elapsed-b.at)*59
      const squeeze=size*(.72+.28*f)
      n.setAttribute('transform','translate('+x.toFixed(2)+' '+y.toFixed(2)+') rotate('+(3.5*Math.sin(elapsed*3+seat)).toFixed(2)+') scale('+squeeze.toFixed(3)+')')
      n.setAttribute('opacity',clamp(Math.min(f*9,1-3.3*(elapsed-b.at)),0,1).toFixed(2))
    }
    for(const [key,n] of obstacleNodes)if(!seen.has(key)){n.remove();obstacleNodes.delete(key)}
  }
}
