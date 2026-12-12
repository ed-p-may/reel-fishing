const paths = {
  topo: 'M2 14Q0 8 7 6Q12 5 14 2C22 1 26 15 18 19S4 23 2 14ZM6 14Q4 10 10 9C17 4 18 7 19 11S9 21 6 14ZM10 13Q10 11 14 11Q17 13 13 14Z',
  wind: 'M2 8h10a3 3 0 1 0-3-3 M3 12h16a3 3 0 1 1-3 3 M5 16h4a3 3 0 1 1-3 3',
  book: 'M12 6Q7 3 2 5v15q5-2 10 1 5-3 10-1V5Q17 3 12 6v15 M5 9l4 1m-4 3 4 1m6-4 4-1m-4 5 4-1',
  sound: 'M2 9h4l5-4v14l-5-4H2z M15 8q4 4 0 8 M18 4q8 8 0 16',
  muted: 'M2 9h4l5-4v14l-5-4H2z M16 10l5 5m0-5-5 5',
  close: 'M5 5l14 14M19 5 5 19',
  moon: 'M21 14A9 9 0 0 1 10 3a9 9 0 1 0 11 11Z',
  sun: 'M17 12a5 5 0 1 0-10 0 5 5 0 1 0 10 0 M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2',
  cloud: 'M6 19a5 5 0 1 1 0-10 7 7 0 0 1 13 2 4 4 0 1 1-1 8Z',
  rain: 'M5 15a4 4 0 1 1 0-8 7 7 0 0 1 13 1 4 4 0 1 1 1 7M8 14l-2 5m7-5-3 8m8-8-2 5',
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M9 9a3 3 0 1 1 5 2l-2 2v1m0 3v.3',
  box: 'M2 8q0-2 2-2h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2zM8 6V3h8v3M2 12h8m4 0h8m-12-1h4v3h-4z',
  pin: 'M12 22Q4 13 4 9a8 8 0 1 1 16 0q0 4-8 13ZM15 9a3 3 0 1 0-6 0 3 3 0 1 0 6 0',
  log: 'M3 5h16a2 2 0 0 1 2 2v12H3zM6 3v4m12-4v4M3 10h18M7 14h4m3 0h3',
  fish: 'M2 12Q9 2 19 11l4-4-1 5 1 5-4-4Q10 22 2 12Z M8 8q3 4 0 8M6.5 11v.5 M10 7l3-3 3 4',
}
export function icon(name) {
  return (
    '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="' +
    paths[name] +
    '"/></svg>'
  )
}
