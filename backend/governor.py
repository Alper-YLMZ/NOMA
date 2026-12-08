"""Duty-cycle only our inference child. Cooling never discards the generation state."""

import threading
import time

import psutil
from .gpu_memory import GPUProcessMemory


from .thermal import ThermalController


class Governor:
    def __init__(self, engine, emit, journal, counters, benchmark=False, benchmark_timeout=40):
        self.engine, self.emit, self.journal, self.counters = engine, emit, journal, counters
        self.process = psutil.Process(engine.process.pid)
        self.process.cpu_percent()
        try:
            self.gpu_memory = GPUProcessMemory(self.process.pid)
        except (OSError, AttributeError):
            self.gpu_memory = None
        self.done = threading.Event()
        self.reason = None
        self.paused_seconds = 0.0
        self.throttled_seconds = 0.0
        self.thread = threading.Thread(target=self.watch, daemon=True)
        self.benchmark = benchmark
        self.benchmark_timeout = benchmark_timeout
        self.started = time.monotonic()
        self.thread.start()

    def watch(self):
        suspended, low_memory, pressure, sample_at = False, 0, 0, 0
        thermal = (
            self.engine.monitor.thermal
            if self.engine.monitor and hasattr(self.engine.monitor, "thermal")
            else ThermalController()
        )
        previous, deadline = time.monotonic(), time.monotonic() + self.benchmark_timeout if self.benchmark else None
        last_status = None
        try:
            while not self.done.wait(0.1):
                now = time.monotonic()
                state = dict(self.engine.monitor.state) if self.engine.monitor else {}
                if now - sample_at >= 1:
                    available = psutil.virtual_memory().available
                    low_memory = low_memory + 1 if available < 600 * 1024**2 else 0
                    external = max(
                        0,
                        (state.get("cpu_percent") or 0)
                        - self.process.cpu_percent() / (psutil.cpu_count() or 1),
                    )
                    pressure = (
                        min(6, pressure + 1)
                        if external >= 85
                        else max(0, pressure - 1)
                        if external < 65
                        else pressure
                    )
                    self.journal.record(
                        "resources",
                        **self.counters,
                        sensors=state,
                        available_bytes=available,
                        rss_bytes=self.process.memory_info().rss,
                        gpu_process_memory_bytes=self.gpu_memory.read()
                        if self.gpu_memory
                        else None,
                        external_cpu_percent=external,
                        suspended=suspended,
                    )
                    sample_at = now
                duty = thermal.evaluate(
                    state,
                    self.engine.monitor.CPU_LIMIT if self.engine.monitor else 85,
                    self.engine.monitor.GPU_LIMIT if self.engine.monitor else 83,
                )
                reason = (
                    "Capteur perdu après surchauffe · en attente d’une mesure fiable"
                    if thermal.waiting_for_sensor
                    else "Refroidissement"
                    if duty < 1
                    else None
                )
                if (
                    not self.benchmark
                    and pressure >= 3
                    and self.engine.backend == "cpu"
                    and duty > 0.25
                ):
                    duty, reason = 0.25, "Priorité aux autres applications"
                if state.get("on_battery") and duty > 0.75 and not self.benchmark:
                    duty, reason = 0.75, "Économie sur batterie"
                if getattr(self.engine, "resource_mode", "balanced") == "assistant" and not self.benchmark:
                    ceiling = 0.45 if state.get("on_battery") or pressure >= 2 else 0.75
                    if duty > ceiling:
                        duty, reason = ceiling, "Réserve de ressources pour les autres applications"
                manual = self.engine.manual_pause.is_set()
                if manual:
                    duty, reason = 0, "Pause demandée"
                dt = now - previous
                if duty == 0:
                    self.paused_seconds += dt
                    if deadline:
                        deadline += dt
                elif duty < 1:
                    self.throttled_seconds += dt
                previous = now
                self.engine.generation = dict(
                    active=True, paused=duty == 0, manual=manual, reason=reason, duty_cycle=duty
                )
                status = (duty, reason)
                if status != last_status:
                    if self.engine.monitor and hasattr(self.engine.monitor, "event"):
                        self.engine.monitor.event(
                            "cadence", reason or "Pleine cadence", duty_cycle=duty
                        )
                    self.journal.record(
                        "cadence", duty_cycle=duty, reason=reason, manual=manual, sensors=state
                    )
                    if duty < 1 or last_status is not None:
                        self.emit(
                            "status",
                            {
                                "message": (
                                    reason
                                    + (
                                        " · en attente du refroidissement, état conservé."
                                        if duty == 0
                                        else f" · cadence {round(duty * 100)} %."
                                    )
                                    if reason
                                    else "La génération reprend à pleine cadence."
                                )
                            },
                        )
                    last_status = status
                if self.engine.cancel.is_set() or low_memory >= 3 or (deadline and now > deadline):
                    self.reason = (
                        "user_stop"
                        if self.engine.cancel.is_set()
                        else "critical_memory"
                        if low_memory >= 3
                        else "benchmark_deadline"
                    )
                    self.journal.record("interruption", reason=self.reason, sensors=state)
                    self.engine.stop()
                    return
                should_suspend = duty == 0 or (duty < 1 and (now % 1.0) >= duty)
                if suspended != should_suspend:
                    (self.process.suspend if should_suspend else self.process.resume)()
                    suspended = should_suspend
                if self.process.is_running() and self.engine.process is None:
                    return
        except (psutil.Error, OSError) as exc:
            if not self.done.is_set() and self.engine.process is not None:
                self.reason = "governor_error"
                self.journal.record("interruption", reason=self.reason, error=type(exc).__name__)
                self.engine.stop()
        finally:
            if suspended:
                try:
                    self.process.resume()
                except psutil.Error:
                    pass

    def finish(self):
        self.done.set()
        self.thread.join(timeout=3)
        if self.gpu_memory:
            self.gpu_memory.close()
