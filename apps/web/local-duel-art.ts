import type { LocalView, Player } from './local-duel-engine.ts'

const peach = '#f48666'
const mint = '#9adacb'
const colors = [peach, mint] as const
const ns = 'http://www.w3.org/2000/svg'
function svg(mount: HTMLElement, label: string, markup: string) {
  const field = document.createElementNS(ns, 'svg')
  field.setAttribute('viewBox', '0 0 364 444')
  field.setAttribute('role', 'img')
  field.setAttribute('aria-label', label)
  field.innerHTML = markup
  mount.replaceChildren(field)
  return field
}
function get(field: SVGGElement | SVGSVGElement, name: string) {
  return field.querySelector<SVGElement>('[data-art="' + name + '"]')!
}
const dots = Array.from({ length: 95 }, (_, i) =>
  `<circle cx="${(17+i*89)%361}" cy="${(2+i*77)%443}" r="${i%7===0?1.35:.65}" fill="#f3d09a" opacity="${.12+(i%6)*.035}"/>`
).join('')

function cannon(p: Player) {
  const c = colors[p]
  return `<g transform="${p===1 ? 'rotate(180 182 222)' : 'translate(0 0)'}">
    <g transform="translate(182 362)">
      <ellipse cx="0" cy="27" rx="68" ry="15" fill="#211b28" opacity=".66"/>
      <path d="M-59 13h118l9 15h-136z" fill="#603d43" stroke="#1b1a2a" stroke-width="2.6"/>
      <circle cx="-42" cy="26" r="13" fill="#e1a56f" stroke="#30222d" stroke-width="4"/><circle cx="42" cy="26" r="13" fill="#e1a56f" stroke="#30222d" stroke-width="4"/>
      <path d="M-31 13-9-24H9L31 13z" fill="#9e6751" stroke="#342533" stroke-width="3"/><path d="M-22 8 0-19 22 8" stroke="#f0be87" stroke-width="1.7" fill="none"/>
      <g data-art="arm${p}"><path d="M-4 9-6-44 7-44 5 9z" fill="#d0a268" stroke="#342533" stroke-width="2.4"/><path d="M-14-42q14 9 28 0v-8h-28z" fill="${c}" stroke="#342533" stroke-width="2.2"/></g>
      <circle r="8" fill="#f2c88a" stroke="#392d3a" stroke-width="2.2"/>
    </g>
    <g transform="translate(63 408)">
      <rect width="238" height="13" rx="6.5" fill="#211d2b" stroke="#936a66" stroke-width="1"/>
      <rect data-art="target${p}" x="0" y="2" width="48" height="9" rx="3" fill="#ffe2a1"/>
      <rect data-art="power${p}" x="2" y="4" width="0" height="5" rx="2.5" fill="${c}"/>
    </g>
    <g data-art="cup${p}" transform="translate(180 279)"><ellipse cy="9" rx="18" ry="5" fill="#211b28" opacity=".65"/><path d="M-13-8h26l-4 17H-9z" fill="${c}" stroke="#2b2132" stroke-width="2.4"/><ellipse cy="-8" rx="13" ry="4" fill="#ebcfab" stroke="#4b3242" stroke-width="2"/><ellipse cy="-8" rx="8" ry="2" fill="#2b2132"/><path d="M-5-3v7" stroke="#fff2c9" stroke-width="1.5" fill="none"/></g>
    <circle data-art="shot${p}" r="6.7" cx="182" cy="318" fill="#ffe2a1" stroke="#4b2737" stroke-width="2.3" opacity="0"/>
  </g>`
}

export function createCatapult(mount: HTMLElement) {
  const field = svg(mount, 'Две катапульты и цели', `<defs><linearGradient id="duel-copper" x2="0" y2="100%"><stop stop-color="#214049"/><stop offset=".50" stop-color="#604746"/><stop offset="1" stop-color="#52384e"/></linearGradient><pattern id="duel-grid" width="22" height="22" patternUnits="userSpaceOnUse"><path d="M0 22V0h22" stroke="#ecb386" stroke-opacity=".14" fill="none"/></pattern></defs>
  <rect width="364" height="444" rx="14" fill="url(#duel-copper)"/>
  <rect x="14" y="14" width="336" height="416" rx="20" fill="url(#duel-grid)" stroke="#d7a170" stroke-opacity=".55" stroke-width="2"/>
  <path d="M29 226h306M38 31v382m288-382v382" stroke="#f2c797" stroke-opacity=".26" stroke-dasharray="5 6" fill="none"/>
  ${dots}<ellipse cx="182" cy="222" rx="39" ry="18" fill="#37293b" stroke="#c89570" stroke-width="1" stroke-dasharray="3 2"/>
  <path d="M159 222h46m-23-8v16" stroke="#d7af80" stroke-opacity=".5" stroke-width="1.2" fill="none"/>
  ${cannon(1)}${cannon(0)}`)
  const parts = ([0, 1] as const).map(p => ({
    arm: get(field, 'arm' + p), target: get(field, 'target' + p),
    power: get(field, 'power' + p), cup: get(field, 'cup' + p), shot: get(field, 'shot' + p),
  }))
  return ({elapsed, archers}: Extract<LocalView, { id: 'catapult' }>['scene']) => {
    for (const p of [0, 1] as const) {
      const a = archers[p], o = parts[p]!
      const cupX = 71 + a.goal * 222
      const start = Math.max(2, 234 * (a.goal - .115))
      o.target.setAttribute('x', String(start))
      o.target.setAttribute('width', String(Math.min(235 - start, 234 * .23)))
      o.power.setAttribute('width', String(a.power * 234))
      o.cup.setAttribute('transform', `translate(${cupX} 279)`)
      o.arm.setAttribute('transform', `rotate(${-a.power * 43} 0 0)`)
      if (a.shot) {
        const f = Math.max(0, Math.min(1, (elapsed - a.shot.launched) / .53))
        const land = a.shot.hit ? cupX : 71 + 222 * a.shot.power
        o.shot.setAttribute('opacity', '1')
        o.shot.setAttribute('transform', `translate(${(land - 182) * f} ${-47*f-86*Math.sin(f*Math.PI)})`)
      } else {
        o.shot.setAttribute('opacity', '0')
      }
    }
  }
}

export function createPuck(mount: HTMLElement) {
  const field = svg(mount, 'Общая шайба, две линии удара', `<defs><linearGradient id="duel-ice" x2="0" y2="100%"><stop stop-color="#265263"/><stop offset=".50" stop-color="#152e4c"/><stop offset="1" stop-color="#573c52"/></linearGradient><pattern id="duel-stripes" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0V9" stroke="#9bcfda" stroke-opacity=".16" stroke-width="2"/></pattern></defs>
  <rect width="364" height="444" rx="15" fill="#121827"/>
  <rect x="21" y="15" width="322" height="414" rx="20" fill="url(#duel-ice)" stroke="#7ea4b7" stroke-width="2"/>
  <path d="M24 60h316M24 384h316" stroke="#9bcfda" stroke-opacity=".4" stroke-dasharray="4 5" fill="none"/>
  <path d="M25 28h314v32H25zM25 384h314v32H25z" fill="url(#duel-stripes)"/>
  <path d="M115 20h134v27H115zm0 377h134v27H115z" fill="#0f1827" stroke="#818d9c" stroke-width="2"/>
  <path d="M130 22v20m15-20v20m15-20v20m15-20v20m15-20v20m15-20v20m15-20v20m15-20v20m-105 360v20m15-20v20m15-20v20m15-20v20m15-20v20m15-20v20m15-20v20m15-20v20" stroke="#818d9c" stroke-opacity=".6" fill="none"/>
  <path d="M24 222h316M47 64v317m270-317v317" stroke="#96b9d1" stroke-opacity=".21" fill="none" stroke-width="1.1"/>
  <circle cx="182" cy="222" r="35" stroke="#96b9d1" stroke-opacity=".45" fill="none" stroke-width="1.5"/><circle cx="182" cy="222" r="5" fill="#96b9d1" opacity=".42"/>
  ${dots}
  <circle data-art="halo" cx="182" cy="222" r="13" fill="none" stroke="#ffdfa1" opacity="0"/>
  <g data-art="bat1" color="${mint}"><path d="M-34-4q34 9 68 0v10q-34 11-68 0z" fill="#152332" stroke="#111a2a" stroke-width="4"/><path d="M-33-4q33 9 66 0v5q-33 9-66 0z" fill="currentColor"/><path d="M-22 1q22 5 44 0" fill="none" stroke="#e8fff5" stroke-width="1.3"/></g>
  <g data-art="bat0" color="${peach}"><path d="M-34-4q34 9 68 0v10q-34 11-68 0z" fill="#152332" stroke="#111a2a" stroke-width="4"/><path d="M-33-4q33 9 66 0v5q-33 9-66 0z" fill="currentColor"/><path d="M-22 1q22 5 44 0" fill="none" stroke="#fff6e3" stroke-width="1.3"/></g>
  <g data-art="puck"><circle cy="3" r="9" fill="#101825"/><circle r="8" fill="#fbda8c" stroke="#31222a" stroke-width="2"/><path d="M-3 -2q3-3 6 0" fill="none" stroke="#ffeaba" stroke-width="1.3"/></g>`)
  const halo = get(field, 'halo'), puck = get(field, 'puck'), bats = [get(field, 'bat0'), get(field, 'bat1')]
  return (s: Extract<LocalView, { id: 'puck' }>['scene']) => {
    const x = 182 + s.x * 149, y = 222 + s.y * 173
    puck.setAttribute('transform', `translate(${x} ${y})`)
    halo.setAttribute('cx', String(x)); halo.setAttribute('cy', String(y))
    halo.setAttribute('opacity', s.elapsed < s.flash ? '.75' : s.elapsed < s.serveAt ? '.36' : '0')
    for (const p of [0, 1] as const) {
      const swing = Math.max(0, 1 - (s.elapsed - s.swings[p]) / .27)
      const by = p === 0 ? 363 - swing * 11 : 81 + swing * 11
      bats[p]!.setAttribute('transform', `translate(${Math.min(309, Math.max(55, x))} ${by}) rotate(${p===0 ? 180 : 0})`)
    }
  }
}

