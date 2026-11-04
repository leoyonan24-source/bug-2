#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
node --version
python3 --version
command -v chromium
# This retained helper directory belongs to the environment, not the checkout.
# The package lock pins browser peer dependencies and the smoke-test driver.
npm ci --ignore-scripts --no-audit --no-fund
if [ ! -f scratch-scratch-gui-15.3.0.tgz ]; then
  npm pack @scratch/scratch-gui@15.3.0 --json > gui-package-metadata.json
fi
python3 - <<'PY'
import base64, hashlib
from pathlib import Path
import tarfile
p = Path.cwd()
tgz = p / 'scratch-scratch-gui-15.3.0.tgz'
expected = 'sha512-Iaa4Su+CA8pnZiGmBuN6ezLwNK06cfnH9zmVVKdPxRbGWbOTHGcIZ92C2gsvi51ArbKfPwcHboTQC4N3vs+maQ=='
actual = 'sha512-' + base64.b64encode(hashlib.sha512(tgz.read_bytes()).digest()).decode()
if actual != expected:
    raise SystemExit('Scratch GUI artifact integrity check failed; do not use this archive')
with tarfile.open(tgz) as archive:
    archive.extractall(p / 'gui', members=[m for m in archive.getmembers()
        if m.name.startswith('package/dist/') or m.name in ('package/LICENSE', 'package/TRADEMARK')], filter='data')
for filename in ('index.html', 'server.py'):
    if not (p / filename).is_file():
        raise SystemExit('Retained environment helper is missing: ' + filename)
print('Pinned Scratch GUI distribution verified and prepared')
PY
cd ../..
if [ ! -f dist/Evolving-Ecosystem.sb3 ]; then
  python3 generate.py
fi
python3 -m ecosystem.validation dist/Evolving-Ecosystem.sb3
python3 -m unittest discover -s tests -v
