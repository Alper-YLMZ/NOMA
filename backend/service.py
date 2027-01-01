"""Application state and cancellable first-run calibration."""

import json
import logging
import re
import shutil
from pathlib import Path
import threading
import time
import sqlite3

import psutil

from .downloads import Cancelled, download
from .calibration_progress import CalibrationProgress
from .language import Language
from .localization import localize_status
from .studio_policy import sample_project, select_engine
from .studio_activity import StudioActivity
from .engine import Engine, EngineBusy, MODES
from .hardware import companion_for, discover, fallback_models, memory_ok, recommend, safe_threads
from .storage import Storage
from .routing import automatic_reflection_budget, clarification, conversation_effort, task_category, USAGES
from .developer_api import DeveloperAPI
from .vision import PROJECTORS, normalize_image, vision_candidate
from .telemetry import ResourceMonitor
from . import benchmarks, calibration
from .benchmark_policy import measured_choice, summary as benchmark_summary, utility
from .backends import candidates as backend_candidates, capabilities
from .model_policy import LEVELS, alternatives, resolve, limits
from .diagnostics import Journal, prune
from .titles import clean_title, title_prompt, provisional_title
from .studio import Studio, decode_proposal, make_prompt
from .studio_context import expand_edits, only_selected, proposal_schema, working_context

log = logging.getLogger(__name__)


class Service:
    def __init__(self, data, resources):
        self.data = Path(data)
        self.data.mkdir(parents=True, exist_ok=True)
        self.language = Language(self.data)
        self.catalogue = json.loads(
            (Path(resources) / "backend" / "catalogue.json").read_text(encoding="utf-8")
        )
        self.store = Storage(self.data / "noma.sqlite3")
        self.catalogue_key = calibration.catalogue_key(self.catalogue)
        self.studio = Studio(self.data / "studio.sqlite3")
        self.studio_activity = StudioActivity()
        from .studio_python import PythonTerminal
        self.python_terminal = PythonTerminal()
        from .studio_web import WebProjects
        self.web_projects=WebProjects(self)
        self.usage = self.store.get("usage", "balanced")
        self.hardware = discover()
        self.engine = Engine(self.data, self.catalogue)
        self.monitor = ResourceMonitor()
        from .image_generation import LocalImages
        self.images = LocalImages(self)
        self.monitor.engine_pid = lambda: getattr(self.engine.process or self.images.process, "pid", None)
        self.engine.monitor = self.monitor
        self.engine.resource_mode = self.store.get("resource_mode", "balanced")
        self.engine.user_profile = self.store.get("user_profile", {})
        self.profile = self.store.get("profile")
        saved = self.store.get("model_choices", {})
        self.overrides = (
            saved.get("levels", {})
            if saved.get("fingerprint") == self.hardware["fingerprint"]
            else {}
        )
        self.thermal_limits = self.store.get("thermal_limits", {})
        self.monitor.CPU_LIMIT = self.thermal_limits.get("cpu", 85)
        self.monitor.GPU_LIMIT = self.thermal_limits.get("gpu", 83)
        for record in self.store.generations():
            if record.get("state") == "running":
                record.update(
                    state="interrupted",
                    stats={
                        "finish": "error",
                        "finish_cause": "previous_session_ended",
                        "token_count_final": False,
                    },
                )
                self.store.save_generation(record)
        if self.profile and (
            self.profile["fingerprint"] != self.hardware["fingerprint"]
            or not (self.data / "models" / self.profile["model"]["file"]).exists()
        ):
            self.profile = None
        calibration.refresh_engines(self.profile, self.catalogue, self.hardware)
        self.job_lock = threading.Lock()
        self.calibrating = None
        self.job = {"phase": "idle", "message": "", "progress": 0, "active": False}
        self.cancel = threading.Event()
        self.closing = threading.Event()
        self.titling = set()
        self.titling_lock = threading.Lock()
        self.preload_cancel = threading.Event()
        self.preload_active = threading.Event()
        self.developer = DeveloperAPI(self)
        self.schedule_preload()
        threading.Thread(target=self.idle_unload, daemon=True).start()

    def schedule_preload(self):
        if self.profile and self.store.get("preferences", {}).get("preload", True):
            threading.Thread(target=self._preload, daemon=True).start()

    def _preload(self):
        if self.closing.wait(1) or self.preload_cancel.is_set():
            return
        if not self.engine.lock.acquire(blocking=False):
            return
        try:
            self.preload_active.set()
            state = self.monitor.state
            if (self.preload_cancel.is_set() or self.engine.process or self.job_lock.locked()
                    or self.monitor.warm() or self.monitor.hot() or state.get("on_battery")
                    or self.hardware.get("battery") or state.get("memory_percent",100) > 75
                    or state.get("cpu_percent",100) > 65
                    or not self.store.get("preferences", {}).get("preload", True)):
                return
            model, _ = resolve(self.profile,self.overrides,self.catalogue["models"],"instant",[{"role":"user","content":"Bonjour"}])
            if not memory_ok(model["size"] + 1024**3, self.admission_hardware()):
                return
            level = self.profile.get("levels", {}).get("instant", {})
            backend = level.get("backend") if level.get("model_id") == model["id"] else self.backend_for(model)
            self.engine.start(model,backend,lambda *args: None,self.preload_cancel,
                              budget=MODES["instant"]["budget"],local_only=True)
            self.engine.last_used = time.monotonic()
        except (Cancelled, OSError, ValueError, RuntimeError):
            self.engine.stop()
        finally:
            self.preload_active.clear()
            self.engine.lock.release()

    def idle_unload(self):
        while not self.closing.wait(15):
            if time.monotonic() - self.engine.last_used > 300 and self.engine.lock.acquire(
                blocking=False
            ):
                try:
                    self.engine.stop()
                finally:
                    self.engine.lock.release()

    def close(self):
        self.closing.set()
        self.preload_cancel.set()
        self.web_projects.stop()
        self.python_terminal.close()
        self.cancel.set()
        self.images.download_cancel.set()
        self.images.stop()
        self.engine.cancel.set()
        self.engine.stop()
        self.engine.guard.close()
        self.developer.disable()
        self.monitor.close()

    def status(self, *, brief=False):
        process, spec, model_id = self.engine.process, self.engine.model_spec, self.engine.model
        active = (
            dict(
                name=spec["name"],
                id=model_id,
                backend=self.engine.backend,
                vision=self.engine.vision_loaded,
            )
            if process and spec and model_id == spec["id"] and process.poll() is None
            else None
        )
        candidate = recommend(self.hardware, self.catalogue["models"], self.usage)
        memory = psutil.virtual_memory()
        companion = (
            companion_for(candidate, self.hardware, self.catalogue["models"]) if candidate else None
        )
        language = self.language.choice
        state = dict(
            version="0.8.5",
            user_profile=self.engine.user_profile,
            preferences={**self.store.get("preferences", {"theme": "violet", "onboarded": False}),
                         "language": language},
            system_language=self.language.system,
            resources={
                **self.monitor.state,
                "cpu_limit": self.monitor.CPU_LIMIT,
                "gpu_limit": self.monitor.GPU_LIMIT,
            },
            hardware={
                **self.hardware,
                "available": memory.available,
                "battery": bool((b := psutil.sensors_battery()) and not b.power_plugged),
            },
            recommended=candidate,
            companion=companion,
            active_model=active,
            profile={key: value for key, value in self.profile.items() if key not in ("measurements", "failures")} if brief and self.profile else self.profile,
            calibration_update_available=bool(
                self.profile and (self.profile.get("benchmark_suite") not in (benchmarks.SUITE, benchmarks.EXTENDED_SUITE)
                                  or self.profile.get("catalogue_key") != self.catalogue_key
                                  or self.profile.get("calibration_signature") != self.hardware.get("calibration_signature"))
            ),
            job=dict(self.job),
            image_job={k:v for k,v in self.images.last.items() if k != "adapted"},
            engine_loaded=bool(self.engine.model),
            generation=dict(self.engine.generation),
            diagnostics=self.store.get("diagnostics", {"enabled": True, "days": 30}),
            model_choices=dict(self.overrides),
            alternatives=alternatives(
                self.admission_hardware(),
                self.catalogue["models"],
                self.profile["model"] if self.profile else candidate,
                self.data,
            ),
            backends=capabilities(self.hardware, self.catalogue, self.data),
            benchmark_cases={"quick":len(benchmarks.CASES), "extended":len(benchmarks.CASES)+len(benchmarks.EXTENDED_CASES)},
            benchmarks=[
                benchmark_summary(record)
                for record in self.store.benchmark_summaries(self.hardware["fingerprint"], 160)
            ] if not brief else [],
            data_directory=str(self.data),
            modes=MODES,
            usages=USAGES,
            usage=self.usage,
            resource_mode=self.engine.resource_mode,
            developer=self.developer.status(),
            chats=self.store.chats(),
            folders=self.store.folders(),
            organization_undo=bool(self.store.get("organization_undo")),
            vision_ready=bool(
                self.profile
                and self.profile.get("vision_model")
                and (
                    self.data / "models" / PROJECTORS[self.profile["vision_model"]["id"]]["file"]
                ).exists()
            ),
            vision_candidate=vision_candidate(
                self.profile,
                {**self.hardware, "available": memory.available},
                self.catalogue["models"],
            ),
            vision_storage=self.vision_storage(),
        )
        return localize_status(state)

    def vision_storage(self):
        candidate = (self.profile or {}).get("vision_model") or vision_candidate(
            self.profile,
            {**self.hardware, "available": psutil.virtual_memory().available},
            self.catalogue["models"],
        )
        if not candidate:
            return None
        projector = PROJECTORS[candidate["id"]]
        model_path = self.data / "models" / candidate["file"]
        projector_path = self.data / "models" / projector["file"]
        model_bytes = 0 if model_path.is_file() else candidate["size"]
        projector_bytes = 0 if projector_path.is_file() else projector["size"]
        return dict(
            model=candidate["name"],
            model_bytes=model_bytes,
            projector_bytes=projector_bytes,
            total_bytes=model_bytes + projector_bytes,
            installed_projector_bytes=projector_path.stat().st_size
            if projector_path.is_file()
            else 0,
            free_bytes=shutil.disk_usage(self.data).free,
            directory=str(self.data / "models"),
        )

    def remove_vision(self):
        if not self.job_lock.acquire(blocking=False):
            raise ValueError("Attendez la fin de la préparation.")
        try:
            if not self.engine.lock.acquire(blocking=False):
                raise ValueError("Attendez la fin de la génération.")
            try:
                model = (self.profile or {}).get("vision_model")
                if model:
                    self.engine.stop()
                    # Delete only the pinned optional projector, never shared text weights.
                    path = self.data / "models" / PROJECTORS[model["id"]]["file"]
                    if path.is_symlink():
                        raise ValueError("Le complément est un lien ; suppression refusée.")
                    path.unlink(missing_ok=True)
                    self.profile.pop("vision_model", None)
                    self.store.set("profile", self.profile)
            finally:
                self.engine.lock.release()
        finally:
            self.job_lock.release()

    def update(self, phase, message, progress=0, **extra):
        run = getattr(self, "calibrating", None)
        if run and run.index:
            extra.update(run.status(progress if extra.get("exercise") or extra.get("model_file") else 0))
        self.job = dict(phase=phase, message=message, progress=progress, active=True, **extra)

    def calibration_step(self, label, index=None):
        self.calibrating.begin(label, index=index)
        self.update("benchmark", label)

    def fetch_model(self, model):
        name = model["file"]
        self.calibration_step(f"Préparation de {model['name']}")

        def progress(done, total, message=None):
            self.update(
                "download", message or "Téléchargement du modèle…",
                round(100 * done / max(1, total), 1),
                downloaded=done, total=total, model_file=name,
                remaining_seconds=self.calibrating.remaining(name, done, total),
            )

        download(model, self.data / "models" / name, progress, self.cancel)

    def admission_hardware(self):
        available = psutil.virtual_memory().available
        if self.engine.process and self.engine.process.poll() is None:
            try:
                available += psutil.Process(self.engine.process.pid).memory_info().rss
            except psutil.Error:
                pass
        return {**self.hardware, "available": min(available, self.hardware["ram"] - 1024**3)}

    def _save_choices(self):
        self.store.set(
            "model_choices", {"fingerprint": self.hardware["fingerprint"], "levels": self.overrides}
        )

    def choose_model(self, data):
        if not self.profile:
            raise ValueError("Terminez d’abord le calibrage.")
        if data.get("reset"):
            if self.job["active"]:
                raise ValueError("Attendez ou interrompez la préparation en cours.")
            self.overrides = {}
            self._save_choices()
            return
        level, key = data.get("mode"), data.get("model_id")
        if level not in LEVELS:
            raise ValueError("Niveau inconnu.")
        if not key:
            if self.job["active"]:
                raise ValueError("Attendez la préparation en cours.")
            self.overrides = {k: v for k, v in self.overrides.items() if k != level}
            self._save_choices()
            return
        allowed = {
            model["id"]: model
            for model in alternatives(
                self.admission_hardware(),
                self.catalogue["models"],
                self.profile["model"],
                self.data,
            )
        }
        if key not in allowed:
            raise ValueError(
                "Ce modèle dépasse la mémoire disponible avec la marge de sécurité actuelle."
            )
        self._begin_job("Préparation du modèle choisi…")
        threading.Thread(target=self._model_job, args=(allowed[key], level), daemon=True).start()

    def compare_models(self, data):
        depth = data.get("depth", "quick")
        if depth not in ("quick", "extended", "window"):
            raise ValueError("Profondeur d’essai invalide.")
        backend = data.get("backend") or (self.profile or {}).get("backend")
        if backend not in backend_candidates(self.hardware, self.catalogue, self.data):
            raise ValueError("Moteur non disponible sur cet ordinateur.")
        use_cache = data.get("use_cache", True)
        if type(use_cache) is not bool:
            raise ValueError("Préférence de cache invalide.")
        keys = data.get("models")
        if not isinstance(keys, list) or not 1 <= len(keys) <= 2 or len(set(keys)) != len(keys):
            raise ValueError("Choisissez un ou deux modèles distincts.")
        allowed = {
            model["id"]: model
            for model in alternatives(
                self.admission_hardware(),
                self.catalogue["models"],
                self.profile["model"] if self.profile else None,
                self.data,
            )
        }
        if not self.profile or any(key not in allowed for key in keys):
            raise ValueError("Terminez le calibrage et choisissez des modèles compatibles.")
        self._begin_job("Mesures comparatives locales…")
        threading.Thread(
            target=self._comparison_job,
            args=([allowed[key] for key in keys], depth, backend, use_cache),
            daemon=True,
        ).start()

    def _begin_job(self, message):
        if not self.job_lock.acquire(blocking=False):
            raise ValueError("Une préparation est déjà en cours.")
        if not self.engine.lock.acquire(blocking=False):
            self.job_lock.release()
            raise ValueError("Attendez la fin de la réponse en cours.")
        self.cancel.clear()
        self.engine.cancel.clear()
        self.update("benchmark", message)

    def _progress(self, done, total, message=None):
        self.update(
            "download",
            message or "Téléchargement des fichiers nécessaires…",
            round(done / total * 100, 1),
            downloaded=done,
            total=total,
        )

    def _measure(self, model, backend, purpose="calibration", depth="quick"):
        self.update("benchmark", f"Essai de {model['name']} · {backend}…")
        probe = depth == "quick" and purpose in ("calibration", "fast-profile", "full-calibration")
        def on_case(number, total, key):
            self.update("benchmark", f"{model['name']} · {backend} · exercice {number}/{total}",
                        round(100 * (number - 1) / (total + int(probe))), exercise=key)

        record = benchmarks.run(self.engine, model, backend, self._progress, self.cancel, depth,
                                on_case=on_case)
        if probe:
            self.update("benchmark", f"Projet Studio · {model['name']} · {backend}",
                        round(100 * len(benchmarks.CASES) / (len(benchmarks.CASES) + 1)),
                        exercise="studio")
            try:
                record["studio_probe"] = sample_project(self.engine, self.cancel)
            except (ValueError, RuntimeError, OSError) as exc:
                record["studio_probe"] = {"error": type(exc).__name__}
        record.update(
            calibration_signature=self.hardware.get("calibration_signature"),
            fingerprint=self.hardware["fingerprint"],
            runtime=self.catalogue["runtime_version"],
            purpose=purpose,
            on_battery=bool(self.monitor.state.get("on_battery")),
        )
        self.store.add_benchmark(record)
        return record

    def backend_for(self, model):
        records = [
            row
            for row in self.store.benchmark_summaries(self.hardware["fingerprint"])
            if row["model_id"] == model["id"]
            and row.get("runtime") == self.catalogue["runtime_version"]
            and row.get("model_sha256") == model["sha256"]
            and row.get("suite") in (benchmarks.SUITE, benchmarks.EXTENDED_SUITE)
        ]
        power_matched = [
            row
            for row in records
            if row.get("on_battery") == bool(self.monitor.state.get("on_battery"))
        ]
        records = power_matched or records
        comparable = [row for row in records if row.get("depth") == "extended"] or records
        latest = {}
        for row in comparable:
            latest.setdefault(row["backend"], row)
        return max(latest.values(), key=utility)["backend"] if latest else self.profile["backend"]

    def _prepare_measured(self, model, purpose):
        download(model, self.data / "models" / model["file"], self._progress, self.cancel)
        preferred = self.backend_for(model)
        try:
            return self._measure(model, preferred, purpose)
        except Cancelled:
            raise
        except Exception:
            if preferred == "cpu" or self.cancel.is_set():
                raise
            self.engine.stop()
            return self._measure(model, "cpu", purpose)

    def _hardware_report(self, purpose, outcome, started, error_kind, reuse_ids=()):
        from .hardware_report import save
        try:
            save(self, purpose, outcome["phase"], started, error_kind, reuse_ids)
        except (OSError, ValueError, TypeError, sqlite3.Error):
            log.exception("Hardware report unavailable")
            outcome["message"] += " Le rapport matériel n’a pas pu être enregistré."

    def _model_job(self, model, level):
        started, error_kind = time.time(), None
        result = dict(phase="error", message="Préparation interrompue.", progress=0, active=False)
        try:
            record = self._prepare_measured(model, "manual-choice")
            if self.cancel.is_set():
                raise Cancelled("Préparation interrompue ; le choix précédent est conservé.")
            self.overrides = {**self.overrides, level: model["id"]}
            self._save_choices()
            result = dict(
                phase="ready",
                message=f"Modèle attribué : {record['quality']['passed']}/{record['quality']['total']} vérifications réussies. L’essai valide le fonctionnement, pas la pertinence de toutes les réponses.",
                progress=100,
                active=False,
            )
        except Exception as exc:
            error_kind = type(exc).__name__
            result = dict(
                phase="cancelled" if isinstance(exc, Cancelled) else "error",
                message=str(exc),
                progress=0,
                active=False,
            )
        finally:
            self._hardware_report("manual-model", result, started, error_kind)
            self.engine.stop()
            self.engine.lock.release()
            self.job = result
            self.job_lock.release()

    def _comparison_job(self, models, depth="quick", backend=None, use_cache=True):
        reuse_ids = []
        started, error_kind = time.time(), None
        result = dict(phase="error", message="Préparation interrompue.", progress=0, active=False)
        try:
            # Same backend, suite, seed, context and token ceiling for both entries.
            backend = backend or self.profile["backend"]
            reused = 0
            self.calibrating = CalibrationProgress(2 * len(models))
            for model in models:
                self.fetch_model(model)
                self.calibration_step(f"Comparaison · {model['name']} · {backend}")
                cache = calibration.reusable(self.store.benchmark_summaries(self.hardware["fingerprint"]), model, backend, self, depth) if use_cache else None
                if cache:
                    reuse_ids.append(cache["id"])
                    reused += 1
                else:
                    self._measure(model, backend, "comparison", depth)
                self.engine.stop()
            result = dict(
                phase="ready",
                message=f"Mesures disponibles. {reused} essai(s) identique(s) réutilisé(s) ; les dates d’origine sont conservées.",
                progress=100,
                active=False,
            )
        except Exception as exc:
            error_kind = type(exc).__name__
            result = dict(
                phase="cancelled" if isinstance(exc, Cancelled) else "error",
                message=str(exc),
                progress=0,
                active=False,
            )
        finally:
            self.calibrating = None
            self._hardware_report("comparison-" + depth, result, started, error_kind, reuse_ids)
            self.engine.stop()
            self.engine.lock.release()
            self.job = result
            self.job_lock.release()

    def configure_thermal(self, data):
        cpu, gpu = data.get("cpu"), data.get("gpu")
        if (
            type(cpu) is not int
            or type(gpu) is not int
            or not 50 <= cpu <= 85
            or not 50 <= gpu <= 83
        ):
            raise ValueError("Seuil CPU : 50–85 °C ; GPU : 50–83 °C.")
        self.store.set("thermal_limits", {"cpu": cpu, "gpu": gpu})
        self.thermal_limits = {"cpu": cpu, "gpu": gpu}
        self.monitor.CPU_LIMIT, self.monitor.GPU_LIMIT = cpu, gpu

    def export_benchmarks(self):
        return benchmarks.export(
            self.hardware, self.store.benchmarks(self.hardware["fingerprint"], 500)
        )

    def propose_organization(self):
        from .organization import propose
        return propose(self)

    def request_title(self, chat_id, *, force=False):
        chat = self.store.chat(chat_id)
        if not chat:
            raise ValueError("Discussion introuvable.")
        if not force and chat["title_source"] == "temporary" and chat["title"] in ("Nouvelle discussion", "New chat"):
            topic = provisional_title(chat["messages"])
            if topic:
                self.store.label_temporary_chat(chat_id,topic)
        if not force and (
            chat["title_source"] != "temporary"
            or sum(item["role"] == "user" for item in chat["messages"]) < 3
        ):
            return {"scheduled": False}
        with self.titling_lock:
            if chat_id in self.titling:
                return {"scheduled": False}
            self.titling.add(chat_id)
        threading.Thread(
            target=self._title_worker, args=(chat_id, force), daemon=True
        ).start()
        return {"scheduled": True}

    def _title_worker(self, chat_id, force):
        try:
            # Give a follow-up user message priority over optional metadata work.
            if self.closing.wait(8) or time.monotonic() - self.engine.last_used < 7:
                return
            if self.monitor.hot() or not self.engine.lock.acquire(blocking=False):
                return
            try:
                chat = self.store.chat(chat_id)
                if not chat or (chat["title_source"] == "manual" and not force):
                    return
                if not self.engine.model_spec or not self.engine.process or self.engine.process.poll() is not None:
                    return
                answer = []
                language = self.language.active
                self.engine.stream(
                    [{"role": "user", "content": title_prompt(chat["messages"], english=language == "en")}],
                    "instant",
                    lambda event, data: answer.append(data["text"]) if event == "token" else None,
                    benchmark=True,
                    max_tokens=48,
                    policy=dict(MODES["instant"], language=language),
                )
                title = clean_title("".join(answer))
                if title:
                    self.store.set_generated_title(chat_id, title, force=force)
            finally:
                self.engine.lock.release()
        except Exception:
            log.exception("Local title generation failed")
        finally:
            with self.titling_lock:
                self.titling.discard(chat_id)

    def prepare_vision(self):
        candidate = vision_candidate(self.profile, discover(), self.catalogue["models"])
        if not candidate:
            raise ValueError(
                "Le profil photo nécessite un calibrage terminé et au moins 8 Go de RAM avec assez de mémoire disponible."
            )
        if not self.job_lock.acquire(blocking=False):
            raise ValueError("Une préparation est déjà en cours.")
        if not self.engine.lock.acquire(blocking=False):
            self.job_lock.release()
            raise ValueError("Attendez la fin de la réponse en cours.")
        self.cancel.clear()
        self.engine.cancel.clear()
        self.update("download", "Préparation des photos pour cet ordinateur…")
        threading.Thread(target=self._prepare_vision, args=(candidate,), daemon=True).start()

    def _prepare_vision(self, candidate):
        result = dict(phase="error", message="Préparation interrompue.", progress=0, active=False)
        try:

            def progress(done, total, message=None):
                self.update(
                    "download",
                    message or "Téléchargement du complément photo…",
                    round(done / total * 100, 1),
                    downloaded=done,
                    total=total,
                )

            download(candidate, self.data / "models" / candidate["file"], progress, self.cancel)
            projector = PROJECTORS[candidate["id"]]
            download(projector, self.data / "models" / projector["file"], progress, self.cancel)
            self.update("load", "Vérification du moteur photo…")
            self.engine.start(
                candidate, self.profile["backend"], progress, self.cancel, vision=True
            )
            self.profile = {**self.profile, "vision_model": candidate}
            self.store.set("profile", self.profile)
            result = dict(
                phase="ready", message="Le profil photo est prêt.", progress=100, active=False
            )
        except Cancelled:
            result = dict(
                phase="cancelled", message="Préparation des photos interrompue. Le téléchargement pourra reprendre.",
                active=False, progress=0,
            )
        except Exception as exc:
            log.exception("Vision preparation failed")
            result = dict(phase="error", message=str(exc), progress=0, active=False)
        finally:
            self.engine.stop()
            self.engine.lock.release()
            self.job = result
            self.job_lock.release()

    def install(self, lighter=False, depth="quick"):
        if depth not in ("quick", "full") or (lighter and depth == "full"):
            raise ValueError("Choisissez un calibrage rapide ou complet.")
        if not self.job_lock.acquire(blocking=False):
            raise ValueError("Un calibrage est déjà en cours.")
        if not self.engine.lock.acquire(blocking=False):
            self.job_lock.release()
            raise ValueError("Attendez la fin de la réponse avant de lancer un calibrage.")
        self.cancel.clear()
        self.engine.cancel.clear()
        self.update("detect", "Lecture des ressources disponibles…")
        threading.Thread(target=self._install, args=(lighter, depth), daemon=True).start()

    def _install(self, lighter, depth="quick"):
        started, error_kind = time.time(), None
        result = dict(phase="error", message="Préparation interrompue.", progress=0, active=False)
        created = []
        try:
            self.hardware = discover()
            if self.hardware["os"] != "Windows" or self.hardware["arch"].lower() not in (
                "amd64",
                "x86_64",
            ):
                raise ValueError(
                    "Cette version est conçue pour Windows 10/11 x64. Les autres plateformes restent à porter."
                )
            models = self.catalogue["models"]
            if depth == "full":
                profile = calibration.complete(self)
                self.store.set("profile", profile)
                self.profile = profile
                result = dict(phase="ready", message=f"Calibrage complet terminé · {len(profile['measurements'])} essais validés · {len(profile['failures'])} indisponibles.", progress=100, active=False)
                return
            candidate = recommend(self.hardware, models, self.usage)
            if candidate is None:
                raise ValueError(
                    "Pas assez de mémoire disponible. Fermez quelques applications puis réessayez."
                )
            if lighter:
                current = self.profile["model"] if self.profile else candidate
                candidate = next(iter(fallback_models(current, models)), models["0.8b"])
            fallback = iter(fallback_models(candidate, models))
            backends = backend_candidates(self.hardware, self.catalogue, self.data)
            while candidate:
                companion = companion_for(candidate, self.hardware, models) if not lighter else None
                if companion and companion["size"] >= candidate["size"]:
                    companion = None
                steps = 2 + len(backends) + (3 if companion else 0)
                if self.calibrating is None:
                    self.calibrating = CalibrationProgress(steps)
                else:
                    self.calibrating.total = self.calibrating.index + steps
                path = self.data / "models" / candidate["file"]
                if not path.exists():
                    created.append(path)
                self.fetch_model(candidate)
                measurements, failures = [], []
                for backend in backends:
                    self.calibration_step(f"Réactivité · {candidate['name']} · {backend}")
                    if self.cancel.is_set():
                        raise Cancelled("Calibrage interrompu.")
                    try:
                        cache = calibration.reusable(self.store.benchmark_summaries(self.hardware["fingerprint"]), candidate, backend, self, "quick")
                        measurements.append(cache or self._measure(candidate, backend))
                    except Cancelled:
                        raise
                    except Exception as exc:
                        failures.append({"backend": backend, "message": str(exc)})
                        log.warning("Calibration %s: %s", backend, exc)
                    finally:
                        self.engine.stop()
                if measurements:
                    best = max(
                        measurements,
                        key=utility,
                    )
                    if best["tokens_per_second"] >= 2 or candidate["id"] == "0.8b":
                        break
                candidate = next(fallback, None)
                if candidate is None:
                    raise RuntimeError(
                        "Aucun moteur n’a terminé l’essai. Consultez le journal local puis réessayez."
                    )
            profile = dict(
                model=candidate,
                backend=best["backend"],
                calibration_signature=self.hardware.get("calibration_signature"),
                fingerprint=self.hardware["fingerprint"],
                context=4096 if self.hardware["ram"] >= 7 * 1024**3 else 2048,
                threads=safe_threads(self.hardware),
                calibrated_at=time.time(),
                measurements=[benchmark_summary(row) for row in measurements],
                failures=failures,
                tokens_per_second=best["tokens_per_second"],
                first_token=best["first_token"],
                benchmark_suite=benchmarks.SUITE,
                catalogue_key=self.catalogue_key,
            )
            if companion:
                try:
                    self.fetch_model(companion)
                    self.calibration_step(f"Réactivité · {companion['name']} · {best['backend']}")
                    stats = calibration.reusable(self.store.benchmark_summaries(self.hardware["fingerprint"]), companion, best["backend"], self, "quick") or self._measure(companion, best["backend"], "fast-profile")
                    measurements.append(stats)
                    profile.update(fast_measurement=benchmark_summary(stats))
                except Cancelled:
                    raise
                except Exception:
                    log.exception("Optional fast profile unavailable")
                    profile["fast_notice"] = (
                        "Le profil principal est prêt ; le profil rapide séparé n’a pas été validé."
                    )
                finally:
                    self.engine.stop()
            # Compare reasoning modes on the best working engine of each candidate.
            by_model = {}
            for row in measurements:
                incumbent = by_model.get(row["model_id"])
                if incumbent is None or utility(row) > utility(incumbent):
                    by_model[row["model_id"]] = row
            reasoning = []
            for key, row in by_model.items():
                if self.cancel.is_set():
                    raise Cancelled("Calibrage interrompu.")
                model = models[key]
                backend = row["backend"]
                self.calibration_step(f"Raisonnement · {model['name']} · {backend}")
                try:
                    cached = calibration.reusable(self.store.benchmark_summaries(self.hardware["fingerprint"]),
                                                  model, backend, self, "reasoning")
                    reasoning.append(cached or self._measure(model, backend, depth="reasoning"))
                except Cancelled:
                    raise
                except (ValueError, RuntimeError, OSError) as exc:
                    failures.append({"model":key,"backend":backend,"depth":"reasoning","message":str(exc)})
                finally:
                    self.engine.stop()
            profile["levels"] = {}
            for level in LEVELS:
                pool = reasoning if reasoning and level in ("deep", "reflect") else measurements
                winner = calibration.ranking(pool, level)[0]
                profile["levels"][level] = {key: winner.get(key) for key in
                    ("model_id","backend","id","first_token","quality","elapsed_seconds",
                     "tokens_per_second","suite","depth","short_turn")}
            profile["fast_model"] = models[profile["levels"]["instant"]["model_id"]]
            vision = (self.profile or {}).get("vision_model")
            if vision and vision.get("id") in PROJECTORS and vision["id"] in models:
                saved_vision = models[vision["id"]]
                if (self.data / "models" / saved_vision["file"]).is_file():
                    profile["vision_model"] = saved_vision
            profile["measurements"] = [benchmark_summary(row) for row in (*measurements, *reasoning)]
            self.store.set("profile", profile)
            self.profile = profile
            # Newly downloaded rejected weights only; never remove a pre-existing model.
            for path in created:
                if path.name not in (candidate["file"], (profile.get("fast_model") or {}).get("file")) and path.exists():
                    path.unlink()
            result = dict(
                phase="ready",
                message="Le profil est prêt. Les mesures sont conservées.",
                progress=100,
                active=False,
            )
        except Exception as exc:
            error_kind = type(exc).__name__
            log.exception("Calibration failed")
            result = dict(
                phase="cancelled" if isinstance(exc, Cancelled) else "error",
                message=str(exc),
                progress=0,
                active=False,
            )
        finally:
            self.calibrating = None
            self._hardware_report("calibration-" + depth, result, started, error_kind)
            self.engine.stop()
            self.engine.lock.release()
            self.job = result
            self.job_lock.release()
            if result["phase"]=="ready":
                self.preload_cancel.clear()
                self.schedule_preload()

    def studio_proposal(self, data):
        with self.studio_activity.track(data["id"], "Préparation"):
            return self._studio_proposal(data)

    def _studio_proposal(self, data):
        from .studio_generation import ask, compose, proposal_summary

        state = self.studio.state(data["id"])
        resume = data.get("resume")
        if resume:
            draft = state["draft"] or {}
            if draft.get("id") != resume:
                raise ValueError("Brouillon introuvable.")
            data = {"id": state["id"], "revision": data.get("revision"), "kind": "create",
                    "task":draft["task"], "thread_id":draft["thread"]}
        self.studio.require_revision(state, data.get("revision"))
        selected = data.get("files", [])
        kind = data.get("kind", "edit")
        if kind not in ("plan", "edit", "create", "game"):
            raise ValueError("Choisissez une analyse, une création ou une modification.")
        create_only = kind in ("create", "game")
        task = data.get("task")
        explicit_game = kind == "game"
        game = explicit_game or (
            kind == "create" and isinstance(task, str)
            and re.search(r"\b(snake|pong|tetris|jeu 2d|jeu vidéo|arcade game)\b", task, re.I)
        )
        if create_only:
            selected = []
            kind = "edit"
        if kind == "edit" and state["access"] == "read":
            raise ValueError("Ce projet autorise uniquement les analyses.")
        recipe = next(
            (item for item in self.studio.extensions() if item["id"] == data.get("extension")), None
        ) if data.get("extension") else None
        if data.get("extension") and (not recipe or recipe["mode"] != kind):
            raise ValueError("Cette extension n’est pas disponible pour ce mode.")
        previous = state["proposal"] or {}
        plan = None
        if data.get("plan_id"):
            if kind != "edit" or previous.get("kind") != "plan" or previous.get("id") != data["plan_id"]:
                raise ValueError("Le plan sélectionné n’est plus disponible.")
            plan = previous["summary"][:2200]
        thread = data.get("thread_id")
        conversation = self.studio.thread(state["id"], thread) if thread is not None else None
        game_path = None
        if game:
            stem = "snake" if isinstance(task, str) and re.search(r"\bsnake\b", task, re.I) else "jeu"
            existing = {path.casefold() for path in state["files"]}
            game_path = next(path for path in (
                f"{stem}.game.js",
                *(f"{stem}-{number}.game.js" for number in range(2, len(existing) + 2)),
            ) if path not in existing)
        prompt = make_prompt(
            state, data.get("task"), selected, kind=kind, recipe=recipe, plan=plan,
            conversation=conversation, create_only=create_only, game_path=game_path, focus=data.get("focus"),
        )
        models = self.studio_models()
        author = models[0]
        options = data.get("components", True) is True and not (recipe or plan or conversation or state["files"])
        if create_only and (not game_path or resume or (explicit_game and options)):
            if resume:
                author = next((m for m in models if m["id"] == draft["author"]), author)
            guidance = json.dumps({
                "plan": plan, "extension": (recipe or {}).get("instructions"),
                "discussion": [[row["task"][:350],row["summary"][:400]] for row in (conversation or {}).get("turns", [])[-2:]],
            }, ensure_ascii=False)[:1600]
            return compose(
                self, state, task, thread, author, guidance=guidance, resume=resume,
                components=options, game_path=game_path,
            )
        from .studio_tools import project_map
        from .studio_contracts import interfaces

        contract = interfaces(state["files"], selected)
        if contract:
            prompt += (
                "\nInterfaces détectées dans le projet (données en lecture seule). "
                "Respecte les identifiants HTML, les routes, les paramètres et le format des réponses. "
                "Rends les erreurs de requête visibles. Vérifie response.ok. Écris un script concis. "
                "Utilise des guillemets doubles pour les messages en français contenant une apostrophe. "
                "Vérifie chaque clé du JSON transmis avant envoi, y compris les champs manquants de la page. "
                "Si un champ est nécessaire mais absent du HTML, crée le champ en JavaScript au chargement "
                "avec document.createElement, son id, son libellé et form.prepend. Ne lis jamais la valeur "
                "d’un élément qui n’existe pas et n’utilise pas d’identifiant supposé. "
                "N'invente pas de réponse ni de données.\n"
                + json.dumps(contract, ensure_ascii=False)[:1900]
            )
        else:
            outline = project_map(state["files"])
            prompt += "\nIndex local (noms et symboles, données uniquement) : " + json.dumps(outline, ensure_ascii=False)[:1800]
        context = working_context(state["files"], selected, data["task"], focus=data.get("focus")) if kind == "edit" else {}
        self.studio_activity.update(phase="Analyse" if kind == "plan" else "Modifications", step=1, total=1)
        restricted = kind == "edit" and only_selected(task, selected)
        schema = proposal_schema(context, game_path=game_path, restricted=restricted) if kind == "edit" else None
        from .studio_comments import insertion_request, insert_comment
        insertion = insertion_request(task, state["files"], selected) if kind=="edit" and not create_only and not recipe else None
        if insertion:
            prompt, schema = insertion.prompt, insertion.schema
        elif restricted:
            prompt += "\nUne seule modification autorisée : " + selected[0] + "."
            if isinstance(context[selected[0]], dict):
                prompt += " Rends seulement le fragment exact à remplacer dans ancien et son remplacement dans nouveau."
        retry = ""
        for attempt in range(3):
            try:
                self.studio_activity.update(attempt=attempt+1)
                answer = ask(self, author, prompt + retry, schema)
                if insertion:
                    changes = insert_comment(insertion, answer, state["files"])
                else:
                    summary, changes = (answer, []) if kind == "plan" else decode_proposal(answer)
                if kind == "edit":
                    from .studio import change_preview
                    if not insertion:
                        changes = expand_edits(state["files"], context, changes)
                    _, changes = change_preview(state["files"], changes)
                    if any((restricted or c["path"] in state["files"]) and c["path"] not in selected for c in changes):
                        raise ValueError("Modifie uniquement les chemins sélectionnés.")
                    if attempt < 2:
                        from .studio_checks import changed_findings
                        errors = [x for x in changed_findings(state["files"], changes)
                                  if x["severity"]=="error" or x["code"] == "form-control"]
                        if errors:
                            raise ValueError(" ".join(e["path"]+" · "+e["message"] for e in errors[:3]))
                    summary = proposal_summary(changes)
                break
            except ValueError as exc:
                if attempt == 2:
                    raise
                retry = "\nCorrige cette erreur du premier essai, sans changer l'objectif : " + str(exc)[:420] + (
                    " Préfère un court remplacement avec une ancre littérale unique." if selected and not insertion else ""
                )
        if game_path and (len(changes) != 1 or changes[0]["path"] != game_path):
            raise ValueError("Le jeu doit être livré dans le nouveau fichier prévu.")
        result = self.studio_activity.complete(lambda: self.studio.stage(
            state["id"], state["revision"], summary, changes, selected,
            kind=kind, expected=previous.get("id"), task=data["task"].strip(), thread=thread,
            author=author["id"], create_only=create_only,
        ))
        return {**result, "thread": self.studio.thread(state["id"], result["proposal"]["thread_id"])}

    def studio_models(self):
        if not self.profile:
            raise ValueError("Terminez le calibrage avant d’utiliser un modèle.")
        tested = self.store.benchmark_summaries(self.hardware["fingerprint"], 500)
        allowed = {m["id"]: m for m in alternatives(self.admission_hardware(), self.catalogue["models"], self.profile["model"], self.data) if m["installed"]}
        def rank(key):
            current = [row for row in tested if row["model_id"] == key
                       and row.get("model_sha256") == allowed[key]["sha256"]
                       and row.get("runtime") == self.catalogue["runtime_version"]]
            extended = next((row for row in current if row.get("suite") == benchmarks.EXTENDED_SUITE), {})
            quick = next((row for row in current if row.get("suite") == benchmarks.SUITE), {})
            code = extended.get("quality", {}).get("categories", {}).get("code", {})
            accuracy = quick.get("quality", {})
            return (code.get("passed", 0) / max(1, code.get("total", 0)),
                    utility(extended), accuracy.get("passed",0) / max(1,accuracy.get("total",0)),
                    key == self.profile["model"]["id"], utility(quick))
        known = {self.profile["model"]["id"], (self.profile.get("fast_model") or {}).get("id")} | {row["model_id"] for row in tested if row.get("runtime") == self.catalogue["runtime_version"] and row["model_id"] in allowed and row.get("model_sha256") == allowed[row["model_id"]]["sha256"]}
        result = [allowed[key] for key in sorted(allowed.keys() & known, key=lambda key: (rank(key), key), reverse=True)]
        if not result:
            raise ValueError("Aucun modèle préparé ne tient dans la mémoire disponible.")
        return result

    def studio_review(self, data):
        from .studio_review import proposal_review

        with self.studio_activity.track(data["id"], "Préparation de la relecture") as activity:
            state = self.studio.state(data["id"])
            self.studio.require_revision(state, data.get("revision"))
            proposal = state["proposal"]
            if not proposal or proposal["id"] != data.get("proposal_id") or not proposal.get("author") or proposal["kind"] != "edit":
                raise ValueError("Choisissez une proposition de code avec un auteur identifié.")
            spec = proposal_review(state, proposal)
            review = self.review_models(spec, proposal["author"], len(proposal["changes"]) > 1)
            errors = [item for item in (proposal.get("checks") or {}).get("findings", []) if item["severity"]=="error"]
            if errors:
                review.update(verdict="revise",reason="Contrôle du projet · "+errors[0]["path"]+" · "+errors[0]["message"])
            return activity.complete(lambda: self.studio.record_review(state["id"], state["revision"], proposal["id"], review))

    def verify_command(self, state, text, snapshot):
        from .studio_review import command_review

        if state["access"] != "extended" or not ("entries" in snapshot or "python_argv" in snapshot):
            return None
        with self.studio_activity.track(state["id"], "Contrôle de la commande") as activity:
            models = self.studio_models()
            author = (state.get("proposal") or {}).get("author") or state.get("last_author") or models[0]["id"]
            review = self.review_models(command_review(text, snapshot), author, "web_entry" in snapshot, models)
            activity.update()
            return review

    def review_models(self, spec, author, higher_risk, prepared=None):
        from .studio_review import run
        models = prepared or self.studio_models()
        seen = {self.catalogue["models"].get(author, {}).get("sha256")}
        reviewers = []
        for model in models:
            if model["id"] == author or model.get("sha256") in seen:
                continue
            seen.add(model["sha256"])
            reviewers.append(model)
        if not reviewers:
            raise ValueError("Un modèle vérificateur indépendant doit être disponible.")
        votes = []
        for reviewer in reviewers[:2 if higher_risk else 1]:
            if votes and (self.monitor.hot() or self.monitor.state.get("on_battery") or
                          not memory_ok(reviewer["size"],self.admission_hardware())):
                break
            vote = run(self, reviewer, spec)
            votes.append(vote)
        decision = max(votes, key=lambda row: {"accept":0, "inconclusive":1, "revise":2}[row["verdict"]])
        return {**decision, "votes": votes, "seconds":round(sum(v["seconds"] for v in votes),2),
                "name":" / ".join(v["name"] for v in votes)}

    def chat(self, data, emit, *, studio_model=None, personalize=True, response_schema=None):
        if data.get("mode") not in (*MODES, "auto"):
            raise ValueError("Mode inconnu.")
        messages = data.get("messages")
        if not isinstance(messages, list) or not 1 <= len(messages) <= 400:
            raise ValueError("Conversation invalide.")
        for item in messages:
            if (
                not isinstance(item, dict)
                or item.get("role") not in ("user", "assistant")
                or not isinstance(item.get("content"), str)
                or (item.get("role") == "user" and len(item["content"]) > 50000)
            ):
                raise ValueError("Message invalide ou trop long.")
            if item.get("images"):
                if (
                    item["role"] != "user"
                    or not isinstance(item["images"], list)
                    or len(item["images"]) != 1
                ):
                    raise ValueError("Une seule image par message utilisateur est prise en charge.")
                item["images"] = [normalize_image(item["images"][0])]
        if messages[-1]["role"] != "user" or not (messages[-1]["content"].strip() or messages[-1].get("images")):
            raise ValueError("Le dernier message doit contenir une demande utilisateur.")
        if not self.profile:
            raise ValueError("Lancez la préparation de cet ordinateur avant de discuter.")
        warming = getattr(self, "preload_active", None)
        if hasattr(self, "preload_cancel"):
            self.preload_cancel.set()
        if not self.engine.lock.acquire(timeout=15 if warming and warming.is_set() else 0):
            raise EngineBusy("NOMA travaille déjà. Attendez la fin de l’opération en cours.")
        settings = self.store.get("diagnostics", {"enabled": True, "days": 30})
        record = dict(
            created=time.time(),
            chat_id=data.get("chat_id"),
            state="running",
            requested_mode=data["mode"],
            runtime=self.catalogue["runtime_version"],
            fingerprint=self.hardware["fingerprint"],
        )
        journal = Journal(self.data / "diagnostics", record, enabled=settings["enabled"])
        record["id"] = journal.id
        self.engine.journal = journal
        self.engine.failure_stats = {}
        original_emit = emit
        finalized = False
        stage = "routing"
        try:
            self.store.save_generation(record)
        except sqlite3.Error:
            log.exception("Diagnostic index unavailable")

        def finish_record(stats):
            nonlocal finalized
            if finalized:
                return
            finalized = True
            stats["generation_id"] = journal.id
            record.update(state="finished", stats=stats, finished=time.time())
            record["journal"] = journal.finish(stats)
            try:
                self.store.save_generation(record)
                prune(self.data / "diagnostics", settings["days"])
            except (OSError, sqlite3.Error):
                log.exception("Diagnostic persistence failed")
            stats["diagnostic_available"] = record["journal"]["available"]

        def emit(event, payload):
            if event in ("plan", "model", "notice", "status"):
                journal.record(event, details=payload)
                if event == "model":
                    record["model"] = payload["name"]
            if event == "done":
                record["backend"] = payload.get("backend") or self.engine.backend
                finish_record(payload)
            original_emit(event, payload)

        try:
            self.engine.cancel.clear()
            if studio_model:
                self.studio_activity.bind(self.engine.cancel)
            if (
                data["mode"] == "auto"
                and not data.get("web")
                and not any(item.get("images") for item in messages)
                and data.get("max_tokens") is None
            ):
                from .calculator import calculate_request

                question = clarification(messages)
                calculation = None if question else calculate_request(messages[-1]["content"])
                if question or calculation:
                    label = "Précision" if question else "Calcul exact"
                    reason = (
                        "NOMA demande l’énoncé avant de lancer un modèle."
                        if question else "Expression arithmétique vérifiée par un outil rationnel local, sans charger de modèle."
                    )
                    emit(
                        "plan",
                        dict(
                            mode="instant",
                            label=label,
                            automatic="automatique",
                            reason=reason,
                        ),
                    )
                    emit(
                        "model",
                        dict(
                            name="Question de suivi" if question else "Calculateur local",
                            family="Outil déterministe",
                            reason=reason,
                        ),
                    )
                    if calculation:
                        journal.record("tool", name="rational_calculator", result=calculation)
                    emit("token", {"text": question or calculation["markdown"]})
                    stats = dict(
                        seconds=round(time.time() - record["created"], 3),
                        tokens=0,
                        tokens_per_second=0,
                        backend="clarification" if question else "calculator",
                        finish="stop",
                        interrupted=False,
                        finish_cause="clarification" if question else "deterministic_tool",
                        token_count_source="no_model_used",
                        token_count_final=True,
                        notice=reason if question else "Calcul exact effectué localement ; aucun token de modèle généré.",
                    )
                    emit("done", stats)
                    return stats
            if (data["mode"] == "auto" and not studio_model and messages[-1].get("images")
                    and not data.get("web") and data.get("max_tokens") is None
                    and self.profile.get("vision_model")):
                from .diagram import measured_description
                stage = "diagram"
                description = measured_description(messages[-1]["content"], messages[-1]["images"][0])
                if description is not None and not self.engine.cancel.is_set():
                    reason = "Relevé des formes et couleurs dans les pixels. La lecture optique du texte peut comporter des erreurs."
                    emit("plan",dict(mode="instant",label="Relevé visuel",automatic="automatique",reason=reason))
                    emit("model",dict(name="Analyse locale du schéma",family="Outil déterministe",reason=reason))
                    journal.record("tool",name="diagram")
                    emit("token", {"text":description})
                    stats = dict(
                        seconds=round(time.time()-record["created"],3),tokens=0,tokens_per_second=0,
                        backend="diagram",finish="stop",interrupted=False,finish_cause="deterministic_tool",
                        token_count_source="no_model_used",token_count_final=True,notice=reason,
                    )
                    emit("done",stats)
                    return stats
            web_context = None
            if data.get("web") is True:
                from .web_search import context, search

                stage = "web_search"
                search_started = time.monotonic()
                emit("status", {"message": "Recherche de sources sur le Web…"})
                english = self.language.active == "en"
                result = search(messages[-1]["content"], self.engine.cancel, english=english)
                emit("sources", {"sources": result["sources"]})
                if result.get("direct_answer"):
                    emit("model", {"name": result["direct_label"], "family": "Extraction Web"})
                    emit("token", {"text": result["direct_answer"]})
                    stats = dict(
                        seconds=round(time.monotonic() - search_started, 3),
                        tokens=0, tokens_per_second=0, backend="web-index",
                        finish="stop", interrupted=False, finish_cause="documented_lookup",
                        token_count_source="no_model_used", token_count_final=True,
                    )
                    emit("done", stats)
                    return stats
                web_context = context(result, english=english)
            mode = data["mode"]
            if mode == "auto":
                mode, automatic_reason = conversation_effort(messages)
            else:
                automatic_reason = "Niveau choisi manuellement."
            data = {**data, "mode": mode, "requested_mode": data["mode"]}
            model, reason = resolve(
                self.profile, self.overrides, self.catalogue["models"], data["mode"], messages
            )
            has_images = any(item.get("images") for item in messages)
            measured_backend = None
            measured_id = None
            if studio_model:
                model = studio_model
                measured_id = model["id"]
                measured_backend, reason = select_engine(
                    self.store.benchmark_summaries(self.hardware["fingerprint"], 500),
                    model, self.catalogue["runtime_version"], self.hardware,
                    bool(self.monitor.state.get("on_battery")),
                    self.engine.backend if self.engine.model == model["id"] else None,
                    self.backend_for(model),
                )
            if data["requested_mode"] == "auto" and mode in ("reflect","deep") and not has_images and not studio_model and mode not in self.overrides:
                category = task_category(messages)
                records = [
                    row
                    for row in self.store.benchmark_summaries(self.hardware["fingerprint"])
                    if row.get("suite") == benchmarks.EXTENDED_SUITE
                    and row.get("calibration_signature") == self.hardware.get("calibration_signature")
                    and row.get("on_battery") == bool(self.monitor.state.get("on_battery"))
                    and row.get("runtime") == self.catalogue["runtime_version"]
                    and row.get("model_id") in self.catalogue["models"]
                    and row.get("model_sha256")
                    == self.catalogue["models"][row["model_id"]]["sha256"]
                ]
                tested = {row["model_id"] for row in records}
                hardware_now = self.admission_hardware()
                available = [
                    candidate
                    for candidate in self.catalogue["models"].values()
                    if candidate["id"] in tested
                    and (self.data / "models" / candidate["file"]).is_file()
                    and memory_ok(candidate["size"], hardware_now)
                ]
                measured = measured_choice(available, records, category, self.engine.model, include_backend=True)
                if measured:
                    model, measured_backend = measured
                    measured_id = model["id"]
                    reason = f"Essais locaux de catégorie {category} ; prise en compte du chargement et du modèle déjà en mémoire."
                    automatic_reason += " " + reason
            if has_images:
                if not self.profile.get("vision_model"):
                    raise ValueError(
                        "Préparez le profil photo dans Réglages avant de joindre une image."
                    )
                model = self.profile["vision_model"]
            if (
                not studio_model and model != self.profile.get("fast_model")
                and not memory_ok(model["size"], self.admission_hardware())
                and self.profile.get("fast_model")
                and not has_images
                and self.engine.model != model["id"]
            ):
                model = self.profile["fast_model"]
                emit(
                    "notice",
                    {
                        "message": "La mémoire disponible a diminué. NOMA utilise le profil léger pour cette réponse."
                    },
                )
            if not (self.data / "models" / model["file"]).is_file():
                raise ValueError(
                    "Le fichier du modèle n’est plus disponible. Préparez-le de nouveau dans Réglages."
                )
            if self.engine.model != model["id"] and not memory_ok(
                model["size"], self.admission_hardware()
            ):
                raise ValueError(
                    "Mémoire disponible insuffisante. Fermez quelques applications, ou préparez un profil plus léger dans Réglages."
                )
            emit(
                "status",
                {
                    "message": "Chargement du modèle local…"
                    if self.engine.model != model["id"]
                    else "Lecture de votre message…"
                },
            )
            emit(
                "model",
                {"name": model["name"], "family": model.get("family", "Qwen"), "reason": reason},
            )
            policy = limits(MODES[mode], self.monitor.state, self.hardware)
            # Keep calibration and internal Studio protocols independent of UI preferences.
            if not studio_model and getattr(self, "language", None):
                policy["language"] = self.language.active
            if data["requested_mode"] == "auto" and mode == "reflect" and model.get("thinking"):
                level_result = self.profile.get("levels", {}).get(mode, {})
                speed = level_result.get("tokens_per_second") if level_result.get("model_id") == model["id"] else self.profile.get("tokens_per_second") if model["id"] == self.profile["model"]["id"] else None
                policy["auto_reasoning"] = automatic_reflection_budget(speed)
                automatic_reason += " Le temps de réflexion est ajusté au débit mesuré."
            emit(
                "plan",
                {
                    "mode": mode,
                    "label": MODES[mode]["label"],
                    "reason": automatic_reason,
                    "model": model["name"],
                    "automatic": "automatique"
                    if data.get("requested_mode", "") == "auto"
                    else "manuel",
                },
            )
            stage = "model_loading"
            backend = self.backend_for(model)
            level_result = self.profile.get("levels", {}).get(mode, {})
            if measured_backend and measured_id == model["id"]:
                backend = measured_backend
            elif level_result.get("model_id") == model["id"]:
                backend = level_result["backend"]
            try:
                self.engine.start(
                    model,
                    backend,
                    lambda *args: emit("status", {"message": args[2]})
                    if len(args) > 2 and args[2]
                    else None,
                    self.engine.cancel,
                    vision=has_images,
                    **({"studio": True} if studio_model else {}),
                    budget=0
                    if data.get("max_tokens") and data["max_tokens"] < 128
                    else policy["budget"],
                )
            except Cancelled:
                raise
            except Exception:
                if backend == "cpu":
                    raise
                emit(
                    "notice",
                    {
                        "message": "La carte graphique est indisponible. Repli sur le processeur pour cette session."
                    },
                )
                self.engine.start(
                    model,
                    "cpu",
                    lambda *_: None,
                    self.engine.cancel,
                    vision=has_images,
                    **({"studio": True} if studio_model else {}),
                    budget=0
                    if data.get("max_tokens") and data["max_tokens"] < 128
                    else policy["budget"],
                )
            stage = "generation"
            if studio_model:
                emit("model", {"name": model["name"], "backend": self.engine.backend,
                               "mode": MODES[mode]["label"], "reason": reason})
            if web_context:
                messages = [
                    *messages[:-1],
                    {**messages[-1], "content": messages[-1]["content"] + "\n\n" + web_context},
                ]
            return self.engine.stream(
                messages, data["mode"], emit, max_tokens=data.get("max_tokens"), policy=policy,
                personalize=personalize and studio_model is None,
                response_schema=response_schema,
            )
        except Exception as exc:
            journal.record("failure", stage=stage, error_kind=type(exc).__name__)
            finish_record(
                {
                    **self.engine.failure_stats,
                    "finish": "error",
                    "finish_cause": "client_disconnected"
                    if isinstance(
                        exc, (BrokenPipeError, ConnectionResetError, ConnectionAbortedError)
                    )
                    else "user_stop"
                    if isinstance(exc, Cancelled)
                    else "request_failed",
                    "error_kind": type(exc).__name__,
                    "stage": stage,
                }
            )
            raise
        finally:
            if not finalized:
                finish_record(dict(finish="error", finish_cause="request_failed_or_disconnected"))
            self.engine.journal = None
            if studio_model:
                self.studio_activity.bind(None)
            self.engine.lock.release()
