"""Read-only hardware discovery and conservative model admission rules."""

import hashlib
import json
import os
import platform
import psutil

GIB = 1024**3


def discover():
    memory = psutil.virtual_memory()
    result = dict(
        cpu=platform.processor(),
        cores=psutil.cpu_count(logical=False) or 2,
        threads=psutil.cpu_count() or 2,
        ram=memory.total,
        available=memory.available,
        gpu=[],
        os=platform.system(),
        arch=platform.machine(),
        battery=False,
    )
    drivers = []
    battery = psutil.sensors_battery()
    result["battery"] = bool(battery and not battery.power_plugged)
    if os.name == "nt":
        import winreg

        try:
            with winreg.OpenKey(
                winreg.HKEY_LOCAL_MACHINE, r"HARDWARE\DESCRIPTION\System\CentralProcessor\0"
            ) as key:
                result["cpu"] = winreg.QueryValueEx(key, "ProcessorNameString")[0].strip()
        except OSError:
            pass
        # AdapterRAM from WMI is a uint32 and wraps on modern GPUs. The registry
        # supplies the actual 64-bit dedicated-memory value when the driver exposes it.
        try:
            with winreg.OpenKey(
                winreg.HKEY_LOCAL_MACHINE,
                r"SYSTEM\CurrentControlSet\Control\Class\{4d36e968-e325-11ce-bfc1-08002be10318}",
            ) as root:
                for i in range(winreg.QueryInfoKey(root)[0]):
                    name = winreg.EnumKey(root, i)
                    if not name.isdigit():
                        continue
                    with winreg.OpenKey(root, name) as key:
                        try:
                            desc = winreg.QueryValueEx(key, "DriverDesc")[0]
                            try:
                                drivers.append((desc, str(winreg.QueryValueEx(key, "DriverVersion")[0])))
                            except OSError:
                                pass
                            try:
                                vram = winreg.QueryValueEx(key, "HardwareInformation.qwMemorySize")[
                                    0
                                ]
                            except OSError:
                                vram = 0
                            if isinstance(vram, bytes):
                                vram = int.from_bytes(vram, "little")
                            if not any(x["name"] == desc for x in result["gpu"]):
                                result["gpu"].append(dict(name=desc, vram=int(vram)))
                        except OSError:
                            pass
        except OSError:
            pass
    # Keep the historical fingerprint for compatible calibrations and model caches.
    # DXGI reports dedicated and shared graphics memory separately and gives each
    # adapter a stable session LUID, even when two cards have the same display name.
    legacy_gpu = [dict(gpu) for gpu in result["gpu"]]
    if os.name == "nt":
        try:
            from .dxgi import adapters

            measured = adapters()
            if measured:
                result["gpu"] = measured
        except (OSError, RuntimeError, ValueError):
            pass
    result["fingerprint"] = hashlib.sha256(
        json.dumps(
            [result["cpu"], result["ram"], legacy_gpu, result["os"], result["arch"]],
            sort_keys=True,
        ).encode()
    ).hexdigest()[:16]
    adapters_for_cache = sorted((gpu["name"], gpu.get("vendor_id", 0), gpu.get("device_id", 0),
                                 gpu.get("vram", 0), gpu.get("shared_memory_max", 0)) for gpu in result["gpu"])
    result["drivers"] = [{"adapter": name, "version": version} for name,version in drivers]
    result["calibration_signature"] = hashlib.sha256(json.dumps(
        [result["fingerprint"], sorted(drivers), adapters_for_cache, platform.version()],
        sort_keys=True).encode()).hexdigest()[:20]
    return result


def recommend(hw, catalogue, usage="balanced"):
    """One model only. Unknown VRAM never counts as dedicated GPU capacity."""
    free = hw["available"] / GIB
    total = hw["ram"] / GIB
    vram = max([x.get("vram", 0) for x in hw.get("gpu", [])] or [0]) / GIB
    if total < 3.5 or free < 1.8:
        return None
    if total >= 28 and free >= 12 and vram >= 10 and not hw.get("battery"):
        target = "9b"
    elif total >= 14 and free >= 6 and vram >= 5 and not hw.get("battery"):
        target = "4b"
    elif total >= 22 and free >= 7:
        # A roomy laptop can afford a reasoning-capable primary on CPU/shared GPU.
        # Unknown dedicated VRAM must not force a writing-only compact profile.
        target = "4b"
    elif total >= 14 and free >= 5:
        target = "smol-3b"
    elif total >= 7 and free >= 3.5:
        target = "granite-2b"
    else:
        target = "0.8b"
    if usage == "writing" and total >= 7 and free >= 3.5:
        target = (
            "ministral-14b"
            if vram >= 18 and free >= 16 and total >= 48
            else "ministral-8b"
            if vram >= 9 and free >= 10 and total >= 22
            else "ministral-3b"
            if free >= 5 and total >= 11
            else "granite-2b"
        )
    elif usage == "documents" and total >= 7 and free >= 3.5:
        target = (
            "granite-8b"
            if vram >= 8 and free >= 10 and total >= 22
            else "granite-micro"
            if free >= 5 and total >= 11
            else "granite-2b"
        )
    elif usage == "code" and total >= 11 and free >= 5 and vram < 10:
        target = "phi-mini"
    return catalogue[target]


def fallback_models(model, catalogue):
    """Try only smaller files; alternate architectures can recover compatibility."""
    priorities = ["4b", "smol-3b", "granite-micro", "granite-2b", "2b", "smol-1.7b", "0.8b"]
    return [
        catalogue[key]
        for key in priorities
        if key in catalogue and catalogue[key]["size"] < model["size"]
    ]


def companion_for(model, hw, catalogue):
    """Select a lighter challenger for a measured quick calibration."""
    vram = max([x.get("vram", 0) for x in hw.get("gpu", [])] or [0]) / GIB
    if (
        model["size"] > 2.3 * GIB
        and vram >= 8
        and hw["available"] > 9 * GIB
        and not hw.get("battery")
    ):
        return catalogue["ministral-3b"]
    for key in ("2b", "smol-1.7b", "0.8b"):
        lighter = catalogue.get(key)
        if lighter and lighter["size"] <= model["size"] * 0.55 and memory_ok(lighter["size"], hw):
            return lighter
    lighter = catalogue.get("0.8b")
    if lighter and lighter["size"] < model["size"] and memory_ok(lighter["size"], hw):
        return lighter
    return None


def safe_threads(hw):
    # Leave physical cores available to Windows; no affinity or power-plan changes.
    return max(1, min(8, hw["cores"] - 1, hw["cores"] // 2 if hw.get("battery") else 8))


def memory_ok(model_size, hw=None):
    hw = hw or discover()
    # Account for working buffers, OS headroom and the deliberately short context.
    required = model_size * 1.15 + 1.3 * GIB
    return hw["available"] > required
