from pathlib import Path
from types import SimpleNamespace
import json
import tempfile
import unittest

from PIL import Image, ImageDraw

from backend.diagram import geometric_shapes
from backend.organization import propose, folder_label
from backend.storage import Storage
from backend.titles import provisional_title


def messages(text):
    return [{"role":"user", "content":text}]


class LocalAssistanceTests(unittest.TestCase):
    def test_title_without_path_attachment_or_manual_override(self):
        for text in ("Bonjour", r"Mon dossier C:\secret", "Radio @anonyme", "Voici mon mot de passe"):
            self.assertIsNone(provisional_title(messages(text)))
        text = "Peux-tu étudier les leviers ?\n--- Pièce jointe : marqueur-confidentiel-749"
        self.assertEqual(provisional_title(messages(text)), "Étudier les leviers")
        with tempfile.TemporaryDirectory() as root:
            store = Storage(Path(root)/"test.db")
            chat = store.save_chat({"messages":messages(text)})
            label = provisional_title(store.chat(chat["id"])["messages"])
            self.assertTrue(store.label_temporary_chat(chat["id"],label))
            self.assertEqual(store.chat(chat["id"])["title"],label)
            store.edit_chat(chat["id"], {"title":"Projet"})
            self.assertFalse(store.label_temporary_chat(chat["id"],"Test forcé"))

    def test_folders_are_scoped_batched_and_reversible(self):
        with tempfile.TemporaryDirectory() as root:
            store = Storage(Path(root)/"test.db")
            ids = [store.save_chat({"messages":messages(f"Courroies {i}\n--- Pièce jointe : marqueur-confidentiel-749")})["id"]
                   for i in range(13)]
            saved = store.create_folder("Mécanique")
            store.edit_chat(ids[0], {"folder":saved})
            sizes = []

            def chat(request, emit, *, response_schema, personalize):
                self.assertFalse(personalize)
                self.assertNotIn("marqueur-confidentiel-749",str(request))
                keys = response_schema["required"]
                sizes.append(len(keys))
                emit("token",{"text":json.dumps({k:"mécanique" for k in keys})})
                return {"finish":"stop"}

            plan = propose(SimpleNamespace(store=store,chat=chat))
            self.assertEqual(sizes,[8,4])
            self.assertEqual(plan["count"],12)
            self.assertEqual(plan["groups"][0]["name"],"Mécanique")
            self.assertNotIn(ids[0],plan["groups"][0]["chats"])
            self.assertEqual(store.apply_organization(plan["groups"]),12)
            store.edit_chat(ids[1], {"folder":saved})
            store.undo_organization()
            self.assertTrue(all(c["folder_source"]=="manual" for c in store.chats()))
            self.assertEqual({c["id"] for c in store.chats() if c["folder"]},set(ids[:2]))

    def test_reject_unsafe_and_unrelated_folder_data(self):
        for text in ("Nom\nDeuxième", "https://example.test", "abc@example.test", "X"*34, {}, None):
            self.assertEqual(folder_label(text),"")

    def test_shapes_ordered_from_pixels_with_changed_palette(self):
        pic = Image.new("RGB",(280,115),"white")
        draw = ImageDraw.Draw(pic)
        draw.polygon([(10,86),(46,16),(82,86)],fill="#174ce5")
        draw.rectangle((94,20,178,80),fill="#f88700")
        draw.ellipse((193,20,261,88),fill="#bd1d14")
        self.assertEqual([(s["shape"],s["color"]) for s in geometric_shapes(pic)],
                         [("triangle","bleu"),("rectangle","orange"),("cercle","rouge")])
        self.assertEqual(geometric_shapes(pic.transpose(Image.Transpose.ROTATE_90)),[])
        self.assertEqual(geometric_shapes(Image.new("RGB",(360,160),"#ff0000")),[])
