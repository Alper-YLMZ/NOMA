"""Export Studio revisions as a self-contained Git bundle v2, entirely in memory."""

import hashlib
import io
import struct
import zlib


def bundle(revisions):
    objects = {}

    def add(kind, data):
        oid = hashlib.sha1(kind.encode() + b" " + str(len(data)).encode() + b"\0" + data).digest()
        objects.setdefault(oid, (kind, data))
        return oid

    def tree(children):
        entries = []
        for name, value in children.items():
            directory = isinstance(value, dict)
            mode = b"40000" if directory else b"100644"
            child = tree(value) if directory else add("blob", value.encode("utf-8"))
            path = name.encode("utf-8")
            entries.append(
                (path + (b"/" if directory else b""), mode + b" " + path + b"\0" + child)
            )
        return add("tree", b"".join(entry for _, entry in sorted(entries)))

    parent = None
    for files, revision, created in revisions:
        root = {}
        for path, content in files.items():
            directory = root
            parts = path.split("/")
            for name in parts[:-1]:
                directory = directory.setdefault(name, {})
            directory[parts[-1]] = content
        header = "tree " + tree(root).hex() + "\n"
        if parent:
            header += "parent " + parent.hex() + "\n"
        identity = f"NOMA Studio <studio@localhost> {int(created)} +0000\n"
        parent = add(
            "commit",
            (
                header
                + "author "
                + identity
                + "committer "
                + identity
                + f"\nStudio revision {revision}\n"
            ).encode(),
        )
    if parent is None:
        raise ValueError("Aucune révision à exporter.")
    pack = io.BytesIO()
    pack.write(b"PACK" + struct.pack(">II", 2, len(objects)))
    for kind, data in objects.values():
        size = len(data)
        first = ({"commit": 1, "tree": 2, "blob": 3}[kind] << 4) | (size & 15)
        size >>= 4
        while size:
            pack.write(bytes([first | 128]))
            first, size = size & 127, size >> 7
        pack.write(bytes([first]))
        pack.write(zlib.compress(data))
    payload = pack.getvalue()
    head = parent.hex().encode()
    return (
        b"# v2 git bundle\n"
        + head
        + b" refs/heads/main\n"
        + head
        + b" HEAD\n\n"
        + payload
        + hashlib.sha1(payload).digest()
    )
