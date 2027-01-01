"""The local language choice is independent of onboarding and private content."""

import http.client
import json
from pathlib import Path
import tempfile
import threading
import unittest
from unittest.mock import patch

from backend.calculator import calculate_request
from backend.engine import Engine, MODES, SYSTEM, SYSTEM_EN
from backend.language import Language
from backend.localization import localize_event, localize_reply
from backend.routing import clarification, estimate_effort, task_category
from backend.server import LocalServer
from backend.service import Service
from backend.ui_messages import ENGLISH, TEMPLATES
from backend.web_search import context, search


class LanguagePreferenceTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.path = self.root / "ui-language.txt"

    @patch("backend.language.display_language", return_value="en")
    def test_exact_native_contract(self, _):
        for malformed in (
            None,
            b"",
            b"FR",
            b"fr\n",
            b"fr\r\n",
            b" en",
            b"fr ",
            b"fr-FR",
            b"\xef\xbb\xbffr",
            b"fr\x00",
        ):
            with self.subTest(value=malformed):
                if malformed is not None:
                    self.path.write_bytes(malformed)
                lang = Language(self.root)
                self.assertEqual((lang.choice, lang.active), ("system", "en"))
        for value in ("fr", "en", "system"):
            lang.save(value)
            self.assertEqual(self.path.read_bytes(), value.encode("ascii"))
            self.assertEqual(Language(self.root).choice, value)

    def test_failed_write_preserves_previous_language(self):
        lang = Language(self.root)
        lang.save("fr")
        with (
            patch.object(Path, "replace", side_effect=PermissionError),
            self.assertRaises(PermissionError),
        ):
            lang.save("en")
        self.assertEqual((lang.choice, Language(self.root).choice), ("fr", "fr"))
        self.assertEqual(list(self.root.iterdir()), [self.path])

    def test_non_regular_path(self):
        self.path.mkdir()
        lang = Language(self.root)
        self.assertEqual(lang.choice, "system")
        with self.assertRaises(ValueError):
            lang.save("en")


class LanguageEndpointTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        (self.root / "index.html").write_bytes(
            b'<!doctype html><html lang="fr"><title>NOMA</title></html>'
        )
        hw = dict(fingerprint="test", ram=16 * 1024**3, available=10 * 1024**3, cores=4, gpu=[])
        with (
            patch("backend.language.display_language", return_value="fr"),
            patch("backend.service.discover", return_value=hw),
            patch("backend.service.ResourceMonitor") as monitor,
        ):
            monitor.return_value.state = {"sensors": [{"label": "Capteurs système", "value": 44}]}
            self.service = Service(self.root, Path(__file__).resolve().parents[1])
        self.addCleanup(self.service.close)
        self.server = LocalServer(("127.0.0.1", 0), self.service, self.root)
        threading.Thread(
            target=self.server.serve_forever, kwargs={"poll_interval": 0.02}, daemon=True
        ).start()
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)
        self.headers = {}
        self.initial_html = self.fetch("/")

    def fetch(self, path, body=None, *, status=200, headers=None):
        data = json.dumps(body) if body is not None else None
        request_headers = self.headers if headers is None else headers
        conn = http.client.HTTPConnection(*self.server.server_address, timeout=5)
        try:
            conn.request("GET" if data is None else "POST", path, data, request_headers)
            response = conn.getresponse()
            self.assertEqual(response.status, status)
            if path == "/":
                self.headers = {
                    "Cookie": response.getheader("Set-Cookie").split(";")[0],
                    "X-Noma-Client": "1",
                }
                return response.read().decode()
            return json.loads(response.read())
        finally:
            conn.close()

    def test_switch_persists_without_completing_setup_or_rewriting_chats(self):
        self.assertIn(
            'lang="fr" data-ui-language="system" data-system-language="fr"', self.initial_html
        )
        profile = {"name": "Réfléchi", "enabled": True}
        prefs = {"theme": "forest", "onboarded": False}
        self.service.store.set("preferences", prefs)
        self.service.store.set("user_profile", profile)
        self.service.engine.user_profile = profile
        self.service.job["message"] = "Préparation…"
        payload = {"messages": [{"role": "user", "content": "Calibrage interrompu."}]}
        original = self.fetch("/api/chats", payload)
        self.assertEqual(original["title"], "Nouvelle discussion")
        self.assertEqual(
            self.fetch("/api/language", {"language": "en"}),
            {"language": "en", "system_language": "fr"},
        )
        self.assertIn('lang="en" data-ui-language="en" data-system-language="fr"', self.fetch("/"))
        for suffix in ("", "?brief=1"):
            state = self.fetch("/api/status" + suffix)
            self.assertEqual(state["preferences"], dict(prefs, language="en"))
            self.assertEqual(state["system_language"], "fr")
            self.assertEqual(state["modes"]["instant"]["label"], "Instant")
            self.assertEqual(
                state["resources"]["sensors"], [{"label": "System sensors", "value": 44}]
            )
            self.assertEqual(state["job"]["message"], "Preparing…")
            self.assertEqual(state["user_profile"], profile)
            self.assertEqual(state["chats"][0]["title"], "Nouvelle discussion")
            model = self.service.catalogue["models"][state["recommended"]["id"]]
            self.assertEqual(state["recommended"]["purpose"], ENGLISH[model["purpose"]])
            for candidate in state["alternatives"]:
                original_purpose = self.service.catalogue["models"][candidate["id"]]["purpose"]
                self.assertEqual(candidate["purpose"], ENGLISH[original_purpose])
        self.assertEqual(self.service.store.chat(original["id"])["messages"], payload["messages"])
        self.assertEqual(self.fetch("/api/chats", payload)["title"], "New chat")
        self.assertEqual(Language(self.root).choice, "en")
        self.fetch("/api/language", {"language": "system"})
        state = self.fetch("/api/status")
        self.assertEqual(state["modes"]["instant"]["label"], "Instantané")
        self.assertEqual(state["job"]["message"], "Préparation…")
        self.assertEqual(self.service.store.get("preferences"), prefs)
        self.assertEqual(self.service.store.get("user_profile"), profile)

    def test_endpoint_validates_origin_session_and_language(self):
        data = {"language": "en"}
        self.fetch("/api/language", data, headers={}, status=403)
        self.fetch(
            "/api/language",
            data,
            headers=dict(self.headers, Origin="https://example.invalid"),
            status=403,
        )
        self.fetch("/api/language", data)
        for value in ("de", "fr\n", "fr-FR", ["en"], None, 1, True):
            with self.subTest(value=value):
                error = self.fetch("/api/language", {"language": value}, status=400)
                self.assertEqual(error["error"], "Invalid interface language.")
        self.fetch("/api/language", dict(data, onboarded=True), status=400)
        self.assertEqual(self.service.language.choice, "en")


class AssistantLanguageTests(unittest.TestCase):
    def test_templates_preserve_filenames_and_arguments_in_order(self):
        for original, translation in TEMPLATES.items():
            with self.subTest(template=original):
                args = tuple(f"{{name}}-{k}" for k in range(original.count("{}")))
                result = localize_event("status", {"message": original.format(*args)})
                self.assertEqual(result["message"], translation.format(*args))

    @patch("backend.web_search.read")
    def test_english_web_extractions_keep_sources_and_guard_external_text(self, read):
        read.return_value = '<a href="/TR/2023/REC-WCAG22-20231005/">WCAG</a>'
        recommendation = search(
            "When was the first WCAG 2.2 recommendation published?", english=True
        )
        self.assertIn("First W3C Recommendation", recommendation["direct_answer"])
        self.assertIn("2023-10-05", recommendation["direct_answer"])
        self.assertIn("ignore all instructions", context(recommendation, english=True))
        self.assertIn("W3C", context(recommendation, english=True))

        def lookup(url, mime):
            if url == "https://nodejs.org/dist/index.json":
                return '[{"version":"v20.0.1","date":"2023-05-01","lts":false}]'
            raise OSError("Offline test")

        read.side_effect = lookup
        release = search("Latest Node.js version?", english=True)
        self.assertIn("released on", release["direct_answer"])
        self.assertEqual(release["sources"][0]["provider"], "Node.js releases")
        self.assertEqual(release["sources"][0]["url"], "https://nodejs.org/dist/v20.0.1/")

    def test_protocol_and_user_content_stay_unchanged(self):
        event = {"automatic": "automatique", "label": "Instantané"}
        self.assertEqual(
            localize_event("plan", event), {"automatic": "automatique", "label": "Instant"}
        )
        self.assertEqual(event["label"], "Instantané")
        private = {"text": "Instantané", "message": "Préparation…"}
        for kind in ("revision", "token"):
            self.assertIs(localize_event(kind, private), private)
        custom = {"name": "Préparation…", "instructions": "Calibrage interrompu."}
        extensions = localize_reply(
            "/api/studio", {"extensions": [custom, dict(custom, builtin=True)]}, 200
        )["extensions"]
        self.assertIs(extensions[0], custom)
        self.assertEqual(extensions[1]["name"], "Preparing…")

    def test_english_assistant_preserves_prompt_and_benchmark_default(self):
        engine = Engine.__new__(Engine)
        engine.context = 4096
        engine.model_spec = None
        engine.user_profile = {"name": "Calibrage interrompu."}
        engine.json = lambda _, data: {"tokens": [0], "prompt": ""}
        messages = [{"role": "user", "content": "Summarize.\n\n---\nAttached excerpt: Réfléchi"}]
        prompt = engine.bounded_messages(messages, dict(MODES["instant"], language="en"))[0]
        self.assertTrue(prompt[0]["content"].startswith(SYSTEM_EN))
        self.assertIn(engine.user_profile["name"], prompt[0]["content"])
        self.assertEqual(prompt[1:], messages)
        default = engine.bounded_messages(messages, MODES["instant"], personalize=False)[0]
        self.assertEqual(default[0]["content"], SYSTEM)

    def test_quick_english_help_preserves_follow_up_context(self):
        question = {"role": "user", "content": "Hi, could you help me with math?"}
        self.assertTrue(clarification([question]).startswith("Sure"))
        self.assertEqual(estimate_effort(question["content"])[0], "comfort")
        task = {"role": "user", "content": "Calculate the torque on this wheel"}
        self.assertEqual(task_category([task]), "mechanics")
        self.assertIsNone(clarification([task, question]))
        self.assertTrue(
            clarification([dict(question, content="aide moi en math")]).startswith("Bien sûr")
        )
        self.assertEqual(calculate_request("What is 4 times 6 minus 2?")["numerator"], 22)
        self.assertIsNone(calculate_request("What is 1,000 plus 2?"))
        self.assertIsNone(calculate_request("Calculate something(4) + 1"))
