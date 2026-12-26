"""Write the project fixtures with NASA CDF 3.9.2 and SpacePy 0.8.0."""
from pathlib import Path
from spacepy import pycdf
import numpy as np

here = Path(__file__).resolve().parent
kinds = {"none": None, "rle": pycdf.const.RLE_COMPRESSION, "huff": pycdf.const.HUFF_COMPRESSION, "ahuff": pycdf.const.AHUFF_COMPRESSION, "gzip": pycdf.const.GZIP_COMPRESSION}
values = np.array([(i % 29) if i % 11 == 0 else 0 for i in range(2048)], dtype=np.int32)
for version in (3, 2):
    pycdf.lib.set_backward(version == 2)
    for name, kind in kinds.items():
        for whole in ([False, True] if kind is not None else [False]):
            file = here / ("v%d-%s-%s.cdf" % (version, "file" if whole else "var", name))
            if file.exists():
                continue
            with pycdf.CDF(str(file), "") as cdf:
                if whole:
                    cdf.compress(kind)
                cdf.attrs["TITLE"] = "Sample"
                data = cdf.new("density", type=pycdf.const.CDF_INT4)
                if not whole and kind is not None:
                    data.compress(kind)
                data.attrs["UNITS"] = "count"
                data[...] = values
            with pycdf.CDF(str(file)) as cdf:
                assert np.array_equal(cdf["density"][...], values)

pycdf.lib.set_backward(False)
file = here / "rebuild.cdf"
if not file.exists():
    values = np.arange(20000, dtype=np.int32) % 19
    with pycdf.CDF(str(file), "") as cdf:
        cdf.compress(pycdf.const.AHUFF_COMPRESSION)
        cdf.new("series", data=values, type=pycdf.const.CDF_INT4)
    with pycdf.CDF(str(file)) as cdf:
        assert np.array_equal(cdf["series"][...], values)
