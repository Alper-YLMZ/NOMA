"""Size retrieval probes against the active model's native tokenizer."""


def retrieval_cases(engine, cancel):
    from .downloads import Cancelled

    def prompt(rows, position, code):
        rows = list(rows)
        rows.insert(
            round(position * len(rows)), f"Le dossier demandé, PRISME, porte le code {code}."
        )
        return "\n".join(
            [
                "Registre des dossiers.",
                *rows,
                "Quel code porte PRISME ? Réponds uniquement par le code.",
            ]
        )

    def count(value):
        if cancel.is_set():
            raise Cancelled("Mesure du contexte interrompue.")
        return len(engine.json("/tokenize", {"content": value, "add_special": True})["tokens"])

    for fraction, position, code in (
        (0.25, 0, "VERVEINE"),
        (0.50, 0.5, "LILAS"),
        (0.75, 1, "SAUGE"),
    ):
        target = int(engine.context * fraction)
        lines = [
            f"Fiche {i:04d} : lot de vis, rayon {i % 23}, référence {i * 13 + 19}."
            for i in range(target // 3)
        ]
        low, high = 0, len(lines)
        while low < high:
            middle = (low + high + 1) // 2
            if count(prompt(lines[:middle], position, code)) <= target:
                low = middle
            else:
                high = middle - 1
        text = prompt(lines[:low], position, code)
        yield f"window_{int(100 * fraction)}", text, code.casefold(), count(text)
