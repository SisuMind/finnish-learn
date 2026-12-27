import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

const storage = new Map()
const localStorage = {
  getItem: key => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, value),
}
const window = { FI: {} }
const context = {localStorage, FI:window.FI}
context.window = context
for (const file of ['app/sisu-pals.js','app/pals.js']) runInNewContext(readFileSync(file,'utf8'),context)
const pals = window.FI.Pals
const key = 'sisumind:pals:v1'
const companion = { id: 'one', name: 'Pupu', species: 'rabbit', coat: 'classic', level: 0 }
const day = '2026-12-27'
storage.set(key, JSON.stringify([companion, {...companion,id:'two',species:'fox'}]))
assert.equal(pals.complete('A1.1',day), false)
pals.choose('two')
assert.equal(pals.current().species, 'fox')
assert.equal(pals.complete('A1.1',day), true)
assert.equal(pals.complete('A1.2',day), false)
const event = key + ':fi:two:A1.1'
assert.deepEqual(JSON.parse(storage.get(event)),{id:'two',group:'A1.1',date:day})
pals.choose('two')
pals.complete('A1.1','2026-12-28')
assert.equal(JSON.parse(storage.get(event)).date,day)
pals.choose('one')
storage.delete(key)
assert.equal(pals.complete('A1.2',day), false)
storage.set(key, 'bad data')
assert.equal(pals.current(),undefined)
assert.equal(storage.size,2)
console.log('Sisu Pals recipient, single-use link, deduplication, revocation and invalid storage passed')
