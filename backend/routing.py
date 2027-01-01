"""Small, explainable router. No additional AI or online classification call."""

import re

USAGES = {
    "balanced": "Polyvalent",
    "writing": "Rédaction",
    "documents": "Documents",
    "code": "Code et logique",
}
COMPLEX = re.compile(
    r"\b(?:algorithm|calculate|maths|mathematics|programming|comparison|analy[sz]e|summari[sz]e|physics|energy)\b|"
    r"\b(code|python|javascript|typescript|algorithme|équation|equation|démontre|demontre|calcule|calcul|math|debug|sql|compare|comparaison|analyse|résume|résumé|synthèse|mécanique|mecanique|physique|force|forces|newton|ressort|raideur|énergie|energie|accélération|acceleration|cinématique|cinematique|statique|couple|contrainte|contraintes)\b",
    re.I,
)
ARITHMETIC = re.compile(
    r"\d+(?:[.,]\d+)?\s*(?:[+×*÷/^−-]|fois|multipli[ée]e?\s+par|divis[ée]e?\s+par|moins|plus|minus|times|(?:multiplied|divided)\s+by)\s*[-+]?\d+",
    re.I,
)
MECHANICS = re.compile(
    r"\b(?:mechanics|kinematics|torque|spring constant|kinetic energy|moment of inertia)\b|"
    r"\b(?:m[ée]canique|cin[ée]matique|levier|r[ée]ducteur|raideur|ressorts?|"
    r"couple\s+(?:moteur|d['’]entr[ée]e|de\s+(?:sortie|serrage|rotation))|"
    r"[ée]nergie\s+(?:cin[ée]tique|[ée]lastique)|moment\s+(?:de\s+force|d['’]inertie)|"
    r"freinage|acc[ée]l[ée]ration)\b|\d\s*(?:N[·⋅.]m|km/h|rad/s\b)",
    re.I,
)
GREETING = re.compile(r"(?:bonjour|salut|hello|hi|hey|thanks|thank you|merci|bonsoir|coucou)[\s!?.]*", re.I)
ACKNOWLEDGMENT = re.compile(
    r"(?:^|[.!?\n]\s*)(?:(?:r[ée]ponds?|r[ée]pondez)\s+(?:uniquement|juste|seulement)"
    r"(?:\s+par)?|(?:respond|reply)\s+(?:only|just)(?:\s+with)?)\s*[:：]?\s*"
    r"[«\"“']?\s*(?:ok|bien reçu|reçu|compris|noté|entendu|understood|noted|received)"
    r"\s*[»\"”']?[.!]?\s*$", re.I
)
UNSPECIFIED_HELP = re.compile(
    r"(?:(?:salut|bonjour)[, !]+)?(?:aide[ -]moi|(?:est-ce que )?(?:peux[- ]tu|tu (?:peux|pourrais)) m['’]aider|j['’]ai besoin d['’]aide)"
    r"\s+(?:en|(?:avec|pour) (?:les?|la|mes?|mon|ma|un exercice de))\s+"
    r"(?P<subject>math(?:s|ématiques?)?|physique|mécanique|mecanique|code|programmation)"
    r"(?:\s+(?:svp|stp|s['’]il (?:te|vous) pla[iî]t))?[\s!?.]*",
    re.I,
)
ENGLISH_HELP = re.compile(
    r"(?:(?:hi|hello|hey)[, !]+)?(?:(?:can|could|would) you )?(?:please )?"
    r"(?:help me|i need help|i need some help) (?:with|in) (?:my )?"
    r"(?P<subject>math(?:s|ematics)?|physics|mechanics|programming|coding|code)"
    r"(?: homework)?(?:,? please)?[\s!?.]*",
    re.I,
)
FORMAL_TASK = re.compile(
    r"\b(?:résous|résoudre|simplifie|factorise|dérive|intègre|solve|simplify|factorize|differentiate|integrate)\b.*(?:\d|[=∫∑√])", re.I
)


def _help_request(text):
    return UNSPECIFIED_HELP.fullmatch(text) or ENGLISH_HELP.fullmatch(text)


def clarification(messages):
    """Only intercept a generic opening, with no substantive user turn to refer to."""
    match = _help_request(messages[-1]["content"].strip())
    if not match or any(
        entry["role"] == "user"
        and not GREETING.fullmatch(entry["content"].strip())
        and not _help_request(entry["content"].strip())
        for entry in messages[:-1]
    ):
        return None
    subject = match["subject"].lower()
    if match.re is ENGLISH_HELP:
        if subject in ("code", "coding", "programming"):
            return "Sure. What are you trying to build? Paste your code or the error message if you have one."
        return "Sure. Share the problem or tell me which topic you’re working on. We can go through it step by step."
    if subject in ("code", "programmation"):
        return "Bien sûr. Qu’essaies-tu de faire ? Colle ton code ou le message d’erreur si tu en as un."
    return "Bien sûr. Envoie-moi l’énoncé ou dis-moi quel chapitre te pose problème. On peut le faire ensemble, étape par étape."


def route(profile, mode, messages):
    primary = profile["model"]
    fast = profile.get("fast_model")
    question = messages[-1]["content"]
    if not fast:
        return primary, "Un seul modèle validé pour cet ordinateur."
    if mode == "instant":
        return fast, "Le mode Instantané privilégie le modèle léger."
    if mode == "comfort" and _help_request(question.strip()):
        return fast, "La demande est générale ; le profil léger suffit."
    if (
        mode in ("reflect", "deep")
        or COMPLEX.search(question)
        or MECHANICS.search(question)
        or ARITHMETIC.search(question)
        or len(question) > 1600
    ):
        return primary, "La question ou le niveau d’effort justifie le profil principal."
    return fast, "Le profil léger suffit pour cet échange courant."


def estimate_effort(question):
    """A bounded, explainable estimate; never an assertion of model certainty."""
    text = question.lower().strip()
    if GREETING.fullmatch(text):
        return "instant", "Un échange court ne nécessite pas de calcul approfondi."
    if ACKNOWLEDGMENT.search(text) and not re.search(
        r"\b(?:si|vérifie|calcule|démontre|prouve|compare\s+ces|if|verify|calculate)\b", text
    ):
        return "instant", "Seul un accusé de réception est demandé pour ce tour."
    if _help_request(text):
        return "comfort", "Cette demande générale ne nécessite pas de raisonnement approfondi."
    if (
        len(text) <= 120
        and re.fullmatch(
            r"(?:c['’]est quoi|qu['’]est-ce (?:que|qu['’])|que veut dire|définis|définition de|what is|define)\s*[^?!.\n]{1,88}[?!.\s]*",
            text,
        )
        and not re.search(
            r"\b(?:et|puis|compare|démontre|prouve|calcule|pourquoi|comment|and|prove)\b|[=∫∑]",
            text,
        )
    ):
        return "instant", "Une définition courte peut recevoir une réponse directe."
    deep = re.search(
        r"\b(?:in depth|step by step|theorem|prove|proof|multiple constraints|optimi[sz]e)\b|"
        r"(en profondeur|approfondi|architecture|audit|démontre|démontr|preuve|stratégie|optimis|optimiser|théorème|plusieurs contraintes|étape par étape)",
        text,
    )
    if deep or len(text) > 4000:
        return "deep", "La demande comporte une analyse poussée ou plusieurs étapes."
    if (
        COMPLEX.search(text)
        or MECHANICS.search(text)
        or len(text) > 1100
        or ARITHMETIC.search(text)
        or FORMAL_TASK.search(text)
    ):
        return (
            "reflect",
            "Le calcul, le code ou la comparaison mérite une vérification plus attentive.",
        )
    if len(text) < 110 and re.search(
        r"(définis|définition|capitale|traduis|traduction|quelle heure|translate|translation|capital of|what time)", text
    ):
        return "instant", "La demande est courte et ciblée."
    return "comfort", "Un échange courant convient au profil équilibré."


def automatic_reflection_budget(tokens_per_second):
    """Reserve time for the visible answer in Automatic's intermediate mode."""
    if not isinstance(tokens_per_second, (int, float)) or not 1 <= tokens_per_second <= 1000:
        return 192
    return max(96, min(768, round(tokens_per_second * 12)))


def task_category(messages):
    """Transparent local intent estimate, complemented by measured category scores.

    Structural signals (fences, operators, units, conversation context) matter
    alongside language cues. This classifier is deliberately not called an LLM
    understanding or a certainty estimate.
    """
    text = messages[-1]["content"]
    if len(messages) > 1 and FOLLOWUP.search(text) and len(text) < 280:
        previous = preceding_task(messages)
        text = text + "\n" + previous[-2200:]
    if "```" in text or re.search(
        r"(?:^|\n)\s*(?:def |class |import |function |const |SELECT\s)", text, re.I
    ):
        return "code"
    if re.search(r"\d\s*(?:kg|N/m|m/s|joules?|newtons?|ohms?|volts?)", text, re.I):
        return "technical" if re.search(r"ohm|volt|ampère", text, re.I) else "mechanics"
    if MECHANICS.search(text):
        return "mechanics"
    if ARITHMETIC.search(text):
        return "numeric"
    if re.search(r"[=∫∑√]|\\(?:frac|int|sqrt)|\b(?:équation|théorème|démontr|equation|theorem|algebra|calculus)", text, re.I):
        return "math"
    if sum(len(item.get("content", "")) for item in messages) > 8000:
        return "long_context"
    if re.search(r"\b(traduis|traduire|traduction|translate)\b", text, re.I):
        return "translation"
    if re.search(r"\b(python|code|algorithme?|programmation|programming|debug)\b", text, re.I):
        return "code"
    if re.search(r"\b(logique|déduis|déduction|prémisse|logic|deduction|premise)\b", text, re.I):
        return "logic"
    return "prose"


FOLLOWUP = re.compile(
    r"^\s*(?:et si\b|et avec\b|pourquoi (?:ce|cette|tu)|reprends\b|vérifie (?:ce|ton|ta|le résultat)|continue\b|what if\b|why (?:that|this)\b)",
    re.I,
)


def preceding_task(messages):
    recent = [item["content"] for item in messages[-13:-1] if item["role"] == "user"]
    for content in reversed(recent):
        if not (FOLLOWUP.search(content) and len(content) < 280) and not GREETING.fullmatch(
            content.strip()
        ):
            return content
    return recent[-1] if recent else ""


def conversation_effort(messages):
    question = messages[-1]["content"]
    level, reason = estimate_effort(question)
    if len(messages) > 1 and FOLLOWUP.search(question) and level in ("instant", "comfort"):
        previous = preceding_task(messages)
        previous_level, _ = estimate_effort(previous)
        if previous_level in ("reflect", "deep"):
            return previous_level, "Cette relance reprend le problème technique du tour précédent."
    return level, reason
