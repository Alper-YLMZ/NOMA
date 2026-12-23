"""Delivery contracts exercised without starting a model or executing untrusted source."""

import base64
import csv
import io
import json
from pathlib import Path
import tempfile
import threading
import unittest

from backend.downloads import Cancelled
from backend.studio import Studio
from backend.studio_activity import StudioActivity
from backend.studio_catalog import suggestions
from backend.studio_checks import inspect_project, review_findings
from backend.studio_contracts import interfaces
from backend.studio_comments import insertion_request, insert_comment
from backend.studio_composition import architecture_schema, outline
from backend.studio_context import working_context
from backend.studio_page import page_source
from backend.studio_preview_state import PreviewState, checked_data, safe_export
from backend.studio_review import batches, command_review, extract, voting_schema
from backend.studio_tools import command
from backend.studio_writer import validate_resource


class DeliveryTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.studio = Studio(Path(directory.name)/"studio.sqlite3")
        self.state = self.studio.create("Projet de test")
        self.key = self.state["id"]

    def test_syntax_review_scope_matches_the_fixed_runner(self):
        files = {"module de test.py": "print('not run')", "other.py": "x = 1"}
        text = 'compile "module de test.py"'
        snapshot = command(files, text, "extended")
        self.assertEqual(list(snapshot["files"]), ["module de test.py"])
        review = command_review(text, snapshot)
        self.assertEqual(review.context["type"], "syntax-only")
        self.assertIn("/work/module de test.py", review.sources["module de test.py"])
        self.assertNotIn("other.py", str(review))
        self.assertNotIn("not run", str(review))
        self.assertIn("effect", voting_schema({}, True)["required"])
        with self.assertRaises(ValueError):
            command_review(text, {**snapshot, "python_argv":["/work/module de test.py"]})
        with self.assertRaises(ValueError):
            command_review(text, {**snapshot, "files":files})

    def test_a_named_workspace_does_not_prevent_later_conversations(self):
        for i in range(25):
            self.studio.create("Projet " + str(i))
        thread = self.studio.create("Travail sans dossier", unfiled=True)
        organized = self.studio.organize(thread["id"], 0, "Après la reprise")
        self.assertFalse(organized["unfiled"])
        self.assertEqual(self.studio.state(self.key)["title"], "Projet de test")
        self.assertEqual(len(self.studio.list()), 27)

    def test_web_interface_and_unresolved_endpoints(self):
        files = {
            "server.py": (
                "from flask import Flask, request, jsonify\napp = Flask(__name__)\n"
                "@app.post('/api/report')\ndef report():\n"
                "    obj = request.json\n    name = obj.get('label')\n"
                "    return jsonify({'record_id': name})\n"
            ),
            "client.js":"fetch('/api/absent')",
            "template.html":'<form id="contact"><input id="title" value="invisible"></form>',
            "unused.py":"import absent_module",
        }
        outline = " ".join(interfaces(files,["client.js"]))
        for field in ("POST /api/report","label","record_id","form#contact","input#title"):
            self.assertIn(field, outline)
        self.assertNotIn("invisible", outline)
        result = review_findings(files,[{"path":"client.js","content":files["client.js"]+";"}])
        self.assertIn("endpoint", {x["code"] for x in result["findings"]})
        self.assertIn("module", {x["code"] for x in result["outstanding"]})

    def test_form_controls_include_ids_and_names_without_values(self):
        files = {
            "template.html": (
                '<input id="line">'
                '<input name="quantity" value="secret-value" placeholder="placeholder-secret">'
                '<select name="mode" id="option">'
                '<option value="option-secret">Mode</option></select>'
                '<textarea name="notes">textarea-secret</textarea>'
                '<button name="action" value="button-secret">Send</button>'
                '<input type="hidden" name="csrf_token" value="hidden-secret">'
                '<input type="password" name="password" value="password-secret" '
                'placeholder="password-placeholder">'
                '<script>const token = "script-secret";</script>'
            ),
            "client.js": "fetch('/api/order')",
        }
        # Hidden/password field names are structural, like other submitted
        # field names; their values (and placeholders/script content) are not.
        self.assertEqual(
            interfaces(files, ["client.js"]),
            [
                "template.html · input#line, input[name=quantity], "
                "select#option[name=mode], textarea[name=notes], "
                "button[name=action], input[name=csrf_token], input[name=password]"
            ],
        )
        outline = " ".join(interfaces(files, ["client.js"]))
        for secret in (
            "secret-value",
            "placeholder-secret",
            "option-secret",
            "textarea-secret",
            "button-secret",
            "hidden-secret",
            "password-secret",
            "password-placeholder",
            "script-secret",
        ):
            self.assertNotIn(secret, outline)

    def test_idle_cannot_cancel_next_generation_or_another_project(self):
        activity = StudioActivity()
        event = threading.Event()
        with activity.track("alpha", "Plan"):
            ticket = activity.snapshot("alpha")["id"]
            self.assertIsNone(activity.snapshot("beta"))
            self.assertFalse(activity.cancel("beta",ticket))
            event.clear()
            activity.bind(event)
            self.assertTrue(activity.cancel("alpha",ticket))
            self.assertTrue(event.is_set())
            with self.assertRaises(Cancelled):
                activity.complete(lambda: self.fail("commit after cancel"))
        with activity.track("alpha","Relecture"):
            self.assertFalse(activity.cancel("alpha",ticket))
            self.assertEqual(activity.complete(lambda:"committed"),"committed")

    def test_storage_is_scoped_and_invalidated(self):
        def bucket(key,rev=0,entry="index.html"):
            return PreviewState(self.studio,key,rev,entry)
        one,second = bucket(self.key),bucket(self.key)
        _,version = one.read("storage")
        one.save("storage",{"zoom":"1.5"},version)
        with self.assertRaisesRegex(ValueError,"autre onglet"):
            second.save("storage",{"zoom":"2"},version)
        self.assertEqual(bucket(self.key).read("storage")[0],{"zoom":"1.5"})
        self.assertEqual(bucket(self.key,entry="new.html").read("storage")[0],{})
        self.assertEqual(bucket(self.studio.create("Indépendant")["id"]).read("storage")[0],{})
        self.studio.permissions(self.key,0,"read")
        with self.assertRaises(ValueError):
            one.read("storage")
        with self.assertRaises(ValueError):
            bucket(self.key,1).save("storage",{},version)

    def test_safe_file_exports_and_state_budget(self):
        for name,value in [("a.exe","fake"),("../x.csv","x"),("a.json","not json"),
                           ("data.csv", "x"*600000), ("x.html","abc")]:
            with self.assertRaises(ValueError):
                safe_export(name,value)
        csvdata = safe_export("tableau.csv","a;b;c;d\n=2*4; -2;@abcd;-2.50\n")
        row = list(csv.reader(io.StringIO(csvdata),delimiter=";"))[1]
        self.assertEqual(row, ["'=2*4","' -2","'@abcd","-2.50"])
        blob = base64.b64encode(b"SQLite format 3\0"+bytes(500)).decode()
        self.assertIsInstance(checked_data("sqlite",{"data.db":blob}),bytes)
        for obj in ({"../outside.db":blob},{"xxx.db":"AAAA"},{"data":"AAAA"}):
            with self.assertRaises(ValueError):
                checked_data("sqlite",obj)
        for value in ({"key":1}, {"key":"X"*550000}):
            with self.assertRaises(ValueError):
                checked_data("storage",value)

    def test_offline_page_injects_only_production_dependencies(self):
        plan = {"target":"browser","files":[{"path":p} for p in (
            "index.html","model.js","ui.js","styles.css","tests.js","model.test.js","spec/check.js"
        )]}
        initial = ('<!doctype html><html><head><title>Types &amp; couleurs</title>'
                   '<link rel="stylesheet" href="https://example.invalid/x"><style>p{}</style>'
                   '</head><body lang="fr"><p>Café &amp; thé</p>'
                   '<button onclick="init()">Créer</button><script>stale()</script></body></html>')
        text, removed = page_source("index.html",initial,plan)
        validate_resource("index.html",text,plan)
        self.assertEqual(len(removed),3)
        self.assertIn("Types &amp; couleurs",text)
        self.assertIn("Café &amp; thé",text)
        self.assertNotIn("init()",text)
        self.assertNotIn("stale()",text)
        self.assertNotIn("example.invalid",text)
        self.assertNotIn("test.js",text)
        self.assertEqual(text.count("<script"),2)
        self.assertLess(text.index("model.js"),text.index("ui.js"))
        self.assertIn("styles.css",text)
        with self.assertRaises(ValueError):
            validate_resource("ui.js",'const image = "https://example.invalid/a";',plan)
        validate_resource("ui.js",'document.createElementNS("http://www.w3.org/2000/svg","svg")',plan)

    def test_conflicts_in_scripts_respect_scope_and_entry_points(self):
        sources = {
            "index.html":'<script defer src="a.js"></script><script defer src="b.js"></script>',
            "a.js":"const VERSION = 1; function title(){const label='x'}",
            "b.js":"const VERSION = 1;",
            "c.js":"const VERSION = 1;",
        }
        self.assertEqual([x["code"] for x in inspect_project(sources)],["global"])
        sources["b.js"] = '(function(){const VERSION=2;})(); // const VERSION=42;\nconst label="const VERSION";'
        self.assertEqual(inspect_project(sources),[])
        sources["index.html"] = sources["index.html"].replace("defer",'type="module"')
        sources["b.js"] = sources["a.js"]
        self.assertEqual(inspect_project(sources),[])

    def test_unavailable_assets_methods_and_modules_are_identified(self):
        result = inspect_project({
            "app.py":'from flask import Flask, render_template\nfrom missing import check\n'
                     'from model import absent\napp=Flask(__name__)\n@app.get("/")\ndef index():\n'
                     '    return render_template("missing.html", x=undefined)\n',
            "model.py":"def existing(): return 42",
            "index.html":'<script src="logic.js"></script>',
            "game.game.js":"const item={start:[1,2]}; const p = {...item.start}; move(p.x,p.y);",
        })
        self.assertTrue({"module","symbol","template","undefined","asset","coordinates"}.issubset({i["code"] for i in result}))

    def test_changed_line_selection_with_small_context(self):
        source = "".join(f"const z{i} = {i};\n" for i in range(1500))
        result = working_context({"huge.js":source},["huge.js"],"Corriger",700,focus={"huge.js":1255})
        self.assertIn("z1254 = 1254",result["huge.js"]["extrait"])
        self.assertLessEqual(len(result["huge.js"]["extrait"]),700)
        with self.assertRaises(ValueError):
            working_context({"huge.js":source},["huge.js"],"Lire",focus={"huge.js":5000})

    def test_comment_request_preserves_every_original_line(self):
        files={"logic.py":"@decorator\ndef square(x):\n    return x*x\n"}
        req=insertion_request("Ajoute uniquement un commentaire avant la fonction square",files,list(files))
        result=insert_comment(req,json.dumps({"comment":"Calcule le carré."}),files)[0]["content"]
        self.assertEqual(result,"# Calcule le carré.\n"+files["logic.py"])
        with self.assertRaises(ValueError):
            insert_comment(req,json.dumps({"comment":"Texte\nsecond appel"}),files)
        self.assertIsNone(insertion_request("Modifie la fonction",files,list(files)))

    def test_batches_preserve_all_characters_and_require_real_evidence(self):
        files={"app.py":"def add(x):\n    return x+1\n"*450,"readme.md":"détails"*420}
        result=list(batches(files,1800))
        self.assertGreater(len(result),3)
        for path,source in files.items():
            self.assertEqual("".join(p["texte"] for batch in result for p in batch if p["fichier"]==path),source)
        batch=[{"fichier":"app.py","ligne":1,"texte":"@@ -1 +1,2 @@\n+# Calcule la somme\n def add(x):\n"}]
        def vote(reason,excerpt):
            return extract(json.dumps({"verdict":"revise","reason":reason,"evidence":excerpt}),batch,False)
        with self.assertRaisesRegex(ValueError,"supprimée"):
            vote("Le changement supprime un import.","Calcule")
        with self.assertRaisesRegex(ValueError,"n’existe pas"):
            vote("Le mauvais commentaire est visible.","import imaginary")
        self.assertIn("ligne 2",vote("Le commentaire décrit une autre opération.","Calcule")["check"])

    def test_retrieval_permits_rejection_and_independent_examples(self):
        brief="Un outil de réservation de postes par horaire dans un espace partagé."
        self.assertIn("reservations",suggestions(brief))
        self.assertIn("libre",architecture_schema(brief)["properties"]["family"]["enum"])
        self.assertIsNone(outline(json.dumps({"family":"libre"}),brief))
        self.assertEqual(suggestions("Calculatrice de cinétique en React et TypeScript"),[])
        self.assertEqual(suggestions("Crée un site WebGL avec modèle 3D."),[])
        self.assertIn("calculs",suggestions("Calculatrice d’énergie cinétique"))
        self.assertIn("analyse_csv",suggestions("Filtres de dates et moyennes des dépenses CSV"))
