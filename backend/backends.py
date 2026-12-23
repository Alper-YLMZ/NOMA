"""Backend policy; availability is never inferred from a marketing device name alone."""

from pathlib import Path

LABELS = {"cpu": "CPU", "vulkan": "Vulkan", "cuda": "CUDA", "rocm": "ROCm", "sycl": "SYCL"}


def candidates(hardware, catalogue, data):
    if hardware.get("os") != "Windows":
        return ["cpu"]
    names = " ".join(gpu["name"].lower() for gpu in hardware.get("gpu", []))
    if not names or all(word in names for word in ("microsoft", "basic")):
        return ["cpu"]
    order = []
    if "nvidia" in names and "cuda" in catalogue["runtimes"]:
        order.append("cuda")
    # ROCm/SYCL are tested when an optional runtime has already been prepared.
    # No vendor toolkit or driver is ever installed by NOMA.
    optional = "rocm" if any(word in names for word in ("amd", "radeon")) else "sycl"
    marker = Path(data) / "runtime" / catalogue["runtime_version"] / optional / "verified.json"
    if optional in catalogue["runtimes"] and marker.is_file():
        order.append(optional)
    return [*order, "vulkan", "cpu"]


def capabilities(hardware, catalogue, data):
    planned = candidates(hardware, catalogue, data)
    names = " ".join(gpu["name"].casefold() for gpu in hardware.get("gpu", []))
    def explanation(key):
        if key in planned:
            return "Admis pour essai. La compatibilité effective dépend du résultat de génération."
        if hardware.get("os") != "Windows":
            return "Ce moteur accéléré est distribué pour Windows x64."
        vendors = {"cuda": ("nvidia",), "rocm": ("amd", "radeon"), "sycl": ("intel",)}
        if key in vendors and not any(tag in names for tag in vendors[key]):
            return "Aucun adaptateur du constructeur correspondant détecté."
        if key in ("rocm", "sycl"):
            return "Moteur expérimental local vérifié indisponible."
        return "Aucun adaptateur graphique compatible identifié."

    rows = [
        {
            "id": key,
            "name": name,
            "status": "Essai automatique" if key in planned else "Option expérimentale",
            "reason": explanation(key),
            "integrated": True,
            "can_test": key in planned,
        }
        for key, name in LABELS.items()
        if key in catalogue["runtimes"]
    ]
    rows.extend(
        [
            {
                "id": "metal",
                "name": "Metal / MLX · Apple Silicon",
                "status": "Portage macOS à développer",
                "integrated": False,
            },
            {
                "id": "npu",
                "name": "NPU · ONNX Runtime GenAI",
                "status": "Adaptateur et modèles spécifiques à développer",
                "integrated": False,
            },
        ]
    )
    return rows
