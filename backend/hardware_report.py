"""Shareable calibration diagnostics assembled exclusively from technical fields."""

import json
import os
import platform
import time
import uuid

from .backends import capabilities


def fields(row, keys):
    return {key: row.get(key) for key in keys}


def failure_reason(message):
    text = str(message).casefold()
    for terms, reason in [
        (("mémoire", "memory"), "Mémoire disponible insuffisante"),
        (("température", "thermal"), "Condition thermique"),
        (("expired", "timeout", "délai"), "Délai dépassé"),
        (("télécharg", "download", "connect"), "Téléchargement ou connexion interrompu"),
        (("sha256", "empreinte", "intégrité"), "Vérification d’intégrité échouée"),
    ]:
        if any(term in text for term in terms):
            return reason
    return "Échec de l’essai, cause indéterminée"


def save(service, purpose, outcome, started, error_kind=None, reuse_ids=()):
    hardware = service.hardware
    state = service.monitor.state
    rows = service.store.benchmark_summaries(hardware["fingerprint"], 500)
    current = [r for r in rows if r.get("at", 0) >= started]
    profile = service.profile or {}
    known = {row["id"]: row for row in rows}
    reused = [
        known[level["id"]]
        for level in profile.get("levels", {}).values()
        if level.get("id") in known and known[level["id"]] not in current
    ]
    reused.extend(known[key] for key in reuse_ids if key in known)
    measured = {row["id"]: row for row in [*current, *reused]}
    report = {
        "schema": "noma-hardware-v1",
        "version": "0.8.3",
        "created": time.time(),
        "started": started,
        "operation": purpose,
        "outcome": outcome,
        "error_type": error_kind,
        "os": {**fields(hardware, ("os", "arch")), "build": platform.version()},
        "hardware": fields(hardware, ("cpu", "cores", "threads", "ram", "drivers")),
        "gpus": [
            fields(gpu, ("name", "vendor_id", "vram", "shared_memory_max"))
            for gpu in hardware.get("gpu", [])
        ],
        "engines": capabilities(hardware, service.catalogue, service.data),
        "runtime_version": service.catalogue["runtime_version"],
        "resources": fields(
            state, ("available_bytes", "total_bytes", "memory_percent", "on_battery", "cpu_percent")
        ),
        "sensor_providers": state.get("probe_status", {}),
        "sensors": [
            fields(s, ("unit", "value", "validity", "age_seconds", "source"))
            | {
                "metric": s["id"]
                if not s.get("component")
                else s["id"].split(":")[-1]
                if s["id"].split(":")[-1] in ("cpu_c", "gpu_c", "gpu_hotspot_c")
                else "temperature"
            }
            for s in service.monitor.sensor_records(state, time.time())
        ],
        "selection": {
            mode: fields(row, ("model_id", "backend", "id", "short_turn"))
            for mode, row in profile.get("levels", {}).items()
        },
        "measurements": [
            fields(
                r,
                (
                    "id",
                    "at",
                    "backend",
                    "model_id",
                    "suite",
                    "depth",
                    "first_token",
                    "elapsed_seconds",
                    "load_seconds",
                    "tokens_per_second",
                    "short_turn",
                    "on_battery",
                ),
            )
            | {
                "accuracy": fields(r.get("quality", {}), ("passed", "total", "categories")),
                "resources": fields(
                    r.get("resources", {}),
                    (
                        "available_min_bytes",
                        "rss_peak_bytes",
                        "gpu_memory_peak_bytes",
                        "cpu_peak_c",
                        "gpu_peak_c",
                    ),
                ),
                "protocol": fields(
                    r.get("protocol", {}),
                    ("context", "threads", "temperature", "seed", "reasoning_budget"),
                ),
            }
            for r in measured.values()
        ],
        "reused_measurements": [key for key in reuse_ids if key in known],
        "benchmark_failures": [
            {
                **fields(row, ("model", "backend", "depth")),
                "reason": failure_reason(row.get("message", "")),
            }
            for row in profile.get("failures", [])
            if isinstance(row, dict)
        ]
        if purpose.startswith("calibration-") and outcome == "ready"
        else [],
        "measured_this_run": [r["id"] for r in current],
    }
    directory = service.data / "hardware-reports"
    directory.mkdir(exist_ok=True)
    name = time.strftime("%Y%m%d-%H%M%S") + "-" + uuid.uuid4().hex[:8]
    temporary = directory / (name + ".tmp")
    temporary.write_text(
        json.dumps(report, indent=2, ensure_ascii=False, allow_nan=False), encoding="utf-8"
    )
    os.replace(temporary, directory / (name + ".json"))
