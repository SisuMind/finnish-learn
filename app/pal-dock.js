// The shared component owns gestures, animation and the sheet. The host
// decides when lessons need silence and which connection can spend stars.
;(function (FI, sdk) {
  const height = selector => document.querySelector(selector)?.getBoundingClientRect().height || 0
  const dock = sdk.createPalDock({
    base: 'assets/pals/',
    storageKey: 'fi:pal-dock:v1',
    day: () => FI.Streak.localDay(),
    current: FI.Pals.current,
    careProfile: FI.Pals.careProfile,
    care: FI.Pals.care,
    paused: () => sdk.localAdoption()?.offered,
    sound: cue => FI.Sfx?.play(cue),
    foods: FI.Pals.foods,
    tools: (body,sheet) => FI.PalAssistant?.(body,sheet),
    soundEnabled: () => FI.Sfx?.isEnabled(),
    audioBusy: () => FI.voiceActive?.() || !!document.querySelector('[data-voice]'),
    peek: () => !!document.querySelector('.lib-read'),
    obscured: () => !!document.querySelector('.celebrate'),
    insets: () => ({
      top: Math.max(height('.shell-top'),height('.focus-bar')),
      bottom: Math.max(height('.shell-tabbar'),height('.lib-player')),
    }),
  })
  FI.PalEffects = dock.effects
  FI.PalDock = {...dock, sync(context) {
    const {view, phase} = context
    const reward = view==='learn' && ['result','complete'].includes(phase)
    const practice = view==='learn' && !reward
    const hidden = view==='gameplay' || (practice && ['listen','dictation'].includes(phase))
    dock.sync({...context, practice, reward, hidden})
  }}
})(window.FI, window.SisuPals)
