"""Versioned, declarative Studio recipes. A recipe only supplies model context."""

import re


BUILTINS = (
    {"id": "builtin-review", "name": "Relecture de code", "mode": "plan",
     "description": "Prioriser les défauts concrets et les cas limites.",
     "instructions": "Relève les défauts vérifiables. Pour chacun, indique le fichier, le risque et le test qui le démontrerait."},
    {"id": "builtin-tests", "name": "Tests ciblés", "mode": "edit",
     "description": "Proposer des tests de régression dans la copie de travail.",
     "instructions": "Ajoute des tests ciblés avec les conventions du projet. Couvre les cas limites pertinents. N’ajoute pas de dépendance sans nécessité."},
    {"id": "builtin-docs", "name": "Documentation", "mode": "edit",
     "description": "Expliquer le fonctionnement et ajouter un exemple d’usage.",
     "instructions": "Documente l’usage vérifiable du code fourni. Donne un exemple minimal et note les limites observées."},
)


def parse_manifest(manifest):
    fields = {"schema_version", "id", "name", "description", "instructions", "mode"}
    if (
        not isinstance(manifest, dict)
        or set(manifest) != fields
        or type(manifest["schema_version"]) is not int
        or manifest["schema_version"] != 1
    ):
        raise ValueError("Le manifeste doit suivre le format NOMA Studio version 1.")
    extension = {}
    for field, limit in (("id", 48), ("name", 64), ("description", 180), ("instructions", 1800)):
        text = manifest[field]
        if not isinstance(text, str) or not 1 <= len(text.strip()) <= limit or "\0" in text:
            raise ValueError(f"Champ invalide dans le manifeste : {field}.")
        extension[field] = text.strip()
    if not re.fullmatch(r"[a-z][a-z0-9-]{1,47}", extension["id"]) or extension["id"].startswith("builtin-"):
        raise ValueError("Choisissez un identifiant unique en lettres minuscules, chiffres et tirets.")
    if manifest["mode"] not in ("plan", "edit"):
        raise ValueError("Le mode du manifeste doit être « plan » ou « edit ».")
    return {**extension, "schema_version": 1, "mode": manifest["mode"]}
