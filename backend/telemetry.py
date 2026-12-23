"""Local-only monitoring. Missing or stale temperature sensors never block use."""

import json
import os
import shutil
import subprocess
import threading
import time
from collections import deque
import math
import csv
from .sensor_worker import SensorWorker
from .thermal import ThermalController
import psutil


class ResourceMonitor:
    CPU_LIMIT = 85
    GPU_LIMIT = 83

    def __init__(self):
        self.state = dict(
            cpu_percent=0,
            memory_percent=0,
            cpu_c=None,
            gpu_c=None,
            source=None,
            temperature_available=False,
            sampled_at=None,
        )
        self.thermal = ThermalController()
        self.stop_event = threading.Event()
        self.provider = None
        self.next_probe = 0
        self.engine_pid = lambda: None
        self.history = deque(maxlen=3600)
        self.events = deque(maxlen=200)
        self.history_lock = threading.Lock()
        self.sensor_state = {}
        self.application = psutil.Process()
        self.amd_worker = SensorWorker() if os.name == "nt" else None
        threading.Thread(target=self.sample_sensors, daemon=True).start()
        threading.Thread(target=self.sample, daemon=True).start()

    def event(self, kind, message, **details):
        with self.history_lock:
            self.events.append(dict(at=time.time(), kind=kind, message=message, **details))

    def snapshot(self, seconds=300, metric="cpu_percent"):
        cutoff = time.time() - seconds
        with self.history_lock:
            rows = [dict(row) for row in self.history if row["at"] >= cutoff]
            events = [dict(row) for row in self.events if row["at"] >= cutoff]
        # Bound transport cost even for a one-hour view. Retain the newest point.
        stride = max(1, math.ceil(len(rows) / 600))
        sampled = []
        for offset in range(0, len(rows), stride):
            bucket = rows[offset : offset + stride]
            missing = next((row for row in bucket if row.get(metric) is None), None)
            sampled.append(
                missing if missing is not None else max(bucket, key=lambda row: row.get(metric, 0))
            )
        if rows and (not sampled or sampled[-1]["at"] != rows[-1]["at"]):
            sampled.append(rows[-1])
        statistics = {}
        for key in {
            key for row in rows for key in row if key not in ("at", "sampled_at", "on_battery")
        }:
            pairs = [
                (row["at"], row[key])
                for row in rows
                if isinstance(row.get(key), (int, float)) and math.isfinite(row[key])
            ]
            if pairs:
                peak_at, maximum = max(pairs, key=lambda pair: pair[1])
                statistics[key] = dict(
                    min=min(v for _, v in pairs),
                    max=maximum,
                    average=sum(v for _, v in pairs) / len(pairs),
                    count=len(pairs),
                    peak_at=peak_at,
                )
        return dict(
            state=dict(self.state),
            history=sampled,
            events=events,
            retention_seconds=3600,
            sampling_seconds=1,
            stride=stride,
            statistics=statistics,
        )

    def sample_sensors(self):
        """Potentially slow driver/WMI queries never block RAM/CPU sampling."""
        while not self.stop_event.is_set():
            try:
                result = self.temperatures()
                result["sampled_at"] = time.time()
                self.sensor_state = result
            except Exception:
                self.sensor_state = {"sampled_at": time.time()}
            self.stop_event.wait(5)

    @staticmethod
    def sensor_records(state, now):
        timestamp = state.get("sampled_at")
        age = max(0, now - timestamp) if timestamp is not None else None
        records = []
        for key, label, unit in (
            ("cpu_c", "Température CPU accessible", "°C"),
            ("gpu_c", "Température GPU accessible (agrégée)", "°C"),
            ("gpu_hotspot_c", "Point chaud GPU accessible", "°C"),
            ("gpu_power_w", "Puissance GPU accessible", "W"),
            ("gpu_percent", "Occupation du GPU", "%"),
            ("gpu_memory_bytes", "Mémoire GPU du périphérique", "bytes"),
        ):
            value = state.get(key)
            valid = (
                isinstance(value, (int, float))
                and math.isfinite(value)
                and age is not None
                and age <= 15
                and timestamp <= now
            )
            records.append(
                dict(
                    id=key,
                    label=label,
                    unit=unit,
                    value=value if valid else None,
                    source=state.get("cpu_source" if key.startswith("cpu") else "gpu_source"),
                    at=timestamp,
                    age_seconds=age,
                    validity="valid" if valid else "stale" if value is not None else "unavailable",
                )
            )
        for sensor in state.get("device_temperatures", [])[:128]:
            timestamp = sensor.get("at")
            age = max(0, now - timestamp) if timestamp is not None else None
            value = sensor.get("value")
            valid = (
                isinstance(value, (int, float))
                and math.isfinite(value)
                and 5 < value < 130
                and age is not None
                and age <= 15
                and timestamp <= now
            )
            records.append(
                dict(
                    id=sensor["id"],
                    label=sensor.get("component", "Composant") + " · " + sensor["kind"],
                    component=sensor.get("component"),
                    unit="°C",
                    value=value if valid else None,
                    source=sensor.get("source"),
                    at=timestamp,
                    age_seconds=age,
                    validity="valid" if valid else "stale",
                    identity_scope=sensor.get("identity_scope"),
                )
            )
        return records

    def temperatures(self):
        result = {"device_temperatures": []}
        if hasattr(psutil, "sensors_temperatures"):
            for name, entries in psutil.sensors_temperatures().items():
                values = [entry.current for entry in entries if 5 < entry.current < 130]
                if values and any(x in name.lower() for x in ("coretemp", "k10temp", "cpu")):
                    result.update(cpu_c=max(values), cpu_source="Capteurs système")
        probe_status = {}
        if os.name == "nt":
            if not hasattr(self, "_retry_providers"):
                self._retry_providers = {}
            for provider in ("LibreHardwareMonitor", "OpenHardwareMonitor"):
                retry, previous = self._retry_providers.get(provider, (0, None))
                if time.monotonic() < retry:
                    probe_status[provider] = previous
                    continue
                command = f"Get-CimInstance -Namespace root/{provider} -ClassName Sensor -Filter \"SensorType='Temperature'\" -ErrorAction Stop | Select-Object Name,Identifier,Value | ConvertTo-Json -Compress"
                try:
                    process = subprocess.run(
                        ["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", command],
                        capture_output=True,
                        text=True,
                        errors="replace",
                        timeout=3,
                        creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
                    )
                    if process.returncode:
                        message = process.stderr.lower()
                        if any(code in message for code in ("0x80041003", "accessdenied", "unauthorizedaccess")):
                            reason = "Accès refusé"
                        elif any(code in message for code in ("0x8004100e", "invalidnamespace", "invalid namespace")):
                            reason = "Fournisseur absent"
                        else:
                            reason = "Lecture WMI indisponible"
                        self._retry_providers[provider] = (time.monotonic() + 120, reason)
                        probe_status[provider] = reason
                        continue
                    count = len(result["device_temperatures"])
                    rows = json.loads(process.stdout or "[]")
                    for row in rows if isinstance(rows, list) else [rows]:
                        value = float(row["Value"])
                        if not 5 < value < 130:
                            continue
                        identifier = row.get("Identifier", "").lower()
                        kind = (
                            "gpu_c"
                            if "gpu" in identifier and "core" in row.get("Name", "").lower()
                            else "cpu_c"
                            if "cpu" in identifier
                            else None
                        )
                        if kind:
                            if value >= result.get(kind, 0):
                                result[kind] = value
                                result[kind[:3] + "_source"] = provider
                            result["device_temperatures"].append(
                                dict(
                                    id=provider
                                    + ":"
                                    + row.get("Identifier", row.get("Name", kind)),
                                    kind=kind,
                                    value=value,
                                    component=row.get("Name", kind),
                                    source=provider,
                                    at=time.time(),
                                    identity_scope="provider identifier",
                                )
                            )
                    reason = "Disponible" if len(result["device_temperatures"]) > count else "Aucune température valide"
                    probe_status[provider] = reason
                    if reason != "Disponible":
                        self._retry_providers[provider] = (time.monotonic() + 120, reason)
                except (OSError, ValueError, TypeError, KeyError, subprocess.TimeoutExpired) as exc:
                    reason = "Sonde expirée" if isinstance(exc, subprocess.TimeoutExpired) else "Lecture impossible"
                    self._retry_providers[provider] = (time.monotonic() + 60, reason)
                    probe_status[provider] = reason
        result["probe_status"] = probe_status
        nvidia = shutil.which("nvidia-smi")
        if nvidia:
            try:
                response = subprocess.run(
                    [
                        nvidia,
                        "--query-gpu=uuid,name,temperature.gpu,memory.used,power.draw,utilization.gpu",
                        "--format=csv,noheader,nounits",
                    ],
                    capture_output=True,
                    text=True,
                    errors="replace",
                    timeout=2,
                    creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
                )
                for columns in csv.reader(response.stdout.splitlines()):
                    for column, field, factor in [
                        (2, "gpu_c", 1),
                        (3, "gpu_memory_bytes", 1024**2),
                        (4, "gpu_power_w", 1),
                        (5, "gpu_percent", 1),
                    ]:
                        try:
                            value = float(columns[column].strip()) * factor
                            if field == "gpu_c" and not 5 < value < 130:
                                continue
                            if math.isfinite(value) and value >= 0:
                                result[field] = max(result.get(field, 0), value)
                                if field == "gpu_c" and 5 < value < 130:
                                    result["device_temperatures"].append(
                                        dict(
                                            id="nvidia:" + columns[0].strip() + ":gpu_c",
                                            component=columns[1].strip(),
                                            kind="gpu_c",
                                            value=value,
                                            source="Pilote NVIDIA",
                                            at=time.time(),
                                            identity_scope="GPU UUID",
                                        )
                                    )
                        except (ValueError, IndexError):
                            pass
                if any(row["source"] == "Pilote NVIDIA" and row["value"] == result.get("gpu_c")
                       for row in result["device_temperatures"]):
                    result["gpu_source"] = "Pilote NVIDIA"
            except (OSError, ValueError, subprocess.TimeoutExpired):
                pass
        if self.amd_worker:
            amd = self.amd_worker.read()
            result["probe_status"].update(amd.pop("driver_status", {}))
            devices = result["device_temperatures"] + amd.pop("device_temperatures", [])
            if amd.get("gpu_c", 0) < result.get("gpu_c", 0):
                amd.pop("gpu_source", None)
            for key, value in amd.items():
                result[key] = (
                    max(result.get(key, 0), value) if isinstance(value, (int, float)) else value
                )
            result["device_temperatures"] = devices
        return result

    def sample(self):
        while not self.stop_event.is_set():
            now = time.time()
            memory = psutil.virtual_memory()
            cores = psutil.cpu_percent(percpu=True)
            state = {
                **self.sensor_state,
                "at": now,
                "cpu_percent": sum(cores) / len(cores) if cores else None,
                "cpu_cores_percent": cores,
                "memory_percent": memory.percent,
                "available_bytes": memory.available,
                "total_bytes": memory.total,
                "application_rss_bytes": self.application.memory_info().rss,
                "engine_rss_bytes": None,
            }
            try:
                pid = self.engine_pid()
                if pid:
                    state["engine_rss_bytes"] = psutil.Process(pid).memory_info().rss
            except psutil.Error:
                pass
            battery = psutil.sensors_battery()
            state.update(
                on_battery=bool(battery and not battery.power_plugged),
                battery_percent=battery.percent if battery else None,
            )
            state["sensors"] = self.sensor_records(state, now)
            for record in state["sensors"]:
                state[record["id"]] = record["value"]
            state["temperature_available"] = any(
                state.get(k) is not None for k in ("cpu_c", "gpu_c")
            )
            state["thermal_admission_duty"] = self.thermal.evaluate(
                state, self.CPU_LIMIT, self.GPU_LIMIT
            )
            self.state = state
            frame = {
                key: value
                for key, value in state.items()
                if key
                not in ("sensors", "cpu_cores_percent", "sensor_readings", "device_temperatures", "probe_status")
            }
            for sensor in state["sensors"]:
                if sensor.get("component"):
                    frame[sensor["id"]] = sensor["value"]
            with self.history_lock:
                self.history.append(frame)
            self.stop_event.wait(1)

    def close(self):
        self.stop_event.set()
        if self.amd_worker:
            self.amd_worker.close()

    def _duty(self):
        if not hasattr(self, "thermal"):
            self.thermal = ThermalController()
        return self.thermal.evaluate(self.state, self.CPU_LIMIT, self.GPU_LIMIT)

    def hot(self):
        return self._duty() == 0

    def warm(self):
        return self._duty() == 0.5
