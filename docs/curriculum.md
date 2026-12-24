# Curriculum expansion

## Published scope of this batch

The main vocabulary deck has 980 entries. The original nine-chapter A1 book has its own recordings and reading assessments. The separate Short reads shelf has 14 texts, including the four A2 episodes introduced earlier. Each text has four glosses for Finnish expressions as they appear in context, parallel Chinese and English translations, a grammar or usage note and a comprehension check. These 56 glosses can include familiar words and inflected phrases. They do not increase deck counts.

The level labels are editorial estimates pending independent Finnish-language review. The targets below are internal planning ranges. They do not establish CEFR proficiency. The advanced shelves are previews.

| Level | Deck entries at level | Cumulative deck | Cumulative word target | Short reads | Longer chapter target at level |
| --- | ---: | ---: | ---: | ---: | --- |
| A1 | 342 | 342 | 600–800 | 2 | 9–12 |
| A2 | 274 | 616 | 1,500–2,000 | 4 | 12–15 |
| B1 | 349 | 965 | 3,000–4,000 | 2 | 15–20 |
| B2 | 5 | 970 | 5,000–7,000 | 2 | 20–25 |
| C1 | 5 | 975 | 8,000–10,000 | 2 | 25+ |
| C2 | 5 | 980 | 12,000+ | 2 | Advanced reading and writing |

## Reading progression

- A1 uses a phone call and a meeting in the market square to practise telling time and ordering drinks.
- A2 follows a neighbour, a bicycle and a map to a closed café.
- B1 connects a window notice to the story behind a receipt.
- B2 asks whose interests a municipal lease should serve.
- C1 compares counting methods and looks for missing voices in a survey.
- C2 explores irony in the minutes of a meeting and the distance between a museum caption and a private memory.

## Remaining editorial work

1. Review the Finnish, translation choices, difficulty and distractors with a Finnish teacher. Try each level with learners. Record which words blocked comprehension and which questions were guessable without reading.
2. Prioritise gaps in A1 and A2 by everyday task. Promote a word into the core deck only after checking its lemma, part of speech, inflection, distinct senses, examples, image and audio rights. Preserve existing IDs and group progress.
3. Build full-length chapters with listening and production tasks. The current short readings are text-only. Plan recordings after wording is stable.
4. Expand B1–C2 with distinct genres, register contrasts and extended writing. Review the level labels before removing preview markers.

## Adding a short reading

Edit app/short-reads.js. Keep the slug permanent because backups identify completions by slug. Give each lesson four or more translated lines, one bilingual note, three distinct options, a zero-based answer and four contextual glosses in phrases. Use original or licensed material. Run both checks from the repository root.

```sh
node scripts/test-flow.mjs
node scripts/test-mobile.mjs --release --reader
```

The first checks the lesson structure and finds every gloss in the text. The second covers retries, saved completion counts, the main reader and offline playback. Both require editorial review alongside the automated checks.
