// Build a portable review sheet without requiring a sibling Word Atlas checkout.
// The review tool is not loaded by the learner app. Keep one thumbnail per row
// so editors can share a single offline HTML file, even on file:// origins.
import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { readCsvFiles } from './csv-pack.mjs'

const file = name => new URL('../' + name, import.meta.url)
const read = name => readFileSync(file(name), 'utf8')
const atlas = new Map(JSON.parse(read('data/import/atlas-image-report.json')).words.map(r => [r.id, r]))
// Candidates are editorial suggestions, not approved artwork. Remove an
// entry when its replacement lands so a resolved issue cannot linger.
const queue = JSON.parse(read('data/import/illustration-queue.json'))
for (const id of Object.keys(queue)) {
  if (!atlas.has(id)) throw Error('Check stale illustration candidate: ' + id)
}
const images = JSON.parse(read('app/card-thumbs.js').split('window.FI_CARD_THUMBS = ')[1].trim().replace(/;$/, ''))
const { wordRows } = readCsvFiles()
const cards = wordRows.filter(w => w.image_status === 'ready').map(w => {
  const match = atlas.get(w.id)
  const src = images[w.id]
  if (!src || Boolean(match) !== (w.image_source === 'word-atlas')) throw Error('Check illustration for ' + w.id)
  // Invalidate old local decisions if the image or its teaching context changes.
  const key = createHash('sha256').update(JSON.stringify([src,w.lemma,w.sense_zh,w.sense_en,w.example_fi])).digest('hex').slice(0,16)
  return JSON.stringify({
    proposal:queue[w.id], id:w.id, lemma:w.lemma, level:w.cefr, zh:w.sense_zh, en:w.sense_en,
    fi:w.example_fi, translation:w.example_zh, english:w.example_en,
    source:match?.source ?? '原创', method:match?.method ?? 'generated', key, src
  }).replaceAll('<','\\u003c')
})
// Use a callback to preserve literal dollar signs in imported example text.
const html = read('scripts/illustration-review.html').replace('/* CARDS */', () => cards.join(',\n'))
const output = 'tools/illustration-review.html'
if (process.argv.includes('--check')) {
  if (read(output) !== html) throw Error('Rebuild ' + output)
} else {
  writeFileSync(file(output), html)
}
console.log(output, cards.length, 'illustrations')
