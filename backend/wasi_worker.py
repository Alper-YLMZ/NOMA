"""Private child entry point. User source is only ever parsed by CPython inside WASI."""

import json
from pathlib import Path
import sys


def main():
    root = Path(__file__).resolve().parents[1]
    guest = root / "studio-python"
    if not guest.is_dir():
        guest = root / "build/studio-python/guest"
        sys.path.insert(0, str(root / "build/studio-python/bindings"))
    import wasmtime as wasm

    spec = json.load(sys.stdin)
    config = wasm.Config()
    config.consume_fuel = True
    config.parallel_compilation = False
    engine = wasm.Engine(config)
    module = wasm.Module.from_file(engine, str(guest / "python.wasm"))
    store = wasm.Store(engine)
    store.set_limits(memory_size=128 * 1024**2, instances=2)
    store.set_fuel(50_000_000_000)
    wasi = wasm.WasiConfig()
    wasi.env = [("PYTHONHOME", "/runtime"), ("PYTHONPATH", "/work"), ("PYTHONIOENCODING", "utf-8")]
    wasi.argv = ["python", "-B", "-S", "-u", *spec["argv"]]
    wasi.preopen_dir(str(guest / "lib"), "/runtime/lib", False)
    wasi.preopen_dir(spec["workspace"], "/work", False)
    remaining = 24000

    def emit(chunk):
        nonlocal remaining
        if remaining > 0:
            received = chunk[:remaining]
            remaining -= len(received)
            sys.stdout.buffer.write(received)
            sys.stdout.buffer.flush()
        return len(chunk)

    wasi.stdout_custom = emit
    wasi.stderr_custom = emit
    store.set_wasi(wasi)
    linker = wasm.Linker(engine)
    linker.define_wasi()
    try:
        instance = linker.instantiate(store, module)
        instance.exports(store)["_start"](store)
    except wasm.ExitTrap as exit_status:
        return exit_status.code
    return 0


if __name__ == "__main__":
    try:
        code = main()
    except Exception as error:
        print("Studio WASI : " + str(error)[-1000:], file=sys.stderr)
        code = 1
    raise SystemExit(code)
