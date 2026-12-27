#!/usr/bin/env bash
# Run the independent U3D sample implementation on the integration fixtures.
# Linux build requirements: Git, CMake, g++, libpng-dev, libjpeg-dev, zlib1g-dev.
set -euo pipefail
files=$(realpath "${1:?usage: check-u3d.sh DIRECTORY_OF_U3D_FILES}")
here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d "${RUNNER_TEMP:-/tmp}/scieng-u3d.XXXXXXXX")
trap 'rm -rf -- "$work"' EXIT
cd "$work"

revision=5c141d9f0d366357e2b7cf93af2eade284a334be
git init -q src
git -C src fetch -q --depth=1 https://github.com/ningfei/u3d.git "$revision"
git -C src checkout -q --detach FETCH_HEAD
test "$(git -C src rev-parse HEAD)" = "$revision"
echo "Checking with ningfei/u3d at $revision"
cp "$here/check-u3d.cpp" src/
cat >>src/CMakeLists.txt <<'CMAKE'

add_executable(check-u3d check-u3d.cpp)
target_link_libraries(check-u3d IFXCoreStatic ${CMAKE_DL_LIBS})
add_dependencies(check-u3d IFXCore IFXImporting IFXScheduling IFXExporting)
CMAKE

# This legacy reader predates C++17 and CMake 4.
cmake -S src -B build -DU3D_SHARED=ON -DCMAKE_POLICY_VERSION_MINIMUM=3.5 \
  -DCMAKE_BUILD_TYPE=Release -DCMAKE_CXX_STANDARD=11 \
  -DCMAKE_CXX_FLAGS_RELEASE='-O1 -g1 -DNDEBUG' \
  -DCMAKE_CXX_FLAGS='-fpermissive -Wno-narrowing -include cstdint -include cstring -include climits -include cstdlib -include cstdio -include cmath'
if ! cmake --build build --parallel 3 --target check-u3d >build.log 2>&1; then
  grep -i -C2 'error:' build.log | head -80 || true
  tail -40 build.log
  exit 1
fi

cd build
export U3D_LIBDIR="$PWD" LD_LIBRARY_PATH="$PWD${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
# Each process gets a clean scene and plugin state. The last fixture is the
# same USDC packed into USDZ and must also produce byte-identical output.
while read -r name parts triangles; do
  echo "Reading $name.u3d"
  stdbuf -o0 ./check-u3d "$files/$name.u3d" "$name" "$parts" "$triangles" || {
    gdb -batch -ex run -ex bt --args ./check-u3d "$files/$name.u3d" "$name" "$parts" "$triangles"
    exit 1
  }
done <<'FIXTURES'
cad 1 144
step 2 292
iges 1 12
brep 1 228
stl 1 12
glb 2 24
obj 2 24
3mf 3 36
usda 2 24
usdc 1 12
usdz 1 12
binary-package 1 12
FIXTURES
cmp "$files/usdc.u3d" "$files/binary-package.u3d"
