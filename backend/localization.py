"""Translate renderer metadata only, never arbitrary strings from the local database."""

import re

from .ui_messages import ENGLISH, TEMPLATES


# Only bounded, single-line slots in fixed application templates. No user-supplied
# regex, recursive traversal of private data or alteration of stored measurements.
_PATTERNS = [(source.split("{}"), text) for source, text in TEMPLATES.items()]
_SUFFIXES = {
    " Le rapport matériel n’a pas pu être enregistré.": " The hardware report could not be saved.",
    " Le temps de réflexion est ajusté au débit mesuré.": " Reasoning time adapts to measured speed.",
    " · en attente du refroidissement, état conservé.": " · waiting for cooling, state preserved.",
    " Préparez le moteur CPU pour réessayer.": " Set up the CPU engine to try again.",
}
_CADENCE = re.compile(r"(.+) · cadence (\d+) %\.")


def _arguments(value, parts):
    """Split literal separators without regex backtracking over arbitrary filenames."""
    if not value.startswith(parts[0]) or not value.endswith(parts[-1]):
        return None
    rest = value[len(parts[0]) : len(value) - len(parts[-1])]
    fields = []
    for divider in parts[1:-1]:
        field, sep, rest = rest.partition(divider)
        if not sep or not 1 <= len(field) <= 512:
            return None
        fields.append(field)
    if not 1 <= len(rest) <= 512:
        return None
    return (*fields, rest)


def _message(value, depth=0):
    """Match known application notices, keeping parameter contents literal."""
    if not isinstance(value, str) or not value:
        return value
    if value in ENGLISH:
        return ENGLISH[value]
    if len(value) > 1600 or depth >= 3:
        return value
    for suffix, translated in _SUFFIXES.items():
        if value.endswith(suffix):
            return _message(value[: -len(suffix)], depth + 1) + translated
    if match := _CADENCE.fullmatch(value):
        return f"{_message(match[1], depth + 1)} · {match[2]}% speed."
    intro, sep, context = value.partition(" Essais locaux de catégorie ")
    if sep and intro in ENGLISH:
        return ENGLISH[intro] + " " + _message("Essais locaux de catégorie " + context, depth + 1)
    # Download progress can include a filename on the left.
    name, sep, step = value.partition(" · ")
    if sep and step in ENGLISH:
        return name + sep + ENGLISH[step]
    if "\r" not in value and "\n" not in value:
        for parts, translated in _PATTERNS:
            if arguments := _arguments(value, parts):
                return translated.format(*arguments)
    return value


def _fields(row, *keys):
    if not isinstance(row, dict):
        return row
    return {**row, **{key: _message(row[key]) for key in keys if key in row}}


def _resources(state):
    result = _fields(state, "cpu_source", "gpu_source")
    if "sensors" in state:
        result["sensors"] = [_fields(sensor, "label", "source") for sensor in state["sensors"]]
    if "probe_status" in state:
        result["probe_status"] = {
            ("Graphics sensor" if key == "Sonde graphique" else key): _message(status)
            for key, status in state["probe_status"].items()
        }
    return result


def _benchmark(record):
    if "quality" in record:
        return {**record, "quality": _fields(record["quality"], "scope")}
    return record


def localize_status(state):
    language = state["preferences"]["language"]
    if (state["system_language"] if language == "system" else language) != "en":
        return state
    # Keep copies shallow. Live memory readings and calibration records belong
    # to other threads and must stay in their original format.
    result = dict(state)
    result["modes"] = {key: _fields(row, "label") for key, row in state["modes"].items()}
    result["usages"] = {key: _message(label) for key, label in state["usages"].items()}
    result["resources"] = _resources(state["resources"])
    result["job"] = _fields(state["job"], "message", "step_label")
    result["image_job"] = _fields(state["image_job"], "message")
    result["generation"] = _fields(state["generation"], "reason")
    for key in ("recommended", "companion", "vision_candidate"):
        if key in state:
            result[key] = _fields(state[key], "purpose")
    result["alternatives"] = [
        _fields(model, "relative", "compatibility", "purpose") for model in state["alternatives"]
    ]
    result["backends"] = [_fields(row, "status", "reason") for row in state["backends"]]
    result["benchmarks"] = [_benchmark(row) for row in state["benchmarks"]]
    profile = state.get("profile")
    if profile:
        result["profile"] = _fields(profile, "fast_notice")
        for key in ("model", "fast_model", "vision_model"):
            if key in profile:
                result["profile"][key] = _fields(profile[key], "purpose")
        if "failures" in profile:
            result["profile"]["failures"] = [_fields(row, "message") for row in profile["failures"]]
    return result


def localize_event(event, payload):
    if event == "plan":
        return _fields(payload, "label", "reason")
    if event == "model":
        return _fields(payload, "name", "family", "reason")
    if event == "done":
        return _fields(payload, "notice")
    if event in ("error", "status", "notice"):
        return _fields(payload, "message")
    return payload


def localize_reply(route, body, code):
    if not isinstance(body, dict):
        return body
    if code >= 400:
        return _fields(body, "error")
    if route == "/api/resources":
        return {
            **body,
            "state": _resources(body["state"]),
            "events": [_fields(row, "message") for row in body["events"]],
        }
    if route == "/api/image-generator" and "job" in body:
        return {**body, "job": _fields(body["job"], "message")}
    if route == "/api/studio":
        if "activity" in body:
            return {**body, "activity": _fields(body["activity"], "phase", "message", "reason")}
        if "extensions" in body:
            return {
                **body,
                "extensions": [
                    _fields(row, "name", "description", "instructions")
                    if row.get("builtin")
                    else row
                    for row in body["extensions"]
                ],
            }
    if route.startswith("/api/benchmark-record/"):
        return _benchmark(body)
    if route.startswith("/api/diagnostics") and "generations" in body:
        return {
            **body,
            "generations": [
                {**row, "stats": _fields(row["stats"], "notice")} if "stats" in row else row
                for row in body["generations"]
            ],
        }
    return body
