"""Conservative local hints for plain geometric diagrams and printed text.

No model output or OCR text is executed. Recognized text is always untrusted user data.
"""

from collections import Counter
import base64
import colorsys
import io
import os
import re
from pathlib import Path
import struct
import subprocess

from PIL import Image, ImageChops


def _color(rgb):
    h,s,v = colorsys.rgb_to_hsv(*[c/255 for c in rgb])
    if s<0.44 or v<0.3:
        return None
    return next(label for boundary,label in (
        (15,"rouge"), (42,"orange"), (69,"jaune"), (165,"vert"), (193,"cyan"),
        (254,"bleu"), (287,"violet"), (345,"magenta"), (361,"rouge")
    ) if h*360<boundary)


def _geometry(points):
    left = min(p[0] for p in points)
    right = max(p[0] for p in points)
    upper = min(p[1] for p in points)
    lower = max(p[1] for p in points)
    w, h = right-left+1, lower-upper+1
    if min(w,h)<14:
        return
    ratio = len(points)/(w*h)
    rows = Counter(y for x,y in points)
    samples = [rows[upper+round((h-1)*i/10)]/w for i in range(1,10)]
    if ratio>=.972:
        shape = "carré" if abs(w-h)<=.035*max(w,h) else "rectangle"
    elif .74<=ratio<=.829 and min(samples[3:6])>.915 and max(samples[0],samples[-1])<.77:
        shape = "cercle" if abs(w-h)<.06*max(w,h) else "ellipse"
    elif .462<=ratio<=.555 and min(
        max(abs(v-(i+1)/10) for i,v in enumerate(samples)),
        max(abs(v-(9-i)/10) for i,v in enumerate(samples))
    ) < .075:
        shape = "triangle"
    else:
        return
    return (left,upper,right,lower),shape


def geometric_shapes(source):
    """Match only large connected single-color areas on a plain light field."""
    image = source.convert("RGB")
    image.thumbnail((380,380),Image.Resampling.BOX)
    w,h=image.size
    if min(w,h)<32:
        return []
    background = image.getpixel((0,0))
    if min(background)<195 or max(background)-min(background)>45:
        return []
    diff = ImageChops.difference(Image.new("RGB",image.size,background),image)
    if sum(diff.convert("L").histogram()[:19]) < w*h*.45:
        return []
    hue, saturation, value = image.convert("HSV").split()
    mask = ImageChops.multiply(saturation.point(lambda s:255 if s>=94 else 0),
                               value.point(lambda v:255 if v>=76 else 0))
    pixels = image.load()
    remaining = {(i%w,i//w) for i,yes in enumerate(mask.tobytes()) if yes}
    occupied = len(remaining)
    known = 0
    shapes = []
    while remaining:
        group = [remaining.pop()]
        for x,y in group:
            for p in ((x-1,y),(x+1,y),(x,y-1),(x,y+1)):
                if p in remaining:
                    group.append(p)
                    remaining.remove(p)
        if len(group)<max(68,w*h*.004):
            continue
        rgb = tuple(round(sum(pixels[p][i] for p in group)/len(group)) for i in range(3))
        name=_color(rgb)
        bounds=_geometry(group)
        if not bounds or not name:
            return []
        uniform = sum(all(abs(a-b)<25 for a,b in zip(pixels[p],rgb)) for p in group)
        if uniform < .84*len(group):
            return []
        box,shape = bounds
        shapes.append({"box":box,"shape":shape, "color":name})
        known+=len(group)
    shapes.sort(key=lambda r:r["box"][0])
    if (known<.94*occupied or not 1<=len(shapes)<=12
        or any(a["box"][2]>=b["box"][0] for a,b in zip(shapes,shapes[1:]))):
        return []
    return shapes


def _without_solids(image, shapes):
    """Keep achromatic lettering. Saturated diagram regions resemble text to OCR."""
    if not shapes:
        return image
    rgb=image.convert("RGB")
    small=rgb.copy()
    small.thumbnail((380,380),Image.Resampling.BOX)
    sx,sy=rgb.width/small.width,rgb.height/small.height
    for shape in shapes:
        x1,y1,x2,y2=shape["box"]
        rect=(max(0,int(x1*sx)-2), max(0,int(y1*sy)-2),
              min(rgb.width,int((x2+1)*sx)+2),min(rgb.height,int((y2+1)*sy)+2))
        area=rgb.crop(rect)
        mask=area.convert("HSV").getchannel("S").point(lambda x:255 if x>=40 else 0)
        rgb.paste((255,255,255),rect,mask)
    return rgb


def printed_text(image):
    if os.name!="nt":
        return ""
    root = Path(__file__).resolve().parents[1]
    helper = root/"Noma.Ocr.exe" if root.name=="app" else root/"build/ocr/Noma.Ocr.exe"
    if not helper.is_file():
        return ""
    # The worker receives only raw pixels. Do not send a file name or any user metadata.
    plane = image.convert("L")
    plane.thumbnail((900,900))
    plane = plane.resize((plane.width*2,plane.height*2),Image.Resampling.LANCZOS)
    payload = struct.pack("<ii",*plane.size)+plane.tobytes()
    try:
        job = subprocess.run([str(helper)], input=payload, stdout=subprocess.PIPE,
                             stderr=subprocess.DEVNULL,timeout=6,creationflags=subprocess.CREATE_NO_WINDOW)
        if job.returncode==0 and len(job.stdout)<4096:
            return " ".join(job.stdout.decode("utf8").split())[:900]
    except (OSError,ValueError,subprocess.TimeoutExpired):
        pass
    return ""


def image_evidence(normalized, *, ocr=False):
    data = base64.b64decode(normalized.partition(",")[2], validate=True)
    with Image.open(io.BytesIO(data), formats=("JPEG", "PNG", "WEBP")) as image:
        shapes=geometric_shapes(image)
        text=printed_text(_without_solids(image, shapes)) if ocr else ""
    result={}
    if shapes:
        result["formes mesurées de gauche à droite"]=[r["shape"]+" "+r["color"] for r in shapes]
    if text:
        result["texte OCR"]=text
    return result


_TRANSCRIPTION = re.compile(
    r"\b(?:texte|lire|écrit|recopi\w*|numéro|référence|inscription|code|ocr|transcri\w*|text|read)\b",re.I
)
_SHAPES = re.compile(r"\b(?:formes?|figures?|(?:disposition|ordre) des éléments)\b", re.I)


def reads_text(question):
    return bool(_TRANSCRIPTION.search(question))


def measured_description(question, normalized):
    """Narrow automatic tool for flat diagram inventories, never a generic photo caption."""
    if len(question)>420:
        return None
    text_requested=reads_text(question)
    shapes_requested=bool(_SHAPES.search(question))
    text_only = text_requested and not shapes_requested and bool(re.fullmatch(
        r"(?:peux.tu |merci de |svp )?(?:recopie[rz]?|transcri\w*|lis|extrais|extraire|c[’']est quoi|quel est)"
        r" (?:exactement |uniquement |simplement )?(?:le |la |l[’'])?(?:texte|référence|numéro|inscription)"
        r"(?: (?:sur |visible |dans |de |du |cette |ce |la |l[’']|image|photo|scan|document|joint|ici|\?|\.)+)?[?.! ]*",
        question.strip(),re.I
    ))
    if (not (shapes_requested or text_only)
        or not text_only and not re.search(r"\b(?:décri\w*|décr\w*|liste\w*|nomme\w*|identifi\w*|quelles?)\b",question,re.I)
        or re.search(r"\b(?:expli\w*|justifi\w*|calcu\w*|analys\w*[- ]moi|pourquoi|surface|aire|taille|"
                     r"longueur|compar\w*|classe\w*|mesure\w*|trie\w*|tradui\w*|rédig\w*|"
                     r"géométrie|diamètre|périmètre|combien|entre|plus|moins|"
                     r"json|tableau|narr\w*|anglais|describe|list|droite à gauche)\b",question,re.I)):
        return None
    result=image_evidence(normalized,ocr=text_requested)
    shapes=result.get("formes mesurées de gauche à droite")
    text=result.get("texte OCR")
    if (shapes_requested and not shapes) or (text_requested and (not text or len(text)>=900)):
        return None
    # Values from segmentation are internal fixed labels. OCR is untrusted: quote as literal.
    lines=[]
    if shapes_requested:
        lines=["**Formes de gauche à droite**" if len(shapes)>1 else "**Forme détectée**",""]
        lines.extend(f"{i}. {label.capitalize()}" for i,label in enumerate(shapes,1))
    if text:
        marker=chr(96)*(1+max([len(m) for m in re.findall(chr(96)+r"+",text)] or [0]))
        lines.extend(["", "**Texte lu sur l’image**", "", marker+" "+text+" "+marker])
    return "\n".join(lines).strip()
