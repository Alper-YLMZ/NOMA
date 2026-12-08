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
