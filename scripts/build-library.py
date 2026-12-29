"""Build the original A1 collection from a single source file."""
import csv
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = 'data/library/arki.txt'
with (ROOT / 'data/words.csv').open(encoding='utf-8-sig') as stream:
    words = {w['lemma']: w['id'] for w in csv.DictReader(stream)}


def fields(row, size, sep='|'):
    parts = row.split(sep)
    if len(parts) != size or not all(p.strip() for p in parts):
        raise ValueError(f'Expected {size} fields in {row}')
    return parts


def languages(row):
    fi, zh, en = fields(row, 3)
    return dict(fi=fi, zh=zh, en=en)


def build():
    chapters, forms, ids = [], {}, set()
    for index, block in enumerate((ROOT / SOURCE).read_text(encoding='utf8').strip().split('\n\n')):
        head, *rows, glossary, q1, q2, q3 = block.splitlines()
        notes = {}
        for part in ('goal', 'pattern', 'usage', 'exercise', 'solution'):
            if not rows or not rows[0].startswith('!'):
                raise ValueError(f'Missing {part} in {head}')
            notes[part] = languages(rows.pop(0)[1:])
        slug, title, zh, en = fields(head, 4)
        if not re.fullmatch('[a-z]+', slug) or slug in ids or len(rows) < 3:
            raise ValueError(head)
        ids.add(slug)
        key = 'kuppi-' + slug
        lines, vocab, questions = [], [], []
        scene = None
        for row in rows:
            if row.startswith('@'):
                if scene:
                    raise ValueError(f'Empty scene in {head}')
                scene = languages(row[1:])
                continue
            i = len(lines) + 1
            speaker, sep, rest = row.partition('|')
            if not sep:
                raise ValueError(row)
            fi, cn, eng, *spoken = fields(rest, 4 if rest.count('|') == 3 else 3)
            if spoken and (not speaker or spoken[0] == fi):
                raise ValueError(f'Invalid spoken variant in {row}')
            lines.append(dict(id=f'{key}-{i:02}', speaker=speaker, text=fi,
                              translation=dict(zh=cn, en=eng)))
            if spoken:
                lines[-1]['spoken'] = spoken[0]
            if scene:
                lines[-1]['scene'] = scene
                scene = None
        if scene or not lines or not lines[0].get('scene'):
            raise ValueError(f'Check scene headings in {head}')
        tokens = set(re.findall(r'[\w-]+', ' '.join(line['text'].lower() for line in lines)))
        for item in glossary.split('|'):
            term, cn, eng = fields(item, 3, ':')
            lemma, _, form = term.partition('=')
            form = form or lemma
            if not set(form.split()) <= tokens or any(v['fi'] == lemma for v in vocab):
                raise ValueError(item)
            entry = dict(id=f'lib:kuppi:{slug}:{lemma}', fi=lemma, zh=cn, en=eng,
                         surface=form, standard='', colloquial=False, enReviewStatus='draft')
            # Avoid links to a different sense, e.g. glassware vs window glass.
            # The dictionary explicitly includes "fetch" and "back". Keep
            # their contextual translations on reading cards. In the bus dialogue
            # "jäädä pois" means getting off, not staying. Keep this gloss
            # independent of the new single-word card for "jäädä".
            if lemma in words and lemma not in {'lasi', 'tunti', 'nuori', 'ottaa', 'jäädä'}:
                entry['wordId'] = words[lemma]
                if forms.setdefault(form, words[lemma]) != words[lemma]:
                    raise ValueError(form)
            vocab.append(entry)
        for j, row in enumerate((q1, q2, q3)):
            n, cn, eng, answer, b, c, prompt = fields(row, 7)
            options = [answer, b, c]
            if len(set(options)) != 3 or not 1 <= int(n) <= len(lines):
                raise ValueError(row)
            offset = (index + j + 1) % 3
            questions.append(dict(fi=prompt, lineId=lines[int(n)-1]['id'], zh=cn, en=eng,
                                  options=options[offset:]+options[:offset], answer=answer))
        story = dict(id=key, title=title, titleTranslation=dict(zh=zh, en=en),
                     kind='dialogue', lines=lines, study=notes,
                     questions=questions, translationStatus='draft')
        chapters.append(dict(id=key, title=title, texts=[story], vocab=vocab))
    return dict(format='finnish-learn-library', schema=2, id='kuppi', title='Neljäs kuppi',
                source=SOURCE, chapters=chapters, wordForms=forms)


if __name__ == '__main__':
    import argparse
    from kuppi_audio import attach

    parser = argparse.ArgumentParser()
    parser.add_argument('--generate-audio', action='store_true', help='Synthesize new or changed lines using Google Cloud TTS')
    parser.add_argument('--dry-run', action='store_true', help='List required audio work without writing or calling Google')
    args = parser.parse_args()
    book = build()
    attach(book, args.generate_audio, args.dry_run)
    if args.dry_run:
        raise SystemExit(0)
    # Match the browser's URL deduplication. Shared dialogue recordings
    # count once per chapter even if both registers use the same clip.
    for chapter in book['chapters']:
        for text in chapter['texts']:
            paths = {line[k]['path'] for line in text['lines']
                     for k in ('audio', 'spokenAudio') if line.get(k)}
            text['audioBytes'] = sum((ROOT / path).stat().st_size for path in paths)
    payload = json.dumps(book, ensure_ascii=False, indent=2)
    (ROOT / 'app/library.js').write_text('// Generated by scripts/build-library.py\nwindow.FI_LIBRARY = ' + payload + '\n', encoding='utf8')
    print(len(book['chapters']), 'stories,', len(book['wordForms']), 'linked forms')
