/**
 * PartyDash / Пролив — original SVG harbor illustration.
 * Barrier coordinate "at" and recent-hit end time use seconds from round start.
 * Player 0 is at the bottom, player 1 is at the top.
 */
export function createHarbor(mount) {
  const N='http://www.w3.org/2000/svg'
  const uid='pd-harbor-'+(createHarbor.count=(createHarbor.count??0)+1)
  const id=(s)=>uid+'-'+s
  const ref=(s)=>'url(#'+id(s)+')'
  const use=(s,x,y,extra='')=>'<use href="#'+id(s)+'" x="'+x+'" y="'+y+'" '+extra+'/>'
  const rnd=(n)=>(Math.sin(n*798.323+3.99)*19798.337)%1
  const code=(n)=>String(n).padStart(2,'0')
  const WL=130, WR=234
  const within=(a)=>Math.max(0,Math.min(1,a))
  const wave=Array.from({length:170},(_,i)=>{
    const x=38+Math.abs(rnd(i+5.4))*288,y=10+Math.abs(rnd(i+18.7))*426,l=5+14*Math.abs(rnd(i+31))
    return '<path d="M'+x.toFixed(1)+' '+y.toFixed(1)+' q '+(l*.29).toFixed(1)+' -3 '+(l*.63).toFixed(1)+' 0 t '+(l*.55).toFixed(1)+' 0"/>'
  }).join('')
  let pylons='', steps='', bolts='', mooring='', windows=''
  for(let i=0;i<10;i++){
    const y=15+i*44
    pylons+='<path d="M32 '+y+'h23v10H32zm300 0h-23v10h23z" fill="#121e2c" opacity=".58"/><circle cx="45" cy="'+(y+5)+'" r="3" fill="#d0a478"/><circle cx="319" cy="'+(y+5)+'" r="3" fill="#d0a478"/>'
    if(i>0)steps+='<path d="M15 '+(y+10)+'h21m292 0h21" stroke="#573c3d" stroke-width="2"/>'
    bolts+='<path d="M23 '+y+'h7m304 0h7" stroke="#f6c39b" stroke-opacity=".31"/>'
    if(i<=6){const b=39+i*58;mooring+='<g transform="translate('+((i%2)?72:292)+' '+b+')"><circle r="5" fill="#122d46"/><ellipse cy="-2" rx="3.5" ry="3" fill="'+(i%2?'#f8cb67':'#e6a980')+'"/></g>'}
    windows+='<path d="M'+(20+(i%2)*2)+' '+(y+19)+'h9v12h-9zm'+(324-(i%2)*4)+' 0h9v12h-9z" fill="'+(i%4===0?'#f6ba65':'#594c55')+'"/>'
  }
  mount.innerHTML='<svg class="party-harbor-art" xmlns="'+N+'" viewBox="0 0 364 444" width="100%" height="100%" role="img" aria-label="Пролив: два катера уворачиваются от ящиков" preserveAspectRatio="xMidYMid meet"><defs>'+
   '<pattern id="'+id('water')+'" width="25" height="25" patternUnits="userSpaceOnUse"><path d="M0 24.5H25 M24.5 0V25" fill="none" stroke="#324c67" stroke-width=".5" stroke-dasharray="2 2"/></pattern>'+
   '<pattern id="'+id('grain')+'" width="7" height="7" patternUnits="userSpaceOnUse"><path d="M1 1h.5m3 2h.5m-2 2h.5m4-4h.5" stroke="#f4d8a4" stroke-opacity=".22" stroke-width="1"/></pattern>'+
   '<pattern id="'+id('hazard')+'" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="10" height="10" fill="#f3bd72"/><rect width="3" height="10" fill="#6a423d"/></pattern>'+
   '<pattern id="'+id('rail')+'" width="7" height="7" patternUnits="userSpaceOnUse"><path d="M.6 0v7" stroke="#b48b74" stroke-opacity=".64" stroke-width="2"/></pattern>'+
   '<g id="'+id('crate')+'">'+
   '<path d="M-17 5l3 11 31 1 4-12z" fill="#122139" opacity=".76"/><path d="M-19-11h38v20l-5 5h-28l-5-5z" fill="#75483f" stroke="#203045" stroke-width="2"/><path d="M-17-12h34v18h-34z" fill="#daa361" stroke="#402a31" stroke-width="2"/> <path d="M-13-8h26v10h-26z" fill="#8f5847"/><path d="M-11 0l17-7 5 1-17 8z" fill="#efb765"/><path d="M-15-9v12m30-12v12m-27 4h24" stroke="#fdcf80" stroke-opacity=".49" stroke-width="1"/><path d="M-25 9q6 4 11 1m27-1q6 3 12-1" fill="none" stroke="#8bd9d1" stroke-opacity=".6" stroke-width="1.5"/></g>'+
   '<g id="'+id('boat')+'"><path data-wake="" d="M-14 3Q-18 25-25 34m38-31Q18 25 25 34M-10 15l-5 22m24-22 5 22m-14-11v18" fill="none" stroke="#b3f0e2" stroke-width="2" opacity=".56" stroke-linecap="round"/>'+
   '<path d="M0-29Q19-22 22 17l-7 11h-30l-7-11q2-36 22-46z" fill="#0b172b" opacity=".65" transform="translate(2 5)"/>'+
   '<path d="M0-29Q19-22 22 17l-7 11h-30l-7-11q2-36 22-46z" fill="currentColor" stroke="#152439" stroke-width="2.7"/>'+
   '<path d="M0-24Q13-17 16 15l-4 8h-24l-4-8q2-29 16-39z" fill="#efe4bf" opacity=".85"/>'+
   '<path d="M0-24q10 6 13 22L0 3-13-2q3-16 13-22z" fill="currentColor"/>'+
   '<path d="M-12 3 0-1 12 3l2 8H-14z" fill="#26394b" stroke="#152439" stroke-width="1.5"/>'+
   '<path d="M-8 5-2 3m4 0 5 2" stroke="#9cd8d7" stroke-width="1.5" opacity=".72"/>'+
   '<path d="M-10 16h20v7h-20z" fill="#c69472"/><path d="M-4 25h8v4h-8z" fill="#22364c"/><circle cy="-11" r="3.6" fill="#21344c"/><path d="M-2-11h4m-2-2v4" stroke="#fff1bc" stroke-width="1"/></g>'+
   '<g id="'+id('rosette')+'"><circle r="14" fill="none" stroke="#bad9cf" stroke-width=".7"/><circle r="10.5" fill="none" stroke="#bad9cf" stroke-width=".65"/><path d="M0-19 4-5 19 0 4 4 0 19-4 4-19 0-4-5z" fill="#bad9cf"/><path d="M0-19 0 0 19 0 4 4 0 19 0 0-19 0-4-5z" fill="#526f78"/></g>'+
   '</defs>'+
   '<rect width="364" height="444" rx="1" fill="#182c46"/>'+
   '<rect x="37" width="290" height="444" fill="'+ref('water')+'"/>'+
   '<g fill="none" stroke="#77a6a8" stroke-opacity=".22" stroke-width="1.2">'+wave+'</g>'+
   '<path d="M84 12h92v420H84zm104 0h92v420h-92z" fill="#80bdb2" opacity=".038"/>'+
   '<g fill="none" stroke="#a9d8c6" stroke-opacity=".33" stroke-dasharray="5 6" stroke-width="1.35"><path d="M84 12v420m92-420v420m12-420v420m92-420v420"/><path d="M130 57v330m104-330v330" opacity=".38"/></g>'+
   '<path d="M88 91h84m20 0h84m-188 262h84m20 0h84" stroke="#dbd6a1" stroke-opacity=".21" stroke-width="1.2" stroke-dasharray="3 4"/>'+
   '<g><path d="M0 0H43l7 7v38l-8 9v35l8 9v58l-9 10v100l9 9v58l-8 9v46l8 8v41L43 444H0zM364 0h-43l-7 7v38l8 9v35l-8 9v58l9 10v100l-9 9v58l8 9v46l-8 8v41l7 7h43z" fill="#a57463" stroke="#122238" stroke-width="3"/>'+
   '<path d="M0 0H39v444H0zm325 0h39v444h-39z" fill="'+ref('grain')+'"/>'+
   '<path d="M0 5h16v434H0zm348 0h16v434h-16z" fill="#553e46"/>'+
   '<path d="M17 0v444m330-444v444" stroke="#dfae81" stroke-width="1" stroke-dasharray="2 2"/>'+
   '<g>'+steps+bolts+pylons+'</g>'+
   '<path d="M1 49h32v87H1zM331 308h32v87h-32zM2 308h23v64H2zM339 72h23v64h-23z" fill="#493949" stroke="#d09c78" stroke-width="1"/>'+
   '<path d="M1 56h32V46H1zm330 249h32v10h-32zM2 302h23v10H2zM339 66h23v10h-23z" fill="'+ref('rail')+'"/>'+
   '<g>'+windows+'</g>'+
   '<path d="M41 175h9v96h-9zm273 0h9v96h-9z" fill="'+ref('hazard')+'" stroke="#2b3041" stroke-width="1.5"/>'+
   '</g>'+
   '<g opacity=".95">'+mooring+'</g>'+
   '<g opacity=".37" transform="translate(182 222)">'+use('rosette',0,0)+'<path d="M-74 0H-25m50 0h49m-74 -44v19m0 50v19" stroke="#bad9cf" stroke-width=".6"/><text x="0" y="-24" text-anchor="middle" fill="#abd8ca" font-size="5" style="font:700 5px ui-monospace,monospace">СЕВ.</text></g>'+
   '<g fill="#78a8a6" style="font:700 7px ui-monospace,monospace;letter-spacing:1.6px" opacity=".73"><text transform="translate(64 305) rotate(-90)" text-anchor="middle">СЕКТОР ПОРТА · 07</text><text transform="translate(300 139) rotate(90)" text-anchor="middle">СЕКТОР ПОРТА · 07</text><text x="182" y="214" text-anchor="middle" opacity="0">NORTH CHANNEL</text></g>'+
   '<g opacity=".44" fill="#c5e0bb" style="font:600 10px ui-monospace,monospace"><text x="100" y="215" text-anchor="middle">01</text><text x="263" y="237" text-anchor="middle" transform="rotate(180 263 237)">02</text></g>'+
   '<g data-layer="highlights"><path data-row="0" d="M87 322h86v70H87z" fill="#f48666" opacity=".08"/><path data-row="1" d="M191 52h86v70h-86z" fill="#9adacb" opacity=".08"/></g><g data-layer="crates"></g>'+
   '<g data-player="0" transform="translate(130 353)" color="#f48666">'+use('boat',0,0)+'<circle data-hit="" r="30" fill="none" stroke="#f47e58" stroke-width="2.7" stroke-dasharray="5 4" opacity="0"/></g>'+
   '<g data-player="1" transform="translate(234 91) rotate(180)" color="#9adacb">'+use('boat',0,0)+'<circle data-hit="" r="30" fill="none" stroke="#f47e58" stroke-width="2.7" stroke-dasharray="5 4" opacity="0"/></g>'+
   '<path d="M.5.5h363v443H.5z" fill="none" stroke="#0f182a" stroke-width="3"/>'+
   '</svg>'
  const field=mount.querySelector('.party-harbor-art')
  field.style.display='block'
  field.style.overflow='hidden'
  field.style.pointerEvents='none'
  const boats=[0,1].map((p)=>field.querySelector('[data-player="'+p+'"]'))
  const hitRings=boats.map((boat)=>boat.querySelector('[data-hit]'))
  const rows=[0,1].map((p)=>field.querySelector('[data-row="'+p+'"]'))
  const layer=field.querySelector('[data-layer="crates"]')
  const records=new Map()
  const coord=[[WL,WR],[WR,WL]]
  const touch=[WL,WR]
  let lastTime=null
  return ({racers,barriers,elapsed})=>{
    if(!Number.isFinite(elapsed))return
    const dt=lastTime===null||elapsed<lastTime?Infinity:elapsed-lastTime
    lastTime=elapsed
    for(let i=0;i<2;i++){
      const racer=racers?.[i]
      const target=coord[i][racer?.lane===1?1:0]
      touch[i]=Math.abs(touch[i]-target)<.5 ? target : touch[i]+(target-touch[i])*(1-2**(-dt*13))
      const hitting=(racer?.hit??-1)>elapsed
      boats[i].setAttribute('transform','translate('+touch[i].toFixed(2)+' '+(i===0?353:91)+') rotate('+(i===0?0:180)+')')
      boats[i].setAttribute('style','opacity:'+(hitting?'.59':'1'))
      hitRings[i].setAttribute('opacity',hitting?'1':'0')
      rows[i].setAttribute('transform','translate('+(target-(i===0?WL:WR))+' 0)')
    }
    const seen=new Set()
    for(const b of barriers??[]){
      if(b.player!==0&&b.player!==1)continue
      if(b.at-elapsed>2.4||elapsed-b.at>.41)continue
      const key=b.player+':'+b.id
      seen.add(key)
      let crate=records.get(key)
      if(!crate){
        crate=document.createElementNS(N,'use')
        crate.setAttribute('href','#'+id('crate'))
        layer.append(crate)
        records.set(key,crate)
      }
      const f=within(1-(b.at-elapsed)/2.4), passed=Math.max(0,elapsed-b.at)
      const y=(b.player===0?222+131*f:222-131*f)+(b.player===0?1:-1)*36*passed
      const x=coord[b.player][b.lane===1?1:0]
      const rocking=Math.sin(elapsed*3+f*7+x*.07)*3.2
      crate.setAttribute('transform','translate('+x+' '+y.toFixed(2)+') rotate('+rocking.toFixed(2)+') scale('+(.68+.32*f).toFixed(2)+')')
      crate.setAttribute('opacity',Math.max(0,Math.min(1,f*7,1-passed*2.35)).toFixed(2))
    }
    for(const [key,crate] of records)if(!seen.has(key)){crate.remove();records.delete(key)}
  }
}
