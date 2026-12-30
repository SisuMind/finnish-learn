// Explicit semantic groups. Shared spelling alone is not evidence of a relationship.
const groups = {
  family: [
    'ilo iloinen', 'viha vihainen', 'pelko pelätä pelokas', 'rauha rauhallinen',
    'innostua innostunut', 'pettyä pettynyt', 'yllätys yllättyä',
    'huoli huolestua huolehtia', 'tunne tuntea', 'toivo toivoa', 'ajatus ajatella',
    'oppia oppilas oppitunti', 'opettaa opettaja', 'opiskella opiskelija',
    'työ työskennellä työpaikka', 'matka matkailu matkailija matkustaja', 'uutinen uutiset',
    'ostaa ostos ostoslista', 'maksaa maksu', 'varaus varata', 'peruutus peruuttaa',
    'saapua saapuminen', 'lähteä lähtö', 'ladata lataus', 'palauttaa palautus palautuminen',
    'rakentaa rakentaja', 'myydä myyjä', 'kulutus kuluttaja', 'mainos mainonta',
    'terveys terveellinen epäterveellinen', 'rokote rokotus', 'tutkia tutkimus',
    'hengitys hengittää', 'verotus vero veronmaksaja', 'kieli kielioppi', 'sana sanakirja salasana',
    'vaikutus vaikuttaa', 'kehitys kehittää', 'päätös päättää', 'merkitys merkitä',
    'mahdollinen mahdoton mahdollisuus mahdollistaa', 'kansalainen kansalaisuus', 'kuva kuvata valokuva',
  ],
  opposite: [
    'suuri pieni', 'pitkä lyhyt', 'matala korkea', 'leveä kapea', 'ohut paksu',
    'painava kevyt', 'vahva heikko', 'kallis halpa', 'uusi vanha', 'tumma vaalea',
    'avata sulkea', 'ostaa myydä', 'aloittaa lopettaa', 'muistaa unohtaa',
    'lisätä vähentää', 'lisääntyä vähentyä', 'sallia kieltää', 'yksityinen julkinen',
    'mahdollinen mahdoton', 'terveellinen epäterveellinen', 'selkeä epäselvä',
    'siisti sotkuinen', 'puhdas likainen', 'iloinen surullinen', 'ahkera laiska',
    'aktiivinen passiivinen', 'ylös alas', 'sisään ulos', 'lähellä kaukana',
    'paljon vähän', 'kyllä ei', 'päivä yö', 'lähtö saapuminen', 'yksinkertainen monimutkainen',
  ],
  contrast: [
    'talo koti asunto', 'kauppa kauppias', 'opiskella oppia opettaa', 'kuulla kuunnella',
    'nähdä katsoa', 'tietää tuntea osata', 'voida osata', 'lukea lausua',
    'tulla mennä käydä lähteä', 'naimisiin naimisissa', 'pitää tykätä', 'tehdä työ työskennellä', 'pelata leikkiä soittaa',
    'asema bussipysäkki', 'lehti sanomalehti aikakauslehti', 'ruoka ravinto ravitsemus',
    'hän he', 'tämä tuo se', 'tuolla siellä', 'missä mistä mihin', 'tai vai',
    'että eli', 'mikä kuka', 'joka jokainen', 'sää sade sataa',
    'työpaikka ammatti työ', 'tehtävä läksy', 'joki järvi meri', 'sana lause teksti',
    'puhua kertoa', 'lääke lääkäri', 'sairaus oire',
  ],
}

export function wordLinks(words) {
  const byName = new Map(words.map(w => [w.lemma, w]))
  const links = new Map(words.map(w => [w.id, []]))
  function connect(a, b, kind) {
    const targets = links.get(a.id)
    if (a !== b && !targets.some(x => x.id === b.id)) targets.push({ id: b.id, kind })
  }
  for (const kind of ['opposite', 'contrast', 'family']) {
    for (const group of groups[kind]) {
      const members = group.split(' ').map(name => {
        if (!byName.has(name)) throw Error('Unknown related word: ' + name)
        return byName.get(name)
      })
      for (const a of members) for (const b of members) connect(a, b, kind)
    }
  }
  const patterns = new Map()
  for (const w of words) {
    const type = (w.nominal || w.verb).kotusType
    if (!type || !['noun', 'adjective', 'verb'].includes(w.pos) || w.verb?.irregular ||
        w.lemma.includes(' ') || w.number?.singular === '—' || w.verb?.present1sg === '—') continue
    const key = [w.pos, type, w.verb?.verbType, w.nominal?.gradation].join('/')
    if (!patterns.has(key)) patterns.set(key, [])
    patterns.get(key).push(w)
  }
  for (const set of patterns.values()) {
    for (const a of set) {
      const b = set.find(b => b !== a && !links.get(a.id).some(x => x.id === b.id))
      if (b) connect(a, b, 'pattern')
    }
  }
  return Object.fromEntries([...links].filter(([, list]) => list.length))
}
