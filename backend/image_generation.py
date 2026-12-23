"""Opt-in local text-to-image with pinned weights, a fixed CLI and the shared thermal policy."""

import base64
import json
import os
from pathlib import Path
import re
import secrets
import shutil
import subprocess
import tempfile
import threading
import time
import uuid
import zipfile

from PIL import Image
import psutil

from .diagnostics import Journal
from .downloads import Cancelled, download
from .governor import Governor
from .hardware import GIB, safe_threads

CATALOGUE = json.loads(Path(__file__).with_name("image_catalogue.json").read_text(encoding="utf-8"))


class RenderFailure(RuntimeError):
    """The selected native renderer exited without producing a complete image."""


class LocalImages:
    def __init__(self, service):
        self.service = service
        self.root = service.data / "images"
        self.process = None
        self.manual_pause = threading.Event()
        self.generation = {}
        self.last = {"active": False, "message": ""}
        self.backend = "cpu"
        self.prefer_cpu = False
        self.prepare_lock = threading.Lock()
        self.download_cancel = threading.Event()
        self.preparing = False

    @property
    def monitor(self):
        return self.service.monitor

    @property
    def resource_mode(self):
        return self.service.engine.resource_mode

    @property
    def cancel(self):
        return self.download_cancel if self.preparing else self.service.cancel

    def choice(self):
        hw = self.service.hardware
        return (
            "vulkan"
            if not self.prefer_cpu
            and any(g.get("vram", 0) >= 8 * GIB for g in hw.get("gpu", []))
            and (self.service.profile or {}).get("backend") in ("cuda", "vulkan", "rocm", "sycl")
            else "cpu"
        )

    def status(self):
        hw = self.service.hardware
        backend = self.choice()
        spec = CATALOGUE["runtimes"][backend]
        missing = 0
        for item in CATALOGUE["models"]:
            path = self.root / "models" / item["file"]
            if not path.is_file() or path.stat().st_size != item["size"]:
                partial = path.with_suffix(path.suffix + ".part")
                missing += item["size"] - min(
                    item["size"], partial.stat().st_size if partial.is_file() else 0
                )
        installed = (self.root / backend / "sd-cli.exe").is_file()
        ready = installed and all(
            (self.root / "models" / m["file"]).is_file()
            and (self.root / "models" / m["file"]).stat().st_size == m["size"]
            for m in CATALOGUE["models"]
        )
        gallery = self.root / "gallery"
        files = (
            sorted(
                (p for p in gallery.glob("*.png") if re.fullmatch(r"[a-f0-9]{32}", p.stem)),
                key=lambda p: p.stat().st_mtime,
                reverse=True,
            )[:30]
            if gallery.is_dir()
            else []
        )
        return dict(
            model=CATALOGUE["name"],
            backend=backend,
            ready=ready,
            eligible=hw["os"] == "Windows" and hw["ram"] >= 15 * GIB,
            download_bytes=missing + (0 if installed else spec["size"]),
            available_bytes=psutil.virtual_memory().available,
            job=self.last,
            gallery=[p.stem for p in files],
        )

    def gallery_path(self, key):
        if not isinstance(key, str) or not re.fullmatch(r"[a-f0-9]{32}", key):
            raise ValueError("Identifiant d’image invalide.")
        path = self.root / "gallery" / (key + ".png")
        if (
            path.is_symlink()
            or path.resolve().parent != (self.service.data / "images" / "gallery").absolute()
            or not path.is_file()
            or path.stat().st_size > 4 * 1024**2
        ):
            raise ValueError("Image introuvable.")
        return path

    def image(self, key):
        path = self.gallery_path(key)
        return {"url": "data:image/png;base64," + base64.b64encode(path.read_bytes()).decode()}

    def start(self, data):
        action = data.get("action")
        if action == "cancel":
            if self.preparing:
                self.download_cancel.set()
            elif self.last["active"]:
                self.service.cancel.set()
                self.service.engine.cancel.set()
            return {"ok": True}
        if action == "delete":
            if data.get("confirmed") is not True:
                raise ValueError("Confirmez la suppression de cette image.")
            self.gallery_path(data.get("id")).unlink()
            return {"ok": True}
        status = self.status()
        if not self.service.profile or not status["eligible"]:
            raise ValueError("Le calibrage et au moins 16 Go de RAM installée sont nécessaires.")
        prompt = data.get("prompt", "")
        if action == "generate":
            if not status["ready"]:
                raise ValueError("Préparez le moteur d’images depuis cet espace.")
            if (
                not isinstance(prompt, str)
                or not 1 <= len(prompt.strip()) <= 1200
                or any(c in prompt for c in "<>\x00")
            ):
                raise ValueError("Décrivez la scène en texte simple, en 1 à 1 200 caractères.")
        elif action != "prepare" or data.get("confirmed") is not True:
            raise ValueError("Confirmez le téléchargement facultatif des modèles d’images.")
        if not self.prepare_lock.acquire(blocking=False):
            raise ValueError("Une opération Images est déjà en cours.")
        self.preparing = action == "prepare"
        owns_engine = False
        try:
            if self.preparing:
                self.download_cancel.clear()
            else:
                self.service._begin_job("Images · génération locale…")
                owns_engine = True
            self.last = dict(active=True, action=action, message="Préparation…")
            threading.Thread(
                target=self._job, args=(action, prompt, status["backend"], data.get("adapt", True) is True),
                daemon=True,
            ).start()
        except BaseException:
            if owns_engine:
                self.service.engine.lock.release()
                self.service.job = dict(phase="idle", active=False, message="", progress=0)
                self.service.job_lock.release()
            self.last = dict(active=False, error=True, message="Démarrage impossible.")
            self.preparing = False
            self.prepare_lock.release()
            raise
        return {"ok": True}

    def stop(self):
        process = self.process
        if process and process.poll() is None:
            process.kill()

    def _progress(self, done, total, message=None):
        self.last = dict(
            active=True,
            message=message or "Téléchargement des fichiers…",
            action="prepare" if self.preparing else "generate",
            progress=round(100 * done / max(1, total), 1),
        )
        if not self.preparing:
            self.service.update("images", self.last["message"], self.last["progress"])

    def _prepare(self):
        self.root.mkdir(parents=True, exist_ok=True)
        if shutil.disk_usage(self.root).free < self.status()["download_bytes"] + GIB:
            raise ValueError("Libérez de l’espace disque pour la préparation des images.")
        spec = CATALOGUE["runtimes"][self.backend]
        folder = self.root / self.backend
        checks = self.service.engine.integrity
        if not checks.runtime(folder, spec["files"], self.cancel):
            archive = download(
                spec, self.root / (self.backend + ".zip"), self._progress, self.cancel
            )
            folder.mkdir(exist_ok=True)
            with zipfile.ZipFile(archive) as source:
                for name in spec["files"]:
                    if self.cancel.is_set():
                        raise Cancelled("Préparation interrompue.")
                    if Path(name).name != name:
                        raise ValueError("Chemin de moteur inattendu.")
                    source.extract(name, folder)
            if not checks.runtime(folder, spec["files"], self.cancel):
                raise ValueError("Moteur d’images non vérifié.")
        for item in CATALOGUE["models"]:
            def report(done, total, message=None, filename=item["file"]):
                self._progress(done, total, f"{filename} · {message or 'Téléchargement'}")
            report(0, item["size"], "Vérification locale")
            download(item, self.root / "models" / item["file"], report, self.cancel)

    def _render(self, prompt):
        service = self.service
        if psutil.virtual_memory().available < 9 * GIB:
            raise ValueError("La génération d’images demande 9 Gio de RAM libre au démarrage.")
        files = [self.root / "models" / item["file"] for item in CATALOGUE["models"]]
        for path, item in zip(files, CATALOGUE["models"]):
            if not service.engine.integrity.matches(path, item["sha256"], self.cancel):
                raise ValueError("Poids d’image modifiés. Relancez la préparation.")
        folder = self.root / self.backend
        if not service.engine.integrity.runtime(
            folder, CATALOGUE["runtimes"][self.backend]["files"], self.cancel
        ):
            raise ValueError("Le moteur d’images demande une nouvelle préparation.")
        while self.monitor.hot():
            self._progress(0, 1, "Attente du refroidissement…")
            if self.cancel.wait(1):
                raise Cancelled("Génération interrompue.")
        key = uuid.uuid4().hex
        gallery = self.root / "gallery"
        gallery.mkdir(exist_ok=True)
        with tempfile.TemporaryDirectory(dir=self.root, prefix="render-") as temp:
            rendered = Path(temp) / "output.png"
            seed = secrets.randbelow(2**30)
            threads = min(
                safe_threads(service.hardware), 4 if self.resource_mode == "assistant" else 8
            )
            args = [
                str(folder / "sd-cli.exe"),
                "--diffusion-model",
                str(files[0]),
                "--llm",
                str(files[1]),
                "--vae",
                str(files[2]),
                "--prompt",
                prompt,
                "--cfg-scale",
                "1",
                "--steps",
                "4",
                "--sampling-method",
                "euler",
                "-W",
                "512",
                "-H",
                "512",
                "--seed",
                str(seed),
                "--threads",
                str(threads),
                "-o",
                str(rendered),
            ]
            if self.backend == "vulkan":
                args.extend(["--offload-to-cpu", "--vae-tiling"])
            self._progress(0, 1, "Calcul local de l’image…")
            if self.cancel.is_set():
                raise Cancelled("Génération interrompue.")
            start = time.monotonic()
            journal = Journal(
                service.data / "diagnostics",
                {"operation": "image", "backend": self.backend},
                enabled=service.store.get("diagnostics", {"enabled": True})["enabled"],
            )
            governor = None
            try:
                self.process = subprocess.Popen(
                    args,
                    stdin=subprocess.DEVNULL,
                    stdout=subprocess.DEVNULL,
                    stderr=subprocess.DEVNULL,
                    cwd=temp,
                    creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0)
                    | getattr(subprocess, "BELOW_NORMAL_PRIORITY_CLASS", 0),
                )
                service.engine.guard.assign(self.process)
                governor = Governor(
                    self, lambda _, payload: self._progress(0, 1, payload["message"]), journal, {}
                )
                code = self.process.wait()
            finally:
                if governor:
                    governor.finish()
                self.stop()
                if self.process:
                    self.process.wait()
                self.process = None
                journal.finish(
                    {
                        "seconds": round(time.monotonic() - start, 2),
                        "interruption": governor.reason if governor else None,
                    }
                )
            if self.cancel.is_set():
                raise Cancelled("Génération interrompue.")
            if governor and governor.reason:
                raise RuntimeError("Rendu interrompu par le gouverneur. " + governor.reason)
            if code or not rendered.is_file():
                raise RenderFailure(f"Le moteur {self.backend} a quitté le rendu (code {code}).")
            with Image.open(rendered, formats=("PNG",)) as image:
                if image.format != "PNG" or image.size != (512, 512):
                    raise ValueError("Image produite invalide.")
                # Re-encode without the native engine's private prompt metadata.
                clean = Path(temp) / "clean.png"
                image.convert("RGB").save(clean)
            os.replace(clean, gallery / (key + ".png"))
        return dict(image_id=key, seconds=round(time.monotonic() - start, 2), seed=seed)

    def _job(self, action, prompt, backend, adapt_prompt=False):
        service = self.service
        self.backend = backend
        result = {"message": "Erreur de génération.", "error": True}
        try:
            if action == "prepare":
                self._prepare()
                result = dict(message="Moteur d’images prêt.")
            else:
                adapted = None
                try:
                    if adapt_prompt:
                        from .image_prompt import adapt
                        try:
                            adapted = adapt(service, prompt, self._progress)
                        except (OSError, ValueError, RuntimeError):
                            # A text engine failure need not prevent rendering the original prompt.
                            adapted = None
                finally:
                    service.engine.stop()
                if self.cancel.is_set():
                    raise Cancelled("Génération interrompue.")
                prompt = adapted or prompt
                message = "Image enregistrée."
                if adapt_prompt and not adapted:
                    message = "Image enregistrée à partir de la description originale."
                self._progress(0, 1, "Génération de l’image…")
                try:
                    image = self._render(prompt)
                except RenderFailure as failure:
                    if backend != "vulkan" or self.cancel.is_set():
                        raise
                    self.prefer_cpu = True
                    self.backend = "cpu"
                    if not self.status()["ready"]:
                        raise ValueError(
                            f"{failure} Préparez le moteur CPU pour réessayer."
                        ) from failure
                    self._progress(0, 1, "Le moteur Vulkan a échoué. Reprise sur le CPU…")
                    image = self._render(prompt)
                    message = "Image enregistrée après reprise sur le CPU."
                result = dict(message=message, backend=self.backend, adapted=adapted, **image)
        except (Cancelled, OSError, RuntimeError, ValueError, psutil.Error) as error:
            result = dict(message=str(error), error=True)
        finally:
            self.stop()
            self.last = dict(active=False, **result)
            if action != "prepare":
                service.job = dict(phase="idle", progress=0, active=False, message=self.last["message"])
                service.engine.lock.release()
                service.job_lock.release()
            self.preparing = False
            if self.prepare_lock.locked():
                self.prepare_lock.release()
