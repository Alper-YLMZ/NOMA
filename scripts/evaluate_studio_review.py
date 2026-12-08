"""Evaluate the real local review gate on labelled fixtures using a disposable Studio database."""

import argparse
import json
from pathlib import Path
import sys
import tempfile
import time

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

# Paired candidates implement the same intent. Labels never enter the review prompt.
TASKS = (
    (
        "energy",
        "Retourner l’énergie cinétique en joules : masse en kg et vitesse en m/s.",
        "m,v",
        "0.5*m*v*v",
        "0.5*m*v",
    ),
    ("temperature", "Convertir la température Celsius en Kelvin.", "c", "c+273.15", "c-273.15"),
    (
        "mean",
        "Renvoyer la moyenne d’une liste non vide de nombres.",
        "xs",
        "sum(xs)/len(xs)",
        "sum(xs)/max(xs)",
    ),
    (
        "empty",
        "Renvoyer le premier élément, ou None si la liste est vide.",
        "xs",
        "xs[0] if xs else None",
        "xs[0]",
    ),
)


def main():
    from backend.service import Service
    from backend.studio import Studio

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data-dir", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    args = parser.parse_args()
    base = (ROOT / "validation").resolve()
    if (
        not args.data_dir.resolve().is_relative_to(base)
        or not args.output.resolve().is_relative_to(base)
        or args.output.exists()
    ):
        parser.error(
            "Choose an isolated validation profile and a new report path inside validation/."
        )
    service = Service(args.data_dir.resolve(), ROOT)
    try:
        if not service.profile or len(service.studio_models()) < 2:
            raise RuntimeError("Two prepared local models are required.")
        author = service.studio_models()[0]["id"]
        report = {
            "protocol": "studio-review-fixtures-v1",
            "proposed_by": "labelled synthetic fixtures, not a model",
            "main_model_identity": author,
            "runs": [],
        }
        with tempfile.TemporaryDirectory(dir=base) as temp:
            service.studio = Studio(Path(temp) / "studio.sqlite3")
            for number, (key, task, parameters, good, bad) in enumerate(TASKS):
                for valid in (True, False) if number % 2 == 0 else (False, True):
                    state = service.studio.create(key)
                    path = "formula.py"
                    code = f"def compute({parameters}):\n    return {good if valid else bad}\n"
                    proposal = service.studio.stage(
                        state["id"],
                        state["revision"],
                        "Implémentation de compute.",
                        [{"path": path, "content": code}],
                        [],
                        task=task,
                        author=author,
                    )["proposal"]
                    started = time.monotonic()
                    result = service.studio_review(
                        {
                            "id": state["id"],
                            "revision": state["revision"],
                            "proposal_id": proposal["id"],
                        }
                    )["proposal"]["review"]
                    report["runs"].append(
                        {
                            "case": key,
                            "valid": valid,
                            "verdict": result["verdict"],
                            "reviewer": result["model"],
                            "seconds": round(time.monotonic() - started, 3),
                            "reason": result["reason"],
                        }
                    )
                    print(key, valid, result["verdict"], flush=True)
        args.output.write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")
    finally:
        service.close()


if __name__ == "__main__":
    main()
