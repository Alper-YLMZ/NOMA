"""Narrow consistency check for a freshly generated, standalone Python example.

Only identifiers read by the function may change. Never execute, import or
evaluate code, edit a supplied snippet, or guess between possible arguments.
"""

import ast
import builtins
from difflib import SequenceMatcher
import re
import symtable


BLOCK = re.compile(r"(?m)^[ \t]*\x60{3}(?:python|py)[ \t]*\r?\n([\s\S]*?)^\s*\x60{3}[ \t]*\r?$",re.I)
NO_EDIT = re.compile(
    r"(?i)\b(?:recopie\w*|reprodui\w*|explique\w*|explain|copy|verbatim|fausse?|"
    r"erreurs?|bug|incorrect\w*|invalide|what.s wrong|sans (?:modification|correction))\b"
)


def _one_function(source):
    tree = ast.parse(source)
    funcs = [n for n in tree.body if isinstance(n, ast.FunctionDef)]
    if len(funcs) != 1 or funcs[0].decorator_list:
        return source
    fn = funcs[0]
    if any(isinstance(n, (ast.Global, ast.Nonlocal, ast.ClassDef, ast.AsyncFunctionDef,
                          ast.Lambda, ast.ListComp, ast.DictComp, ast.SetComp, ast.GeneratorExp))
           or isinstance(n, ast.FunctionDef) and n is not fn
           or isinstance(n, ast.alias) and n.name == "*"
           for n in ast.walk(tree)):
        return source
    module = symtable.symtable(source, "<exemple>", "exec")
    scopes = [s for s in module.get_children() if s.get_name() == fn.name]
    if len(scopes) != 1:
        return source
    unused, unknown = [], []
    for symbol in scopes[0].get_symbols():
        key = symbol.get_name()
        if symbol.is_parameter() and not symbol.is_referenced() and not symbol.is_assigned():
            unused.append(key)
        if (symbol.is_referenced() and symbol.is_global() and key not in module.get_identifiers()
                and key not in vars(builtins) and not key.startswith("__")):
            unknown.append(key)
    if len(unused) != 1 or len(unknown) != 1:
        return source
    target, typo = unused[0], unknown[0]
    if not (4 <= min(len(target), len(typo)) and max(len(target), len(typo)) <= 80
            and target[:1].casefold() == typo[:1].casefold()
            and SequenceMatcher(None, target.casefold(), typo.casefold()).ratio() >= .82):
        return source
    # Python AST column offsets are UTF-8 byte positions, including after accents.
    lines = source.encode("utf-8").splitlines(keepends=True)
    offsets = [(n.lineno-1,n.col_offset,n.end_col_offset) for stmt in fn.body
               for n in ast.walk(stmt) if isinstance(n,ast.Name)
               and isinstance(n.ctx,ast.Load) and n.id == typo]
    for line, start, end in sorted(offsets, reverse=True):
        if lines[line][start:end] != typo.encode("utf-8"):
            return source
        lines[line] = lines[line][:start]+target.encode("utf-8")+lines[line][end:]
    updated = b"".join(lines).decode("utf-8")
    symtable.symtable(updated,"<exemple>","exec")
    return updated


def checked_example(question, answer):
    """Return original text if the fragment or the intended binding is ambiguous."""
    if (len(answer) > 16000 or "\n\n---\nExtrait joint :" in question or "\x60\x60\x60" in question
            or re.search(r"\bdef\s+\w+\s*\(",question) or NO_EDIT.search(question)
            or not re.search(r"\bpython\b",question,re.I)
            or not re.search(r"\b(?:fonction|function)s?\b",question,re.I)):
        return answer
    blocks = list(BLOCK.finditer(answer))
    if len(blocks) != 1 or len(blocks[0][1]) > 6500 or answer.count("\x60\x60\x60") != 2:
        return answer
    block = blocks[0]
    try:
        fixed = _one_function(block[1])
    except (SyntaxError, ValueError, RecursionError, IndexError, UnicodeError, OverflowError):
        return answer
    return answer[:block.start(1)] + fixed + answer[block.end(1):]
