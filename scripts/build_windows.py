"""Build NOMA with its verified official runtime and .NET launcher."""

import argparse
from pathlib import Path

from build_transparent import main

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--destination", type=Path)
    main(parser.parse_args().destination)
