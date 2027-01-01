import unittest

from backend.studio_checks import inspect_project, review_findings
from backend.studio_review import proposal_review


class StudioLanguageTests(unittest.TestCase):
    def test_findings_keep_their_identity_and_severity_in_both_languages(self):
        files = {
            "app.py": "print(missing_name)",
            "index.html": '<script src="first.js"></script><script src="second.js"></script>',
            "first.js": "const SHARED = 1;",
            "second.js": "const SHARED = 2;",
        }
        issues = {row["code"]: row for row in inspect_project(files)}
        self.assertIn("Nom non défini", issues["undefined"]["message"])
        self.assertEqual(issues["undefined"]["message_en"], "Undefined name or missing import: missing_name.")
        self.assertEqual(issues["undefined"]["severity"], "error")
        self.assertIn("Conflit de portée pour SHARED", issues["global"]["message"])
        self.assertIn("Scope conflict for SHARED", issues["global"]["message_en"])
        self.assertEqual(issues["global"]["severity"], "warning")
        checks = review_findings(files, [{"path": "app.py", "content": files["app.py"]}])
        self.assertEqual(checks["findings"], [issues["undefined"]])
        self.assertEqual(checks["outstanding"], [issues["global"]])

    def test_review_uses_each_finding_once_and_preserves_its_translation(self):
        changes = [{"path": "demo.py", "diff": "+print(missing)", "content": "print(missing)"}]
        checks = review_findings({}, changes)
        review = proposal_review(
            {"files": {}}, {"summary": "demo", "changes": changes, "checks": checks}
        )
        self.assertEqual(len(review.context["constats"]), 1)
        fact = review.context["constats"][0]
        self.assertNotIn("message_en", fact)
        self.assertEqual(fact["message"], checks["findings"][0]["message"])
        self.assertIn("message_en", checks["findings"][0])
