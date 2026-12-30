# finnish-learn

[简体中文](README.md) · English

**One word, one picture. Learn by doing.**

A no-login Finnish learning web app. Learn Finnish through Chinese or English glosses, with CEFR A1–C2 levels and groups of five words or sentences. Each flashcard shows IPA, part of speech, singular and plural forms, strong and weak stems, basic grammatical cases and verb types 1–6, with one illustration per sense. Progress stays on your device and moves between devices through JSON export / import — there is no automatic cloud sync.

After the aurora welcome, try the first group or pick a starting level and group to go straight into a lesson. The tour is optional. By default, the first visit each day brings a Finnish greeting. Refreshing resumes active practice. If you paused, you can continue from **Today**.

## Quick start

No dependencies and no build step: open `index.html` in a browser. It also works by double-clicking the file (`file://`), because the content pack is embedded in `app/data.js`.

To serve it locally instead:

```bash
python3 -m http.server 8000
# open http://localhost:8000/
```

`preview.html` is the word-card prototype; `tests/browser-flow.html` is the browser regression page; `tests/game-layout.html` checks game layouts on phones / WebKit.

## Features

| Area | What it does |
| --- | --- |
| Splash & tour | First visit opens with a three-second welcome, then a choice of trial lesson, starting point or tour. On later visits a 1.8-second greeting reflects local time and shows your streak and stars when available. Tap or press Esc to skip. Choose Once a day, Every visit or Off under **Me → Settings → Preferences → Welcome animation**. Refreshes, history navigation and unfinished practice skip the welcome. Replay the tour from **Me** at any time. |
| Study milestones | Reach 7, 30 or 100 consecutive days to see a medal alongside your practice results or a short banner when reading or reviewing library vocabulary. It appears once on the day you earn it. |
| Top bar & navigation | A **sticky** top bar (`position:sticky`, always visible while the page scrolls): logo and project name on the left, the five tabs **Today / Codex / Library / Games / Me** in the middle, and search, music, theme, language and GitHub controls on the right. On phones (≤860px) the tabs move to the bottom bar, with a tinted background and heavier strokes on the current icon. Search, music, theme and language stay at the top. About stays available in Me. The bar uses the same background as the page and aligns to the fluid content column, so it blends into the content while scrolling. Practice and games switch to a **single-page focus mode**: the whole top bar and the bottom tab bar disappear, leaving one sticky strip — `✕` (progress saved; returns to Today, where Continue is waiting; Esc does the same) / overall progress bar / `current step / total steps` / music icon. Scored practice also shows the star total |
| Global search | Typing in the top-bar search box opens a candidate list (up to 8 rows plus "See all N results in the Codex"). It matches **a word or a meaning** and folds the Finnish vowel letters, so `syoda` still finds `syödä`; results rank exact → prefix → substring → meaning. Picking a candidate opens the word entry, and Previous / Next walk exactly that hit list; Back returns to the tab the search was started from. The input is a persistent element that `sync()` never rewrites, so a re-render cannot steal the caret or break a phone IME mid-composition |
| Theme switching | The top-bar theme icon cycles **Light / Dark / Cool / Warm** and applies immediately; **Me → Settings → Appearance** additionally offers "System". Each palette ships its own `theme-color`, so a phone status bar follows along |
| About & word bank | The desktop GitHub icon (or **Me → Settings → About**) opens the project info: MIT licence, the repository URL, and three downloadable word banks — `data/words.csv` (2,241 words), `data/sentences.csv` (151 sentences) and `app/data.js` (the JSON content pack) |
| Library | Neljäs kuppi · 9 connected A1 chapters with 175 lines translated into Chinese and English, 144 glossary entries, 27 reading questions and a speaking task per chapter. Google Cloud TTS voices read the standard and spoken versions, with device speech as a fallback. |
| Levels & groups | Choose a word or sentence group in the tour or under **Me → Settings → Starting level**. Each group has up to five items. Unstarted groups before the selection in catalogue order are marked familiar. Moving the start back restores them and keeps actual progress. |
| Memorize cards | Lemma, IPA, part of speech, singular/plural, stems and basic cases, CEFR tags on cases and senses, verb-type badge, one image per sense, Chinese and English glosses; a new example sentence under each word highlights the word's actual inflected form, and its gloss follows the same Chinese-only / English-only / both setting; on entry **only the lemma is read aloud** — the example sentence is never chained after it, so tap the "🔊 Play" button beside it whenever you want to hear it |
| Example coverage | All 2,241 words have Finnish examples with Chinese and English translations. All headwords have recordings. All cards have recorded examples and show separate, AI-assisted estimates of sentence difficulty pending human review. |
| Question clarity | Choose, Listen and Find pic filter duplicate choices in the current translation language and borrow distractors from the same level as needed. Match distinguishes identical meanings with a part of speech or initial letters. Resuming after a language change rechecks unanswered questions. |
| Practice flow | **The stage order is fixed and rises in difficulty**: Memorise → Choose → Listen → Find pic → Match → Blanks → Dictation → Done. Modes are never shuffled (recognise a meaning → recognise the sound → recall the word → pair → spell part → write from dictation). Unchecking a mode under **Me → Settings → Practice flow** only skips it; the rest keep this order. Only the **five items inside a round are shuffled**, and their order stays fixed inside a group (including after a pause, resume or retry), guaranteed by `session.seed`. Sentence groups skip the word-only modes. Paused sessions saved by the old shuffled build are re-ordered into the fixed sequence on load without losing the current round |
| Learning view | Starting a group opens a single-page full-screen view (an in-app `100dvh` layout — **the browser's native fullscreen API is not used**). The only chrome is the top strip `✕ / overall progress / 1/7 / music / available stars`; entering always scrolls back to the top, and both the desktop top bar and the phone tab bar are hidden. The bar advances continuously as `completed stages + progress inside the current stage`, while `1/7` is the stage number (sentence groups show their real count). Games reuse the same strip, with a round / total-round counter. The old pause button and title card are gone; group context (level · kind · title / mistake-only badge) shrinks to one muted line above the stage, and the item counter stays in the stage heading. Content scrolls independently; the top strip and the practice content share a `--focus-width` inner column, but the outer surface is now one continuous full-width canvas: the strip has no border or rounded bottom and the stage no longer draws its own card edges, while the ✕ still lines up with the stage's inner text. Phones keep 12px gutters and safe-area padding. On wide screens browse pages use about 91% of the available width, up to 100rem. Library and Me split into columns at 760px. Today moves daily suggestions into a sidebar at 1120px. Reading has its own line length |
| Quick review | Start a course review from Today to answer before seeing the card. Recent mistakes guide the choice of recognition, listening, dictation or sentence completion. A miss or a request for help reveals the card, slow playback and one optional correction. Switch to full review before the first answer. Manually selected cards keep the full flow. Library vocabulary keeps its own practice. Neither review path awards stars. The local event log includes batch starts, finishes, active time and subsequent due recall for comparison in exported progress files. |
| Scenes and sentences | Completing two related A1 groups unlocks an optional task about ordering a drink, checking a price or finding a bus stop. Skip or finish without changing stars or daily goals. All 151 sentences have a target, skill and bilingual feedback. When adding a sentence, update `app/curriculum.js`. Validation checks the target occurs exactly once. |
| Scores | Group cards distinguish the best stage from first-attempt accuracy across the last completed group. Games show level and all-level bests separately. Older scores without a recorded level count only towards the overall best. |
| Mistake book | Today combines mistakes, due cards and saved library items. One earlier group of up to five familiar items joins the queue each day. Unused suggestions expire. The task card explains each suggestion. Mistakes and relearning come first, followed by due cards, new saved words and earlier practice. Tap **Review** to start up to five items of one type, or **Resume review** to pick up where you left off. Tap **Due to review** to filter by type and level, start the suggested review or choose cards manually. An incompatible pick leaves your batch intact. As you scroll, the controls stay above the bottom navigation on mobile and at the top on desktop. |
| Games | Pick a level independently. Questions and distractors come only from completed groups at that level. Groups marked familiar before the starting point remain available for review. Each game has up to five items. Memory needs two pairs and Sound & picture needs four illustrated words. If a game needs more material, follow the link to a relevant lesson. Blind memory misses affect the score without adding words to the mistake book. |
| Game feedback | The progress strip marks each answer. Scored games show streaks and improvements over the previous best. Memory tracks consecutive matches. Flashcards use self-ratings. Replay any entry in the round recap, with misses first. |
| Companion | Adopt or switch animals in Me. Hold your companion to adjust the size up to XL. Food and outfits use available study stars. Spending preserves ranks and badges. Kids Learn manages linked companions. |
| Finnish tutor | Open the companion → Study helper → Finnish tutor. Try “explain mennä”, “compare mennä tulla”, “analyze Minä menen” or “correct Pidän kahvi”. Practise ordering coffee or buying a bus ticket. The tutor uses the local dictionary, scripted dialogues and limited rules. It does not store your input. Choose Commands to leave practice. |
| Study helper | Tap the companion and expand Study helper. Use a shortcut or type a local command such as “study”, “review”, “dark mode”, “music off” or “share”. Sharing previews the latest group finished today. |
| Badges | [Growth and achievements](docs/rewards.md) include 12 ranks, 32 series in eight categories, three featured badges and course milestones. Stars unlock avatars, a theme and a card design. Course quizzes are for practice only. |
| Memory curve | Today and Me show unaided first attempts and the first scored stage after study cards separately. Select an interval (1, 3, 7, 14, 30, 90 or 180 days) to see sample counts. Each series keeps the latest due observation per course card and interval, even after a correction. Historical results stay in the post-card series. Backups preserve both series and merges retain newer samples. |
| Tricky words | From Games, a game result or the weekly report, practise one to five learned words from the same level, ranked by mistake count and recency. Listen and spell with the keyboard or letter tiles. Finnish ä, ö and å remain distinct. Finish the round to schedule correctly spelled words for review and retry only missed words. |
| Weekly report | Today and Me show the last seven local dates and compare active days when the preceding seven include activity. Start a drill based on unresolved mistakes from this week. Bars count practice rounds and games. Select a day to inspect it. Finished groups and successfully reviewed items are each counted once per selected period. Texts count on first completion. Games count towards study days and earn no stars or daily goal credit. Older details may be incomplete after the local event log reaches 2,000 entries. |
| Codex | The **Codex** tab turns all 2,241 words into picture cards: illustration, lemma, Chinese/English gloss, CEFR level and topic. A single search field recognises common inflections such as `kaupasta → kauppa`. Returning from a detail restores the original card position and focus. Search also matches **a word or a meaning** and folds the Finnish vowel letters, so `syoda` still finds `syödä`; filter by A1–C2 level or by topic (48 topics, ordered by size). "Group by" switches between **no grouping / by level / by topic** — when grouped, every group gets its own heading and its own "load more", so paging never pushes later groups off the page; ungrouped is one flat paged list. Tapping a card opens the word entry (the same card as Memorise: IPA, part of speech, number, case table, example) and **reads the lemma aloud on entry** (the example sentence is not chained after it — tap the "🔊 Play" button beside it to hear it). Previous / Next buttons or ← → walk the current filtered list, Esc returns to the grid, and switching words replays the word audio. The codex is a read-only browse layer: it writes no group progress and adds nothing to the mistake book. Illustrations use `loading="lazy"` so 1,371 images are not fetched up front |
| Choice / listen | 4 options; a correct pick turns green, a wrong one turns red and highlights the right option — no text status label; a single miss gets one labelled practice companion |
| Find picture | Prompts use concrete art, diagrams or sentence context with meaning hints; four plain word options. A correct pick flips that card over to reveal the word's illustration and plays its pronunciation once; a wrong pick only turns red and highlights the right option — no flip, no sound. All four cards share **one 1:1 square on desktop and phones alike**, matching the square Word Atlas artwork; the reveal fills the whole card and the box never changes on the flip |
| Spelling feedback | In Blanks, *säa* earns credit for *sää*. Compare the amber letters with the standard spelling, then tap Next. You can practise these items again after the round without earning duplicate stars. Dictation requires the exact spelling. |
| Dictation | The prompt is read aloud automatically once on entry (normal speed; the slow button stays opt-in); normal 1.0x and slow 0.5x playback; falls back to syllable-separated speech when no clip exists; a retry also includes items solved with a hint. No š / ž in the slots: every question offers 12 clickable Finnish letters in two rows of six, with larger key caps, including all letters still needed. The cloze / dictation **Hint** is a peek: one tap shows the whole word above the slots for 3 seconds and then hides it again; the button locks while the word is showing and unlocks afterwards. A hint never fills a slot, so the learner still spells the word, and hinted words still go into the retry set |
| Pronunciation | Pre-recorded clips are played first when declared (slow = `playbackRate=0.5` with pitch preserved); items without a clip fall back to browser TTS. A card is read aloud once on entering memorize, and once more after a correct pick in Find picture — always the **word only**; example sentences are never chained automatically and stay behind their own button. **Me → Settings → Auto-play pronunciation** turns all automatic reading off; it defaults to on |
| Today (home) | Today prioritises the last paused session and its position. Otherwise it offers the next unfinished group with the item count. Tap the progress meter to set a daily goal of one (default), two or three groups. Each group counts once per day. Reviews do not count. Once you reach the goal, the card highlights **Review** and keeps **Next group** available. If the queue is empty, recap the last group. Correct recap answers keep their existing review dates. |
| [Finland journey](docs/journey.md) | Six chapters and 36 stops over 730 cumulative study days. Explore route sketches, stamps, spoken greetings and two postcard formats. All stops include stories, phrases and quizzes. Pan and zoom the map, collect chapter rewards and save posters. Aurora unlocks on day 100. Export offline albums at 365 and 730 study days. |
| Me | Tap the gold star counter for details. Check your journey, badges, weekly report, memory curve, course progress, study calendar and review queue. Settings opens a separate page with daily goals, starting point, languages, theme, audio, practice order, tour and backups. |
| Study days | Finishing a practice round, playing a game, reading a new text or reviewing a saved word logs the local date once. Browse calendar months and yearly summaries. Study in all four quarters to discover a surprise. Merges take the union of saved dates. Dates already discarded by earlier versions cannot be recovered. |
| Encouragement | Each stage awards 3 × accuracy rounded to the nearest whole star, capped at two until all misses are corrected. Four out of five earns two stars. Correcting the miss earns the last one. Only improvements to each stage’s best count. New stars fly one by one from the aurora card to the top right, leaving a trail of sparks. Each arrival increases the count by one. Tap or press Esc to dismiss. Reduced motion shows the total immediately. Preview, review, games and inferred familiarity earn no stars. Older saves and backups convert each stage to whole stars. |
| Round results | Memorise shows the number of cards viewed. Scored stages keep first accuracy, corrections and stars separate. Compare choices or pairs, revisit pictures, replay audio slowly and inspect spelling differences. After three retries, continuing becomes the primary action. |
| Group summary | See the current Finnish city, daily progress and new achievements. Replay each item or start a review of just the remaining items. Expand the score breakdown to see first attempts. Group accuracy divides all correct first attempts by all first attempts, counting a mismatched pair once. Reviews earn no additional stars. |
| Share cards | Select Create share card after a course group. Choose a journey card, bilingual study card or a milestone card for a new achievement. First accuracy is hidden by default. Stars and streak are optional. Use the system share sheet where available or download a PNG. Images are 1080 pixels wide and grow vertically to fit long sentences. Only illustrated vocabulary cards load the offline thumbnail bundle. |
| Cloze / dictation input | Letter slots are read-only (`inputmode="none"`), so tapping a candidate on a phone never opens the IME over the letter board. Use Delete repeatedly or tap any entered letter to clear and replace it in place. Given letters stay fixed. On a computer you can type straight into the logical cursor (uppercase accepted, ← → to move, Backspace to delete, whole-word paste supported), or still tap the 12 candidates in two rows of six — larger keys (26px on desktop, 23px on phones), every letter needed plus Finnish distractors, no š / ž. The one compound with more than 12 distinct missing letters swaps the outstanding letter into a freed key as each correct one is placed, leaving the other keys in place. The final blank submits automatically. In dictation, filling it by touch gives you 1.2 seconds to edit. Tap Check to submit immediately. |
| Interface language | Chinese / English, switched in Me; buttons, headings, tips, dialogs, mode names, group titles, parts of speech and case names all follow. Word glosses are unaffected |
| Gloss language | Chinese only / English only / both — independent of the interface language |
| Pronunciation | Cards, examples, reviews, games and the library use the same speaker icon. Listening and dictation offer one-tap 1× and 0.5× playback. Sound waves animate on the active control unless reduced motion is enabled. The reader has separate controls for line replay and full-text playback. |
| Appearance & music | Four palettes — Light / Dark / Cool / Warm — cycled from the top-bar icon, plus "System" in Me. Background music is off by default and offers **five gentle instrumental pieces**: Morning Mist (felt-piano arpeggios) / Snowfall (music-box bells) / Northern Lights (warm pad with a flute melody) / Still Lake (kalimba plucks) / Woodland (piano with a wooden flute). **Tap the music note in either bar to turn music on or off.** A crossed-out note means music is off. The next tap uses your saved track. In Me you can preview each track for 12 seconds and choose one. Your choice travels with the exported progress JSON. Track and volume are separate preferences: `bgmVolume` is 0–100 and defaults to 100 (the tracks' tuned level; the slider only attenuates), changes apply live while dragging and are saved on release, and previews follow the slider. 0% is simply inaudible and does not switch the music off. Every piece is a four-bar chord progression (maj7 / m7 / 6 chords) played as an arpeggio with a sparse melody over a warm pad, synthesised live with Web Audio (decaying partials, procedural reverb, compressor and an independent volume node), with no audio files, no network and no licensing |
| Interface sounds | Short cues for taps, tab switches, correct and wrong answers and completion, synthesised live with Web Audio (`app/sfx.js`), with duplicate triggers within 60ms suppressed. **Me → Settings → Interface sounds** turns them off; it defaults to on. Browsers without Web Audio degrade silently and never throw |
| Resume | Each lesson and the current review batch keep separate positions. Resume from Today or the group list. When another tab updates progress, the older tab pauses saving. You can export scores before loading the latest progress. Backups exclude unfinished question positions and typed letters. Merge keeps local positions. Overwrite clears them. |
| Progress | `localStorage` holds group progress, mistakes, spaced-review schedules, an event log (capped at 2000) and game scores. Completing a group schedules items with no misses for the next day; successful reviews expand the interval to 1 / 3 / 7 / 14 / 30 / 90 / 180 days. Due cards and mistakes can be reviewed in batches, and schedules travel in progress exports and merge / overwrite imports. Content-pack upgrades preserve learner progress |

**Me → Course progress** shows completed groups by level. Open a level to browse its groups without moving your starting point. Merging backups keeps the local daily goal and combines distinct groups completed today. Overwriting restores the exported goal.

`preferences.uiLang` (default `zh`) and `meaningLang` are independent settings; both stay on the device and travel with the exported progress file. The `zh` and `en` dictionaries in `app/i18n.js` must have identical keys (checked by the domain tests), so any new interface string needs both languages. Finnish lemmas, glosses, IPA and example sentences are content and are never translated here.

## Content & data

- Runtime pack: `data/packs/a1-core.json`; browser-embedded copy: `app/data.js` (for `file://`)
- Group index: `data/groups.json` (currently 228 groups of 5 items)
- Editable seed: `data/content-source.mjs` (50 words / 35 sentences — the reviewed baseline)
- Human editing layer: `data/words.csv` (2,241 words), `data/sentences.csv` (151 sentences), UTF-8 BOM, opens in Excel / Numbers; the six `example_fi / example_zh / example_en / example_token / example_source / example_reviewStatus` columns hold one example per word, and `example_source=manual` protects a hand-edited sentence from regeneration
- Topic map: `data/topics.json`; import statistics and review backlog: `data/import/import-report.json`
- Source and license inventory: `data/sources.json`; content types: `src/types/content.ts`

B2 offers 86 words. C1 and C2 have five words each. These sample levels each have five sentences. Completion covers only the available material. Me shows the last export time and backup scope. Unfinished lesson positions stay in the current browser.

### Study plans and checkpoints

Today keeps unfinished work available and recommends short reviews after a break or a backlog. Time estimates use the median time per item from up to nine recent comparable tasks after three valid samples. Pauses and background time are excluded.

A practice check becomes available in course progress after five completed groups. Questions draw on finished groups, read chapters and the current journey stop. Checks prioritise missed items. The final answer saves your score. Compare answers, practise misses without changing that score, or start a new test. Checks do not issue stars or certify a CEFR level. Weekly details use the last 2,000 local events. Due recall counts sampled first attempts in quick review. New metrics start when the app begins collecting them.

A reminder appears after three study days without an export or after seven days with activity since the last export. Compare study days, completed texts and saved vocabulary before replacing a profile. Keep exported files somewhere safe.

### Reading and maintaining the Library

- Each chapter offers a grammar example and a key-word self-test. Familiarity estimates cover the chapter vocabulary list. Line-by-line listening waits for both variants in parallel mode. Use the arrow keys for adjacent lines, Space for playback outside controls and Escape to return.
- Supported browsers and home-screen apps check for updates after load, on resume and reconnection, and every 30 minutes while visible. When the download is ready, choose **Update now** to save progress and reload this tab. Unsubmitted input may be lost. Choose **Later** to keep studying or check manually under **Me → Settings → About**. About shows the online version and download status. Choose **Retry update** after an incomplete download. Checks look for newer releases even when an earlier one is waiting. Browsers can also activate the waiting release once all old tabs close.
- On HTTPS or localhost, save a chapter in the contents list or Aa menu. The first download stores the app shell and illustrations. Standard and spoken recordings are saved per chapter. Reopen the site offline after the success message. Supported browsers can add the site to the home screen. Removing audio keeps the reader and study records.
- Full dictionary artwork, other audio and sharing tools are outside the offline package. Browser storage can be evicted. Clearing site data also removes local progress. For local files, open the extracted package directly.

- Open an example from a linked word card and return to the same card. The shelf suggests stories based on completed groups.
- Tap a highlighted word to save it with its source line. Previous collections keep their own read and saved IDs in local progress and backups. Unavailable entries are excluded from active practice.
- Edit only the original stories in `data/library/arki.txt`. Each chapter contains a stable slug and titles, five study rows (!), scenes (@), parallel lines (optionally append | and a spoken variant after the English translation of dialogue), a glossary and three questions. Each question starts with the evidence line number, lists the answer before the distractors and ends with the Finnish prompt. Run `python3 scripts/build-library.py` to build `app/library.js`.
- These new stories and translations await language review. Only publish original or explicitly licensed material. Keep third-party textbooks, translations and recordings out of Git and Pages.

### Word table extension

The 2,868 source rows from `finnish_word_table.csv` include inflected words. The extension uses nominatives and first infinitives, keeps plural-only headwords and deduplicates normalized lemmas. Names, unresolved fragments and some vulgar terms remain outside the course. Estimated levels add 183 A1, 501 A2, 466 B1 and 81 B2 entries.

The `ft-` rows in `data/words.csv` form separate groups to preserve existing progress. AI-assisted glosses, examples and translations await human review. Several cards can highlight different words in one sentence. The manual source flag protects the text during rebuilds while `auto-derived` records its review status. New words use local diagrams and device speech. Picture-only games still require an actual image.

### Where the original A1–B1 vocabulary comes from

`data/import/finnish_A1-B1_vocabulary_database.xlsx` is a user-provided workbook with six sheets (960 headwords / 44 fixed expressions / 30 sentences / 6 dialogues / grammar index / usage notes). **Neither CEFR nor YKI publishes an official per-word vocabulary list**, and the workbook itself labels its level column "建议等级，非官方逐词CEFR定级" (suggested level, not an official per-word CEFR grading). Levels are therefore an in-house convention only.

The workbook contains only Finnish lemmas, Chinese glosses, part of speech, suggested level and topic. IPA, English glosses, stems, case tables, verb paradigms, illustrations and audio are all missing. The import pipeline fills those gaps:

```bash
node scripts/export-sheets.mjs        # XLSX -> six reviewable CSV snapshots (dependency-free OOXML reader)
node scripts/build-en-glosses.mjs     # zh -> en cache (committed; normal builds need no network)
node scripts/import-a1-b1.mjs         # merge into data/words.csv / data/sentences.csv
node scripts/import-atlas-images.mjs  # replace all illustrations with Word Atlas WebP (see below; required after a re-import)
node scripts/build-examples.mjs       # add one example per word (workbook -> sentence bank -> template)
node scripts/build-content.mjs && node scripts/build-groups.mjs
```

- English glosses come from `data/import/en-glosses.csv` (1,049 cached entries); `en-overrides.tsv` and `en-verbs.tsv` (166 hand-checked infinitives) fix machine-translation errors.
- Morphology comes from `data/import/kotus-sanalista-2024.tsv` (Kotus declension/conjugation class + consonant-gradation letter, CC BY 4.0; attribution in `KOTUS-NOTICE.txt`), expanded by `scripts/fi-morphology.mjs` into stems, six basic cases and verb-type 1–6 principal parts.
- The 50 reviewed words / 35 sentences keep their IDs and levels; duplicate lemmas are skipped. Imported IDs start with `x`, so re-running the importer is idempotent.
- `scripts/build-examples.mjs` fills one example per word in a fixed "workbook -> sentence bank -> template" order and stores `example_token` so the UI can highlight the inflected form. Template sentences are labelled as needing review in both the CSV and the app; rows with `example_source=manual` are never overwritten.
- Truly indeclinable words (Kotus 99, adverbs, conjunctions) show `—`; words whose paradigm could not be derived are labelled `paradigm pending` and also show `—` — they are **never** mislabelled as indeclinable.
- The whole pipeline is **deterministic**: `SOURCE.txt`, `import-report.json` and `csv-pack.mjs import` record SHA-256 hashes of their inputs rather than build timestamps. With unchanged inputs, two consecutive full rebuilds produce byte-identical output for all 15 generated files, so an empty `git diff` proves nothing drifted.

The CSV bridge is the recommended way to edit vocabulary. Rebuild the group index and embedded data afterwards:

```bash
node scripts/csv-pack.mjs export   # JSON pack -> CSV
# edit data/words.csv and data/sentences.csv
node scripts/csv-pack.mjs check    # validate only, writes nothing
node scripts/csv-pack.mjs import   # CSV -> JSON pack
node scripts/build-content.mjs && node scripts/build-groups.mjs && node scripts/validate-content.mjs --self-test
```

`csv-pack.mjs import` preserves human review status and checks for dangling senses, missing glosses and similar problems. Re-running `import-a1-b1.mjs` only regenerates the `x`-prefixed imported rows; hand-reviewed rows are untouched.

### One CSV row = one complete production unit

When adding vocabulary, fill in the word, glosses, morphology, illustration and audio in a single pass so the same batch never has to be reworked three times. New columns:

| Columns | Purpose |
| --- | --- |
| `image_path` / `image_status` / `image_source` / `image_license` / `image_reviewStatus` / `motif` | One image per sense; `ready` must point to a real file; review state is `pending` or `human-verified` |
| `audio_file` / `audio_source` / `audio_license` / `audio_duration` / `audio_reviewStatus` | One clip per word or sentence; an empty `audio_file` means "no clip yet" and the UI falls back to browser TTS |

Audio convention: put files at `assets/audio/<id>.mp3` (`ogg` / `m4a` / `wav` / `webm` also accepted), set `audio_source` to `tts` / `human` / `other`, record the licence, fill `audio_duration` in seconds (optional) and set `audio_reviewStatus` to `pending` / `human-verified`. **A declared file that does not exist, or a half-filled row, makes `csv-pack.mjs check`, `build-content.mjs` and `validate-content.mjs` fail instead of writing the pack.** Assets that still await human review only produce warnings.

Keep image and audio metadata in the CSV, not in `app/*.js` or `data/content-source.mjs`: the CSV is the authoritative editing layer and overrides the seed on every rebuild. Once clips are present the UI plays them automatically — no code changes needed.

### Illustrations (1,367 Word Atlas WebP paintings)

Four additional illustrations were created with built-in imagegen. See the [prompts and examples](data/import/original-illustrations.json). The following attribution and import process apply only to Word Atlas.

Only explicit mappings in `data/import/atlas-extension.json` enable images for extension words. Unillustrated entries keep their placeholders and stay out of image quizzes. Existing artwork stays pinned to published mappings across gloss edits.

Each of the 1,367 illustrated headwords has one `<id>.webp` (1,367 files, all distinct) sourced from the sibling **Word Atlas** project's `word-atlas-main/public/atlas/img/` (**CC BY 4.0**), mapped and copied by `scripts/import-atlas-images.mjs`. **No image-generation service is called and no credits are spent.** These 512 x 512 full-colour paintings are richer and higher-quality than the previous vector icons:

The importer looks for Word Atlas in `../word-atlas-main` and then `../../word-atlas-main` (the latter matches after moving the project under `SisuMind/`), or at an explicit `FI_WORD_ATLAS=/path/to/word-atlas-main` — no code changes needed.

```bash
node scripts/import-atlas-images.mjs          # replace all art by meaning + rewrite CSV + report + review page
node scripts/import-atlas-images.mjs --check  # verify only (uniqueness / files / byte drift)
```

| Requirement | How it is met |
| --- | --- |
| No repeated pictures | 1,367/1,367 WebP files have distinct SHA-256 hashes. When a synonym already owns the best image, the importer tries curated `ALTERNATES`, then Word Atlas synonym / family words, then same-topic same-level words — so one word gets one distinct picture |
| Uniform size | All source art is 512 x 512, copied as `<id>.webp`; the UI uses `object-fit: cover` for every image box, with square frames in memorize / choice / cloze / dictation and 1:1 option cards in listen / find-picture |
| Concisely reflects meaning | Resolution chain: curated override (101 numbers / pronouns / function words with no literal image) → exact English gloss → de-"to" / singular / de-parenthesis variants → Chinese gloss mapped to a Word Atlas sense. Function words and numerals use the closest concrete image (e.g. `kaksi` → a pair, `kolme` → a triangle, `minä` → oneself) |

**Themes:** WebP art carries its own background, so it is shown **as-is** in both light and dark themes; there is no `.dark.svg` swap. `picture()` in `app/main.js` uses the CSV path directly and theme changes no longer touch the image URL.

**Layout:** the WebP replacement also drove a responsive relayout of every image-bearing screen. Memorize / choice / cloze / dictation now use larger square art frames; the four listen options pair a full-bleed square painting with the Chinese/English meaning; find-picture still shows four text-only words until a correct pick, then fills the 1:1 card with the illustration and a legible word strip. Desktop keeps four cards in one row, phones (≤640px) use a 2×2 grid, and cards only scale down — no portrait strips, tiny letterboxed thumbnails or one-glyph-per-line labels.

**Provenance and attribution:** art comes from [Word Atlas](../../word-atlas-main) (content CC BY 4.0), credited as **Word Atlas contributors — CC BY 4.0** (licence: https://creativecommons.org/licenses/by/4.0/); images were only copied and renamed to Finnish word IDs, with no visual edits. This is recorded in `data/sources.json` and `data/import/atlas-image-report.json`. The report lists each image's source name, match method and SHA-256; **open `tools/illustration-review.html`** to filter by Finnish / Chinese / English / source name and by match method, and review each card (all are still `image_reviewStatus: pending`). All 1,367 WebP thumbnails (256px; shipped art is 512x512) are base64-inlined, so the page is fully self-contained: it works over `file://` or when only the single HTML file is published.

Output is deterministic: no timestamps, no randomness. With unchanged input, two consecutive runs produce byte-identical WebP files (1,367), CSV, report and review page. Re-running `import-a1-b1.mjs` resets imported image columns to `pending`, so this importer must always follow it in the rebuild chain. The legacy SVG generator `generate-illustrations.mjs` is kept only as a fallback and is no longer part of the default chain.

## Validation

```bash
node scripts/fi-morphology.mjs --self-test     # Finnish morphology rules (59 cases)
node scripts/validate-content.mjs --self-test  # content structure and level checks
node scripts/csv-pack.mjs --self-test          # CSV round-trip and negative cases
node scripts/import-a1-b1.mjs --dry-run        # report only, writes nothing
node scripts/test-flow.mjs                     # domain and practice-behavior tests
node scripts/import-atlas-images.mjs --check # 1,367 WebP: uniqueness / files / byte drift
node scripts/build-examples.mjs --check       # 2,241 examples: source / target token / determinism
node scripts/test-mobile.mjs --release --full-flow  # full desktop browser flow
node scripts/test-mobile.mjs --release --reader     # checkpoint, network loss and offline audio
node scripts/test-mobile.mjs --release         # startup recovery and critical flows (Chrome required)
node scripts/test-webkit.mjs --all             # run flow and layout checks with one build (macOS)
node scripts/test-webkit.mjs --flow            # full browser flow with isolated storage (macOS)
node scripts/test-mobile.mjs                   # find-image on phones (needs Node 22+ / local Chrome)
node scripts/test-webkit.mjs                   # all 6 modes + 8 game variants + tricky words + the mistake book in real WebKit (needs macOS + swiftc)
```

### Versioning

Open Me → Settings → About to see the app version and release notes. The vocabulary pack has a separate version. Use patch releases for fixes, minor releases for compatible features and major releases for breaking changes.

Prepend a dated, bilingual entry to [CHANGELOG.md](CHANGELOG.md), then run `node scripts/release.mjs --write` and commit both the log and the updated local page. CI checks release ordering and generates the same version, notes and commit ID in the page, service worker and `version.json`. Tag the published commit after verifying deployment.

GitHub Actions runs the morphology, content, CSV, example, library, learning-flow and Chrome release checks on pushes to `main`, pull requests targeting `main`, and manual dispatches (see `.github/workflows/quality.yml`).

Reproducibility check: rerun `export-sheets.mjs -> build-en-glosses.mjs -> import-a1-b1.mjs -> import-atlas-images.mjs -> build-examples.mjs -> build-content.mjs -> build-groups.mjs`; `git diff` should be empty because no generated file contains a timestamp. Any diff means an input snapshot or derivation rule changed and needs review.

Use a temporary Chrome profile when running `tests/browser-flow.html` manually. The test clears learning progress on the same origin.

`test-mobile.mjs` uses the DevTools Protocol to emulate genuine 1280 (desktop reference) / 641 (4-column breakpoint) / 390 / 360 / 320px viewports and dispatch **real touch events** (plain `--window-size` has a 500px floor in headless Chrome, so it cannot reproduce a phone). It asserts the 2-column grid, that long Finnish lemmas never stack one glyph per line, that the illustration is visible after a tap, and that every card's 1:1 square ratio — before AND after the flip — matches the desktop reference at each phone width. It prints `SKIP` and exits 0 when Node 22's `WebSocket` or a local Chrome is unavailable, so other environments stay green.

`test-webkit.mjs` covers the engine difference Chrome cannot see: it compiles `tests/webkit-find-image.swift` and runs three assertion pages inside a **WKWebView** (the layout engine behind iOS Safari and WeChat in-app browsers). WebKit keeps an anonymous flex box inside every `<button>` and inherits `align-items`, so children of a block button shrink-wrap to their content: the find-image faces once got four different widths (and four different heights), and the choice / match buttons were ~4px narrower than their grid column. Blink ignores `align-items` on a block button, which is why a Chrome-only suite stayed green.

- **Deep suite**: `tests/mobile-find-image.html` measures the four faces and the flipped box at 1280 / 641 / 390 / 360 / 320px, checks the listen grid column, and compares every phone ratio with the desktop 1:1 reference.
- **All-modes suite**: `tests/mobile-all-modes.html` seeds a paused session directly in one mode and covers choice / listen / findImage / match / cloze / dictation at 390 / 360 / 320px — horizontal overflow, one-glyph-per-line wrapping, alignment to the grid column, usable tap targets — and performs a **real interaction** (answer feedback / tile selection / hint reveal) so a painted-but-dead card cannot pass. Three dark-theme cases also assert that `<img>` keeps the same `.webp` path as the light theme rather than a variant or a placeholder fallback.

It prints `SKIP` and exits 0 off macOS or without `swiftc`.

## Project structure

```
index.html / preview.html     app entry and word-card prototype
app/data.js                   embedded content pack (window.FI_DATA)
app/grouping.js               grouping, question generation, scoring; recipes for the five music tracks
app/study.js                  starting group, level progress, review suggestions and stage rewards
app/i18n.js                   zh/en UI strings and mode/group/POS/case name maps
app/icons.js                  inline SVG icon set (Lucide-style, 24×24, currentColor)
app/games.js                  learned-item selection, five review games and targeted spelling
app/progress.js               badge criteria and review statistics by interval
app/progress-view.js          progress links, badge collection and memory charts
app/journey.js                city illustrations, postcards, study calendar and yearly summary
app/store.js                  local progress, import/export, preferences, game best scores
app/curriculum.js             sentence targets, bilingual feedback and optional A1 scenes
app/shell.js                  app shell: sticky top bar, tab navigation, global search, theme cycle, about dialog, splash and tour
app/sfx.js                    interface sounds (short Web Audio cues)
app/main.js                   UI and flow controller
app/coach.js                  study recommendations, estimated time, checks and reporting
app/report-view.js            weekly report and backup summary
app/pronunciation.js          shared Finnish pronunciation controls
app/offline.js                chapter recording downloads and removal
sw.js                         offline shell and ranged audio responses
manifest.webmanifest          installable app metadata
app/styles.css                Light / Dark / Cool / Warm palettes plus the shell, tour, Today and Me styles
app/bgm.js                    live synthesis (partials, pad, reverb, compressor, volume node), preview and switching of the five gentle tracks
app/share-card.js             responsive Canvas layout for journey, study and milestone cards
app/share-preview.js          preview, field selection, on-demand artwork, system sharing and PNG export
app/review-view.js             review queue and spaced-review view template
app/card-thumbs.js            build-time bundle of 1,371 embedded 180px WebP data URLs
data/                         content pack, groups, CSV files, topic map, source inventory
data/import/                  source XLSX, six CSV snapshots, en cache, Kotus list, import report
assets/illustrations/         finished illustrations (1,371 WebP, one per word)
assets/ui/                    interface artwork (splash lakeside aurora, article placeholder — AI-generated)
assets/audio/                 word, example and sentence clips (Google Cloud TTS)
tools/illustration-review.html  searchable self-contained review page for all 1,367 WebP images
scripts/xlsx-read.mjs         dependency-free XLSX reader (inlineStr / sharedStrings)
scripts/export-sheets.mjs     workbook -> six CSV snapshots
scripts/build-en-glosses.mjs  zh -> en translation cache
scripts/fi-morphology.mjs     Finnish morphology / IPA rule derivation
scripts/import-a1-b1.mjs      idempotent A1-B1 merge importer
scripts/import-atlas-images.mjs     Word Atlas WebP illustration importer (semantic matching)
scripts/build-examples.mjs          idempotent per-word example generator (workbook -> bank -> template)
scripts/generate-illustrations.mjs  legacy SVG generator (fallback only, not in default chain)
scripts/test-mobile.mjs       mobile find-image regression (CDP viewport + touch)
scripts/test-webkit.mjs       all-6-mode real-WKWebView regression (macOS)
scripts/                      other build, validation, CSV bridge and domain tests
tests/browser-flow.html       full browser regression
tests/mobile-find-image.html  find-image deep assertions (viewport / long words / real touch)
tests/mobile-all-modes.html   layout / interaction / theme assertions for all 6 modes
tests/game-layout.html        layout assertions for all 6 game variants and the mistake book
tests/webkit-find-image.swift WKWebView geometry probe (compiled by test-webkit.mjs)
```

## Known limitations

- The 1,371 illustrations include 1,367 Word Atlas images and four original WebP paintings (512 x 512 full-colour, one distinct image per word); the remaining 870 entries use placeholders. **All are still `image_reviewStatus: pending`** and need a human pass in `tools/illustration-review.html` before being marked `human-verified`. Numbers, pronouns and function words use the closest approximation (filter the review page by `override` / `topic` to focus on those), so their semantics may be imprecise.
- Original story clips live in `assets/audio/kuppi/`. Preview changes with `python3 scripts/build-library.py --dry-run`. With `google-cloud-texttospeech` installed and Google Application Default Credentials configured outside the repo, run `python3 scripts/build-library.py --generate-audio` to synthesize missing or damaged clips (billable). Text, voice or rate changes produce new filenames. Review old files and new recordings before publishing. The regular build validates clips offline.
- The current pack references 4,633 Google Cloud TTS clips (2,241 words, 2,241 examples and 151 sentences). The files ship with the repository, but every clip is still marked `audio_reviewStatus: pending` and needs a listening review before it can be marked `human-verified`. Items without a declared recording fall back to browser speech synthesis.
- **On imported rows the IPA, English glosses, stems, six basic cases and verb principal parts are all `auto-derived` rule output and have NOT been checked by a Finnish linguist — do not publish them as teaching material.** 800/930 imported lemmas had a Kotus class; the rest were inferred from word shape or marked `paradigm pending`. The workbook's levels are suggestions only.
- Imported sentences carry token chips without `senseId` / case annotation (the workbook has no interlinear glosses), so no CEFR gate is inferred from glosses.
- Colloquial (Puhekieli) variants, collocations and the grammar index are preserved in `data/import/*.csv` but not yet surfaced in the app.
- The group catalogue initially shows 20 groups per category, with incremental loading and an unfinished-only filter, so A1's 83 groups (69 word + 14 sentence) do not all fill the page at once.
- The five music tracks are generative light music (fixed chord progressions and arpeggio patterns, random melody notes and velocities), not recorded compositions: offline and licence-free, but the details differ every time and the timbre depends on the device. `FI.Bgm.renderOffline()` renders a track offline and returns its peak / RMS, which the tests use to prove nothing clips or falls silent; it always renders at 100%, measuring the recipe rather than the slider position. Volume uses its own `GainNode`, and `setVolume()` ramps with `setTargetAtTime` so dragging never interrupts the master fade-in. To use real recordings later, drop files into `assets/bgm/` and swap the synthesis graph in `app/bgm.js` for `<audio loop>` playback — the `FI.BGM_TRACKS` list and the Me UI stay as they are.
- `app/card-thumbs.js` is generated by `python3 scripts/build-card-thumbs.py` (requires Pillow): it shrinks the 1,371 illustrations to 180px WebP and embeds them as data URLs, so a `file://` canvas is never tainted and share cards always export with artwork. Re-run the script after the word pack or illustrations change.
- Share-card artwork keeps its Word Atlas CC BY 4.0 credit in the footer; sentence groups have no dedicated art and use a uniform speech-bubble glyph.
- No accounts, no backend, no automatic sync; moving to another device requires a JSON export / import.
- The two interface images in `assets/ui/` (the splash scene and the article placeholder) are AI-generated and stylistically different from the Word Atlas word illustrations. They are decorative only and carry no learning content, so replacing them with hand-made art or photographs changes nothing functionally.
- Do not rename the internal keys `finnish-learn:v1` (storage key) or `finnish-learn-progress` (export format), or existing progress and exported files become unreadable.

## License

Project source is MIT License — see [LICENSE](LICENSE). Third-party assets carry their own licences: **illustrations come from Word Atlas, content CC BY 4.0, credited to Word Atlas contributors** (licence: https://creativecommons.org/licenses/by/4.0/; images were only copied and renamed to word IDs). **The two interface images in `assets/ui/` (the splash scene and the article placeholder) are AI-generated originals**, cropped and converted to WebP for this project only. Legacy Lucide Icons v1.74.0 is ISC (`data/import/LUCIDE-NOTICE.txt`, only the fallback generator's glyph source), Kotus / Yle word lists are CC BY 4.0 (`data/import/KOTUS-NOTICE.txt`), and the user-provided A1–B1 workbook is used with the project owner's permission. Full inventory: `data/sources.json`.

### Graded short reads

Open **Library → Short reads** for 16 original texts with Chinese and English translations, 64 contextual glosses and comprehension checks. B2–C2 are previews. See the [curriculum inventory and expansion plan](docs/curriculum.md) for current coverage and outstanding work.
