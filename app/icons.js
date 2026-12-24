/* Inline SVG icon set (Lucide-style, 24x24, currentColor).
   No icon font and no network request: the site stays a static bundle that
   also works from file://. Unknown names render an empty box so a typo can
   never break a template. */
(function () {
  const FI = (window.FI = window.FI || {})

  const P = {
    heart: '<path d="M12 21 3.7 12.5A5.7 5.7 0 0 1 12 4.7a5.7 5.7 0 0 1 8.3 7.8Z"/>',
    medal: '<circle cx="12" cy="15" r="6.5"/><path d="m8 10-5-8h6l4 6.5M14 6l2-4h5l-5 8M12 12.5v5M9.5 15h5"/>',
    chart: '<path d="M3 3v17h18M6 15l5-6 4 3 6-8"/><circle cx="11" cy="9" r="1.3" fill="currentColor"/>',
    today: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>',
    codex: '<path d="M3 16V5a2 2 0 0 1 2-2h11"/><rect x="6.5" y="6.5" width="15" height="14.5" rx="2.4"/><circle cx="11" cy="11" r="1.2" fill="currentColor" stroke="none"/><path d="m7 18 4-3 2.4 2 4.4-4 3.4 3.5"/>',
    articles: '<path d="M12 6Q8 3 2 4.5v14Q8 17 12 20q4-3 10-1.5v-14Q16 3 12 6Zm0 0v14"/>',
    games: '<path d="M8 5.2q4 1.1 8 0c3.1-.6 4.4 1.3 5 4.8l1 6.1c.5 3.4-2.2 4.1-4 2.4L15.3 16H8.7L6 18.5c-1.8 1.7-4.5 1-4-2.4L3 10c.6-3.5 1.9-5.4 5-4.8Z"/><path d="M6 10.8h4M8 8.8v4M15.3 11.9h.1M18 9.5h.1" stroke-width="2.1"/>',
    me: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6 8-6s8 2 8 6"/>',
    bookmark: '<path d="M6 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16l-6-4-6 4Z"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    music: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
    musicOff: '<path d="M9 18v-5M9 5l12-2v13M3 3l18 18"/><circle cx="6" cy="18" r="3"/><path d="M21 16a3 3 0 0 0-3.6-2.94M15 16.3a3 3 0 0 0 2.7 2.7"/>',
    theme: '<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor" stroke="none"/>',
    github: '<path fill="currentColor" stroke="none" d="M12 2C6.48 2 2 6.58 2 12.26c0 4.53 2.87 8.37 6.84 9.73.5.09.68-.22.68-.49 0-.24-.01-1.05-.01-1.9-2.78.62-3.37-1.21-3.37-1.21-.45-1.19-1.11-1.5-1.11-1.5-.91-.64.07-.63.07-.63 1 .07 1.53 1.06 1.53 1.06.9 1.57 2.35 1.12 2.92.86.09-.67.35-1.12.63-1.38-2.22-.26-4.56-1.14-4.56-5.07 0-1.12.39-2.03 1.03-2.75-.1-.26-.45-1.3.1-2.71 0 0 .84-.28 2.75 1.05a9.3 9.3 0 0 1 5 0c1.91-1.33 2.75-1.05 2.75-1.05.55 1.41.2 2.45.1 2.71.64.72 1.03 1.63 1.03 2.75 0 3.94-2.34 4.81-4.57 5.06.36.32.68.94.68 1.9 0 1.37-.01 2.48-.01 2.82 0 .27.18.59.69.49A10.27 10.27 0 0 0 22 12.26C22 6.58 17.52 2 12 2z"/>',
    backspace: '<path d="M3 12 9 4h11a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H9l-6-8Z"/><path d="m12 9 6 6m0-6-6 6"/>',
    close: '<path d="M18 6 6 18M6 6l12 12"/>',
    left: '<path d="m15 18-6-6 6-6"/>',
    down: '<path d="m6 9 6 6 6-6"/>',
    right: '<path d="m9 18 6-6-6-6"/>',
    arrowRight: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    arrowLeft: '<path d="M19 12H5M11 18l-6-6 6-6"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    flame: '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',
    share: '<path d="M12 15V3m-4 4 4-4 4 4M7 10H4v11h16V10h-3"/>',
    download: '<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>',
    upload: '<path d="M12 15V3M7 8l5-5 5 5M5 21h14"/>',
    trash: '<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/>',
    refresh: '<path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 3v6h-6"/>',
    play: '<path d="M8 5v14l11-7z" fill="currentColor"/>',
    pause: '<path d="M8.5 6v12M15.5 6v12" stroke-width="3.5"/>',
    stop: '<rect x="6" y="6" width="12" height="12" rx="1" fill="currentColor"/>',
    mail: '<rect x="2.5" y="4.5" width="19" height="15" rx="2.5"/><path d="M3 7.5l9 6 9-6"/>',
    repeatOne: '<path d="M3 11V9a4 4 0 0 1 4-4h13m-3-3 3 3-3 3M21 13v2a4 4 0 0 1-4 4H4m3 3-3-3 3-3M10.5 10.5l2-1.5v6"/>',
    volume: '<path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M16 9a4 4 0 0 1 0 6"/>',
    // iOS-style speaker with two waves; used wherever a pronunciation button
    // replaced its "发音" label with an icon.
    speaker: '<path d="M3.5 9.8v4.4a1.3 1.3 0 0 0 1.3 1.3h2.4l3.6 3a.9.9 0 0 0 1.4-.7V6.2a.9.9 0 0 0-1.4-.7l-3.6 3H4.8a1.3 1.3 0 0 0-1.3 1.3z"/><path class="wave-near" d="M15.5 9.2a4 4 0 0 1 0 5.6"/><path class="wave-far" d="M18 6.8a7.4 7.4 0 0 1 0 10.4"/>',
    sparkles: '<path d="M12 3l1.6 4.4L18 9l-4.4 1.6L12 15l-1.6-4.4L6 9l4.4-1.6z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
    book: '<path d="M4 4h7a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H4z"/><path d="M20 4h-7a3 3 0 0 0-3 3v13a2 2 0 0 1 2-2h8z"/>',
    trophy: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3"/>',
    star: '<path d="M12 2.6l2.85 5.9 6.5.9-4.7 4.55 1.13 6.45L12 17.4l-5.78 3 1.13-6.45-4.7-4.55 6.5-.9z"/>',
    sliders: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>',
    layers: '<path d="m12 2 9 5-9 5-9-5 9-5z"/><path d="m3 12 9 5 9-5"/><path d="m3 17 9 5 9-5"/>',
    headphones: '<path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="14" width="4" height="6" rx="1"/><rect x="17" y="14" width="4" height="6" rx="1"/>',
    zap: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
    external: '<path d="M14 3h7v7M21 3l-9 9M18 14v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h5"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18"/>',
    moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  }

  /** One inline <svg>. `cls` is appended to the shared `.ico` class. */
  FI.icon = function (name, cls) {
    const body = P[name] ?? ''
    if (name === 'speaker') cls = 'speaker' + (cls ? ' ' + cls : '')
    return `<svg class="ico${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`
  }
  // Tiny two-colour illustrations. The card back is identical for every
  // word, so the artwork cannot give away a pair.
  const gameArt = {
    memory: `<rect x="7" y="9" width="23" height="31" rx="5" fill="#5898e2" transform="rotate(-16 18 24)"/>
      <rect x="19" y="9" width="23" height="31" rx="5" fill="#15539d" stroke="#fff" stroke-width="2" transform="rotate(11 30 24)"/>
      <path fill="#ffde8b" d="m32 16 1.2 6.4L39 26l-6.5 1.2L29 33l-1.3-6.5L22 23l6.6-1.4Z"/>`,
    soundPic: `<rect x="5" y="15" width="31" height="25" rx="6" fill="#127267"/>
      <circle cx="15" cy="23" r="3" fill="#ffdc7c"/><path d="m8 35 9-8 4 3 6-7 7 12Z" fill="#83deba"/>
      <circle cx="33" cy="14" r="12" fill="#24a699" stroke="#fff" stroke-width="2"/>
      <path d="M27 13v3m4-8v12m4-10v8m4-6v4" stroke="white" stroke-width="2.5"/>`,
    sentencePuzzle: `<rect x="4" y="8" width="27" height="14" rx="5" fill="#cf7321"/>
      <rect x="6" y="26" width="15" height="14" rx="5" fill="#ffba47"/>
      <rect x="25" y="26" width="18" height="14" rx="5" fill="#ef9834"/>
      <rect x="34" y="5" width="12" height="15" rx="4" fill="#225783" transform="rotate(15 40 12)"/>
      <path d="M11 15h13M11 33h5m14 0h8" stroke="white" stroke-width="2.5"/>`,
    paradigm: `<circle cx="24" cy="25" r="19" fill="#375b9e"/>
      <path d="M24 10a15 15 0 0 1 15 15H24Z" fill="#98ccf8"/>
      <path d="M24 40A15 15 0 0 1 9 25h15Z" fill="#70babd"/>
      <path d="M24 10A15 15 0 0 0 9 25h15ZM24 40a15 15 0 0 0 15-15H24Z" fill="#fff" opacity=".94"/>
      <circle cx="24" cy="25" r="5" fill="#375b9e"/><path d="m17 3 7 13 7-13Z" fill="#f7ad37"/>`,
    flashcard: `<rect x="4" y="11" width="34" height="27" rx="5" fill="#56b8a4" transform="rotate(-13 21 24)"/>
      <rect x="10" y="13" width="34" height="27" rx="5" fill="#0e7368" stroke="#fff" stroke-width="2"/>
      <path d="M17 32l5-12 5 12m-8.5-3.5h7" stroke="white" stroke-width="2.6"/><path d="m31 22 4-3 4 3v-9h-8Z" fill="#ffdc7c"/>`,
    back: `<g fill="none" stroke="currentColor" stroke-width=".65">
      <path d="m24 4 20 20-20 20L4 24Z" opacity=".34"/><path d="m24 8 16 16-16 16L8 24Z" opacity=".55"/>
      <path d="M6 9h6M9 6v6M36 39h6m-3-3v6M7 37h4M9 35v4M37 9h4m-2-2v4" opacity=".65"/>
      <path d="M19 20a5 5 0 1 1 8 4c-2 1-3 1-3 3m0 5v.2" stroke-width="2.7"/></g>`,
  }
  FI.gameArt = name => `<svg viewBox="0 0 48 48" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${gameArt[name]}</svg>`

  FI.ICON_NAMES = Object.keys(P)
})()
