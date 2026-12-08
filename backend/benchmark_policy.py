"""Explicit multicriteria utility. These weights are policy, not measured IQ."""


def utility(record):
    quality = record.get("quality") or {}
    total = quality.get("total", 0)
    quality_score = quality.get("passed", 0) / total if total else 0
    throughput = max(0, record.get("tokens_per_second") or 0)
    latency = record.get("first_token")
    load = record.get("load_seconds")
    resources = record.get("resources") or {}
    external = max(0, resources.get("external_cpu_peak_percent") or 0)
    # Saturating speed rewards prevent a very fast wrong answer dominating.
    return round(
        60 * quality_score
        + 20 * throughput / (throughput + 12)
        + (12 / (1 + max(0, latency)) if latency is not None else 0)
        + (8 / (1 + max(0, load) / 5) if load is not None else 0)
        - min(8, external / 12.5),
        4,
    )


def summary(record):
    result = {
        key: value
        for key, value in record.items()
        if key not in ("cases", "hardware", "fingerprint")
    }
    result["resources"] = {
        key: value for key, value in record.get("resources", {}).items() if key != "samples"
    }
    result["selection_utility"] = utility(record)
    return result


def measured_choice(models, records, category, loaded=None, *, include_backend=False):
    """Use like-for-like category evidence; don't equate untested with failure."""
    latest = {}
    for row in records:  # SQLite returns newest first.
        if row.get("depth") != "extended":
            continue
        scores = row.get("quality", {}).get("categories", {})
        score = scores.get(category)
        key = (row["model_id"], row.get("backend"))
        if score and score.get("total") and key not in latest:
            latest[key] = (row, score)
    available = {model["id"]: model for model in models}
    candidates = [key for key in latest if key[0] in available]
    if len({key[0] for key in candidates}) < 2:
        return None

    def rank(key):
        row, score = latest[key]
        accuracy = score["passed"] / score["total"]
        switching = 0 if key[0] == loaded else min(12, max(0, row.get("load_seconds") or 0))
        return accuracy, utility(row) - switching

    winner = max(candidates, key=rank)
    if not latest[winner][1]["passed"]:
        return None
    model = available[winner[0]]
    return (model, winner[1]) if include_backend else model
