"""Original fixtures. Run with Python, h5py, numpy and netCDF4. No external data."""
import os
from pathlib import Path
import h5py
import numpy as np
from netCDF4 import Dataset

os.chdir(Path(__file__).parent)
values = np.arange(12, dtype="i2").reshape((3, 4))
for version, bound in [(0, "earliest"), (2, "v108"), (3, "v110")]:
    with h5py.File(f"v{version}.h5", "w", libver=(bound, "latest")) as f:
        g = f.create_group("scan")
        g["line"] = np.array([1, 4, -2], dtype=">f8")
        g["line"].attrs["units"] = np.bytes_("s")
        g.create_dataset("image", data=values, chunks=(2, 2), compression="gzip", shuffle=True)
        loc = h5py.h5p.create(h5py.h5p.DATASET_CREATE)
        loc.set_layout(h5py.h5d.COMPACT)
        h5py.h5d.create(g.id, b"small", h5py.h5t.STD_I16LE,
                        h5py.h5s.create_simple(values.shape), dcpl=loc).write(h5py.h5s.ALL, h5py.h5s.ALL, values)
with h5py.File("cycle.h5", "w") as f:
    f["loop"] = f["/"]
with h5py.File("external.h5", "w") as f:
    f["path"] = h5py.ExternalLink("other.h5", "/data")
with h5py.File("filter.h5", "w") as f:
    f.create_dataset("data", data=values, fletcher32=True)
with Dataset("example.nc", "w", format="NETCDF4") as f:
    f.createDimension("row", 3)
    f.createDimension("column", 4)
    data = f.createVariable("temperature", "i2", ("row", "column"), zlib=True)
    data.units = "K"
    data[:] = values

# A non-default B-tree split value selects the version 1 superblock.
import ctypes
lib = ctypes.CDLL(h5py.h5.__file__)
creation = h5py.h5p.create(h5py.h5p.FILE_CREATE)
assert lib.H5Pset_istore_k(ctypes.c_int64(creation.id), 64) == 0
access = h5py.h5p.create(h5py.h5p.FILE_ACCESS)
access.set_libver_bounds(0, 1)
with h5py.File(h5py.h5f.create(b"v1.h5", fcpl=creation, fapl=access)) as f:
    f["data"] = values
with h5py.File("single.h5", "w", libver=("v110", "latest")) as f:
    f.create_dataset("packed", data=values, chunks=values.shape, compression="gzip")
    f.create_dataset("raw", data=values, chunks=(2, 2))
