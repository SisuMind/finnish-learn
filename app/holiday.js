// The holiday is a temporary visual layer. Never write a seasonal palette
// into the learner's saved theme or change the study calendar.
;(function (FI) {
  function phase(now) {
    if (now.getMonth() !== 11) return ''
    const day = now.getDate()
    if (day === 24 && now.getHours() >= 16) return 'eve'
    return day === 25 ? 'day' : day === 26 ? 'winter' : ''
  }

  function sync(enabled) {
    const root = document.documentElement.dataset
    const next = enabled === false ? '' : phase(new Date())
    if ((root.holiday || '') === next) return false
    if (next) root.holiday = next
    else delete root.holiday
    return true
  }

  function watch(preference, repaint) {
    let timer
    function schedule() {
      clearTimeout(timer)
      if (sync(preference())) repaint()
      // Local constructors account for clock changes. Recheck on resume
      // because a sleeping phone may have crossed a boundary or time zone.
      const now = new Date()
      const eve = new Date(now.getFullYear(),11,24,16)
      const midnight = new Date(now.getFullYear(),now.getMonth(),now.getDate()+1)
      const boundary = now < eve && eve < midnight ? eve : midnight
      timer = setTimeout(schedule, boundary - now + 50)
    }
    document.addEventListener('visibilitychange',schedule)
    window.addEventListener('pageshow',schedule)
    schedule()
  }
  function greeting(lang) {
    const row = {
      eve:['圣诞夜快乐','Happy Christmas Eve','Hyvää jouluaattoa!'],
      day:['圣诞快乐','Merry Christmas','Hyvää joulua!'],
      winter:['冬日安好','Happy Boxing Day','Hyvää tapaninpäivää!']
    }[document.documentElement.dataset.holiday]
    if (!row) return ''
    return `<span>${row[lang==='en'?1:0]}</span><span class="pill teal" lang="fi">${row[2]}</span>`
  }
  FI.Holiday = {phase,sync,watch,greeting}
})(window.FI)
