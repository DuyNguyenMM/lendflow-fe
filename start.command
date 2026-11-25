#!/bin/bash
# Double-click to start the LendFlow customer app at http://localhost:5101
cd "$(dirname "$0")" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$HOME/.nvm/versions/node/$(ls "$HOME/.nvm/versions/node" 2>/dev/null | tail -1)/bin:$PATH"
if ! command -v node >/dev/null; then echo "Node.js 20+ is required: https://nodejs.org"; read -r; exit 1; fi
corepack enable 2>/dev/null || true
command -v pnpm >/dev/null || npm install -g pnpm@10
[ -d node_modules ] || pnpm install
(sleep 4 && open http://localhost:5101) &
pnpm dev:customer
