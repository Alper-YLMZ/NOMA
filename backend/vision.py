"""Optional vision manifests and strictly bounded, in-memory image validation."""

import base64
import colorsys
import io

from PIL import Image, ImageOps

PROJECTORS = {
    "ministral-3b": dict(
        file="mmproj-ministral3b-F16.gguf",
        size=840296608,
        sha256="5ddb0f568242657aa527c6dadafd5d0fd55438d68d7b40830dc502b8d7231b88",
        url="https://huggingface.co/unsloth/Ministral-3-3B-Instruct-2512-GGUF/resolve/7564922f37fa5bbb62b87f09a55c12f1f91d7a6a/mmproj-F16.gguf",
    ),
    "0.8b": dict(
        file="mmproj-qwen08-F16.gguf",
        size=204987232,
        sha256="56e4c6cfe73b0c82e3e82bc518d7591997e61d81f723fc41a586f4fa69ea2453",
        url="https://huggingface.co/unsloth/Qwen3.5-0.8B-GGUF/resolve/6ab461498e2023f6e3c1baea90a8f0fe38ab64d0/mmproj-F16.gguf",
    ),
}


def vision_candidate(profile, hardware, models):
    if not profile or hardware["ram"] < 7 * 1024**3 or hardware["available"] < 3.5 * 1024**3:
        return None
    installed = [profile.get("fast_model", {}), profile["model"]]
    return next((model for model in installed if model.get("id") in PROJECTORS), models["0.8b"])


def dominant_pixel_color(normalized):
    """Describe only a nearly uniform field of pixels, never infer an object's color."""
    with Image.open(io.BytesIO(base64.b64decode(normalized.split(",", 1)[1])), formats=("JPEG", "PNG", "WEBP")) as image:
        image.thumbnail((64, 64), Image.Resampling.BOX)
        pixels = [image.getpixel((x, y)) for y in range(image.height) for x in range(image.width)]
    rgb = tuple(sorted(pixel[i] for pixel in pixels)[len(pixels) // 2] for i in range(3))
    matching = sum(max(abs(a - b) for a, b in zip(pixel, rgb)) <= 20 for pixel in pixels)
    if matching < 0.8 * len(pixels):
        return ""
    hue, saturation, value = colorsys.rgb_to_hsv(*(c / 255 for c in rgb))
    if value < 0.12:
        name = "noir"
    elif saturation < 0.12:
        name = "blanc" if value > 0.91 else "gris"
    else:
        name = next(
            label
            for end, label in (
                (15, "rouge"),
                (45, "orange"),
                (70, "jaune"),
                (165, "vert"),
                (195, "cyan"),
                (255, "bleu"),
                (290, "violet"),
                (345, "rose ou magenta"),
                (361, "rouge"),
            )
            if 360 * hue < end
        )
    return f"Mesure locale des pixels : {matching / len(pixels):.0%} proches du RVB {rgb} ({name})."


def normalize_image(data):
    if (
        not isinstance(data, str)
        or not data.startswith(
            ("data:image/png;base64,", "data:image/jpeg;base64,", "data:image/webp;base64,")
        )
        or len(data) > 1600000
    ):
        raise ValueError(
            "Image invalide ou trop volumineuse. Utilisez une photo JPEG, PNG ou WebP de moins de 1 Mo après réduction."
        )
    try:
        decoded = base64.b64decode(data.split(",", 1)[1], validate=True)
        # Restrict decoder selection before inspection, even for mislabeled inputs.
        with Image.open(io.BytesIO(decoded), formats=("JPEG", "PNG", "WEBP")) as image:
            if image.width * image.height > 16_000_000:
                raise ValueError("Cette image est trop grande.")
            image = ImageOps.exif_transpose(image)
            if image.mode in ("RGBA", "LA") or "transparency" in image.info:
                alpha = image.convert("RGBA")
                image = Image.new("RGB", alpha.size, "white")
                image.paste(alpha, mask=alpha.getchannel("A"))
            else:
                image = image.convert("RGB")
            image.thumbnail((768, 768))
            output = io.BytesIO()
            image.save(output, format="JPEG", quality=82)
        return "data:image/jpeg;base64," + base64.b64encode(output.getvalue()).decode()
    except Exception as exc:
        raise ValueError("Le fichier ne peut pas être lu comme une image.") from exc
