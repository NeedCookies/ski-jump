const paths = {
  pin:'<path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.8"/>',
  cup:'<path d="M7 3h10v6c0 8-10 8-10 0ZM7 5H3v2q0 5 5 5m9-7h4v2q0 5-5 5m-4 3v5m-5 1h10"/>',
  sound:'<path d="M3 9h4l5-4v14l-5-4H3Zm13 0q3 3 0 6m3-9q6 6 0 12"/>',
  mute:'<path d="M3 9h4l5-4v14l-5-4H3Zm13 1 5 5m0-5-5 5"/>',
  settings:'<circle cx="12" cy="12" r="3.2"/><path d="M10 2h4l.7 2.4 2 .9 2.3-1.1 2.1 3.4-1.7 2 .2 2.4 2.1 1.6-1.3 3.8-2.6-.1-1.6 1.5-.2 2.5L12 22l-1.3-2.2-2.3-.6-2.1 1.4-2.8-2.9 1.3-2.1-.6-2.3L2 12l.7-4 2.6-.2 1.4-1.6-.2-2.6Z"/>',
  full:'<path d="M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6"/>',
  exit:'<path d="M9 3v6H3m12-6v6h6m-6 12v-6h6m-12 6v-6H3"/>',
  play:'<path fill="currentColor" stroke="none" d="M5 4q0-2 2-1l14 8q1.6 1 0 2L7 21q-2 1-2-1Z"/>',
  mouse:'<rect x="5" y="2" width="14" height="20" rx="7"/><path d="M12 6v4"/>',
  wind:'<path d="M2 8h10a3 3 0 1 0-3-3m-7 7h17a3 3 0 1 1-3 3M5 16h5a2.5 2.5 0 1 1-2.5 2.5"/>',
  sun:'<circle cx="12" cy="12" r="4.6"/><path d="M12 1v2m0 18v2M1 12h2m18 0h2M4 4l1.5 1.5m13 13L20 20M4 20l1.5-1.5m13-13L20 4"/>',
  check:'<path stroke-width="3" d="m5 12 5 5 9-10"/>',
  close:'<path d="m6 6 12 12M6 18 18 6"/>',
  pause:'<path stroke-width="4" d="M8 5v14m8-14v14"/>',
  camera:'<rect x="2" y="6" width="20" height="15" rx="3"/><path d="m7 6 2-3h6l2 3"/><circle cx="12" cy="13" r="4"/>',
  retry:'<path d="M3 10a9 9 0 1 1 2 8M3 4v6h6"/>',
}
export const icon = key => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+paths[key]+'</svg>'
