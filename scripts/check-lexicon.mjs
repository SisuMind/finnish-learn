/** Regressions for the learner lexicon. No network or morphology engine required. */
import { createHash } from 'node:crypto'
import { WORD_SEED } from '../data/content-source.mjs'
import { wordLinks } from '../data/word-links.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { readCsvFiles, wordToRow } from './csv-pack.mjs'

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8')
const { wordRows } = readCsvFiles()
const pack = JSON.parse(read('data/packs/a1-core.json'))
const bundle = JSON.parse(read('app/data.js').split('window.FI_DATA = ')[1].trim().replace(/;$/, ''))
assert.deepEqual(bundle.pack, pack, 'Rebuild app/data.js after changing the pack')
assert.deepEqual(bundle.wordLinks, wordLinks(pack.words), 'Rebuild word links')
// Filtered speech runs can accidentally replace the entire manifest with
// one batch. Check every published path against its actual Finnish prompt,
// even when the audio file itself is still present from an earlier build.
const clips = JSON.parse(read('assets/audio/manifest.json')).clips
const prompts = new Map(clips.map(clip => [clip.path, clip]))
assert.equal(prompts.size, clips.length, 'Duplicate recording path')
const thumbSource = read('app/card-thumbs.js').split('window.FI_CARD_THUMBS = ')[1]
const thumbnails = JSON.parse(thumbSource.trim().replace(/;$/, ''))
const atlas = JSON.parse(read('data/import/atlas-extension.json'))
// Enforce one image per meaning across both the borrowed and original
// catalogues. CI has no sibling Atlas checkout, so use our committed report.
const art = new Map(JSON.parse(read('data/import/atlas-image-report.json')).words.map(r=>[r.id,r]))
const originals = JSON.parse(read('data/import/original-illustrations.json')).illustrations
const hashes = new Set()
for (const row of wordRows) {
  for (const [kind, path, text] of [
    ['word', row.audio_file, row.lemma],
    ['example', row.example_audio_file, row.example_fi],
  ]) {
    if (!path) continue // New, unrecorded material uses device speech.
    const clip = prompts.get(path)
    assert.ok(clip && clip.kind === kind && clip.id === row.id && clip.text === text,
      'Missing or outdated recording metadata: ' + path)
  }
  if (row.image_status !== 'ready') continue
  assert.equal(row.image_path, 'assets/illustrations/'+row.id+'.webp')
  const bytes = readFileSync(new URL('../'+row.image_path, import.meta.url))
  assert.equal(bytes.toString('ascii',0,4),'RIFF')
  assert.equal(bytes.toString('ascii',8,12),'WEBP')
  // Keep the Atlas report's existing convention of hashing base64 bytes.
  const digest = createHash('sha256').update(bytes.toString('base64')).digest('hex')
  assert.ok(!hashes.has(digest), 'Duplicate art: '+row.id)
  hashes.add(digest)
  assert.ok(thumbnails[row.id]?.startsWith('data:image/webp;base64,'), 'Missing share thumbnail: ' + row.id)
  if (row.image_source === 'generated') {
    assert.ok(originals[row.id]?.prompt, 'Missing image prompt: '+row.id)
    // A changed example may teach a different sense of the same lemma.
    assert.equal(originals[row.id].example, row.example_fi, 'Recheck image context: '+row.id)
    assert.ok(!art.has(row.id) && !atlas[row.id], 'Conflicting image sources: '+row.id)
    assert.equal(row.image_license, 'own')
  } else if (row.image_source === 'word-atlas') {
    assert.ok(!originals[row.id], 'Unexpected original image: '+row.id)
    assert.equal(row.image_license, 'CC-BY-4.0')
    assert.equal(art.get(row.id)?.sha256,digest,'Atlas image drift: '+row.id)
    if (atlas[row.id]) assert.equal(art.get(row.id).source,atlas[row.id]+'.webp')
    if (row.id.startsWith('ft-')) assert.ok(atlas[row.id], 'Unmapped Atlas image: ' + row.id)
  }
}
const kinds = new Set()
for (const [id, targets] of Object.entries(bundle.wordLinks)) {
  assert.equal(new Set(targets.map(x => x.id)).size, targets.length)
  for (const target of targets) {
    assert.notEqual(target.id, id)
    kinds.add(target.kind)
    if (target.kind !== 'pattern') assert.ok(bundle.wordLinks[target.id]?.some(t => t.id === id && t.kind === target.kind))
  }
}
assert.equal(kinds.size, 4)
const rows = new Map(wordRows.map(row => [row.lemma, row]))
// The source table contains both dictionary entries and inflected forms.
// A spoken example can share a lesson with its standard-language equivalent,
// but importing the exact same headword twice is always a regression.
const uniqueLemmas = new Set(wordRows.map(r => r.lemma.trim().normalize('NFC').toLowerCase()))
assert.equal(uniqueLemmas.size, wordRows.length, 'Duplicate dictionary headword')
const words = new Map(pack.words.map(w => [w.id, w]))
for (const group of bundle.groups.groups) {
  if (!group.itemIds.some(id => id.startsWith('ft-'))) continue
  assert.ok(group.itemIds.every(id => id.startsWith('ft-')), 'Mixed historical and extension group ' + group.id)
  for (const language of ['zh', 'en']) {
    const meanings = group.itemIds.map(id => words.get(id).senses[0][language].trim().toLowerCase())
    assert.equal(new Set(meanings).size, meanings.length, 'Ambiguous ' + language + ' options in ' + group.id)
  }
}
assert.equal(wordRows.length, words.size)
const types = new Map()
for (const line of read('data/import/kotus-sanalista-2024.tsv').split(/\r?\n/)) {
  const [lemma, , , codes] = line.split('\t')
  if (!rows.has(lemma) || !codes) continue
  const options = types.get(lemma) ?? new Set()
  for (const code of codes.match(/\d+/g) ?? []) options.add(code)
  types.set(lemma, options)
}
for (const seed of WORD_SEED) {
  const row = rows.get(seed.lemma)
  assert.equal(Number(row.kotusType), (seed.n ?? seed.v).kotusType, 'Seed class: ' + seed.lemma)
}
const errors = []
function expect(row, ok, reason) {
  if (!ok) errors.push(row.lemma + ' · ' + reason)
}
const exampleLevels = new Map()
function check(row) {
  const { lemma, pos, kotusType, example_token: token } = row
  const one = x => x && x !== '—'
  expect(row, /^\/ˈ[^/]+\/$/.test(row.ipa), 'missing broad transcription')
  {
    const level = words.get(row.id).example?.cefr
    expect(row, level && level === row.example_cefr, 'missing sentence grade')
    expect(row, !exampleLevels.has(row.example_fi) || exampleLevels.get(row.example_fi) === level,
      'same sentence has different grades')
    exampleLevels.set(row.example_fi, level)
    expect(row, !/\bhanki cover\b/i.test(row.example_fi), 'mixed-language example')
    const tokens = row.example_fi.toLowerCase().match(/[\p{L}'’-]+(?::[\p{L}]+)?/gu) ?? []
    expect(row, (' ' + tokens.join(' ') + ' ').includes(' ' + token.toLowerCase() + ' '), 'highlight must match a complete Finnish token')
    if (row.id.startsWith('ft-')) expect(row, words.get(row.id).provenance.lemmaSource === 'finnish_word_table.csv', 'missing table provenance')
  }
  const fi = row.example_fi.toLowerCase()
  expect(row, token && fi.includes(token.toLowerCase()) && row.example_en && row.example_zh, 'example or highlight')
  expect(row, /\p{Script=Han}/u.test(row.sense_zh) && /[A-Za-z]/.test(row.sense_en), 'gloss language')
  if (kotusType && types.has(lemma)) expect(row, types.get(lemma).has(kotusType), 'Kotus mismatch')
  if (pos === 'verb') {
    if (lemma === 'ei') {
      expect(row, !row.verbType && row.present1sg === 'en' && row.past3sg === '—', 'negative verb')
      return
    }
    expect(row, row.sense_en.startsWith('to '), 'English verb gloss')
    expect(row, row.past3sg !== '—' && /[uy]t$/.test(row.nutParticiple.split(' ')[0]), 'past forms')
    if (!['sataa', 'tuulla', 'täytyä', 'kannattaa', 'tapahtua', 'sattua'].includes(lemma)) {
      expect(row, row.present1sg.split(' ')[0] === row.presentStem.replace(/-$/, 'n'), 'present stem')
    }
    return
  }
  if (['postposition', 'conjunction', 'adverb', 'particle'].includes(pos) || ['joka','kenen','monta','pikku','ainut','eri','kyse'].includes(lemma)) {
    expect(row, ['gen','par','ine','ela','ill'].every(c => row[c] === '—'), 'spurious cases')
    return
  }
  expect(row, row.nom === lemma && ['gen','par','ine','ela','ill'].every(c => one(row[c])), 'incomplete paradigm')
  const classInLabel = row.declensionClass.match(/^Kotus (\d+)/)?.[1]
  if (classInLabel) expect(row, classInLabel === kotusType, 'conflicting classes')
  if (one(row.stem_strong)) {
    expect(row, row.gen.endsWith('n') && row.ill.endsWith('n'), 'genitive or illative')
    expect(row, row.ine.replace(/ss([aä])$/, 'st$1') === row.ela, 'local cases disagree')
    expect(row, ['par','ine','ela'].every(c => row[c].endsWith(row['suffix_' + c].slice(1))), 'suffix')
    expect(row, row.ine.endsWith(row.harmony === 'front' ? 'ssä' : 'ssa'), 'vowel harmony')
  }
}
for (const row of wordRows) {
  check(row)
  const flattened = wordToRow(words.get(row.id))
  for (const k of ['lemma','pos','sense_zh','sense_en','example_fi','example_en','example_zh','example_token','kotusType',
    'plural','singular','nom','gen','par','ine','ela','ill','suffix_gen','suffix_par','suffix_ine','suffix_ela','suffix_ill',
    'harmony','declensionClass','infinitiveEnding','gradation','stem_strong','stem_weak','verbType','presentStem','present1sg','past3sg','nutParticiple']) {
    expect(row, String(flattened[k] ?? '') === row[k], 'stale pack field ' + k)
  }
}

// These independent examples catch valid-looking forms belonging to a different sense.
const fixtures = {
  jutella: { present1sg:'juttelen', past3sg:'jutteli' }, suudella: { present1sg:'suutelen' },
  tapella: { past3sg:'tappeli' }, vale: { gen:'valeen' }, vampyyri: { par:'vampyyriä' },
  kilometri: { par:'kilometriä' }, viikonloppu: { gen:'viikonlopun' },
  käyttö: { gen:'käytön' }, mä: { gen:'mun' }, sä: { gen:'sun' },
  kaunis: { gen: 'kauniin', ill: 'kauniiseen' }, täysi: { gen:'täyden', par:'täyttä' },
  häät: { singular:'—', plural:'häät', gen:'häiden' }, häkä: { par:'häkää' },
  tuoda: { past3sg:'toi' }, aikoa: { present1sg:'aion' }, täytyä: { present1sg:'—' },
  suomi: { sense_zh: '芬兰语', sense_en: 'Finnish (language)' },
  kiina: { sense_zh: '中文；汉语', sense_en: 'Chinese (language)' },
  varaus: { pos: 'noun', sense_en: 'reservation, booking' },
  bussipysäkki: { sense_en: 'bus stop', gen: 'bussipysäkin', par: 'bussipysäkkiä' },
  nälkä: { pos: 'noun', sense_en: 'hunger' }, jano: { sense_en: 'thirst' },
  ravitsemus: { sense_en: 'nutrition' }, joka: { sense_en: 'every, each' },
  yksi: { gen: 'yhden', par: 'yhtä' }, kaksi: { gen: 'kahden' }, kolme: { gen: 'kolmen' },
  kuusi: { pos: 'numeral', kotusType: '27', gen: 'kuuden', par: 'kuutta', ill: 'kuuteen' },
  kymmenen: { gen: 'kymmenen', par: 'kymmentä' }, yksitoista: { gen: 'yhdentoista' },
  kaksikymmentä: { gen: 'kahdenkymmenen', ill: 'kahteenkymmeneen' },
  lumi: { par: 'lunta' }, koe: { gen: 'kokeen' }, kauppa: { gen: 'kaupan', kotusType: '9' },
  // Compound endings follow the final component, even after a back vowel.
  ruisleipä: { gen:'ruisleivän', par:'ruisleipää' }, taloyhtiö: { par:'taloyhtiötä', ill:'taloyhtiöön' },
  biojäte: { gen:'biojätteen', par:'biojätettä' }, aloite: { ill:'aloitteeseen' },
  vivahde: { gen:'vivahteen' }, sanavalinta: { gen:'sanavalinnan' },
  yhdenvertaisuus: { gen:'yhdenvertaisuuden' }, monitulkintaisuus: { par:'monitulkintaisuutta' },
  lentokenttä: { ine: 'lentokentässä' },
  tykätä: { present1sg: 'tykkään', past3sg: 'tykkäsi' }, pelätä: { present1sg: 'pelkään' },
  'maksaa takaisin': { past3sg: 'maksoi takaisin' },
}
for (const [lemma, fields] of Object.entries(fixtures)) {
  const row = rows.get(lemma)
  assert.ok(row, 'Missing entry ' + lemma)
  for (const [k, value] of Object.entries(fields)) expect(row, row[k] === value, k + ' expected ' + value)
}
if (errors.length) throw Error(errors.length + ' issues\n' + errors.slice(0, 40).join('\n'))
console.log('Lexicon OK · ' + words.size + ' words · ' + Object.keys(fixtures).length + ' regression entries')
