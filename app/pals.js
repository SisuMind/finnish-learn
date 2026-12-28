// Optional same-origin bridge. Keep the selected recipient in this tab for one group only.
;(function () {
  const connection = window.SisuPals.createConnection()
  const { companions, current, choose } = connection
  function mount(root, view, lang) {
    if (view !== 'me' && view !== 'today') return
    const rows = companions()
    const pal = current()
    if (view === 'today' && !pal) return
    const zh = lang === 'zh'
    const section = document.createElement('section')
    section.className = 'card sisupals'
    if (pal) {
      const image = document.createElement('sisu-pal')
      image.setAttribute('base', 'assets/pals/')
      image.setAttribute('label', pal.name)
      image.setAttribute('species', pal.species)
      image.setAttribute('level', String(pal.level))
      image.setAttribute('coat', pal.coat)
      image.style.width = '62px'
      image.style.height = '62px'
      section.append(image)
    }
    const text = document.createElement('span')
    text.textContent = pal ? pal.name + ' ' + '★'.repeat(pal.level) +
      (zh ? ' · 下一组新课的学习伙伴' : ' · Your pal for the next new group') : 'Sisu Pals'
    section.append(text)
    if (view === 'me') {
      if (!rows.length) {
        const hint = document.createElement('small')
        hint.textContent = zh
          ? '还没有连接伙伴。请在同一浏览器打开 Kids Learn，进入「家长中心 → 学习伙伴」，允许本机 Finnish Learn 连接，再回到这里选择伙伴。'
          : 'No companions connected. In the same browser, open Kids Learn → Parent Center → Learning companion. Allow Finnish Learn to connect, then return here to choose a pal.'
        section.append(hint)
        root.querySelector('.profile')?.append(section)
        return
      }
      const picker = document.createElement('select')
      picker.setAttribute('aria-label', zh ? '本次学习伙伴' : 'Choose a learning companion')
      picker.add(new Option(zh ? '不连接' : 'Off', ''))
      rows.forEach((row,i) => picker.add(new Option((i+1) + ' · ' + row.name, row.id)))
      picker.value = pal?.id || ''
      picker.onchange = () => {
        choose(picker.value)
        section.remove()
        mount(root, view, lang)
        root.querySelector('.sisupals select')?.focus()
      }
      const note = document.createElement('small')
      note.textContent = zh
        ? '下一次首次完成普通新组后自动断开。伙伴最多获得 2 颗星，受星星学堂每日上限约束，不扣芬兰语成绩。'
        : 'One new group only. Up to 2 companion stars within the Kids Learn daily limit. Your Finnish score stays unchanged.'
      section.append(picker,note)
      root.querySelector('.profile')?.append(section)
    } else root.querySelector('.today-hero')?.after(section)
  }
  window.FI.Pals = {...connection, mount}
})()
