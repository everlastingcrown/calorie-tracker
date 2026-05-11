#!/usr/bin/env bash
set -euo pipefail

echo "=== Environment Setup ==="
echo ""

npm ci --include=dev
npm run prepare

echo ""
echo "=== Setup complete! ==="
echo ""
echo "Available commands:"
echo "  npm run dev          — start the web dev server"
echo "  npm test             — run the test suite"
echo "  npm run lint         — lint with ESLint"
echo "  npm run format       — format with Prettier"
echo "  npm run type-check   — run TypeScript type checking"
