/*
 * PartyDash — Bumper table visual. One node update per authoritative frame.
 * No input handlers, network, timers, assets or local game state.
 */
let serial = 0
const W = 420, H = 520, CX = 210, CY = 260, RX = 171, RY = 183
const palettes = ['#f48666', '#9adacb', '#ffd67e', '#b2a1ff']
const NS = 'http://www.w3.org/2000/svg'
const seatMarks = [
  '<circle cx="0" cy="0" r="4.3" fill="currentColor"/>' ,
  '<path d="M0 -5.2 5.2 0 0 5.2 -5.2 0Z" fill="currentColor"/>' ,
  '<path d="M0 -5.2 5.2 4.2 -5.2 4.2Z" fill="currentColor"/>' ,
  '<rect x="-4.2" y="-4.2" width="8.4" height="8.4" rx="1" fill="currentColor"/>'
]
const cap = (v, min, max) => Math.min(max, Math.max(min, v))
const n = (v, fallback = 0) => Number.isFinite(v) ? v : fallback
function set(el, attr, value) { el.setAttribute(attr, typeof value === 'number' ? value.toFixed(2) : value) }
const view = (p) => Math.abs(p) < .001 ? 0 : p

export function createOnlinePuck(mount, selfSeat) {
  const id = 'pd-puck-' + ++serial
  const rotate = (Number(selfSeat) & 1) === 1 ? -1 : 1
  const own = cap(Number(selfSeat), 0, 3) | 0
  const svg = document.createElementNS(NS, 'svg')
  svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H)
  svg.setAttribute('preserveAspectRatio', 'xMidYMid meet')
  svg.setAttribute('role', 'img')
  svg.setAttribute('aria-label', 'Арена «Рикошет»: общая шайба, ворота и игроки. Ваш игрок отмечен белой рамкой.')
  svg.setAttribute('focusable', 'false')
  svg.style.cssText = 'display:block;width:100%;height:100%;max-width:100%;pointer-events:none;user-select:none;'
  const screws = [[26,29],[394,29],[26,491],[394,491]].map(([x,y]) =>
    '<g transform="translate('+x+' '+y+')"><circle r="8" fill="#121522" stroke="#79756e" stroke-width="1"/><circle r="4.2" fill="#6d6c6d"/><path d="M-2.7 2.7 2.7-2.7" stroke="#222434" stroke-width="1.25"/></g>'
  ).join('')
  const outerVents = [43,49,55].map(x => '<path d="M'+x+' 33h12" stroke="#8f8576" stroke-width="1.4" stroke-linecap="round"/>').join('')
  svg.innerHTML = `
    <defs>
      <linearGradient id="${id}-cab" x1="0" y1="0" x2="1" y2="1" gradientUnits="objectBoundingBox"><stop stop-color="#343446"/><stop offset="1" stop-color="#1b1b2a"/></linearGradient>
      <radialGradient id="${id}-ink"><stop stop-color="#303852"/><stop offset="1" stop-color="#171a2a"/></radialGradient>
      <linearGradient id="${id}-puck" x1="0" y1="0" x2="1" y2="1" gradientUnits="objectBoundingBox"><stop stop-color="#f8f2d9"/><stop offset=".44" stop-color="#a9b0c1"/><stop offset="1" stop-color="#41445d"/></linearGradient>
      <pattern id="${id}-dots" width="14" height="14" patternUnits="userSpaceOnUse"><circle cx="7" cy="7" r=".7" fill="#a2a9bf" opacity=".27"/></pattern>
      <pattern id="${id}-stripe" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0v7" stroke="#dedbcc" stroke-width="3" opacity=".22"/></pattern>
      <clipPath id="${id}-floor"><rect x="50" y="72" width="320" height="376" rx="30"/></clipPath>
    </defs>
    <rect x="9" y="10" width="402" height="506" rx="33" fill="#101321" opacity=".88"/>
    <rect x="11" y="8" width="398" height="501" rx="31" fill="url(#${id}-cab)" stroke="#d4c3a2" stroke-width="2"/>
    <rect x="17" y="14" width="386" height="488" rx="27" fill="none" stroke="#706777"/>
    ${screws}
    <rect x="40" y="55" width="340" height="409" rx="37" fill="#0f1320" stroke="#817d88" stroke-width="2"/>
    <rect x="50" y="72" width="320" height="376" rx="30" fill="url(#${id}-ink)" stroke="#efdab3" stroke-width="3"/>
    <g clip-path="url(#${id}-floor)">
      <path d="M50 72H370V260H50z" fill="#6b4c91" opacity=".16"/>
      <path d="M50 260H370V448H50z" fill="#99604c" opacity=".13"/>
      <rect x="50" y="72" width="320" height="376" fill="url(#${id}-dots)"/>
      <path d="M51 112H369M51 408H369" fill="none" stroke="#d7cdad" stroke-width="1.2" stroke-dasharray="3 5" opacity=".36"/>
      <path d="M61 157V362M359 157V362" stroke="#7a829c" stroke-width="1" stroke-dasharray="1 9" opacity=".7"/>
      <path d="M50 260H370" stroke="#a797aa" stroke-width="1" stroke-dasharray="4 5" opacity=".66"/>
      <circle cx="210" cy="260" r="47" fill="#313a50" stroke="#9c8da6" stroke-width="1.35"/>
      <circle cx="210" cy="260" r="37" fill="none" stroke="#aea2b2" opacity=".35"/>
      <path d="M196 247l16 5-7 6 19 6-16 12 4-9-18-6 7-6z" fill="#d2c0a3" opacity=".68"/>
      <path d="M95 73v37c0 12 10 21 22 21h186c12 0 22-9 22-21V73M95 447v-37c0-12 10-21 22-21h186c12 0 22 9 22 21v37" stroke="#e5d4bc" stroke-width="1.2" fill="none" opacity=".36"/>
      <path d="M53 139l14 7m-14-1 14 7m-14 228 14-7m-14 13 14-7m300-240-14 7m14-1-14 7m14 228-14-7m14 13-14-7" stroke="#dfc5a1" stroke-width="1.2" opacity=".43"/>
      <path id="${id}-l0" d="M50 376h320v71H50Z" fill="none"/>
      <path id="${id}-l1" d="M50 73h320v71H50Z" fill="none"/>
      <rect id="${id}-sector" x="50" y="407" width="320" height="42" opacity="0" fill="#fff"/>
      <path id="${id}-split" d="M210 74V151M210 369V446" stroke="#e9ddc9" stroke-width="1" stroke-dasharray="3 5" opacity="0"/>
      <path id="${id}-timing-near" d="M50 363H370" stroke="#d7cdad" stroke-width="2" stroke-dasharray="3 6" opacity=".40"/>
      <path id="${id}-timing-far" d="M50 157H370" stroke="#d7cdad" stroke-width="2" stroke-dasharray="3 6" opacity=".40"/>
    </g>
    <g id="${id}-gate-far">
      <path d="M88 74l18-21h208l18 21v6H88Z" fill="#3b3b58" stroke="#e0cba7" stroke-width="2"/>
      <path d="M109 56h202l12 16H97z" fill="url(#${id}-stripe)"/>
      <path d="M105 75h210" stroke="#b2a1ff" stroke-width="3" stroke-linecap="round"/>
    </g>
    <g id="${id}-gate-near">
      <path d="M88 446l18 21h208l18-21v-6H88Z" fill="#3b3b58" stroke="#e0cba7" stroke-width="2"/>
      <path d="M109 463h202l12-16H97z" fill="url(#${id}-stripe)"/>
      <path d="M105 445h210" stroke="#f48666" stroke-width="3" stroke-linecap="round"/>
    </g>
    <path d="M41 168v184m338-184v184" stroke="#d39a6f" stroke-width="3" stroke-dasharray="18 8" stroke-linecap="round"/>
    ${outerVents}
    <text x="210" y="35" text-anchor="middle" fill="#e8d8b8" font-size="12" font-weight="850" letter-spacing="3.1" font-family="system-ui,sans-serif">Р И К О Ш Е Т</text>
    <text x="73" y="489" fill="#d1bc9e" opacity=".7" font-size="8" font-weight="700" letter-spacing="2" font-family="ui-monospace,monospace">PD / 02</text>
    <text x="347" y="489" text-anchor="end" fill="#d1bc9e" opacity=".7" font-size="8" font-weight="700" letter-spacing="2" font-family="ui-monospace,monospace">TABLE 01</text>
    <g id="${id}-paddles">
      ${palettes.map((color,i)=>`<g id="${id}-player-${i}" opacity="0">
        <ellipse rx="25" ry="12" cy="3" fill="#080b13" opacity=".61"/>
        <ellipse data-aura rx="30" ry="17" fill="none" stroke="${color}" stroke-width="2" opacity="0"/>
        <path data-stroke d="M-27 4Q0-17 27 4" fill="none" stroke="${color}" stroke-width="2.6" stroke-linecap="round" opacity="0"/>
        <rect x="-23" y="-8" width="46" height="16" rx="8" fill="${color}" stroke="#111522" stroke-width="1.6"/>
        <path d="M-17 3Q0-4 17 3" fill="none" stroke="#141725" stroke-width="1" opacity=".40"/>
        <g transform="translate(0 22)" style="color:${color}">
          <circle r="9" fill="#181928" stroke="${color}" stroke-width="1"/>
          ${seatMarks[i]}
        </g>
        <rect data-self x="-25" y="-10" width="50" height="20" rx="10" fill="none" stroke="#faf2db" stroke-width="2.4" opacity="0"/>
      </g>`).join('')}
    </g>
    <path id="${id}-trail" fill="none" stroke="#fff0b0" stroke-width="3" stroke-linecap="round" opacity=".6"/>
    <ellipse id="${id}-impact" rx="22" ry="12" stroke="#fff0c1" fill="none" stroke-width="2" opacity="0"/>
    <g id="${id}-ball">
      <ellipse rx="10.8" ry="7.5" cy="4" fill="#040610" opacity=".68"/>
      <ellipse rx="10.3" ry="8.6" fill="url(#${id}-puck)" stroke="#fff3cd" stroke-width="2"/>
      <ellipse rx="6.8" ry="4.7" cy="-1" fill="none" stroke="#4d5264" stroke-width="1.2" opacity=".7"/>
      <path d="M-5-3l3-1" stroke="#fff" stroke-width="1" stroke-linecap="round" opacity=".77"/>
    </g>
    <g id="${id}-serve" opacity="0">
      <circle r="18" fill="none" stroke="#f7dfb0" stroke-width="1.6" stroke-dasharray="2 4"/>
      <circle r="23" fill="none" stroke="#f7dfb0" stroke-width="1" stroke-dasharray="1 5" opacity=".47"/>
    </g>`
  mount.replaceChildren(svg)
  const get = name => svg.querySelector('#'+id+'-'+name)
  const plates = palettes.map((_,i)=> {
    const node=get('player-'+i)
    return {node, mark:node.querySelector('g'), aura:node.querySelector('[data-aura]'), stroke:node.querySelector('[data-stroke]'), self:node.querySelector('[data-self]')}
  })
  const puck=get('ball'), trail=get('trail'), impact=get('impact'), serve=get('serve')
  const sector=get('sector'), split=get('split')
  const timing=[get('timing-near'),get('timing-far')]
  function orient(x,y) { return [CX + RX * cap(n(x), -1.08, 1.08) * rotate, CY + RY * cap(n(y), -1.08, 1.08) * rotate] }
  function draw(scene) {
    const x = n(scene.x), y = n(scene.y), clock = Math.max(0, n(scene.elapsed))
    const count = cap(scene.scores?.length || scene.swings?.length || 2, 2, 4)
    const defender = Number.isInteger(scene.defender) && scene.defender < count && scene.defender >= 0 ? scene.defender : -1
    const served = clock >= n(scene.serveAt)
    const timingUp = served && Math.abs(y) >= .57 && defender !== -1
    set(split,'opacity',count > 2 ? .5 : 0)
    for (let i=0; i<plates.length; i++) {
      const p=plates[i]
      set(p.node, 'opacity', i < count ? 1 : 0)
      if (i >= count) continue
      const isNear = (i & 1) === (own & 1)
      const teamed = i < 2 ? i+2 < count : true
      const paddleX=teamed ? cap(x, i<2 ? -.84 : .19, i<2 ? -.19 : .84) : cap(x,-.86,.86)
      const [px,py]=orient(paddleX,i & 1 ? -.63 : .63)
      const since=clock-n(scene.swings?.[i],-10)
      const hitOpacity = since>=0 && since<.30 ? 1-since/.30 : 0
      set(p.node,'transform', 'translate(' + px.toFixed(2) + ' ' + py.toFixed(2) + ')')
      set(p.mark, 'transform', 'translate(0 ' + (isNear ? 22 : -22) + ')')
      set(p.self,'opacity',i===own ? 1 : 0)
      set(p.aura,'opacity',defender===i && served ? (timingUp ? .89 : .38) : 0)
      set(p.stroke,'opacity',hitOpacity)
      set(p.stroke,'transform', isNear ? 'scale(1 1)' : 'scale(1 -1)')
    }
    const receivingNear = defender !== -1 && (defender & 1) === (own & 1)
    if (defender >= 0) {
      const teamed = defender < 2 ? defender+2 < count : true
      const isWorldRight=defender>=2, right=rotate===1 ? isWorldRight : !isWorldRight
      set(sector,'x',teamed && right ? 210 : 50); set(sector,'width',teamed ? 160 : 320)
      set(sector,'y',receivingNear ? 363 : 72); set(sector,'height',85)
      set(sector,'fill',palettes[defender]); set(sector,'opacity',served ? (timingUp ? .20 : .075) : 0)
      timing.forEach((line,i)=>{
        const ready = served && (i===0)===receivingNear
        set(line,'opacity',ready ? (timingUp ? 1 : .58) : .22)
        set(line,'stroke',ready ? palettes[defender] : '#d7cdad')
      })
    } else {
      set(sector,'opacity',0)
      timing.forEach(line=>{set(line,'opacity',.22);set(line,'stroke','#d7cdad')})
    }
    const [bx,by]=orient(x,y)
    const [tx,ty]=orient(x-view(cap(n(scene.vx)*.053,-.22,.22)),y-view(cap(n(scene.vy)*.053,-.27,.27)))
    set(puck,'transform','translate('+bx.toFixed(2)+' '+by.toFixed(2)+')')
    set(serve,'transform','translate('+bx.toFixed(2)+' '+by.toFixed(2)+')')
    set(serve,'opacity',served ? 0 : .72)
    set(trail,'d','M'+tx.toFixed(2)+' '+ty.toFixed(2)+'L'+bx.toFixed(2)+' '+by.toFixed(2))
    set(trail,'opacity',served ? .55 : 0)
    const flash = cap((n(scene.flash)-clock)*4,0,1)
    set(impact,'cx',bx);set(impact,'cy',by);set(impact,'opacity',flash*.68)
  }
  draw({elapsed:0,serveAt:1,x:0,y:0,vx:0,vy:0,defender:-1,scores:[0,0],swings:[],flash:0,toward:0})
  return draw
}
