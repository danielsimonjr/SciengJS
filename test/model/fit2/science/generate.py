"""Optional size probes. Use the writers of the pinned corpus outside CI.

Run these commands from the repository root with CPython 3.12 on Linux.
Use a new virtual environment outside the checkout.

    python3.12 -m venv /tmp/fit2-writers
    /tmp/fit2-writers/bin/python -m pip install --only-binary=:all: -r test/model/fit2/science/requirements.txt
    SCIENG_SIZE_PYTHON=/tmp/fit2-writers/bin/python bun test test/model/fit2/science-size.test.ts
"""
import os
from pathlib import Path
import sys

import numpy as np

kind, source, output, size = sys.argv[1:]
target = int(size)
out = Path(output)
os.environ["HOME"] = str(out.parent)

if kind == "cdf":
    from spacepy import pycdf

    pycdf.lib.set_backward(False)
    with pycdf.CDF(source, readonly=True) as original:
        values = original["series"][...]

    def write(count):
        with pycdf.CDF(str(out), "") as dest:
            dest.compress(pycdf.const.AHUFF_COMPRESSION)
            dest.new("series", data=np.resize(values, count), type=pycdf.const.CDF_INT4)

elif kind == "hdf5":
    import h5py

    with h5py.File(source, "r") as original:
        image = original["scan/image"]
        values = image[:]
        chunks = image.chunks
        level = image.compression_opts

    def write(count):
        with h5py.File(source, "r") as original, h5py.File(out, "w", libver="earliest") as dest:
            group = dest.create_group("scan")
            for key in ("line", "small"):
                original.copy("scan/" + key, group)
            group.create_dataset("image", data=np.resize(values, (count, 4)), chunks=chunks,
                                 compression="gzip", compression_opts=level, shuffle=True)

elif kind == "netcdf4":
    from netCDF4 import Dataset

    with Dataset(source) as original:
        field = original["temperature"]
        values = field[:].data
        chunks = field.chunking()
        units = field.units

    def write(count):
        with Dataset(out, "w", format="NETCDF4") as dest:
            dest.createDimension("row", count)
            dest.createDimension("column", 4)
            data = dest.createVariable("temperature", "i2", ("row", "column"),
                                       zlib=True, chunksizes=chunks)
            data.units = units
            data[:] = np.resize(values, (count, 4))
else:
    raise ValueError(kind)

# Estimate the next count from the last file. Keep the closest file below
# the target. The writer controls block allocation and compression.
count = {"cdf": target, "hdf5": target // 65, "netcdf4": target // 22}[kind]
best = None
low, high = 0, None
for attempt in range(16):
    out.unlink(missing_ok=True)
    write(count)
    length = out.stat().st_size
    if length <= target:
        if best is None or len(best) < length:
            best = out.read_bytes()
        low = count
        if length >= target * 0.995:
            break
    else:
        high = count
    if high is not None and high <= low + 1:
        break
    estimate = round(count * target / length)
    if high is not None and not low < estimate < high:
        estimate = (low + high) // 2
    count = max(low + 1, estimate)
if best is None:
    raise ValueError("the source is larger than the target")
out.write_bytes(best)
