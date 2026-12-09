"""Bounded file excerpts and uniquely anchored edits against a reviewed project revision."""

import re


def working_context(files, selected, task, budget=6800):
    sources = {path: files[path] for path in selected}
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
        offset = sum(map(len, lines[: scores.index(max(scores))])) if scores else 0
        start = min(max(0, offset - share // 4), len(source) - share)
        text = source[start : start + share]
        result[path] = {"extrait": text, "première_ligne": source.count("\n", 0, start) + 1}
        remaining -= len(text)
    return result


def proposal_schema(context, *, game_path=None):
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
                "maxItems": 1 if game_path else 12,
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
