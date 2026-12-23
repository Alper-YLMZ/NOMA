"""Read AMD's existing driver API in an isolated process. Never set clocks/fans/voltages."""

import ctypes
import json
import os
import sys
import time
from pathlib import Path


def amd_temperature():
    if os.name != "nt":
        return {}
    library = Path(os.environ.get("SystemRoot", r"C:\Windows")) / "System32" / "atiadlxx.dll"
    if not library.is_file():
        return {}
    # Absolute System32 path only, never a DLL from the working directory.
    adl = ctypes.CDLL(str(library))
    crt = ctypes.CDLL("msvcrt")
    crt.malloc.argtypes = [ctypes.c_size_t]
    crt.malloc.restype = ctypes.c_void_p
    allocator_type = ctypes.WINFUNCTYPE(ctypes.c_void_p, ctypes.c_int)
    allocator = allocator_type(crt.malloc)
    context = ctypes.c_void_p()
    create = adl.ADL2_Main_Control_Create
    create.argtypes = [allocator_type, ctypes.c_int, ctypes.POINTER(ctypes.c_void_p)]
    create.restype = ctypes.c_int
    if create(allocator, 1, ctypes.byref(context)) != 0:
        return {}
    try:
        count = ctypes.c_int()
        adl.ADL2_Adapter_NumberOfAdapters_Get.argtypes = [
            ctypes.c_void_p,
            ctypes.POINTER(ctypes.c_int),
        ]
        if adl.ADL2_Adapter_NumberOfAdapters_Get(context, ctypes.byref(count)) != 0:
            return {}
        readings = {"device_temperatures": []}

        # Layout follows AMD's MIT-licensed ADL AdapterInfo declaration.
        # See docs/licenses/AMD-ADL-SDK.txt. PCI topology prevents display outputs
        # from appearing as several copies of the same physical GPU.
        class AdapterInfo(ctypes.Structure):
            _fields_ = [
                ("size", ctypes.c_int),
                ("index", ctypes.c_int),
                ("udid", ctypes.c_char * 256),
                ("bus", ctypes.c_int),
                ("device", ctypes.c_int),
                ("function", ctypes.c_int),
                ("vendor", ctypes.c_int),
                ("name", ctypes.c_char * 256),
                ("display", ctypes.c_char * 256),
                ("present", ctypes.c_int),
                ("exists", ctypes.c_int),
                ("driver", ctypes.c_char * 256),
                ("driver_ext", ctypes.c_char * 256),
                ("pnp", ctypes.c_char * 256),
                ("os_display_index", ctypes.c_int),
            ]

        adapters = None
        if 0 < count.value <= 64:
            getter = getattr(adl, "ADL2_Adapter_AdapterInfo_Get", None)
            if getter:
                array = (AdapterInfo * count.value)()
                for item in array:
                    item.size = ctypes.sizeof(AdapterInfo)
                getter.argtypes = [ctypes.c_void_p, ctypes.c_void_p, ctypes.c_int]
                getter.restype = ctypes.c_int
                if getter(context, array, ctypes.sizeof(array)) == 0:
                    adapters = array

        class Sensor(ctypes.Structure):
            _fields_ = [("supported", ctypes.c_int), ("value", ctypes.c_int)]

        class PMLog(ctypes.Structure):
            _fields_ = [("size", ctypes.c_int), ("sensors", Sensor * 256)]

        query = getattr(adl, "ADL2_New_QueryPMLogData_Get", None)
        if query:
            query.argtypes = [ctypes.c_void_p, ctypes.c_int, ctypes.POINTER(PMLog)]
            query.restype = ctypes.c_int
        get_temp = adl.ADL2_OverdriveN_Temperature_Get
        get_temp.argtypes = [
            ctypes.c_void_p,
            ctypes.c_int,
            ctypes.c_int,
            ctypes.POINTER(ctypes.c_int),
        ]
        get_temp.restype = ctypes.c_int
        seen = set()
        for slot in range(min(max(count.value, 0), 32)):
            info = adapters[slot] if adapters is not None else None
            index = info.index if info is not None else slot
            physical = (
                f"amd-pci:{info.vendor}:{info.bus}:{info.device}:{info.function}"
                if info is not None and min(info.bus, info.device, info.function) >= 0
                else f"amd-adl:{index}"
            )
            if physical in seen:
                continue
            component = (
                info.name.decode("mbcs", errors="replace").strip()
                if info is not None
                else f"Adaptateur AMD ADL {index}"
            )
            scope = (
                "PCI bus/device/function"
                if physical.startswith("amd-pci")
                else "session adapter index"
            )
            got_gpu = False
            if query:
                data = PMLog()
                data.size = ctypes.sizeof(data)
                if query(context, index, ctypes.byref(data)) == 0:
                    for sensor, name in [(8, "gpu_c"), (27, "gpu_hotspot_c"), (32, "cpu_c")]:
                        row = data.sensors[sensor]
                        if row.supported and 5 < row.value < 130:
                            readings[name] = max(readings.get(name, 0), row.value)
                            readings["device_temperatures"].append(
                                dict(
                                    id=f"{physical}:{name}",
                                    kind=name,
                                    value=row.value,
                                    component=component,
                                    source="Pilote AMD · ADL",
                                    at=time.time(),
                                    identity_scope=scope,
                                )
                            )
                            got_gpu |= name == "gpu_c"
                    power = data.sensors[23]
                    if power.supported and 0 < power.value < 1000:
                        # Windows may enumerate the same physical GPU for multiple outputs.
                        readings["gpu_power_w"] = max(readings.get("gpu_power_w", 0), power.value)
            value = ctypes.c_int()
            if not got_gpu and get_temp(context, index, 1, ctypes.byref(value)) == 0:
                temperature = value.value / 1000
                if 5 < temperature < 130:
                    readings["gpu_c"] = max(readings.get("gpu_c", 0), temperature)
                    readings["device_temperatures"].append(
                        dict(
                            id=f"{physical}:gpu_c",
                            kind="gpu_c",
                            value=temperature,
                            component=component,
                            source="Pilote AMD · ADL",
                            at=time.time(),
                            identity_scope=scope,
                        )
                    )
                    got_gpu = True
            if got_gpu:
                seen.add(physical)
        if "gpu_c" in readings:
            readings["gpu_source"] = "Pilote AMD · ADL"
        if "cpu_c" in readings:
            readings["cpu_source"] = "Pilote AMD · APU"
        return readings
    finally:
        adl.ADL2_Main_Control_Destroy.argtypes = [ctypes.c_void_p]
        adl.ADL2_Main_Control_Destroy(context)


if __name__ == "__main__":

    def sample():
        try:
            try:
                result = amd_temperature()
            except (OSError,ValueError,AttributeError):
                result = {}
            try:
                from backend.dxgi import driver_temperatures
            except ModuleNotFoundError:
                from dxgi import driver_temperatures
            try:
                readings, reasons = driver_temperatures()
                result["driver_status"] = reasons
                result.setdefault("device_temperatures",[]).extend(readings)
                for reading in readings:
                    if reading["value"] > result.get("gpu_c",0):
                        result.update(gpu_c=reading["value"],gpu_source=reading["source"])
            except (OSError,ValueError,AttributeError):
                result["driver_status"] = {"WDDM":"Interface indisponible"}
            print(json.dumps(result), flush=True)
        except Exception:
            print("{}", flush=True)

    if "--serve" in sys.argv:
        for line in sys.stdin:
            if line.strip() == "sample":
                sample()
    else:
        sample()
