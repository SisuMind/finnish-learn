# Curriculum expansion

## Published scope of this batch

The main vocabulary deck has 2,241 entries. The original nine-chapter A1 book has its own recordings and reading assessments. The separate Short reads shelf has 16 texts, including five A2 and three B1 episodes. Each text has four glosses for Finnish expressions as they appear in context, parallel Chinese and English translations, a grammar or usage note and a comprehension check. These 64 glosses can include familiar words and inflected phrases. They do not increase deck counts.

The level labels are editorial estimates pending independent Finnish-language review. The targets below are internal planning ranges. They do not establish CEFR proficiency. The advanced shelves are previews.

| Level | Deck entries at level | Cumulative deck | Cumulative word target | Short reads | Longer chapter target at level |
| --- | ---: | ---: | ---: | ---: | --- |
| A1 | 530 | 530 | 600–800 | 2 | 9–12 |
| A2 | 780 | 1,310 | 1,500–2,000 | 5 | 12–15 |
| B1 | 820 | 2,130 | 3,000–4,000 | 3 | 15–20 |
| B2 | 91 | 2,221 | 5,000–7,000 | 2 | 20–25 |
| C1 | 10 | 2,231 | 8,000–10,000 | 2 | 25+ |
| C2 | 10 | 2,241 | 12,000+ | 2 | Advanced reading and writing |

## Sentence reading levels

All 2,241 entries have an estimated reading level in `example_cefr`. The card shows it alongside the example. The headword's `cefr` still controls lesson membership and existing progress. When the same sentence illustrates two headwords it gets one reading level, even if the target tokens differ.

Estimate how hard the sentence is to understand with the target word explained. Consider the other vocabulary, syntax, implied meaning and register together.

| Level | Reading task | Example |
| --- | --- | --- |
| A1 | Recognise a short, concrete question or routine expression. | Onko ruoka valmis? |
| A2 | Understand a familiar situation with time, direction or a change of state. | Olemme olleet naimisissa kaksi vuotta. |
| B1 | Connect events or infer a speaker's point from context. | Muistan tarkalleen, mitä sanoit. |
| B2 | Interpret an abstract argument, specialised context or figurative expression. | Väitteen tueksi ei löytynyt pitävää näyttöä. |

The initial AI-assisted pass assigned 255 A1, 546 A2, 340 B1 and 90 B2 labels to cards. These are editorial estimates. Keep the review status pending until a human reviewer has checked the material. The remaining 980 earlier examples and the 30 new course examples now have provisional grades too.

When editing an example, check the highlighted form in context, both translations and the level. Keep colloquial pronouns and verb forms consistent. After editing Finnish text, regenerate its recording with `--force` or clear the example audio fields and use device speech. The lexicon check compares recorded prompts to displayed Finnish.

## Reading progression

- A1 uses a phone call and a meeting in the market square to practise telling time and ordering drinks.
- A2 follows a neighbour, a bicycle and a map to a closed café and a bakery on the way home.
- B1 connects a window notice to the story behind a receipt and a long overdue cup of coffee.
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
