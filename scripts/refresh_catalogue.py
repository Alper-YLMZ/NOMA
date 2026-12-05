"""Maintainer tool: pin public GGUF metadata. Never called by the application."""

import json
from pathlib import Path
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
ENTRIES = [
    (
        "smol-360m",
        "HuggingFaceTB/SmolLM2-360M-Instruct-GGUF",
        "SmolLM2",
        False,
        "Petit processeur, tâches simples",
        4,
    ),
    (
        "smol-1.7b",
        "HuggingFaceTB/SmolLM2-1.7B-Instruct-GGUF",
        "SmolLM2",
        False,
        "CPU et mémoire réduite, anglais surtout",
        8,
    ),
    (
        "smol-3b",
        "ggml-org/SmolLM3-3B-GGUF",
        "SmolLM3",
        True,
        "Chat multilingue et raisonnement sur CPU",
        12,
    ),
    (
        "granite-micro",
        "ibm-granite/granite-4.0-micro-GGUF",
        "Granite",
        False,
        "Documents, rédaction et instructions structurées",
        12,
    ),
    (
        "granite-2b",
        "ibm-granite/granite-3.3-2b-instruct-GGUF",
        "Granite",
        True,
        "Documents courts et mémoire modeste",
        8,
    ),
    (
        "granite-8b",
        "ibm-granite/granite-3.3-8b-instruct-GGUF",
        "Granite",
        True,
        "Documents et rédaction sur carte graphique",
        16,
    ),
    (
        "ministral-3b",
        "unsloth/Ministral-3-3B-Instruct-2512-GGUF",
        "Ministral",
        False,
        "Chat et rédaction en français",
        12,
    ),
    (
        "ministral-8b",
        "unsloth/Ministral-3-8B-Instruct-2512-GGUF",
        "Ministral",
        False,
        "Français, rédaction et usage général sur GPU",
        24,
    ),
    (
        "ministral-14b",
        "unsloth/Ministral-3-14B-Instruct-2512-GGUF",
        "Ministral",
        False,
        "Carte graphique avec beaucoup de mémoire",
        32,
    ),
    (
        "phi-mini",
        "unsloth/Phi-4-mini-instruct-GGUF",
        "Phi",
        False,
        "Logique, code et consignes précises",
        12,
    ),
]


def main():
    path = ROOT / "backend" / "catalogue.json"
    catalogue = json.loads(path.read_text(encoding="utf-8"))
    for model in catalogue["models"].values():
        model.update(
            family="Qwen",
            thinking=True,
            purpose="Chat multilingue, code et raisonnement",
            min_ram=4 if model["id"] == "0.8b" else 8,
        )
    for model_id, repo, family, thinking, purpose, ram in ENTRIES:
        try:
            request = urllib.request.Request(
                f"https://huggingface.co/api/models/{repo}?blobs=true",
                headers={"User-Agent": "NOMA-catalogue-maintainer"},
            )
            with urllib.request.urlopen(request, timeout=30) as response:
                metadata = json.load(response)
            candidates = [
                x
                for x in metadata["siblings"]
                if x["rfilename"].lower().endswith("q4_k_m.gguf")
                and "mmproj" not in x["rfilename"].lower()
            ]
            if not candidates:
                raise ValueError("Q4_K_M monofichier absent")
            file = candidates[0]
            licence = metadata.get("cardData", {}).get("license")
            if licence not in ("apache-2.0", "mit"):
                raise ValueError(f"Licence à vérifier : {licence}")
            catalogue["models"][model_id] = dict(
                id=model_id,
                name=file["rfilename"].replace("-Q4_K_M.gguf", ""),
                file=file["rfilename"],
                size=file["size"],
                sha256=file["lfs"]["sha256"],
                url=f"https://huggingface.co/{repo}/resolve/{metadata['sha']}/{file['rfilename']}",
                source=f"https://huggingface.co/{repo}",
                license="Apache-2.0" if licence == "apache-2.0" else "MIT",
                family=family,
                thinking=thinking,
                purpose=purpose,
                min_ram=ram,
            )
            print(model_id, file["rfilename"], file["size"], licence, flush=True)
        except Exception as exc:
            print("SKIPPED", model_id, str(exc), flush=True)
    catalogue["version"] = 2
    path.write_text(json.dumps(catalogue, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
