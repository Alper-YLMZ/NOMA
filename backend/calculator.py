"""Bounded rational arithmetic for an explicit, standalone calculation request.

No eval, calls, attributes, names, imports or generated-code execution.
"""

import ast
from decimal import Decimal, localcontext
from fractions import Fraction
import re


def calculate_request(text):
    text = text.strip().rstrip(" ?!.")
    if re.match(r"^(?:calculate|what is|how much is)\s+", text, re.I):
        # A comma may denote a thousands separator. Leave ambiguous input to the model.
        if "," in text:
            return None
        text = re.sub(r"^(?:calculate|what is|how much is)\s+", "", text, flags=re.I)
    text = re.sub(r"^(?:calcule|calculer|combien font|combien fait)\s+", "", text, flags=re.I)
    for words, operator in (
        (r"multipli[ée] par|fois|times|multiplied by", "*"),
        (r"divis[ée] par|divided by", "/"),
        (r"plus", "+"),
        (r"moins|minus", "-"),
    ):
        text = re.sub(r"\b(?:" + words + r")\b", operator, text, flags=re.I)
    text = (
        text.replace("×", "*")
        .replace("÷", "/")
        .replace("−", "-")
        .replace("^", "**")
        .replace(",", ".")
        .strip()
    )
    if not 3 <= len(text) <= 160 or not re.fullmatch(r"[\d\s.+*/()\-]+", text):
        return None
    try:
        tree = ast.parse(text, mode="eval")
        if len(list(ast.walk(tree))) > 64 or not any(
            isinstance(n, ast.BinOp) for n in ast.walk(tree)
        ):
            return None

        def visit(node, depth=0):
            if depth > 12:
                raise ValueError("Expression trop profonde")
            if isinstance(node, ast.Constant) and type(node.value) in (int, float):
                literal = ast.get_source_segment(text, node)
                value = Fraction(Decimal(literal))
            elif isinstance(node, ast.UnaryOp) and isinstance(node.op, (ast.UAdd, ast.USub)):
                value = visit(node.operand, depth + 1) * (
                    -1 if isinstance(node.op, ast.USub) else 1
                )
            elif isinstance(node, ast.BinOp):
                left, right = visit(node.left, depth + 1), visit(node.right, depth + 1)
                if isinstance(node.op, ast.Add):
                    value = left + right
                elif isinstance(node.op, ast.Sub):
                    value = left - right
                elif isinstance(node.op, ast.Mult):
                    value = left * right
                elif isinstance(node.op, ast.Div):
                    value = left / right
                elif isinstance(node.op, ast.Pow) and right.denominator == 1 and abs(right) <= 12:
                    value = left ** int(right)
                else:
                    raise ValueError("Opérateur non pris en charge")
            else:
                raise ValueError("Expression non arithmétique")
            if value.numerator.bit_length() > 1024 or value.denominator.bit_length() > 1024:
                raise ValueError("Expression trop grande")
            return value

        result = visit(tree.body)
        if result.denominator == 1:
            rendered = str(result.numerator)
        else:
            rendered = r"\frac{" + str(result.numerator) + "}{" + str(result.denominator) + "}"

        def latex(node):
            if isinstance(node, ast.Constant):
                return ast.get_source_segment(text, node).strip()
            if isinstance(node, ast.UnaryOp):
                return ("-" if isinstance(node.op, ast.USub) else "+") + latex(node.operand)
            left, right = latex(node.left), latex(node.right)
            if isinstance(node.op, ast.Pow):
                return "{" + left + "}^{" + right + "}"
            if isinstance(node.op, ast.Div):
                return r"\frac{" + left + "}{" + right + "}"
            operator = (
                "+"
                if isinstance(node.op, ast.Add)
                else "-"
                if isinstance(node.op, ast.Sub)
                else r"\times"
            )
            return r"\left(" + left + " " + operator + " " + right + r"\right)"

        expression = latex(tree.body)
        with localcontext() as context:
            context.prec = 12
            decimal = str(Decimal(result.numerator) / Decimal(result.denominator))
        return dict(
            expression=text,
            numerator=result.numerator,
            denominator=result.denominator,
            decimal=decimal,
            markdown=f"${expression} = {rendered}$",
        )
    except (SyntaxError, ValueError, ArithmeticError, RecursionError):
        return None
