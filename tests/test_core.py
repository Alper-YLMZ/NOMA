import hashlib
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import http.cookiejar
import json
from pathlib import Path
import tempfile
import threading
import unittest
from unittest.mock import patch
import urllib.error
import urllib.request
import zipfile

from backend.downloads import Cancelled, download, extract_runtime
from backend.engine import Engine, MODES
from backend.hardware import GIB, companion_for, fallback_models, memory_ok, recommend, safe_threads
from backend.routing import estimate_effort, route
from backend.telemetry import ResourceMonitor
from backend.server import LocalServer
from backend.storage import Storage

CATALOGUE = json.loads(
    (Path(__file__).parents[1] / "backend/catalogue.json").read_text(encoding="utf-8")
)
MODELS = CATALOGUE["models"]


def machine(ram=16, free=10, vram=0, battery=False):
    return dict(
        ram=ram * GIB,
        available=free * GIB,
        gpu=[dict(name="Test GPU", vram=vram * GIB)],
        battery=battery,
        cores=8,
        threads=16,
    )


class SelectionTests(unittest.TestCase):
    def test_refuse_memory_pressure(self):
        self.assertIsNone(recommend(machine(4, 1), MODELS))

    def test_cheap_laptop_uses_small_model(self):
        self.assertEqual(recommend(machine(4, 2.2), MODELS)["id"], "0.8b")
        self.assertIsNone(companion_for(MODELS["0.8b"], machine(4, 2.2), MODELS))

    def test_eight_gb_cpu_uses_granite(self):
        self.assertEqual(recommend(machine(8, 4), MODELS)["id"], "granite-2b")

    def test_sixteen_gb_cpu_uses_smollm(self):
        self.assertEqual(recommend(machine(), MODELS)["id"], "smol-3b")

    def test_desktop_has_distinct_fast_model(self):
        hw = machine(32, 22, 12)
        main = recommend(hw, MODELS)
        self.assertEqual(main["id"], "9b")
        self.assertEqual(companion_for(main, hw, MODELS)["family"], "Ministral")

    def test_battery_prevents_large_gpu_profile(self):
        self.assertEqual(recommend(machine(32, 20, 12, True), MODELS)["id"], "4b")
        self.assertLessEqual(safe_threads(machine(battery=True)), 4)

    def test_roomy_cpu_laptop_can_admit_reasoning_model_without_dedicated_vram(self):
        laptop = machine(24, 12)
        primary = recommend(laptop, MODELS)
        self.assertEqual(primary["id"], "4b")
        self.assertEqual(companion_for(primary, laptop, MODELS)["id"], "2b")
        self.assertEqual(recommend(machine(32, 22), MODELS)["id"], "4b")

    def test_usage_changes_family_without_model_selection(self):
        hw = machine(32, 22, 12)
        self.assertEqual(recommend(hw, MODELS, "writing")["id"], "ministral-8b")
        self.assertEqual(recommend(hw, MODELS, "documents")["id"], "granite-8b")
        self.assertEqual(recommend(machine(), MODELS, "code")["id"], "phi-mini")
        self.assertEqual(recommend(machine(64, 40, 24), MODELS, "writing")["id"], "ministral-14b")

    def test_fallbacks_smaller_than_original(self):
        self.assertTrue(
            all(x["size"] < MODELS["4b"]["size"] for x in fallback_models(MODELS["4b"], MODELS))
        )

    def test_memory_reserve(self):
        self.assertFalse(memory_ok(3 * GIB, machine(free=4)))
        self.assertTrue(memory_ok(GIB, machine(free=4)))

    def test_catalogue_integrity(self):
        self.assertGreaterEqual(len(MODELS), 13)
        self.assertGreaterEqual(len({x["family"] for x in MODELS.values()}), 5)
        for key, model in MODELS.items():
            self.assertEqual(key, model["id"])
            self.assertRegex(model["sha256"], r"^[0-9a-f]{64}$")
            self.assertRegex(
                model["url"], r"^https://huggingface.co/[^/]+/[^/]+/resolve/[0-9a-f]{40}/"
            )
            self.assertEqual(Path(model["file"]).name, model["file"])
            self.assertIn(model["license"], ("Apache-2.0", "MIT"))

    def test_question_router_respects_effort_and_complexity(self):
        profile = dict(model=MODELS["9b"], fast_model=MODELS["ministral-3b"])
        self.assertEqual(
            route(profile, "comfort", [{"content": "Bonjour !"}])[0]["id"], "ministral-3b"
        )
        self.assertEqual(
            route(profile, "comfort", [{"content": "Écris un algorithme Python."}])[0]["id"], "9b"
        )
        self.assertEqual(route(profile, "deep", [{"content": "Bonjour !"}])[0]["id"], "9b")
        self.assertEqual(
            route(profile, "instant", [{"content": "Explique du code Python."}])[0]["id"],
            "ministral-3b",
        )


class StorageTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.store = Storage(Path(self.temp.name) / "test.db")

    def tearDown(self):
        self.temp.cleanup()

    def test_unicode_survives_restart(self):
        saved = self.store.save_chat(
            {"messages": [{"role": "user", "content": "Été à Paris — 你好"}]}
        )
        reloaded = Storage(Path(self.temp.name) / "test.db")
        self.assertEqual(reloaded.chat(saved["id"])["messages"][0]["content"], "Été à Paris — 你好")

    def test_update_and_delete(self):
        saved = self.store.save_chat({"messages": [{"role": "user", "content": "Question"}]})
        self.store.save_chat(
            {
                "id": saved["id"],
                "messages": [
                    {"role": "user", "content": "Question"},
                    {"role": "assistant", "content": "Réponse"},
                ],
            }
        )
        self.assertEqual(len(self.store.chats()), 1)
        self.assertEqual(len(self.store.chat(saved["id"])["messages"]), 2)
        self.store.delete_chat(saved["id"])
        self.assertIsNone(self.store.chat(saved["id"]))

    def test_reject_injected_system_role(self):
        with self.assertRaises(ValueError):
            self.store.save_chat({"messages": [{"role": "system", "content": "Unexpected"}]})

    def test_settings_are_structured(self):
        self.store.set("profile", {"name": "é", "measurements": [1, 2]})
        self.assertEqual(self.store.get("profile")["measurements"], [1, 2])

    def test_rename_pin_and_folder_survive_message_save(self):
        chat = self.store.save_chat({"messages": [{"role": "user", "content": "Initial"}]})
        folder = self.store.create_folder("Travail")
        self.store.edit_chat(chat["id"], {"title": "Mon projet", "pinned": True, "folder": folder})
        self.store.save_chat(
            {
                "id": chat["id"],
                "messages": [
                    {"role": "user", "content": "Initial"},
                    {"role": "assistant", "content": "Suite"},
                ],
            }
        )
        row = self.store.chats()[0]
        self.assertEqual((row["title"], row["pinned"], row["folder"]), ("Mon projet", 1, folder))

    def test_organization_is_reversible(self):
        chat = self.store.save_chat({"messages": [{"role": "user", "content": "Voyage"}]})
        self.store.apply_organization([{"name": "Vacances", "chats": [chat["id"]]}])
        self.assertTrue(self.store.chats()[0]["folder"])
        self.store.undo_organization()
        self.assertIsNone(self.store.chats()[0]["folder"])
        self.assertEqual(self.store.folders(), [])

    def test_invalid_organization_rolls_back(self):
        with self.assertRaises(ValueError):
            self.store.apply_organization([{"name": "Invalide", "chats": ["missing"]}])
        self.assertEqual(self.store.folders(), [])


class AdaptiveTests(unittest.TestCase):
    def test_auto_estimates_different_efforts(self):
        self.assertEqual(estimate_effort("Bonjour !")[0], "instant")
        self.assertEqual(estimate_effort("Le code de la pièce est AZ-132. Réponds juste « reçu ».")[0], "instant")
        self.assertEqual(estimate_effort("Vérifie cette équation. Réponds uniquement OK.")[0], "reflect")
        self.assertEqual(estimate_effort("Réponds uniquement OK si ce code est correct.")[0], "reflect")
        self.assertEqual(estimate_effort("Aide-moi à rédiger une invitation.")[0], "comfort")
        self.assertEqual(estimate_effort("Analyse ce code Python.")[0], "reflect")
        self.assertEqual(
            estimate_effort("Fais un audit en profondeur de cette architecture.")[0], "deep"
        )

    def test_missing_temperature_is_nonblocking(self):
        monitor = ResourceMonitor.__new__(ResourceMonitor)
        monitor.state = {"cpu_c": None, "gpu_c": None, "sampled_at": None}
        self.assertFalse(monitor.hot())
        self.assertFalse(monitor.warm())

    def test_overheat_and_stale_sensors(self):
        import time

        monitor = ResourceMonitor.__new__(ResourceMonitor)
        monitor.state = {"cpu_c": 90, "gpu_c": 60, "sampled_at": time.time()}
        self.assertTrue(monitor.hot())
        monitor.state["sampled_at"] = time.time() - 30
        self.assertTrue(monitor.hot())
        monitor.state.update(cpu_c=60, gpu_c=50, sampled_at=time.time())
        self.assertFalse(monitor.hot())


class DownloadHandler(BaseHTTPRequestHandler):
    payload = b"GGUF" + b"0123456789" * 1000

    def log_message(self, *_):
        pass

    def do_GET(self):
        offset = int(self.headers.get("Range", "bytes=0-")[6:-1])
        body = self.payload[offset:]
        if self.path == "/interrupted" and not offset:
            body = body[:100]
        self.send_response(206 if offset else 200)
        if offset:
            self.send_header(
                "Content-Range", f"bytes {offset}-{len(self.payload) - 1}/{len(self.payload)}"
            )
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


class DownloadTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = ThreadingHTTPServer(("127.0.0.1", 0), DownloadHandler)
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()

    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.path = Path(self.temp.name) / "model.gguf"
        self.spec = dict(
            url=f"http://127.0.0.1:{self.server.server_port}/model",
            size=len(DownloadHandler.payload),
            sha256=hashlib.sha256(DownloadHandler.payload).hexdigest(),
        )
        self.cancel = threading.Event()

    def tearDown(self):
        self.temp.cleanup()

    def test_resume_and_verify(self):
        self.path.with_suffix(".gguf.part").write_bytes(DownloadHandler.payload[:100])
        download(self.spec, self.path, lambda *_: None, self.cancel)
        self.assertEqual(self.path.read_bytes(), DownloadHandler.payload)
        self.assertFalse(self.path.with_suffix(".gguf.part").exists())

    def test_short_response_resumes_without_manual_restart(self):
        self.spec["url"] = self.spec["url"].replace("/model", "/interrupted")
        notices = []
        download(self.spec, self.path, lambda *event: notices.append(event), self.cancel)
        self.assertEqual(self.path.read_bytes(), DownloadHandler.payload)
        self.assertTrue(any("Reprise" in event[-1] for event in notices if len(event) == 3))

    def test_corruption_rejected(self):
        self.spec["sha256"] = "0" * 64
        with self.assertRaisesRegex(ValueError, "Empreinte"):
            download(self.spec, self.path, lambda *_: None, self.cancel)
        self.assertFalse(self.path.exists())

    def test_cancel_keeps_resume_file(self):
        self.cancel.set()
        with self.assertRaises(Cancelled):
            download(self.spec, self.path, lambda *_: None, self.cancel)
        self.assertFalse(self.path.exists())

    def test_zip_slip_rejected(self):
        archive = Path(self.temp.name) / "bad.zip"
        with zipfile.ZipFile(archive, "w") as stream:
            stream.writestr("../outside.exe", "bad")
        with self.assertRaisesRegex(ValueError, "Chemin interdit"):
            extract_runtime(archive, Path(self.temp.name) / "runtime")


class ContextTests(unittest.TestCase):
    def setUp(self):
        self.engine = Engine(tempfile.gettempdir(), CATALOGUE)
        self.engine.context = 512
        self.engine.model_spec = MODELS["0.8b"]

    def fake_json(self, route, payload):
        if route == "/apply-template":
            return {"prompt": "|".join(x["content"] for x in payload["messages"])}
        return {"tokens": list(range(len(payload["content"]) // 3))}

    def test_long_history_is_dropped_by_whole_turn(self):
        with patch.object(self.engine, "json", side_effect=self.fake_json):
            payload, trimmed, cap = self.engine.bounded_messages(
                [
                    {"role": "user", "content": "a" * 900},
                    {"role": "assistant", "content": "b" * 300},
                    {"role": "user", "content": "Bonjour"},
                ],
                MODES["instant"],
            )
        self.assertTrue(trimmed)
        self.assertEqual(payload[-1]["content"], "Bonjour")
        self.assertEqual(len(payload), 2)

    def test_oversized_current_message_is_not_silently_truncated(self):
        with patch.object(self.engine, "json", side_effect=self.fake_json):
            with self.assertRaisesRegex(ValueError, "trop long"):
                self.engine.bounded_messages(
                    [{"role": "user", "content": "a" * 6000}], MODES["instant"]
                )

    def test_thinking_options_follow_model_family(self):
        self.engine.model_spec = MODELS["granite-2b"]
        self.assertEqual(self.engine.template_options(MODES["reflect"]), {"thinking": True})
        self.engine.model_spec = MODELS["ministral-3b"]
        self.assertEqual(self.engine.template_options(MODES["deep"]), {"enable_thinking": False})


class HttpBoundaryTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        static = Path(self.temp.name)
        (static / "index.html").write_text("<h1>NOMA</h1>")

        class FakeService:
            def status(self):
                return {"ok": True}

        self.server = LocalServer(("127.0.0.1", 0), FakeService(), static)
        self.server.service.data = static
        self.server.service.store = Storage(static / "diagnostics.sqlite3")
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        self.url = f"http://127.0.0.1:{self.server.server_port}"
        self.opener = urllib.request.build_opener(
            urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar())
        )
        self.opener.open(self.url + "/").close()

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.temp.cleanup()

    def test_api_needs_session(self):
        with self.assertRaises(urllib.error.HTTPError) as error:
            urllib.request.urlopen(
                urllib.request.Request(self.url + "/api/status", headers={"X-Noma-Client": "1"})
            )
        self.assertEqual(error.exception.code, 403)

    def test_valid_local_session(self):
        with self.opener.open(
            urllib.request.Request(self.url + "/api/status", headers={"X-Noma-Client": "1"})
        ) as response:
            self.assertTrue(json.load(response)["ok"])

    def test_old_generation_remains_addressable_outside_recent_page(self):
        store = self.server.service.store
        for i in range(101):
            store.save_generation({"id": f"{i:032x}", "created": i, "state": "finished"})
        oldest = "0" * 32
        self.assertNotIn(oldest, [r["id"] for r in store.generations()])
        request = urllib.request.Request(
            self.url + "/api/diagnostics/" + oldest, headers={"X-Noma-Client": "1"}
        )
        with self.opener.open(request) as response:
            rows = json.load(response)["generations"]
        self.assertEqual(rows[0]["id"], oldest)
        self.assertFalse(rows[0]["available"])

    def test_generation_lookup_rejects_invalid_and_missing_ids(self):
        for key, code in [("invalid", 400), ("f" * 32, 404)]:
            request = urllib.request.Request(
                self.url + "/api/diagnostics/" + key, headers={"X-Noma-Client": "1"}
            )
            with self.assertRaises(urllib.error.HTTPError) as error:
                self.opener.open(request)
            self.assertEqual(error.exception.code, code)

    def test_cross_origin_denied(self):
        req = urllib.request.Request(
            self.url + "/api/status",
            headers={"X-Noma-Client": "1", "Origin": "https://evil.example"},
        )
        with self.assertRaises(urllib.error.HTTPError) as error:
            self.opener.open(req)
        self.assertEqual(error.exception.code, 403)

    def test_dns_rebinding_host_denied(self):
        req = urllib.request.Request(self.url + "/", headers={"Host": "evil.example"})
        with self.assertRaises(urllib.error.HTTPError) as error:
            self.opener.open(req)
        self.assertEqual(error.exception.code, 403)

    def test_path_escape_denied(self):
        with self.assertRaises(urllib.error.HTTPError):
            self.opener.open(self.url + "/../secret")


if __name__ == "__main__":
    unittest.main()
