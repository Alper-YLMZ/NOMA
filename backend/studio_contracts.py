"""Small, read-only interface descriptions for local web project edits.

Only expose structural names, never literal field values, queries or user data.
No guest module is imported or executed.
"""
import ast
from html.parser import HTMLParser
import re

from .studio_checks import endpoints, identifier, local_imports, string

NAME = re.compile(r"[a-zA-Z_][\w:.-]{0,80}")


class Controls(HTMLParser):
    def __init__(self):
        super().__init__()
        self.fields = []

    def handle_starttag(self, tag, attrs):
        info = dict(attrs)
        ident = info.get("id") or ""
        name = info.get("name") or ""
        # Field names identify what a form submits; values are never exposed.
        named = tag in {"input", "select", "textarea", "button"} and NAME.fullmatch(name)
        if len(self.fields) < 40 and (NAME.fullmatch(ident) or named):
            entry = tag[:20]
            if NAME.fullmatch(ident):
                entry += "#" + ident
            if named:
                entry += "[name=" + name + "]"
            self.fields.append(entry)


def protocol(method):
    mappings = {"request.json", "request.form", "request.args", "request.files", "request.values"}
    fields, responses = set(), set()
    for node in ast.walk(method):
        if isinstance(node, ast.Assign):
            value = node.value
            if (isinstance(value,ast.Attribute) and ast.unparse(value) in mappings
                    or isinstance(value,ast.Call) and identifier(value.func)=="get_json"):
                mappings.update(t.id for t in node.targets if isinstance(t,ast.Name))
        if isinstance(node,ast.Call):
            if identifier(node.func) == "jsonify" and node.args:
                obj = node.args[0]
                if isinstance(obj, (ast.List,ast.ListComp)):
                    responses.add("liste JSON")
                if isinstance(obj,ast.Dict):
                    names = [string(k) for k in obj.keys if NAME.fullmatch(string(k))]
                    responses.add("objet JSON (" + ", ".join(names[:10]) + ")")
            if (isinstance(node.func, ast.Attribute) and node.func.attr == "get"
                    and node.args and isinstance(node.func.value,(ast.Name,ast.Attribute))
                    and ast.unparse(node.func.value) in mappings):
                fields.add(string(node.args[0]))
        if (isinstance(node,ast.Subscript) and isinstance(node.value,(ast.Name,ast.Attribute))
                and ast.unparse(node.value) in mappings):
            fields.add(string(node.slice))
    return sorted(f for f in fields if NAME.fullmatch(f))[:18], sorted(responses)[:5]


def interfaces(files, selected):
    if not any(path.endswith((".html",".js",".mjs",".ts",".jsx",".tsx")) for path in selected):
        return []
    entries = []
    for path, source in files.items():
        try:
            if path.endswith(".py") and "flask" in source:
                tree = ast.parse(source,filename=path)
                if not any(module == "flask" for _,module,_ in local_imports(tree)):
                    continue
                for route, verbs, method in endpoints(tree):
                    if not re.fullmatch(r"/[\w.<>/:-]{0,128}",route):
                        continue
                    verbs = [m for m in verbs if m in {"GET","DELETE","POST","PUT","PATCH"}]
                    params, returns = protocol(method)
                    row = f"{path} · {','.join(verbs)} {route}"
                    if params:
                        row += " · paramètres " + ", ".join(params)
                    if returns:
                        row += " · réponse " + " ou ".join(returns)
                    entries.append(row)
                    if len(entries) >= 20:
                        return entries
            elif path.endswith(".html"):
                page = Controls()
                page.feed(source)
                page.close()
                if page.fields:
                    entries.append(path+" · "+", ".join(page.fields))
        except (SyntaxError, ValueError, RecursionError, AssertionError):
            continue
        if len(entries) >= 20:
            break
    return entries
