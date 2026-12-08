import tempfile
import unittest
from pathlib import Path

from backend.storage import Storage
from backend.titles import clean_title, title_prompt


class TitleTests(unittest.TestCase):
    def test_title_validation_rejects_generic_or_instructional_output(self):
        self.assertEqual(clean_title("Titre : Simulation d'un robot bipède"), "Simulation d'un robot bipède")
        for value in ("Nouvelle discussion", "Bonjour", "Titre\nAutre", "https://example.com", "<script>test</script>"):
            self.assertIsNone(clean_title(value))

    def test_title_prompt_uses_context_without_images(self):
        prompt = title_prompt([
            {"role": "user", "content": "Bonjour", "images": ["private image"]},
            {"role": "assistant", "content": "Bonjour"},
            {"role": "user", "content": "Je cherche le régime continu d'un moteur"},
        ])
        self.assertIn("régime continu", prompt)
        self.assertNotIn("private image", prompt)

    def test_manual_title_survives_saves_and_automatic_rename(self):
        with tempfile.TemporaryDirectory() as root:
            store = Storage(Path(root) / "test.db")
            chat = store.save_chat({"messages": [{"role": "user", "content": "Message privé"}]})
            self.assertEqual(chat["title"], "Nouvelle discussion")
            self.assertTrue(store.set_generated_title(chat["id"], "Révision du régime continu"))
            store.edit_chat(chat["id"], {"title": "Mon titre personnel"})
            store.save_chat({"id": chat["id"], "messages": [{"role": "user", "content": "Suite"}]})
            self.assertFalse(store.set_generated_title(chat["id"], "Titre du modèle"))
            self.assertEqual(store.chat(chat["id"])["title"], "Mon titre personnel")
            self.assertTrue(store.set_generated_title(chat["id"], "Titre demandé explicitement", force=True))

    def test_manual_folder_cannot_be_moved_by_model_plan(self):
        with tempfile.TemporaryDirectory() as root:
            store = Storage(Path(root) / "test.db")
            chat = store.save_chat({"messages": [{"role": "user", "content": "Sujet"}]})
            folder = store.create_folder("Mécanique")
            store.edit_chat(chat["id"], {"folder": folder})
            with self.assertRaises(ValueError):
                store.apply_organization([{"name": "Autre", "chats": [chat["id"]]}])
            self.assertEqual(store.chats()[0]["folder"], folder)
            self.assertEqual(len(store.folders()), 1)


if __name__ == "__main__":
    unittest.main()
