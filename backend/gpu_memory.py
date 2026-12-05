"""Windows WDDM process memory counters, read-only and optional."""

import ctypes
from ctypes import wintypes
import os


class GPUProcessMemory:
    def __init__(self, pid):
        self.pid = pid
        self.query = ctypes.c_void_p()
        self.counter = ctypes.c_void_p()
        self.dll = None
        if os.name != "nt":
            return
        self.dll = ctypes.WinDLL("pdh", use_last_error=True)
        self.dll.PdhOpenQueryW.argtypes = [
            wintypes.LPCWSTR,
            ctypes.c_size_t,
            ctypes.POINTER(ctypes.c_void_p),
        ]
        self.dll.PdhAddEnglishCounterW.argtypes = [
            ctypes.c_void_p,
            wintypes.LPCWSTR,
            ctypes.c_size_t,
            ctypes.POINTER(ctypes.c_void_p),
        ]
        self.dll.PdhCollectQueryData.argtypes = [ctypes.c_void_p]
        self.dll.PdhGetFormattedCounterArrayW.argtypes = [
            ctypes.c_void_p,
            wintypes.DWORD,
            ctypes.POINTER(wintypes.DWORD),
            ctypes.POINTER(wintypes.DWORD),
            ctypes.c_void_p,
        ]
        self.dll.PdhCloseQuery.argtypes = [ctypes.c_void_p]
        if self.dll.PdhOpenQueryW(None, 0, ctypes.byref(self.query)) != 0:
            self.close()
            return
        if (
            self.dll.PdhAddEnglishCounterW(
                self.query, r"\GPU Process Memory(*)\Dedicated Usage", 0, ctypes.byref(self.counter)
            )
            != 0
        ):
            self.close()
            return
        self.dll.PdhCollectQueryData(self.query)

    def read(self):
        if not self.query:
            return None
        if self.dll.PdhCollectQueryData(self.query) != 0:
            return None
        size, count = wintypes.DWORD(), wintypes.DWORD()
        self.dll.PdhGetFormattedCounterArrayW(
            self.counter, 0x400, ctypes.byref(size), ctypes.byref(count), None
        )
        if not 0 < size.value < 8 * 1024**2:
            return None
        buffer = ctypes.create_string_buffer(size.value)
        if (
            self.dll.PdhGetFormattedCounterArrayW(
                self.counter, 0x400, ctypes.byref(size), ctypes.byref(count), buffer
            )
            != 0
        ):
            return None

        class Value(ctypes.Structure):
            _fields_ = [("status", wintypes.DWORD), ("value", ctypes.c_longlong)]

        class Item(ctypes.Structure):
            _fields_ = [("name", wintypes.LPWSTR), ("data", Value)]

        if count.value * ctypes.sizeof(Item) > len(buffer):
            return None
        items = ctypes.cast(buffer, ctypes.POINTER(Item))
        values = [
            items[i].data.value
            for i in range(count.value)
            if (items[i].name or "").startswith(f"pid_{self.pid}_")
            and items[i].data.status in (0, 1)
        ]
        return sum(values) if values else None

    def close(self):
        if self.query and self.dll:
            self.dll.PdhCloseQuery(self.query)
        self.query = ctypes.c_void_p()
