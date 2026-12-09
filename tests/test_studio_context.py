import unittest

from backend.routing import clarification, estimate_effort, conversation_effort, task_category
from backend.studio import file_text
from backend.studio_context import expand_edits, proposal_schema, working_context


class ExcerptTests(unittest.TestCase):
    def test_game_schema_pins_one_new_filename(self):
        changes = proposal_schema({}, game_path="snake-2.game.js")["properties"]["changes"]
        self.assertEqual(changes["minItems"], 1)
        self.assertEqual(changes["maxItems"], 1)
        self.assertEqual(changes["items"]["properties"]["path"]["enum"], ["snake-2.game.js"])

    def test_definitions_and_chained_followups(self):
        self.assertEqual(estimate_effort("C’est quoi une architecture logicielle ?")[0], "instant")
        self.assertTrue(
            clarification(
                [{"role": "user", "content": "Bonjour, tu pourrais m’aider pour mes maths ?"}]
            )
        )
        turns = [
            {"role": "user", "content": q}
            for q in [
                "Calcule le couple de sortie du réducteur à 30 N·m.",
                "Et si on double ?",
                "Et si on triple ?",
            ]
        ]
        self.assertEqual(conversation_effort(turns)[0], "reflect")
        self.assertEqual(task_category(turns), "mechanics")

    def test_unique_anchor_on_a_complete_selected_file(self):
        files = {"power.py": "def watts(v, i): return v+i"}
        changes = [{"path": "power.py", "ancien": "v+i", "nouveau": "v*i"}]
        patched = expand_edits(files, files, changes)
        self.assertEqual(patched, [{"path": "power.py", "content": "def watts(v, i): return v*i"}])

    def test_patch_preserves_unseen_text_and_rejects_repeated_anchors(self):
        text = "repeat\n" * 1600 + "def puissance(v, i): return v+i\n" + "repeat\n" * 1600
        files = {"module.py": text}
        context = working_context(files, list(files), "corrige puissance", 600)
        self.assertIn("def puissance", context["module.py"]["extrait"])
        self.assertLessEqual(len(context["module.py"]["extrait"]), 600)
        patched = expand_edits(
            files, context, [{"path": "module.py", "ancien": "return v+i", "nouveau": "return v*i"}]
        )
        self.assertEqual(patched[0]["content"], text.replace("v+i", "v*i"))
        for change in ({"ancien": "repeat", "nouveau": "other"}, {"content": "pass"}):
            with self.assertRaises(ValueError):
                expand_edits(files, context, [{"path": "module.py", **change}])

    def test_credentials_rejected_in_import_and_context(self):
        with self.assertRaisesRegex(ValueError, "jeton"):
            file_text("token = 'ghp_" + "x" * 36 + "'")
        self.assertEqual(
            file_text("token = os.getenv('ACCESS_TOKEN')"), "token = os.getenv('ACCESS_TOKEN')"
        )
