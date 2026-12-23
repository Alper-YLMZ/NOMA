"""Plan a sustained generation from per-machine measurements; never run probe output."""

import ast
import json

from .downloads import Cancelled

PROBE_VERSION = 1


def sample_project(engine, cancel):
    """Time the real structured output path on a small, reproducible two-module project."""
    parts = []
    schema = {
        "type": "object",
        "properties": {"model": {"type": "string"}, "tests": {"type": "string"}},
        "required": ["model", "tests"],
        "additionalProperties": False,
    }
    stats = engine.stream(
        [{"role": "user", "content": (
            "Génère deux fichiers Python courts, sans Markdown. Dans model, définis la fonction "
            "moyenne(valeurs) qui refuse une liste vide avec ValueError. Dans tests, importe "
            "moyenne depuis model et écris deux tests unittest, normal et vide."
        )}],
        "comfort", lambda event, data: parts.append(data["text"]) if event == "token" else None,
        benchmark=True, max_tokens=300, response_schema=schema,
    )
    if cancel.is_set() or stats.get("finish_cause") in ("critical_memory", "governor_error"):
        raise Cancelled("Mesure de projet interrompue.")
    valid = False
    if stats.get("finish") == "stop" and not stats.get("interrupted"):
        try:
            files = json.loads("".join(parts))
            model = ast.parse(files["model"])
            suite = ast.parse(files["tests"])
            valid = any(
                isinstance(node, ast.FunctionDef) and node.name == "moyenne"
                for node in model.body
            ) and sum(
                isinstance(node, ast.FunctionDef) and node.name.startswith("test")
                for node in ast.walk(suite)
            ) >= 2
        except (KeyError, ValueError, TypeError, SyntaxError, RecursionError):
            pass
    return {
        "version": PROBE_VERSION,
        "structure_valid": valid,
        **{key: stats.get(key) for key in ("tokens", "seconds", "first_token", "tokens_per_second", "finish")},
    }


def context_window(hardware, model, backend, usage):
    """Expand code context only with headroom for KV cache and background apps."""
    gib = 1024**3
    if hardware["ram"] < 7 * gib:
        return 2048
    room = hardware["available"] - model["size"]
    vram = max((gpu.get("vram") or 0 for gpu in hardware.get("gpu", ())), default=0)
    if usage == "assistant" or hardware.get("battery") or room < 4 * gib:
        return 4096
    # iGPU memory is shared. Never add it to the RAM budget.
    if backend != "cpu" and vram >= gib and vram - model["size"] < 2 * gib:
        return 4096
    if hardware["ram"] >= 20 * gib and room >= 8 * gib and (
        backend == "cpu" or vram - model["size"] >= 4 * gib
    ):
        return 16384
    return 8192


def select_engine(records, model, runtime, hardware, on_battery, loaded, fallback):
    """Use one latest compatible observation per backend, with a warm-start adjustment."""
    rows = {}
    for row in records:
        if (
            row.get("model_id") != model["id"]
            or row.get("model_sha256") != model["sha256"]
            or row.get("runtime") != runtime
            or row.get("calibration_signature") != hardware.get("calibration_signature")
            or bool(row.get("on_battery")) != on_battery
            or row.get("depth") != "quick"
        ):
            continue
        probe = row.get("studio_probe") or {}
        valid_probe = (
            probe.get("version") == PROBE_VERSION
            and probe.get("structure_valid")
            and (probe.get("tokens_per_second") or 0) > 0
        )
        speed = probe["tokens_per_second"] if valid_probe else row.get("tokens_per_second")
        if not speed or speed <= 0:
            continue
        backend = row["backend"]
        if backend in rows and (rows[backend][0] or not valid_probe):
            continue
        load = 0 if loaded == backend else max(0, row.get("load_seconds") or 0)
        estimate = load + 1024 / speed
        rows[backend] = (valid_probe, estimate, speed)
    if not rows:
        return fallback, "Moteur du profil calibré, sans essai de projet comparable."
    winner = min(rows, key=lambda key: (not rows[key][0], rows[key][1]))
    probe, _, rate = rows[winner]
    source = "projet" if probe else "court"
    return winner, (
        f"{winner.upper()} · essai {source} à {rate:.1f} tokens/s. "
        "Choix sur le temps estimé pour 1 024 tokens, chargement compris."
    )
