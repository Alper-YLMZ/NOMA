"""Read Windows DXGI adapter identities and memory classes without a driver."""

import ctypes
from ctypes import wintypes
import os
import uuid


class _Guid(ctypes.Structure):
    _fields_ = [
        ("data1", wintypes.DWORD),
        ("data2", wintypes.WORD),
        ("data3", wintypes.WORD),
        ("data4", ctypes.c_ubyte * 8),
    ]

    @classmethod
    def parse(cls, value):
        return cls.from_buffer_copy(uuid.UUID(value).bytes_le)


class _Luid(ctypes.Structure):
    _fields_ = [("low", wintypes.DWORD), ("high", wintypes.LONG)]


class _AdapterDesc1(ctypes.Structure):
    _fields_ = [
        ("description", wintypes.WCHAR * 128),
        ("vendor_id", wintypes.UINT),
        ("device_id", wintypes.UINT),
        ("subsystem_id", wintypes.UINT),
        ("revision", wintypes.UINT),
        ("dedicated_video_memory", ctypes.c_size_t),
        ("dedicated_system_memory", ctypes.c_size_t),
        ("shared_system_memory", ctypes.c_size_t),
        ("luid", _Luid),
        ("flags", wintypes.UINT),
    ]


def _method(pointer, index, return_type, *arguments):
    vtable = ctypes.cast(pointer, ctypes.POINTER(ctypes.POINTER(ctypes.c_void_p))).contents
    return ctypes.WINFUNCTYPE(return_type, ctypes.c_void_p, *arguments)(vtable[index])


def adapters():
    """Return physical adapters; shared_system_memory is a capacity, not used VRAM."""
    if os.name != "nt":
        return []
    dxgi = ctypes.WinDLL("dxgi", use_last_error=True)
    dxgi.CreateDXGIFactory1.argtypes = [ctypes.POINTER(_Guid), ctypes.POINTER(ctypes.c_void_p)]
    dxgi.CreateDXGIFactory1.restype = wintypes.LONG
    factory = ctypes.c_void_p()
    identifier = _Guid.parse("770aae78-f26f-4dba-a829-253c83d1b387")
    if dxgi.CreateDXGIFactory1(ctypes.byref(identifier), ctypes.byref(factory)) < 0:
        return []
    found = []
    try:
        enumerate_adapter = _method(
            factory, 12, wintypes.LONG, wintypes.UINT, ctypes.POINTER(ctypes.c_void_p)
        )
        for index in range(32):
            adapter = ctypes.c_void_p()
            if enumerate_adapter(factory, index, ctypes.byref(adapter)) != 0:
                break
            try:
                description = _AdapterDesc1()
                get_description = _method(adapter, 10, wintypes.LONG, ctypes.POINTER(_AdapterDesc1))
                if get_description(adapter, ctypes.byref(description)) != 0:
                    continue
                if description.flags & 2:  # DXGI_ADAPTER_FLAG_SOFTWARE
                    continue
                found.append(
                    dict(
                        name=description.description.strip(),
                        vram=int(description.dedicated_video_memory),
                        dedicated_system_memory=int(description.dedicated_system_memory),
                        shared_memory_max=int(description.shared_system_memory),
                        vendor_id=int(description.vendor_id),
                        device_id=int(description.device_id),
                        luid=f"{description.luid.high & 0xFFFFFFFF:08x}:{description.luid.low:08x}",
                        source="DXGI",
                    )
                )
            finally:
                _method(adapter, 2, wintypes.ULONG)(adapter)  # IUnknown::Release
    finally:
        _method(factory, 2, wintypes.ULONG)(factory)
    return found


class _OpenAdapter(ctypes.Structure):
    _fields_ = [("luid", _Luid), ("handle", wintypes.UINT)]


class _Performance(ctypes.Structure):
    _fields_ = [
        ("index", wintypes.UINT),
        *[(key, ctypes.c_uint64) for key in ("clock", "maximum", "overclock", "bandwidth", "pcie")],
        ("fan", wintypes.ULONG),
        ("power", wintypes.ULONG),
        ("temperature", wintypes.ULONG),
        ("override", ctypes.c_ubyte),
    ]


class _Query(ctypes.Structure):
    _fields_ = [
        ("handle", wintypes.UINT),
        ("kind", ctypes.c_int),
        ("payload", ctypes.c_void_p),
        ("size", wintypes.UINT),
    ]


def driver_temperatures():
    """Read WDDM adapter performance data. Temperatures are in tenths of a degree."""
    import time

    lib = ctypes.WinDLL("gdi32", winmode=0x800)
    readings = []
    reasons = {}
    for adapter in adapters():
        high, low = (int(part, 16) for part in adapter["luid"].split(":"))
        target = _OpenAdapter(_Luid(low, high), 0)
        code = lib.D3DKMTOpenAdapterFromLuid(ctypes.byref(target))
        if code:
            reasons[adapter["name"]] = "Ouverture indisponible (0x%08x)" % (code & 0xFFFFFFFF)
            continue
        try:
            perf = _Performance()
            query = _Query(target.handle, 62, ctypes.addressof(perf), ctypes.sizeof(perf))
            code = lib.D3DKMTQueryAdapterInfo(ctypes.byref(query))
            value = perf.temperature / 10
            if code or not 5 < value < 130:
                reasons[adapter["name"]] = (
                    "Mesure indisponible (0x%08x)" % (code & 0xFFFFFFFF)
                    if code
                    else "Température non renseignée par le pilote"
                )
                continue
            reasons[adapter["name"]] = "Disponible"
            readings.append(
                dict(
                    id="wddm:" + adapter["luid"] + ":gpu_c",
                    kind="gpu_c",
                    value=value,
                    component=adapter["name"],
                    source="Pilote Windows · WDDM",
                    at=time.time(),
                    identity_scope="DXGI adapter",
                )
            )
        finally:
            handle = wintypes.UINT(target.handle)
            lib.D3DKMTCloseAdapter(ctypes.byref(handle))
    return readings, reasons
