#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
python -m pip install -r requirements.txt
npm --prefix ../Frontend ci --include=dev --no-audit --no-fund
npm --prefix ../Frontend run build
