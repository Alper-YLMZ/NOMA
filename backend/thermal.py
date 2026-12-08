"""Stateful per-sensor thermal policy shared across loads and generations."""

import threading
import time


class ThermalController:
    """Only a fresh reading of the component that overheated can release it.

    Missing sensors at startup do not block inference. Sensor loss *after* a
    measured overheat preserves the cooling pause and the generation context.
    This is an application policy, not a replacement for hardware protection.
    """

    def __init__(self):
        self.lock = threading.RLock()
        self.latched = set()
        self.waiting_for_sensor = False
        self.sensor_kinds = {}

    def evaluate(self, state, cpu_limit=85, gpu_limit=83):
        with self.lock:
            return self._evaluate(state, cpu_limit, gpu_limit)

    def _evaluate(self, state, cpu_limit=85, gpu_limit=83):
        timestamp = state.get("sampled_at")
        fresh = timestamp is not None and 0 <= time.time() - timestamp <= 15
        limits = {
            "cpu_c": (cpu_limit, cpu_limit - 8),
            "gpu_c": (gpu_limit, gpu_limit - 8),
            "gpu_hotspot_c": (95, 85),
        }
        readings = {}
        kinds_present = set()
        for sensor in state.get("device_temperatures", []):
            key, kind = sensor.get("id"), sensor.get("kind")
            if not key or kind not in limits:
                continue
            stamp = sensor.get("at")
            valid_time = stamp is not None and 0 <= time.time() - stamp <= 15
            readings[key] = sensor.get("value") if valid_time else None
            self.sensor_kinds[key] = kind
            kinds_present.add(kind)
        for kind in limits:
            if kind not in kinds_present:
                readings[kind] = state.get(kind) if fresh else None
                self.sensor_kinds[kind] = kind
        warm = False
        self.waiting_for_sensor = False
        for key in set(readings) | self.latched.copy():
            high, low = limits[self.sensor_kinds[key]]
            value = readings.get(key)
            if not isinstance(value, (int, float)) or not 5 < value < 130:
                if key in self.latched:
                    self.waiting_for_sensor = True
                continue
            if value >= high:
                self.latched.add(key)
            elif key in self.latched and value < low:
                self.latched.remove(key)
            warm |= value >= min(75, high - 5)
        if self.latched:
            return 0.0
        return 0.5 if warm else 1.0
