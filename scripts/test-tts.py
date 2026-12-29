"""Offline regression checks for batch speech generation. No key or Google SDK required."""
import json
import runpy
from argparse import Namespace
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import Mock, patch

tts = runpy.run_path(str(Path(__file__).with_name("tts-generate.py")))


class QuotaExceeded(Exception):
    code = 429


class SpeechTests(unittest.TestCase):
    def test_rate_limit_and_shared_cooldown(self):
        clock = Mock()
        clock.monotonic.side_effect = [0, 0, 0, 0.5, 1, 2, 3, 11]
        with patch.dict(tts["run_job"].__globals__, time=clock):
            pacer = tts["RequestPacer"](120)
            pacer.wait()
            pacer.wait()
            clock.sleep.assert_called_once_with(0.5)
            pacer.pause(10)
            pacer.pause(1)
            pacer.wait()
            clock.sleep.assert_called_with(8)

    def test_filtered_batch_preserves_other_clips(self):
        args = Namespace(voice="voice", rate=0.9, ssml=True, manifest_only=False,
                         kind=["word"], level=None, id=["test"], limit=None)
        with TemporaryDirectory() as directory:
            path = Path(directory) / "manifest.json"
            old = {"kind": "example", "id": "test", "text": "Keep me."}
            original = {"voice": "voice", "languageCode": "fi-FI", "speakingRate": 0.9,
                        "ssmlKinds": ["example", "sentence"], "clips": [old]}
            path.write_text(json.dumps(original))
            item = dict(kind="word", id="test", cefr="A1", text="koe", path="test.mp3", abs=path)
            with patch.dict(tts["write_manifest"].__globals__, mp3_duration=lambda _: 1,
                            review_status_lookup=lambda _: {}):
                for _ in range(2):
                    tts["write_manifest"]([], [item], [], args, path)
            clips = json.loads(path.read_text())["clips"]
            self.assertEqual(len(clips), 2)
            self.assertEqual(clips[0], old)
            self.assertEqual(clips[1]["text"], "koe")

    def test_retry_after_quota_and_skip_cached_audio(self):
        with TemporaryDirectory() as directory:
            path = Path(directory) / "test.mp3"
            pacer = Mock()
            synth = Mock(side_effect=[QuotaExceeded(), None])
            job = {"abs": path, "path": path.name}
            with patch.dict(tts["run_job"].__globals__, synthesize=synth, clip_defect=lambda _: None):
                def run():
                    return tts["run_job"](None, job, "voice", 1, None, False, 1, False, pacer)
                self.assertEqual(run()["status"], "created")
                pacer.pause.assert_called_once_with(10)
                path.write_bytes(b"cached")
                self.assertEqual(run()["status"], "skipped")
                self.assertEqual(pacer.wait.call_count, 2)
                self.assertEqual(synth.call_count, 2)


if __name__ == "__main__":
    unittest.main()
