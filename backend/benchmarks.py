"""Reproducible local checks, not a universal intelligence ranking."""

import math
import re
import statistics
import threading
import time
import uuid

import psutil
from .gpu_memory import GPUProcessMemory
from .benchmark_cases import EXTENDED_CASES, category, score
from .engine import MODES

SUITE = "noma-objective-v2"
EXTENDED_SUITE = "noma-objective-v3"
CASES = (
    (
        "prose",
        "En français, explique en trois phrases pourquoi il est utile de sauvegarder ses documents.",
        None,
    ),
    ("arithmetic", "Calcule 17 multiplié par 23. Réponds uniquement par le nombre.", 391),
    (
        "force",
        "Un objet de masse 2 kg subit une accélération de 3 m/s². Quelle force résultante en newtons ? Réponds uniquement par le nombre.",
        6,
    ),
    (
        "spring",
        "Un ressort de raideur 200 N/m est allongé de 0,03 m. Quelle énergie élastique en joules ? Réponds uniquement par le nombre décimal.",
        0.09,
    ),
)


def correct(answer, expected):
    normalized = answer.strip().replace(",", ".")
    if not re.fullmatch(r"[-+]?\d+(?:\.\d+)?\.?", normalized):
        return False
    try:
        return math.isclose(float(normalized.rstrip(".")), expected, abs_tol=0.0001)
    except ValueError:
        return False


class Measurements:
    """Observed process RSS, system headroom, device VRAM and sampled GPU energy."""

    def __init__(self, process, monitor):
        self.process = psutil.Process(process.pid)
        self.monitor = monitor
        try:
            self.gpu_memory = GPUProcessMemory(process.pid)
        except (OSError, AttributeError):
            self.gpu_memory = None
        self.stop_event = threading.Event()
        self.values = dict(
            rss_peak_bytes=0,
            available_min_bytes=psutil.virtual_memory().available,
            cpu_process_peak_percent=0,
            external_cpu_peak_percent=0,
            gpu_memory_peak_bytes=None,
            gpu_process_memory_peak_bytes=None,
            gpu_energy_j=None,
            gpu_power_peak_w=None,
            cpu_peak_c=None,
            gpu_peak_c=None,
        )
        self.last = time.monotonic()
        self.started_at = time.time()
        self.history = []
        self.process.cpu_percent()
        self.thread = threading.Thread(target=self.sample, daemon=True)
        self.thread.start()

    def sample(self):
        while not self.stop_event.is_set():
            try:
                state = self.monitor.state if self.monitor else {}
                now = time.monotonic()
                if len(self.history) < 1600:
                    self.history.append(
                        {
                            "at": time.time(),
                            **{
                                key: state.get(key)
                                for key in (
                                    "cpu_c",
                                    "gpu_c",
                                    "gpu_hotspot_c",
                                    "gpu_power_w",
                                    "memory_percent",
                                    "cpu_percent",
                                )
                            },
                        }
                    )
                self.values["rss_peak_bytes"] = max(
                    self.values["rss_peak_bytes"], self.process.memory_info().rss
                )
                self.values["available_min_bytes"] = min(
                    self.values["available_min_bytes"], psutil.virtual_memory().available
                )
                cpu = self.process.cpu_percent() / (psutil.cpu_count() or 1)
                dedicated = self.gpu_memory.read() if self.gpu_memory else None
                if dedicated is not None:
                    self.values["gpu_process_memory_peak_bytes"] = max(
                        self.values["gpu_process_memory_peak_bytes"] or 0, dedicated
                    )
                self.values["cpu_process_peak_percent"] = max(
                    self.values["cpu_process_peak_percent"], cpu
                )
                self.values["external_cpu_peak_percent"] = max(
                    self.values["external_cpu_peak_percent"],
                    max(0, state.get("cpu_percent", 0) - cpu),
                )
                fresh = state.get("sampled_at") and time.time() - state["sampled_at"] <= 15
                if fresh:
                    for target, source in [
                        ("gpu_memory_peak_bytes", "gpu_memory_bytes"),
                        ("gpu_power_peak_w", "gpu_power_w"),
                        ("cpu_peak_c", "cpu_c"),
                        ("gpu_peak_c", "gpu_c"),
                    ]:
                        value = state.get(source)
                        if value is not None:
                            self.values[target] = max(self.values[target] or 0, value)
                    power = state.get("gpu_power_w")
                    if power is not None:
                        self.values["gpu_energy_j"] = (self.values["gpu_energy_j"] or 0) + power * (
                            now - self.last
                        )
                self.last = now
            except (psutil.Error, OSError):
                break
            self.stop_event.wait(0.5)

    def finish(self):
        self.stop_event.set()
        self.thread.join(timeout=2)
        if self.gpu_memory:
            self.gpu_memory.close()
        self.values["samples"] = self.history
        for component in ("cpu", "gpu"):
            readings = [
                row[component + "_c"]
                for row in self.history
                if row.get(component + "_c") is not None
            ]
            self.values[component + "_initial_c"] = (
                self.history[0].get(component + "_c") if self.history else None
            )
            self.values[component + "_average_c"] = statistics.mean(readings) if readings else None
        self.values["sampling_seconds"] = 0.5
        return self.values


def suite_for(depth):
    return EXTENDED_SUITE if depth == "extended" else SUITE


def run(engine, model, backend, progress, cancel, depth="quick"):
    extended = depth == "extended"
    mode = "reflect" if extended else "comfort"
    output_limit = 384 if extended else 48
    uses_thinking = extended and bool(model.get("thinking"))
    policy = {**MODES[mode], "thinking": uses_thinking, "budget": 256 if uses_thinking else 0}
    engine.start(model, backend, progress, cancel, budget=0)
    loading = engine.load_seconds
    samples = Measurements(engine.process, engine.monitor)
    results = []
    try:
        for key, prompt, expected in (*CASES, *(EXTENDED_CASES if extended else ())):
            if cancel.is_set():
                from .downloads import Cancelled

                raise Cancelled("Mesure interrompue.")
            chunks = []
            stats = engine.stream(
                [{"role": "user", "content": prompt}],
                # The prose probe always has the same short, non-thinking policy.
                "comfort" if key == "prose" else mode,
                lambda event, data: chunks.append(data["text"]) if event == "token" else None,
                benchmark=True,
                max_tokens=48 if key == "prose" else output_limit,
                policy=None if key == "prose" else policy,
            )
            if stats["interrupted"] or not stats["tokens"]:
                raise RuntimeError(stats.get("notice") or "L’essai n’a produit aucun texte.")
            answer = "".join(chunks)
            results.append(
                {
                    "case": key,
                    "category": category(key),
                    "prompt": prompt,
                    "expected": expected,
                    "answer": answer,
                    "correct": score(answer, expected, correct),
                    "stats": stats,
                }
            )
    finally:
        resources = samples.finish()
    scored = [row for row in results if row["correct"] is not None]
    categories = {}
    for row in scored:
        value = categories.setdefault(row["category"], {"passed": 0, "total": 0})
        value["passed"] += int(row["correct"])
        value["total"] += 1
    return {
        "id": uuid.uuid4().hex,
        "at": time.time(),
        "suite": suite_for(depth),
        "depth": depth,
        "model_id": model["id"],
        "model_name": model["name"],
        "model_sha256": model["sha256"],
        "backend": backend,
        "mode": mode,
        "protocol": {
            "context": engine.context,
            "threads": getattr(engine, "threads", None),
            "max_output_tokens": output_limit,
            "prose_output_tokens": 48,
            "temperature": 0,
            "seed": 42,
            "application_version": "0.5.0",
            "thinking": uses_thinking,
            "reasoning_budget": policy["budget"],
            "personalized": False,
            "validation": "numeric, exact text, static AST; generated code is never executed",
        },
        "load_seconds": loading,
        "resources": resources,
        "cases": results,
        "tokens": sum(row["stats"]["tokens"] for row in results),
        "seconds": sum(row["stats"]["seconds"] for row in results),
        "tokens_per_second": results[0]["stats"]["tokens_per_second"],
        "first_token": statistics.mean(row["stats"]["first_token"] or 0 for row in results),
        "quality": {
            "passed": sum(row["correct"] for row in scored),
            "total": len(scored),
            "categories": categories,
            "scope": "Petites vérifications objectives avec consigne exacte ; pas une mesure générale d’intelligence. Le contexte long est un test de rappel court, limité à la fenêtre réellement disponible.",
        },
    }


def export(hardware, records):
    # Explicit whitelist: no machine fingerprint, user profile, file path, chat or API key.
    safe = [
        {key: value for key, value in row.items() if key not in ("fingerprint", "hardware")}
        for row in records
    ]
    return {
        "schema": "noma-benchmarks-v1",
        "application": "NOMA",
        "suite": SUITE,
        "hardware": {
            "cpu": hardware["cpu"],
            "ram_bytes": hardware["ram"],
            "gpu": hardware.get("gpu", []),
            "os": hardware["os"],
            "arch": hardware["arch"],
        },
        "records": safe,
        "limitations": [
            "GPU energy is device-level sampled energy, not whole-PC or isolated LLM energy.",
            "RSS is observed resident process RAM; device VRAM may be unavailable.",
            "Small, strict-format fixtures cannot establish general reasoning quality.",
            "No upload occurs. Review this file before voluntarily sharing it.",
        ],
    }
