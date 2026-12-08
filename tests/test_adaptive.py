import json
from pathlib import Path
import tempfile
import unittest
from backend.benchmarks import correct, export
from backend.backends import candidates
from backend.engine import MODES
from backend.hardware import GIB, recommend
from backend.model_policy import alternatives, resolve, limits
from backend.routing import automatic_reflection_budget, clarification, estimate_effort, route
from backend.storage import Storage

MODELS = json.loads(
    (Path(__file__).parents[1] / "backend/catalogue.json").read_text(encoding="utf-8")
)["models"]


class AdaptiveTests(unittest.TestCase):
    def test_omnibook_shared_memory_does_not_require_large_dedicated_vram(self):
        hw = dict(
            ram=24 * GIB,
            available=12 * GIB,
            gpu=[dict(name="AMD Radeon integrated", vram=512 * 1024**2)],
            battery=False,
        )
        self.assertEqual(recommend(hw, MODELS)["id"], "4b")
        hw["battery"] = True
        self.assertEqual(recommend(hw, MODELS)["id"], "4b")

    def test_physics_is_not_routed_like_small_talk(self):
        for prompt in [
            "Quelle force pour 2 kg à 3 m/s² ?",
            "Énergie d’un ressort de raideur 200 N/m ?",
            "Aide-moi en mécanique : dimensionne ce levier.",
        ]:
            self.assertIn(estimate_effort(prompt)[0], ["reflect", "deep"])

    def test_generic_math_help_after_greeting_asks_for_the_exercise(self):
        greeting = [{"role": "user", "content": "Salut"}, {"role": "assistant", "content": "Bonjour !"}]
        request = {"role": "user", "content": "aide moi en math"}
        self.assertIn("énoncé", clarification([*greeting, request]))
        self.assertIsNone(clarification([{"role": "user", "content": "Comment résoudre 3x=9 ?"}, request]))
        self.assertIsNone(clarification([{"role": "user", "content": "Aide-moi en maths : résous x² = 9."}]))
        self.assertEqual(estimate_effort(request["content"])[0], "comfort")
        self.assertEqual(estimate_effort("Résous 2x = 10.")[0], "reflect")

    def test_auto_reflection_budget_uses_speed_without_changing_manual_modes(self):
        self.assertEqual(automatic_reflection_budget(20), 240)
        self.assertEqual(automatic_reflection_budget(3), 96)
        self.assertEqual(automatic_reflection_budget(None), 192)
        self.assertEqual(automatic_reflection_budget(float("nan")), 192)
        self.assertEqual(MODES["deep"]["budget"], -1)

    def test_short_arithmetic_prefers_reasoning_without_overriding_explicit_instant(self):
        profile = dict(model=MODELS["9b"], fast_model=MODELS["ministral-3b"])
        for prompt in ["2 + 2 ?", "17 fois 23", "12 divisé par 4", "Combien font 8 moins 3 ?"]:
            messages = [{"content": prompt}]
            self.assertEqual(estimate_effort(prompt)[0], "reflect")
            self.assertEqual(route(profile, "comfort", messages)[0]["id"], "9b")
            self.assertEqual(route(profile, "instant", messages)[0]["id"], "ministral-3b")

    def test_choice_and_revert_preserve_automatic_router(self):
        p = dict(model=MODELS["9b"], fast_model=MODELS["ministral-3b"])
        m = [dict(content="Bonjour")]
        self.assertEqual(resolve(p, {"deep": "4b"}, MODELS, "deep", m)[0]["id"], "4b")
        self.assertEqual(resolve(p, {}, MODELS, "deep", m)[0]["id"], "9b")

    def test_memory_admission_never_exposes_unaffordable_model(self):
        hw = dict(ram=8 * GIB, available=3 * GIB)
        with tempfile.TemporaryDirectory() as folder:
            rows = alternatives(hw, MODELS, MODELS["0.8b"], Path(folder))
        self.assertTrue(rows)
        self.assertTrue(all(r["memory_estimate"] < hw["available"] for r in rows))
        self.assertNotIn("9b", [r["id"] for r in rows])

    def test_windows_reserved_memory_does_not_hide_advertised_capacity_tier(self):
        model = {**MODELS["9b"], "min_ram": 32}
        with tempfile.TemporaryDirectory() as folder:
            rows = alternatives(
                {"ram": 31.9 * GIB, "available": 20 * GIB}, {"9b": model}, model, Path(folder)
            )
        self.assertEqual(len(rows), 1)

    def test_power_state_does_not_cut_answer_or_thinking(self):
        original = dict(MODES["deep"])
        for hw, state in [({"battery": True}, {}), ({}, {"gpu_c": 78})]:
            value = limits(original, state, hw)
            self.assertEqual(value, original)
            self.assertIsNone(value["tokens"])
            self.assertIsNone(value["seconds"])
            self.assertEqual(value["budget"], -1)

    def test_smoke_checks_do_not_accept_wrong_numbers_or_verbose_answers(self):
        self.assertTrue(correct("0,09", 0.09))
        self.assertTrue(correct("391", 391))
        self.assertFalse(correct("411", 391))
        self.assertFalse(correct("Le résultat est 391", 391))

    def test_benchmark_export_omits_personal_context(self):
        hw = dict(
            cpu="Test CPU",
            ram=24 * GIB,
            gpu=[],
            os="Windows",
            arch="AMD64",
            fingerprint="secret",
            user_profile={"name": "private"},
        )
        result = export(hw, [dict(id="a", fingerprint="secret", hardware=hw, model_name="Test")])
        encoded = json.dumps(result)
        self.assertNotIn("secret", encoded)
        self.assertNotIn("private", encoded)
        self.assertNotIn("user_profile", encoded)

    def test_benchmarks_remain_separate_from_conversations_and_filter_by_machine(self):
        with tempfile.TemporaryDirectory() as folder:
            store = Storage(Path(folder) / "test.sqlite3")
            store.add_benchmark(dict(id="one", at=1, fingerprint="host-a", model_id="4b"))
            store.add_benchmark(dict(id="two", at=2, fingerprint="host-b", model_id="9b"))
            self.assertEqual(len(store.chats()), 0)
            self.assertEqual(store.benchmarks("host-a")[0]["model_id"], "4b")

    def test_nvidia_prefers_cuda_but_always_keeps_fallbacks(self):
        hw = dict(os="Windows", gpu=[dict(name="NVIDIA RTX")])
        catalogue = {"runtime_version": "v", "runtimes": {"cpu": {}, "vulkan": {}, "cuda": {}}}
        with tempfile.TemporaryDirectory() as folder:
            self.assertEqual(candidates(hw, catalogue, folder), ["cuda", "vulkan", "cpu"])


if __name__ == "__main__":
    unittest.main()
