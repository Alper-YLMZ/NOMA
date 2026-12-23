"""Bounded file excerpts and uniquely anchored edits against a reviewed project revision."""

import re


def working_context(files, selected, task, budget=6800, *, focus=None):
    sources = {path: files[path] for path in selected}
    if focus is not None and (not isinstance(focus,dict) or any(
        p not in sources or type(n) is not int or not 1<=n<=files[p].count("\n")+1 for p,n in focus.items()
    )):
        raise ValueError("Sélectionnez une ligne d’un fichier joint à cette demande.")
    if sum(map(len, sources.values())) <= budget:
        return sources
    # Allocate short files first so a README doesn't take a full large-file share.
    remaining = budget
    terms = {term.casefold() for term in re.findall(r"[\w]{3,}", task)}
    result = {}
    ordered = sorted(sources, key=lambda path: len(sources[path]))
    for index, path in enumerate(ordered):
        source = sources[path]
        share = remaining // (len(ordered) - index)
        if len(source) <= share:
            result[path] = source
            remaining -= len(source)
            continue
        lines = source.splitlines(keepends=True)
        scores = [len(terms.intersection(re.findall(r"\w+", line.casefold()))) for line in lines]
        explicit = re.search(r"\b(?:ligne|line)\s+(\d{1,5})\b",task,re.I)
        line = (focus or {}).get(path) or (int(explicit[1]) if explicit else None)
        center = line-1 if line and line<=len(lines) else scores.index(max(scores)) if scores else 0
        offset = sum(map(len, lines[:center]))
        start = min(max(0, offset - share // 4), len(source) - share)
        text = source[start : start + share]
        result[path] = {"extrait": text, "première_ligne": source.count("\n", 0, start) + 1}
        remaining -= len(text)
    return result


def only_selected(task, selected):
    """Distinguish a file restriction from e.g. 'listen only on localhost'."""
    if len(selected) != 1:
        return False
    name = re.escape(selected[0].rsplit("/", 1)[-1])
    target = r"(?:le |la |ce |the |cet |cette )?(?:fichier|sélection|script|javascript|css|html|code|file|selected\b|"+name+r")"
    qualifier = r"(?:uniquement|seulement|exclusivement|only)"
    return bool(re.search(
        rf"\b{qualifier}\s+(?:(?:dans|in|sur|edit|modify|change)\s+)?[\x60'\"]?{target}\b"
        rf"|\b(?:modifi\w*|corrig\w*|chang\w*|edit)\s+[\x60'\"]?{target}[\x60'\"]?\s+{qualifier}\b",
        task, re.I,
    ))


def proposal_schema(context, *, game_path=None, restricted=False):
    """Keep local generation within the edit formats that the selected context accepts."""

    def edit(keys):
        return {
            "type": "object",
            "properties": {k: {"type": "string"} for k in keys},
            "required": list(keys),
            "additionalProperties": False,
        }

    item = edit(("path", "content"))
    if game_path:
        item["properties"]["path"]["enum"] = [game_path]
    elif restricted and len(context) == 1:
        path, text = next(iter(context.items()))
        if isinstance(text, dict):
            item = edit(("path", "ancien", "nouveau"))
        item["properties"]["path"]["enum"] = [path]
    elif any(isinstance(source, dict) for source in context.values()):
        item = {"anyOf": [item, edit(("path", "ancien", "nouveau"))]}
    return {
        "type": "object",
        "properties": {
            "summary": {"type": "string"},
            "changes": {
                "type": "array",
                "items": item,
                "minItems": 1,
                "maxItems": 1 if game_path or restricted and len(context) == 1 else 12,
            },
        },
        "required": ["summary", "changes"],
        "additionalProperties": False,
    }


def expand_edits(files, context, changes):
    if not isinstance(changes, list) or not 1 <= len(changes) <= 12:
        raise ValueError("La proposition doit contenir de 1 à 12 fichiers.")
    result = []
    for change in changes:
        if not isinstance(change, dict) or not isinstance(change.get("path"), str):
            raise ValueError("Modification illisible.")
        path = change["path"]
        excerpt = context.get(path)
        if isinstance(excerpt, dict) or ("ancien" in change and path in context):
            visible = excerpt["extrait"] if isinstance(excerpt, dict) else excerpt
            old, new = change.get("ancien"), change.get("nouveau")
            if (
                not isinstance(old, str)
                or not old
                or not isinstance(visible, str)
                or old not in visible
                or not isinstance(new, str)
                or files[path].count(old) != 1
            ):
                raise ValueError(
                    "La modification de l’extrait demande une ancre exacte et unique dans le fichier."
                )
            change = {"path": path, "content": files[path].replace(old, new, 1)}
        result.append(change)
    return result
