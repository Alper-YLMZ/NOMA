"""Opt-in LAN API exposing inference only, never installation or local files."""

from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import ipaddress
import json
import secrets
import socket
import threading
import time
import uuid

from .engine import MODES, EngineBusy
from .ui_messages import ENGLISH


ALIASES = {"noma": "auto", "noma-auto": "auto", **{f"noma-{key}": key for key in MODES}}


class InferenceServer(ThreadingHTTPServer):
    """Bound idle clients independently of the single inference slot."""

    daemon_threads = True

    def __init__(self, address, api):
        self.api = api
        self.slots = threading.BoundedSemaphore(16)
        super().__init__(address, DeveloperHandler)

    def process_request(self, request, address):
        if not self.slots.acquire(blocking=False):
            self.shutdown_request(request)
            return
        try:
            request.settimeout(30)
            super().process_request(request, address)
        except BaseException:
            self.slots.release()
            raise

    def process_request_thread(self, request, address):
        try:
            super().process_request_thread(request, address)
        finally:
            self.slots.release()


class DeveloperAPI:
    def __init__(self, service):
        self.service = service
        self.server = None
        self.key = service.store.get("developer_key") or "noma_" + secrets.token_urlsafe(32)
        service.store.set("developer_key", self.key)
        self.port = service.store.get("developer_port", 8787)
        self.error = None
        was_enabled = service.store.get("developer_enabled", False)
        self.scope = service.store.get("developer_scope", "loopback")
        if self.scope not in ("loopback", "lan"):
            self.scope = "loopback"
        if was_enabled:
            try:
                self.enable(self.port, self.scope)
            except OSError as exc:
                self.error = str(exc)

    def status(self):
        addresses = ["127.0.0.1"]
        try:
            addresses += [
                x
                for x in (socket.gethostbyname_ex(socket.gethostname())[2] if self.scope == "lan" else ())
                if ipaddress.ip_address(x).is_private and not x.startswith("127.")
            ]
        except OSError:
            pass
        return dict(
            enabled=self.server is not None,
            scope=self.scope,
            port=self.port,
            urls=[f"http://{address}:{self.port}/v1" for address in dict.fromkeys(addresses)],
            error=self.error,
        )

    def enable(self, port, scope=None):
        scope = self.scope if scope is None else scope
        if scope not in ("loopback", "lan"):
            raise ValueError("Portée de l’API inconnue.")
        if not isinstance(port, int) or not 1024 <= port <= 65535:
            raise ValueError("Choisissez un port compris entre 1024 et 65535.")
        self.disable()
        address = "127.0.0.1" if scope == "loopback" else "0.0.0.0"
        server = InferenceServer((address, port), self)
        self.port = port
        self.scope = scope
        self.service.store.set("developer_scope", scope)
        self.server = server
        self.error = None
        self.service.store.set("developer_port", port)
        self.service.store.set("developer_enabled", True)
        threading.Thread(target=server.serve_forever, daemon=True).start()

    def disable(self):
        if self.server:
            self.server.shutdown()
            self.server.server_close()
            self.server = None
        self.service.store.set("developer_enabled", False)

    def rotate(self):
        self.key = "noma_" + secrets.token_urlsafe(32)
        self.service.store.set("developer_key", self.key)


class DeveloperHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *_):
        pass

    def reply(self, body, code=200):
        encoded = json.dumps(body, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(encoded)))
        self.send_header("Connection", "close")
        self.close_connection = True
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        self.wfile.write(encoded)

    def error_text(self, message):
        language = getattr(self.server.api.service, "language", None)
        if language and language.active == "en":
            return ENGLISH.get(message, message)
        return message

    def error(self, message, code=400):
        message = self.error_text(message)
        self.reply({"error": {"message": message, "type": "noma_error", "code": code}}, code)

    def authorized(self):
        address = ipaddress.ip_address(self.client_address[0])
        if self.server.api.server is not self.server:
            self.error("Service désactivé.", 503)
            return False
        if not (address.is_private or address.is_loopback) or "Origin" in self.headers:
            self.error("Seuls les clients locaux sans origine navigateur sont acceptés.", 403)
            return False
        values = self.headers.get_all("Authorization", [])
        if (len(values) != 1 or not values[0].isascii() or not secrets.compare_digest(
                values[0], "Bearer " + self.server.api.key)):
            self.error("Clé API absente ou invalide.", 401)
            return False
        return True

    def do_GET(self):
        if not self.authorized():
            return
        if self.path != "/v1/models":
            return self.error("Route inconnue.", 404)
        self.reply(
            {
                "object": "list",
                "data": [
                    dict(id=alias, object="model", created=0, owned_by="noma-local")
                    for alias in ALIASES
                ],
            }
        )

    def do_POST(self):
        if not self.authorized():
            return
        if self.path != "/v1/chat/completions":
            return self.error("Route inconnue.", 404)
        streaming = False
        started = False
        request_id = "chatcmpl-" + uuid.uuid4().hex
        created = int(time.time())
        text = ""
        metrics = {}
        model_alias = "noma"

        def chunk(delta, finish=None):
            nonlocal started
            if not started:
                self.send_response(200)
                self.send_header("Content-Type", "text/event-stream; charset=utf-8")
                self.send_header("Cache-Control", "no-store")
                self.send_header("Connection", "close")
                self.end_headers()
                self.close_connection = True
                started = True
            payload = dict(
                id=request_id,
                object="chat.completion.chunk",
                created=created,
                model=model_alias,
                choices=[dict(index=0, delta=delta, finish_reason=finish)],
            )
            self.wfile.write(("data: " + json.dumps(payload, ensure_ascii=False) + "\n\n").encode())
            self.wfile.flush()

        try:
            sizes = self.headers.get_all("Content-Length", [])
            if "Transfer-Encoding" in self.headers or len(sizes) != 1 or not sizes[0].isdecimal():
                return self.error("Une longueur de contenu unique est requise.", 400)
            length = int(sizes[0])
            if not 0 < length <= 2 * 1024**2:
                return self.error("Corps de requête manquant ou trop volumineux.", 413)
            data = json.loads(self.rfile.read(length))
            if not isinstance(data, dict):
                raise ValueError("Requête JSON invalide.")
            model_alias = data.get("model", "noma")
            if not isinstance(model_alias, str) or model_alias not in ALIASES:
                raise ValueError(
                    "Modèle inconnu. Utilisez noma ou les alias noma-instant, noma-comfort, noma-reflect, noma-deep."
                )
            if data.get("tools") or data.get("tool_choice"):
                raise ValueError("Les appels d’outils ne sont pas pris en charge dans cette V1.")
            if type(data.get("stream", False)) is not bool:
                raise ValueError("stream doit être vrai ou faux.")
            if type(data.get("n", 1)) is not int or data.get("n", 1) != 1:
                raise ValueError("Cette V1 génère une seule réponse à la fois.")
            if "max_tokens" in data and (
                type(data["max_tokens"]) is not int or data["max_tokens"] < 1
            ):
                raise ValueError("max_tokens doit être un entier positif.")
            raw_messages = data.get("messages", [])
            if not isinstance(raw_messages, list) or not raw_messages or len(raw_messages) > 400:
                raise ValueError("messages doit contenir de 1 à 400 messages texte.")
            messages = []
            instructions = []
            for item in raw_messages:
                if not isinstance(item, dict) or not isinstance(item.get("content"), str) or item.get("images"):
                    raise ValueError("Seuls les messages texte sont pris en charge.")
                if item.get("role") in ("system", "developer"):
                    instructions.append(item["content"])
                elif item.get("role") in ("user", "assistant"):
                    messages.append({"role": item["role"], "content": item["content"]})
                else:
                    raise ValueError("Rôle de message non pris en charge.")
            if not messages or messages[-1]["role"] != "user":
                raise ValueError("Ajoutez une demande utilisateur à la fin de la conversation.")
            if instructions:
                first_user = next((x for x in messages if x["role"] == "user"), None)
                if first_user:
                    first_user["content"] = (
                        "Consignes de l’application cliente :\n"
                        + "\n".join(instructions)
                        + "\n\n"
                        + first_user["content"]
                    )
            streaming = bool(data.get("stream", False))
            service = self.server.api.service
            preloading = getattr(service, "preload_active", None)
            if service.job["active"] or (service.engine.lock.locked() and not (preloading and preloading.is_set())):
                return self.error(
                    "NOMA travaille déjà. Réessayez après la réponse ou le calibrage en cours.", 429
                )

            def emit(event, payload):
                nonlocal text, metrics
                if event == "token":
                    text += payload["text"]
                    if streaming:
                        chunk({"content": payload["text"]})
                elif event == "done":
                    metrics = payload
                elif event == "status" and streaming and not started:
                    chunk({"role": "assistant"})

            service.chat(
                {
                    "mode": ALIASES[model_alias],
                    "messages": messages,
                    "max_tokens": data.get("max_tokens"),
                },
                emit,
                personalize=False,
            )
            if streaming:
                chunk({}, "length" if metrics.get("finish") == "length" else "stop")
                self.wfile.write(b"data: [DONE]\n\n")
                self.wfile.flush()
            else:
                self.reply(
                    dict(
                        id=request_id,
                        object="chat.completion",
                        created=created,
                        model=model_alias,
                        choices=[
                            dict(
                                index=0,
                                message={"role": "assistant", "content": text},
                                finish_reason=metrics.get("finish") or "stop",
                            )
                        ],
                        usage={
                            "prompt_tokens": metrics.get("prompt_tokens", 0),
                            "completion_tokens": metrics.get("tokens", 0),
                            "total_tokens": metrics.get("prompt_tokens", 0)
                            + metrics.get("tokens", 0),
                        },
                        noma={
                            "mode": ALIASES[model_alias],
                            "seconds": metrics.get("seconds"),
                            "interrupted": metrics.get("interrupted", False),
                            "notice": metrics.get("notice"),
                        },
                    )
                )
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
            # The interrupted stream unwinds inside its own engine lock.
            return
        except EngineBusy as exc:
            self.error(str(exc), 429)
        except Exception as exc:
            # Do not expose host paths, filenames, diagnostic details or rejected input.
            invalid = isinstance(exc, (ValueError, KeyError, TypeError))
            message = str(exc) if isinstance(exc, ValueError) and not isinstance(exc, (UnicodeError,json.JSONDecodeError)) else (
                "Requête JSON invalide." if invalid else "Génération locale indisponible."
            )
            if any(x in message for x in ("\\", ":/", self.server.api.key)) or len(message) > 400:
                message = "Requête refusée." if invalid else "Génération locale indisponible."
            if started:
                try:
                    self.wfile.write(
                        (
                            "data: "
                            + json.dumps({"error": {"message": self.error_text(message)}})
                            + "\n\ndata: [DONE]\n\n"
                        ).encode()
                    )
                    self.wfile.flush()
                except OSError:
                    pass
            else:
                self.error(message, 400 if invalid else 503)
