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

// Exercise the UI adapter as well as the shared engine.
let card
context.document = {
  createElement(tag) {
    return {
      tag, children: [], attrs: {}, style: {},
      append(...nodes) { this.children.push(...nodes) },
      add(option) { this.children.push(option) },
      setAttribute(name, value) { this.attrs[name] = value },
      remove() { card = undefined },
    }
  },
}
context.Option = class { constructor(text, value) { this.text = text; this.value = value } }
const root = {
  querySelector(selector) {
    if (selector === '.sisupals select') return { focus() {} }
    assert.ok(['.profile', '.today-hero'].includes(selector))
    return { append(node) { card = node }, after(node) { card = node } }
  },
}
pals.mount(root, 'me', 'zh')
assert.match(card.children[1].textContent, /家长中心/)
card = undefined
pals.mount(root, 'today', 'zh')
assert.equal(card, undefined)
storage.set(key, JSON.stringify([companion]))
pals.mount(root, 'me', 'zh')
const picker = card.children.find(node => node.tag === 'select')
assert.equal(picker.value, '')
picker.value = 'one'
picker.onchange()
assert.equal(card.children.find(node => node.tag === 'select').value, 'one')
card = undefined
pals.mount(root, 'today', 'zh')
assert.equal(card.children[0].attrs.species, 'rabbit')
assert.equal(pals.complete('A1.3', day), true)
card = undefined
pals.mount(root, 'today', 'zh')
assert.equal(card, undefined)
console.log('Sisu Pals setup, picker, today card and disconnect passed')
