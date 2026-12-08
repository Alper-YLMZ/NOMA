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


def measured_choice(models, records, category, loaded=None):
    """Use like-for-like category evidence; don't equate untested with failure."""
    latest = {}
    for row in records:  # SQLite returns newest first.
        if row.get("depth") != "extended":
            continue
        scores = row.get("quality", {}).get("categories", {})
        score = scores.get(category)
        if score and score.get("total") and row["model_id"] not in latest:
            latest[row["model_id"]] = (row, score)
    candidates = [m for m in models if m["id"] in latest]
    if len(candidates) < 2:
        return None

    def rank(model):
        row, score = latest[model["id"]]
        accuracy = score["passed"] / score["total"]
        switching = 0 if model["id"] == loaded else min(12, max(0, row.get("load_seconds") or 0))
        return accuracy, utility(row) - switching

    winner = max(candidates, key=rank)
    return winner if latest[winner["id"]][1]["passed"] > 0 else None
