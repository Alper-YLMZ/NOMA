import gzip
import io
import json
from pathlib import Path
import tempfile
import time
import unittest
from unittest.mock import patch, Mock
from backend.diagnostics import Journal, prune
from backend.engine import Engine
from backend.thermal import ThermalController

CATALOGUE = json.loads(
    (Path(__file__).parents[1] / "backend/catalogue.json").read_text(encoding="utf-8")
)


class FakeGovernor:
    def __init__(self, *args):
        self.reason = None
        self.paused_seconds = 0
        self.throttled_seconds = 0

    def finish(self):
        pass


def response(text, count, finish):
    chunks = [
        {
            "timings": {"predicted_n": count},
            "choices": [{"delta": {"content": text}, "finish_reason": finish}],
        },
        {"usage": {"completion_tokens": count, "prompt_tokens": 12}, "choices": []},
    ]
    return io.BytesIO(
        ("".join("data: " + json.dumps(c) + "\n\n" for c in chunks) + "data: [DONE]\n\n").encode()
    )


class CompletionTests(unittest.TestCase):
    def setUp(self):
        self.engine = Engine(Path(tempfile.gettempdir()), CATALOGUE)
        self.engine.model_spec = CATALOGUE["models"]["ministral-3b"]

    def tearDown(self):
        self.engine.guard.close()

    def test_physical_context_limit_resumes_without_mode_ceiling(self):
        payload = [{"role": "system", "content": "NOMA"}, {"role": "user", "content": "Code"}]
        responses = [response("abc", 3, "length"), response("def", 2, "stop")]
        with (
            patch.object(self.engine, "bounded_messages", return_value=(payload, False, 3000)),
            patch.object(self.engine, "_continuation", return_value=(payload, 2500)) as resume,
            patch.object(self.engine, "request", side_effect=responses) as request,
            patch("backend.engine.Governor", FakeGovernor),
        ):
            events = []
            stats = self.engine.stream(
                [{"role": "user", "content": "Code"}], "instant", lambda e, d: events.append((e, d))
            )
        self.assertEqual(stats["tokens"], 5)
        self.assertEqual(stats["segments"], 2)
        self.assertEqual(stats["finish_cause"], "model_stop")
        resume.assert_called_once()
        self.assertEqual(request.call_args_list[0].args[1]["max_tokens"], 3000)
        self.assertIsNone(request.call_args.kwargs["timeout"])
        self.assertEqual("".join(d["text"] for e, d in events if e == "token"), "abcdef")

    def test_api_requested_token_limit_is_still_respected(self):
        payload = [{"role": "user", "content": "Code"}]
        with (
            patch.object(self.engine, "bounded_messages", return_value=(payload, False, 3000)),
            patch.object(self.engine, "_continuation") as resume,
            patch.object(self.engine, "request", return_value=response("abc", 3, "length")),
            patch("backend.engine.Governor", FakeGovernor),
        ):
            result = self.engine.stream(payload, "instant", lambda *_: None, max_tokens=3)
        resume.assert_not_called()
        self.assertEqual(result["finish_cause"], "client_token_limit")

    def test_model_stop_inside_code_block_attempts_structural_continuation(self):
        payload = [{"role": "user", "content": "Code"}]
        with (
            patch.object(self.engine, "bounded_messages", return_value=(payload, False, 3000)),
            patch.object(self.engine, "_continuation", return_value=(payload, 2500)) as resume,
            patch.object(
                self.engine,
                "request",
                side_effect=[
                    response("```python\nprint(1)", 12, "stop"),
                    response("\n```", 3, "stop"),
                ],
            ),
            patch("backend.engine.Governor", FakeGovernor),
        ):
            result = self.engine.stream(payload, "instant", lambda *_: None)
        self.assertEqual(result["segments"], 2)
        resume.assert_called_once()

    def test_thermal_hysteresis_has_no_elapsed_time_cutoff(self):
        policy = ThermalController()
        s = {"sampled_at": time.time(), "gpu_c": 84}
        self.assertEqual(policy.evaluate(s, 85, 83), 0)
        s["gpu_c"] = 79
        self.assertEqual(policy.evaluate(s, 85, 83), 0)
        s["gpu_c"] = 70
        self.assertEqual(policy.evaluate(s, 85, 83), 1)
        s["gpu_c"] = 78
        self.assertEqual(policy.evaluate(s, 85, 83), 0.5)

    def test_journal_completes_and_keeps_token_counter_provenance(self):
        with tempfile.TemporaryDirectory() as folder:
            j = Journal(folder, {"model": "test"})
            j.record("tokens", first=1, last=3, source="engine_timings")
            state = j.finish({"tokens": 3})
            rows = [
                json.loads(line)
                for line in gzip.decompress(j.path.read_bytes()).decode().splitlines()
            ]
            self.assertTrue(state["complete"])
            self.assertEqual(rows[1]["last"], 3)
            self.assertEqual(rows[-1]["event"], "end")

    def test_pruning_only_touches_completed_owned_files(self):
        with tempfile.TemporaryDirectory() as folder:
            p = Path(folder)
            other = p / "user.jsonl.gz"
            other.write_text("keep")
            part = p / ("a" * 32 + ".jsonl.gz.part")
            part.write_text("active")
            done = p / ("b" * 32 + ".jsonl.gz")
            done.write_text("expired")
            prune(p, 30, maximum=0)
            self.assertTrue(other.exists())
            self.assertTrue(part.exists())
            self.assertFalse(done.exists())

    def test_active_journal_is_excluded_from_quota_pruning(self):
        with tempfile.TemporaryDirectory() as folder:
            key = "c" * 32
            path = Path(folder) / (key + ".jsonl.gz")
            path.write_bytes(b"active")
            prune(folder, 30, active=key, maximum=0)
            self.assertTrue(path.exists())

    def test_stalled_journal_writer_cannot_block_completion_indefinitely(self):
        journal = Journal(tempfile.gettempdir(), {}, enabled=False)
        journal.thread = Mock()
        journal.thread.is_alive.return_value = True
        with patch("backend.diagnostics.time.monotonic", side_effect=[0, 6, 6]):
            state = journal.finish({})
        journal.thread.join.assert_called_once_with(timeout=0)
        self.assertEqual(state["error"], "WriterTimeout")
        self.assertFalse(state["complete"])


if __name__ == "__main__":
    unittest.main()
