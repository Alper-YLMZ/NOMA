"""Assemble the shell of newly authored, offline browser pages from the manifest.

This is not a sanitizer. Preview isolation is mandatory for all project sources.
Existing, imported and edited pages never go through this construction step.
"""

from html import escape, unescape
from html.parser import HTMLParser
import posixpath
import re
from urllib.parse import urlsplit


def remote(value):
    return urlsplit(value.strip()).scheme.lower() in ("https","http","ftp","ws","wss") or value.strip().startswith("//")


class Body(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=False)
        self.title = ""
        self.caption = False
        self.skipping = None
        self.in_head = False
        self.started = False
        self.output = []
        self.attributes = ""
        self.removed = set()

    def attrs(self,values):
        parts = []
        for name,value in values:
            if name.startswith("on"):
                self.removed.add("événements intégrés")
                continue
            if value is not None and name in ("src","srcset","poster","href","xlink:href","action","formaction"):
                if remote(value) and name!="href":
                    raise ValueError("Évite les URL externes. Utilise un dessin SVG directement dans le HTML.")
                if value.lstrip().lower().startswith(("javascript:","vbscript:")):
                    raise ValueError("Décris les actions dans le script prévu, sans lien exécutable.")
            parts.append(" "+name+('="'+escape(value,quote=True)+'"' if value is not None else ""))
        return "".join(parts)

    def start(self,tag,attrs,closed=False):
        if self.skipping:
            return
        if tag=="head":
            self.in_head=True
        elif tag=="html":
            return
        elif tag=="body":
            self.in_head=False
            self.started=True
            self.output.clear()
            self.attributes=self.attrs(attrs)
        elif tag=="title" and (self.in_head or not self.started):
            self.caption=True
        elif tag in ("script","style"):
            if not closed:
                self.skipping=tag
            if tag=="style" or not dict(attrs).get("src"):
                self.removed.add("styles intégrés" if tag=="style" else "scripts intégrés")
        elif tag in ("link","base","meta") or self.in_head:
            return
        else:
            self.started=True
            self.output.append("<"+tag+self.attrs(attrs)+(" />" if closed else ">"))

    def handle_starttag(self,tag,attrs):
        self.start(tag,attrs)

    def handle_startendtag(self,tag,attrs):
        self.start(tag,attrs,True)

    def handle_endtag(self,tag):
        if self.skipping:
            if self.skipping==tag:
                self.skipping=None
        elif tag=="head":
            self.in_head=False
        elif tag=="title" and self.caption:
            self.caption=False
        elif not self.in_head and tag not in ("html","body","style","script"):
            self.output.append("</"+tag+">")

    def handle_data(self,text):
        if self.skipping:
            return
        if self.caption:
            self.title+=text
        elif not self.in_head:
            self.output.append(text)

    def handle_entityref(self, name):
        self.handle_data("&"+name+";")

    def handle_charref(self,name):
        self.handle_data("&#"+name+";")


def page_source(path, text, plan):
    parser=Body()
    parser.feed(text)
    parser.close()
    body="".join(parser.output).strip()
    if not body or not parser.started or parser.skipping:
        raise ValueError("Le corps de la page doit contenir l’interface complète, sans script ni style.")
    title=escape(unescape(parser.title.strip())[:120] or "Application locale")
    head=["<!doctype html>", '<html lang="fr">', "<head>", '  <meta charset="utf-8">',
          '  <meta name="viewport" content="width=device-width, initial-scale=1">',
          "  <title>"+title+"</title>"]
    for entry in plan["files"]:
        item=entry["path"]
        if re.search(r"(^|[./_-])(?:tests?|spec)([./_-]|$)",item):
            continue
        url=escape(posixpath.relpath(item, posixpath.dirname(path) or "."),quote=True)
        if item.endswith(".css"):
            head.append(f'  <link rel="stylesheet" href="{url}">')
        elif item.endswith((".js",".mjs")):
            head.append(f'  <script defer src="{url}"></script>')
    html="\n".join([*head,"</head>","<body"+parser.attributes+">",body,"</body>","</html>",""])
    return html, sorted(parser.removed)
