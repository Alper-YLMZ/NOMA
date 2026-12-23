"""Resolve local scripts and styles used by a Studio HTML entry without touching the disk."""

from html.parser import HTMLParser
import posixpath
from urllib.parse import unquote, urlsplit

from .studio import file_path


class Assets(HTMLParser):
    def __init__(self):
        super().__init__()
        self.urls = []
        self.elements = []

    def handle_starttag(self, tag, attrs):
        values = dict(attrs)
        if values.get("id") or values.get("class") or tag in ("button", "input", "form", "output"):
            self.elements.append(
                {
                    "tag": tag,
                    **{k: values[k] for k in ("id", "class", "type", "name") if values.get(k)},
                }
            )
        if tag == "script" and values.get("src"):
            self.urls.append(values["src"])
        elif (
            tag == "link"
            and "stylesheet" in (values.get("rel") or "").lower().split()
            and values.get("href")
        ):
            self.urls.append(values["href"])


def missing_assets(files, entry):
    parser = Assets()
    parser.feed(files[entry])
    parser.close()
    missing = []
    for address in parser.urls:
        parsed = urlsplit(address)
        if parsed.scheme or parsed.netloc or address.startswith("/"):
            raise ValueError(
                f"{entry} doit utiliser des scripts et styles locaux avec des chemins relatifs."
            )
        relative = unquote(parsed.path)
        if not relative:
            continue
        path = file_path(posixpath.normpath(posixpath.join(posixpath.dirname(entry), relative)))
        if not path.endswith((".css", ".js", ".mjs")):
            raise ValueError(f"Format de script ou de style non pris en charge dans {entry}.")
        if path not in files and path not in missing:
            missing.append(path)
    return missing


def element_outline(page):
    parser = Assets()
    parser.feed(page)
    parser.close()
    return parser.elements[:100]


def asset_language(path):
    return "CSS" if path.endswith(".css") else "JavaScript"


def check_asset(path, content):
    import re

    if not content.strip() or re.search(
        r"^\s*(?:```|<!doctype\s+html|<(?:html|head|body|script|style)\b)", content, re.I
    ):
        raise ValueError(f"{path} doit contenir du {asset_language(path)} directement utilisable.")
