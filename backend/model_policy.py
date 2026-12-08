"""Memory admission and explicit, reversible overrides. Never rank intelligence by file size."""

from .hardware import GIB, memory_ok

LEVELS = ("instant", "comfort", "reflect", "deep")


def alternatives(hardware, models, reference, data):
    rows = []
    for model in models.values():
        # Windows reserves a little of the advertised RAM; actual headroom remains mandatory.
        if model.get("min_ram", 4) * GIB > hardware["ram"] + 0.5 * GIB or not memory_ok(
            model["size"], hardware
        ):
            continue
        ratio = model["size"] / reference["size"] if reference else 1
        rows.append(
            {
                **model,
                "installed": (data / "models" / model["file"]).is_file(),
                "memory_estimate": int(model["size"] * 1.15 + 1.3 * GIB),
                "relative": "Plus léger"
                if ratio < 0.85
                else "Plus lourd"
                if ratio > 1.15
                else "Gabarit proche",
                "compatibility": "Mémoire estimée compatible ; essai requis",
            }
        )
    return sorted(rows, key=lambda row: row["size"])


def resolve(profile, overrides, models, level, messages):
    from .routing import route

    chosen = overrides.get(level)
    if chosen and chosen in models:
        return models[chosen], "Modèle choisi pour ce niveau dans les réglages."
    measured = profile.get("levels", {}).get(level, {})
    if measured.get("model_id") in models:
        return models[measured["model_id"]], "Recommandation mesurée pour ce niveau sur cet ordinateur."
    return route(profile, level, messages)


def limits(mode, state, hardware):
    """Answer completion is not shortened by power state; the governor adjusts cadence."""
    return dict(mode)
