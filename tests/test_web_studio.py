import io
import json
from pathlib import Path
import tempfile
import threading
import time
import unittest
import zipfile

from backend.downloads import Cancelled
from backend.studio import Studio, decode_proposal, file_path, make_prompt
from backend.web_search import DuckParser, canonical_url, ranked, search


class WebTests(unittest.TestCase):
    def test_parser_keeps_nested_markup_and_decodes_result_redirect(self):
        parser = DuckParser()
        parser.feed(
            '<a class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fdocs.example.com%2Fguide">'
            'Guide <b>Python</b></a><a class="result__snippet">Lire <b>le</b> guide.</a>'
        )
        self.assertEqual(
            parser.results,
            [
                {
                    "title": "Guide Python",
                    "url": "https://docs.example.com/guide",
                    "snippet": "Lire le guide.",
                }
            ],
        )

    def test_search_deduplicates_and_keeps_good_evidence_despite_provider_error(self):
        def good(_):
            return [
                {
                    "title": "Guide Python dataclasses",
                    "url": "https://example.com/doc?utm_medium=rss",
                    "snippet": "Le paramètre default_factory est appelé.",
                },
                {
                    "title": "Guide Python dataclasses",
                    "url": "https://example.com/doc#intro",
                    "snippet": "Guide du module dataclasses.",
                },
                {
                    "title": "Recette de flan",
                    "url": "https://example.com/flan",
                    "snippet": "Temps de cuisson 40 minutes.",
                },
            ]

        def broken(_):
            raise OSError("timeout")

        result = search(
            "Explique Python dataclasses default_factory", providers=(("A", broken), ("B", good))
        )
        self.assertEqual([row["url"] for row in result["sources"]], ["https://example.com/doc"])

    def test_recent_question_does_not_get_encyclopedia_as_current_evidence(self):
        rows = [
            {
                "title": "Node.js",
                "url": "https://example.com/node",
                "snippet": "Node.js a une nouvelle version.",
            }
        ]
        self.assertEqual(ranked("Dernière version de Node.js", [("Wikipédia", rows)]), [])

    def test_deadline_and_cancellation(self):
        later = threading.Event()
        try:
            started = time.monotonic()
            with self.assertRaisesRegex(ValueError, "Aucune source"):
                search("Paris", providers=(("slow", lambda _: later.wait(2) or []),), budget=0.1)
            self.assertLess(time.monotonic() - started, 1)
            cancel = threading.Event()
            cancel.set()
            with self.assertRaises(Cancelled):
                search("Paris", cancel, providers=(("slow", lambda _: []),))
        finally:
            later.set()

    def test_result_links_refuse_schemes_credentials_and_tracking(self):
        for bad in (
            "javascript:alert(1)",
            "//host/a",
            "https://a@b",
            "https://a/\n",
            "https://a\\b",
        ):
            self.assertIsNone(canonical_url(bad))
        self.assertEqual(
            canonical_url("https://a/a?utm_source=x&ref=guide"), "https://a/a?ref=guide"
        )


class StudioTests(unittest.TestCase):
    def test_create_only_rejects_replacing_an_existing_file(self):
        with tempfile.TemporaryDirectory() as tmp:
            studio = Studio(Path(tmp) / "studio.sqlite3")
            state = studio.create("Jeu")
            key = state["id"]
            state = studio.save(key, state["revision"], "edit", [{"path": "old.js", "content": "1"}])
            with self.assertRaisesRegex(ValueError, "nouveaux noms"):
                studio.stage(
                    key, state["revision"], "Créer", [{"path": "old.js", "content": "2"}],
                    ["old.js"], create_only=True,
                )
            result = studio.stage(
                key, state["revision"], "Créer", [{"path": "snake.game.js", "content": "1"}],
                [], create_only=True,
            )
            self.assertEqual(result["proposal"]["changes"][0]["path"], "snake.game.js")
            self.assertEqual(result["files"], {"old.js": "1"})

    def test_play_authorizes_only_the_selected_game_source(self):
        from backend.studio_tools import command

        files = {"snake.game.js": "game", "other.js": "private"}
        self.assertEqual(command(files, 'play "snake.game.js"', "manual")["files"], {"snake.game.js": "game"})
        with self.assertRaisesRegex(ValueError, "lecture seule"):
            command(files, "play snake.game.js", "read")
        with self.assertRaisesRegex(ValueError, "jeu 2D"):
            command(files, "play other.js", "manual")

    def test_native_terminal_owns_its_audit_result(self):
        with tempfile.TemporaryDirectory() as tmp:
            studio = Studio(Path(tmp) / "studio.sqlite3")
            state = studio.create("Exécution locale")
            key = state["id"]
            state = studio.save(key, state["revision"], "edit", [{"path": "demo.py", "content": "print(42)"}])
            run = studio.terminal(key, state["revision"], "python demo.py")
            with self.assertRaises(ValueError):
                studio.terminal_result(key, run["id"], "Terminé", "client", from_client=True)
            studio.terminal_result(key, run["id"], "Terminé", "42")
            self.assertEqual(studio.state(key)["operations"][0]["output"], "42")

    def test_discussions_are_project_scoped_and_survive_discard(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "studio.sqlite3"
            studio = Studio(path)
            project = studio.create("Premier projet")
            other = studio.create("Autre projet")
            key = project["id"]
            first = studio.stage(key, 0, "Examine le cas nul.", [], [], kind="plan", task="Prépare un plan.")
            thread_id = first["proposal"]["thread_id"]
            later = studio.stage(
                key, 0, "Prévois un test.", [], [], kind="plan", expected=first["proposal"]["id"],
                task="Et pour vérifier le changement ?", thread=thread_id,
            )
            studio.save(key, 0, "dismiss", proposal_id=later["proposal"]["id"])
            reloaded = Studio(path)
            discussion = reloaded.thread(key, thread_id)
            self.assertEqual(len(discussion["turns"]), 2)
            self.assertEqual(reloaded.state(key)["threads"][0]["id"], thread_id)
            self.assertFalse(reloaded.state(other["id"])["threads"])
            with self.assertRaisesRegex(ValueError, "introuvable"):
                reloaded.thread(other["id"], thread_id)
            prompt = make_prompt(reloaded.state(key), "Résume le plan", [], kind="plan", conversation=discussion)
            self.assertIn("Prévois un test.", prompt)

    def test_partial_apply_keeps_remaining_changes_and_history_survives_reload(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "studio.sqlite3"
            studio = Studio(path)
            key = studio.create("Revue")["id"]
            original = [{"path": "a.py", "content": "a = 1"}, {"path": "b.py", "content": "b = 2"}]
            studio.save(key, 0, "import", original)
            revised = [{"path": "a.py", "content": "a = 8"}, {"path": "b.py", "content": "b = 9"}]
            pending = studio.stage(key, 1, "Mise à jour", revised, ["a.py", "b.py"])
            partial = studio.save(
                key, 1, "apply", proposal_id=pending["proposal"]["id"], paths=["a.py"]
            )
            self.assertEqual(partial["files"], {"a.py": "a = 8", "b.py": "b = 2"})
            self.assertEqual([x["path"] for x in partial["proposal"]["changes"]], ["b.py"])
            with self.assertRaisesRegex(ValueError, "plus disponible"):
                studio.save(key, 2, "apply", proposal_id=pending["proposal"]["id"])
            reloaded = Studio(path)
            restored = reloaded.save(key, 2, "restore", checkpoint=1)
            self.assertEqual(restored["files"], {"a.py": "a = 1", "b.py": "b = 2"})
            self.assertEqual(reloaded.save(key, 3, "restore", checkpoint=2)["files"], partial["files"])

    def test_extension_manifest_and_plan_are_declarative(self):
        with tempfile.TemporaryDirectory() as tmp:
            studio = Studio(Path(tmp) / "studio.sqlite3")
            state = studio.create("Plan")
            recipe = {
                "schema_version": 1, "id": "test-notes", "name": "Notes",
                "description": "Notes de test", "instructions": "Vérifie le cas zéro.", "mode": "plan",
            }
            with self.assertRaisesRegex(ValueError, "manifeste"):
                studio.install_extension({**recipe, "command": ["python"]})
            studio.install_extension(recipe)
            with self.assertRaisesRegex(ValueError, "identifiant"):
                studio.install_extension(recipe)
            prompt = make_prompt(state, "Prépare le travail", [], kind="plan", recipe=recipe)
            self.assertIn("Vérifie le cas zéro.", prompt)
            plan = studio.stage(state["id"], 0, "1. Vérifier zéro.", [], [], kind="plan")
            with self.assertRaisesRegex(ValueError, "a changé"):
                studio.stage(state["id"], 0, "Un résultat concurrent", [], [], kind="plan")
            self.assertFalse(plan["files"])
            self.assertEqual(plan["proposal"]["kind"], "plan")
            studio.save(state["id"], 0, "dismiss", proposal_id=plan["proposal"]["id"])
            self.assertNotIn(recipe, studio.remove_extension(recipe["id"]))

    def test_folder_import_is_atomic_and_never_overwrites_a_file(self):
        with tempfile.TemporaryDirectory() as tmp:
            studio = Studio(Path(tmp) / "studio.sqlite3")
            key = studio.create("Import")["id"]
            changes = [{"path": f"src/file-{i}.py", "content": "pass"} for i in range(20)]
            state = studio.save(key, 0, "import", changes)
            self.assertEqual(len(state["files"]), 20)
            with self.assertRaisesRegex(ValueError, "écraser"):
                studio.save(key, 1, "import", [
                    {"path": changes[0]["path"], "content": "break"},
                    {"path": "src/new.py", "content": "pass"},
                ])
            self.assertEqual(studio.state(key)["files"], state["files"])

    def test_proposal_review_apply_undo_and_zip_are_transactional(self):
        with tempfile.TemporaryDirectory() as tmp:
            studio = Studio(Path(tmp) / "studio.sqlite3")
            p = studio.create("Démo")
            key = p["id"]
            state = studio.save(
                key, 0, "edit", [{"path": "src/area.py", "content": "def area(x):\n    return x\n"}]
            )
            revised = [{"path": "src/area.py", "content": "def area(x):\n    return x * x\n"}]
            with self.assertRaisesRegex(ValueError, "absent du contexte"):
                studio.stage(key, 1, "Corrige le calcul", revised, [])
            pending = studio.stage(key, 1, "Corrige le calcul", revised, ["src/area.py"])
            self.assertEqual(pending["files"], state["files"])
            self.assertIn("+    return x * x", pending["proposal"]["changes"][0]["diff"])
            with self.assertRaisesRegex(ValueError, "plus disponible"):
                studio.save(key, 1, "apply", proposal_id="wrong")
            applied = studio.save(key, 1, "apply", proposal_id=pending["proposal"]["id"])
            with zipfile.ZipFile(io.BytesIO(studio.archive(key))) as archive:
                self.assertEqual(archive.namelist(), ["src/area.py"])
                self.assertIn(b"return x * x", archive.read("src/area.py"))
            with self.assertRaisesRegex(ValueError, "a changé"):
                studio.save(key, 1, "undo")
            self.assertEqual(studio.save(key, applied["revision"], "undo")["files"], state["files"])

    def test_paths_and_model_protocol_are_bounded(self):
        for bad in (
            "../a.py",
            "C:/a.py",
            "a\\b.py",
            "aux.txt",
            ".env",
            "src/a.dll",
            "secrets.json",
        ):
            with self.assertRaises(ValueError, msg=bad):
                file_path(bad)
        with self.assertRaisesRegex(ValueError, "exploitable"):
            decode_proposal('{"summary":""}')
        source = "answer = 42\n" * 700
        prompt = make_prompt({"files": {"a.py": source}}, "Lis le fichier", ["a.py"])
        context = json.loads(prompt.split("\n", 1)[1])["files"]["a.py"]
        self.assertIn(context["extrait"], source)
        self.assertLessEqual(len(context["extrait"]), 6800)
        self.assertGreaterEqual(context["première_ligne"], 1)
