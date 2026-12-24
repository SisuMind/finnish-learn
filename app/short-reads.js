// Original reading track. Stable slugs, never display order, identify a
// completed chapter across revisions. The main A1 book retains its original
// nine-chapter sequence, character recordings and star ledger.
;(function (FI) {
  const lessons = [
    ['a2-avain','A2','Väärä avain','拿错了钥匙','The wrong key',[
      ['Seuraavana aamuna Nora tapasi uuden naapurin pihalla.','第二天早上，诺拉在院子里遇到了新邻居。','The next morning Nora met the new neighbour in the yard.'],
      ['– Olen Aino. Muutin eilen, mutta en pääse kellariin.','“我叫艾诺。我昨天搬来的，可是进不了地下室。”','“I’m Aino. I moved in yesterday, but I can’t get into the basement.”'],
      ['Aino näytti kahta avainta. Molemmissa oli sininen nauha.','艾诺拿出两把钥匙给她看。两把都系着蓝带子。','Aino showed her two keys. Both had a blue ribbon.'],
      ['– Tämä pitkä on pyörävaraston avain, Nora sanoi. – Kokeile lyhyttä.','“长的这把是自行车库的钥匙，”诺拉说，“试试短的。”','“The long one is for the bike shed,” said Nora. “Try the short one.”'],
      ['Ovi aukesi. Portaiden alla seisoi punainen polkupyörä.','门开了。楼梯下停着一辆红色的自行车。','The door opened. A red bicycle stood under the stairs.']
    ],'päästä · päästä kellariin','进入某处，目的地用入格。','To get into a place, use the illative for the destination.',
    'Mikä avain avasi kellarin oven?', ['Lyhyt avain','Pitkä avain','Kumpikaan ei sopinut'],0],
    ['a2-pyora','A2','Kenen pyörä?','谁的自行车？','Whose bike?',[
      ['Pyörän korissa oli kirjekuori. Siinä luki vain yksi sana: Elli.','车篮里有个信封，上面只写了一个词，埃莉。','There was an envelope in the basket. It had just one word on it, Elli.'],
      ['Aino vei kuoren yläkertaan ja soitti ovikelloa.','艾诺把信封拿到楼上，按了门铃。','Aino took the envelope upstairs and rang the doorbell.'],
      ['– Onko punainen pyörä sinun?','“红色的自行车是您的吗？”','“Is the red bicycle yours?”'],
      ['– Ei enää. Annoin sen viime syksynä pojalleni, mutta hän asuu nyt Turussa.','“已经不是了。我去年秋天把它送给了儿子，可他现在住在图尔库。”','“Not any more. I gave it to my son last autumn, but he lives in Turku now.”'],
      ['Elli avasi kuoren. Sen sisällä oli vanha kartta.','埃莉拆开信封，里面是一张旧地图。','Elli opened the envelope. Inside was an old map.']
    ],'poika → pojalle → pojalleni','向格 -lle 表示接收者，-ni 表示“我的”。','The ending -lle marks the recipient and -ni means my.',
    'Mitä kirjekuoressa oli?', ['Avain','Kartta','Valokuva'],1],
    ['a2-kartta','A2','Sininen viiva','蓝色的线','A blue line',[
      ['Karttaan oli piirretty sininen viiva talolta järvelle.','地图上画着一条蓝线，从楼房一直通到湖边。','A blue line had been drawn on the map from the building to the lake.'],
      ['– Tätä reittiä me ajoimme joka kesä, Elli kertoi.','“以前每个夏天我们都骑这条路，”埃莉说。','“We used to cycle this route every summer,” said Elli.'],
      ['– Voisimmeko ajaa sen yhdessä lauantaina? Aino kysyi.','“我们星期六可以一起骑一趟吗？”艾诺问。','“Could we cycle it together on Saturday?” Aino asked.'],
      ['Elli katsoi ikkunasta ulos. – Jos ei sada, lähden mielelläni.','埃莉往窗外看了看。“如果不下雨，我很乐意去。”','Elli looked out of the window. “If it doesn’t rain, I’d love to.”'],
      ['Ensin piti kuitenkin korjata pyörän takarengas.','不过得先修自行车的后轮胎。','First they needed to fix the back tyre.']
    ],'talolta → järvelle','-lta 表示从某处出发，-lle 表示到某处。','Use -lta for the starting point and -lle for the destination.',
    'Millä ehdolla Elli lähtee mukaan?', ['Jos Nora tulee','Jos on kuuma','Jos ei sada'],2],
    ['a2-matka','A2','Ensimmäinen retki','第一次出游','The first outing',[
      ['Perjantaina Sami vaihtoi renkaan. Lauantaina aurinko paistoi.','星期五萨米换了轮胎。星期六阳光明媚。','Sami changed the tyre on Friday. On Saturday the sun was shining.'],
      ['Elli lainasi poikansa pyörää. Aino ja Nora tulivat omilla pyörillään.','埃莉借了儿子的自行车。艾诺和诺拉各自骑车来了。','Elli borrowed her son’s bike. Aino and Nora came on their own bikes.'],
      ['Kun he pääsivät rantaan, vanha kahvila oli kiinni.','她们到湖边时，那家老咖啡馆关着门。','When they reached the shore, the old café was closed.'],
      ['– Ei se haittaa, Nora sanoi ja nosti laukusta termospullon.','“没关系，”诺拉说着从包里拿出保温瓶。','“That’s all right,” said Nora, taking a thermos out of her bag.'],
      ['Elli nauroi. – Kolme ihmistä ja kolme kuppia. Tällä kertaa laskin oikein!','埃莉笑了。“三个人，三个杯子。这次我数对了！”','Elli laughed. “Three people and three cups. I counted right this time!”']
    ],'kun he pääsivät','kun 引出时间从句。pääsivät 是第三人称复数过去式。','Kun introduces a time clause. Pääsivät is third-person plural past.',
    'Miksi he eivät menneet kahvilaan?', ['Se oli kiinni','Se oli kaukana','Siellä oli jono'],0],
  ]
  const shelf = (lang,esc,library) => {
    const zh = lang==='zh'
    return `<details class="study-note short-reads"><summary>${zh?'进阶短篇':'Short reads'} · ${lessons.length}</summary>
      ${lessons.map(([id,level,title,cn,en]) => `<button class="lib-item" data-act="lib-mini" data-id="${id}">
        <span class="lib-title-group"><small>${level} · ${esc(zh?cn:en)}</small><b lang="fi">${esc(title)}</b></span>
        ${FI.icon(library.shortReads?.[id]?'check':'right')}</button>`).join('')}</details>`
  }
  function open(id,{lang,esc,showModal,close,library,persist}) {
    const index = lessons.findIndex(l=>l[0]===id)
    if (index < 0) return
    const [,level,title,cn,en,lines,pattern,zhNote,enNote,prompt,options,answer] = lessons[index]
    const zh = lang==='zh'
    const next = lessons[index+1]
    const panel = showModal(`<div class="lib-pop"><div class="info-head"><h3 lang="fi">${level} · ${esc(title)}</h3>${close()}</div>
      <p>${esc(zh?cn:en)}</p>
      ${lines.map(([fi,cn,en])=>`<details class="study-note"><summary lang="fi">${esc(fi)}</summary>
        <p lang="zh-CN">${esc(cn)}</p><p lang="en">${esc(en)}</p></details>`).join('')}
      <p><b lang="fi">${esc(pattern)}</b> · ${esc(zh?zhNote:enNote)}</p>
      <fieldset class="short-check"><legend lang="fi">${esc(prompt)}</legend>
      ${options.map((s,i)=>`<button class="btn" lang="fi" data-option="${i}">${esc(s)}</button>`).join('')}
      <output aria-live="polite"></output></fieldset>
      ${next ? `<button class="btn primary" data-modal="lib-mini" data-id="${next[0]}">${zh?'下一篇':'Next'} · ${esc(next[2])}</button>`:''}</div>`,'info-modal')
    // A correct check records completion once without granting course
    // mastery or duplicating the main book's reading stars.
    panel.querySelectorAll('[data-option]').forEach(button => button.onclick = () => {
      const correct = Number(button.dataset.option)===answer
      button.disabled = true
      panel.querySelector('output').textContent = correct ? (zh?'回答正确':'Correct') : (zh?'再读一遍，试试其他选项':'Read again and try another option')
      if (!correct) return
      panel.querySelectorAll('[data-option]').forEach(b=>b.disabled=true)
      library.shortReads ??= {}
      library.shortReads[id] ??= Date.now()
      persist()
      const icon = document.querySelector('[data-act="lib-mini"][data-id="'+id+'"] .ico')
      if (icon) icon.outerHTML = FI.icon('check')
    })
  }
  FI.shortReads = {shelf,open,lessons}
})(window.FI)
