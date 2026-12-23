"""Per-project loopback previews. The guest never receives a host socket or NOMA credentials."""

import base64
import csv
from contextlib import suppress
from collections import deque
from contextlib import ExitStack
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import queue
import re
import secrets
import shutil
import subprocess
import tarfile
import tempfile
import threading
from urllib.parse import urlsplit, unquote, quote
import zipfile

from .downloads import download, sha256
from .process_guard import ProcessGuard
from .studio import file_path
from .studio_preview_state import PreviewState, safe_export

PACK = json.loads(Path(__file__).with_name("studio_flask_pack.json").read_text(encoding="utf-8"))
ASSETS = (
    "pyodide.mjs",
    "pyodide.asm.mjs",
    "pyodide.asm.wasm",
    "python_stdlib.zip",
    "pyodide-lock.json",
)
MIME = {
    ".html": "text/html",
    ".css": "text/css",
    ".js": "application/javascript",
    ".mjs": "application/javascript",
    ".txt": "text/plain",
    ".json": "application/json",
    ".csv": "text/csv",
}
MAX_RESPONSE = 524288
MAX_FRAME = 3 * 1024**2
SHELL = Path(__file__).with_name("studio_preview_shell.html").read_bytes()
BRIDGE = Path(__file__).with_name("studio_preview_bridge.js").read_text(encoding="utf-8")


def pack_status(cache):
    missing = sum(
        spec["size"]
        for spec in PACK
        if not (cache / spec["file"]).is_file()
        or (cache / spec["file"]).stat().st_size != spec["size"]
    )
    return {
        "download_bytes": missing,
        "size_bytes": sum(x["size"] for x in PACK),
        "packages": [p["name"] + " " + p["version"] for p in PACK],
    }


def prepare(cache, cancel):
    for spec in PACK:
        download(spec, cache / spec["file"], lambda *args: None, cancel)


class FlaskGuest:
    def __init__(self, cache, files, entry, logs, storage=None, *, tests=(), attach=None):
        self.tests = tests
        self.attach = attach
        self.storage = storage
        self.logs = logs
        self.readers = []
        self.cleanup = ExitStack()
        self.process = None
        self.lock = threading.Lock()
        try:
            self._open(cache, files, entry, logs)
        except BaseException:
            self.close()
            raise

    def _open(self, cache, files, entry, logs):
        for spec in PACK:
            if (
                not (cache / spec["file"]).is_file()
                or sha256(cache / spec["file"]) != spec["sha256"]
            ):
                raise ValueError("Préparez le pack Flask vérifié depuis le Terminal.")
        folder = Path(self.cleanup.enter_context(tempfile.TemporaryDirectory(prefix="noma-web-", ignore_cleanup_errors=True)))
        runtime = folder / "runtime"
        runtime.mkdir()
        with zipfile.ZipFile(cache / PACK[0]["file"]) as z:
            binary = folder / "deno.exe"
            binary.write_bytes(z.read("deno.exe"))
        with tarfile.open(cache / PACK[1]["file"]) as archive:
            for name in ASSETS:
                (runtime / name).write_bytes(archive.extractfile("package/" + name).read())
        shutil.copyfile(Path(__file__).with_name("studio_web_guest.mjs"), runtime / "guest.mjs")
        with zipfile.ZipFile(runtime / "flask.zip", "w") as bundle:
            for spec in PACK[2:]:
                with zipfile.ZipFile(cache / spec["file"]) as wheel:
                    for member in wheel.namelist():
                        if (
                            member.endswith(".py")
                            or ".dist-info/" in member
                            and not member.endswith("/")
                        ):
                            bundle.writestr(member, wheel.read(member))
        guard = ProcessGuard(memory_mb=640, one_process=True)
        self.cleanup.callback(guard.close)
        cmd = [
            str(binary),
            "run",
            "--no-config",
            "--no-prompt",
            "--cached-only",
            "--no-remote",
            "--no-npm",
            "--deny-net",
            "--deny-run",
            "--deny-ffi",
            "--deny-write",
            "--deny-env",
            "--deny-sys",
            "--v8-flags=--max-old-space-size=192",
            "--allow-read=" + str(runtime),
            str(runtime / "guest.mjs"),
        ]
        env = {
            "SystemRoot": os.environ["SystemRoot"],
            "DENO_DIR": str(folder / "cache"),
            "DENO_NO_UPDATE_CHECK": "1",
            "TEMP": str(folder),
            "TMP": str(folder),
        }
        proc = self.process = subprocess.Popen(
            cmd,
            cwd=folder,
            env=env,
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            creationflags=subprocess.CREATE_NO_WINDOW,
        )
        # Only the trusted bootstrap runs before the Job is assigned.
        guard.assign(proc)
        if self.attach:
            self.attach(proc)
        replies = self.replies = queue.Queue(maxsize=1)

        def output():
            try:
                for line in iter(lambda: proc.stdout.readline(MAX_FRAME), b""):
                    if len(line) >= MAX_FRAME:
                        break
                    try:
                        replies.put_nowait(json.loads(line))
                    except (ValueError, queue.Full):
                        break
            finally:
                try:
                    replies.put_nowait(None)
                except queue.Full:
                    pass

        def errors():
            for line in iter(lambda: proc.stderr.readline(2048), b""):
                logs.append(line.decode("utf-8", "replace").strip()[-500:])

        for reader in (output, errors):
            thread = threading.Thread(target=reader, daemon=True)
            self.readers.append(thread)
            thread.start()
        databases, self.version = storage.read("sqlite") if (storage := self.storage) else ({}, None)
        reply = self.exchange({"entry": entry, "files": files, "databases": databases, "tests":self.tests}, timeout=30)
        self.test_result = reply.get("tests")
        if self.tests:
            self.readers[-1].join(timeout=0.5)
        if reply.get("ready") is not True:
            raise ValueError("Initialisation Flask interrompue.")

    def exchange(self, payload, timeout=10):
        with self.lock:
            self.process.stdin.write(json.dumps(payload, ensure_ascii=False).encode() + b"\n")
            self.process.stdin.flush()
            try:
                result = self.replies.get(timeout=timeout)
            except queue.Empty:
                self.process.kill()
                raise ValueError("Le serveur Flask a dépassé le délai de réponse.") from None
            if not isinstance(result, dict):
                self.readers[-1].join(timeout=0.5)
                reason = next((line for line in reversed(self.logs) if "Error:" in line or "Exception:" in line), "")
                raise ValueError("Flask s’est arrêté. " + (reason[-300:] or "Consultez le journal du terminal."))
            if "databases" in result and self.storage:
                values = result.pop("databases")
                self.version = self.storage.save("sqlite", values, self.version)
            return result

    def close(self):
        proc, self.process = self.process, None
        if proc:
            with suppress(OSError, subprocess.TimeoutExpired):
                proc.kill()
                proc.wait(timeout=5)
            for thread in self.readers:
                thread.join(timeout=0.5)
            for stream in (proc.stdin, proc.stdout, proc.stderr):
                with suppress(OSError, ValueError):
                    stream.close()
        # A Windows scanner can still hold an executable briefly. Never mask the guest exception.
        with suppress(OSError):
            self.cleanup.close()


class Preview:
    def __init__(self, files, entry, cache, logs, storage=None):
        self.storage = storage
        self.bridge = any(re.search(r"localStorage|createObjectURL|\bdownload\b|\bfetch\s*\(|XMLHttpRequest|<script\b", text, re.I)
                          for text in files.values())
        self.logs = logs
        self.browser_faults = deque(maxlen=12)
        self.files = files
        self.entry = entry
        self.secret = secrets.token_urlsafe(24)
        self.guest = FlaskGuest(cache, files, entry, logs, storage) if entry.endswith(".py") else None
        self.first = None
        self.first_lock = threading.Lock()
        try:
            if self.guest:
                self.first = self.guest.exchange({
                    "mount": "/"+self.secret+"/app", "path":"/", "method":"GET", "body":"",
                    "type":"application/octet-stream",
                })
                status = self.first.get("status", 500)
                if status >= 500:
                    self.guest.readers[-1].join(timeout=0.12)
                    reason = next((line for line in reversed(logs) if "Error:" in line or "Exception:" in line
                                   or "NotFound:" in line), "")
                    raise ValueError(f"Accueil Flask en erreur HTTP {status}. " + (reason[-300:] or "Voir le journal."))
                logs.append(f"Accueil Flask · GET / · HTTP {status}")
            self.server = PreviewServer(("127.0.0.1", 0), Page)
        except BaseException:
            if self.guest:
                self.guest.close()
            raise
        self.server.preview = self
        self.url = f"http://localhost:{self.server.server_port}/{self.secret}/"
        threading.Thread(target=self.server.serve_forever, daemon=True).start()

    def request(self,payload):
        # The boot check serves as the first GET. Don't trigger a route twice on first view.
        with self.first_lock:
            initial,self.first = self.first,None
            if initial and payload["method"]=="GET" and payload["path"]=="/":
                return initial
        return self.guest.exchange(payload)

    def close(self):
        if self.storage:
            self.storage.close()
        self.server.shutdown()
        self.server.server_close()
        if self.guest:
            self.guest.close()


class PreviewServer(ThreadingHTTPServer):
    daemon_threads = True
    request_queue_size = 8

    def __init__(self, *args):
        self.slots = threading.BoundedSemaphore(8)
        super().__init__(*args)

    def process_request(self, request, address):
        if not self.slots.acquire(blocking=False):
            self.shutdown_request(request)
            return
        try:
            super().process_request(request, address)
        except Exception:
            self.slots.release()
            raise

    def process_request_thread(self, request, address):
        try:
            super().process_request_thread(request, address)
        finally:
            self.slots.release()

    def get_request(self):
        sock, peer = super().get_request()
        sock.settimeout(8)
        return sock, peer


class Page(BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def send(self, status, mime, body, policy, *, location=None):
        self.send_response(status)
        for key, value in {
            "Content-Type": mime,
            "Content-Security-Policy": policy,
            "Cache-Control": "no-store",
            "Referrer-Policy": "no-referrer",
            "X-Content-Type-Options": "nosniff",
            "Permissions-Policy": "camera=(), microphone=(), geolocation=(), usb=()",
            "Content-Length": str(len(body)),
        }.items():
            self.send_header(key, value)
        if self.headers.get("Origin") == "null":
            self.send_header("Access-Control-Allow-Origin", "null")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE")
            self.send_header("Access-Control-Allow-Headers", "Content-Type")
        if location:
            self.send_header("Location", location)
        self.end_headers()
        self.wfile.write(body)

    def serve(self):
        p = self.server.preview
        prefix = "/" + p.secret + "/"
        parsed = urlsplit(self.path)
        host = "localhost:" + str(self.server.server_port)
        if self.headers.get("Host") != host or not parsed.path.startswith(prefix):
            return self.send_error(404)
        path = unquote(parsed.path[len(prefix):])
        strict = "default-src 'none'; frame-ancestors 'none'; base-uri 'none'"
        if not path and self.command == "GET":
            entry_url = "app/" if p.guest else "app/" + quote(p.entry)
            nonce = secrets.token_urlsafe(24)
            page = SHELL.replace(b"ENTRY_URL", entry_url.encode("ascii")).replace(b"SHELL_NONCE", nonce.encode())
            return self.send(
                200, "text/html; charset=utf-8", page,
                f"default-src 'none'; frame-src 'self'; style-src 'unsafe-inline'; script-src 'nonce-{nonce}'; "
                "connect-src 'self'; frame-ancestors 'none'; base-uri 'none'",
            )
        if any(part in (".", "..") for part in path.split("/")) or "\\" in path or "\0" in path:
            return self.send_error(400)
        policy = ("sandbox allow-scripts allow-forms; default-src 'none'; script-src 'self' 'unsafe-inline'; "
                  "style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; "
                  "form-action 'self'; base-uri 'none'; frame-ancestors 'self'")
        try:
            if self.headers.get("Transfer-Encoding") or len(self.headers.get_all("Content-Length", [])) > 1:
                return self.send_error(400)
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 <= length <= (1024**2 if path in ("export", "state") else 65536):
                return self.send_error(413)
            if path == "diagnostic":
                if self.command != "POST" or self.headers.get("Origin") != "http://" + host or length > 1024:
                    return self.send_error(403)
                labels = {
                    "SyntaxError":"Syntaxe incorrecte", "TypeError":"Opération JavaScript invalide",
                    "RangeError":"Valeur hors limites", "ReferenceError":"Nom JavaScript inconnu",
                    "resource":"Ressource inaccessible", "blocked":"Accès bloqué par l’isolation",
                    "script":"Erreur de script", "promise":"Opération asynchrone en échec",
                }
                fault = json.loads(self.rfile.read(length))
                name, line = fault["path"], fault["line"]
                label = labels[fault["kind"]]
                if name not in p.files:
                    name = ""
                if type(line) is not int or line < 0 or line > 100000:
                    raise ValueError()
                item = {"message":label,"path":name,"line":line}
                if item not in p.browser_faults:
                    p.browser_faults.append(item)
                    p.logs.append(f"Navigateur · {label} · {name or 'page'}" + (f" · {line}" if line else ""))
                return self.send(204, "text/plain", b"", strict)
            if path == "export":
                if self.command != "POST" or self.headers.get("Origin") != "http://" + host:
                    return self.send_error(403)
                value = json.loads(self.rfile.read(length))
                name = value["name"]
                text = safe_export(name, value["text"])
                return self.send(200, MIME[Path(name).suffix.lower()], text.encode(), strict)
            if path == "state" and p.storage and p.bridge:
                if self.headers.get("Origin") != "null" or self.command not in ("GET", "POST"):
                    return self.send_error(403)
                if self.command == "GET":
                    values, version = p.storage.read("storage")
                    result = {"values": values, "version": version}
                else:
                    value = json.loads(self.rfile.read(length))
                    version = p.storage.save("storage", value["values"], value["version"])
                    result = {"version": version}
                return self.send(200, "application/json", json.dumps(result, ensure_ascii=False).encode(), strict)
            if not path.startswith("app/"):
                return self.send_error(404)
            route = path[4:]
            location = None
            if p.guest:
                if self.command == "OPTIONS":
                    return self.send(204, "text/plain", b"", strict)
                if self.command != "GET" and self.headers.get("Origin") not in (None, "null", "http://" + host):
                    return self.send_error(403)
                mount = prefix + "app"
                payload = p.request({
                    "mount": mount,
                    "path": "/" + route + ("?" + parsed.query if parsed.query else ""),
                    "method": self.command,
                    "body": base64.b64encode(self.rfile.read(length)).decode(),
                    "type": self.headers.get("Content-Type", "application/octet-stream"),
                })
                mime = payload["mime"] if payload["mime"] in MIME.values() else "text/plain"
                if payload["mime"] == "text/javascript":
                    mime = "application/javascript"
                body = base64.b64decode(payload["body"], validate=True)
                code = int(payload["status"])
                if not 200 <= code <= 599 or len(body) > MAX_RESPONSE:
                    raise ValueError("Réponse Flask invalide.")
                if code in (301,302,303,307,308):
                    location = payload.get("location") or ""
                    target = urlsplit(location)
                    if (target.scheme or target.netloc or not target.path.startswith(mount + "/")
                            or any(c in location for c in ("\r","\n","\\"))
                            or ".." in unquote(target.path).split("/")):
                        raise ValueError("Redirection hors du projet refusée.")
            else:
                if self.command != "GET":
                    return self.send_error(405)
                name = route or p.entry
                if name not in p.files or Path(name).suffix not in MIME:
                    return self.send_error(404)
                body = p.files[name].encode()
                mime = MIME[Path(name).suffix]
                code = 200
            if p.bridge and mime == "text/html" and p.storage:
                bridge = BRIDGE.replace("STATE_URL", prefix + "state").replace("FLASK_MOUNT", prefix+"app" if p.guest else "")
                html = body.decode("utf-8")
                head = re.search(r"<head(?:\s[^>]*)?>", html, re.I) or re.match(r"\s*<!doctype[^>]*>", html, re.I)
                offset = head.end() if head else 0
                body = (html[:offset] + "<script>" + bridge + "</script>" + html[offset:]).encode()
            p.logs.append(f"{self.command} · HTTP {code}")
            self.send(code, mime + "; charset=utf-8", body, policy, location=location)
        except (BrokenPipeError, ConnectionResetError):
            pass
        except (ValueError, KeyError, TypeError, csv.Error, RecursionError):
            p.logs.append(f"{self.command} · Requête ou réponse refusée")
            self.send(400, "text/plain", b"Requete ou reponse invalide.", strict)
        except OSError:
            self.send_error(503, "Serveur indisponible")

    do_GET = serve
    do_POST = serve
    do_OPTIONS = serve
    do_PUT = serve
    do_PATCH = serve
    do_DELETE = serve


class WebProjects:
    def __init__(self, service):
        self.service = service
        self.cache = service.data / "studio-packs" / "flask-v1"
        self.lock = threading.RLock()
        self.prepare_lock = threading.Lock()
        self.current = None
        self.owner = None
        self.operation = None
        self.logs = deque(maxlen=80)
        self.starting = None

    def status(self, key):
        with self.lock:
            owned = self.owner == key
            return {
                "pack": pack_status(self.cache),
                "url": self.current.url if owned and self.current else None,
                "logs": list(self.logs) if owned else [],
                "issues": list(self.current.browser_faults) if owned and self.current else [],
                "starting": self.starting == key,
            }

    def prepare(self, key, revision, confirmed):
        state = self.service.studio.state(key)
        self.service.studio.require_revision(state, revision)
        if confirmed is not True or state["access"] == "read":
            raise ValueError("Confirmez le téléchargement depuis un projet autorisé.")
        if not self.prepare_lock.acquire(blocking=False):
            raise ValueError("Un téléchargement du pack est déjà en cours.")
        try:
            prepare(self.cache, self.service.closing)
        finally:
            self.prepare_lock.release()
        return self.status(key)

    def start(self, key, revision, entry, confirmed):
        if confirmed is not True:
            raise ValueError("Confirmez le lancement du serveur local.")
        entry = file_path(entry)
        with self.lock:
            if self.current or self.starting is not None:
                raise ValueError("Un serveur Studio est déjà en cours.")
            state = self.service.studio.state(key)
            self.service.studio.require_revision(state, revision)
            if (
                state["access"] == "read"
                or entry not in state["files"]
                or not entry.endswith((".py", ".html"))
            ):
                raise ValueError(
                    "Choisissez une application HTML ou Flask dans un projet autorisé."
                )
            self.starting = key
            self.owner = key
            self.logs.clear()
        record = None
        preview = None
        try:
            # The command record and the reviewer both see precisely the captured revision.
            command = "serve " + json.dumps(entry, ensure_ascii=False)
            record = self.service.studio.terminal(key, revision, command)
            review = self.service.verify_command(state, command, record)
            if review:
                self.service.studio.command_review(key, record["id"], review)
                if review["verdict"] != "accept":
                    raise ValueError("Lancement suspendu par le vérificateur : " + review["reason"])
            with self.lock:
                if self.starting != key or self.service.closing.is_set():
                    raise ValueError("Lancement révoqué.")
                self.service.studio.require_revision(self.service.studio.state(key), revision)
            if entry.endswith(".html"):
                from .studio_assets import missing_assets
                missing = missing_assets(record["files"], entry)
                if missing:
                    raise ValueError("Fichiers référencés absents : " + ", ".join(missing))
            storage = PreviewState(self.service.studio, key, revision, entry)
            preview = Preview(record["files"], entry, self.cache, self.logs, storage)
            with self.lock:
                if self.starting != key or self.service.closing.is_set():
                    raise ValueError("Lancement révoqué.")
                self.service.studio.require_revision(self.service.studio.state(key), revision)
                self.current, self.operation = preview, record["id"]
                preview = None
                self.logs.append("Serveur prêt · " + entry)
            return self.status(key)
        except Exception as exc:
            self.logs.append(str(exc)[-400:])
            if record:
                self.service.studio.terminal_result(
                    key, record["id"], "Erreur", "\n".join(self.logs)[-4000:]
                )
            raise
        finally:
            if preview:
                preview.close()
            with self.lock:
                self.starting = None

    def open(self, key):
        with self.lock:
            if self.owner != key or not self.current:
                raise ValueError("Serveur arrêté.")
            if not webbrowser.open(self.current.url):
                raise ValueError("Ouverture du navigateur indisponible.")
            return {"ok": True}

    def stop(self, key=None):
        with self.lock:
            if key is not None and key != self.owner:
                return
            if self.starting:
                self.starting = False
            if self.current:
                preview, self.current = self.current, None
                preview.close()
                self.logs.append("Serveur arrêté.")
                self.service.studio.terminal_result(
                    self.owner, self.operation, "Arrêté", "\n".join(self.logs)[-4000:]
                )
