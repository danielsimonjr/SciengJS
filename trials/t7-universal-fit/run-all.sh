#!/usr/bin/env bash
# Runs the fit check of the universal model against the 13 json schemas. The engine runs from the source of the repository.
set -euo pipefail
F="$(cd "$(dirname "$0")" && pwd)"
rm -rf "$F/samples" "$F/core"; mkdir -p "$F/samples" "$F/core"
cd "$F/../.."
bun "$F/gen.ts"; bun "$F/gen-cad.ts"; bun "$F/gen-opts.ts"
cd "$F"; bun check.ts; bun sanity.ts; bun stats.ts
