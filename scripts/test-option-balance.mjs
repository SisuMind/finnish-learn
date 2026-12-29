// Reproduce the three default learning rounds with the production builders.
// Run directly for a quick check, or pass 100000 for the distribution audit.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInThisContext } from 'node:vm'

globalThis.window = {}
for (const file of ['data','grouping']) {
  runInThisContext(readFileSync(new URL('../app/' + file + '.js', import.meta.url), 'utf8'))
}
const { FI, FI_DATA } = window
const group = FI_DATA.groups.groups.find(g => g.id === 'A1-W-01')
// Limit the fixture to these five distinct words. This keeps the large audit
// from rebuilding maps for the entire curriculum on every iteration.
const pack = { words: FI_DATA.pack.words.filter(w => group.itemIds.includes(w.id)), sentences: [] }
const rounds = Number(process.argv[2] ?? 1000)
assert.ok(Number.isSafeInteger(rounds) && rounds >= 1000)
const random = FI.mulberry32(20261229)
const modes = ['choice', 'listen', 'findImage']
const counts = modes.map(() => [0,0,0,0])
for (const [p,mode] of modes.entries()) {
  const build = p ? FI.buildSelectQuestions : FI.buildChoiceQuestions
  let doubles = 0
  for (let i = 0; i < rounds; i++) {
    const seed = Math.floor(random() * 0xffffffff) + 101 + (p + 1) * 31 + FI.hash(mode) * 13
    const scopeIds = FI.shuffleItems(group.itemIds, seed + 991, group.itemIds)
    const opts = { scopeIds, seed, hideLabel: mode === 'listen', textOnly: mode === 'findImage' }
    const questions = build(group, pack, opts)
    const seen = [0,0,0,0]
    let last = -1
    assert.equal(questions.length, 5)
    for (const [j,q] of questions.entries()) {
      assert.equal(q.itemId, scopeIds[j])
      const slot = q.options.findIndex(o => o.id === q.itemId)
      assert.ok(slot >= 0 && q.options.length === 4)
      counts[p][slot]++
      assert.ok(++seen[slot] <= 2)
      if (last === slot) doubles++
      last = slot
      if (j) assert.ok(q.options.every((o,k) => k === slot || o.id !== questions[j-1].options[k].id))
    }
    if (i < 1000) {
      const previous = structuredClone(questions)
      const retry = build(group, pack, {...opts, previous, scopeIds: scopeIds.slice().reverse()})
      assert.deepEqual(previous, questions)
      assert.deepEqual(build(group, pack, opts), questions)
      assert.ok(retry.every(q => FI.answerSlot(q) !== FI.answerSlot(previous.find(old => old.itemId === q.itemId))))
    }
  }
  assert.ok(doubles > 0, 'Natural doubles are still possible')
  assert.ok(counts[p].every(n => Math.abs(n / (5 * rounds) - .25) < .03))
  console.log(mode, rounds, 'rounds, A/B/C/D:', counts[p], 'adjacent doubles:', doubles)
}
