"""Validated commands for Studio's in-memory workspace. No host command interpreter."""

import ast
from pathlib import PurePosixPath
import re
import shlex

from .studio import file_path, file_text, static_check


def project_map(files):
    rows = []
    for path, source in sorted(files.items()):
        symbols, imports = [], []
        if path.endswith(".py"):
            try:
                body = ast.parse(source).body
            except (ValueError, SyntaxError):
                body = []
            for item in body:
                if isinstance(item, (ast.ClassDef, ast.FunctionDef, ast.AsyncFunctionDef)):
                    symbols.append(item.name)
                elif isinstance(item, ast.Import):
                    imports.extend(alias.name for alias in item.names)
                elif isinstance(item, ast.ImportFrom):
                    imports.append("." * item.level + (item.module or ""))
        elif path.endswith((".js", ".mjs", ".jsx", ".ts", ".tsx")):
            symbols = re.findall(
                r"^\s*(?:export\s+(?:default\s+)?)?(?:async\s+)?(?:function|class)\s+(\w+)",
                source,
                re.M,
            )
            imports = re.findall(r"(?:\bfrom\s+|\bimport\s*)[\"']([^\"'\n]+)[\"']", source)
        rows.append({"path": path, "symbols": symbols[:40], "imports": imports[:40]})
    return rows


def command(files, text, access):
    if not isinstance(text, str) or not 1 <= len(text) <= 220:
        raise ValueError("Commande invalide.")
    parts = shlex.split(text)
    if parts == ["ls"]:
        return {"lines": sorted(files)}
    if parts == ["map"]:
        return {
            "lines": [
                row["path"]
                + "  "
                + ", ".join(row["symbols"])
                + (" → " + ", ".join(row["imports"]) if row["imports"] else "")
                for row in project_map(files)
            ]
        }
    if len(parts) == 2 and parts[0] == "play":
        if access == "read":
            raise ValueError("L’exécution est désactivée en lecture seule.")
        path = file_path(parts[1])
        if path not in files or not path.endswith(".game.js"):
            raise ValueError("Choisissez un jeu 2D existant (.game.js).")
        return {"game": True, "entries": [path], "files": {path: file_text(files[path])}}
    if parts == ["test-python"] or len(parts) == 2 and parts[0] in ("python", "compile"):
        if access == "read":
            raise ValueError("L’exécution est désactivée en lecture seule.")
        if parts == ["test-python"]:
            if not any(
                PurePosixPath(path).name.startswith("test") and path.endswith(".py")
                for path in files
            ):
                raise ValueError("Ajoutez un test unittest dans test_*.py.")
            argv = [
                "-P",
                "-c",
                (
                    "import sys\n"
                    "sys.path = [p for p in sys.path if p.startswith('/runtime/')]\n"
                    "import unittest\n"
                    "sys.path.insert(0, '/work')\n"
                    "suite = unittest.defaultTestLoader.discover('/work')\n"
                    "if not suite.countTestCases(): sys.exit('Aucun test Python découvert.')\n"
                    "sys.exit(not unittest.TextTestRunner(verbosity=2).run(suite).wasSuccessful())"
                ),
            ]
        else:
            path = file_path(parts[1])
            if path not in files or not path.endswith(".py"):
                raise ValueError("Choisissez un fichier Python existant.")
            argv = (
                ["/work/" + path]
                if parts[0] == "python"
                else [
                    "-c",
                    "import sys; p=sys.argv[1]; compile(open(p,'rb').read(),p,'exec'); print('Compilation réussie')",
                    "/work/" + path,
                ]
            )
        return {"python_argv": argv, "files": files}
    if len(parts) == 2 and parts[0] == "build":
        if access == "read":
            raise ValueError("La compilation exige une autorisation du projet.")
        path = file_path(parts[1])
        extensions = (".ts", ".tsx", ".js", ".jsx", ".mjs")
        if path not in files or not path.endswith(extensions):
            raise ValueError("Choisissez une entrée TypeScript ou JavaScript du projet.")
        return {"build": True, "entries": [path], "files": {
            name: content for name, content in files.items() if name.endswith((*extensions, ".json"))}}
    if len(parts) == 2 and parts[0] in ("cat", "check", "run"):
        path = file_path(parts[1])
        if path not in files:
            raise ValueError("Fichier absent de cet espace.")
        if parts[0] == "cat":
            return {"lines": files[path].splitlines()}
        if parts[0] == "check":
            return {"lines": [static_check(path, files[path])]}
        if PurePosixPath(path).suffix not in (".js", ".mjs"):
            raise ValueError("Le moteur isolé exécute les fichiers .js et .mjs.")
        entries = [path]
    elif parts == ["test"]:
        entries = sorted(
            name
            for name in files
            if name.endswith((".test.js", ".test.mjs", ".spec.js", ".spec.mjs"))
        )
        if not entries:
            raise ValueError(
                "Ajoutez un fichier .test.js ou .test.mjs avec des assertions synchrones."
            )
    else:
        raise ValueError(
            "Commandes disponibles : ls, map, cat fichier, check fichier, run fichier, test."
        )
    if access == "read":
        raise ValueError("L’exécution est désactivée en lecture seule.")
    return {
        "entries": entries,
        "files": {
            name: content for name, content in files.items() if name.endswith((".js", ".mjs"))
        },
    }
