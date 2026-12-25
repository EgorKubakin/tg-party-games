const paths = {
  pad: '<path d="M7 5h10q3 0 4 5l1 7q0 4-4 2l-3-3H9l-3 3q-4 2-4-2l1-7q1-5 4-5Z"/><path d="M6 10h4M8 8v4M15 11h.2M18 9h.2"/>',
  trophy: '<path d="M7 3h10v6q0 6-5 6T7 9ZM7 5H3q0 6 5 6m9-6h4q0 6-5 6m-4 4v5m-4 1h8"/>',
  help: '<circle cx="12" cy="12" r="9.5"/><path d="M9 9a3 3 0 1 1 5 2q-2 1-2 2.5M12 17h.1"/>',
  sound: '<path d="M11 4 5.5 9H2v6h3.5l5.5 5ZM15 9q3 3 0 6m3-9q6 6 0 12"/>',
  silent: '<path d="M11 4 5.5 9H2v6h3.5l5.5 5ZM16 9l6 6m0-6-6 6"/>',
  play: '<path d="M5 4q0-2 2-1l13 8q2 1 0 2L7 21q-2 1-2-1Z" fill="currentColor"/>',
  pause: '<path d="M8 5v14m8-14v14" stroke-width="4"/>',
  home: '<path d="M3 11 12 3 21 11v9h-6v-6H9v6H3Z"/>',
  dice: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M8 8h.1m7.9 0h.1m-4 4h.1m-4 4h.1m7.9 0h.1" stroke-width="3"/>',
  check: '<path d="m5 12 5 5 9-10"/>',
  zap: '<path d="M14 2 4 14h7l-1 8 10-13h-7Z" fill="#ffda3e"/>',
  bot: '<rect x="3" y="7" width="18" height="13" rx="4"/><path d="M12 3v4m-1-4h2M8 12v2m8-2v2"/>',
  keyboard:
    '<rect x="1" y="5" width="22" height="14" rx="3"/><path d="M6 9h.1M10 9h.1M14 9h.1M18 9h.1M6 12h.1M10 12h.1M14 12h.1M18 12h.1M9 15h6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  touch:
    '<path d="M8 13V4a2 2 0 0 1 4 0v7-3q3-1 3 2 3-1 3 2 3 0 3 3 0 7-5 7h-5q-3 0-5-4l-3-5q0-3 3-1l2 2Z"/>',
  flag: '<path d="M5 22V3q4-2 8 0t7 0v11q-3 2-7 0t-8 0"/>',
}
export type Icon = keyof typeof paths
export const icon = (name: Icon) =>
  '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round">' +
  paths[name] +
  '</svg>'
