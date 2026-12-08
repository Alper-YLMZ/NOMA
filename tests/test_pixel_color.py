import base64
import io
import unittest

from PIL import Image

from backend.vision import dominant_pixel_color, normalize_image


class PixelColorTests(unittest.TestCase):
    def measure(self, image):
        stream = io.BytesIO()
        image.save(stream, format="PNG")
        data = "data:image/png;base64," + base64.b64encode(stream.getvalue()).decode()
        return dominant_pixel_color(normalize_image(data))

    def test_uniform_primary_and_neutral(self):
        for color, name in (("red", "rouge"), ("blue", "bleu"), ("gray", "gris")):
            with self.subTest(color=color):
                self.assertIn(name, self.measure(Image.new("RGB", (240, 80), color)))

    def test_mixed_colors_do_not_describe_the_scene(self):
        image = Image.new("RGB", (64, 64), "red")
        image.paste("blue", (32, 0, 64, 64))
        self.assertEqual(self.measure(image), "")
