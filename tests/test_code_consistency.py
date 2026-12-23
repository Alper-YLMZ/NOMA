import unittest

from backend.answer_code import checked_example
from backend.studio_checks import inspect_project
from backend.studio_context import only_selected, proposal_schema


def fenced(text):
    return "Voici :\n\x60\x60\x60python\n" + text + "\n\x60\x60\x60\n"


class AnswerTests(unittest.TestCase):
    def test_one_unused_argument_and_one_unbound_name(self):
        message = "Une courte fonction Python séparée."
        source = fenced(
            "def remise(montant, reduction):\n"
            "    # reductoin désigne le taux\n"
            "    print('échéance', reductoin)\n"
            "    return montant * (1 - reductoin)"
        )
        expected = source.replace(", reductoin)",", reduction)").replace("- reductoin)","- reduction)")
        self.assertEqual(checked_example(message,source),expected)
        for task in ("Recopie une fonction Python", "Explique cette fonction Python", "Autre chose",
                     "Une fonction Python\n\n---\nExtrait joint : doc"):
            self.assertEqual(checked_example(task,source),source)

    def test_ambiguous_names_and_unrelated_code_are_not_changed(self):
        for source in (
            "def f(distance, vitesse):return distnce",
            "def f(distance):return distance + distnce",
            "distnce = 2\ndef f(distance):return distnce",
            "def f(distance):return distnce + inconnu",
            "def f(distance):return distnce(",
            "def f(distance):return inconnu",
            "def f(distance):return [distnce for i in range(10)]",
            "def f(distance):return distnce\ndef g(distance):return distance",
            "def f(distance):return 'distnce'",
        ):
            answer = fenced(source)
            self.assertEqual(checked_example("Fonction Python",answer),answer)


class ContractTests(unittest.TestCase):
    def test_only_selected_is_about_paths(self):
        paths = ["static/script.js"]
        for task in ("Corrige uniquement le JavaScript sélectionné", "Uniquement dans script.js, corrige ceci",
                     "Only edit the selected file", "Ne modifie que le fichier. Corrige seulement ce fichier"):
            self.assertTrue(only_selected(task, paths))
        self.assertFalse(only_selected("Écoute uniquement sur 127.0.0.1.",paths))
        self.assertFalse(only_selected("Ajouter une option seulement après sauvegarde.",paths))
        schema = proposal_schema({"app.py":{"extrait":"x"}}, restricted=True)
        items = schema["properties"]["changes"]
        self.assertEqual(items["maxItems"],1)
        self.assertEqual(items["items"]["required"],["path","ancien","nouveau"])
        self.assertEqual(items["items"]["properties"]["path"]["enum"],["app.py"])

    def test_cross_file_required_fields(self):
        python = """
from flask import Flask, request
app=Flask(__name__)
@app.route('/api/notes', methods=['POST'])
def notes():
    payload=request.json
    n=payload.get('note')
    t=payload.get('title')
    color=payload.get('color','green')
    if not all([n,t]):
        return "absent",400
    return "ok"
"""
        def issues(data):
            js = 'fetch("/api/notes", {method:"POST",body: JSON.stringify({'+data+'})});'
            return {f["code"] for f in inspect_project({"app.py":python,"main.js":js})}
        self.assertIn("json-fields",issues("note"))
        for data in ('note, title:input.value','...options','note:"a,b",title'):
            self.assertNotIn("json-fields",issues(data))

    def test_missing_input_linked_to_the_active_page(self):
        page = '<form id="form"></form><script src="../static/form.js"></script>'
        js = 'const v = document.getElementById("title");send(v ? v.value : null);'
        def issues(source):
            return {f["code"] for f in inspect_project({"templates/index.html":page,"static/form.js":source})}
        self.assertIn("form-control",issues(js))
        self.assertNotIn("form-control",issues('const el=document.createElement("input");el.id="title";'+js))

    def test_quote_check(self):
        def issues(js):
            return {f["code"] for f in inspect_project({"main.js":js})}
        self.assertIn("quote",issues("log('l'atelier')"))
        for js in ("log(\"l'atelier\")","log('l\\'atelier')","// log('l'atelier')","const r=/l'atelier/;"):
            self.assertNotIn("quote",issues(js))
