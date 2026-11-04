#!/usr/bin/env python3
"""Build the working Scratch project using Python 3.10+ (standard library only)."""
import argparse
from pathlib import Path
from ecosystem.project import generate

ROOT = Path(__file__).resolve().parent

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', type=Path, default=ROOT / 'bugs (1).sb3')
    parser.add_argument('--output', type=Path, default=ROOT / 'dist' / 'Evolving-Ecosystem.sb3')
    args = parser.parse_args()
    generate(args.source, args.output)
