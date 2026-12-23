"""Exclude Pillow's unused ImageMath code in all Windows distributions."""

from pathlib import PurePosixPath


def is_image_math(member):
    path = PurePosixPath(str(member).replace("\\", "/").lower())
    return path.name.split(".", 1)[0] in {"imagemath", "_imagingmath"}


def check_image_modules(members):
    """Fail closed if a Windows build includes the module or loses its actual codecs."""
    names = {str(name).replace("\\", "/").lower() for name in members}
    if any(is_image_math(name) for name in names):
        raise ValueError("Unexpected Pillow ImageMath module in the distribution")
    expected = {"image.py", "imagechops.py", "imageops.py", "jpegimageplugin.py",
                "pngimageplugin.py", "webpimageplugin.py"}
    if not expected.issubset({name.rsplit("/", 1)[-1] for name in names if "/pil/" in "/" + name}):
        raise ValueError("Incomplete Pillow image support")
