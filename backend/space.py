"""Inspect the current data directory without following links. Cleanup is opt-in and allowlisted."""

from collections import Counter
from contextlib import ExitStack
import hashlib
import json
import os
from pathlib import Path
import shutil
import stat
import time

from .downloads import sha256

WEEK = 7 * 86400
MAX_ENTRIES = 50_000


def ordinary(info):
    return not (stat.S_ISLNK(info.st_mode) or getattr(info,"st_file_attributes",0) & 0x400)


def inventory(root):
    root = Path(root)
    total = distinct = skipped = entries = 0
    count, seen = Counter(), set()
    queue = [root]
    while queue and entries<MAX_ENTRIES:
        folder = queue.pop()
        try:
            if not ordinary(folder.lstat()):
                skipped+=1
                continue
            with os.scandir(folder) as listing:
                for entry in listing:
                    entries+=1
                    if entries>MAX_ENTRIES:
                        break
                    path = Path(entry.path)
                    try:
                        info = path.lstat()  # Windows DirEntry.stat may have st_ino=0.
                    except OSError:
                        skipped += 1
                        continue
                    if not ordinary(info):
                        skipped+=1
                    elif stat.S_ISDIR(info.st_mode):
                        queue.append(path)
                    elif stat.S_ISREG(info.st_mode):
                        total+=info.st_size
                        ident=(info.st_dev,info.st_ino) if info.st_ino else path
                        if ident in seen:
                            continue
                        distinct+=info.st_size
                        seen.add(ident)
                        first=path.relative_to(root).parts[0]
                        group = {
                            "models":"models", "images":"images", "runtime":"runtime",
                            "studio-packs":"studio", "downloads":"downloads",
                            "diagnostics":"logs", "hardware-reports":"logs",
                        }.get(first,"studio" if first.startswith("studio.sqlite3") else "local")
                        count[group]+=info.st_size
        except OSError:
            skipped+=1
    return dict(logical_bytes=total,distinct_bytes=distinct,groups=dict(count),free_bytes=shutil.disk_usage(root).free,
                partial=bool(queue or skipped or entries>MAX_ENTRIES),skipped=skipped)


def candidates(catalogue):
    from .vision import PROJECTORS
    from .image_generation import CATALOGUE as IMAGES
    from .studio_web import PACK

    for model in (*catalogue["models"].values(), *PROJECTORS.values()):
        yield "models/"+model["file"], model, False
    for model in IMAGES["models"]:
        yield "images/models/"+model["file"], model, False
    for item in PACK:
        yield "studio-packs/flask-v1/"+item["file"], item, False
    for backend,spec in IMAGES["runtimes"].items():
        yield "images/"+backend+".zip",spec,True
    for backend,spec in catalogue["runtimes"].items():
        yield "downloads/llama-"+catalogue["runtime_version"]+"-"+backend+".zip",spec,True
        for index,dependency in enumerate(spec.get("dependencies",[])):
            yield f"downloads/{backend}-dependency-{index}.zip",dependency,True


def fingerprint(root,path):
    if not path.is_relative_to(root) or ".." in path.parts:
        return None
    try:
        folder=path.parent
        while True:
            if not ordinary(folder.lstat()):
                return None
            if folder == root:
                break
            if folder==folder.parent:
                return None
            folder=folder.parent
        info=path.lstat()
        if (not ordinary(info) or not stat.S_ISREG(info.st_mode) or info.st_nlink!=1
                or path.resolve().parent!=path.parent.resolve() or not path.resolve().is_relative_to(root.resolve())):
            return None
        return info.st_dev,info.st_ino,info.st_mtime_ns,info.st_size
    except (OSError,ValueError,RuntimeError):
        return None


def cleanup_set(root,catalogue):
    results={}
    for name,spec,archive in candidates(catalogue):
        for suffix in (("",".part") if archive else (".part",)):
            path=root/(name+suffix)
            meta=fingerprint(root,path)
            if not meta or not meta[-1]:
                continue
            if suffix and meta[2]/1e9 <= time.time()-WEEK and meta[-1]<spec["size"]:
                results[path]=(meta,None)
            if not suffix and meta[-1]==spec["size"]:
                results[path]=(meta,spec["sha256"])
    payload=sorted((p.relative_to(root).as_posix(),m) for p,(m,_) in results.items())
    version=hashlib.sha256(json.dumps(payload).encode()).hexdigest()
    return results,version


def manage(service, request):
    root=service.data.absolute()
    removed=0
    skipped=0
    if request.get("action")=="clean":
        if request.get("confirmed") is not True:
            raise ValueError("Confirmez le nettoyage des téléchargements.")
        with ExitStack() as stack:
            for lock in (service.job_lock, service.engine.lock, service.images.prepare_lock, service.web_projects.prepare_lock):
                if not lock.acquire(blocking=False):
                    raise ValueError("Une tâche est en cours. Attendez la fin avant de nettoyer les téléchargements.")
                stack.callback(lock.release)
            items,version=cleanup_set(root,service.catalogue)
            if version!=request.get("version"):
                raise ValueError("Le contenu a changé. Actualisez le bilan avant de confirmer.")
            for path,(meta,digest) in items.items():
                try:
                    if fingerprint(root,path)!=meta or (digest and sha256(path,service.closing)!=digest):
                        skipped+=1
                        continue
                    if fingerprint(root,path)!=meta:
                        skipped+=1
                        continue
                    path.unlink()
                    removed+=meta[-1]
                except OSError:
                    skipped+=1
    elif request.get("action")!="inspect":
        raise ValueError("Opération de stockage inconnue.")
    items,version=cleanup_set(root,service.catalogue)
    return {**inventory(root), "version":version,"removed_bytes":removed,"untouched":skipped,
            "cleanable_bytes":sum(m[-1] for m,_ in items.values()),"cleanable_count":len(items)}
