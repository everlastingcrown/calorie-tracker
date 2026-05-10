#!/usr/bin/env bash
set -euo pipefail

echo "=== Environment Setup ==="
echo ""

npm ci --include=dev

echo ""
echo "=== Setup complete! ==="
