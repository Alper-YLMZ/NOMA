"""Prepare the pinned Python WASI runtime for a Windows source checkout."""

from build_transparent import ARTIFACTS, ROOT, archive_bytes, extract


def main():
    for name, folder in (
        ("python-3.15.2-wasi_sdk-33.zip", "guest"),
        ("wasmtime-51.0.0.whl", "bindings"),
    ):
        extract(archive_bytes(name, ARTIFACTS[name]), ROOT / "build/studio-python" / folder)


if __name__ == "__main__":
    main()

