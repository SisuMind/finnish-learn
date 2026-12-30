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
    ["a1-kello", "A1", "Mihin aikaan?", "几点？", "What time?", [
      ["Nora on kotona.", "诺拉在家。", "Nora is at home."],
      ["Puhelin soi. Se on Sami.", "电话响了，是萨米。", "The phone rings. It’s Sami."],
      ["– Mennäänkö kahville tänään?", "“我们今天去喝咖啡吗？”", "“Shall we go for coffee today?”"],
      ["– Joo! Kolmelta vai neljältä?", "“好啊！三点还是四点？”", "“Yes! At three or at four?”"],
      ["– Neljältä. Tavataan torilla.", "“四点。我们在集市广场见。”", "“At four. Let’s meet in the market square.”"]
    ], "neljältä", "说整点时用 -lta 或 -ltä。", "Use -lta or -ltä for the time on the hour.",
    "Milloin Nora ja Sami tapaavat?", ["Kolmelta", "Neljältä", "Viideltä"], 1],
    ["a1-kuppi", "A1", "Kaksi kuppia", "两杯咖啡", "Two cups", [
      ["Kello on neljä. Sami odottaa torilla.", "四点了，萨米在集市广场等着。", "It’s four. Sami is waiting in the market square."],
      ["Nora tulee. Hänellä on kaksi kuppia.", "诺拉来了，手里拿着两个杯子。", "Nora arrives with two cups."],
      ["– Tässä on sinun kahvisi, Sami.", "“萨米，这是你的咖啡。”", "“Here’s your coffee, Sami.”"],
      ["– Kiitos! Onko siinä maitoa?", "“谢谢！里面有牛奶吗？”", "“Thanks! Does it have milk in it?”"],
      ["– Ei. Maito on tässä pienessä pullossa.", "“没有，牛奶在这个小瓶子里。”", "“No. The milk is in this little bottle.”"]
    ], "kaksi kuppia", "大于一的主格基数词后，名词用单数部分格。", "After a nominative cardinal number greater than one, use the partitive singular.",
    "Missä maito on?", ["Kupissa", "Laukussa", "Pullossa"], 2],
    ["b1-lappu", "B1", "Lappu ikkunassa", "窗上的纸条", "A note in the window", [
      ["Kun Nora palasi rannalle maanantaina, kahvilan ikkunaan oli ilmestynyt lappu.", "周一诺拉回到湖边时，咖啡馆窗上多了一张纸条。", "When Nora returned to the shore on Monday, a note had appeared in the café window."],
      ["Siinä etsittiin ihmisiä, jotka muistivat paikan entisen nimen.", "纸条上说，想找还记得这里旧名的人。", "It asked for people who remembered the place’s former name."],
      ["Nora lähetti Ellille kuvan lapusta.", "诺拉把纸条拍下来发给了埃莉。", "Nora sent Elli a photo of the note."],
      ["Vastaukseksi tuli kuva vanhasta kuitista. Yläreunassa luki ”Laituri”.", "回复是一张旧收据的照片。上沿写着“码头”。", "A photo of an old receipt came back. At the top it said “Laituri”, the Finnish word for a jetty."],
      ["– Katso myös päivämäärää, Elli kirjoitti.", "“也看看日期。”埃莉写道。", "“Look at the date too,” Elli wrote."]
    ], "oli ilmestynyt", "过去完成时表示纸条在诺拉回来前就出现了。", "The past perfect places the appearance of the note before Nora’s return.",
    "Mistä Nora löysi nimen?", ["Kuitista", "Kartasta", "Ikkunan lapusta"], 0],
    ["b1-paiva", "B1", "Sama päivä", "同一天", "The same day", [
      ["Kuitissa oli päivämäärä 3.6.1985 ja kaksi kahvia.", "收据上写着1985年6月3日和两杯咖啡。", "The receipt listed two coffees and bore the date 3 June 1985."],
      ["– Silloin tapasin mieheni ensimmäistä kertaa, Elli kertoi.", "“那天我第一次遇见我丈夫。”埃莉说。", "“That was the day I first met my husband,” Elli said."],
      ["– Tarjosiko hän sinulle kahvin?", "“是他请你喝的咖啡吗？”", "“Did he buy you a coffee?”"],
      ["– Ei suinkaan. Hän oli unohtanut lompakkonsa kotiin.", "“才不是呢。他把钱包忘在了家里。”", "“Quite the opposite. He’d left his wallet at home.”"],
      ["Elli hymyili. – Hän on vieläkin velkaa yhden kupin.", "埃莉笑了。“他到现在还欠我一杯呢。”", "Elli smiled. “He still owes me a cup.”"]
    ], "tarjosiko hän", "疑问词尾 -ko 加在过去式 tarjosi 后。", "Attach the question suffix -ko to the past form tarjosi.",
    "Miksi mies ei maksanut?", ["Kahvi oli ilmaista.", "Lompakko jäi kotiin.", "Kahvila oli kiinni."], 1],
    ["b2-vuokra", "B2", "Kenen kahvila?", "谁的咖啡馆？", "Whose café?", [
      ["Kaupunki aikoi vuokrata kahvilan sille, joka tarjoaisi korkeimman vuokran.", "市政府打算把咖啡馆租给出价最高的人。", "The city intended to lease the café to whoever offered the highest rent."],
      ["Asukasyhdistyksen mielestä ehdoissa olisi pitänyt ottaa huomioon myös aukioloajat.", "居民协会认为，招租条件本应把营业时间也考虑在内。", "The residents’ association felt the terms should also have taken opening hours into account."],
      ["Mitä hyötyä olisi täydestä vuokrasta, jos ovi pysyisi lukossa syyskuusta vappuun?", "如果从九月到五一大门一直锁着，收足租金又有什么用？", "What good would the full rent do if the door stayed locked from September until May Day?"],
      ["Nora pyysi saada nähdä luonnoksen ennen kuin se hyväksyttäisiin.", "诺拉请求在草案获批前先看一看。", "Nora asked to see the draft before it was approved."]
    ], "olisi pitänyt", "完成式条件语气在此表达事后提出的批评。", "The conditional perfect expresses a criticism in hindsight.",
    "Mitä yhdistys halusi painottaa?", ["Tilojen kokoa", "Vuokralaisen ikää", "Palvelun saatavuutta"], 2],
    ["b2-kokeilu", "B2", "Yksi talvi", "一个冬天", "One winter", [
      ["Luonnoksessa edellytettiin ympärivuotista toimintaa, mutta aukiolopäivien määrää ei mainittu.", "草案要求全年经营，却没有提到营业天数。", "The draft required year-round operation but said nothing about the number of days open."],
      ["– Riittäisikö siis yksi sunnuntai kuussa? Aino kysyi.", "“那每月只开一个星期天也行吗？”艾诺问。", "“So would one Sunday a month be enough?” Aino asked."],
      ["Pitkän keskustelun päätteeksi sovittiin, että kahvila olisi ensimmäisenä talvena auki joka viikonloppu.", "长谈后，大家商定第一个冬天咖啡馆每周末营业。", "After a long discussion, they agreed the café would open every weekend for the first winter."],
      ["Keväällä päätöstä arvioitaisiin kävijämäärien perusteella.", "到了春天，再根据客流量评估这项决定。", "In spring the decision would be reviewed in light of visitor numbers."]
    ], "tietojen perusteella → kävijämäärien perusteella", "后置词 perusteella 与属格连用，表示依据。", "The postposition perusteella takes a genitive complement to express the basis for a decision.",
    "Mitä talveksi sovittiin?", ["Kahvila avataan viikonloppuisin.", "Kahvila suljetaan.", "Vuokraa alennetaan."], 0],
    ["c1-luku", "C1", "Mitä laskettiin?", "统计了什么？", "What was counted?", [
      ["Kevään selvityksen mukaan kahvilan kävijämäärä oli kaksinkertaistunut helmikuussa.", "春季报告称，咖啡馆二月的客流量翻了一番。", "According to the spring report, the café’s visitor numbers had doubled in February."],
      ["Alaviitteestä tosin kävi ilmi, että kävijöiksi oli laskettu kaikki ovesta kulkeneet, kulkusuunnasta riippumatta.", "不过，脚注透露，只要经过那扇门就算一人次，无论进出。", "A footnote revealed, however, that everyone passing through the door had been counted, regardless of direction."],
      ["Tammikuussa mittari oli rekisteröinyt vain sisään tulijat.", "一月时，计数器只记录进门的人。", "In January the counter had recorded only those entering."],
      ["Nora yliviivasi tiedotteesta sanan ”suosio” ja jätti marginaaliin kysymysmerkin.", "诺拉划掉了通稿里的“受欢迎程度”，在页边打了个问号。", "Nora crossed out “popularity” in the press release and left a question mark in the margin."]
    ], "kulkusuunnasta riippumatta", "riippumatta 前接出格，表示不受某条件影响。", "Riippumatta takes the elative and sets aside a condition.",
    "Miksi Nora epäröi?", ["Mittari oli rikki.", "Luvut eivät olleet vertailukelpoisia.", "Tammikuu puuttui aineistosta."], 1],
    ["c1-otos", "C1", "Hiljainen enemmistö", "沉默的大多数", "The silent majority", [
      ["Kyselyyn vastanneista yhdeksän kymmenestä kannatti aukioloaikojen säilyttämistä ennallaan.", "每十位问卷受访者中有九位支持维持现有营业时间。", "Nine out of ten respondents supported keeping the current opening hours."],
      ["Lomakkeita oli jaettu yksinomaan kassalla viikonloppuisin.", "问卷仅在周末于收银台发放。", "Forms had been distributed exclusively at the till on weekends."],
      ["Ne, joille viikonloppu ei sopinut, tuskin olivat päätyneet vastaajiksi.", "周末不方便来的人，恐怕很少有机会参与调查。", "Those unable to come on weekends were unlikely to have made it into the sample."],
      ["Elli vei nipun lomakkeita arki-iltaisin kokoontuvalle kuorolleen.", "埃莉带了一叠问卷给她所在的合唱团，他们在工作日晚上排练。", "Elli took a stack of forms to her choir, which met on weekday evenings."]
    ], "kokoontuvalle kuorolleen", "现在主动分词 kokoontuva 和 kuoro 一起变为向格。", "The active present participle kokoontuva agrees with kuoro in the allative.",
    "Mihin Elli pyrki?", ["Tavoittamaan sivuun jääneitä", "Perumaan kyselyn", "Vähentämään vastausten määrää"], 0],
    ["c2-ehto", "C2", "Varauksin", "有所保留", "With reservations", [
      ["”Päätös oli yksimielinen”, pöytäkirjaan merkittiin, eikä kirjaus sananmukaisesti tulkittuna ollut virheellinen.", "会议记录写道：“决定获一致通过。”如果照字面理解，这话并没有错。", "“The decision was unanimous,” the minutes read, and taken literally the entry was accurate."],
      ["Eri mieltä olleet olivat näet poistuneet ennen äänestystä ehtiäkseen viimeiseen bussiin.", "原来，持异议的人为了赶末班车，在表决前已经离席。", "The dissenters had, after all, left before the vote to catch the last bus."],
      ["Kun Nora ehdotti lähtöajan merkitsemistä muistiin, puheenjohtaja tiedusteli, laadittiinko salissa pöytäkirjaa vai aikataulua.", "诺拉提议记下离席时间，主席问，大家在这儿编写的究竟是会议记录还是时刻表。", "When Nora suggested recording the time of departure, the chair asked whether they were drawing up minutes or a timetable."],
      ["– Siinäpä kysymys, Elli totesi ja taitteli bussilipun kahtia.", "“问得好。”埃莉说着，把车票对折了。", "“That is the question,” Elli remarked, folding her bus ticket in half."]
    ], "ehtiäkseen", "目的结构中的物主后缀 -en 指向主句中离席的人。", "The possessive suffix -en in this purpose construction refers back to the people who left.",
    "Mistä katkelman ironia syntyy?", ["Äänestys järjestettiin bussissa.", "Pöytäkirjasta unohtui päätös.", "Aikataulu vaikutti siihen, kenen kanta näkyi päätöksessä."], 2],
    ["c2-jalki", "C2", "Kaksi kuppia, jälleen", "又是两杯", "Two cups, again", [
      ["Vitriiniin päätyneestä kuitista oli vuosien mittaan haalistunut kaikki muu paitsi päiväys ja kaksi hädin tuskin erottuvaa riviä.", "那张最终摆进玻璃展柜的收据经年褪色，只剩日期和两行依稀可辨的字迹。", "Over the years everything on the receipt in the display case had faded except the date and two barely legible lines."],
      ["Kuvateksti tiesi kertoa, että juuri näistä kahdesta kupista oli saanut alkunsa kokonainen avioliitto.", "展签煞有介事地说，整整一段婚姻就始于这两杯咖啡。", "The caption had it that an entire marriage had sprung from those very two cups."],
      ["Elli ei raaskinut oikaista tekstiä, vaikka ensimmäinen kuppi oli kaatunut ennen kuin kumpikaan ehti maistaa kahvia.", "埃莉不忍纠正，尽管两人都还没来得及尝一口，第一杯就已经打翻了。", "Elli couldn’t bring herself to correct it, though the first cup had tipped over before either of them could take a sip."],
      ["Oikeastaan kaikki oli alkanut siitä, että kaksi kättä oli yhtä aikaa kurottanut samaa rättiä kohti.", "其实一切都始于两只手同时伸向同一块抹布的那一刻。", "Really, it had all begun when two hands reached for the same dishcloth at once."]
    ], "kuvateksti tiesi kertoa", "把展签拟人化，语气带着对权威叙述的轻微调侃。", "Personifying the caption gently mocks its air of authority.",
    "Miten viimeinen virke muuttaa kuvatekstin tulkintaa?", ["Se kiistää tapaamisen.", "Se siirtää huomion esineistä yhteiseen eleeseen.", "Se osoittaa päiväyksen vääräksi."], 1],
    ['a2-leipomo','A2','Yksi liikaa','多了一个','One too many',[
      ['Kotimatkalla he pysähtyivät leipomon eteen.','回家路上，她们在面包店门口停了下来。','On the way home they stopped outside a bakery.'],
      ['Elli meni sisään ja osti neljä korvapuustia.','埃莉进去买了四个肉桂卷。','Elli went in and bought four cinnamon buns.'],
      ['– Meitä on vain kolme, Aino sanoi.','“我们只有三个人呀。”艾诺说。','“There are only three of us,” Aino said.'],
      ['– Entä Sami? Kuka vaihtoi renkaan?','“那萨米呢？是谁换的轮胎呀？”','“What about Sami? Who changed the tyre?”'],
      ['Aino hymyili ja pani neljännen pullan laukkuunsa.','艾诺笑着把第四个面包放进自己的包里。','Aino smiled and put the fourth bun in her bag.']
    ],'Meitä on vain kolme','表示我们有几个人时，用部分格 meitä，动词用 on。','To count people in your group, use the partitive meitä with on.',
    'Kenelle neljäs korvapuusti oli?', ['Noralle','Samille','Leipurille'],1],
    ['b1-velka','B1','Velka on maksettu','还清了','Debt paid',[
      ['Seuraavana aamuna Elli löysi keittiön pöydältä tutun kuitin.','第二天早晨，埃莉在厨房桌上发现了那张熟悉的收据。','The next morning Elli found the familiar receipt on the kitchen table.'],
      ['Sen viereen oli ilmestynyt kuppi kuumaa kahvia ja tuore korvapuusti.','收据旁多了一杯热咖啡和一个新鲜的肉桂卷。','A cup of hot coffee and a fresh cinnamon bun had appeared beside it.'],
      ['– Nyt olemme sujut, mies sanoi.','“这下咱们两清了。”丈夫说。','“Now we’re even,” her husband said.'],
      ['– Entä pulla? En minä sitä silloin maksanut.','“那面包呢？当年我可没付面包钱。”','“What about the bun? I didn’t pay for that back then.”'],
      ['– Se on korkoa, mies vastasi.','“那是利息。”丈夫答道。','“That’s the interest,” he replied.']
    ],'oli ilmestynyt','过去完成时表示咖啡和面包在埃莉发现收据之前就出现了。','The pluperfect places the arrival of breakfast before Elli found the receipt.',
    'Mitä mies tarkoitti korolla?', ['Pulla oli hyvitys pitkästä odotuksesta.','Kahvi oli liian kallista.','Elli oli hänelle velkaa.'],0],
  ]
  // Keep the exact surface form found in the story. These glosses teach
  // phrases in context and never inject inflected duplicates into the core deck.
  const phrases = {
    'a2-leipomo': [
      ['Kotimatkalla','回家路上','on the way home'],['leipomon eteen','到面包店门前','to the front of the bakery'],
      ['neljä korvapuustia','四个肉桂卷','four cinnamon buns'],['neljännen pullan','第四个面包（宾语）','the fourth bun as object']
    ],
    'b1-velka': [
      ['tutun kuitin','熟悉的收据','the familiar receipt'],['Sen viereen','到它旁边','next to it'],
      ['olemme sujut','我们两清了','we are even'],['korkoa','利息','interest']
    ],
    "a2-avain": [
      ["pihalla", "在院子里", "in the yard"],
      ["kellariin", "到地下室", "into the basement"],
      ["sininen nauha", "蓝丝带", "a blue ribbon"],
      ["portaiden alla", "在楼梯下", "under the stairs"]
    ],
    "a2-pyora": [
      ["kirjekuori", "信封", "an envelope"],
      ["yläkertaan", "到楼上", "upstairs"],
      ["viime syksynä", "去年秋天", "last autumn"],
      ["vanha kartta", "旧地图", "an old map"]
    ],
    "a2-kartta": [
      ["sininen viiva", "蓝线", "a blue line"],
      ["järvelle", "到湖边", "to the lake"],
      ["mielelläni", "我很乐意", "gladly"],
      ["takarengas", "后轮胎", "rear tyre"]
    ],
    "a2-matka": [
      ["vaihtoi", "换了", "changed"],
      ["aurinko paistoi", "阳光明媚", "the sun was shining"],
      ["kiinni", "未营业", "closed"],
      ["termospullon", "保温瓶", "a thermos"]
    ],
    "a1-kello": [
      ["kotona", "在家", "at home"],
      ["soi", "响了", "rings"],
      ["kahville", "去喝咖啡", "for coffee"],
      ["torilla", "在集市广场", "in the market square"]
    ],
    "a1-kuppi": [
      ["odottaa", "等候", "waits"],
      ["kaksi kuppia", "两个杯子", "two cups"],
      ["kahvisi", "你的咖啡", "your coffee"],
      ["pullossa", "在瓶子里", "in a bottle"]
    ],
    "b1-lappu": [
      ["rannalle", "到岸边", "to the shore"],
      ["entisen nimen", "旧名", "the former name"],
      ["kuitista", "从收据上", "from the receipt"],
      ["yläreunassa", "在上沿", "at the top edge"]
    ],
    "b1-paiva": [
      ["ensimmäistä kertaa", "第一次", "for the first time"],
      ["ei suinkaan", "完全不是", "certainly not"],
      ["lompakkonsa", "他的钱包", "his wallet"],
      ["on vieläkin velkaa", "仍然欠着", "still owes"]
    ],
    "b2-vuokra": [
      ["vuokrata", "出租", "lease out"],
      ["ottaa huomioon", "纳入考虑", "take into account"],
      ["aukioloajat", "营业时间", "opening hours"],
      ["luonnoksen", "草案", "the draft"]
    ],
    "b2-kokeilu": [
      ["ympärivuotista", "全年的", "year-round"],
      ["päätteeksi", "在…结束时", "at the close of"],
      ["sovittiin", "商定了", "it was agreed"],
      ["kävijämäärien perusteella", "根据客流量", "based on visitor numbers"]
    ],
    "c1-luku": [
      ["kaksinkertaistunut", "翻了一番", "doubled"],
      ["alaviitteestä", "从脚注中", "from the footnote"],
      ["kävi ilmi", "显露出来", "it emerged"],
      ["yliviivasi", "划掉了", "crossed out"]
    ],
    "c1-otos": [
      ["ennallaan", "维持原样", "unchanged"],
      ["yksinomaan", "仅仅", "exclusively"],
      ["päätyneet vastaajiksi", "最终成为受访者", "ended up as respondents"],
      ["arki-iltaisin", "每逢工作日晚上", "on weekday evenings"]
    ],
    "c2-ehto": [
      ["sananmukaisesti", "按字面", "literally"],
      ["näet", "要知道，原来", "you see"],
      ["laadittiinko", "是否在编写", "whether they were drawing up"],
      ["kahtia", "分成两半", "in two"]
    ],
    "c2-jalki": [
      ["vuosien mittaan", "多年间", "over the years"],
      ["hädin tuskin", "勉强", "barely"],
      ["ei raaskinut", "不忍心", "couldn’t bring herself to"],
      ["yhtä aikaa", "同时", "at the same time"]
    ],
  }
  const levels = ['A1','A2','B1','B2','C1','C2']
  const shelf = (lang,esc,library) => {
    const zh = lang==='zh'
    return `<details class="study-note short-reads"><summary>${zh?'分级短篇':'Short reads'} · ${lessons.length}</summary>
      ${levels.map(level=>{
        const group = lessons.filter(row=>row[1]===level)
        const count = group.filter(([id])=>library.shortReads?.[id]).length
        const preview = ['B2','C1','C2'].includes(level) ? (zh?' · 试读':' · Preview') : ''
        return `<details class="study-note" data-shelf="${level}"><summary>${level}${preview} · <span data-count>${count}</span> / ${group.length}</summary>
          ${group.map(([id,,title,cn,en]) => `<button class="lib-item" data-act="lib-mini" data-id="${id}">
            <span class="lib-title-group"><small>${esc(zh?cn:en)}</small><b lang="fi">${esc(title)}</b></span>
            ${FI.icon(library.shortReads?.[id]?'check':'right')}</button>`).join('')}</details>`
      }).join('')}</details>`
  }
  function open(id,{lang,esc,showModal,close,library,persist}) {
    const index = lessons.findIndex(l=>l[0]===id)
    if (index < 0) return
    const [,level,title,cn,en,lines,pattern,zhNote,enNote,prompt,options,answer] = lessons[index]
    const zh = lang==='zh'
    // Finish each level in place. Advancing automatically to a harder
    // register would take learners out of the track they just selected.
    const next = lessons.slice(index+1).find(row=>row[1]===level)
    const panel = showModal(`<div class="lib-pop"><div class="info-head"><h3 lang="fi">${level} · ${esc(title)}</h3>${close()}</div>
      <p>${esc(zh?cn:en)}</p>
      ${lines.map(([fi,cn,en])=>`<details class="study-note"><summary lang="fi">${esc(fi)}</summary>
        <p lang="zh-CN">${esc(cn)}</p><p lang="en">${esc(en)}</p></details>`).join('')}
      <p><b lang="fi">${esc(pattern)}</b> · ${esc(zh?zhNote:enNote)}</p>
      <details class="study-note short-phrases"><summary>${zh?'文中词句':'Words in context'} · ${phrases[id].length}</summary>
        ${phrases[id].map(([fi,cn,en])=>`<details class="study-note"><summary lang="fi">${esc(fi)}</summary>
          <p lang="zh-CN">${esc(cn)}</p><p lang="en">${esc(en)}</p></details>`).join('')}</details>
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
      // Derive the counter from stable IDs, so rereading a completed
      // chapter or restoring a backup cannot award a second completion.
      const counter = document.querySelector('[data-shelf="'+level+'"] [data-count]')
      if (counter) counter.textContent = lessons.filter(row=>row[1]===level && library.shortReads[row[0]]).length
      const icon = document.querySelector('[data-act="lib-mini"][data-id="'+id+'"] .ico')
      if (icon) icon.outerHTML = FI.icon('check')
    })
  }
  FI.shortReads = {shelf,open,lessons,phrases}
})(window.FI)
