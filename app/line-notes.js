// A line-specific anchor selects a short explanation shared by analogous
// constructions. Keep Finnish evidence literal. The content test verifies
// each anchor against the standard text, including after editorial changes.
;(function (FI) {
  const rules = {
    where:['回答 Missä?，表示所在的位置。','Answers Missä? (where something is).'],
    inside:['内格 -ssa/-ssä 表示在某处或处于某种状态。','Inessive -ssa/-ssä locates something in a place or state.'],
    on:['外格 -lla/-llä 可表示在表面、地点或某人身边。','Adessive -lla/-llä indicates location on a surface or at a place.'],
    from:['出格 -sta/-stä 表示来源、离开或谈论的对象。','Elative -sta/-stä expresses source, movement out or the topic of discussion.'],
    to:['入格表示移动的目的地或时间的终点。','The illative marks the destination or endpoint in time.'],
    onto:['向格 -lle 表示目的地或接收者。','Allative -lle marks a destination or recipient.'],
    own:['拥有者用 -lla/-llä，后接 on、oli 或 ei ole。','The possessor takes -lla/-llä with on, oli or ei ole.'],
    yes:['疑问附着词 -ko/-kö 构成是非问句，常接在句首动词后。','Attach -ko/-kö to the initial verb to ask a yes/no question.'],
    answer:['简短回答可重复问句中的动词，注意人称变化。','A short answer can repeat the verb, adjusted for the speaker.'],
    ask:['疑问词通常放在直接问句开头。','Question words normally lead a direct question.'],
    place:['后置词前的名词用属格，说明相对位置。','A genitive noun followed by a postposition describes relative position.'],
    gen:['属格 -n 将所属者与后面的名词联系起来。','The genitive ending -n links the owner to the following noun.'],
    person:['动词以 -n 结尾表示第一人称单数，minä 可以省略。','The first-person singular ending -n allows minä to be left out.'],
    past:['这里讲过去的事，比较动词的过去式与现在式。','This verb is in the past tense. Compare it with the present form.'],
    neg:['否定动词随人称变化，主要动词用否定形式。','The negative auxiliary agrees with the subject. The main verb takes a negative form.'],
    amount:['表示未限定的数量时用部分格。','The partitive marks an unspecified quantity.'],
    numeral:['大于一的主格基数词后面用单数部分格。','A nominative cardinal above one takes a singular partitive noun.'],
    object:['这里是部分格宾语，注意动词和动作是否有明确终点。','This is a partitive object. Notice the verb and whether the action has a clear endpoint.'],
    whole:['这里的单数整体宾语用 -n 形式，表示完整的对象。','A singular total object takes the -n form here.'],
    imperative:['对一个人发出指示时用单数命令式。','Use the singular imperative to give one person instructions.'],
    together:['被动形式在这里用来提议一起做某事。','The passive form here suggests doing something together.'],
    suffix:['物主后缀表示所属关系，-ni 我的，-si 你的，-mme 我们的，-nsa/-nsä 他或她的。','Possessive suffixes include -ni (my), -si (your), -mme (our) and -nsa/-nsä (his or her).'],
    time:['星期几表示“在那一天”时用 -na/-nä。','Add -na/-nä to a weekday to say on that day.'],
    clock:['表示事件发生在几点用 -lta/-ltä。','Use -lta/-ltä for the hour at which an event happens.'],
    means:['-lla/-llä 可表示使用的工具或交通方式。','The ending -lla/-llä can mark a tool or means of transport.'],
    also:['附着词 -kin 表示“也”，紧跟被强调的词。','The enclitic -kin follows the word it emphasises and means also.'],
    one:['数词 yksi 后面的名词在这里保持单数主格。','With yksi the noun remains nominative singular here.'],
    phrase:['这是省略了完整谓语的短语，标题或口语里很自然。','A phrase without a full predicate is natural in a caption or short reply.'],
    polite:['条件式 -isi- 能让请求或建议更委婉。','Conditional -isi- softens a request or suggestion.'],
    agreement:['形容词和修饰的名词在这里使用相同的格。','The adjective agrees in case with the noun it modifies.'],
    plural:['第三人称复数动词以 -vat/-vät 结尾。','The third-person plural verb ends in -vat/-vät.'],
    link:['连词在这里引出从句。','This conjunction introduces a subordinate clause.'],
    passive:['这里用被动式，动作的执行者没有明确指出。','The passive leaves the person performing the action unspecified.'],
    language:['语言作为 puhua 的宾语时用部分格。','Use the partitive for a language spoken with puhua.'],
    pastTime:['这里是时间状语，指出事件发生的时间。','This time expression places the event in time.'],
    infinitive:['情态动词后面的动词使用原形。','The verb after the modal is in the infinitive.'],
    count:['表示一群人有多少时，人称代词用部分格。','Use the partitive pronoun to say how many people there are in a group.'],
    we:['第一人称复数 -mme 表示“我们”。','The ending -mme on this verb means we.'],
    greeting:['这是固定的日常寒暄表达，可以整句记忆。','Learn this everyday greeting as a complete expression.'],
    compound:['复合词最后一个部分是中心词，也是发生变格的部分。','The final element of a compound determines its main meaning and carries its case ending.'],
  }
  // One entry per numbered line. A space separates the rule key from its
  // example, so multi-word anchors remain intact and can be highlighted.
  const anchors = {
    ovi:'on Tampereella|own Hänellä|yes onko|answer On|ask Missä|place puun takana|person olen|yes Autanko|phrase Kiitos|person otan|inside kassissa|amount kirjoja|agreement kevyessä kassissa|one Yksi tyyny|inside Ovessa|phrase Meidän piha|from talosta|neg ei ole|own sinulla|inside Puhelimessa',
    laatikko:'inside laatikossa|place Pöydän vieressä|yes Oletko|suffix Nimeni|passive kirjoitetaan|from Espanjasta|language espanjaa|language suomea|together Puhutaan|suffix talomme|compound B-rapun|agreement samasta paikasta|gen kuvan numero|imperative Kirjoita|object kuvaa|ask Miksi|together Katsotaan|phrase Kesä 1996|ask Kuka|neg En tiedä',
    aika:'object aamupalaa|inside kahvilassa|imperative Kysy|means bussilla|onto Samille|phrase Sami puhelimessa|own sinulla|polite olisi|time Tiistaina|clock viideltä|infinitive sanoa|pastTime Iltapäivällä|person ymmärrän|to kahvilaan|whole kuvan|imperative Muista|whole kuvan|one yksi kirja',
    paju:'clock viideltä|yes Haittaako|also Minäkin|polite saisi|one Yksi tee|amount juustoa|amount vettä|means kortilla|yes Käykö|past Sain|to pöytään|ask Mitä|object nimeä|place Pöydän alla|yes Tunnetko|neg En tunne|whole puhelimen|past teki',
    perhe:'time Keskiviikkona|count meitä|suffix veljesi|own Hänellä|on vasemmalla|suffix äitimme|place kameran takana|past asuin|greeting mitä kuuluu|yes muistatko|own Minulla|gen Ellin naapuri|suffix tyttäreni|ask missä|onto sinulle|past kertoi|we Tarvitsemme',
    reitti:'time Perjantaina|to keskustaan|link että|yes meneekö|imperative Jää|yes Voitteko|imperative Istu|from bussista|suffix takanaan|compound Sisäänkäynti|onto pihalle|imperative käänny|agreement vihreän portin|from portista|also Minäkin|to telineeseen|ask Miten|on tiskillä',
    ikkuna:'yes Oletko|past tiesit|past Tunnistin|neg En juo|from kupista|past Olin|yes Muistatko|object lehteä|own Minulla|past otit|imperative Tule|whole suurennuslasin|neg En löydä|place isän takana|amount Jotain punaista|inside käsissä|inside kuvassa|past Kirjoitin|time lauantaina|also minäkin|imperative ota',
    kutsu:'numeral kolme päivää|count Meitä|amount maitoa|together Ostetaan|also hekin|past muistit|whole omenapiirakan|means pakettiautolla|time Perjantaina|we teemme|inside Alakerrassa|pastTime Hetken kuluttua|to kuuteen|agreement uuden kutsun|time lauantaina|we Tapaamme|amount kahvia|compound valokuvanäyttely',
    juhlat:'link että|plural kantavat|imperative Käännä|onto seinälle|yes Eikö|own minulla|clock neljältä|suffix poikani|neg Ei vaari ole|gen Eetun|own sinulla|link Koska|suffix paitani|past oli|whole Ollin|numeral kolme ihmistä|suffix takanamme|together Siirrytään|onto hyllylle|imperative Juokse|plural nauravat|on seinällä|numeral Kolme sukupolvea|imperative Katso|infinitive auttaa'
  }
  FI.lineNotes = new Map()
  for (const [chapter,rows] of Object.entries(anchors)) {
    rows.split('|').forEach((row,i) => {
      const [rule,...words] = row.split(' ')
      const [zh,en] = rules[rule]
      FI.lineNotes.set('kuppi-'+chapter+'-'+String(i+1).padStart(2,'0'),{anchor:words.join(' '),zh,en})
    })
  }
})(window.FI)
