// Single playback owner shared by practice, games and the reader.
window.FI.createPronunciation = function ({ app, esc, t, th, toast, FAST }) {
  const FI = window.FI
  /* ── audio ──────────────────────────────────────────────────
     Pre-recorded clips win. An item may declare audio.path in the content
     pack (produced from the CSV columns). Clips go through HTMLAudioElement:
     slow = playbackRate 0.5 with preservesPitch on, which is both genuinely
     slower and pitch-correct — unlike SpeechSynthesisUtterance.rate, which
     many engines clamp. Only items without a clip fall back to browser TTS;
     most devices have no fi-FI voice, so that fallback is called out in the
     Settings dialog and in the listen/dictation prompts.                    */
  function speechButton(text, path, label, cls = '', action = 'speak') {
    const name = th(label, { text })
    return `<button class="btn sm only-ico${cls ? ' ' + cls : ''}" data-act="${action}" data-text="${esc(text)}" data-audio="${esc(path ?? '')}" title="${name}" aria-label="${name}">${FI.icon('speaker')}</button>`
  }
  function replayButton(q, cls) {
    return `<button class="btn ${cls}" data-act="speak" data-text="${esc(q.audioText)}" data-audio="${esc(q.audioFile ?? '')}">${FI.icon('speaker')}${th('game.sound.replay')}</button>`
  }
  function speedButtons(q) {
    // The prompt stays out of accessible names in listening exercises.
    const buttons = ['normal', 'slow'].map(speed => {
      const rate = FI.SPEECH_RATE[speed]
      return `<button class="btn${speed === 'normal' ? ' primary' : ''}" data-act="speak" data-text="${esc(q.audioText)}" data-audio="${esc(q.audioFile ?? '')}" data-speed="${speed}" data-rate="${rate}">${FI.icon('speaker')}${th('audio.' + speed, { rate })}</button>`
    }).join('')
    const hint = !q.audioFile && !/\s/.test(q.audioText.trim()) ? `<p class="hintline">${th('audio.slowSyllables')}</p>` : ''
    return `<div class="audio-row">${buttons}</div>${hint}${voiceHint(q.audioFile)}`
  }

  // The reader and the practice views replace their DOM on a re-render.
  // Reattach the indicator to the same utterance, never to the next question.
  let voiceControl = null
  function syncVoice() {
    if (!voiceControl) return
    const { button, status } = voiceControl
    if (!button.isConnected) {
      const keys = Object.keys(button.dataset).filter(k => k !== 'voice')
      voiceControl.button = [...app.querySelectorAll('.speaker')].map(svg => svg.closest('button'))
        .find(b => b && keys.every(k => b.dataset[k] === button.dataset[k]))
      if (!voiceControl.button && button.dataset.act === 'lib-line-play') {
        voiceControl.button = app.querySelector('[data-act="lib-current"]')
      }
      if (!voiceControl.button) { voiceControl = null; return }
    }
    const el = voiceControl.button
    if (status === 'paused') delete el.dataset.voice
    else el.dataset.voice = status
    if (status === 'loading') el.setAttribute('aria-busy', 'true')
    else el.removeAttribute('aria-busy')
  }
  function clearVoice() {
    if (!voiceControl) return
    delete voiceControl.button.dataset.voice
    voiceControl.button.removeAttribute('aria-busy')
    voiceControl = null
  }
  let clipEl = null
  let playToken = 0
  // Automatic examples may have no visible speaker button. Reserve the
  // audio channel for the whole clip, including its loading and TTS fallback.
  let speaking = false
  FI.voiceActive = () => speaking
  // A queued clip that has not started yet (word → example chains). Kept apart
  // from ui.timer so an audio chain can never cancel a flow transition, and a
  // flow transition always cancels a stale chain.
  let speechTimer = null
  function stopSpeech() { clearTimeout(speechTimer); speechTimer = null }
  function stopSound() {
    speaking = false
    playToken++
    stopClip()
    stopSpeech()
    try { window.speechSynthesis?.cancel() } catch { /* speech is optional */ }
  }
  function stopClip() {
    clearVoice()
    if (!clipEl) return
    clipEl.onplaying = clipEl.onwaiting = clipEl.onended = clipEl.onerror = null
    try { clipEl.pause(); clipEl.currentTime = 0 } catch { /* not loaded yet */ }
  }
  function finnishVoice() {
    return (window.speechSynthesis?.getVoices?.() ?? []).some((v) => /^fi/i.test(v.lang))
  }
  /** Explicit warning instead of silently reading Finnish with a wrong voice. */
  function voiceHint(hasClip) {
    if (hasClip || finnishVoice() || !window.speechSynthesis) return ''
    return `<p class="hintline">${th('audio.voiceWarning')}</p>`
  }
  function ttsSpeak(text, slow, onStart, onDone) {
    if (!window.speechSynthesis) { toast(t('toast.audioUnsupported')); onDone?.(false); return }
    try {
      window.speechSynthesis.cancel()
      const raw = String(text)
      // Syllable commas force a real pause on engines that clamp `rate`.
      const spoken = slow && !/\s/.test(raw.trim()) ? FI.syllabify(raw).join(', ') : raw
      const u = new SpeechSynthesisUtterance(spoken)
      u.lang = 'fi-FI'
      u.rate = slow ? FI.SPEECH_RATE.slow : FI.SPEECH_RATE.normal
      u.pitch = slow ? 0.95 : 1
      const voice = (window.speechSynthesis.getVoices?.() ?? []).find((v) => /^fi/i.test(v.lang))
      if (voice) u.voice = voice
      u.onstart = onStart
      u.onend = () => onDone?.()
      u.onerror = () => onDone?.(false)
      window.speechSynthesis.speak(u)
    } catch { onDone?.(false) }
  }
  function speak(text, speed, audioPath, button) {
    stopSpeech()
    play(text, speed, audioPath, null, button)
  }
  /** One clip, no queue handling. `speak` and `speakSequence` both go through
      here so the clip-first / TTS-fallback logic exists exactly once. */
  function play(text, speed, audioPath, onDone, button) {
    let slow = speed === 'slow'
    let paused = false
    let attempt = 0
    speaking = true
    const token = ++playToken
    stopClip()
    if (window.speechSynthesis) { try { window.speechSynthesis.cancel() } catch { /* noop */ } }
    // `done` fires at most once and only for the clip that is still current,
    // so a stale `ended` from a superseded clip can never advance a sequence.
    let fired = false
    let usingFallback = false
    // Automatic playback can also start before the user touches the button.
    button ??= [...app.querySelectorAll('[data-act="speak"]')].find(b =>
      b.dataset.text === text && (b.dataset.speed ?? 'normal') === (speed ?? 'normal'))
    if (button) voiceControl = { button, status: 'loading' }
    syncVoice()
    const mark = status => {
      if (fired || token !== playToken || !voiceControl) return
      voiceControl.status = status
      syncVoice()
    }
    const done = (ok = true) => {
      if (fired || token !== playToken) return
      speaking = false
      fired = true
      clearVoice()
      onDone?.(ok)
    }
    const currentClip = () => !fired && !usingFallback && token === playToken
    const fallback = () => {
      if (paused || !currentClip()) return
      usingFallback = true
      mark('loading')
      ttsSpeak(text, slow, () => mark('playing'), done)
    }
    // A pause while play() is pending can reject the earlier promise even
    // after a subsequent resume. Only the latest attempt can trigger TTS.
    function begin() {
      const id = ++attempt
      mark('loading')
      try {
        clipEl.play()?.catch?.(() => { if (id === attempt) fallback() })
      } catch { fallback() }
    }
    if (!audioPath) return fallback()
    try {
      if (!clipEl) { clipEl = new Audio(); clipEl.preload = 'auto' }
      clipEl.src = audioPath
      clipEl.playbackRate = slow ? FI.SPEECH_RATE.slow : FI.SPEECH_RATE.normal
      clipEl.preservesPitch = true
      clipEl.onerror = fallback
      clipEl.onplaying = () => { if (!paused && currentClip()) mark('playing') }
      clipEl.onwaiting = () => { if (!paused && currentClip()) mark('loading') }
      clipEl.onended = () => { if (!paused && currentClip()) done() }
      begin()
    } catch { return fallback() }

    // Keep the audio element private. A reader holding an obsolete handle
    // must never change the speed or position of another utterance.
    return {
      pause() {
        if (!currentClip()) return false
        paused = true
        attempt++
        clipEl.pause()
        mark('paused')
        return true
      },
      resume() {
        if (!currentClip() || !paused) return false
        paused = false
        begin()
        return true
      },
      setSpeed(value) {
        if (!currentClip()) return false
        slow = value === 'slow'
        clipEl.playbackRate = FI.SPEECH_RATE[value]
        return true
      },
    }
  }
  /** Play clips back to back. Each step is `{ text, speed, path, sec }`, where
      `sec` is the declared clip length used to schedule the next one.
      Scheduling by declared duration instead of an `ended` listener keeps this
      deterministic: the regression suites stub Audio with a play() that never
      fires `ended`, and a real clip that stalls must not wedge the screen. */
  function speakSequence(steps) {
    stopSpeech()
    let at = 0
    steps.forEach((s, i) => {
      const fire = () => play(s.text, s.speed ?? 'normal', s.path ?? null)
      if (i === 0 || FAST) fire()
      else speechTimer = setTimeout(fire, at)
      const rate = (s.speed ?? 'normal') === 'slow' ? FI.SPEECH_RATE.slow : FI.SPEECH_RATE.normal
      // Unknown length (no clip, browser TTS) still gets a usable slot.
      at += Math.round(((s.sec || 1.2) / rate) * 1000) + 260
    })
  }
  /** How long a screen must stay up for an auto-played clip to finish. */
  function holdFor(sec, speed = 'normal') {
    if (FAST) return 0
    const rate = speed === 'slow' ? FI.SPEECH_RATE.slow : FI.SPEECH_RATE.normal
    return Math.round(((sec || 0) / rate) * 1000) + 320
  }
  return { speechButton, replayButton, speedButtons, syncVoice, stopSound, finnishVoice, voiceHint, speak, play, speakSequence, holdFor }
}
