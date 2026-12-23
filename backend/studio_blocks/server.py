"""Loopback-only reservation service. No network or cloud database required."""

from datetime import date
import json
from pathlib import Path
import secrets
import sqlite3

from flask import Flask, abort, redirect, render_template, request, url_for

from services import Agenda

BASE = Path(__file__).resolve().parent
config = json.loads((BASE / "settings.json").read_text(encoding="utf-8"))
agenda = Agenda(BASE / "agenda.sqlite3", config["resources"])
app = Flask(__name__, template_folder=str(BASE / "templates"), static_folder=str(BASE / "static"))
app.config["MAX_CONTENT_LENGTH"] = 16384
token = secrets.token_hex(24)
notices = {"created": "Réservation enregistrée.", "updated": "Réservation modifiée.",
           "removed": "Réservation annulée."}


@app.before_request
def guard():
    if request.host.partition(":")[0] not in {"127.0.0.1", "localhost"}:
        abort(403)
    if request.method == "POST" and not secrets.compare_digest(
        request.form.get("token", "").encode(), token.encode()
    ):
        abort(403)


@app.after_request
def headers(response):
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Content-Security-Policy"] = (
        "default-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"
    )
    return response


def page(error="", editing=None, values=None, status=200):
    day = request.args.get("day", "")
    resource = request.args.get("resource", "")
    try:
        rows = agenda.list(day, resource)
    except ValueError as exc:
        day = resource = ""
        rows, error, status = agenda.list(), str(exc), 400
    return render_template(
        "index.html", settings=config, rooms=agenda.resources(), items=rows, token=token,
        day=day, resource=resource, today=date.today().isoformat(),
        message=notices.get(request.args.get("message"), ""), error=error,
        editing=editing, form=values if values is not None else (editing or {
            "day": request.args.get("next_day",day), "resource_id": request.args.get("next_resource",resource)
        }),
    ), status


@app.get("/")
def index():
    return page()


@app.get("/edit/<int:key>")
def edit(key):
    try:
        return page(editing=agenda.read(key))
    except ValueError as exc:
        return page(str(exc), status=404)


@app.post("/save")
def save():
    form = request.form
    try:
        key = form.get("reservation") or None
        agenda.save(form.get("resource"), form.get("day"), form.get("begins"), form.get("ends"),
                    form.get("label"), key)
        return redirect(url_for("index", message="updated" if key else "created",
                                next_day=form.get("day"), next_resource=form.get("resource")), code=303)
    except ValueError as exc:
        values = {**form, "resource_id": form.get("resource")}
        return page(str(exc), editing={"id":key} if key else None, values=values, status=422)


@app.post("/cancel/<int:key>")
def cancel(key):
    try:
        agenda.cancel(key)
        return redirect(url_for("index", message="removed"), code=303)
    except ValueError as exc:
        return page(str(exc), status=404)


@app.errorhandler(sqlite3.Error)
def database_error(_error):
    return "Les données sont momentanément indisponibles. Réessayez sans fermer la page.", 503


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=False, use_reloader=False)
