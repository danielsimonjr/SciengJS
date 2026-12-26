"""Generate the project fixtures with the official netCDF C library and Python 3."""
import ctypes as c
import ctypes.util
from pathlib import Path

lib = c.CDLL(ctypes.util.find_library("netcdf"))
here = Path(__file__).resolve().parent
integer = c.c_int


def call(name, *args):
    result = getattr(lib, "nc_" + name)(*args)
    if result:
        raise RuntimeError(name, result)


def fixture(name, mode, single=False):
    file = integer()
    call("create", bytes(here / name), mode, c.byref(file))

    def dimension(label, length):
        dim = integer()
        call("def_dim", file, label.encode(), c.c_size_t(length), c.byref(dim))
        return dim.value

    def variable(label, kind, *dims):
        var = integer()
        call("def_var", file, label.encode(), kind, len(dims), (integer * len(dims))(*dims), c.byref(var))
        return var.value

    def attribute(var, key, text):
        call("put_att_text", file, var, key.encode(), c.c_size_t(len(text)), text.encode())

    def put(var, shape, data):
        sizes = c.c_size_t * len(shape)
        call("put_vara_double", file, var, sizes(), sizes(*shape), (c.c_double * len(data))(*data))

    t = dimension("time", 0)
    if single:
        var = variable("small", 1, t)
        call("enddef", file)
        put(var, [3], [7, 8, 9])
    else:
        x = dimension("x", 3)
        axis = variable("time", 6, t)
        temperature = variable("temperature", 3, t)
        grid = variable("grid", 5, t, x)
        spacing = variable("x", 4, x)
        extra = [variable("type" + str(kind), kind, x) for kind in ([1, 7, 8, 9, 10, 11] if mode == 32 else [1])]
        code = variable("code", 2, x)
        attribute(-1, "title", "Observation")
        attribute(axis, "units", "s")
        attribute(temperature, "long_name", "Air temperature")
        attribute(temperature, "units", "K")
        call("put_att_short", file, temperature, b"_FillValue", 3, c.c_size_t(1), c.byref(c.c_short(-999)))
        call("enddef", file)
        put(axis, [3], [0, 10, 20])
        put(temperature, [3], [280, -999, 300])
        put(grid, [3, 3], list(range(9)))
        put(spacing, [3], [4, 5, 6])
        for var in extra:
            put(var, [3], [10, 20, 30])
        call("put_var_text", file, code, b"ABC")
    call("close", file)


for version, mode in [(1, 0), (2, 512), (5, 32)]:
    fixture("classic%d.nc" % version, mode)
fixture("single.nc", 0, True)
