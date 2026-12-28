/* Interface sound effects — tiny Web Audio cues, no audio files.
   Every cue is a few short oscillator notes, so the site stays offline and
   licence-free. Sound is ON by default and follows preferences.sfx; the
   module is a no-op when Web Audio is missing (Node harness, old browsers)
   and never throws, so a blocked or suspended context can only mean silence.
   Cues are deliberately quiet and short: they sit under the Finnish audio. */
(function () {
  const FI = (window.FI = window.FI || {})
  const Ctor = window.AudioContext || window.webkitAudioContext

  let ctx = null
  let enabled = true
  let lastName = null
  let lastAt = 0

  function ensureCtx() {
    if (!Ctor) return null
    if (!ctx) {
      try { ctx = new Ctor() } catch { ctx = null }
    }
    if (ctx && ctx.state === 'suspended') {
      try { const p = ctx.resume(); if (p && p.catch) p.catch(() => {}) } catch { /* ignore */ }
    }
    return ctx
  }

  // [frequency Hz, start offset s, length s, waveform, peak gain]
  const CUES = {
    // Very short, low-gain gestures. Reuse the existing gesture-unlocked
    // audio context and master switch instead of starting a second player.
    'pal-fox': [[735,0,.09,'triangle',.036],[995,.07,.13,'sine',.032]],
    'pal-cat': [[570,0,.14,'sine',.041],[695,.06,.18,'triangle',.032],[480,.16,.12,'sine',.025]],
    'pal-dog': [[260,0,.12,'triangle',.058],[182,.07,.14,'triangle',.044]],
    'pal-rabbit': [[820,0,.08,'sine',.033],[760,.1,.08,'sine',.027]],
    'pal-squirrel': [[990,0,.07,'sine',.03],[1270,.08,.09,'sine',.03]],
    'pal-leaf': [[1200,0,.17,'sine',.02],[1520,.05,.22,'sine',.013]],
    'pal-water': [[414,.05,.09,'sine',.04],[750,.09,.13,'sine',.037]],
    'pal-food': [[198,.06,.08,'triangle',.045],[239,.22,.09,'triangle',.04]],
    'pal-grow': [[640,0,.14,'sine',.037],[1030,.11,.25,'sine',.033]],
    'pal-wave': [[810,0,.13,'sine',.036]],
    'pal-yawn': [[310,0,.25,'sine',.032],[203,.12,.28,'sine',.03]],
    stamp: [[125, 0, .11, 'triangle', .09], [86, .018, .13, 'sine', .07], [784, .13, .21, 'sine', .024]],
    tap: [[620, 0, 0.05, 'triangle', 0.05]],
    tab: [[520, 0, 0.05, 'sine', 0.05], [780, 0.045, 0.07, 'sine', 0.05]],
    pop: [[880, 0, 0.05, 'sine', 0.045]],
    correct: [[660, 0, 0.09, 'sine', 0.07], [880, 0.08, 0.15, 'sine', 0.07]],
    wrong: [[233, 0, 0.13, 'triangle', 0.06], [196, 0.1, 0.18, 'triangle', 0.06]],
    complete: [
      [523.25, 0, 0.1, 'sine', 0.07], [659.25, 0.1, 0.1, 'sine', 0.07],
      [783.99, 0.2, 0.1, 'sine', 0.07], [1046.5, 0.3, 0.26, 'sine', 0.07],
    ],
  }

  function play(name) {
    if (!enabled) return false
    const cue = CUES[name]
    if (!cue) return false
    // The same cue twice within a few frames is always an accident (a
    // re-render firing twice, a double tap); drop it instead of stacking.
    const now = Date.now()
    if (name === lastName && now - lastAt < 60) return false
    lastName = name
    lastAt = now
    const ac = ensureCtx()
    if (!ac) return false
    try {
      const t0 = ac.currentTime + 0.01
      for (const [freq, at, len, wave, peak] of cue) {
        const osc = ac.createOscillator()
        const gain = ac.createGain()
        osc.type = wave
        osc.frequency.value = freq
        gain.gain.setValueAtTime(0.0001, t0 + at)
        gain.gain.exponentialRampToValueAtTime(peak, t0 + at + 0.012)
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + at + len)
        osc.connect(gain)
        gain.connect(ac.destination)
        osc.start(t0 + at)
        osc.stop(t0 + at + len + 0.02)
      }
      return true
    } catch { return false }
  }

  FI.Sfx = {
    play,
    setEnabled(v) { enabled = v !== false },
    isEnabled() { return enabled },
    CUES: Object.keys(CUES),
  }
})()
