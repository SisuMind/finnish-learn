import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

const storage = new Map()
const localStorage = {
  getItem: key => storage.get(key) ?? null,
  setItem(key,value) { storage.set(key,value); this[key]=value },
  removeItem(key) { storage.delete(key); delete this[key] },
}
const window = { FI: {} }
window.FI.Streak = { localDay: () => day }
const context = {localStorage, FI:window.FI, crypto:globalThis.crypto}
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
      tag, value: '', children: [], attrs: {}, style: {},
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

storage.delete(key)
pals.mount(root,'me','zh')
const kind = card.children.find(el => el.attrs['aria-label']==='选择种类')
assert.equal(kind.children.length,8)
// Legacy plant IDs remain stable. A saved default name is migrated to
// the animal name, and new care actions use the animal inventory.
kind.value='pine'
card.children.find(el => el.tag==='input').value='Mänty'
card.children.find(el => el.textContent==='领养并记住').onclick()
assert.equal(pals.current().species,'pine')
assert.equal(pals.persistent(),true)
assert.equal(context.SisuPals.createConnection().current().name,'Koala')
assert.equal(pals.complete('A2.1',day),true)
assert.equal(pals.complete('A2.1',day),true)
assert.equal(pals.balance(day),2)
assert.equal(pals.care(pals.current().id,'soil',day),false)
assert.equal(pals.care(pals.current().id,'apple',day),true)
assert.equal(pals.balance(day),0)
assert.equal(pals.careProfile(day).pet.food,100)
assert.equal(pals.care(pals.current().id,'play',day),true)
assert.equal(pals.careProfile(day).pet.bond,6)
assert.equal(context.SisuPals.offeredPal(),undefined)
card.children.find(el=>el.textContent==='邀请 Kids Learn 连接').onclick()
assert.equal(context.SisuPals.offeredPal().name,'Koala')
card.children.find(el=>el.textContent==='取消共享邀请').onclick()
assert.equal(context.SisuPals.offeredPal(),undefined)
pals.reset()
assert.equal(pals.current(),undefined)
assert.equal(context.SisuPals.localAdoption(),undefined)
console.log('Independent adoption, persistence, wallet, invitation, cancellation and reset passed')

pals.mount(root,'me','en')
const find = cls => card.children.find(el=>el.className===cls)
const selector = card.children.find(el=>el.attrs['aria-label']==='Choose a species')
selector.value='sunflower'
selector.onchange()
assert.equal(find('pal-sample').attrs.species,'sunflower')
card.children.find(el=>el.textContent==='Adopt and remember').onclick()
const profile=pals.careProfile(day)
const summary=context.SisuPals.palSummary(profile.pet,'en')
assert.equal(summary.max,3)
assert.equal(summary.stats[1][0],'Food')
assert.ok(context.SisuPals.carePreview(profile,context.SisuPals.provisions[0],day).reason)
storage.set(key,JSON.stringify([companion]))
pals.choose('one')
pals.mount(root,'me','en')
assert.equal(find('pal-actions'),undefined)
assert.equal(find('pal-balance'),undefined)
assert.equal(find('pal-growth'),undefined)
assert.match(find('pal-identity').children[1].textContent,/New friend · Kids Learn/)
console.log('Adoption preview, growth, action hints and linked privacy passed')
