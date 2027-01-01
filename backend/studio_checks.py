"""Read-only project checks. Never import or execute a project's code on the host."""

import ast
import builtins
from html.parser import HTMLParser
import re
import symtable
import sys
from pathlib import PurePosixPath

from .studio_assets import missing_assets
from .studio_javascript import adjacent_literal, check_page, remote_script

KNOWN = set(dir(builtins)) | {"__name__", "__file__", "__cached__", "__package__", "__loader__", "__spec__", "__builtins__"}
FLASK_MODULES = {"flask", "werkzeug", "jinja2", "markupsafe", "click", "itsdangerous", "blinker"}


def python_globals(table):
    for symbol in table.get_symbols():
        if symbol.is_global() and symbol.is_referenced():
            yield symbol.get_name()
    for nested in table.get_children():
        yield from python_globals(nested)


def defined(table):
    return {s.get_name() for s in table.get_symbols() if s.is_assigned() or s.is_imported() or s.is_namespace()}


def identifier(node):
    if isinstance(node, ast.Name):
        return node.id
    if isinstance(node, ast.Attribute):
        return node.attr
    return ""


def string(node):
    if isinstance(node, ast.Constant) and isinstance(node.value, str):
        return node.value
    return ""


def endpoints(tree):
    for method in tree.body:
        if not isinstance(method, (ast.FunctionDef, ast.AsyncFunctionDef)):
            continue
        for route in method.decorator_list:
            if not isinstance(route, ast.Call) or not route.args or not string(route.args[0]):
                continue
            kind = identifier(route.func)
            if kind not in {"route","get","post","delete","put","patch"}:
                continue
            verbs = [kind.upper()] if kind != "route" else ["GET"]
            for arg in route.keywords:
                if arg.arg == "methods":
                    verbs = [string(el).upper() for el in getattr(arg.value, "elts", ())]
            if verbs:
                yield string(route.args[0]), verbs, method


def local_imports(tree):
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for alias in node.names:
                yield node, alias.name, ()
        elif isinstance(node, ast.ImportFrom) and node.module and node.module != "__future__":
            yield node, node.module, [n.name for n in node.names]


def fallback_assignments(tree):
    """Report a literal dataset substituted after a failed/empty CSV import."""
    for method in tree.body:
        if not isinstance(method, ast.FunctionDef):
            continue
        if not any(isinstance(n, ast.Call) and identifier(n.func) in {"DictReader","reader","read_csv"} for n in ast.walk(method)):
            continue
        datasets = {identifier(t) for a in method.body if isinstance(a, ast.Assign)
                    and isinstance(a.value, (ast.List,ast.Tuple)) and a.value.elts
                    and isinstance(a.value.elts[0], (ast.Dict,ast.Tuple,ast.List)) for t in a.targets}
        for node in ast.walk(method):
            if isinstance(node, (ast.ExceptHandler, ast.If)):
                for item in node.body:
                    if isinstance(item, (ast.Return, ast.Assign)) and identifier(item.value) in datasets:
                        yield item


class FormTargets(HTMLParser):
    def __init__(self):
        super().__init__()
        self.post = []
        self.remote = []

    def handle_starttag(self, tag, attrs):
        values = dict(attrs)
        if tag == "form" and (values.get("method") or "").lower() == "post":
            self.post.append((values.get("action") or "").strip())
        for key in ("src", "href", "poster", "action"):
            if key == "href" and tag != "link":
                continue
            if re.match(r"^(?:https?:)?//", (values.get(key) or "").strip(), re.I):
                self.remote.append((self.getpos()[0],tag))


def required_json(method):
    """Infer mandatory keys only for direct JSON reads with a rejecting guard."""
    maps, fields, required = set(), {}, set()
    for stmt in method.body:
        if isinstance(stmt, ast.Assign) and len(stmt.targets) == 1 and isinstance(stmt.targets[0], ast.Name):
            name, expr = stmt.targets[0].id, stmt.value
            fields.pop(name, None)
            if ((isinstance(expr, ast.Attribute) and ast.unparse(expr) == "request.json")
                    or isinstance(expr, ast.Call) and identifier(expr.func) == "get_json"):
                maps.add(name)
            elif (isinstance(expr, ast.Call) and isinstance(expr.func, ast.Attribute)
                  and expr.func.attr == "get" and identifier(expr.func.value) in maps
                  and len(expr.args) == 1 and string(expr.args[0])):
                fields[name] = string(expr.args[0])
            elif isinstance(expr, ast.Subscript) and identifier(expr.value) in maps and string(expr.slice):
                required.add(string(expr.slice))
        if (not isinstance(stmt, ast.If) or not isinstance(stmt.test, ast.UnaryOp)
                or not isinstance(stmt.test.op, ast.Not) or not stmt.body
                or not isinstance(stmt.body[-1], (ast.Return, ast.Raise))):
            continue
        guard = stmt.test.operand
        if (isinstance(guard, ast.Call) and identifier(guard.func) == "all" and guard.args
                and isinstance(guard.args[0], (ast.Tuple, ast.List))):
            required.update(fields[arg.id] for arg in guard.args[0].elts if isinstance(arg, ast.Name) and arg.id in fields)
        elif isinstance(guard, ast.Name) and guard.id in fields:
            required.add(fields[guard.id])
    return {key for key in required if re.fullmatch(r"[a-zA-Z_]\w{0,79}", key)}


def literal_body(options):
    """Compare only flat object literals with an explicit verb. No data evaluation."""
    match = re.match(r"\s*\{([^;]{1,2048}?)\bbody\s*:\s*JSON\.stringify\(\s*\{([^{}]{0,2048})\}\s*\)", options)
    if not match:
        return None, set()
    verb = re.search(r"""(?:\bmethod|['"]method['"])\s*:\s*['"](POST|PUT|PATCH)['"]""",match[1],re.I)
    if not verb:
        return None, set()
    names = set()
    for item in match[2].split(","):
        if not item.strip():
            continue
        field = re.fullmatch(r"""['"]?([A-Za-z_$][\w$]*)['"]?(?:\s*:\s*.+)?""",item.strip(),re.S)
        if not field:
            return None, set()
        names.add(field[1])
    return verb[1].upper(), names


def flask_dependencies(files, trees, report):
    """Match literal browser requests against statically known Flask routes.

    Decorators can't describe blueprints or dynamically added URL rules in
    general. Treat missing routes as advice on those projects.
    """
    routes, required = {}, {}
    dynamic = False
    for name, tree in trees.items():
        if not any(module == "flask" for _, module, _ in local_imports(tree)):
            continue
        dynamic |= any(isinstance(n,ast.Call) and identifier(n.func) in
                        {"register_blueprint","add_url_rule","Blueprint","add_resource"} for n in ast.walk(tree))
        for path, methods, handler in endpoints(tree):
            routes.setdefault(path,set()).update(methods)
            keys = required_json(handler)
            for verb in methods:
                required[path,verb] = keys
    if not routes:
        return
    patterns = []
    for path in routes:
        if "<" in path:
            parts = re.split(r"(<[^>]+>)",path)
            patterns.append(re.compile("".join(
                (r".+" if "path:" in part else r"[^/]+") if part.startswith("<") else re.escape(part)
                for part in parts
            )))
    request = re.compile(
        r"""(?<![\w$])fetch\s*\(\s*(['"\x60])(/api/[\w./-]+)(?:\?[^'"\x60]*)?\1\s*([,)])"""
    )
    for file, text in files.items():
        if not file.endswith((".js",".mjs",".html")):
            continue
        for match in request.finditer(text):
            address=match[2]
            line=text.count("\n",0,match.start())+1
            if text[text.rfind("\n",0,match.start())+1:match.start()].lstrip().startswith(("//","*")):
                continue
            if address not in routes:
                if not any(regex.fullmatch(address) for regex in patterns):
                    report(file, "endpoint", f"L’appel à {address} ne correspond à aucune route Flask détectée.",
                           line, warning=dynamic,
                           english=f"No detected Flask route matches {address}.")
            elif match[3] == ",":
                method, keys = literal_body(text[match.end():match.end()+4200])
                missing = required.get((address,method),set()) - keys
                if missing:
                    report(file, "json-fields", f"{method} {address} · clé(s) JSON requise(s) manquante(s) : "
                           + ", ".join(sorted(missing))+". Ajoutez les contrôles de saisie absents.",
                           line, warning=dynamic,
                           english=f"{method} {address} · missing required JSON keys: "
                           + ", ".join(sorted(missing)) + ". Add the missing input controls.")
                elif method and method not in routes[address]:
                    report(file, "method", f"L’appel à {address} utilise {method}, absent des méthodes déclarées.",
                           line, warning=dynamic,
                           english=f"The request to {address} uses {method}, which this route does not accept.")
            elif match[3]==")" and "GET" not in routes[address]:
                report(file, "method", f"L’appel à {address} utilise GET, absent des méthodes déclarées.",
                       line, warning=dynamic,
                       english=f"The request to {address} uses GET, which this route does not accept.")


def main_only_schema(tree):
    creators = {method.name for method in tree.body
                if isinstance(method,ast.FunctionDef)
                and any(isinstance(n,ast.Constant) and "CREATE TABLE" in string(n).upper()
                        for n in ast.walk(method))}
    inside, outside = set(),set()
    for block in tree.body:
        guard = (isinstance(block,ast.If) and isinstance(block.test,ast.Compare)
                 and identifier(block.test.left)=="__name__" and isinstance(block.test.ops[0],ast.Eq)
                 and string(block.test.comparators[0])=="__main__" and not block.orelse)
        for node in ast.walk(block):
            if isinstance(node,ast.Call):
                (inside if guard else outside).add(identifier(node.func))
    return bool(creators & (inside - outside))


def inspect_project(files):
    """Find concrete mismatches and separate hypotheses from blocking evidence."""
    findings, seen, trees, symbols, stars = [], set(), {}, {}, set()

    def report(path, code, message, line=0, *, warning=False, english=None):
        entry = (path, code, message)
        if entry not in seen and len(findings) < 80:
            seen.add(entry)
            # Keep the canonical diagnostic stable for comparison, repair and existing drafts.
            finding = {"path": path, "code": code, "message": message, "line": line,
                       "severity": "warning" if warning else "error"}
            if english:
                finding["message_en"] = english
            findings.append(finding)

    for path, source in files.items():
        if path.endswith(".py"):
            try:
                tree = ast.parse(source, filename=path)
                symbols[path] = symtable.symtable(source, path, "exec")
                trees[path] = tree
                if any("*" in names for _, _, names in local_imports(tree)):
                    stars.add(path)
            except (SyntaxError, ValueError, RecursionError) as exc:
                report(path, "syntax", str(exc)[:240], getattr(exc, "lineno", 0))
        elif path.endswith(".html"):
            try:
                check_page(files, path, report)
                forms = FormTargets()
                forms.feed(source)
                forms.close()
                for line, tag in forms.remote:
                    report(path, "remote", f"Ressource distante dans <{tag}>. L’aperçu local la bloquera.", line,
                           english=f"Remote resource in <{tag}>. The local preview will block it.")
                if "/templates/" not in "/"+path and "{{" not in source:
                    for missing in missing_assets(files,path):
                        report(path,"asset",f"Ressource absente : {missing}.",
                               english=f"Missing resource: {missing}.")
            except (ValueError, AssertionError, RecursionError) as exc:
                report(path, "asset", str(exc)[:240])
        elif path.endswith(".game.js"):
            for m in re.finditer(r"\{\s*\.\.\.\s*\w+\.(\w+)\s*\}", source):
                # [x,y] spread into an object yields numeric keys, never x and y.
                if (re.search(r"\b"+re.escape(m[1])+r"\s*:\s*\[\s*-?\d+\s*,\s*-?\d+\s*\]",source)
                        and re.search(r"\.[xy]\b",source)):
                    target = re.search(r"(\b[\w$]+(?:\.[\w$]+)*)\s*=\s*$",source[max(0,m.start()-160):m.start()])
                    reads_xy = bool(target and re.search(
                        re.escape(target[1])+r"\s*\.\s*[xy]\b", source[m.end():]
                    ))
                    report(path, "coordinates", "La copie de « "+m[1]+" » par étalement d’un tableau produit "
                           "les clés 0 et 1. Construisez les coordonnées x et y avant le premier affichage.",
                           source.count("\n",0,m.start())+1, warning=not reads_xy,
                           english=f"Spreading the {m[1]} array creates keys 0 and 1. Set the x and y coordinates before drawing the first frame.")
        if path.endswith((".js",".mjs")):
            line = adjacent_literal(source)
            if line:
                report(path, "quote", f"Ligne {line} · nom collé à une chaîne. Utilisez des guillemets doubles autour des textes avec apostrophe.", line,
                       english=f"Line {line} · an identifier touches a string. Use double quotes around text containing apostrophes.")
        if path.endswith((".js",".mjs")) and remote_script(source):
            report(path, "remote", "URL distante dans un script. Les ressources et appels réseau externes seront bloqués en aperçu.", warning=True,
                   english="Remote URL in a script. Preview blocks external resources and network requests.")
        if path.endswith(".css") and re.search(r"(?:@import\s+|url\(\s*)['\"]?(?:https?:)?//",source,re.I):
            report(path,"remote","La feuille de style charge une ressource distante bloquée en aperçu.",
                   english="The stylesheet loads a remote resource that the preview will block.")

    flask_dependencies(files, trees, report)
    for path, tree in trees.items():
        source, table = files[path], symbols[path]
        if path not in stars:
            unresolved = set(python_globals(table)) - defined(table) - KNOWN
            for name in sorted(unresolved)[:10]:
                line = next((node.lineno for node in ast.walk(tree)
                             if isinstance(node, ast.Name) and node.id == name and isinstance(node.ctx,ast.Load)), 0)
                if line:
                    report(path,"undefined",f"Nom non défini ou import manquant : {name}.",line,
                           warning=name.startswith("__") or "exec(" in source,
                           english=f"Undefined name or missing import: {name}.")
        parent = PurePosixPath(path).parent
        for node, module, names in local_imports(tree):
            local = module.replace(".", "/")
            candidates = (local+".py", local+"/__init__.py", str(parent/(local+".py")), str(parent/local/"__init__.py"))
            target = next((k for k in candidates if k in symbols), None)
            if target:
                if target not in stars and "__getattr__" not in defined(symbols[target]) and not target.endswith("/__init__.py"):
                    for name in set(names)-defined(symbols[target])-{"*"}:
                        report(path,"symbol",f"« {name} » n’est pas défini dans {target}.",node.lineno,
                               english=f"“{name}” is not defined in {target}.")
            elif module.split(".")[0] not in sys.stdlib_module_names | FLASK_MODULES:
                report(path,"module",f"Module « {module} » introuvable dans la copie et le moteur Python isolé.",node.lineno,
                       warning=bool(node.col_offset) or "." in module,
                       english=f"Module “{module}” was not found in the working copy or the isolated Python runtime.")
        for sub in fallback_assignments(tree):
            report(path, "sample", "Des données préremplies peuvent remplacer les lignes CSV rejetées. "
                   "Signalez les erreurs au lieu de substituer des valeurs.", sub.lineno, warning=True,
                   english="Sample data may replace rejected CSV rows. Report import errors instead of substituting values.")
        if not any(module == "flask" for _,module,_ in local_imports(tree)):
            continue
        roots = list(endpoints(tree))
        routes = {}
        for address, verbs, method in roots:
            routes.setdefault(address, set()).update(verbs)
        found_sql, initialized = False, False
        for node in ast.walk(tree):
            if isinstance(node, ast.Call) and node.args:
                key, value = identifier(node.func), string(node.args[0])
                if key == "render_template" and value and not any(k in files for k in ("templates/"+value, str(parent/"templates"/value))):
                    report(path,"template",f"Le modèle templates/{value} est absent.",node.lineno,
                           warning="template_folder" in source,
                           english=f"Missing template: templates/{value}.")
                if key in {"open_resource","open","Path"} and value.lower().endswith(".sql") and value not in files and str(parent/value) not in files:
                    report(path,"schema",f"Le schéma {value} n’est pas livré.",node.lineno,
                           english=f"Missing database schema: {value}.")
                if key in {"execute","executemany","executescript"}:
                    found_sql = True
                    initialized |= "CREATE TABLE" in value.upper()
                    if (re.search(r"\bBETWEEN\b",value,re.I)
                        and re.search(r"\b(?:start|debut)\w*\s*<=",value,re.I)
                        and re.search(r"\b(?:end|fin)\w*\s*>=",value,re.I)):
                        report(path,"interval","Bornes inclusives dans le contrôle de créneaux. Vérifiez le chevauchement "
                               "partiel et la contiguïté avec début < fin demandée ET fin > début demandé.",node.lineno,warning=True,
                               english="Time slots use inclusive bounds. Check partial overlaps and adjacent slots with start < requested end AND end > requested start.")
            if isinstance(node, ast.Constant) and isinstance(node.value,str) and "<form" in node.value.lower():
                try:
                    forms = FormTargets()
                    forms.feed(node.value)
                    for address in forms.post:
                        if not address and len(routes) == 1:
                            address = next(iter(routes))
                        if address and routes.get(address) and "POST" not in routes[address]:
                            report(path,"method",f"Le formulaire envoie POST mais {address} ne l’accepte pas.",node.lineno,
                                   english=f"The form sends POST, which {address} does not accept.")
                except (ValueError, AssertionError, RecursionError):
                    continue
        if (main_only_schema(tree) or found_sql and not initialized
                and re.search(r"if __name__\s*==\s*['\"]__main__['\"][\s\S]*?\binit\w*\(",source)):
            report(path,"startup","Vérifiez que le schéma est préparé à l’import de l’application. Flask Studio "
                   "ne lance pas le bloc __main__.",warning=True,
                   english="Make sure the schema is initialized when the app is imported. Studio does not run the Flask app’s __main__ block.")
    return findings


def review_findings(before, changes):
    """Distinguish blockers in the edit from pre-existing issues in its dependencies."""
    previous = {(row["path"],row["code"],row["message"]) for row in inspect_project(before)} if before else set()
    updates = {c["path"]:c["content"] for c in changes}
    findings, outstanding = [], []
    for row in inspect_project({**before, **updates}):
        exists = (row["path"],row["code"],row["message"]) in previous
        if exists and row["path"] not in updates:
            outstanding.append(row)
        else:
            findings.append(row)
    return {"findings":findings, "outstanding":outstanding}


def changed_findings(before, changes):
    return review_findings(before, changes)["findings"]
