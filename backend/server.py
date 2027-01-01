"""Loopback-only HTTP transport. The renderer never receives engine credentials."""

from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import mimetypes
from pathlib import Path
import secrets
import threading
from urllib.parse import parse_qs, urlparse

from .downloads import Cancelled
from .localization import localize_event, localize_reply


class LocalServer(ThreadingHTTPServer):
    daemon_threads = True

    def __init__(self, address, service, static, allow_dev=False):
        self.service = service
        self.static = Path(static).resolve()
        self.session = secrets.token_urlsafe(32)
        self.allow_dev = allow_dev
        super().__init__(address, Handler)


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *_):
        pass

    def valid_host(self):
        return self.headers.get("Host") == f"127.0.0.1:{self.server.server_port}"

    def authenticated(self):
        if not self.valid_host():
            return False
        if self.headers.get("X-Noma-Client") != "1":
            return False
        origin = self.headers.get("Origin")
        allowed = {f"http://127.0.0.1:{self.server.server_port}"}
        if self.server.allow_dev:
            allowed |= {"http://127.0.0.1:4173", "http://localhost:4173"}
        if origin and origin not in allowed:
            return False
        cookies = dict(
            part.strip().split("=", 1)
            for part in self.headers.get("Cookie", "").split(";")
            if "=" in part
        )
        return secrets.compare_digest(cookies.get("noma_session", ""), self.server.session)

    def headers_common(self):
        worker = urlparse(self.path).path.startswith(("/assets/studioWorker-", "/assets/studioBuildWorker-"))
        script_policy = "'self' 'wasm-unsafe-eval'" if worker else "'self'"
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Cache-Control", "no-store")
        self.send_header(
            "Content-Security-Policy",
            f"default-src 'self'; script-src {script_policy}; worker-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; font-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
        )

    def reply(self, body, code=200):
        language = getattr(self.server.service, "language", None)
        if language and language.active == "en":
            body = localize_reply(urlparse(self.path).path, body, code)
        encoded = json.dumps(body, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(encoded)))
        self.headers_common()
        self.end_headers()
        self.wfile.write(encoded)

    def do_GET(self):
        if not self.valid_host():
            return self.reply({"error": "Hôte refusé."}, 403)
        route = urlparse(self.path).path
        if route.startswith("/api/"):
            if not self.authenticated():
                return self.reply({"error": "Session locale invalide. Rechargez la page."}, 403)
            if route == "/api/status":
                if parse_qs(urlparse(self.path).query).get("brief") == ["1"]:
                    return self.reply(self.server.service.status(brief=True))
                return self.reply(self.server.service.status())
            if route == "/api/image-generator":
                return self.reply(self.server.service.images.status())
            if route == "/api/image-result":
                query = parse_qs(urlparse(self.path).query)
                try:
                    value = self.server.service.images.image(query.get("id", [""])[0])
                except (ValueError, OSError):
                    return self.reply({"error":"Image locale introuvable."}, 404)
                return self.reply(value)
            if route == "/api/calibration-plan":
                from .calibration import preview
                return self.reply(preview(self.server.service))
            if route == "/api/studio":
                studio = self.server.service.studio
                return self.reply({"projects": studio.list(), "recent": studio.recent(), "extensions": studio.extensions()})
            if route == "/api/document-draft":
                return self.reply({"draft": self.server.service.store.get("document_draft")})
            if route == "/api/resources":
                query = parse_qs(urlparse(self.path).query)
                try:
                    seconds = max(60, min(3600, int(query.get("seconds", [300])[0])))
                except ValueError:
                    return self.reply({"error": "Période invalide."}, 400)
                metric = query.get("metric", ["cpu_percent"])[0][:128]
                return self.reply(self.server.service.monitor.snapshot(seconds, metric))
            if route == "/api/benchmark-export":
                return self.reply(self.server.service.export_benchmarks())
            if route.startswith("/api/benchmark-record/"):
                key = route.rsplit("/", 1)[-1]
                service = self.server.service
                row = service.store.benchmark(key,service.hardware["fingerprint"])
                if row is None:
                    return self.reply({"error": "Essai introuvable."}, 404)
                return self.reply(
                    {k: v for k, v in row.items() if k not in ("hardware", "fingerprint")}
                )
            if route == "/api/diagnostics" or route.startswith("/api/diagnostics/"):
                service = self.server.service
                if route == "/api/diagnostics":
                    rows = service.store.generations()
                else:
                    from .diagnostics import ID

                    key = route.rsplit("/", 1)[-1]
                    if not ID.fullmatch(key):
                        return self.reply({"error": "Identifiant invalide."}, 400)
                    record = service.store.generation(key)
                    if record is None:
                        return self.reply({"error": "Diagnostic introuvable."}, 404)
                    rows = [record]
                for row in rows:
                    row["available"] = (
                        service.data / "diagnostics" / (row["id"] + ".jsonl.gz")
                    ).is_file()
                return self.reply({"generations": rows})
            if route.startswith("/api/generation-log/"):
                from .diagnostics import ID

                key = route.rsplit("/", 1)[-1]
                if not ID.fullmatch(key):
                    return self.reply({"error": "Identifiant invalide."}, 400)
                path = self.server.service.data / "diagnostics" / (key + ".jsonl.gz")
                if not path.is_file():
                    return self.reply({"error": "Journal absent ou expiré."}, 404)
                self.send_response(200)
                self.send_header("Content-Type", "application/gzip")
                self.send_header("Content-Length", str(path.stat().st_size))
                self.send_header(
                    "Content-Disposition", f'attachment; filename="noma-generation-{key}.jsonl.gz"'
                )
                self.headers_common()
                self.end_headers()
                with path.open("rb") as stream:
                    while block := stream.read(1024 * 1024):
                        self.wfile.write(block)
                return
            if route.startswith("/api/chats/"):
                chat = self.server.service.store.chat(route.rsplit("/", 1)[1])
                return self.reply(
                    chat or {"error": "Discussion introuvable."}, 200 if chat else 404
                )
            return self.reply({"error": "Route inconnue."}, 404)
        path = (
            self.server.static / ("index.html" if route == "/" else route.lstrip("/"))
        ).resolve()
        if not path.is_relative_to(self.server.static) or not path.is_file():
            return self.reply({"error": "Fichier introuvable."}, 404)
        content = path.read_bytes()
        if path == self.server.static / "index.html":
            language = getattr(self.server.service, "language", None)
            if language:
                # Expose only whitelisted locale codes. No inline script or CSP exception.
                choice = language.choice
                active = language.system if choice == "system" else choice
                prefix = (
                    f'<html lang="{active}" data-ui-language="{choice}" '
                    f'data-system-language="{language.system}"'
                ).encode("ascii")
                for tag in (b'<html lang="fr"', b'<html lang="en"'):
                    if tag in content:
                        content = content.replace(tag, prefix, 1)
                        break
        self.send_response(200)
        # Windows registry associations can report JavaScript modules as text/plain.
        content_type = (
            "text/javascript"
            if path.suffix.lower() in {".js", ".mjs"}
            else mimetypes.guess_type(str(path))[0] or "application/octet-stream"
        )
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(content)))
        if route == "/":
            self.send_header(
                "Set-Cookie",
                f"noma_session={self.server.session}; HttpOnly; SameSite=Strict; Path=/",
            )
        self.headers_common()
        self.end_headers()
        self.wfile.write(content)

    def do_POST(self):
        if not self.authenticated():
            return self.reply({"error": "Session locale invalide. Rechargez la page."}, 403)
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 <= length <= 12 * 1024**2:
                return self.reply({"error": "Requête trop volumineuse."}, 413)
            data = json.loads(self.rfile.read(length) or b"{}")
            if not isinstance(data, dict):
                raise ValueError("Requête invalide.")
            route = urlparse(self.path).path
            service = self.server.service
            if route == "/api/language":
                if set(data) != {"language"}:
                    raise ValueError("Langue d’interface invalide.")
                return self.reply(service.language.save(data["language"]))
            if route == "/api/disk-usage":
                from .space import manage
                return self.reply(manage(service, data))
            if route == "/api/open-hardware-reports":
                import os
                directory = service.data / "hardware-reports"
                directory.mkdir(exist_ok=True)
                os.startfile(str(directory))
                return self.reply({"ok": True})
            if route == "/api/document-draft":
                title, body = data.get("title"), data.get("text")
                if not isinstance(title, str) or not 1 <= len(title.strip()) <= 100:
                    raise ValueError("Donnez un titre au brouillon.")
                if not isinstance(body, str) or not body.strip() or len(body) > 100_000:
                    raise ValueError("Le brouillon doit contenir au plus 100 000 caractères.")
                style = data.get("style", {})
                if not isinstance(style, dict):
                    raise ValueError("Mise en forme invalide.")
                font = style.get("font", "default")
                size = style.get("size", 11)
                align = style.get("align", "left")
                if (font not in ("default", "sans", "serif", "mono")
                        or type(size) is not int or not 9 <= size <= 24
                        or align not in ("left", "center", "right", "justify")):
                    raise ValueError("Mise en forme invalide.")
                service.store.set("document_draft", {
                    "title": title.strip(), "text": body,
                    "style": {"font": font, "size": size, "align": align},
                })
                return self.reply({"ok": True})
            if route == "/api/studio":
                action = data.get("action")
                if action == "progress":
                    return self.reply({"activity": service.studio_activity.snapshot(data["id"])})
                if action == "stop-task":
                    return self.reply({"stopping": service.studio_activity.cancel(data["id"], data.get("run"))})
                if action == "discard-draft":
                    if service.studio_activity.snapshot(data["id"]):
                        raise ValueError("Arrêtez la tâche en cours avant d’écarter ce brouillon.")
                    return self.reply(service.studio.discard_draft(data["id"], data.get("revision"), data.get("draft_id")))
                if action == "web-status":
                    return self.reply(service.web_projects.status(data["id"]))
                if action == "web-pack":
                    return self.reply(service.web_projects.prepare(data["id"],data.get("revision"),data.get("confirmed")))
                if action == "web-start":
                    return self.reply(service.web_projects.start(data["id"],data.get("revision"),data.get("entry"),data.get("confirmed")))
                if action == "web-open":
                    return self.reply(service.web_projects.open(data["id"]))
                if action == "web-stop":
                    service.web_projects.stop(data["id"])
                    return self.reply(service.web_projects.status(data["id"]))
                if action == "create":
                    return self.reply(service.studio.create(data.get("title"), data.get("unfiled") is True))
                if action == "organize":
                    return self.reply(service.studio.organize(data["id"], data.get("revision"), data.get("title")))
                if action == "open":
                    return self.reply(service.studio.state(data["id"]))
                if action == "thread":
                    return self.reply(service.studio.thread(data["id"], data.get("thread_id")))
                if action == "propose":
                    return self.reply(service.studio_proposal(data))
                if action == "review":
                    return self.reply(service.studio_review(data))
                if action == "task-checkpoint":
                    return self.reply(service.studio.task_checkpoint(data["id"], data.get("revision"), data.get("checkpoint")))
                if action == "permissions":
                    with service.python_terminal.lock:
                        state = service.studio.permissions(data["id"], data.get("revision"), data.get("level"))
                        service.studio_activity.cancel(data["id"], None, revoke=True)
                        service.python_terminal.stop(data["id"])
                        service.web_projects.stop(data["id"])
                    return self.reply(state)
                if action == "terminal":
                    if str(data.get("command","")).strip().split(" ",1)[0]=="serve":
                        raise ValueError("Lancez le serveur depuis la rubrique Aperçu du terminal.")
                    key = data["id"]
                    revision = data.get("revision")
                    state = service.studio.state(key)
                    result = service.studio.terminal(key, revision, data.get("command"), data.get("proposal_id"))
                    try:
                        review = service.verify_command(state, data.get("command"), result)
                        if review:
                            service.studio.command_review(key,result["id"],review)
                            if review["verdict"] != "accept":
                                raise ValueError("Commande suspendue par le vérificateur : " + review["reason"])
                    except Exception:
                        service.studio.terminal_result(key, result["id"], "Erreur")
                        raise
                    with service.python_terminal.lock:
                        current = service.studio.state(key)
                        if current["revision"] != revision or (data.get("proposal_id") and
                               (current.get("proposal") or {}).get("id") != data["proposal_id"]):
                            service.studio.terminal_result(key,result["id"],"Arrêté")
                            raise ValueError("Le projet ou la proposition a changé pendant la vérification.")
                        if "python_argv" in result or "flask_tests" in result:
                            token = result["id"]

                            def finish_run(outcome,output):
                                service.studio.terminal_result(key,token,outcome,output)

                            try:
                                if "flask_tests" in result:
                                    service.python_terminal.start_flask_tests(
                                        key,token,service.web_projects.cache,result["files"],result["entries"],finish_run)
                                else:
                                    service.python_terminal.start(key,token,result["files"],result["python_argv"],finish_run)
                            except Exception:
                                service.studio.terminal_result(key,token,"Erreur")
                                raise
                            result = {"id":token, "native_guest":True}
                    return self.reply(result)
                if action == "terminal-poll":
                    return self.reply(service.python_terminal.poll(data["id"],data.get("operation")))
                if action == "terminal-stop":
                    service.python_terminal.stop(data["id"],data["operation"])
                    return self.reply({"ok":True})
                if action == "terminal-result":
                    service.studio.terminal_result(data["id"], data.get("operation"), data.get("outcome"), data.get("output", ""), from_client=True)
                    return self.reply({"ok": True})
                if action == "install-package":
                    from .studio_packages import wheel_sources
                    if data.get("confirmed") is not True:
                        raise ValueError("Confirmez l’import de cette dépendance dans le projet.")
                    changes, digest = wheel_sources(data.get("wheel"))
                    state = service.studio.save(data["id"],data.get("revision"),"import",changes)
                    return self.reply({**state,"package_sha256":digest})
                if action == "install-extension":
                    return self.reply({"extensions": service.studio.install_extension(data.get("manifest"))})
                if action == "remove-extension":
                    return self.reply({"extensions": service.studio.remove_extension(data.get("extension"))})
                if action in ("apply", "dismiss", "edit", "import", "restore", "undo", "delete"):
                    return self.reply(service.studio.save(
                        data["id"], data.get("revision"), action, data.get("changes"), data.get("proposal_id"),
                        paths=data.get("paths"), checkpoint=data.get("checkpoint"),
                    ))
                if action in ("export", "git-bundle"):
                    archive = service.studio.git_bundle(data["id"]) if action == "git-bundle" else service.studio.archive(data["id"])
                    self.send_response(200)
                    self.send_header("Content-Type", "application/octet-stream" if action == "git-bundle" else "application/zip")
                    self.send_header("Content-Length", str(len(archive)))
                    self.send_header("Content-Disposition", 'attachment; filename="noma-studio.bundle"' if action == "git-bundle" else 'attachment; filename="noma-studio.zip"')
                    self.headers_common()
                    self.end_headers()
                    self.wfile.write(archive)
                    return
                raise ValueError("Action Studio inconnue.")
            if route == "/api/diagnostics-settings":
                enabled, days = data.get("enabled"), data.get("days")
                if type(enabled) is not bool or type(days) is not int or not 1 <= days <= 365:
                    raise ValueError(
                        "Choisissez une activation et une conservation de 1 à 365 jours."
                    )
                service.store.set("diagnostics", {"enabled": enabled, "days": days})
                return self.reply({"ok": True})
            if route == "/api/model-choice":
                service.choose_model(data)
                return self.reply({"ok": True})
            if route == "/api/benchmark":
                service.compare_models(data)
                return self.reply({"ok": True})
            if route == "/api/thermal-limits":
                service.configure_thermal(data)
                return self.reply({"ok": True})
            if route == "/api/generation":
                if (
                    type(data.get("paused")) is not bool
                    or not service.engine.generation["active"]
                    or service.job["active"]
                ):
                    raise ValueError("Aucune réponse à mettre en pause.")
                if data["paused"]:
                    service.engine.manual_pause.set()
                else:
                    service.engine.manual_pause.clear()
                return self.reply({"ok": True})
            if route == "/api/preferences":
                from .preferences import merge_preferences, sanitize_profile

                preferences = merge_preferences(
                    service.store.get("preferences", {}), data.get("preferences", {})
                )
                # Validate both parts before writing either one. An appearance-only save
                # must never erase the optional profile.
                profile = sanitize_profile(data["profile"]) if "profile" in data else None
                service.store.set("preferences", preferences)
                if "motion" in data.get("preferences", {}):
                    (service.data/"startup-motion.txt").write_text(preferences["motion"],encoding="ascii")
                if data.get("preferences",{}).get("preload") is False:
                    service.preload_cancel.set()
                if profile is not None:
                    service.store.set("user_profile", profile)
                    service.engine.user_profile = profile
                return self.reply({"ok": True})
            if route == "/api/setup":
                service.install(lighter=bool(data.get("lighter")), depth=data.get("depth", "quick"))
                return self.reply({"ok": True})
            if route == "/api/image-generator":
                return self.reply(service.images.start(data))
            if route == "/api/vision":
                if data.get("remove") is True:
                    service.remove_vision()
                else:
                    service.prepare_vision()
                return self.reply({"ok": True})
            if route == "/api/usage":
                from .routing import USAGES

                if data.get("usage") not in USAGES:
                    raise ValueError("Usage inconnu.")
                if service.job["active"]:
                    raise ValueError("Attendez la fin de la préparation.")
                service.usage = data["usage"]
                service.store.set("usage", service.usage)
                return self.reply({"ok": True})
            if route == "/api/resource-mode":
                mode = data.get("mode")
                if mode not in ("assistant","balanced","power"):
                    raise ValueError("Politique de ressources invalide.")
                service.store.set("resource_mode",mode)
                service.engine.resource_mode = mode
                return self.reply({"ok": True})
            if route == "/api/developer":
                if data.get("reveal") is True:
                    return self.reply({"key": service.developer.key})
                if data.get("rotate"):
                    service.developer.rotate()
                elif data.get("enabled"):
                    service.developer.enable(data.get("port", 8787), data.get("scope"))
                else:
                    service.developer.disable()
                return self.reply({"ok": True})
            if route == "/api/cancel":
                service.cancel.set()
                service.engine.cancel.set()
                return self.reply({"ok": True})
            if route == "/api/chats":
                return self.reply(service.store.save_chat(data, language=service.language.active))
            if route == "/api/edit-chat":
                service.store.edit_chat(str(data["id"]), data)
                return self.reply({"ok": True})
            if route == "/api/generate-title":
                return self.reply(
                    service.request_title(str(data["id"]), force=data.get("force") is True)
                )
            if route == "/api/folders":
                if data.get("id"):
                    service.store.edit_folder(
                        data["id"], data.get("name"), bool(data.get("delete"))
                    )
                    return self.reply({"ok": True})
                return self.reply({"id": service.store.create_folder(data.get("name"))})
            if route == "/api/organize":
                return self.reply(service.propose_organization())
            if route == "/api/apply-organization":
                return self.reply({"count": service.store.apply_organization(data.get("groups"))})
            if route == "/api/undo-organization":
                service.store.undo_organization()
                return self.reply({"ok": True})
            if route == "/api/delete-chat":
                service.store.delete_chat(str(data["id"]))
                return self.reply({"ok": True})
            if route == "/api/unload":
                if not service.engine.lock.acquire(blocking=False):
                    raise ValueError("Attendez la fin de l’opération en cours.")
                try:
                    service.engine.stop()
                finally:
                    service.engine.lock.release()
                return self.reply({"ok": True})
            if route == "/api/quit":
                self.reply({"ok": True})
                threading.Thread(target=self.server.shutdown, daemon=True).start()
                return
            if route == "/api/chat":
                self.send_response(200)
                self.send_header("Content-Type", "text/event-stream; charset=utf-8")
                self.send_header("Connection", "close")
                self.headers_common()
                self.end_headers()
                self.close_connection = True

                def emit(event, payload):
                    if event not in ("token", "revision") and service.language.active == "en":
                        payload = localize_event(event, payload)
                    self.wfile.write(
                        f"event: {event}\ndata: {json.dumps(payload, ensure_ascii=False)}\n\n".encode()
                    )
                    self.wfile.flush()

                try:
                    service.chat(data, emit)
                except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
                    service.engine.cancel.set()
                except Exception as exc:
                    try:
                        emit("error", {"message": str(exc)})
                    except OSError:
                        pass
                return
            self.reply({"error": "Route inconnue."}, 404)
        except (Cancelled, ValueError, KeyError, TypeError) as exc:
            self.reply({"error": str(exc)}, 400)
        except Exception:
            __import__("logging").getLogger(__name__).exception("API error")
            self.reply(
                {"error": "L’opération a échoué. Consultez noma.log dans le dossier de données."},
                500,
            )
