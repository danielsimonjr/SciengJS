#!/usr/bin/env bash
# Independent PRC 8137 check for the fixed SciengJS corpus. Use only known, local examples.
set -euo pipefail
dir=$(mktemp -d "${RUNNER_TEMP:-${TMPDIR:-/tmp}}/prctools.XXXXXXXX")
trap 'rm -rf -- "$dir"' EXIT
revision=3a73c3571a795e63e4f682931d81a64e4e180a63
git -C "$dir" init -q
git -C "$dir" remote add origin https://github.com/vectorgraphics/asymptote.git
git -C "$dir" fetch -q --depth=1 --filter=blob:none origin "$revision"
git -C "$dir" checkout -q FETCH_HEAD -- prc
(
  cd "$dir/prc"
  g++ -O1 -Iinclude -std=c++17 -o "$dir/describe" \
    PRCTools/{bitData,inflation,iPRCFile,describePRC,describeMain}.cc PRCdouble.cc -lz
)
echo "Asymptote PRCTools $revision"
node scripts/3d/check-prc.mjs "${1:?expected the folder of PRC outputs}" "$dir/describe"
