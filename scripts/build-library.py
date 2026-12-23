#!/usr/bin/env python3
"""Parse Suomen Mastari 1 (data/library/suomen_mastari_1.md) into the structured
library pack used by the 文库 tab.

    python3 scripts/build-library.py [--report]

Outputs
    data/library/mastari1.json   structured content (chapters / texts / lines / vocab)
    app/library.js               classic-script bundle (window.FI_LIBRARY)

The markdown is a raw textbook extraction: speaker lines come in two shapes
(**Name:** and Name:), a few dialogue lines continue on the next line without a
speaker, `Lounaalla` sits at heading level 1, and the word lists are sometimes a
Finnish|Chinese table, sometimes plain lines, sometimes a two-column table whose
cells are both Finnish. Everything is normalised here; anything the parser had
to guess is listed by --report.
"""
import csv
import hashlib
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'data' / 'library' / 'suomen_mastari_1.md'
GLOSS = ROOT / 'data' / 'library' / 'mastari1-gloss.json'
GLOSS_EN = ROOT / 'data' / 'library' / 'mastari1-gloss-en.json'
TRANSLATIONS = ROOT / 'data' / 'library' / 'mastari1-translations.json'
OVERRIDES = ROOT / 'data' / 'library' / 'mastari1-overrides.json'
OUT_JSON = ROOT / 'data' / 'library' / 'mastari1.json'
OUT_JS = ROOT / 'app' / 'library.js'
WORDS = ROOT / 'data' / 'words.csv'
QUIZZES = ROOT / 'data' / 'library' / 'mastari1-questions.json'

SPEAKER_BOLD = re.compile(r'^\*\*([A-Za-zÄÖÅäöå]+):\*\*\s*(.*)$')
SPEAKER_PLAIN = re.compile(r'^([A-Za-zÄÖÅäöå]+):\s+(.*)$')
HEADING = re.compile(r'^(#{1,3})\s+(.+?)\s*$')
TRANSLIT = {'ä': 'a', 'ö': 'o', 'å': 'a', 'Ä': 'a', 'Ö': 'o', 'Å': 'a'}


def slug(text):
    out = ''.join(TRANSLIT.get(c, c) for c in text).lower()
    out = re.sub(r'[^a-z0-9]+', '-', out).strip('-')
    return out or 'x'


def split_sections(lines):
    """Yield (level, title, body_lines) for every markdown heading."""
    sections, cur = [], None
    for raw in lines:
        m = HEADING.match(raw)
        if m:
            cur = {'level': len(m.group(1)), 'title': m.group(2).strip(), 'body': []}
            sections.append(cur)
        elif cur is not None:
            cur['body'].append(raw)
    return sections


def parse_text_lines(body):
    """Split a text body into spoken lines and prose paragraphs.

    A line without a speaker prefix that directly follows a dialogue line (no
    blank line in between) continues that line; anything else is its own
    paragraph. Returns (lines, notes) where notes collects parser guesses.
    """
    out, notes = [], []
    prev_dialogue = False
    blank_since_prev = True
    for raw in body:
        line = re.sub(r'[*_`]', '', raw.strip())  # markdown emphasis in the source
        if not line:
            blank_since_prev = True
            continue
        m = SPEAKER_BOLD.match(line) or SPEAKER_PLAIN.match(line)
        if m:
            out.append({'speaker': m.group(1), 'text': m.group(2).strip()})
            prev_dialogue, blank_since_prev = True, False
            continue
        if prev_dialogue and not blank_since_prev:
            out[-1]['text'] += ' ' + line
            notes.append(f'continuation merged into {out[-1]["speaker"]}: {line[:40]}')
            continue
        out.append({'speaker': None, 'text': line})
        prev_dialogue, blank_since_prev = False, False
    return out, notes


def clean_cell(cell):
    bold = '**' in cell
    return re.sub(r'\s+', ' ', cell.replace('**', '')).strip(), bold


def parse_vocab(body, titles):
    """Return raw vocab cells.

    Three source shapes: a Finnish|Chinese table (chapter 1), plain lines
    (chapter 2) and a two-column table whose cells are both Finnish. Bold cells
    that repeat a text title are sub-headings inside the table and are dropped;
    a cell ending in "=" takes the next row's first cell as its explanation.
    """
    rows = [x.strip() for x in body if x.strip()]
    if not rows:
        return []
    table = [r for r in rows if r.startswith('|')]
    bilingual = bool(table) and '芬兰语' in table[0]
    lower_titles = {t.lower() for t in titles}
    if bilingual:
        # Chapter 1 is the only table that already carries Chinese glosses.
        entries = []
        for row in table:
            parts = [clean_cell(c)[0] for c in row.strip('|').split('|')]
            if len(parts) < 2 or all(set(c) <= set('-: ') for c in parts):
                continue
            if parts[0] in ('芬兰语', ''):
                continue
            entries.append({'raw': parts[0], 'standard': '', 'zh': parts[1]})
        return entries
    rows_cells = []
    for row in rows:
        if row.startswith('|'):
            parts = [clean_cell(c) for c in row.strip('|').split('|')]
            if all(set(c) <= set('-: ') for c in (p[0] for p in parts)):
                continue  # |---|---|
            rows_cells.append(parts)
        else:
            rows_cells.append([clean_cell(row)])
    entries = []
    pending = None
    for parts in rows_cells:
        for idx, (cell, bold) in enumerate(parts):
            if not cell or cell.startswith('•'):
                continue  # legend line
            if pending is not None and idx == 0:
                # A cell that ended in "=" takes the next row's first cell as
                # its explanation (the textbook wraps it onto the next line).
                pending['standard'] = cell
                entries.append(pending)
                pending = None
                continue
            if bold and cell.lower() in lower_titles:
                continue  # bold sub-heading naming a text
            if cell.endswith('='):
                pending = {'raw': cell[:-1].strip(), 'standard': '', 'zh': ''}
                continue
            head, sep, standard = cell.partition('=')
            entries.append({'raw': head.strip(), 'standard': standard.strip(), 'zh': ''})
    if pending is not None:
        entries.append(pending)
    return entries


def normalise_entry(entry):
    """Split a raw cell into display form / standard form / colloquial flag.

    The display form keeps the textbook's own notation (`G + kanssa`,
    `mennä (3) katsomaan`, `maistua (1) + lta/ltä`); only the puhekieli marker
    is lifted out into a flag.
    """
    raw = entry['raw']
    colloquial = bool(re.search(r'[•*]', raw))

    def strip_marks(text):
        text = text.replace('•', '').replace('*', '')
        text = re.sub(r'\(\s*\)', '', text)
        return re.sub(r'\s+', ' ', text).strip()

    return {
        'fi': strip_marks(raw),
        'zh': entry.get('zh', '').strip(),
        'standard': strip_marks(entry.get('standard', '')),
        'colloquial': colloquial,
    }


def require_bilingual(item, location):
    if not all(isinstance(item.get(lang), str) and item[lang].strip() for lang in ('zh', 'en')):
        raise ValueError(f"Missing Chinese or English in {location}")


def main():
    report = '--report' in sys.argv
    lines = SRC.read_text(encoding='utf-8').split('\n')
    sections = split_sections(lines)

    overrides = json.loads(OVERRIDES.read_text(encoding='utf-8')) if OVERRIDES.exists() else {}
    gloss = json.loads(GLOSS.read_text(encoding='utf-8')) if GLOSS.exists() else {}
    gloss_en_data = json.loads(GLOSS_EN.read_text(encoding='utf-8')) if GLOSS_EN.exists() else {}
    gloss_en = gloss_en_data.get('entries', {})
    translations = json.loads(TRANSLATIONS.read_text(encoding='utf-8')) if TRANSLATIONS.exists() else {}
    pack = {r['lemma'].lower(): r for r in csv.DictReader(WORDS.open(encoding='utf-8-sig'))}
    quizzes = json.loads(QUIZZES.read_text(encoding='utf-8'))

    chapters, cur, notes = [], None, []
    last_text = None
    # Text titles per chapter, so bold sub-headings inside a word table can be
    # recognised and dropped before the table is parsed.
    titles_by_chapter, probe = {}, None
    for sec in sections:
        if sec['title'].startswith('Chapter'):
            num = re.search(r'\d+', sec['title'])
            probe = f'ch{num.group(0) if num else len(titles_by_chapter)}'
            titles_by_chapter[probe] = set()
        elif probe is not None and sec['title'] not in ('Vocabulary', 'Sanasto'):
            titles_by_chapter[probe].add(sec['title'])
    for sec in sections:
        title = sec['title']
        if title.startswith('Chapter'):
            num = re.search(r'\d+', title)
            cur = {'id': f'ch{num.group(0) if num else len(chapters)}',
                   'title': title.rstrip(':'), 'texts': [], 'vocab': []}
            chapters.append(cur)
            last_text = None
            continue
        if cur is None:
            continue
        if title in ('Vocabulary', 'Sanasto'):
            for raw in parse_vocab(sec['body'], titles_by_chapter.get(cur['id'], set())):
                entry = normalise_entry(raw)
                if not entry['fi']:
                    continue
                cur['vocab'].append(entry)
            # The text directly above a Sanasto block is the colloquial one.
            if title == 'Sanasto' and last_text is not None:
                last_text['kind'] = overrides.get('kind', {}).get(last_text['title'], 'dialogue')
            continue
        parsed, n = parse_text_lines(sec['body'])
        notes += [f'{cur["title"]} / {title}: {x}' for x in n]
        kind = overrides.get('kind', {}).get(title) or ('bio' if cur['id'] == 'ch0' else 'text')
        text = {
            'id': f'{cur["id"]}-{slug(title)}',
            'title': title,
            'kind': kind,
            'lines': parsed,
        }
        # Unlabelled first-person paragraphs still have an author; the override
        # file names them so the audio can use that character's voice.
        for idx, name in (overrides.get('speakers', {}).get(text['id']) or {}).items():
            if int(idx) < len(text['lines']):
                text['lines'][int(idx)]['speaker'] = name
        cur['texts'].append(text)
        last_text = text

    # Vocab: a hand-written gloss wins, then the word pack. Colloquial entries
    # link to their standard form's card so the learner lands on the real word.
    misses = []
    for ch in chapters:
        # The introductory profiles have no glossary in the source. Later
        # chapters sometimes list the same term under two subheadings.
        for term in overrides.get('additionalVocab', {}).get(ch['id'], []):
            ch['vocab'].append(normalise_entry({'raw': term}))
        unique = {}
        for entry in ch['vocab']:
            key = (entry['fi'].casefold(), entry['standard'].casefold())
            unique.setdefault(key, entry)
        ch['vocab'] = list(unique.values())
        for entry in ch['vocab']:
            candidates = []
            for raw in (entry['standard'], entry['fi']):
                # A single verb can have a conjugation class, e.g. seisoa (1).
                lemma = re.sub(r'\s*\(\d\)$', '', raw)
                if lemma and not re.search(r'[\s()+/]', lemma):
                    candidates.append(lemma.lower())
            row = next((pack[c] for c in candidates if c in pack), None)
            key = f"{entry['fi']}|{entry['standard']}" if entry['standard'] else entry['fi']
            # Never translate a phrase using just its first word. Keep the
            # chapter and standard variant in the identity of a review card.
            entry['id'] = f"lib:mastari1:{ch['id']}:{key}"
            chapter_key = f"{ch['id']}:{key}"
            zh = gloss.get(chapter_key) or gloss.get(key) or gloss.get(entry['fi']) or entry['zh']
            if zh:
                entry['zh'] = zh
            elif row:
                entry['zh'] = row['sense_zh'].split('；')[0]
            en = gloss_en.get(chapter_key) or gloss_en.get(key) or gloss_en.get(entry['fi'])
            if en:
                entry['en'] = en
                entry['enReviewStatus'] = gloss_en_data.get('status', 'draft')
            elif row and row.get('sense_en'):
                entry['en'] = row['sense_en'].split('；')[0]
                entry['enReviewStatus'] = 'auto-derived'
            if row:
                # Identical pronunciation, different dictionary sense here
                # (another, using the card, apartment viewing).
                if chapter_key in {'ch3:toinen', 'ch4:sillä', 'ch6:näyttö'}:
                    entry['audioWordId'] = row['id']
                else:
                    entry['wordId'] = row['id']
            if not entry['zh']:
                misses.append(entry['fi'])

    # Line ids (stable, used for audio and read state). Audio metadata written
    # by scripts/tts-library.py survives a rebuild as long as the line text is
    # unchanged.
    prev_audio = {}
    if OUT_JSON.exists():
        try:
            old = json.loads(OUT_JSON.read_text(encoding='utf-8'))
            for ch in old.get('chapters', []):
                for text in ch.get('texts', []):
                    for line in text.get('lines', []):
                        if line.get('audio'):
                            prev_audio[(line['id'], line['text'])] = line['audio']
        except (json.JSONDecodeError, KeyError):
            pass
    for ch in chapters:
        for text in ch['texts']:
            for i, line in enumerate(text['lines'], 1):
                line['id'] = f'{text["id"]}-{i:02d}'
                audio = prev_audio.get((line['id'], line['text']))
                if audio:
                    line['audio'] = audio
            translation = translations[text['id']]
            source = '\n'.join(line['text'] for line in text['lines'])
            if translation['sourceSha256'] != hashlib.sha256(source.encode()).hexdigest():
                raise ValueError(f"Check translations and questions after editing {text['id']}")
            text['titleTranslation'] = translation['title']
            require_bilingual(text['titleTranslation'], text['id'])
            text['translationStatus'] = translation['status']
            line_ids = {line['id'] for line in text['lines']}
            if set(translation['lines']) != line_ids:
                raise ValueError(f"Translation lines do not match {text['id']}")
            for line in text['lines']:
                line['translation'] = translation['lines'][line['id']]
                require_bilingual(line['translation'], line['id'])
            text['questions'] = quizzes[text['id']]
            if not 2 <= len(text['questions']) <= 3:
                raise ValueError(f"Expected 2 or 3 questions in {text['id']}")
            for question in text['questions']:
                require_bilingual(question, text['id'])
                options = question['options']
                if (question['lineId'] not in line_ids or not isinstance(options, list)
                        or len(options) != 3 or question['answer'] not in options
                        or not all(isinstance(o, str) and o.strip() for o in options)
                        or len(set(options)) != len(options)):
                    raise ValueError(f"Invalid question in {text['id']}")

    total_lines = sum(len(t['lines']) for c in chapters for t in c['texts'])
    total_vocab = sum(len(c['vocab']) for c in chapters)
    missing_english = sum(not entry.get('en') for c in chapters for entry in c['vocab'])
    auto_english = sum(entry.get('enReviewStatus') == 'auto-derived' for c in chapters for entry in c['vocab'])
    if misses or missing_english:
        raise ValueError(f"Missing Chinese glosses: {misses}, missing English: {missing_english}")
    # Only index whole surface forms attested in this book. Form-to-lemma
    # matches here are book-specific (e.g. 'voi' means 'can' in chapter 9).
    forms = json.loads((GLOSS.parent / 'mastari1-forms.json').read_text(encoding='utf-8'))
    tokens = {token for c in chapters for text in c['texts'] for line in text['lines']
              for token in re.findall(r'[\w-]+', line['text'].lower())}
    word_forms = {}
    for lemma, surfaces in forms.items():
        if lemma not in pack or not surfaces:
            raise ValueError(f'Invalid library lemma: {lemma}')
        for token in surfaces:
            if token not in tokens or token in word_forms:
                raise ValueError(f'Missing or ambiguous library word form: {token}')
            word_forms[token] = pack[lemma]['id']

    payload = {
        'format': 'finnish-learn-library',
        'schema': 2,
        'id': 'mastari1',
        'title': 'Suomen Mastari 1',
        'source': 'data/library/suomen_mastari_1.md',
        'chapters': chapters,
        'wordForms': word_forms,
    }
    OUT_JSON.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    OUT_JS.write_text(
        '/* Generated by scripts/build-library.py — do not edit by hand. */\n'
        '(function () {\n'
        '  window.FI_LIBRARY = ' + json.dumps(payload, ensure_ascii=False) + '\n'
        '})()\n',
        encoding='utf-8',
    )

    print(f'chapters {len(chapters)} · texts {sum(len(c["texts"]) for c in chapters)} '
          f'· lines {total_lines} · vocab {total_vocab}')
    print(f'bilingual lines {total_lines} · bilingual vocabulary {total_vocab}')
    print(f'auto-derived English glosses {auto_english}/{total_vocab}')
    print('reading questions', sum(len(t['questions']) for c in chapters for t in c['texts']))
    kinds = {}
    for c in chapters:
        for t in c['texts']:
            kinds[t['kind']] = kinds.get(t['kind'], 0) + 1
    print('kinds', kinds)
    print(f'vocab without Chinese: {len(misses)}')
    if report:
        for n in notes:
            print('  note:', n)
        print('  misses:', ', '.join(misses[:60]))


if __name__ == '__main__':
    main()
