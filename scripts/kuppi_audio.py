"""Generate or validate Finnish dialogue clips for the original Neljäs kuppi."""
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from pathlib import Path
import runpy
import time
from threading import Lock

# Share the Google client wrapper, MP3 checks and defaults with the vocabulary.
tts = runpy.run_path(str(Path(__file__).with_name('tts-generate.py')))
ROOT = tts['ROOT']
RATE = tts['DEFAULT_RATE']
VOICES = {
    '': 'Leda', 'Nora': 'Kore', 'Sami': 'Puck', 'Elli': 'Aoede',
    'Leena': 'Sulafat', 'Olli': 'Charon', 'Eetu': 'Fenrir',
    'Myyjä': 'Zephyr', 'Mies': 'Orus', 'Kuljettaja': 'Iapetus',
}


def jobs(book):
    for chapter in book['chapters']:
        for story in chapter['texts']:
            for line in story['lines']:
                voice = 'fi-FI-Chirp3-HD-' + VOICES[line['speaker']]
                for key, field in [('text', 'audio'), ('spoken', 'spokenAudio')]:
                    if key not in line:
                        continue
                    # Spell out clock times so a period isn't read as a decimal.
                    text = (line[key].replace('klo 17.30', 'kello seitsemäntoista kolmekymmentä')
                            .replace('15.30', 'viisitoista kolmekymmentä')
                            .replace('Kuva 5.', 'Kuva viisi.'))
                    ident = line['id'] + ('-spoken' if key == 'spoken' else '')
                    stamp = sha256(f'{voice}|{RATE}|{text}'.encode()).hexdigest()[:12]
                    path = f"assets/audio/kuppi/{chapter['id']}/{ident}-{stamp}.mp3"
                    yield line, field, dict(kind='story', id=ident, text=text, voice=voice,
                                            path=path, abs=ROOT / path)


def attach(book, generate=False, dry_run=False):
    entries = list(jobs(book))
    todo = [job for _, _, job in entries if not job['abs'].exists() or tts['clip_defect'](job['abs'])]
    print(f"{len(entries)} clips, {len(todo)} to generate, {sum(len(j['text']) for j in todo)} characters", flush=True)
    if dry_run:
        return
    if todo and not generate:
        raise ValueError('Missing or damaged story clips. Run scripts/build-library.py --generate-audio')
    if todo:
        from google.cloud import texttospeech
        client = texttospeech.TextToSpeechClient(transport='rest')
        available = {v.name for v in client.list_voices(language_code='fi-FI', timeout=20).voices}
        missing = {j['voice'] for j in todo} - available
        if missing:
            raise ValueError(f'Unavailable Finnish voices: {sorted(missing)}')

        # Pace requests even with a low-latency connection. Slow down and
        # resume after a quota window instead of repeating the whole book.
        lock = Lock()
        next_request = 0.0

        def create(job):
            nonlocal next_request
            for attempt in range(4):
                with lock:
                    time.sleep(max(0, next_request - time.monotonic()))
                    next_request = time.monotonic() + 0.65
                result = tts['run_job'](client, job, job['voice'], RATE,
                                        texttospeech.AudioEncoding.MP3, False, 0, False)
                if result['status'] != 'failed':
                    return
                error = result['error']
                if 'TooManyRequests' in error:
                    with lock:
                        next_request = time.monotonic() + 60
                elif 'PermissionDenied' in error or 'InvalidArgument' in error:
                    break
                else:
                    time.sleep(2 ** attempt)
            raise RuntimeError(f"{job['id']}: {error}")

        # A single request first catches auth or API problems before batching.
        create(todo[0])
        with ThreadPoolExecutor(max_workers=5) as pool:
            for n, _ in enumerate(pool.map(create, todo[1:]), 2):
                if n % 20 == 0 or n == len(todo):
                    print(f'{n}/{len(todo)}', flush=True)
    for line, field, job in entries:
        duration = tts['mp3_duration'](job['abs'])
        if not duration:
            raise ValueError(job['path'])
        line[field] = dict(path=job['path'], durationSec=duration, voice=job['voice'],
                           source='tts', reviewStatus='pending')
