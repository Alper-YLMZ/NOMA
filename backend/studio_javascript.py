"""Conservative cross-script checks for classic browser scripts, without a JS runtime."""

from html.parser import HTMLParser
import posixpath
import re
from urllib.parse import unquote, urlsplit


def remote_script(source):
    for match in re.finditer(r"""['"\x60]\s*(?:https?:)?//[a-z\d-]+(?:\.[a-z\d-]+)+[^\s'"\x60<]*""",source,re.I):
        if not re.fullmatch(r"https?://www\.w3\.org/(?:2000/svg|1999/xlink|1999/xhtml)",match[0][1:].strip()):
            return True
    return False


class BrowserScripts(HTMLParser):
    def __init__(self, path, files):
        super().__init__()
        self.path = path
        self.files = files
        self.inline = False
        self.ids = set()
        self.order = []
        self.deferred = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if attrs.get("id"):
            self.ids.add(attrs["id"])
        if tag != "script":
            return
        if (attrs.get("type") or "").lower() not in ("", "application/javascript", "text/javascript"):
            return
        src = attrs.get("src")
        if not src:
            self.inline = True
            return
        parsed = urlsplit(src)
        if parsed.scheme or parsed.netloc:
            return
        name = posixpath.normpath(posixpath.join(posixpath.dirname(self.path), unquote(parsed.path)))
        if name in self.files:
            scripts = self.deferred if "defer" in attrs else self.order
            scripts.append((name, self.files[name], 1))

    def handle_data(self, text):
        if self.inline and text.strip():
            self.order.append((self.path, text, self.getpos()[0]))

    def handle_endtag(self, tag):
        if tag == "script":
            self.inline = False


# Skip strings, regular expressions and comments before counting scope delimiters.
# This is a lint pass. The independent JS parser in the editor validates syntax.
TOKENS = re.compile(
    r'''(?://[^\n]*|/\*[\s\S]*?(?:\*/|\Z)|'''
    r'''"(?:[^"\\]|\\.)*(?:"|\Z)|'(?:[^'\\]|\\.)*(?:'|\Z)|'''
    r"""\x60(?:[^\x60\\]|\\[\s\S])*(?:\x60|\Z)|"""
    r"""/(?![/\s])(?:[^/\\\n]|\\.)+/[dgimsuvy]*|"""
    r"""[{}()]|(?<![\w$.])(?:let|const|class|function|var)\s+([A-Za-z_$][\w$]*))"""
)


def adjacent_literal(code):
    """Flag e.g. 'L'heure' before proposing a patch. The editor still parses the full script."""
    for token in TOKENS.finditer(code):
        value = token[0]
        if (value[0] in ("'", '"') and len(value) > 1 and value[-1] == value[0]
                and code[token.end():token.end()+1].isalpha() and "\n" not in value):
            return code.count("\n", 0, token.end()) + 1
    return 0


def declarations(code):
    depth = 0
    line = 1
    last = 0
    for token in TOKENS.finditer(code):
        value = token[0]
        if value in ("{", "("):
            depth += 1
        elif value in ("}", ")"):
            depth -= 1
        elif not depth and token[1]:
            line += code.count("\n", last, token.start())
            last = token.start()
            yield token[1], value.split()[0], line


def form_binding_errors(code, ids):
    """Spot required form inputs that cannot be read from a static page."""
    bindings = re.compile(
        r"""(?:const|let|var)\s+([\w$]+)\s*=\s*document\.getElementById\(\s*(['"])([\w:.-]{1,80})\2\s*\)"""
    )
    for match in bindings.finditer(code):
        node, key = re.escape(match[1]), match[3]
        if key in ids or re.search(
            r"""(?:\.id\s*=|\bid\s*=|setAttribute\(\s*['"]id['"]\s*,)\s*['"]""" + re.escape(key) + r"""['"]""",
            code,
        ):
            continue
        read = re.search(
            rf"(?<![\w$]){node}\s*(?:\?\.|\.)\s*value\b",code[match.end():]
        )
        if read:
            yield key, code.count("\n",0,match.start())


def check_page(files, entry, report):
    parser = BrowserScripts(entry, files)
    parser.feed(files[entry])
    parser.close()
    shared = {}
    seen = set()
    static_form = (len(parser.order + parser.deferred) == 1 and len(parser.ids) > 0
                   and "<form" in files[entry] and "{%" not in files[entry] and "{{" not in files[entry]
                   and sum(path.endswith(".html") for path in files) == 1)
    for path, text, start in parser.order + parser.deferred:
        if path != entry and path in seen:
            report(entry, "duplicate-script", f"{path} est chargé plusieurs fois par {entry}.", warning=True,
                   english=f"{entry} loads {path} more than once.")
            continue
        seen.add(path)
        if static_form:
            for field, offset in form_binding_errors(text,parser.ids):
                report(path, "form-control", f"#{field} absent de {entry}. Le script lit sa valeur. "
                       f"Créez un champ de saisie avec un libellé et id = '{field}' au chargement du formulaire.",
                       start+offset, warning=True,
                       english=f"#{field} is missing from {entry}. A script reads its value. Add a labeled input with id = '{field}' when the form loads.")
        # Repeated var/function declarations are permitted in classic scripts.
        for name, kind, line in declarations(text):
            prior = shared.get(name)
            if prior and ({prior[0],kind} & {"let","const","class"}):
                report(path, "global", f"Conflit de portée pour {name} sur {entry} avec {prior[1]}. "
                       "Encapsulez le script ou utilisez l’API du premier module.", start+line-1, warning=True,
                       english=f"Scope conflict for {name} in {entry} with {prior[1]}. Isolate the script or use the first module’s API.")
            shared[name] = (kind,path)
