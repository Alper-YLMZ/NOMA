import time
import unittest
from collections import deque
from threading import Lock
from unittest.mock import Mock, patch

from backend.benchmark_cases import static_square
from backend.benchmark_policy import measured_choice, summary, utility
from backend.completion import ContinuationGuard, open_code_fence
from backend.governor import ThermalController
from backend.preferences import merge_preferences, sanitize_profile
from backend.routing import task_category
from backend.telemetry import ResourceMonitor
from backend.calculator import calculate_request


class RefonteTests(unittest.TestCase):
    def test_nvidia_same_named_cards_keep_distinct_sensor_identities(self):
        monitor = ResourceMonitor.__new__(ResourceMonitor)
        monitor.provider, monitor.next_probe, monitor.amd_worker = None, float("inf"), None
        response = Mock(stdout="GPU-a, RTX Example, 40, 100, 25\nGPU-b, RTX Example, 80, 200, 60\n")
        with (
            patch("backend.telemetry.shutil.which", return_value="nvidia-smi"),
            patch("backend.telemetry.subprocess.run", return_value=response),
        ):
            data = monitor.temperatures()
        self.assertEqual(data["gpu_c"], 80)
        self.assertEqual(
            {row["id"] for row in data["device_temperatures"]},
            {"nvidia:GPU-a:gpu_c", "nvidia:GPU-b:gpu_c"},
        )

    def test_exact_decimal_arithmetic_and_fraction(self):
        result = calculate_request("Calcule 0,1 + 0,2")
        self.assertEqual((result["numerator"], result["denominator"]), (3, 10))
        self.assertEqual(calculate_request("17 fois 23")["numerator"], 391)
        self.assertIn("^{-2}", calculate_request("2^-2")["markdown"])

    def test_calculator_never_interprets_code_units_or_a_subexpression(self):
        for request in (
            "__import__('os')",
            "2 kg + 3 kg",
            "Explique pourquoi 2+2",
            "1/0",
            "9**9999",
            "2+2;print(1)",
        ):
            self.assertIsNone(calculate_request(request))

    def test_multi_gpu_loss_preserves_the_specific_device_latch(self):
        policy = ThermalController()
        hot = dict(id="gpu-a", kind="gpu_c", value=90, at=time.time())
        cool = dict(id="gpu-b", kind="gpu_c", value=35, at=time.time())
        self.assertEqual(
            policy.evaluate(dict(sampled_at=time.time(), device_temperatures=[hot, cool])), 0
        )
        self.assertEqual(
            policy.evaluate(dict(sampled_at=time.time(), gpu_c=35, device_temperatures=[cool])), 0
        )
        self.assertTrue(policy.waiting_for_sensor)

    def test_transport_statistics_preserve_peaks_between_decimated_rows(self):
        monitor = ResourceMonitor.__new__(ResourceMonitor)
        monitor.history_lock, monitor.events, monitor.state = Lock(), deque(), {}
        now = time.time()
        monitor.history = deque(
            dict(at=now - 1199 + i, cpu_percent=100 if i == 7 else 1) for i in range(1200)
        )
        result = monitor.snapshot(3600)
        self.assertEqual(result["statistics"]["cpu_percent"]["max"], 100)
        self.assertTrue(any(row["cpu_percent"] == 100 for row in result["history"]))

    def test_hot_gpu_loss_cannot_be_cleared_by_cool_cpu(self):
        policy = ThermalController()
        self.assertEqual(policy.evaluate(dict(sampled_at=time.time(), gpu_c=84)), 0)
        self.assertEqual(policy.evaluate(dict(sampled_at=time.time(), cpu_c=40, gpu_c=None)), 0)
        self.assertTrue(policy.waiting_for_sensor)
        self.assertEqual(policy.evaluate(dict(sampled_at=time.time(), gpu_c=77)), 0)
        self.assertEqual(policy.evaluate(dict(sampled_at=time.time(), gpu_c=70)), 1)

    def test_hot_cpu_loss_cannot_be_cleared_by_cool_gpu(self):
        policy = ThermalController()
        policy.evaluate(dict(sampled_at=time.time(), cpu_c=86))
        self.assertEqual(policy.evaluate(dict(sampled_at=time.time(), gpu_c=40)), 0)

    def test_each_overheated_component_must_cool(self):
        policy = ThermalController()
        policy.evaluate(dict(sampled_at=time.time(), cpu_c=90, gpu_hotspot_c=100))
        self.assertEqual(policy.evaluate(dict(sampled_at=time.time(), cpu_c=60)), 0)
        self.assertEqual(policy.evaluate(dict(sampled_at=time.time(), gpu_hotspot_c=80)), 0.5)
        self.assertFalse(policy.latched)

    def test_stale_future_or_nan_cannot_release_pause(self):
        for state in (
            dict(sampled_at=time.time() - 30, gpu_c=20),
            dict(sampled_at=time.time() + 30, gpu_c=20),
            dict(sampled_at=time.time(), gpu_c=float("nan")),
        ):
            policy = ThermalController()
            policy.evaluate(dict(sampled_at=time.time(), gpu_c=90))
            self.assertEqual(policy.evaluate(state), 0)

    def test_no_sensor_at_startup_remains_usable(self):
        self.assertEqual(ThermalController().evaluate({}), 1)

    def test_stale_sensor_has_no_numeric_value(self):
        records = ResourceMonitor.sensor_records(
            dict(sampled_at=time.time() - 20, cpu_c=42), time.time()
        )
        cpu = records[0]
        self.assertIsNone(cpu["value"])
        self.assertEqual(cpu["validity"], "stale")
        self.assertEqual(records[1]["validity"], "unavailable")

    def test_resource_transport_bounded_and_newest_point_preserved(self):
        monitor = ResourceMonitor.__new__(ResourceMonitor)
        monitor.history_lock = Lock()
        now = time.time()
        monitor.history = deque(dict(at=now - 3599 + i, cpu_percent=i % 100) for i in range(3600))
        monitor.events, monitor.state = deque(), {}
        snapshot = monitor.snapshot(3600)
        self.assertLessEqual(len(snapshot["history"]), 601)
        self.assertEqual(snapshot["history"][-1]["at"], now)

    def test_appearance_save_preserves_future_settings(self):
        old = {"theme": "dark", "density": "compact", "future": {"option": 7}}
        result = merge_preferences(old, {"theme": "natural"})
        self.assertEqual(result["future"], old["future"])
        self.assertEqual(result["density"], "compact")
        self.assertEqual(old["theme"], "dark")

    def test_optional_profile_can_be_disabled_and_cleared(self):
        profile = sanitize_profile(
            {"name": "Zoé", "instructions": "Explique clairement", "enabled": False}
        )
        self.assertFalse(profile["enabled"])
        self.assertEqual(profile["name"], "Zoé")
        self.assertEqual(sanitize_profile({})["name"], "")
        with self.assertRaises(ValueError):
            sanitize_profile({"age": "999"})
        with self.assertRaises(ValueError):
            merge_preferences({}, {"density": "huge"})

    def test_static_code_validation_rejects_side_effects_without_execution(self):
        self.assertTrue(static_square("```python\ndef carre(x):\n    return x*x\n```"))
        self.assertTrue(static_square("def carre(x):\n    return x**2"))
        self.assertFalse(static_square("import os\ndef carre(x):\n    return x*x"))
        self.assertFalse(static_square("def carre(x):\n    print(x)\n    return x*x"))

    def test_quality_can_outweigh_faster_wrong_answers(self):
        wrong = dict(quality=dict(passed=0, total=3), tokens_per_second=200, first_token=0.1)
        correct = dict(quality=dict(passed=3, total=3), tokens_per_second=8, first_token=1)
        self.assertGreater(utility(correct), utility(wrong))

    def test_category_routing_uses_quality_before_model_switch_saving(self):
        models = [dict(id="a"), dict(id="b")]
        records = [
            dict(
                model_id="a",
                depth="extended",
                quality=dict(categories=dict(code=dict(passed=0, total=1))),
            ),
            dict(
                model_id="b",
                depth="extended",
                quality=dict(categories=dict(code=dict(passed=1, total=1))),
            ),
        ]
        self.assertEqual(measured_choice(models, records, "code", "a")["id"], "b")
        self.assertIsNone(measured_choice(models, records[:1], "code", "a"))
        records[1]["quality"]["categories"]["code"]["passed"] = 0
        self.assertIsNone(measured_choice(models, records, "code", "a"))

    def test_category_routing_keeps_the_engine_that_earned_the_score(self):
        models = [{"id": "a"}, {"id": "b"}]
        def observation(model, backend, passed):
            return {"model_id": model, "backend": backend, "depth": "extended", "quality": {"categories": {"mechanics": {"passed": passed, "total": 3}}}}
        rows = [observation("a", "cpu", 0), observation("a", "vulkan", 3), observation("b", "cpu", 2)]
        self.assertEqual(measured_choice(models, rows, "mechanics", include_backend=True), (models[0], "vulkan"))

    def test_summary_does_not_poll_large_time_series(self):
        value = summary(
            dict(
                id="a",
                fingerprint="private",
                cases=[1],
                resources=dict(samples=[1, 2], cpu_peak_c=50),
            )
        )
        self.assertNotIn("fingerprint", value)
        self.assertNotIn("cases", value)
        self.assertNotIn("samples", value["resources"])
        self.assertEqual(value["resources"]["cpu_peak_c"], 50)

    def test_structural_intent_signals(self):
        self.assertEqual(task_category([dict(content="def carre(x):\n    return x*x")]), "code")
        self.assertEqual(task_category([dict(content="2 kg à 3 m/s²")]), "mechanics")
        self.assertEqual(task_category([dict(content="Quel est le couple de sortie du réducteur ?")]), "mechanics")

    def test_open_code_block_and_tilde_fences(self):
        self.assertTrue(open_code_fence("```python\nprint(1)"))
        self.assertFalse(open_code_fence("```python\nprint(1)\n```"))
        self.assertFalse(open_code_fence("~~~py\nprint(1)\n~~~~"))
        self.assertFalse(open_code_fence("Une formule `x` dans du texte."))

    def test_continuation_does_not_loop_same_whole_segment(self):
        guard = ContinuationGuard()
        self.assertFalse(guard.repeated("a" * 100))
        self.assertFalse(guard.repeated("b" * 100))
        self.assertTrue(guard.repeated("a" * 100))
        self.assertFalse(guard.repeated("}"))


if __name__ == "__main__":
    unittest.main()
