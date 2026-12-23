"""Build a local calibration plan and rank comparable observations by effort level."""

import hashlib
import json
import shutil
import time

from . import benchmarks
from .backends import candidates
from .hardware import GIB, safe_threads
from .model_policy import alternatives


def catalogue_key(catalogue):
    return hashlib.sha256(json.dumps(catalogue, sort_keys=True).encode()).hexdigest()


def plan(hardware, catalogue, data):
    models = alternatives(hardware, catalogue["models"], None, data)
    backends = candidates(hardware, catalogue, data)
    model_bytes = 0
    for model in models:
        path = data / "models" / model["file"]
        if path.is_file() and path.stat().st_size == model["size"]:
            continue
        part = path.with_suffix(path.suffix + ".part")
        offset = part.stat().st_size if part.is_file() else 0
        model_bytes += model["size"] - (offset if offset <= model["size"] else 0)
    runtime_bytes = 0
    archive_count = 0
    for backend in backends:
        folder = data / "runtime" / catalogue["runtime_version"] / backend
        if (folder / "verified.json").is_file():
            continue
        spec = catalogue["runtimes"][backend]
        archives = [spec, *spec.get("dependencies", [])]
        runtime_bytes += sum(item["size"] for item in archives)
        archive_count += len(archives)
    count = len(models) * len(backends)
    exercises = len(benchmarks.CASES) + len(benchmarks.EXTENDED_CASES)
    return dict(
        models=[item["id"] for item in models],
        backends=backends,
        pairs=count,
        download_bytes=model_bytes + runtime_bytes,
        # Decompression enforces this hard upper bound per runtime archive.
        disk_budget_bytes=model_bytes + runtime_bytes + archive_count * 2 * GIB + GIB // 2,
        disk_free_bytes=shutil.disk_usage(data).free,
        exercises=exercises + len(benchmarks.CASES),
        max_test_seconds=count
        * (
            240
            + (len(benchmarks.CASES) + 2) * 40
            + (exercises - 1) * benchmarks.EXTENDED_CASE_TIMEOUT
        ),
    )


def preview(service):
    schedule = plan(service.admission_hardware(), service.catalogue, service.data)
    rows = service.store.benchmark_summaries(service.hardware["fingerprint"], 500)
    reused = unknown = 0
    seconds = 0.0
    models = service.catalogue["models"]
    for key in schedule["models"]:
        for backend in schedule["backends"]:
            for depth in ("quick", "extended"):
                if reusable(rows, models[key], backend, service, depth):
                    reused += 1
                    continue
                similar = [
                    r
                    for r in rows
                    if r.get("suite") == benchmarks.suite_for(depth)
                    and r.get("backend") == backend
                    and r.get("model_id") in models
                    and r.get("runtime") == service.catalogue["runtime_version"]
                    and r.get("elapsed_seconds", 0) > 0
                ]
                if not similar:
                    unknown += 1
                    continue
                near = min(
                    similar, key=lambda r: abs(models[r["model_id"]]["size"] - models[key]["size"])
                )
                seconds += (
                    near["elapsed_seconds"] * models[key]["size"] / models[near["model_id"]]["size"]
                )
    return {
        **schedule,
        "cached_protocols": reused,
        "estimated_seconds": None if unknown else round(seconds),
    }


def reusable(rows, model, backend, service, depth):
    hardware = service.hardware
    threads = safe_threads(hardware)
    if service.monitor.warm():
        threads = max(1, threads // 2)
    for row in rows:
        protocol = row.get("protocol", {})
        if (
            row["model_id"] == model["id"]
            and row.get("model_sha256") == model["sha256"]
            and row.get("calibration_signature") == hardware.get("calibration_signature")
            and row.get("backend") == backend
            and row.get("suite") == benchmarks.suite_for(depth)
            and row.get("runtime") == service.catalogue["runtime_version"]
            and row.get("on_battery") == bool(service.monitor.state.get("on_battery"))
            and protocol.get("personalized") is False
            and protocol.get("threads") == threads
            and protocol.get("context") == (4096 if hardware["ram"] >= 7 * GIB else 2048)
            and 0 <= time.time() - row.get("at", 0) <= 7 * 86400
        ):
            return row
    return None


def ranking(rows, level):
    # Equal weight per tested domain prevents a large mechanics section deciding every level.
    quality_weight, latency_weight, duration_weight = {
        "instant": (0.25, 0.48, 0.17),
        "comfort": (0.50, 0.23, 0.17),
        "reflect": (0.76, 0.07, 0.12),
        "deep": (0.88, 0.02, 0.07),
    }[level]

    def value(row):
        groups = [v for v in row["quality"]["categories"].values() if v["total"]]
        quality = sum(v["passed"] / v["total"] for v in groups) / max(1, len(groups))
        ttft = row.get("first_token")
        latency = 0 if ttft is None else 1 / (1 + ttft + row["load_seconds"] / 4)
        duration = 1 / (1 + row["elapsed_seconds"] / (5 * max(1, row["quality"]["total"])))
        # A cold launch is paid once, whereas every generated token has a cost.
        # Compare actual duration and a sustained response of comparable length.
        rate = row.get("tokens_per_second")
        if rate and rate > 0:
            tokens = {"instant": 48, "comfort": 256, "reflect": 512, "deep": 1024}[level]
            sustained = (ttft or 0) + tokens / rate + row["load_seconds"] / 4
            duration = 0.35 * duration + 0.65 / (1 + sustained / (tokens / 15))
            latency = 0 if ttft is None else 1 / (1 + ttft + row["load_seconds"] / 8)
        headroom = row.get("resources", {}).get("available_min_bytes")
        margin = 0 if headroom is None else min(1, headroom / (4 * GIB))
        return (
            quality_weight * quality
            + latency_weight * latency
            + duration_weight * duration
            + (1 - quality_weight - latency_weight - duration_weight) * margin
        )

    if level in ("instant", "comfort"):
        qualified = [
            row for row in rows
            if row.get("short_turn") and row["short_turn"]["all_visible"]
            and row["short_turn"]["complete"] and row["short_turn"]["visible_seconds"] is not None
            and row["short_turn"].get("passed", 0) == row["short_turn"].get("total", -1)
            and row["quality"]["passed"] >= max(1, row["quality"]["total"] // 2)
        ]
        if qualified:
            if level == "instant":
                def wait(row):
                    short = row["short_turn"]
                    rate = row.get("tokens_per_second")
                    tail = 32 / rate if rate and rate > 0 else 0
                    return short["seconds"] + short["visible_seconds"] + row["load_seconds"] / 5 + tail
                return sorted(qualified, key=wait)
            rows = qualified
        elif any(row.get("short_turn") for row in rows):
            # Below the quality floor, keep the strongest measured correctness first.
            return sorted(rows, key=lambda row: (
                row["quality"]["passed"] / max(1, row["quality"]["total"]),
                value(row)), reverse=True)
    return sorted(rows, key=value, reverse=True)


def refresh_engines(profile, catalogue, hardware):
    """Update old quick rankings in memory without touching model overrides or user history."""
    if not profile or profile.get("calibration_signature") != hardware.get("calibration_signature"):
        return
    for level in ("instant", "comfort"):
        current = profile.get("levels", {}).get(level)
        if not current:
            continue
        model = catalogue.get("models", {}).get(current.get("model_id"))
        if not model:
            continue
        rows = [r for r in profile.get("measurements", [])
                if r.get("depth") == "quick" and r.get("model_id") == model["id"]
                and r.get("runtime") == catalogue["runtime_version"]
                and r.get("model_sha256") == model["sha256"]
                and r.get("calibration_signature") == hardware.get("calibration_signature")
                and r.get("backend") in catalogue["runtimes"]
                and r.get("quality", {}).get("categories")
                and all(r.get(field) is not None for field in ("load_seconds", "elapsed_seconds", "tokens_per_second"))]
        if len(rows) < 2:
            continue
        winner = ranking(rows, level)[0]
        if winner["backend"] != current.get("backend"):
            for name in ("backend", "id", "first_token", "quality", "elapsed_seconds",
                         "tokens_per_second", "suite", "depth", "short_turn"):
                current[name] = winner.get(name)


def complete(service):
    """Commit a profile only after traversing the plan. Each completed pair is durable."""
    from .downloads import Cancelled
    from .calibration_progress import CalibrationProgress
    from .hardware import memory_ok

    hardware = service.hardware
    schedule = plan(service.admission_hardware(), service.catalogue, service.data)
    if not schedule["pairs"]:
        raise ValueError("Aucun modèle admissible avec la mémoire disponible.")
    if schedule["disk_free_bytes"] < schedule["disk_budget_bytes"]:
        raise ValueError("Espace disque insuffisant pour le calibrage complet.")
    records = service.store.benchmark_summaries(hardware["fingerprint"], 500)
    successful, failures = [], []
    finished = 0
    steps_per_model = 1 + 2 * len(schedule["backends"])
    service.calibrating = CalibrationProgress(steps_per_model * len(schedule["models"]))
    for index, key in enumerate(schedule["models"]):
        service.calibrating.index = index * steps_per_model
        model = service.catalogue["models"][key]
        if service.cancel.is_set():
            raise Cancelled("Calibrage interrompu. Les essais terminés sont conservés.")
        if not memory_ok(model["size"], service.admission_hardware()):
            failures.append(dict(model=key, message="Mémoire disponible devenue insuffisante."))
            finished += len(schedule["backends"])
            continue
        try:
            service.fetch_model(model)
        except Cancelled:
            raise
        except (OSError, ValueError) as error:
            failures.append(dict(model=key, message=str(error)))
            finished += len(schedule["backends"])
            continue
        for engine_index, backend in enumerate(schedule["backends"]):
            if service.cancel.is_set():
                raise Cancelled("Calibrage interrompu. Les essais terminés sont conservés.")
            service.update(
                "benchmark", f"{finished + 1}/{schedule['pairs']} · {model['name']} · {backend}"
            )
            for offset, depth in enumerate(("quick", "extended")):
                service.calibration_step(
                    f"{model['name']} · {backend} · {'rapide' if not offset else 'approfondi'}",
                    index * steps_per_model + 2 + 2 * engine_index + offset,
                )
                if service.cancel.is_set():
                    raise Cancelled("Calibrage interrompu. Les essais terminés sont conservés.")
                try:
                    cached = reusable(records, model, backend, service, depth)
                    successful.append(
                        cached or service._measure(model, backend, "full-calibration", depth)
                    )
                except Cancelled:
                    raise
                except (OSError, RuntimeError, ValueError) as error:
                    failures.append(
                        dict(model=key, backend=backend, depth=depth, message=str(error))
                    )
                    if depth == "quick":
                        break
                finally:
                    service.engine.stop()
            finished += 1
    if service.cancel.is_set():
        raise Cancelled("Calibrage interrompu. Le profil précédent est conservé.")
    if not successful:
        raise ValueError("Aucun couple modèle et moteur n’a terminé les essais.")
    levels = {}
    for level in ("instant", "comfort", "reflect", "deep"):
        depth = "quick" if level in ("instant", "comfort") else "extended"
        pool = [row for row in successful if row["depth"] == depth]
        row = ranking(pool or successful, level)[0]
        levels[level] = {
            key: row[key]
            for key in (
                "model_id",
                "backend",
                "id",
                "first_token",
                "quality",
                "elapsed_seconds",
                "tokens_per_second",
                "suite",
                "depth",
            )
        }
        levels[level]["short_turn"] = row.get("short_turn")
    best = levels["deep"]
    models = service.catalogue["models"]
    profile = dict(service.profile or {})
    profile.update(
        model=models[best["model_id"]],
        backend=best["backend"],
        fast_model=models[levels["instant"]["model_id"]],
        levels=levels,
        fingerprint=hardware["fingerprint"],
        calibration_signature=hardware.get("calibration_signature"),
        calibrated_at=time.time(),
        context=4096 if hardware["ram"] >= 7 * GIB else 2048,
        threads=safe_threads(hardware),
        benchmark_suite=benchmarks.EXTENDED_SUITE,
        catalogue_key=catalogue_key(service.catalogue),
        measurements=[
            {
                k: row[k]
                for k in (
                    "id",
                    "backend",
                    "model_id",
                    "quality",
                    "tokens_per_second",
                    "first_token",
                    "load_seconds",
                )
            }
            for row in successful
        ],
        failures=failures,
        first_token=best["first_token"],
        tokens_per_second=best["tokens_per_second"],
    )
    return profile
