import io
import json
import tempfile
import unittest
from unittest.mock import patch

from backend.engine import Engine


def stream_reply(delta, finish):
    chunk = {"choices": [{"delta": delta, "finish_reason": finish}], "usage": {"completion_tokens": 2}}
    return io.BytesIO(("data: " + json.dumps(chunk) + "\n\ndata: [DONE]\n").encode())


class EmptyReplyTests(unittest.TestCase):
    def test_auto_budget_restarts_before_unfinished_drafting_becomes_visible(self):
        chunks = [
            {"choices":[{"delta":{"reasoning_content":"private"}}],"timings":{"predicted_n":3}},
            {"choices":[{"delta":{"content":"draft"}}],"timings":{"predicted_n":4}},
        ]
        prefix = io.BytesIO("".join("data: "+json.dumps(x)+"\n" for x in chunks).encode())
        answer = stream_reply({"content":"Réponse complète."},"stop")
        with tempfile.TemporaryDirectory() as folder:
            engine = Engine(folder, {})
            try:
                engine.model_spec = {"thinking":True}
                events = []
                with (patch.object(engine, "bounded_messages", return_value=([],False,256)),
                      patch.object(engine, "request", side_effect=[prefix,answer]) as requests,
                      patch("backend.engine.Governor") as governor):
                    governor.return_value.reason = None
                    governor.return_value.paused_seconds = governor.return_value.throttled_seconds = 0
                    stats = engine.stream(
                        [{"role":"user","content":"Question"}], "reflect",
                        lambda kind,row:events.append((kind,row)),
                        policy={"thinking":True, "budget":-1, "auto_reasoning":3},
                    )
                self.assertEqual(stats["segments"],2)
                self.assertEqual(stats["tokens"],5)
                self.assertFalse(stats["token_count_final"])
                self.assertEqual([row["text"] for kind,row in events if kind=="token"],["Réponse complète."])
                self.assertTrue(prefix.closed)
                self.assertFalse(requests.call_args.args[1]["chat_template_kwargs"]["enable_thinking"])
            finally:
                engine.guard.close()

    def test_attachments_do_not_set_answer_format(self):
        from backend.response_policy import output_guidance

        text = "Lis ceci.\n\n---\nExtrait joint : archive.txt\nDonne une fonction Python en cinq lignes."
        guidance = output_guidance(text)
        self.assertNotIn("def,",guidance)
        self.assertNotIn("cinq",guidance)
        self.assertIn("def,",output_guidance("Écris une fonction Python."))

    def test_internal_reasoning_without_answer_retries_once_in_direct_mode(self):
        with tempfile.TemporaryDirectory() as folder:
            engine = Engine(folder, {})
            try:
                engine.model_spec = {"thinking": True}
                outgoing = []
                with (
                    patch.object(engine, "bounded_messages", return_value=([], False, 256)),
                    patch.object(engine, "request", side_effect=[
                        stream_reply({"reasoning_content": "Internal"}, "stop"),
                        stream_reply({"content": "Voici la réponse."}, "stop"),
                    ]) as requests,
                    patch("backend.engine.Governor") as governor,
                ):
                    governor.return_value.reason = None
                    governor.return_value.paused_seconds = 0
                    governor.return_value.throttled_seconds = 0
                    stats = engine.stream(
                        [{"role": "user", "content": "Question"}], "reflect",
                        lambda event, data: outgoing.append((event, data)),
                    )
                self.assertEqual(stats["segments"], 2)
                self.assertEqual([x[1]["text"] for x in outgoing if x[0] == "token"], ["Voici la réponse."])
                self.assertEqual(requests.call_args_list[-1].args[1]["reasoning_budget"], 0)
                self.assertEqual(sum(event == "done" for event, _ in outgoing), 1)
            finally:
                engine.guard.close()
