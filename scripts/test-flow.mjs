/**
 * Headless domain tests for the learning flow (no browser required).
 *   node scripts/test-flow.mjs
 */
import { readFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import vm from 'node:vm'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const storage = new Map()
const sandbox = {
  console,
  TextEncoder,
  Date,
  localStorage: {
    getItem: (k) => (storage.has(k) ? storage.get(k) : null),
    setItem: (k, v) => storage.set(k, v),
    removeItem: (k) => storage.delete(k),
  },
  window: {},
}
sandbox.window.window = sandbox.window
vm.createContext(sandbox)
for (const file of ['app/data.js', 'app/grouping.js', 'app/holiday.js', 'app/curriculum.js', 'app/i18n.js', 'app/icons.js', 'app/games.js', 'app/study.js', 'app/coach.js', 'app/line-notes.js', 'app/short-reads.js', 'app/store.js', 'app/progress.js', 'app/journey.js']) {
  vm.runInContext(readFileSync(join(root, file), 'utf8'), sandbox, { filename: file })
}
const FI = sandbox.window.FI
const { pack, groups } = sandbox.window.FI_DATA

let passed = 0, failed = 0
function ok(name, cond, extra = '') {
  if (cond) { passed++; console.log(`  PASS  ${name}`) }
  else { failed++; console.log(`  FAIL  ${name} ${extra}`) }
}
// Keep content errors visible even when a malformed lesson is in a
// collapsed section that the default browser journey never opens.
{
  const {lessons,phrases} = FI.shortReads
  const ids = new Set(lessons.map(row=>row[0]))
  ok('readings: unique stable keys with one glossary each',
    ids.size===lessons.length && Object.keys(phrases).length===ids.size)
  for (const level of ['A1','A2','B1','B2','C1','C2']) {
    ok('readings: multiple texts for '+level, lessons.filter(row=>row[1]===level).length>=2)
  }
  for (const [id,level,title,cn,en,lines,pattern,zhNote,enNote,prompt,options,answer] of lessons) {
    const paragraph = lines.map(line=>line[0]).join(' ').toLowerCase()
    const bilingual = row=>row.length===3 && row.every(s=>typeof s==='string' && s.trim()) &&
      /[一-鿿]/.test(row[1]) && /[A-Za-z]/.test(row[2])
    ok('readings: complete lesson '+id, id.startsWith(level.toLowerCase()+'-') &&
      bilingual([title,cn,en]) && bilingual([pattern,zhNote,enNote]) &&
      lines.length>=4 && lines.every(bilingual) && prompt.endsWith('?') &&
      new Set(options).size===3 && Number.isInteger(answer) && !!options[answer])
    ok('readings: contextual vocabulary '+id, phrases[id]?.length===4 &&
      phrases[id].every(row=>bilingual(row) && paragraph.includes(row[0].toLowerCase())))
  }
}
for (const year of [2026,2027]) {
  for (const [day,hour,minute,expected] of [[24,15,59,''],[24,16,0,'eve'],[25,0,0,'day'],[26,23,59,'winter'],[27,0,0,'']]) {
    ok('holiday: local boundary '+[year,day,hour,minute],FI.Holiday.phase(new Date(year,11,day,hour,minute))===expected)
  }
}
ok('holiday: opt-out survives preference normalization',FI.sanitizePrefs({holiday:false}).holiday===false)
const g = (id) => groups.groups.find((x) => x.id === id)

{
  const state = { streak:{days:['2026-03-01','2026-03-02','2026-03-03']}, eventLog:[] }
  ok('prompt only after several study days', FI.Coach.backupDue(state))
  const opts = { state, day:'2026-03-10', batch:{ids:['x'],kind:'word'}, group:{kind:'word',itemIds:['x']} }
  ok('short review after time away', FI.Coach.plan(opts).priority && !FI.Coach.plan({...opts,paused:true}))
  const log = [30,35,32,3000].map(n=>({type:'group_completed',payload:{kind:'word',total:1,activeMs:n*1000}}))
  ok('pace excludes idle outliers and separates modes', FI.Coach.minutes(log,'word',5)===3 && FI.Coach.minutes(log,'quick',5)===1)
}
{
  const day = '2026-01-02'
  const group = groups.groups.find(g=>g.kind==='word')
  const event = (type,payload) => ({type,payload,createdAt:day+'T12:00:00'})
  const state = { mistakes:{unresolved:{count:1}}, eventLog:[
    event('quick_round',{total:3,correct:2,due:[true,false]}),
    event('text_quiz',{total:3,correct:1}),
    event('listen_round',{total:4,correct:2}),
    event('listen_round',{total:2,correct:2,retry:true}),
    event('group_completed',{groupId:group.id,firstCompletion:true}),
    event('mistake_resolved',{ids:['fixed','fixed','unresolved']}),
    {type:'dictation_round',createdAt:'2025-12-01',payload:{total:5,correct:5}}
  ] }
  const summary = FI.Coach.outcomes(state,new Set([day]),new Map([[group.id,group]]))
  ok('weekly totals exclude retries and other dates',summary.totals.listen.join()==='2,4' && !summary.totals.dictation[1])
  ok('weekly counts use unique words and resolved items',summary.words===group.itemIds.length && summary.solved===1)
  ok('due recall uses only sampled first answers',summary.totals.delayed.join()==='1,2' && summary.totals.recall.join()==='2,3')
  ok('reading answers have their own denominator',summary.totals.reading.join()==='1,3')
  ok('no checkpoint with only assumed progress', !FI.Coach.checkpoint({groups:groups.groups,state:{groups:{}}}).length)
  const profile = FI.Store.load()
  profile.eventLog = Array.from({length:2001},(_,i)=>({id:String(i),type:'test'}))
  const snapshot = await FI.Store.buildExport(profile)
  ok('merged logs export the latest 2000 records and remain importable',
    FI.Store.parseImport(snapshot.text).ok && snapshot.file.data.eventLog[0].id==='1' && profile.eventLog.length===2001)
}
// A prompt must identify a unique spelling in both interface languages.
for (const lang of ['zh','en']) {
  const byPrompt = new Map()
  for (const word of pack.words) {
    const prompt = FI.spellingMeaning(word,pack)[lang]
    if (!byPrompt.has(prompt)) byPrompt.set(prompt,new Set())
    byPrompt.get(prompt).add(word.lemma)
  }
  ok('unique spelling targets in '+lang,[...byPrompt.values()].every(set=>set.size===1))
}
{
  const state = FI.Store.load()
  const sample = (mode,ok) => FI.Store.event(state,'quick_round',{samples:[{id:'talo',mode,ok}]})
  sample('choice',true); sample('choice',true)
  ok('strong recognition leads to cloze with exact example token',
    FI.Study.recallMode(state,'talo','word')==='cloze' && FI.contextPrompt(pack.words.find(w=>w.id==='talo')).includes('______'))
  sample('listen',false); sample('listen',false)
  ok('listening difficulties override context practice',FI.Study.recallMode(state,'talo','word')==='listen')
  state.reviews.talo = {repetitions:1,intervalDays:3}
  FI.Store.resolveMistakes(state,['talo'])
  ok('two recent misses delay interval growth',state.reviews.talo.intervalDays===3)
  sample('listen',true); sample('listen',true)
  FI.Store.resolveMistakes(state,['talo'])
  ok('recent successes restore growth',state.reviews.talo.intervalDays===7)
  for (let i=0;i<10;i++) sample('dictation',false)
  ok('skill windows are independent and bounded',FI.Study.mastery(state,'talo').spelling.length===8 &&
    FI.Study.recallMode(state,'talo','word')==='dictation')
}
{
  const state = FI.Store.load()
  state.library.marks = {example:{saved:true,at:10}}
  state.library.visits = {example:10}
  const backup = await FI.Store.buildExport(state)
  const parsed = FI.Store.parseImport(backup.text)
  ok('sentence history is portable',parsed.ok)
  state.library.marks.example = {saved:false,at:20}
  FI.Store.merge(state,parsed.file)
  ok('newer bookmark removal wins',!state.library.marks.example.saved)
}
console.log('Course and reading links')
{
  vm.runInContext(readFileSync(join(root, 'app/library.js'), 'utf8'), sandbox)
  const { chapters, wordForms } = sandbox.window.FI_LIBRARY
  const vocab = chapters.flatMap(c => c.vocab)
  const texts = chapters.flatMap(c => c.texts)
  ok('grammar explanations are anchored to all 175 lines',texts.flatMap(t=>t.lines).every(l=>{
    const note=FI.lineNotes.get(l.id)
    return note?.en && note.zh && l.text.includes(note.anchor)
  }))
  const byId = new Map(pack.words.map(w => [w.id, w.lemma]))
  ok('sample badges cover only the three introductory high-level packs',
    FI.CEFR.filter(FI.isSampleLevel).join() === 'B2,C1,C2')
  ok('every library entry has bilingual glosses without dictionary fallback',
    vocab.length > 0 && vocab.every(e => e.en?.trim() && e.zh?.trim() && e.enReviewStatus !== 'auto-derived'))
  const validClip = (clip, id) => clip?.path.startsWith('assets/audio/kuppi/') &&
    clip.path.includes('/' + id + '-') && clip.durationSec > 0 && existsSync(join(root, clip.path))
  ok('original stories have Finnish audio under their own namespace',
    texts.length === 9 && texts.every(t => t.id.startsWith('kuppi-') &&
      t.lines.every(l => l.translation.zh && l.translation.en && validClip(l.audio, l.id))) &&
      vocab.every(v => v.id.startsWith('lib:kuppi:')))
  ok('each spoken variant has a separate recording with the same voice',
    texts.every(t => t.lines.every(l => l.spoken
      ? validClip(l.spokenAudio, l.id + '-spoken') && l.spokenAudio.voice === l.audio.voice && l.spokenAudio.path !== l.audio.path
      : !l.spokenAudio)))
  ok('all chapters offer distinct spoken dialogue and keep narration intact',
    texts.every(t => t.lines.some(l => l.spoken) && t.lines.every(l =>
      !l.spoken || (l.speaker && l.spoken.trim() && l.spoken !== l.text))))
  ok('reading mode defaults to standard and persists valid choices',
    FI.sanitizePrefs({ readingMode: 'invalid' }).readingMode === 'standard' &&
    FI.READING_MODES.every(readingMode => FI.sanitizePrefs({ readingMode }).readingMode === readingMode))
  ok('each chapter has bilingual teaching notes, scene breaks and a unique ID',
    new Set(texts.map(t => t.id)).size === texts.length && texts.every(t =>
      t.lines.filter(l => l.scene?.fi && l.scene.zh && l.scene.en).length >= 3 &&
      ['goal','pattern','usage','exercise','solution'].every(key =>
        ['fi','zh','en'].every(lang => t.study[key][lang].trim()))))
  // The bus scene teaches a phrase with a different sense from the lemma.
  // Other glossary entries in the same book should gain direct card links.
  ok('library links matching new senses and preserves the bus phrase',
    wordForms.pihalla === 'ft-piha' && wordForms.istuu === 'ft-istua' &&
    chapters.some(c => c.vocab.some(v => v.fi === 'jäädä' && v.en === 'to get off' && !v.wordId)))
  ok('attested forms resolve to course words', wordForms.talo === 'talo' &&
    Object.values(wordForms).every(id => byId.has(id)))
  ok('reading questions have evidence and unique options', texts.every(t => t.questions.length === 3 &&
    t.questions.every(q => q.fi && t.lines.some(l => l.id === q.lineId) && q.options.includes(q.answer) &&
      new Set(q.options).size === 3)))
}

console.log('Grouping')
// The A1-B1 workbook import scales the index from 17 to ~200 groups. Keep the
// invariants scale-agnostic rather than pinning a demo-only count.
ok('group count matches the per-level index', groups.groups.length === groups.levels.reduce((n, l) => n + l.wordGroups + l.sentenceGroups, 0), `got ${groups.groups.length}`)
ok('group count scales with the imported A1-B1 pack', groups.groups.length >= 17 && groups.groups.length >= Math.ceil(pack.words.length / groups.groupSize))
ok('every group has 1-5 items', groups.groups.every((x) => x.itemIds.length >= 1 && x.itemIds.length <= groups.groupSize))
ok('every level has at least one word group', groups.levels.every((l) => l.wordGroups >= 1))
ok('every level has at least one sentence group', groups.levels.every((l) => l.sentenceGroups >= 1))
ok('all six sentence lanes are ready', groups.levels.every((l) => l.sentenceStatus === 'ready'))
ok('A1 has word + sentence groups for the workbook', groups.levels[0].wordGroups >= 3 && groups.levels[0].sentenceGroups >= 2)
ok('no duplicate item across groups', (() => {
  const all = groups.groups.flatMap((x) => x.itemIds.map((i) => `${x.kind}:${i}`))
  return new Set(all).size === all.length
})())
ok('all group items share the group level', groups.groups.every((x) => {
  const items = x.kind === 'word' ? pack.words : pack.sentences
  return x.itemIds.every((id) => items.find((i) => i.id === id)?.cefr === x.level)
}))

console.log('Word examples')
const exBySource = (source) => pack.words.filter((w) => w.example?.source === source).length
ok('every word carries an example sentence', pack.words.every((w) =>
  w.example?.fi && w.example?.zh && w.example?.en && w.example?.token))
ok('example token appears in its Finnish sentence', pack.words.every((w) =>
  w.example.fi.toLocaleLowerCase('fi').includes(w.example.token.toLocaleLowerCase('fi'))))
ok('all example sources are accounted for',
  ['workbook', 'sentence', 'manual'].every((s) => exBySource(s) > 0) &&
  pack.words.every((w) => ['workbook', 'sentence', 'template', 'manual'].includes(w.example.source)))
ok('workbook and sentence examples are marked human-reviewed', pack.words
  .filter((w) => ['workbook', 'sentence'].includes(w.example.source))
  .every((w) => w.example.reviewStatus === 'human-reviewed'))
const clipsByPath = new Map(JSON.parse(readFileSync(join(root, 'assets/audio/manifest.json'), 'utf8'))
  .clips.filter(c => c.kind === 'example').map(c => [c.path, c.text]))
ok('manual examples distinguish drafts from reviewed content', pack.words
  .filter(w => w.example.source === 'manual')
  .every(w => ['human-reviewed', 'auto-derived'].includes(w.example.reviewStatus)))
ok('example clips correspond to current sentences without retired recordings',
  clipsByPath.size === pack.words.filter(w => w.example.audio?.path).length &&
  pack.words.every(w => !w.example.audio?.path || clipsByPath.get(w.example.audio.path) === w.example.fi))
ok('template examples are marked auto-derived', pack.words
  .filter((w) => w.example.source === 'template')
  .every((w) => w.example.reviewStatus === 'auto-derived'))
ok('example glosses follow the meaning-language setting', (() => {
  const zh = FI.formatMeaning('中文', 'English', 'zh')
  const en = FI.formatMeaning('中文', 'English', 'en')
  const both = FI.formatMeaning('中文', 'English', 'both')
  return zh === '中文' && en === 'English' && both.includes('中文') && both.includes('English')
})())

console.log('Choice round')
const wg = g('A1-W-01')
const qs = FI.buildChoiceQuestions(wg, pack, { seed: 7 })
ok('one question per item', qs.length === 5)
ok('exactly four options per question', qs.every((q) => q.options.length === 4))
ok('exactly one correct option per question', qs.every((q) => q.options.filter((o) => o.id === q.itemId).length === 1))
ok('the target is always among the four options', qs.every((q) => q.options.some((o) => o.id === q.itemId)))
ok('prompt carries zh + en + image', qs.every((q) => q.promptZh && q.promptEn && q.image))
const retryQs = FI.buildChoiceQuestions(wg, pack, { scopeIds: ['talo', 'katu'], seed: 99 })
ok('retry narrows questions but keeps a four-option pool', retryQs.length === 2 && retryQs[0].options.length === 4)
const sq = FI.buildChoiceQuestions(g('A1-S-01'), pack, {})
ok('sentence groups use fiText as options', sq.every((q) => q.options.every((o) => o.label.includes(' '))))

// Check the presentation order after mixing question types, without
// relying on the slot resolver used by the production scheduler.
function varied(questions, index) {
  const slots = questions.map(index)
  return slots.length >= 5 && slots.every((slot, i) => slot >= 0 &&
    slots.slice(Math.max(0,i-4), i+1).filter(other => other === slot).length <= 2)
}
const idSlot = q => q.options.findIndex(o => o.id === q.itemId)
{
  const mixed = [{typed:true, answer:'talo'}, ...Array.from({length:5}, () =>
    ({options:['a','b','c'],answer:'b'}))]
  const arranged = FI.balanceOptions(mixed, 12)
  ok('mixed checkpoint preserves spelling and balances string answers', arranged[0] === mixed[0] &&
    varied(arranged.slice(1), q => q.options.indexOf(q.answer)))
  const binary = FI.balanceOptions(Array(20).fill({options:['a','b'],answer:'a'}), 8)
  ok('two choices never produce a three-answer run', binary.every((q,i) =>
    i < 2 || q.options[0] !== binary[i-1].options[0] || q.options[0] !== binary[i-2].options[0]))
  const batch = []
  for (const id of wg.itemIds) {
    const [q] = FI.buildSelectQuestions(wg,pack,{seed:7, scopeIds:[id], history:batch.map(idSlot)})
    batch.push(q)
  }
  ok('quick review balances individually generated choices even with identical seeds', varied(batch,idSlot))
  const saved = JSON.parse(JSON.stringify(batch))
  const [again] = FI.buildSelectQuestions(wg,pack,{seed:7,scopeIds:[wg.itemIds.at(-1)],previous:saved,history:saved.map(idSlot)})
  ok('a one-word quick correction moves its answer after resume', idSlot(again) !== idSlot(saved.at(-1)))
}

console.log('Stage checks and review planning')
{
  const studied = groups.groups.filter(g=>g.kind==='word').slice(0,5)
  const maps = FI.itemMaps(pack)
  const weak = studied[3].itemIds[0]
  const state = {groups:Object.fromEntries(studied.map(g=>[g.id,{status:'completed'}])),
    mistakes:{[weak]:{count:3}},library:{read:{}}}
  const words = studied.flatMap(g=>g.itemIds).map(id=>maps.words.get(id))
  for (const lang of ['zh','en']) {
    const allowed = new Set(words.map(w=>FI.itemMeaning(w,'word')[lang]))
    const rounds = Array.from({length:40},(_,seed)=>FI.Coach.checkpoint({
      groups:groups.groups,state,source:()=>maps.words,texts:[],lang,seed,
    }))
    ok('checkpoint: weak item selected and unseen distractors excluded · '+lang, rounds.every(qs=>
      qs.length===3 && qs[0].prompt===maps.words.get(weak).lemma &&
      qs[0].audio===undefined && qs[1].audio && qs[2].typed &&
      qs.slice(0,2).every(q=>q.options.length===4 && new Set(q.options).size===4 &&
        q.options.includes(q.answer) && q.options.every(o=>allowed.has(o)))))
  }
  const rows = [
    {id:'b',kind:'sentence',rec:{count:1}},
    {id:'a',kind:'word',rec:{count:2}},
    {id:'c',kind:'word',rec:{},schedule:{intervalDays:3}},
  ].sort(FI.Study.compareReviews)
  ok('review: suggested batch separates kinds and keeps weak cards ahead of due cards',
    FI.Study.reviewBatch(rows).ids.join()==='a,c' && FI.Study.reviewReason(rows[2])==='due')
}

console.log('Unambiguous translations')
{
  const maps = FI.itemMaps(pack)
  const collisions = ['xw-oppilas', 'xw-opiskelija', 'xw-peruutus', 'xw-peruuttaa', 'xw-monta']
  const mixed = { id: 'MISTAKE-REVIEW', level: 'mixed', kind: 'word', itemIds: collisions }
  const unique = texts => new Set(texts.map(s => s.trim().replace(/\s+/g, ' ').toLowerCase())).size === texts.length
  for (const lang of ['zh', 'en', 'both']) {
    const gloss = x => FI.formatMeaning(x.zh, x.en, lang, ' · ')
    const fair = (group, questions) => {
      const source = group.kind === 'word' ? maps.words : maps.sentences
      return questions.every(q => {
        const items = q.options.map(o => source.get(o.id))
        return items.length === 4 && items.some(x => x.id === q.itemId) &&
          unique(items.map(x => FI.itemLabel(x, group.kind))) &&
          unique(items.map(x => gloss(FI.itemMeaning(x, group.kind))))
      })
    }
    const cases = [...groups.groups, mixed]
    ok(`${lang}: unique pair labels for every group and mixed review`, cases.every(group => {
      const board = FI.buildMatchPairs(group, pack, group.itemIds, 42, lang)
      return board.right.length === group.itemIds.length && unique(board.right.map(x => x.label))
    }))
    for (const mode of ['choice', 'listen', 'findImage']) {
      const build = mode === 'choice' ? FI.buildChoiceQuestions : FI.buildSelectQuestions
      const opts = { seed: 42, meaningLang: lang, hideLabel: mode === 'listen', textOnly: mode === 'findImage' }
      ok(`${lang}: ${mode} offers unique words and meanings in every group and mixed review`, cases.every(group => {
        const questions = build(group, pack, opts)
        return questions.length === group.itemIds.length && fair(group, questions)
      }))
      const retry = build(mixed, pack, { ...opts, scopeIds: collisions.slice(0, 2) })
      ok(`${lang}: ${mode} retry borrows only distractors`,
        retry.length === 2 && retry.every((q, i) => q.itemId === collisions[i]) && fair(mixed, retry))
    }
    const opts = { pack: { words: g('A2-W-04').itemIds.map(id => maps.words.get(id)) },
      level: 'A2', seed: 42, meaningLang: lang, variant: 'meaning' }
    const memory = FI.buildMemoryGame(opts)
    const sound = FI.buildSoundPicGame(opts)
    ok(`${lang}: meaning games avoid the two identical student cards`, memory.items.length === 4 &&
      unique(memory.items.map(gloss)) && sound.questions.length === 4 &&
      sound.questions.every(q => q.options.length === 4 && unique(q.options.map(gloss))))
  }
  const synonyms = { ...mixed, itemIds: collisions.slice(0, 2) }
  const tiny = { words: synonyms.itemIds.map(id => maps.words.get(id)), sentences: [] }
  ok('an inseparable pair alone cannot produce a graded one-option question',
    !FI.buildChoiceQuestions(synonyms, tiny, {}).length && !FI.buildSelectQuestions(synonyms, tiny, {}).length)
  const board = FI.buildMatchPairs(g('B1-W-31'), pack, null, 123, 'en')
  ok('changing translation after a pause recomputes only the conflicting pair cues',
    unique([...FI.matchLabels(board, 'zh').values()]) &&
    ['取消 (动词)', '取消 (名词)'].every(text => [...FI.matchLabels(board, 'zh').values()].includes(text)) &&
    [...FI.matchLabels(board, 'en').values()].every(x => !x.includes('…')))
}

console.log('Answer normalisation')
const n = FI.normalizeAnswer
ok('case + punctuation', n('  TALO. ') === 'talo')
ok('ä tolerance', n('leipä') === 'leipa')
ok('ö tolerance', n('SYÖDÄ') === 'syoda')
ok('hyphen tolerance', n('talo-') === 'talo')
ok('wrong answer rejected', n('kauppa') !== 'talo')
for (const [typed, answer] of [['säa', 'sää'], ['yo', 'yö'], ['Aland', 'Åland'], ['pää', 'paa']]) {
  const cloze = FI.gradeSpelling(typed, answer, 'cloze')
  const dictation = FI.gradeSpelling(typed, answer, 'dictation')
  ok(`${typed}: cloze credit with a warning, strict dictation`,
    cloze.correct && cloze.near && !dictation.correct && !dictation.near)
}
ok('case and composed accents are exact, unrelated letters are incorrect',
  !FI.gradeSpelling('SA\u0308Ä', 'sää', 'cloze').near && FI.gradeSpelling('SÄÄ', 'sää', 'cloze').correct &&
  !FI.gradeSpelling('sär', 'sää', 'cloze').correct)

console.log('Cloze round (letter-by-letter)')
const cw = FI.buildClozeQuestions(wg, pack)
ok('word cloze answer is the lemma', cw.every((q, i) => q.answer === pack.words.find((w) => w.id === wg.itemIds[i]).lemma))
ok('cloze questions carry no hint payload (the hint is a UI peek)', cw.every((q) => q.hints === undefined && q.hintOrder === undefined))
ok('cloze uses one underline per letter', cw.every((q) => q.letters.length === FI.lettersOf(q.answer).length))
ok('cloze randomly reveals some but not all letters', cw.every((q) => q.reveal.some(Boolean) && q.reveal.some((x) => !x)))
const dictNoReveal = FI.buildLetterQuestions(wg, pack, null, 'dictation')
ok('cloze reveal differs from dictation (which shows nothing)', cw.every((q, i) => q.reveal.join('') !== dictNoReveal[i].reveal.join('')))
ok('cloze reveal is deterministic across rebuilds', JSON.stringify(FI.buildClozeQuestions(wg, pack)) === JSON.stringify(cw))
ok('cloze questions carry an image for the prompt', cw.every((q) => q.image))
ok('randomReveal varies with the seed', FI.randomReveal(FI.lettersOf('kaupunki'), 1).join('') !== FI.randomReveal(FI.lettersOf('kaupunki'), 999).join(''))
const cs = FI.buildClozeQuestions(g('A1-S-01'), pack)
ok('sentence cloze masks a token', cs.every((q) => q.fiLine?.includes('______')))
ok('sentence cloze answer normalises to a real token', cs.every((q) => n(q.answer).length > 0))
ok('sentence cloze also uses letter slots', cs.every((q) => Array.isArray(q.letters) && q.reveal.length === q.letters.length))

console.log('Clickable letter keyboard')
const allLetterQs = [...cw, ...cs, ...dictNoReveal, ...FI.buildLetterQuestions(g('A1-S-01'), pack, null, 'dictation')]
const ALPHABET = FI.FINNISH_ALPHABET.join('')
ok('the board is two rows of six keys', FI.LETTER_KEYS === 12)
ok('every letter question carries exactly 12 keys', allLetterQs.every((q) => Array.isArray(q.keyboard) && q.keyboard.length === 12))
ok('keys are unique lowercase Finnish letters only', allLetterQs.every((q) =>
  new Set(q.keyboard).size === 12 && q.keyboard.every((ch) => ALPHABET.includes(ch))))
ok('š and ž are never offered as Finnish letters', allLetterQs.every((q) =>
  !q.keyboard.some((ch) => 'šž'.includes(ch))))
ok('every blank letter is present in the keyboard', allLetterQs.every((q) => {
  const needed = new Set(q.letters.filter((ch, i) => !q.reveal[i] && FI.isFinnishLetter(ch)).map((ch) => ch.toLowerCase()))
  return [...needed].every((ch) => q.keyboard.includes(ch))
}))
// The one word in the pack with 13 distinct missing letters cannot fit all of
// them at once. Typing a placed letter must swap the outstanding one in, in
// place, so the board never grows beyond two rows of six.
const longGroup = groups.groups.find((x) => x.itemIds.includes('xw-henkilollisyystodistus'))
const longQ = FI.buildLetterQuestions(longGroup, pack, ['xw-henkilollisyystodistus'], 'dictation')[0]
const longNeeded = FI.neededLetters(longQ.letters, longQ.reveal)
ok('a 13-distinct-letter word starts with 12 keys', longNeeded.length === 13 && longQ.keyboard.length === 12)
const longPlaced = longQ.letters.map((_, i) => i === 0)
const refilled = FI.refillLetterPool(longQ.keyboard, longQ.letters, longPlaced, 1)
ok('a placed letter frees a key for the missing one',
  refilled.length === 12 && FI.neededLetters(longQ.letters, longPlaced).every((ch) => refilled.includes(ch)) &&
  refilled.filter((ch, i) => ch !== longQ.keyboard[i]).length === 1,
  `before=${longQ.keyboard.join('')} after=${refilled.join('')}`)
const erased = longQ.letters.map(() => false)
const afterErase = FI.refillLetterPool(refilled, longQ.letters, erased, 1)
const placedE = longQ.letters.map((_, i) => i === 1)
const afterE = FI.refillLetterPool(afterErase, longQ.letters, placedE, 1)
ok('erasing keeps 12 stable keys; typing any other one restores the erased key',
  afterErase.length === 12 && !afterErase.includes('h') &&
  afterE.includes('h') && !afterE.includes('e'),
  `erase=${afterErase.join('')} afterE=${afterE.join('')}`)
ok('hyphens and spaces are fixed, never blank slots', allLetterQs.every((q) =>
  q.letters.every((ch, i) => FI.isFinnishLetter(ch) || q.reveal[i])))
ok('letter pools are deterministic across rebuilds', JSON.stringify(FI.buildClozeQuestions(wg, pack)) === JSON.stringify(cw))

console.log('Group progression')
ok('A1-W-01 → A1-W-02', FI.nextGroupId(groups, 'A1-W-01') === 'A1-W-02')
const lastA1WordGroup = groups.groups.filter((x) => x.level === 'A1' && x.kind === 'word').at(-1).id
ok('last A1 word group → next level', FI.nextGroupId(groups, lastA1WordGroup) === 'A2-W-01', `from ${lastA1WordGroup}`)
ok('last group returns null', FI.nextGroupId(groups, groups.groups.at(-1).id) === null)

console.log('Progress store')
let st = FI.Store.load()
ok('fresh state has anonId and no session', Boolean(st.anonId) && st.session === null)
const fakeSession = {
  groupId: 'A1-W-01',
  itemIds: wg.itemIds,
  scopeIds: wg.itemIds,
  attempt: 1,
  retryCount: 0,
  choiceAnswers: [
    { itemId: 'talo', correct: true }, { itemId: 'kauppa', correct: false },
    { itemId: 'katu', correct: true }, { itemId: 'kirja', correct: true }, { itemId: 'auto', correct: true },
  ],
  clozePercent: 80,
  choicePercent: 80,
  lastWrongIds: ['kauppa'],
}
const r = FI.Store.recordChoice(st, fakeSession)
ok('choice result 4/5 with one wrong word', r.correct === 4 && r.wrongIds.length === 1)
ok('wrong word enters mistake book', st.mistakes['kauppa']?.count === 1)
FI.Store.recordComplete(st, fakeSession)
ok('group marked completed', st.groups['A1-W-01'].status === 'completed')
ok('event log appended', st.eventLog.length === 2)

const { file } = await FI.Store.buildExport(st)
ok('export has portable schema', file.format === 'finnish-learn-progress' && file.schema === 1)
ok('checksum verifies', await FI.Store.verifyChecksum(file))
const reparsed = FI.Store.parseImport(JSON.stringify(file))
ok('import parses', reparsed.ok === true)
const diff = FI.Store.diff(st, file)
ok('re-import of own file reports zero new events', diff.newEvents === 0, `got ${diff.newEvents}`)
const other = FI.Store.load()
// simulate a second device with a different anonId and its own events
const st2 = { ...other, anonId: 'device-B' }
FI.Store.event(st2, 'choice_round', { groupId: 'A2-W-01', total: 5, correct: 5, wrongIds: [] })
const file2 = await FI.Store.buildExport(st2)
const merged = FI.Store.merge(st, file2.file)
ok('merge dedupes by (anonId, clientSeq)', merged.eventLog.length === 3)
FI.Store.merge(merged, file2.file)
ok('repeated import adds no duplicate events', merged.eventLog.length === 3)
ok('merged state keeps local targetLevel', merged.preferences.targetLevel === st.preferences.targetLevel)

console.log('Starting point and rotating earlier practice')
const plan = FI.Store.load()
const firstDay = '2026-12-16'
FI.Study.setStart(plan, 'A2', 'A2-S-02')
ok('start from any group including sentences', FI.Study.next(plan).id === 'A2-S-02')
ok('earlier levels and groups are inferred without fabricating completions',
  FI.Study.assumed(plan, g('A1-W-01')) && FI.Study.assumed(plan, g('A2-S-01')) &&
  !FI.Study.assumed(plan, g('A2-S-02')) && !Object.keys(plan.groups).length &&
  FI.Study.totalStars(plan) === 0 && FI.Store.todayGroups(plan).length === 0)
FI.Study.refreshSample(plan, firstDay)
const sample = FI.Study.sampleIds(plan, firstDay)
ok('only one earlier group enters review', sample.length === 5 &&
  sample.every(id => g('A2-S-01').itemIds.includes(id)) && !Object.keys(plan.reviews).length)
FI.Store.resolveMistakes(plan, [sample[0]])
FI.Store.removeReviewItem(plan, sample[1])
FI.Study.refreshSample(plan, firstDay)
ok('cleared or scheduled suggestions stay out of the daily sample', FI.Study.sampleIds(plan, firstDay).length === 3)
FI.Study.refreshSample(plan, '2026-12-17')
ok('a new day rotates the sample without building a backlog',
  FI.Study.sampleIds(plan, '2026-12-17').every(id => !sample.includes(id)) && Object.keys(plan.reviews).length === 1)
const planBackup = await FI.Store.buildExport(plan)
FI.Study.setStart(plan, 'A1', 'A1-W-01')
FI.Study.refreshSample(plan, firstDay)
ok('moving back restores unfinished groups and preserves real reviews',
  !FI.Study.assumed(plan, g('A2-W-01')) && !plan.startSample && Boolean(plan.reviews[sample[0]]))
FI.Store.overwrite(plan, planBackup.file)
ok('restoring the backup also restores the chosen starting group', FI.Study.next(plan).id === 'A2-S-02')

console.log('Daily goals and review suggestions')
ok('daily goal defaults to one and rejects out-of-range and malformed imports',
  [undefined, 0, 4, '2', {}, []].every(dailyGoal => FI.sanitizePrefs({ dailyGoal }).dailyGoal === 1))
ok('level progress ignores inferred mastery', FI.Study.levelProgress(plan).every(row => row.done === 0))
const goals = FI.Store.load()
goals.preferences.dailyGoal = 3
for (const groupId of ['A1-W-01', 'A1-W-01', 'A1-S-01']) FI.Store.recordComplete(goals, { groupId })
FI.Store.recordComplete(goals, { groupId: 'MISTAKE-REVIEW', review: true })
ok('replays and review batches do not inflate daily goals', FI.Store.todayGroups(goals).length === 2 &&
  FI.Store.todayGroups(goals, FI.Streak.dayBefore(FI.Streak.localDay())).length === 0)
const byLevel = FI.Study.levelProgress(goals)
ok('progress counts completed word and sentence groups against the entire catalogue',
  byLevel[0].done === 2 && byLevel.reduce((n, row) => n + row.total, 0) === groups.groups.length)
const exportedGoals = await FI.Store.buildExport(goals)
const deviceGoals = FI.Store.load()
FI.Store.recordComplete(deviceGoals, { groupId: 'A2-W-01' })
FI.Store.merge(deviceGoals, exportedGoals.file)
FI.Store.merge(deviceGoals, exportedGoals.file)
ok('merge keeps the local goal and combines today’s completions once',
  deviceGoals.preferences.dailyGoal === 1 && FI.Store.todayGroups(deviceGoals).length === 3)
FI.Store.overwrite(deviceGoals, exportedGoals.file)
ok('overwrite restores the exported goal and its own daily tally',
  deviceGoals.preferences.dailyGoal === 3 && FI.Store.todayGroups(deviceGoals).length === 2)
const oldGoals = JSON.parse(exportedGoals.text)
delete oldGoals.data.todayLog
delete oldGoals.data.preferences.dailyGoal
FI.Store.overwrite(deviceGoals, oldGoals)
ok('old backups use actual completion dates and the default goal',
  deviceGoals.preferences.dailyGoal === 1 && FI.Store.todayGroups(deviceGoals).length === 2)
const queued = (id, kind, schedule, count = 0, earlier = false) => ({ id, kind, rec: { count }, schedule, earlier })
const dueWord = n => queued(n, 'word', { intervalDays: 1, dueAt: `2026-01-0${n}T00:00:00Z` })
const earlierWord = queued('sample', 'word', null, 0, true)
const newCard = queued('new', 'library', { intervalDays: 0 })
const againCard = queued('again', 'library', { intervalDays: 0, relearning: true })
const suggestions = rows => FI.Study.reviewBatch(rows.sort(FI.Study.compareReviews))
ok('empty queues have no recommended set', suggestions([]) === null)
ok('relearning beats due items and new library cards, without mixing types',
  suggestions([newCard, dueWord(1), againCard]).ids.join() === 'again,new')
ok('due items are oldest first and samples cannot displace them or mistakes',
  suggestions([earlierWord, dueWord(3), queued('error', 'word', null, 2), dueWord(4), newCard,
    queued('hard', 'word', null, 4), dueWord(1), dueWord(2)]).ids.join() === 'hard,error,1,2,3')
ok('earlier practice fills spare slots and the explanation matches the top priority',
  suggestions([newCard, earlierWord, dueWord(1)]).ids.join() === '1,sample' &&
  suggestions([newCard, dueWord(1)]).reason === 'due' && suggestions([earlierWord]).reason === 'sample' &&
  suggestions([newCard]).reason === 'new' && suggestions([againCard]).reason === 'weak')

console.log('Stage star credit')
const starState = FI.Store.load()
const run = { groupId: 'A1-W-01', round: {}, attempt: 1 }
const grade = (mode, correct, total, wrongIds) => {
  const row = { mode, correct, total, wrongIds, percent: Math.round(100 * correct / total), fullRound: !run.round.isRetry }
  FI.Store.recordRound(starState, run, row)
  return row
}
ok('five-question stages grant whole stars', [0, 1, 2, 3, 4, 5].map(n => FI.Study.starsFor(n, 5)).join() === '0,1,1,2,2,3')
ok('an imperfect match cannot round up to full marks', FI.Study.starsFor(5, 6) === 2)
// A one-item correction adds a second question. Its identity can change
// between attempts, so exercise both ordering and persisted session state.
for (const mode of ['choice','listen','findImage']) {
  const state = {groups:{[run.groupId]:{}}}
  let session = { groupId:run.groupId, round:{} }
  function finish(ids,wrongIds) {
    session.round = {isRetry:!!session.rewards, answers:ids.map(itemId=>({itemId,correct:!wrongIds.includes(itemId)}))}
    const result = {mode,total:ids.length,correct:ids.length-wrongIds.length,wrongIds,retryIds:wrongIds}
    FI.Study.reward(state,session,result)
    FI.Study.trackResult(session,result)
    session = JSON.parse(JSON.stringify(session))
    return result
  }
  const ids = g(run.groupId).itemIds
  const [a,b,c] = ids
  finish(ids,[a])
  const swapped = finish([a,b],[b])
  ok(mode+': a missed companion blocks the third star after fixing the original',
    swapped.stars===2 && swapped.starGain===0 && FI.Study.totalStars(state)===2 &&
    session.rewards[mode].pending.join()===b && FI.Study.summary(session).pending.join()===b)
  const again = finish([c,b],[c])
  ok(mode+': a different companion can become the next pending item',
    again.stars===2 && again.starGain===0 && session.rewards[mode].pending.join()===c)
  const both = finish([c,a],[c,a])
  ok(mode+': two misses are retained without deducting earned stars',
    both.stars===2 && both.starGain===0 && session.rewards[mode].pending.length===2 && FI.Study.totalStars(state)===2)
  const partial = finish([a,c],[c])
  const perfect = finish([c,b],[])
  ok(mode+': only a clean retry pays the final star and preserves first accuracy',
    partial.stars===2 && partial.starGain===0 && perfect.stars===3 && perfect.starGain===1 &&
    FI.Study.summary(session).accuracy===80 && FI.Study.totalStars(state)===3 &&
    session.rewards[mode].gained===3)
}
ok('four out of five earns two stars', grade('choice', 4, 5, ['talo']).starGain === 2)
run.round = { isRetry: true, answers: [{ itemId: 'kauppa', correct: true }, { itemId: 'talo', correct: false }] }
ok('a correct filler does not earn the missed item', grade('choice', 1, 2, ['talo']).starGain === 0)
run.round.answers[1].correct = true
ok('correcting the missed item tops up the stage only once',
  grade('choice', 2, 2, []).starGain === 1 && grade('choice', 2, 2, []).starGain === 0 &&
  FI.Study.totalStars(starState) === 3)
run.round = {}
ok('a replay cannot lower or duplicate the stage record', grade('choice', 0, 5, g(run.groupId).itemIds).starGain === 0 &&
  FI.Study.totalStars(starState) === 3)
ok('another mode earns separate credit using the unrounded accuracy',
  grade('listen', 2, 3, ['katu']).starGain === 2 && FI.Study.totalStars(starState) === 5)
const recapRun = { round: {} }
FI.Study.trackResult(recapRun, { mode: 'choice', correct: 4, total: 5, percent: 80, retryIds: ['talo'] })
recapRun.round.isRetry = true
FI.Study.trackResult(recapRun, { mode: 'choice', correct: 2, total: 2, percent: 100, retryIds: [] })
ok('a perfect retry keeps first accuracy and marks the corrected item',
  FI.Study.summary(recapRun).accuracy === 80 && recapRun.lastResult.percent === 100 &&
  FI.Study.summary(recapRun).corrected.join() === 'talo')
recapRun.round.isRetry = false
FI.Study.trackResult(recapRun, { mode: 'match', correct: 5, total: 7, percent: 71, retryIds: ['talo', 'katu'] })
const recapSummary = FI.Study.summary(recapRun)
ok('first accuracy is weighted by attempts, counting each mismatch once',
  recapSummary.accuracy === 75 && !recapSummary.corrected.length && recapSummary.pending.length === 2)
const lostFirst = { results: { choice: { fullRound: false, percent: 100, retryIds: [] } } }
FI.Study.restoreResults(lostFirst)
ok('a legacy retry with no first score cannot claim first-time perfection', FI.Study.summary(lostFirst).accuracy === null)
const keptFirst = { results: { choice: { fullRound: false } }, rewards: { choice: { total: 5, correct: 4, score: 3, gained: 1 } } }
FI.Study.restoreResults(keptFirst)
ok('old paused groups recover the original accuracy from stage rewards', FI.Study.summary(keptFirst).accuracy === 80)
const scaledFirst = { results: { choice: { fullRound: false } }, rewards: { choice: { total: 300, correct: 240, score: 3, gained: 1 } } }
FI.Study.restoreResults(scaledFirst)
ok('converted star points are never shown as a count of answers', FI.Study.summary(scaledFirst).accuracy === null)
const starBackup = await FI.Store.buildExport(starState)
FI.Store.merge(starState, starBackup.file)
ok('merging the same stars twice keeps the maximum per stage', FI.Study.totalStars(starState) === 5)
{
  const receipt = '12345678-1234-1234-1234-123456789abc'
  const paid = {...starState,palSpending:{[receipt]:4}}
  const backup = await FI.Store.buildExport(paid)
  const restored = FI.Store.overwrite({},backup.file)
  FI.Store.merge(restored,backup.file)
  FI.Store.merge(restored,starBackup.file)
  ok('companion receipts survive backup and deduplicate without changing best scores',
    FI.Store.parseImport(backup.text).ok && FI.Study.totalStars(restored)===5 &&
    FI.Study.availableStars(restored)===1 && FI.Study.availableStars(restored,paid.palSpending)===1)
  backup.file.data.palSpending[receipt]=-4
  ok('negative spending cannot mint stars on restore', !FI.Store.parseImport(JSON.stringify(backup.file)).ok)
}
const badStars = JSON.parse(starBackup.text)
badStars.data.groups[run.groupId].stars.choice = 4
ok('imports reject more than three stars per stage', !FI.Store.parseImport(JSON.stringify(badStars)).ok)
badStars.data.groups[run.groupId].stars.choice = 2.4
ok('imports reject fractions', !FI.Store.parseImport(JSON.stringify(badStars)).ok)
run.review = true
grade('dictation', 5, 5, [])
ok('review cannot inflate stage totals', FI.Study.totalStars(starState) === 5)
const oldStars = JSON.parse(starBackup.text)
delete oldStars.data.starUnit
delete oldStars.checksum
oldStars.data.groups[run.groupId].stars = { choice: 240, listen: 300, match: 250 }
const converted = FI.Store.load()
FI.Store.overwrite(converted, oldStars)
FI.Store.merge(converted, oldStars)
ok('legacy backups convert each stage exactly once without rewriting the input',
  FI.Store.parseImport(JSON.stringify(oldStars)).ok && FI.Study.totalStars(converted) === 7 &&
  oldStars.data.groups[run.groupId].stars.choice === 240)
const priorStore = storage.get(FI.Store.KEY)
const oldResult = { mode: 'choice', stars: 240, starGain: 240 }
const paused = { groupId: run.groupId, pipeline: ['memorize', 'choice', 'complete'],
  results: { choice: oldResult }, lastResult: oldResult,
  rewards: { choice: { initial: 240, missed: 1, pending: ['talo'], gained: 240, score: 240 } } }
storage.set(FI.Store.KEY, JSON.stringify({ ...oldStars.data, session: { review: true,
  pipeline: paused.pipeline, returnSession: paused } }))
const upgradedStars = FI.Store.load()
const parked = FI.Store.checkpoint(upgradedStars, run.groupId)
ok('legacy paused and parked results are whole stars',
  parked.lastResult.stars === 2 && parked.results.choice.starGain === 2 && parked.rewards.choice.gained === 2)
parked.round = { isRetry: true, answers: [{ itemId: 'talo', correct: true }] }
const retryResult = { mode: 'choice', correct: 1, total: 1, wrongIds: [] }
FI.Study.reward(upgradedStars, parked, retryResult)
FI.Store.save(upgradedStars)
ok('resuming a legacy retry can only earn the missing star, including after reload',
  retryResult.starGain === 1 && FI.Study.totalStars(FI.Store.load()) === 8)
if (priorStore == null) storage.delete(FI.Store.KEY)
else storage.set(FI.Store.KEY, priorStore)

console.log('Study streak')
const milestones = {}
const reached = []
for (let i = 1; i <= 102; i++) {
  const date = FI.Streak.localDay(new Date(2026, 0, i))
  const first = FI.Streak.markStudyDay(milestones, date)
  const second = FI.Streak.markStudyDay(milestones, date)
  if (first.milestone) reached.push(first.milestone)
  if (second.milestone) reached.push('duplicate')
}
ok('only the first exercise on days 7, 30 and 100 earns a milestone', reached.join() === '7,30,100')
const sd = FI.Store.load()
const day1 = FI.Streak.markStudyDay(sd, '2026-12-01')
ok('one practice round marks a study day', day1.isNewDay === true && sd.streak.days.length === 1)
ok('first day gives a one-day streak', FI.Streak.streakStats(sd, '2026-12-01').current === 1 &&
  FI.Streak.streakStats(sd, '2026-12-01').longest === 1)
const day1Again = FI.Streak.markStudyDay(sd, '2026-12-01')
ok('more rounds the same day never add a day', day1Again.isNewDay === false && sd.streak.days.length === 1)
const day2 = FI.Streak.markStudyDay(sd, '2026-12-02')
ok('the next day extends the streak', day2.isNewDay === true &&
  FI.Streak.streakStats(sd, '2026-12-02').current === 2)
FI.Streak.markStudyDay(sd, '2026-12-04')
ok('a gap resets current but keeps the best streak', FI.Streak.streakStats(sd, '2026-12-04').current === 1 &&
  FI.Streak.streakStats(sd, '2026-12-04').longest === 2)
ok('a rolled-back clock never produces a negative streak', FI.Streak.streakStats(sd, '2026-12-03').current === 0)
const streakFile = await FI.Store.buildExport(sd)
ok('study days travel in the portable file',
  JSON.stringify(streakFile.file.data.streak.days) === JSON.stringify(['2026-12-01', '2026-12-02', '2026-12-04']))
const deviceB = FI.Store.load()
FI.Streak.markStudyDay(deviceB, '2026-12-03')
FI.Store.merge(deviceB, streakFile.file)
ok('merge unions study days from two devices', deviceB.streak.days.length === 4 &&
  FI.Streak.streakStats(deviceB, '2026-12-04').current === 4)
const overwrittenDays = FI.Store.load()
FI.Store.overwrite(overwrittenDays, streakFile.file)
ok('overwrite replaces study days with the file', overwrittenDays.streak.days.length === 3)
const messy = FI.Streak.normalizeStreak({ days: ['bad', '2026-12-01', '2026-12-01'], longest: 9, lastDay: 'wrong' })
ok('malformed streak data is sanitised', messy.days.length === 1 && messy.longest === 9 && messy.lastDay === '2026-12-01')

console.log('Mode registry & pipeline')
ok('six practice modes registered', FI.PRACTICE_MODES.length === 6)
ok('spelling mode is fully removed', !FI.PRACTICE_MODES.includes('spelling') && !FI.MODE_META.spelling)
ok('word pipeline has 8 stages', FI.buildPipeline('word', FI.DEFAULT_MODES).join(',') ===
  'memorize,choice,listen,findImage,match,cloze,dictation,complete')
ok('sentence pipeline skips word-only modes', FI.buildPipeline('sentence', FI.DEFAULT_MODES).join(',') ===
  'memorize,choice,listen,match,cloze,complete')
ok('slim preset keeps four rounds', FI.buildPipeline('word', FI.SLIM_MODES).length === 6)
ok('unknown modes are filtered out', FI.sanitizeModes(['listen', 'bogus', 'listen']).join(',') === 'listen')
ok('empty mode list falls back to choice', FI.sanitizeModes([]).join(',') === 'choice')
ok('preferences default to the full flow', st2.preferences.enabledModes.length === 6)
ok('find-image mode is named 找图 in Chinese', FI.MODE_META.findImage.short === '找图' && FI.MODE_META.findImage.label === '找图模式')
ok('find-image mode has an English name', FI.modeShort('findImage', 'en') === 'Find pic' && FI.modeLabel('findImage', 'en') === 'Find the picture')

console.log('Fixed difficulty order & shuffled items')
// The stage sequence is pedagogical (easy -> hard) and must never be shuffled.
// A seed may only shuffle the five ITEMS inside a round.
const FIXED_WORD = 'memorize,choice,listen,findImage,match,cloze,dictation,complete'
const FIXED_SENTENCE = 'memorize,choice,listen,match,cloze,complete'
ok('mode registry is the easy-to-hard difficulty order',
  FI.PRACTICE_MODES.join(',') === 'choice,listen,findImage,match,cloze,dictation')
ok('word pipeline is always the fixed sequence',
  FI.buildPipeline('word', FI.DEFAULT_MODES).join(',') === FIXED_WORD)
ok('sentence pipeline keeps the same relative order',
  FI.buildPipeline('sentence', FI.DEFAULT_MODES).join(',') === FIXED_SENTENCE)
const seededPipelines = new Set()
for (let i = 1; i <= 40; i++) {
  seededPipelines.add(FI.buildPipeline('word', FI.DEFAULT_MODES, i * 7919).join(','))
  seededPipelines.add(FI.buildPipeline('sentence', FI.DEFAULT_MODES, i * 104729).join(','))
}
ok('a seed can NEVER reshuffle the modes', seededPipelines.size === 2 &&
  seededPipelines.has(FIXED_WORD) && seededPipelines.has(FIXED_SENTENCE),
  `got ${[...seededPipelines].join(' | ')}`)
ok('the same seed reproduces the same order',
  FI.buildPipeline('word', FI.DEFAULT_MODES, 20261115).join(',') ===
  FI.buildPipeline('word', FI.DEFAULT_MODES, 20261115).join(','))
ok('scrambled enabledModes is normalised to difficulty order',
  FI.buildPipeline('word', ['dictation', 'choice', 'match', 'listen']).join(',') ===
  'memorize,choice,listen,match,dictation,complete')
ok('unchecking modes only removes them, never reorders',
  FI.buildPipeline('word', FI.SLIM_MODES).join(',') ===
  'memorize,choice,listen,match,dictation,complete')
ok('one enabled mode keeps its place',
  FI.buildPipeline('word', ['dictation'], 7).join(',') === 'memorize,dictation,complete')
ok('zh/en settings copy both state that the mode order is fixed',
  FI.I18N.zh['settings.flow.tip'].includes('固定顺序') &&
  FI.I18N.zh['settings.flow.tip'].includes('不会随机打乱') &&
  FI.I18N.en['settings.flow.tip'].includes('fixed easy-to-hard order') &&
  FI.I18N.en['settings.flow.tip'].includes('never shuffled'))
const ids = wg.itemIds
const firstOrder = FI.shuffleItems(ids, 123, ids)
ok('shuffleItems returns a permutation of the five items',
  [...firstOrder].sort().join(',') === [...ids].sort().join(','))
ok('shuffleItems is deterministic for the same seed',
  FI.shuffleItems(ids, 123, ids).join(',') === firstOrder.join(','))
ok('shuffleItems does not repeat the canonical order',
  firstOrder.join(',') !== ids.join(','))
ok('shuffleItems rotates when a shuffle would repeat the previous round', (() => {
  const a = FI.shuffleItems(ids, 999)
  const b = FI.shuffleItems(ids, 999, a)
  return b.join(',') !== a.join(',') && [...b].sort().join(',') === [...a].sort().join(',')
})())
const itemOrders = new Set()
for (let i = 1; i <= 20; i++) itemOrders.add(FI.shuffleItems(ids, i * 104729, ids).join(','))
ok('different seeds produce many item orders', itemOrders.size >= 4, `got ${itemOrders.size}`)
ok('single-item retry is left alone', FI.shuffleItems(['talo'], 5, ids).join(',') === 'talo')

console.log('Legacy shuffled session migration')
const legacyState = FI.Store.load()
// A session saved by the old build, paused on a result screen after a
// dictation round that had been shuffled into first place.
legacyState.session = {
  groupId: 'A1-W-01', level: 'A1', kind: 'word',
  itemIds: ids, scopeIds: ids, seed: 424242,
  pipeline: ['memorize', 'dictation', 'match', 'choice', 'cloze', 'listen', 'findImage', 'complete'],
  pipelineIndex: 1, phase: 'result',
  round: { mode: 'dictation', scopeIds: ids, questions: [], pairs: null },
  results: {}, attempt: 1, retryCount: 0, lastWrongIds: [], _spoken: null, _flipSpoken: null,
}
FI.Store.save(legacyState)
const migrated = FI.Store.load()
ok('a legacy shuffled pipeline is re-ordered into the fixed sequence',
  migrated.session?.pipeline.join(',') === FIXED_WORD)
ok('migration keeps the current round and remaps pipelineIndex',
  migrated.session?.round?.mode === 'dictation' &&
  migrated.session?.pipelineIndex === FIXED_WORD.split(',').indexOf('dictation'))
ok('migration keeps the rest of the learner progress',
  migrated.anonId === legacyState.anonId &&
  migrated.eventLog.length === legacyState.eventLog.length)
const reloaded = FI.Store.load()
ok('re-loading an already migrated session is stable',
  reloaded.session?.pipeline.join(',') === FIXED_WORD &&
  reloaded.session?.pipelineIndex === FIXED_WORD.split(',').indexOf('dictation'))
FI.Store.reset()

// Snapshot the actual option IDs, not just the item order. Regenerating a
// paused question can move both the correct marker and the user's selection.
for (const mode of ['choice','listen','findImage']) {
  const current = FI.Store.load()
  const build = mode === 'choice' ? FI.buildChoiceQuestions : FI.buildSelectQuestions
  const questions = build(wg, pack, {seed:91, hideLabel:mode==='listen', textOnly:mode==='findImage'})
  const correctIdx = idSlot(questions[2])
  const round = { mode, questions, index:2, feedback:{idx:(correctIdx+1)%4, correctIdx, correct:false} }
  FI.Store.activate(current, {groupId:wg.id, itemIds:wg.itemIds, kind:'word', phase:mode,
    pipeline:['memorize',mode,'complete'], pipelineIndex:1, seed:91, round})
  current.paused = true
  const saved = FI.Store.save(current)
  const resumed = FI.Store.load()
  ok(mode + ': reload preserves each option and the feedback indices',
    saved && resumed.paused && JSON.stringify(resumed.session?.round) === JSON.stringify(round))
  FI.Store.reset()
}

console.log('Independent checkpoints and stale tabs')
{
  const store = FI.Store
  const current = store.load()
  const otherTab = store.load()
  const create = id => ({
    groupId: id, itemIds: ids, kind: 'word', phase: 'dictation', pipeline: ['memorize','dictation','complete'],
    pipelineIndex: 1, seed: 77, rewards: { choice: { gained: 2 } },
    round: { mode: 'dictation', index: 2, slots: ['ä', ''], questions: [{ letters: ['ä','ä'] }] },
  })
  const a = create('A1-W-01'), b = create('A1-W-02')
  store.activate(current, a)
  store.activate(current, b)
  store.activate(current, { ...create(store.REVIEW_ID), review: true })
  store.recordComplete(current, { groupId: 'A1-W-03', itemIds: [] })
  ok('initial tab saves a review and two checkpoints', store.save(current))
  const refreshed = store.load()
  ok('reload preserves cursor, slots, seed and previous rewards',
    refreshed.session.review && JSON.stringify(store.checkpoint(refreshed, a.groupId)) === JSON.stringify(a) &&
    JSON.stringify(store.checkpoint(refreshed, b.groupId)) === JSON.stringify(b))
  store.activate(refreshed, store.checkpoint(refreshed, a.groupId))
  ok('switching back leaves a paused review reachable and avoids duplicate sessions',
    store.checkpoint(refreshed, store.REVIEW_ID)?.review && !refreshed.checkpoints[a.groupId])
  FI.Study.setStart(refreshed, 'A2', 'A2-W-01')
  ok('moving the start cannot mark unfinished sessions as assumed',
    !FI.Study.assumed(refreshed, g(a.groupId)) && !FI.Study.assumed(refreshed, g(b.groupId)))
  const backup = (await store.buildExport(refreshed)).file
  ok('portable backup excludes both active and parked positions',
    !('checkpoints' in backup.data) && !('session' in backup.data))
  store.merge(refreshed, backup)
  ok('merging keeps both positions', store.checkpoint(refreshed, b.groupId) && refreshed.session.groupId === a.groupId)
  store.recordComplete(refreshed, a)
  ok('finishing removes only that checkpoint and brings back the review',
    !store.checkpoint(refreshed, a.groupId) && refreshed.paused && refreshed.session.review && store.checkpoint(refreshed, b.groupId))
  store.overwrite(refreshed, backup)
  ok('overwriting drops all previous checkpoints', !refreshed.session && !Object.keys(refreshed.checkpoints).length)
  otherTab.preferences.theme = 'dark'
  ok('stale preference update cannot erase a completed group', store.stale(otherTab) && !store.save(otherTab) &&
    store.load().groups['A1-W-03'].status === 'completed')
  ok('a stale tab cannot reset newer progress', !store.reset(otherTab) && store.load().session.review)
  const write = sandbox.localStorage.setItem
  sandbox.localStorage.setItem = () => { throw Error('QuotaExceededError') }
  current.preferences.theme = 'warm'
  ok('failed write is reported and retains in-memory progress', !store.save(current) && store.load().preferences.theme === 'warm')
  sandbox.localStorage.setItem = write
  ok('retry after a quota error persists changes', store.save(current) && store.load().preferences.theme === 'warm')
  store.reset(current)
  ok('stale tab cannot resurrect progress after clearing', !store.save(current) && !storage.has(store.KEY))
}

console.log('Listen / find-picture rounds')
const listenQs = FI.buildSelectQuestions(wg, pack, { seed: 11, optionCount: 4, hideLabel: true })
ok('listen: one question per word', listenQs.length === 5)
ok('listen: exactly four options', listenQs.every((q) => q.options.length === 4))
ok('listen: every option has an image and both meanings', listenQs.every((q) => q.options.every((o) => o.image && o.zh && o.en) && q.audioText))
ok('listen: NO option exposes the Finnish word', listenQs.every((q) => q.options.every((o) => o.label === undefined)))
ok('listen: exactly one target per question', listenQs.every((q) => q.options.filter((o) => o.id === q.itemId).length === 1))
ok('listen: feedback never prints the word', listenQs.every((q) => Boolean(q.correctMeaning)))
const imageQs = FI.buildSelectQuestions(wg, pack, { seed: 11, optionCount: 4, textOnly: true })
ok('find-image: exactly four options', imageQs.every((q) => q.options.length === 4))
ok('find-image: prompt has zh + en meaning', imageQs.every((q) => q.promptZh && q.promptEn))
ok('find-image: options carry no pictures', imageQs.every((q) => q.options.every((o) => !o.image)))
ok('find-image: options are plain Finnish words', imageQs.every((q) => q.options.every((o) => typeof o.label === 'string')))
ok('find-image: one meaning in the question payload', imageQs.every((q) => q.promptZh && q.promptEn))
ok('find-image: picture reserved for the flip reveal', imageQs.every((q) => q.image))
ok('find-image: correct flip can replay the target word', imageQs.every((q) => q.audioText === q.label))
const narrowQs = FI.buildSelectQuestions(wg, pack, { scopeIds: ['talo'], seed: 11, optionCount: 4, hideLabel: true })
ok('retry keeps a four-option pool even with one target', narrowQs.length === 1 && narrowQs[0].options.length === 4)
ok('option order is deterministic for the same seed',
  JSON.stringify(FI.buildSelectQuestions(wg, pack, { seed: 11, optionCount: 4, textOnly: true })) === JSON.stringify(imageQs))
ok('default option count is four', FI.buildSelectQuestions(wg, pack, { seed: 11 }).every((q) => q.options.length === 4))

console.log('Word matching round')
const pairs = FI.buildMatchPairs(wg, pack, null, 31)
ok('both rows cover all five items', pairs.left.length === 5 && pairs.right.length === 5)
ok('rows contain the same ids', new Set(pairs.left.map((x) => x.id)).size === 5 &&
  pairs.left.every((x) => pairs.right.some((y) => y.id === x.id)))
ok('board is not pre-aligned', pairs.left.some((x, i) => x.id !== pairs.right[i].id))
ok('meaning row shows zh + en', pairs.right.every((x) => x.label.includes('·')))
ok('meaning row keeps raw zh/en for live language switching', pairs.right.every((x) => x.zh && x.en))
ok('match row honours en-only', FI.buildMatchPairs(wg, pack, null, 31, 'en').right.every((x) => !x.label.includes('房屋')))
ok('match pairs are deterministic', JSON.stringify(FI.buildMatchPairs(wg, pack, null, 31)) === JSON.stringify(pairs))

console.log('Dictation round')
const dictQs = FI.buildLetterQuestions(wg, pack, null, 'dictation')
ok('dictation answer is the lemma', dictQs.every((q, i) => q.answer === pack.words.find((w) => w.id === wg.itemIds[i]).lemma))
ok('dictation reveals no letters', dictQs.every((q) => q.reveal.every((x) => !x)))
ok('one underline per letter', dictQs.every((q) => q.letters.length === FI.lettersOf(q.answer).length))
ok('dictation questions carry no hint payload', dictQs.every((q) => q.hints === undefined && q.hintOrder === undefined))
ok('dictation carries images and audio text', dictQs.every((q) => q.image && q.audioText))
const strict = FI.strictAnswer
ok('strict answer folds case/space only', strict('  TALO ') === 'talo')
ok('strict answer keeps ä', strict('LEIPÄ') === 'leipä' && strict('leipa') !== strict('leipä'))
ok('strict answer rejects stray punctuation', strict('talo.') !== 'talo')

console.log('Display preferences & speech')
ok('meaning language options', FI.MEANING_LANGS.join(',') === 'both,zh,en')
ok('formatMeaning: both', FI.formatMeaning('房屋', 'a house', 'both') === '房屋 / a house')
ok('formatMeaning: zh only', FI.formatMeaning('房屋', 'a home', 'zh') === '房屋')
ok('formatMeaning: en only', FI.formatMeaning('房屋', 'a home', 'en') === 'a home')
ok('theme options', FI.THEMES.join(',') === 'light,dark,cool,warm')
ok('theme options include the legacy system value', FI.THEME_OPTIONS.join(',') === 'light,dark,cool,warm,system')
const cleanPrefs = FI.sanitizePrefs({
  meaningLang: 'bogus', theme: 'neon', bgm: 'yes', targetLevel: 'Z9', uiLang: 'fr',
  enabledModes: ['choice', 'spelling'],
})
ok('sanitizePrefs clamps invalid meaning/theme/level/bgm/uiLang',
  cleanPrefs.meaningLang === 'both' && cleanPrefs.theme === 'light' && cleanPrefs.bgm === false &&
  cleanPrefs.targetLevel === 'A1' && cleanPrefs.uiLang === 'zh' && cleanPrefs.bgmTrack === FI.DEFAULT_BGM_TRACK)
ok('sanitizePrefs keeps an explicit system theme', FI.sanitizePrefs({ theme: 'system' }).theme === 'system')
ok('sanitizePrefs keeps the new cool/warm themes',
  FI.sanitizePrefs({ theme: 'cool' }).theme === 'cool' && FI.sanitizePrefs({ theme: 'warm' }).theme === 'warm')
ok('sanitizePrefs defaults to daily welcome and sound on',
  cleanPrefs.autoplay === true && cleanPrefs.splash === 'daily' && cleanPrefs.sfx === true)
ok('sanitizePrefs honours an explicit opt-out',
  FI.sanitizePrefs({ autoplay: false, splash: false, sfx: false }).autoplay === false &&
  FI.sanitizePrefs({ splash: false }).splash === 'off' &&
  FI.sanitizePrefs({ sfx: false }).sfx === false)
ok('sanitizePrefs drops the removed spelling mode', cleanPrefs.enabledModes.join(',') === 'choice')
ok('sanitizePrefs keeps a valid English interface', FI.sanitizePrefs({ uiLang: 'en' }).uiLang === 'en')
ok('store defaults to a Chinese interface', st2.preferences.uiLang === 'zh')
ok('old and unknown splash settings normalize safely',
  FI.sanitizePrefs({ splash: true }).splash === 'daily' && FI.sanitizePrefs({ splash: 'unknown' }).splash === 'daily')
ok('greetings match the local time of day',
  [4, 5, 10, 11, 17, 18, 23].map(h => FI.Study.greeting(h)).join() === 'evening,morning,morning,afternoon,afternoon,evening,evening')
const opening = (splash, extra = {}, navigation = 'navigate') => FI.Study.opening({
  onboarded: true, splashDay: '2026-01-01', preferences: { splash }, ...extra,
}, '2026-01-02', navigation)
ok('first launch and unfinished onboarding are distinct from the short welcome',
  opening('daily', { onboarded: false }) === 'welcome' && opening('off', { onboarded: false }) === 'tour')
ok('default welcome once per local day', opening('daily') === 'return' &&
  opening('daily', { splashDay: '2026-01-02' }) === 'today')
ok('every visit and off are explicit choices', opening('always', { splashDay: '2026-01-02' }) === 'return' &&
  opening('off') === 'today')
ok('refresh and history restore skip all automatic welcomes', FI.SPLASH_MODES.every(splash =>
  ['reload', 'back_forward'].every(type => opening(splash, {}, type) === 'today')))
ok('active sessions resume while paused practice stays on Today', FI.SPLASH_MODES.every(splash =>
  opening(splash, { session: {} }, 'reload') === 'resume' && opening(splash, { session: {}, paused: true }) === 'today'))

console.log('Interface icons')
const iconViews = ['main', 'shell', 'library-reader', 'review-view'].map(name =>
  readFileSync(join(root, 'app', `${name}.js`), 'utf8'))
const requiredIcons = new Set(['today', 'codex', 'articles', 'games', 'me', 'musicOff', 'music', 'stop', 'play',
  ...iconViews.flatMap(src => [...src.matchAll(/FI\.icon\(['"]([\w]+)['"]/g)].map(m => m[1]))])
const missingIcons = [...requiredIcons].filter(name => !FI.ICON_NAMES.includes(name))
ok('all named icons resolve', !missingIcons.length, missingIcons.join(', '))
ok('every icon is an offline decorative SVG with a shape', FI.ICON_NAMES.every(name =>
  /aria-hidden="true"><(?:path|circle|rect) /.test(FI.icon(name))))
ok('pronunciation controls use SVG instead of system emoji in both languages',
  ![...iconViews, JSON.stringify(FI.I18N)].some(src => /[🔊🐢🎧]/u.test(src)))
console.log('Background music tracks')
const tracks = FI.BGM_TRACKS
ok('five gentle tracks are registered', tracks.length === 5)
ok('track ids are unique', new Set(tracks.map((x) => x.id)).size === tracks.length)
ok('default track is one of the five', tracks.some((x) => x.id === FI.DEFAULT_BGM_TRACK))
ok('the track picker covers every track in order', FI.BGM_TRACK_IDS.join(',') === tracks.map((x) => x.id).join(','))
ok('every track has a valid recipe', tracks.every((x) =>
  Number.isFinite(x.bpm) && x.bpm >= 40 && x.bpm <= 80 && Number.isFinite(x.key) &&
  Array.isArray(x.chords) && x.chords.length === 4 && x.chords.every((c) => c.length === 4) &&
  Array.isArray(x.pattern) && x.pattern.length === 8 &&
  ['piano', 'bell', 'kalimba'].includes(x.timbre) &&
  ['piano', 'bell', 'kalimba', 'flute'].includes(x.leadTimbre ?? x.timbre) &&
  x.lead >= 0 && x.lead <= 1 && x.ring > 0 && x.gain > 0 && x.pad > 0 &&
  x.master > 0 && x.master <= 0.8 && x.cutoff > 0 &&
  x.reverb >= 0 && x.reverb <= 1 && x.pan >= 0 && x.pan <= 1))
ok('every chord tone is a whole semitone near the key', tracks.every((x) =>
  x.chords.flat().every((n) => Number.isInteger(n) && n >= -12 && n <= 14)))
ok('every arpeggio step points at a chord tone', tracks.every((x) =>
  x.pattern.every((v) => v === null || (Number.isInteger(v) && v >= 0 && v < 4))))
ok('all tracks are slow (no busy rhythm)', tracks.every((x) => x.bpm <= 70))
ok('recipes are genuinely different', new Set(tracks.map((x) => x.timbre)).size >= 3 &&
  new Set(tracks.map((x) => x.pattern.join('|'))).size === 5 &&
  new Set(tracks.map((x) => x.cutoff)).size >= 4)
ok('unknown track falls back to the default', FI.bgmTrack('nope').id === FI.DEFAULT_BGM_TRACK)
ok('sanitizePrefs rejects an unknown track', FI.sanitizePrefs({ bgmTrack: 'nope' }).bgmTrack === FI.DEFAULT_BGM_TRACK)
ok('sanitizePrefs keeps a valid track', FI.sanitizePrefs({ bgmTrack: 'snow' }).bgmTrack === 'snow')
ok('Chinese track names and descriptions', FI.bgmName('snow', 'zh') === '落雪' && FI.bgmDesc('mist', 'zh').includes('钢琴'))
ok('English track names and descriptions', FI.bgmName('mist', 'en') === 'Morning Mist' &&
  FI.bgmDesc('lake', 'en').includes('kalimba'))
ok('every track has an English name + description', tracks.every((x) =>
  FI.bgmName(x.id, 'en') !== x.name && FI.bgmDesc(x.id, 'en') !== x.desc))
ok('store defaults to the quietest track', st2.preferences.bgmTrack === FI.DEFAULT_BGM_TRACK)
const musicState = FI.Store.load()
musicState.preferences.bgmTrack = 'aurora'
const musicFile = (await FI.Store.buildExport(musicState)).file
ok('chosen track travels in the exported progress file', musicFile.data.preferences.bgmTrack === 'aurora')
const importedMusicState = FI.Store.overwrite(FI.Store.load(), musicFile)
ok('imported track survives sanitization', importedMusicState.preferences.bgmTrack === 'aurora')

console.log('Interface language')
ok('two interface languages', (FI.UI_LANGS ?? []).join(',') === 'zh,en')
const zhKeys = Object.keys(FI.I18N.zh), enKeys = Object.keys(FI.I18N.en)
ok('zh/en dictionaries have identical keys', zhKeys.length === enKeys.length &&
  zhKeys.every((k) => k in FI.I18N.en), `zh=${zhKeys.length} en=${enKeys.length}`)
ok('tr resolves both languages', FI.tr('zh', 'toast.retry', { n: 2, mode: '选词模式' }) === '重练 2 项 · 选词模式' &&
  FI.tr('en', 'toast.retry', { n: 2, mode: 'Word choice' }) === 'Retry · 2 · Word choice')
ok('trHtml escapes interpolated values', FI.trHtml('en', 'import.source', { file: '<x>&', date: 'd' }) ===
  'Source: &lt;x&gt;&amp; · exported d')
ok('tr falls back to zh for an unknown key', FI.tr('en', 'no.such.key') === 'no.such.key')
ok('mode labels are localised', FI.modeLabel('choice') === '选词模式' && FI.modeLabel('choice', 'en') === 'Word choice')
ok('mode short names are localised', FI.modeShort('listen') === '听选' && FI.modeShort('listen', 'en') === 'Listen')
ok('mode descriptions are localised', FI.modeDesc('match', 'en').includes('shuffled'))
ok('group titles have an English variant', FI.groupTitle(g('A1-W-01'), 'en') === 'Places & objects' &&
  FI.groupTitle(g('A1-W-01'), 'zh') === '生活场所与物件')
ok('imported groups have topic-derived bilingual titles', (() => {
  const imported = groups.groups.filter((x) => x.kind === 'word' && x.index > 3)
  return imported.length > 0 && imported.every((x) => Boolean(x.titleEn) &&
    FI.groupTitle(x, 'en') !== FI.groupTitle(x, 'zh'))
})())
ok('auto-derived declension labels are localised', FI.declText('indeclinable', 'zh') === '不变化词' &&
  FI.declText('paradigm pending', 'en') === 'Paradigm pending' &&
  FI.declText('Kotus 48 型（-e 词干）', 'en') === 'Kotus 48 type (-e stem)')
ok('unknown group title falls back to generic English', FI.groupTitle({ id: 'Z9-W-99', level: 'Z9', kind: 'word', index: 9, title: '?' }, 'en') === 'Z9 Words · 9')
ok('part-of-speech labels are localised', FI.posText({ posZh: '名词', pos: 'noun' }, 'en') === 'Noun' &&
  FI.posText({ posZh: '名词', pos: 'noun' }, 'zh') === '名词')
ok('case names are localised', FI.caseName('ine', 'zh') === '内格' && FI.caseName('ine', 'en') === 'Inessive')
ok('case table keeps the Finnish term in English', FI.caseText({ case: 'nom', label: '主格 nominatiivi' }, 'en') === 'Nominative · nominatiivi')
ok('declension class suffix is translated', FI.declText('valo 型', 'en') === 'valo type')
ok('import errors carry a localisable key', FI.Store.parseImport('{broken').errorKey === 'import.err.notJson' &&
  FI.Store.parseImport('{}').errorKey === 'import.err.format')
ok('speech rates are clearly distinct', FI.SPEECH_RATE.slow <= FI.SPEECH_RATE.normal / 2)
ok('syllabify talo → ta/lo', FI.syllabify('talo').join('-') === 'ta-lo')
ok('syllabify kauppa → kau/ppa', FI.syllabify('kauppa').join('-') === 'kau-ppa')
ok('syllabify kirja → ki/rja', FI.syllabify('kirja').join('-') === 'ki-rja')
ok('syllabify is case-stable', FI.syllabify('talo').join('-') === FI.syllabify('Talo').join('-'))

console.log('Audio assets')
// The fixtures strip and restore clips on the group under test, so this block
// stays green no matter how much audio has been generated. Clips are produced
// level by level, so asserting on the pack as shipped would break every time
// another batch lands.
const audioGroup = g('A1-W-01')
const groupWords = pack.words.filter((w) => audioGroup.itemIds.includes(w.id))
const savedAudio = new Map(groupWords.map((w) => [w.id, w.audio]))
for (const w of groupWords) delete w.audio

ok('itemAudio: a word without a clip resolves to null', FI.itemAudio(groupWords[0]) === null)
ok('itemAudio: declared clip resolves to its path', FI.itemAudio({ audio: { path: 'assets/audio/talo.mp3' } }) === 'assets/audio/talo.mp3')
ok('itemAudio: malformed audio object is ignored', FI.itemAudio({ audio: {} }) === null)
const noClipQs = FI.buildSelectQuestions(audioGroup, pack, { seed: 7, optionCount: 4, hideLabel: true })
ok('questions: audioFile null when no clip exists', noClipQs.every((q) => q.audioFile === null))
const talo = pack.words.find((w) => w.id === 'talo')
talo.audio = { path: 'assets/audio/talo.mp3', source: 'tts', license: 'own', durationSec: 1.2, reviewStatus: 'human-verified' }
const clipQs = FI.buildSelectQuestions(audioGroup, pack, { seed: 7, optionCount: 4, hideLabel: true })
const clipLetterQs = FI.buildLetterQuestions(audioGroup, pack, audioGroup.itemIds, 'dictation')
ok('questions: listen carries the clip path', clipQs.find((q) => q.itemId === 'talo')?.audioFile === 'assets/audio/talo.mp3')
ok('questions: dictation carries the clip path', clipLetterQs.find((q) => q.itemId === 'talo')?.audioFile === 'assets/audio/talo.mp3')
ok('questions: other items stay on the TTS fallback', clipQs.filter((q) => q.itemId !== 'talo').every((q) => q.audioFile === null))

for (const w of groupWords) {
  const restored = savedAudio.get(w.id)
  if (restored) w.audio = restored
  else delete w.audio
}

console.log('Generic round recording')
const st3 = FI.Store.load()
const roundSession = {
  groupId: 'A1-W-01', itemIds: wg.itemIds, scopeIds: ['talo'], attempt: 2, retryCount: 1,
  results: { choice: { percent: 80 }, dictation: { percent: 60 } },
}
const rr = FI.Store.recordRound(st3, roundSession, {
  mode: 'dictation', total: 1, correct: 0, wrongIds: ['talo'], percent: 0, fullRound: false,
})
ok('dictation round returns zero score', rr.percent === 0)
ok('dictation wrong word enters mistake book', st3.mistakes['talo']?.count === 1)
ok('round event uses the mode name', st3.eventLog.at(-1).type === 'dictation_round')
ok('narrow retry does not lower best score', st3.groups['A1-W-01'].bestScore === 0)
FI.Store.recordComplete(st3, roundSession)
ok('completion event carries per-mode scores', st3.eventLog.at(-1).payload.modes.choice === 80 && st3.eventLog.at(-1).payload.modes.dictation === 60)

console.log('Review games')
ok('five review games registered', FI.GAMES.join(',') === 'memory,soundPic,sentencePuzzle,paradigm,flashcard')
const learning = FI.Store.load()
FI.Study.setStart(learning, 'B1', 'B1-W-01')
learning.groups['A1-W-02'] = { status: 'in-progress' }
learning.mistakes.vesi = { count: 9 }
learning.reviews.kahvi = { relearning: true }
const emptyPack = FI.learnedPack(learning, pack)
const modes = FI.GAMES.flatMap(game => (FI.gameVariants(game).length ? FI.gameVariants(game) : [null])
  .map(variant => ({ game, variant })))
ok('no game unlocks on an assumed, paused or never completed group',
  modes.every(({ game, variant }) => FI.gameSize(FI.buildGame(game, { pack: emptyPack, level: 'A1', seed: 42, variant })) === 0))
learning.groups['A1-W-01'] = { status: 'completed' }
learning.groups['A2-S-01'] = { status: 'completed' }
learning.groups['A1-W-03'] = { status: 'completed' }
const learned = FI.learnedPack(learning, pack)
const learnedOpts = { level: 'A1', pack: learned, seed: 42 }
ok('games only receive completed course items',
  learned.words.length === 10 && learned.sentences.length === 5 && !learned.words.some(w => w.id === 'vesi'))
ok('no cross-level fallback for grammar, sentence or picture games',
  modes.every(({ game, variant }) => FI.gameSize(FI.buildGame(game, { ...learnedOpts, level: 'B1', variant })) === 0) &&
  !FI.gameSize(FI.buildSentencePuzzleGame(learnedOpts)))
ok('sound prompts and every distractor stay inside the completed word groups',
  FI.buildSoundPicGame(learnedOpts).questions.every(q =>
    [q.itemId, ...q.options.map(o => o.id)].every(id => learned.words.some(w => w.id === id))))
const shortPack = { words: learned.words.slice(0, 2), sentences: [{ id: 's1', cefr: 'A1', fiText: 'Minä olen tässä.' }] }
const shortOpts = { ...learnedOpts, pack: shortPack }
ok('short games keep eligible pairs and cards, but do not invent extra picture options',
  FI.gameSize(FI.buildMemoryGame(shortOpts)) === 2 && FI.gameSize(FI.buildFlashcards(shortOpts)) === 2 &&
  FI.gameSize(FI.buildSoundPicGame(shortOpts)) === 0 && FI.gameSize(FI.buildParadigmGame({ ...shortOpts, variant: 'verb' })) === 0)
ok('one matching sentence is enough and the puzzle never starts solved',
  Array.from({ length: 50 }, (_, seed) => FI.buildSentencePuzzleGame({ ...shortOpts, seed }).questions)
    .every(q => q.length === 1 && q[0].chunks.map(c => c.text).join(' ') !== q[0].text))
ok('a single memory pair cannot give away a free win',
  FI.gameSize(FI.buildMemoryGame({ ...shortOpts, pack: { words: learned.words.slice(0, 1) } })) === 0)
learning.mistakes.talo = { count: 2 }
learning.mistakes.kauppa = { count: 4 }
const focusIds = FI.weakWords(learning, learned).map(w => w.id)
ok('weak words are ranked by unresolved mistakes, ignoring unseen words and old game records',
  focusIds.join() === 'kauppa,talo')
const drill = FI.buildGame('weak', { ...learnedOpts, mistakeIds: [...focusIds, 'vesi', 'kauppa'] })
ok('targeted spelling never pads a set or repeats a word',
  drill.questions.map(q => q.itemId).join() === 'kauppa,talo' &&
  drill.questions.every(q => q.chunks.slice().sort((a,b) => a.at - b.at).map(c => c.text).join('') === q.text))
const beforeDrill = JSON.stringify(learning.groups)
FI.Store.recordGame(learning, 'weak', null, {
  total: 2, correct: 1, percent: 50, wrongIds: ['kauppa'], correctIds: ['talo'],
})
ok('a finished drill schedules successes and keeps missed words for another pass',
  !learning.mistakes.talo && learning.reviews.talo.intervalDays === 1 && learning.mistakes.kauppa.count === 5 &&
  FI.weakWords(learning, learned).map(w => w.id).join() === 'kauppa')
ok('games contribute to study days without creating groups or daily goal credit',
  FI.Streak.streakStats(learning).current === 1 && JSON.stringify(learning.groups) === beforeDrill &&
  FI.Store.todayGroups(learning).length === 0)
const lastWeek = FI.Store.load()
const atLocal = (d, hour = 12) => new Date(2026, 11, d, hour, 1).toISOString()
const addLog = (type, date, payload = {}) => lastWeek.eventLog.push({ type, payload, createdAt: date })
lastWeek.library.read.intro = atLocal(13)
addLog('group_completed', atLocal(10, 0), { groupId: 'A1-W-01' })
addLog('group_completed', atLocal(10), { groupId: 'A1-W-01' })
addLog('group_completed', atLocal(16), { groupId: 'A1-W-01' })
addLog('game_round', atLocal(16))
addLog('match_round', atLocal(16))
addLog('review_scheduled', atLocal(16), { ids: ['talo', 'katu', 'talo'] })
addLog('game_round', atLocal(9, 23))
addLog('game_round', atLocal(17, 0))
addLog('game_round', 'invalid')
const week = FI.Study.weekReport(lastWeek, '2026-12-16')
ok('report uses the last seven local calendar dates, compares the previous seven and excludes future events',
  week.week.length === 7 && week.week[0].day === '2026-12-10' && week.week.at(-1).day === '2026-12-16' &&
  week.days === 3 && week.change === 2 && week.games === 1 && week.read === 1)
ok('report deduplicates finished groups and scheduled cards, with separate daily drill-downs',
  week.groups === 1 && week.reviews === 2 && week.rounds === 2 &&
  week.week[0].groups === 1 && week.week.at(-1).groups === 1 && week.week.at(-1).rounds === 2)
ok('new learner report is empty', FI.Study.weekReport(FI.Store.load()).days === 0)
const gameOpts = { level: 'A1', seed: 12345, pack }
for (const game of FI.GAMES) {
  const variant = FI.gameVariants(game)[0] ?? null
  const data = FI.buildGame(game, { ...gameOpts, variant })
  const again = FI.buildGame(game, { ...gameOpts, variant })
  ok(`${game}: five rounds`, game === 'memory' ? data.cards.length === 10
    : game === 'flashcard' ? data.cards.length === 5
      : data.questions.length === 5)
  ok(`${game}: deterministic for a seed`, JSON.stringify(data) === JSON.stringify(again))
}
const memGame = FI.buildMemoryGame({ ...gameOpts, variant: 'pic' })
const memIds = memGame.cards.map((c) => c.id)
ok('memory: five ids, two cards each', new Set(memIds).size === 5 && memIds.length === 10)
ok('memory: word and picture sides are balanced',
  memGame.cards.filter((c) => c.side === 'word').length === 5 &&
  memGame.cards.filter((c) => c.side === 'picture').length === 5)
ok('memory: picture variant carries a real WebP path',
  memGame.cards.filter((c) => c.side === 'picture').every((c) => c.image?.path?.endsWith('.webp')))
const memMean = FI.buildMemoryGame({ ...gameOpts, variant: 'meaning' })
ok('memory: meaning variant carries zh + en',
  memMean.cards.filter((c) => c.side === 'meaning').every((c) => c.zh && c.en))
const soundGame = FI.buildSoundPicGame(gameOpts)
ok('soundPic: balanced positions', varied(soundGame.questions,idSlot))
ok('soundPic: exactly four options per question', soundGame.questions.every((q) => q.options.length === 4))
ok('soundPic: one correct item and no duplicate options', soundGame.questions.every((q) =>
  q.options.filter((o) => o.id === q.itemId).length === 1 &&
  new Set(q.options.map((o) => o.id)).size === 4))
ok('soundPic: every option has a picture', soundGame.questions.every((q) =>
  q.options.every((o) => o.image?.path?.endsWith('.webp'))))
const puzzleGame = FI.buildSentencePuzzleGame(gameOpts)
ok('sentencePuzzle: chunks rebuild the original sentence', puzzleGame.questions.every((q) =>
  q.chunks.slice().sort((a, b) => a.at - b.at).map((c) => c.text).join(' ') === q.text))
ok('sentencePuzzle: chunks are shuffled', puzzleGame.questions.some((q) =>
  q.chunks.map((c) => c.at).join(',') !== q.chunks.map((_, i) => i).join(',')))
ok('sentencePuzzle: curated sentences carry zh + en', puzzleGame.questions.every((q) => q.zh && q.en))
for (const variant of ['case', 'verb']) {
  const para = FI.buildParadigmGame({ ...gameOpts, variant })
  ok(`paradigm/${variant}: balanced positions`, varied(para.questions,q => q.options.findIndex(o => o.correct)))
  ok(`paradigm/${variant}: four options, one correct`, para.questions.every((q) =>
    q.options.length === 4 && q.options.filter((o) => o.correct).length === 1 &&
    new Set(q.options.map((o) => o.text.toLowerCase())).size === 4))
  ok(`paradigm/${variant}: prompt is localised`, para.questions.every((q) => q.prompt.zh && q.prompt.en))
}
ok('paradigm: every seed yields four distinct options',
  Array.from({ length: 40 }, (_, i) => i * 7919).every((seed) =>
    ['case', 'verb'].every((variant) =>
      FI.buildParadigmGame({ ...gameOpts, seed, variant }).questions.every((q) =>
        q.options.length === 4 && q.options.filter((o) => o.correct).length === 1 &&
        new Set(q.options.map((o) => o.text.toLowerCase())).size === 4))),
  JSON.stringify(Array.from({ length: 40 }, (_, i) => i * 7919).flatMap((seed) =>
    ['case', 'verb'].flatMap((variant) =>
      FI.buildParadigmGame({ ...gameOpts, seed, variant }).questions
        .filter((q) => q.options.length !== 4 || new Set(q.options.map((o) => o.text.toLowerCase())).size !== 4)
        .map((q) => ({ seed, variant, itemId: q.itemId, options: q.options.map((o) => o.text) }))))).slice(0, 200))
for (const variant of ['word', 'sentence']) {
  const deck = FI.buildFlashcards({ ...gameOpts, variant })
  ok(`flashcard/${variant}: five unique self-rated cards`,
    deck.cards.length === 5 && new Set(deck.cards.map((c) => c.itemId)).size === 5)
  ok(`flashcard/${variant}: no multiple-choice options`, deck.cards.every((c) => !c.options))
  ok(`flashcard/${variant}: both glosses present`, deck.cards.every((c) => c.meaning.zh && c.meaning.en))
}
const wordDeck = FI.buildFlashcards({ ...gameOpts, variant: 'word' })
ok('flashcard/word: image and example ship with the card',
  wordDeck.cards.every((c) => c.kind === 'word' && (c.image?.status === 'pending'
    ? c.image.motif && FI.motifSVG(c.image.motif, c.itemId).includes('<svg')
    : c.image?.path?.endsWith('.webp')) && c.example?.fi))
const sentenceDeck = FI.buildFlashcards({ ...gameOpts, variant: 'sentence' })
ok('flashcard/sentence: the back holds the Finnish sentence',
  sentenceDeck.cards.every((c) => c.kind === 'sentence' && c.label && c.audioText === c.label))
const priorityId = wordDeck.cards.at(-1).itemId
const seededDeck = FI.buildFlashcards({ ...gameOpts, variant: 'word', mistakeIds: [priorityId] })
ok('flashcard: mistake-book ids are prioritised', seededDeck.cards[0].itemId === priorityId)
ok('games: bilingual names resolve',
  FI.gameName('memory', 'en') === 'Memory match' && FI.gameName('memory', 'zh') === '记忆翻牌' &&
  FI.gameName('flashcard', 'en') === 'Flashcards' && FI.gameName('flashcard', 'zh') === '单词卡')
for (const lang of ['zh', 'en']) {
  ok(`flashcard copy is complete in ${lang}`,
    ['game.flashcard.hint', 'game.flashcard.flip', 'game.flashcard.known',
      'game.flashcard.again', 'game.flashcard.result', 'game.flashcard.hub']
      .every((key) => typeof FI.I18N[lang][key] === 'string' && FI.I18N[lang][key].length > 0))
}

const gameState = FI.Store.load()
const gameBest = FI.Store.recordGame(gameState, 'memory', 'pic', {
  total: 5, correct: 4, percent: 80, wrongIds: ['talo'],
})
ok('game record stores the best score', gameBest.best === 80 && gameState.games['memory:pic'].plays === 1)
FI.Store.recordGame(gameState, 'memory', 'pic', { total: 5, correct: 2, percent: 40, wrongIds: [] })
ok('a weaker game round never lowers the best',
  gameState.games['memory:pic'].best === 80 && gameState.games['memory:pic'].plays === 2)
ok('game mistakes enter the shared mistake book', gameState.mistakes['talo']?.groupId === 'memory:pic')
ok('game round emits a game_round event',
  gameState.eventLog.at(-1).type === 'game_round' && gameState.eventLog.at(-1).payload.game === 'memory')
const flashRec = FI.Store.recordGame(gameState, 'flashcard', 'word', {
  total: 5, correct: 3, percent: 60, wrongIds: ['koti'], reviewed: 5,
})
ok('flashcard record counts reviewed cards', flashRec.reviewed === 5 &&
  gameState.games['flashcard:word'].reviewed === 5 && gameState.mistakes['koti']?.groupId === 'flashcard:word')
FI.Store.recordGame(gameState, 'flashcard', 'word', { total: 5, correct: 5, percent: 100, wrongIds: [], reviewed: 5 })
ok('reviewed card counts accumulate across rounds', gameState.games['flashcard:word'].reviewed === 10 &&
  gameState.games['flashcard:word'].best === 100)
const gameExport = await FI.Store.buildExport(gameState)
ok('game scores travel with the portable file', gameExport.file.data.games['memory:pic'].best === 80)
const gameFresh = FI.Store.reset()
FI.Store.merge(gameFresh, gameExport.file)
ok('progress merge keeps game scores', gameFresh.games['memory:pic']?.best === 80)
FI.Store.overwrite(gameFresh, gameExport.file)
ok('progress overwrite keeps game scores', gameFresh.games['memory:pic']?.best === 80)

/* ── mistake-book review loop ──────────────────────────────── */
const reviewState = FI.Store.load()
reviewState.mistakes = {
  talo: { count: 2, lastWrongAt: null, groupId: 'A1-W-01' },
  koti: { count: 2, lastWrongAt: null, groupId: 'memory:pic' },
}
const reviewSession = {
  groupId: 'MISTAKE-REVIEW', kind: 'word', review: true,
  itemIds: ['talo', 'koti'], attempt: 1, results: {},
}
FI.Store.recordRound(reviewState, reviewSession, {
  mode: 'choice', total: 2, correct: 1, wrongIds: ['koti'], percent: 50, fullRound: true,
})
ok('review round writes no group progress', !reviewState.groups['MISTAKE-REVIEW'])
ok('review wrong answers still increment the shared book',
  reviewState.mistakes.koti.count === 3 && reviewState.mistakes.talo.count === 2)
FI.Store.recordComplete(reviewState, reviewSession)
ok('review completion writes no group status', !reviewState.groups['MISTAKE-REVIEW'])
const removed = FI.Store.resolveMistakes(reviewState, ['talo', 'koti'], 'review')
ok('mastered entries leave the book',
  removed.length === 2 && !reviewState.mistakes.talo && !reviewState.mistakes.koti)
ok('mastery emits a mistake_resolved event',
  reviewState.eventLog.some((e) => e.type === 'mistake_resolved' && e.payload.ids.join(',') === 'talo,koti'))
ok('mastery schedules the next spaced review',
  reviewState.reviews.talo.intervalDays === 1 && reviewState.reviews.koti.intervalDays === 1 &&
  reviewState.eventLog.at(-1).type === 'review_scheduled')
const spacedState = FI.Store.load()
FI.Store.recordComplete(spacedState, {
  review: false, groupId: 'A1-W-01', itemIds: ['talo', 'koti'],
  results: {}, choicePercent: 100, clozePercent: 100, lastWrongIds: [],
})
ok('a completed group seeds a one-day spaced review',
  spacedState.reviews.talo?.intervalDays === 1 && spacedState.reviews.koti?.repetitions === 0)
ok('spaced cards stay hidden until their due date', FI.Store.reviewQueueIds(spacedState).length === 0)
const dueAt = spacedState.reviews.talo.dueAt
ok('due review cards join the focused review queue',
  FI.Store.reviewQueueIds(spacedState, dueAt).length === 2 && FI.Store.dueReviewIds(spacedState, dueAt).length === 2)
FI.Store.resolveMistakes(spacedState, ['talo', 'koti'], 'review')
ok('a successful scheduled review advances to three days',
  spacedState.reviews.talo.repetitions === 1 && spacedState.reviews.talo.intervalDays === 3)
const spacedExport = await FI.Store.buildExport(spacedState)
const spacedParsed = FI.Store.parseImport(JSON.stringify(spacedExport.file))
ok('spaced review schedules travel in progress exports',
  spacedParsed.ok && spacedParsed.file.data.reviews.talo.intervalDays === 3)
const syncState = FI.Store.load()
syncState.mistakes.talo = { count: 1, lastWrongAt: '2020-01-01T00:00:00.000Z', groupId: 'old-device' }
FI.Store.merge(syncState, spacedExport.file)
ok('merge keeps the newer successful review over an older mistake',
  !syncState.mistakes.talo && syncState.reviews.talo.intervalDays === 3)
const missState = FI.Store.load()
FI.Store.recordComplete(missState, {
  review: false, groupId: 'A1-W-01', itemIds: ['talo'],
  results: {}, choicePercent: 100, clozePercent: 100, lastWrongIds: [],
})
FI.Store.recordRound(missState, { groupId: 'MISTAKE-REVIEW' }, {
  mode: 'choice', total: 1, correct: 0, wrongIds: ['talo'], percent: 0, fullRound: true,
})
ok('a missed scheduled card becomes immediately due',
  missState.reviews.talo.relearning === true && FI.Store.dueReviewIds(missState).includes('talo'))
FI.Store.resolveMistakes(missState, ['talo'], 'review')
ok('a relearned card returns to the one-day interval',
  missState.reviews.talo.intervalDays === 1 && missState.reviews.talo.relearning === false)
const oldExport = { ...spacedExport.file, data: { ...spacedExport.file.data } }
delete oldExport.data.reviews
delete oldExport.checksum
ok('older progress exports without review schedules still import', FI.Store.parseImport(JSON.stringify(oldExport)).ok)
const clearState = FI.Store.load()
clearState.mistakes = { talo: { count: 1 }, koti: { count: 1 } }
clearState.reviews = {
  talo: { repetitions: 1, intervalDays: 3, dueAt: new Date().toISOString(), lastReviewedAt: new Date().toISOString() },
  koti: { repetitions: 1, intervalDays: 3, dueAt: new Date(Date.now() + 5 * 86400000).toISOString(), lastReviewedAt: new Date().toISOString() },
}
FI.Store.clearMistakes(clearState)
ok('clear empties the book and logs the removal',
  Object.keys(clearState.mistakes).length === 0 &&
  !clearState.reviews.talo && clearState.reviews.koti?.intervalDays === 3 &&
  clearState.eventLog.at(-1).type === 'mistake_cleared')

console.log('Journey, achievement history and calendar')
{
  const state = FI.Store.reset()
  const travel = () => FI.Progress.journey(state)
  const day = n => FI.Streak.localDay(new Date(2024, 0, n, 12))
  const all = FI.Progress.badges(state)
  const legacyIds = ['start','stars','groups30','groups100','words','words100','words300','words500','week','days14','days60','days180','read','read10','read20','saved10','firstDue','weekRecall','longRecall','month','play','variety','perfect','drill']
  ok('retain all legacy badges, add distinct stages and bilingual names',
    legacyIds.every(id => all.some(b => b.id === id)) && new Set(all.map(b => b.id)).size === all.length &&
    FI.Progress.categories.every(c => all.some(b => b.category === c)) &&
    all.every(b => FI.ICON_NAMES.includes(b.icon) && ['en','zh'].every(lang =>
      (b.label ? ['badge.series.' + b.label, b.step ? 'course.' + b.step : 'badge.stage.' + b.label] : ['badge.' + b.id, 'badge.' + b.id + '.goal'])
        .every(key => FI.tr(lang,key) && FI.tr(lang,key) !== key))))
  ok('series group old stages without losing their IDs',
    FI.Progress.series(all).flatMap(b => b.stages).length === all.length &&
    FI.Progress.series(all).find(b => b.id === 'words').stages.some(s => s.id === 'words300'))
  const rankState = FI.Store.reset()
  const ranks = FI.Progress.ranks
  let boundary = true
  for (const g of groups.groups.filter(g => !FI.isSampleLevel(g.level))) {
    rankState.groups[g.id] = { stars: {} }
    for (const mode of FI.SLIM_MODES.filter(m => FI.MODE_META[m][g.kind])) {
      rankState.groups[g.id].stars[mode] = 3
      const level = FI.Progress.growth(rankState)
      boundary &&= level.current.min <= level.stars && (!level.next || level.next.min > level.stars)
    }
  }
  ok('all twelve ranks reachable on slim route without sample or reading content',
    boundary && ranks.length === 12 && FI.Progress.growth(rankState).current.level === 12 && FI.Progress.growth(state).current.level === 1)
  state.streak.longest = 6
  ok('an interrupted streak does not imply that tomorrow earns a weekly badge',
    FI.Progress.badges(state).find(b => b.id === 'week').value === 0)
  ok('new learners start in Helsinki without gifted scores', travel().current.name === 'Helsinki' &&
    travel().remaining === 3 && travel().percent === 0 && !FI.themeOptions(state).includes('aurora'))
  ok('original arrival dates survive expansion', FI.Progress.stops.length === 36 &&
    FI.Progress.stops.filter(s => [0,3,10,30,60,100].includes(s.day)).map(s => s.name).join() === 'Helsinki,Porvoo,Tampere,Oulu,Rovaniemi,Inari')
  for (const stop of FI.Progress.stops.slice(1)) {
    state.streak.days = Array.from({ length: stop.day - 1 }, (_, i) => day(i + 1))
    ok(stop.name + ' is locked one day early', travel().next === stop && travel().remaining === 1)
    FI.Streak.markStudyDay(state, day(stop.day))
    FI.Streak.markStudyDay(state, day(stop.day))
    ok(stop.name + ' unlocks exactly once on its threshold',
      travel().current === stop && travel().total === stop.day && travel().percent === (travel().next ? 0 : 100))
  }
  state.streak.days = Array.from({length:99}, (_,i) => day(i+1))
  ok('Aurora stays locked before Inari', !FI.themeOptions(state).includes('aurora'))
  state.streak.days.push(day(100))
  for (const lang of ['zh','en']) {
    const view = FI.journeyView({uiLang:()=>lang, th:(key,args)=>FI.trHtml(lang,key,args), header:()=>''})
    const trip = travel()
    const book = view.passport(trip, trip.current, 'passport')
    ok(lang + ' passport lists all destinations and keeps the first 18 available',
      (book.match(/data-modal="trip-visit"/g)||[]).length === 36 &&
      (book.match(/ disabled/g)||[]).length === 18 && book.includes(day(100)) && book.includes(day(3)))
    const snapshot = JSON.stringify(state)
    for (const stop of FI.Progress.stops) {
      const simulation = FI.Store.reset()
      simulation.streak.days = Array.from({length:stop.day}, (_,i)=>day(i+1))
      const reached = FI.Progress.journey(simulation)
      const page = view.passport(reached)
      const html = view.hero(reached) + page + view.arrival(stop)
      ok(lang + ' route and language content at ' + stop.name,
        html.includes(stop.greeting) && !/undefined|NaN|journey\.|\{\{/.test(html) &&
        (page.match(/data-modal="trip-visit"/g)||[]).length === 6 &&
        (page.match(/data-modal="trip-listen"/g)||[]).length === 9 &&
        (page.match(/data-correct="true"/g)||[]).length === 3 &&
        page.includes('trip-theme') === (stop.day >= 100))
    }
    const final = FI.Store.reset()
    final.streak.days = Array.from({length:730},(_,i)=>day(i+1))
    const end = FI.Progress.journey(final)
    const albums = [365,730].map(n => view.album(end,n))
    ok(lang + ' albums freeze at the correct milestone without private account data',
      albums.every((doc,i)=>(doc.match(/<article>/g)||[]).length === [30,36][i] &&
        !/<script|anonId|undefined|NaN|journey\./.test(doc)) &&
        !albums[0].includes(day(366)) && albums[1].includes(day(730)))
    ok('all 36 illustrations differ independently of gradient IDs',
      new Set(FI.Progress.stops.map(s=>view.landscape(s,'test'))).size === 36)
    ok('chapter rewards keep late themes gated', !FI.themeOptions(state).includes('coast') &&
      ['coast','ruska','aurora'].every(id=>FI.themeOptions(final).includes(id)) &&
      view.passport(end).includes('trip-album'))
    view.passport(trip, FI.Progress.stops[0])
    ok('revisiting a destination is read-only', snapshot === JSON.stringify(state))
  }
  ok('Aurora is available after 100 days, without forcing a theme change',
    FI.themeOptions(state).includes('aurora') && state.preferences.theme === 'light' &&
    FI.sanitizePrefs({ theme: 'aurora' }).theme === 'aurora')
  state.streak.days = Array.from({ length: 415 }, (_, i) => day(i + 1))
  state.streak.days.push(day(1), '2026-02-31')
  const long = travel()
  ok('study days retain early dates across years and ignore invalid or duplicate dates',
    long.total === 415 && long.days[2] === day(3) && long.days[99] === day(100))
  const old = FI.Progress.award(state)
  ok('backfilled achievements are undated and never celebrated twice',
    old.some(b => b.id === 'week') && state.badgeDates.week === true && !FI.Progress.award(state, day(415)).length)
  const ids = pack.words.slice(0, 20).map(w => w.id)
  state.recall[7] = Object.fromEntries(ids.map((id,i) => [id,[100,i<10]]))
  state.recall[14] = Object.fromEntries(ids.map(id => [id,[120,true]]))
  state.library.saved = Object.fromEntries(ids.map(id => ['lib:' + id, null]))
  state.games[FI.gameKey('weak')] = { plays: 10 }
  const awards = FI.Progress.award(state, day(415)).map(b => b.id)
  ok('real progress unlocks review, reading and drill badges',
    ['firstDue','weekRecall','longRecall','saved10','drill'].every(id=>awards.includes(id)))
  state.library.saved = {}
  state.recall[7][ids[0]] = [101, false]
  const snapshot = await FI.Store.buildExport(state)
  const parsed = FI.Store.parseImport(snapshot.text)
  const copy = FI.Store.overwrite(FI.Store.reset(), parsed.file)
  ok('removals, misses and backup restoration preserve first award dates',
    ['weekRecall','saved10'].every(id => FI.Progress.badges(copy).some(b => b.id===id && b.earned && b.date===day(415))))
  copy.badgeDates.saved10 = day(414)
  FI.Store.merge(copy, parsed.file)
  ok('merging preserves the earliest known award and days', copy.badgeDates.saved10 === day(414) && FI.Progress.journey(copy).total === 415)
  parsed.file.data.badgeDates.week = '<bad>'
  ok('invalid imported award dates are rejected', !FI.Store.parseImport(JSON.stringify(parsed.file)).ok)
  delete parsed.file.data.badgeDates
  const older = FI.Store.overwrite(copy,parsed.file)
  ok('pre-journey backups compute only the achievements evidenced in them',
    !FI.Progress.badges(older).some(b => b.id==='saved10' && b.earned) && FI.Progress.journey(older).current.name==='Kuusamo')
}

console.log('Learning badges and memory by scheduled interval')
{
  const state = FI.Store.reset()
  const badge = id => FI.Progress.badges(state).find(b => b.id === id)
  FI.Study.setStart(state, 'B1', 'B1-W-01')
  ok('assumed and untouched groups never award badges', FI.Progress.badges(state).every(b => !b.earned))
  const first = g('A1-W-01')
  const [a, b, c, d, e] = first.itemIds
  FI.Store.recordComplete(state, { groupId: first.id, itemIds: first.itemIds })
  FI.Store.recordComplete(state, { groupId: first.id, itemIds: first.itemIds })
  ok('replaying the first group awards the first badge without counting words twice',
    badge('start').earned && badge('words').value === first.itemIds.length)
  const memory = () => FI.Progress.memory(state)
  ok('a schedule alone has no observed accuracy or long-interval badge',
    memory().points[0].cards === 5 && memory().points.every(p => p.rate === null) && !badge('month').earned)
  const win = { total: 5, correct: 5, percent: 100, reviewed: 5 }
  FI.Store.recordGame(state, 'flashcard', 'word', win)
  FI.Store.recordGame(state, 'flashcard', 'sentence', win)
  ok('self-ratings count as one kind of play and cannot earn a perfect score badge',
    badge('play').earned && !badge('perfect').earned && badge('variety').value === 1)
  FI.Store.recordGame(state, 'memory', 'pic', win)
  FI.Store.recordGame(state, 'weak', null, win)
  ok('scored games and targeted spelling contribute to play goals but never to stars',
    badge('perfect').earned && badge('variety').earned && !badge('stars').value)
  Object.assign(state.library.read, { one: '2020-01-01', two: '2020-01-01', three: '2020-01-03' })
  state.streak.longest = 7
  ok('reading counts distinct texts and streak badges survive a break', badge('read').earned && badge('week').earned)

  const startedAt = '2024-01-10T12:00:00.000Z'
  const dueAt = '2024-01-10T11:00:00.000Z'
  for (const id of [a, b, c, d]) state.reviews[id].dueAt = dueAt
  state.reviews[c].intervalDays = 3
  state.reviews[d].intervalDays = 30
  state.reviews['lib:test'] = { ...state.reviews[d] }
  const answers = first.itemIds.map(itemId => ({ itemId, correct: itemId !== b }))
  const review = { groupId: 'MISTAKE-REVIEW', review: true, startedAt, pipelineIndex: 1, round: { answers } }
  const attempt = { mode: 'dictation', fullRound: true, correct: 4, total: 5, percent: 80, wrongIds: [b], hintIds: [c] }
  const allRight = { ...attempt, correct: 5, percent: 100, wrongIds: [], hintIds: [] }
  FI.Store.recordRound(state, { ...review, recap: true }, allRight)
  FI.Store.recordRound(state, { ...review, pipelineIndex: 2 }, allRight)
  FI.Store.recordRound(state, { ...review, round: { answers, isRetry: true } }, allRight)
  ok('recaps, later stages and retries do not produce samples', Object.keys(state.recall).length === 0)
  FI.Store.recordRound(state, review, attempt)
  const result = memory()
  ok('misses are captured before the schedule resets and hints are not independent answers',
    result.points[0].rate === 50 && result.points[0].total === 2 && result.points[1].rate === 0 &&
    result.points[2].rate === null && result.relearning === 1 && state.reviews[b].intervalDays === 0)
  ok('the course chart excludes early practice and reading cards', !state.recall[1][e] &&
    !result.dueIds.includes('lib:test') && result.longer === 1 && result.next === Date.parse(state.reviews[e].dueAt))
  ok('observing a due 30-day card earns the long-interval badge', badge('month').earned)
  FI.Store.recordRound(state, review, allRight)
  ok('a repeated due cycle cannot overwrite a first miss', memory().points[1].rate === 0)
  state.reviews[c].dueAt = startedAt
  FI.Store.recordRound(state, review, allRight)
  ok('a later cycle updates the same card at that interval', memory().points[1].rate === 100 && memory().points[1].total === 1)
  state.eventLog = []
  const snapshot = await FI.Store.buildExport(state)
  const file = FI.Store.parseImport(snapshot.text)
  ok('recall survives event log pruning and checksummed export', file.ok && await FI.Store.verifyChecksum(file.file))
  const restored = FI.Store.reset()
  FI.Store.merge(restored, file.file)
  FI.Store.merge(restored, file.file)
  ok('repeated merges preserve unique samples and earned badges',
    FI.Progress.memory(restored).points[0].total === 2 &&
    FI.Progress.badges(restored).filter(b => b.earned).length === FI.Progress.badges(state).filter(b => b.earned).length)
  restored.recall[1][a] = [Date.parse(startedAt), false]
  FI.Store.merge(restored, file.file)
  ok('merging an older observation keeps the later result', FI.Progress.memory(restored).points[0].rate === 0)
  FI.Store.overwrite(restored, file.file)
  ok('overwriting restores the backed-up observation', FI.Progress.memory(restored).points[0].rate === 50)
  for (const invalid of [{ 2: {} }, { 1: { unsafe: [0, 1] } }, { 1: { constructor: [0, true] } }]) {
    const bad = { ...snapshot.file, data: { ...snapshot.file.data, recall: invalid } }
    ok('invalid recall intervals, outcomes and unsafe IDs are rejected', !FI.Store.parseImport(JSON.stringify(bad)).ok)
  }
  delete file.file.data.recall
  FI.Store.overwrite(restored, file.file)
  ok('older backups work without inventing past scores', FI.Progress.memory(restored).points.every(p => p.rate === null))
}

console.log('Long-term course evidence, level tests and growth')
{
  const record = FI.Store.reset()
  const promotion = FI.Store.reset()
  for (const g of groups.groups.slice(0,10)) promotion.groups[g.id] = { stars:{choice:3} }
  ok('promotion appears only on crossing a threshold', FI.Progress.unlockRank(promotion,1)?.level === 2 &&
    !FI.Progress.unlockRank(promotion,0))
  promotion.groups[groups.groups[10].id] = {stars:{choice:1}}
  ok('further gains do not repeat the promotion', !FI.Progress.unlockRank(promotion,1))
  const steps = level => FI.Progress.courses(record).find(c => c.level === level)
  const series = FI.Progress.series(FI.Progress.badges(record))
  ok('the gallery and ladder use unique persistent keys', series.length === 32 &&
    new Set(series.map(b => b.id)).size === series.length)
  console.log('Gallery: ' + series.length + ' series, ' + series.flatMap(s => s.stages).length + ' stages')
  const old = FI.Store.reset()
  old.reviews.talo = { repetitions: 55, intervalDays: 30, dueAt: new Date().toISOString() }
  FI.Store.resolveMistakes(old, ['talo'], 'quick')
  ok('legacy daily repetition counts do not skip the new 90-day interval', old.reviews.talo.intervalDays === 90)
  FI.Store.resolveMistakes(old, ['talo'], 'quick')
  ok('90 advances to 180 without giving a scheduled recall award', old.reviews.talo.intervalDays === 180 &&
    !FI.Progress.badges(old).some(b => b.family === 'memory180' && b.earned))
  old.streak.days = ['2026-01-01','2026-01-09','2026-01-10','2026-01-11']
  ok('returning for three days after seven missed days earns a comeback',
    FI.Progress.badges(old).some(b => b.family === 'rebound' && b.earned))
  for (const level of FI.CEFR) {
    const gs = groups.groups.filter(g => g.level === level)
    ok('incomplete courses do not offer a test: ' + level, !FI.Progress.exam(record,level,1).length)
    for (const g of gs) record.groups[g.id] = {status:'completed'}
    const questions = FI.Progress.exam(record, level, 125)
    if (FI.isSampleLevel(level)) {
      ok('samples stay samples: ' + level, steps(level).stage === 1 && !questions.length)
      continue
    }
    ok('balanced final assessment order: ' + level, varied(questions,idSlot))
    ok('mixed assessment: ' + level, steps(level).stage === 2 &&
      questions.length === 10 && questions.filter(q => q.kind === 'sentence').length === 5 &&
      new Set(questions.map(q => q.itemId)).size === 10 &&
      questions.every(q => q.options.length === 4 && q.options.filter(o => o.id === q.itemId).length === 1))
    record.courseChecks[level] = 10
    const ids = gs.flatMap(g => g.itemIds).slice(0,20)
    record.unaided[3] = Object.fromEntries(ids.map(id => [id,[100,true]]))
    ok('short intervals cannot establish consolidation: ' + level, steps(level).stage === 2)
    record.unaided[90] = { ...record.unaided[90], ...record.unaided[3] }
    ok('delayed recall plus quiz and coursework: ' + level, steps(level).stage === 3)
  }
  const got = FI.Progress.award(record, '2026-01-01').map(b => b.id)
  ok('extended memory honors rely on actual unaided performance', got.includes('memory90At50') &&
    !got.includes('memory180At1') && got.includes('courseA1At3') && !got.includes('courseB2At2'))
  const file = await FI.Store.buildExport(record)
  const restored = FI.Store.reset()
  FI.Store.merge(restored,file.file)
  FI.Store.merge(restored,file.file)
  ok('course checks round trip with dates and no duplicate awards', FI.Store.parseImport(file.text).ok &&
    restored.courseChecks.A1 === 10 && restored.badgeDates.courseA1At3 === '2026-01-01' && !FI.Progress.award(restored).length)
  file.file.data.courseChecks.C2 = 10
  ok('sample-level assessment imports are refused', !FI.Store.parseImport(JSON.stringify(file.file)).ok)
}

console.log('Library position and contextual reviews')
const reading = FI.Store.load()
const readingId = 'lib:retired:sample'
const lineId = 'retired-sample-03'
reading.library.position = { textId: 'retired-sample', lineId, updatedAt: '2026-01-02T00:00:00Z' }
ok('a saved reading card is due immediately and keeps its first context',
  FI.Store.addReadingCard(reading, readingId, lineId) &&
  !FI.Store.addReadingCard(reading, readingId, null) &&
  FI.Store.dueReviewIds(reading).includes(readingId) && reading.reviews[readingId].lineId === lineId)
FI.Store.rateReadingCard(reading, readingId, true)
ok('the first correct reading review starts at one day', reading.reviews[readingId].intervalDays === 1)
FI.Store.rateReadingCard(reading, readingId, false)
ok('a missed reading card keeps its context and is due again',
  FI.Store.dueReviewIds(reading).includes(readingId) && reading.reviews[readingId].lineId === lineId)
reading.library.scores = { 'kuppi-ovi': 2, 'kuppi-laatikko': 3 }
reading.library.positions = { 'kuppi-ovi': 'kuppi-ovi-06' }
const readingExport = await FI.Store.buildExport(reading)
const imported = FI.Store.parseImport(readingExport.text)
const mergedReading = FI.Store.load()
mergedReading.library.scores = { 'kuppi-ovi': 3 }
mergedReading.library.position = { ...reading.library.position, lineId: 'older', updatedAt: '2026-01-01T00:00:00Z' }
FI.Store.merge(mergedReading, readingExport.file)
ok('backup and merge retain the newer position and original example',
  imported.ok && mergedReading.library.position.lineId === lineId && mergedReading.reviews[readingId].lineId === lineId)
FI.Store.merge(mergedReading, readingExport.file)
ok('reading merge retains per-chapter positions and never doubles credit',
  mergedReading.library.positions['kuppi-ovi'] === 'kuppi-ovi-06' && FI.Study.readingStars(mergedReading) === 6)
const badScore = JSON.parse(readingExport.text)
badScore.data.library.scores['kuppi-ovi'] = 3.5
ok('invalid chapter rewards cannot enter a backup', !FI.Store.parseImport(JSON.stringify(badScore)).ok)
mergedReading.mistakes.talo = { count: 1 }
FI.Store.clearMistakes(mergedReading, new Set([readingId]))
ok('clearing only the library filter preserves other mistakes',
  !mergedReading.reviews[readingId] && mergedReading.mistakes.talo.count === 1)

ok('clearing scheduled reviews preserves saved words and their original context',
  mergedReading.library.saved[readingId] === lineId)
const noSchedule = await FI.Store.buildExport(mergedReading)
const restored = FI.Store.overwrite(FI.Store.load(), noSchedule.file)
ok('saved words without schedules survive backups and can be scheduled again',
  !restored.reviews[readingId] && FI.Store.addReadingCard(restored, readingId, 'different') &&
  restored.reviews[readingId].lineId === lineId)
FI.Store.forgetExpression(restored, readingId)
ok('forgetting a saved word removes only that word and its schedule',
  !Object.hasOwn(restored.library.saved, readingId) && !restored.reviews[readingId] && restored.mistakes.talo.count === 1)
const oldReading = JSON.parse(readingExport.text)
delete oldReading.data.library.saved
FI.Store.merge(restored, oldReading)
ok('pre-collection backups recover saved words from the old review schedule',
  restored.library.saved[readingId] === lineId && restored.reviews[readingId].relearning)
oldReading.data.library.saved = { [readingId]: { invalid: 1 } }
ok('malformed saved examples are rejected', !FI.Store.parseImport(JSON.stringify(oldReading)).ok)
oldReading.data.library.saved = { talo: 'ordinary-word' }
ok('a dictionary item cannot be imported as a saved library word', !FI.Store.parseImport(JSON.stringify(oldReading)).ok)

// An old saved content version is adopted on load; every learner record stays.
const oldPackState = FI.Store.load()
oldPackState.contentVersion = 'fi-core-2026.11-demo'
oldPackState.groups = { 'A1-W-01': { status: 'completed', bestScore: 100 } }
storage.set(FI.Store.KEY, JSON.stringify(oldPackState))
const autoMigrated = FI.Store.load()
ok('old content version auto-migrates without losing records',
  autoMigrated.contentVersion === pack.version &&
  autoMigrated.previousContentVersion === 'fi-core-2026.11-demo' &&
  autoMigrated.contentMismatch === false &&
  autoMigrated.groups['A1-W-01']?.bestScore === 100,
  JSON.stringify({ version: autoMigrated.contentVersion, prev: autoMigrated.previousContentVersion }))
const migrationNotice = FI.Store.takeContentMigration()
ok('content migration notice is shown only once',
  migrationNotice?.from === 'fi-core-2026.11-demo' &&
  migrationNotice?.to === pack.version &&
  FI.Store.takeContentMigration() === null)

// The two review methods measure different skills and cannot share a sample.
{
  const state = FI.Store.reset()
  const ids = ['kauppa', 'kirja', 'talo']
  const startedAt = new Date().toISOString()
  const dueAt = new Date(Date.now() - 60000).toISOString()
  const session = { itemIds: ids, groupId: FI.Store.REVIEW_ID, phase: 'choice', review: true,
    startedAt, quick: { first: [], index: 0, retry: false } }
  for (const id of ids) state.reviews[id] = { intervalDays: 1, repetitions: 0, dueAt, lastReviewedAt: dueAt }
  state.reviews.kauppa.lastMethod = 'full'
  const submit = answer => FI.Store.recordQuickAnswer(state, session, answer)
  submit({ correct: true })
  submit({ correct: true })
  ok('quick: duplicate answer cannot schedule a second interval', state.reviews.kauppa.intervalDays === 3 &&
    session.quick.first.length === 1 && state.unaided[1].kauppa[1] === true)
  ok('quick: next due observation retains its prior method and updates the next one',
    session.quick.first[0].after === 'full' && state.reviews.kauppa.lastMethod === 'quick')
  session.quick.index++
  submit({ correct: false, hintUsed: true })
  ok('quick: help counts as a miss before relearning', state.reviews.kirja.relearning &&
    !state.unaided[1].kirja[1] && state.mistakes.kirja.count === 1)
  session.quick.retry = true
  submit({ correct: true })
  submit({ correct: true })
  ok('quick: one correction resets the schedule without changing first recall',
    state.reviews.kirja.intervalDays === 1 && !state.mistakes.kirja && session.quick.first[1].corrected &&
    !session.quick.first[1].correct && !state.unaided[1].kirja[1])
  session.quick.index++
  session.quick.retry = false
  session.phase = 'dictation'
  submit({ correct: false })
  const curve = FI.Progress.memory(state)
  ok('quick: independent curve counts only first responses from due cards',
    curve.unaided[0].total === 3 && curve.unaided[0].rate === 33 && !curve.points[0].total)
  ok('quick: reviews do not add daily groups, group scores or stars',
    !FI.Study.totalStars(state) && !FI.Store.todayGroups(state).length && !Object.keys(state.groups).length)
  ok('quick: select practice mode based on actual missed skill',
    FI.Study.recallMode(state, 'talo', 'word') === 'dictation' &&
    FI.Study.recallMode(state, 'talo', 'sentence') === 'cloze' &&
    FI.Study.recallMode(state, 'kauppa', 'word') === 'choice')
  const card = { id: 'talo', rec: state.mistakes.talo, kind: 'word' }
  ok('week: recommendation is tied to a real recent error',
    FI.Study.weekDrill(state, [card])?.mode === 'dictation' &&
    !FI.Study.weekDrill(state, [{ ...card, rec: { count: 1, lastWrongAt: '2025-02-01' } }]) &&
    !FI.Study.weekDrill(state, [{ ...card, kind: 'library' }]))
  state.eventLog.push({ type: 'listen_round', payload: { wrongIds: ['kirja'] }, createdAt: startedAt })
  ok('quick: old records use last recorded skill', FI.Study.recallMode(state, 'kirja', 'word') === 'listen')
  const seed = { total: 5, correct: 5, wrongIds: [], percent: 100 }
  FI.Store.recordGame(state, 'memory', 'pic', seed)
  FI.Store.recordGame(state, 'memory', 'pic', { ...seed, level: 'A1', correct: 2, percent: 40 })
  const rec = FI.Store.recordGame(state, 'memory', 'pic', { ...seed, level: 'A2', correct: 4, percent: 80 })
  ok('game: retain old best but do not assign an unknown level', rec.best === 100 &&
    rec.plays === 3 && rec.levels.A1.best === 40 && rec.levels.A2.best === 80 && rec.levels.A2.plays === 1)
  const lesson = { groupId: 'A1-W-01', itemIds: ids, results: {
    choice: { correct: 5, total: 5, percent: 100 }, dictation: { correct: 1, total: 5, percent: 20 },
  } }
  FI.Store.recordComplete(state, lesson)
  const record = state.groups[lesson.groupId]
  ok('group: single-stage best is distinct from whole-group first accuracy',
    record.bestScore === 100 && record.lastAccuracy === 60)
  state.scenes.cafe = 'done'
  const exported = await FI.Store.buildExport(state)
  const file = exported.file
  ok('backup: new fields pass import validation', FI.Store.parseImport(exported.text).ok)
  const copy = FI.Store.reset()
  FI.Store.merge(copy, file)
  ok('backup: retain both metrics, per-level games and scenarios', copy.unaided[1]?.kirja[1] === false &&
    copy.scenes.cafe === 'done' && copy.games['memory:pic'].levels.A1.best === 40 &&
    copy.groups[lesson.groupId].lastAccuracy === 60)
  const old = JSON.parse(exported.text)
  const corrupt = JSON.parse(exported.text)
  corrupt.data.eventLog.push({type:'lesson',clientSeq:'oops'})
  ok('backup: reject invalid sequence before merging', !FI.Store.parseImport(JSON.stringify(corrupt)).ok)
  delete old.data.unaided
  delete old.data.scenes
  delete old.data.groups['A1-W-01'].lastAccuracy
  delete old.data.groups['A1-W-01'].lastScoreAt
  delete old.data.games['memory:pic'].levels
  const legacy = FI.Store.overwrite(FI.Store.reset(), old)
  FI.Store.save(legacy)
  const migrated = FI.Store.load()
  ok('legacy: recover previous group accuracy without inventing game levels or recall history',
    migrated.groups['A1-W-01'].lastAccuracy === 60 && !migrated.games['memory:pic'].levels &&
    !Object.keys(migrated.unaided).length && !Object.keys(migrated.scenes).length)
  file.data.unaided[1].kirja[1] = 'false'
  ok('backup: reject non-boolean recall results', !FI.Store.parseImport(JSON.stringify(file)).ok)
}

{
  const targets = pack.sentences.map(item => FI.sentenceTarget(item))
  ok('curriculum: each objective names a unique token and retains punctuation',
    targets.every((target,i) => target?.zh && target.en && target.fiLine.replace('______', target.answer) === pack.sentences[i].fiText))
  ok('curriculum: reject duplicate and missing targets', !FI.sentenceTarget({ id: 'a1-s01', fiText: 'talossa talossa' }) &&
    !FI.sentenceTarget({ id: 'a1-s01', fiText: 'talossani' }))
  ok('curriculum: optional scenes have valid A1 prerequisites, clips and choices', FI.scenes.length === 3 &&
    FI.scenes.every(scene => scene.groups.every(id => g(id)?.level === 'A1') &&
      FI.itemAudio(pack.sentences.find(q => q.id === scene.sentence)) &&
      ['en','zh'].every(lang => FI.tr(lang, 'scene.' + scene.id + '.choices').split('\uff0f').length === 3)))
  const state = FI.Store.reset()
  FI.Study.setStart(state, 'A2', 'A2-W-01')
  ok('scenes: assumed mastery does not qualify', !FI.nextScene(state))
  for (const id of FI.scenes[0].groups) state.groups[id] = { status: 'completed' }
  ok('scenes: two completed groups qualify', FI.nextScene(state)?.id === 'cafe')
  state.scenes.cafe = 'skip'
  ok('scenes: skip is respected', !FI.nextScene(state))
}

{
  const cue = lemma => FI.visualCue(pack.words.find(w => w.lemma === lemma))
  ok('visual clues: only concrete art prompts', cue('talo').kind === 'art')
  ok('visual clues: Finnish food illustrations appear alongside Atlas art',
    ['korvapuusti','ruisleipä','sämpylä','pannu','leipomo','kahvila'].every(lemma=>
      cue(lemma).kind==='art' && cue(lemma).path.endsWith('.webp')))
  ok('visual clues: concrete actions and objects can use either artwork source',
    ['soida','kippis','tyhjä','auki','maata','nappi','jumi','tv'].every(lemma=>
      cue(lemma).kind==='art' && cue(lemma).path.endsWith('.webp')))
  ok('visual clues: use reviewed concrete subjects and keep context-dependent scenes out',
    ['paita','liikennevalo','vasemmalle','oikealle','näppäimistö','karhu','mikroaaltouuni','lasi','bussipysäkki']
      .every(lemma => cue(lemma)?.kind === 'art') && cue('varata')?.kind !== 'art')
  ok('visual clues: contrast spatial direction and frequency', cue('alla').point[1] > cue('yllä').point[1] &&
    cue('usein').count > cue('harvoin').count)
  ok('visual clues: hide inflected target', cue('täytyä').line === 'Minun ____ viedä lapsi kouluun.')
  ok('visual clues: missing word uses plain meaning', FI.visualCue(null) === null)
}
{
  const notes = new Set(pack.words.map(w=>FI.usage(w.lemma)).filter(Boolean))
  ok('usage: every linked word exists', notes.size === 12 && [...notes].every(n =>
    n.words.every(w=>pack.words.some(item=>item.lemma===w)) && n.terms.every(t=>t.length===3 && t.every(Boolean))))
  ok('usage: distinguish visits and destinations', FI.usage('mennä').terms.some(t=>t[0]==='käydä kaupassa'))
}
{
  const state=FI.Store.load()
  const day=new Set([FI.Streak.localDay()])
  ok('usage drill excludes unlearned content', !FI.Study.usagePlan(state,pack,day,true).questions.length)
  for (const g of groups.groups.filter(g=>g.kind==='word').slice(0,10)) state.groups[g.id]={status:'completed'}
  for(let i=0;i<2;i++) FI.Store.event(state,'choice_round',{samples:[{id:'talo',ok:false,confusedWith:'kauppa'}]})
  const plan=FI.Study.usagePlan(state,pack,day,true)
  ok('context drill uses recorded forms and repeated pairs',plan.questions.length>0 &&
    plan.questions.every(q=>q.passage.includes('____')) && plan.repeated[0][1]===2)
  ok('selected date filters confusions',!FI.Study.usagePlan(state,pack,new Set(),true).repeated.length)
}
{
  const current=pack.words.find(w=>w.lemma==='mennä')
  const tutor=FI.Coach.tutor({pack,zh:true,current,recommend:()=> 'review talo'})
  const {ask}=tutor
  ok('tutor: current card has its attested example',ask('当前词').includes(current.example.fi))
  ok('tutor: word plus register',ask('解释 MENNÄ').includes('Mä meen'))
  ok('tutor: related contrast',ask('对比 mennä 和 tulla').includes('静态格') && ask('compare mennä tulla').includes('静态格'))
  ok('tutor: case and verb lookup',ask('分析 Minä menen taloon.').includes('入格') && ask('menen').includes('mennä'))
  ok('tutor: bounded correction',ask('纠错 Pidän kahvi!').includes('Pidän kahvista.'))
  ok('tutor: no verdict for unknown sentence',ask('纠错 Pidän kahvi kädessä.').includes('无法判断'))
  ok('tutor: personal recommendation',ask('学习建议')==='review talo')
  ok('tutor: cafe retains turn',ask('咖啡馆').includes('Mitä') && ask('Terve').includes('试试') &&
    ask('Kahvi, kiitos.').includes('maitoa') && ask('Ei, kiitos').includes('点单完成'))
  const en=FI.Coach.tutor({pack,zh:false,recommend:()=>''})
  ok('tutor: separate session and English explanations',en.ask('current')===en.help &&
    en.ask('analyze talossa').includes('Inessive') && en.ask('correct minä on').includes('first-person'))
  ok('tutor: bus conversation',en.ask('bus').includes('Mihin') && en.ask('Keskustaan.').includes('Aikuinen') &&
    en.ask('Yksi aikuinen.').includes('Ticket purchased'))
  ok('tutor: no prototype lookup',en.ask('__proto__').includes('not indexed'))
}
console.log(`\n${passed} passed, ${failed} failed`)
if (failed) process.exitCode = 1
