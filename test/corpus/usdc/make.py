"""Write the project fixtures with OpenUSD 26.11. No data from other projects."""
from pathlib import Path
from pxr import Sdf, UsdUtils

here = Path(__file__).resolve().parent
for name in ["box-quads", "colours", "nested-transforms"]:
    layer = Sdf.Layer.FindOrOpen(str(here.parent / "usda" / (name + ".usda")))
    layer.Export(str(here / (name + ".usdc")))
UsdUtils.CreateNewUsdzPackage(str(here / "box-quads.usdc"), str(here / "binary.usdz"))

(here / "bad").mkdir(exist_ok=True)
for name, source in [
    ("reference", 'def Xform "world" (prepend references = @other.usdc@) {}'),
    ("animation", 'def Mesh "world" {\n    point3f[] points.timeSamples = {0: [(1, 2, 3)]}\n}'),
]:
    layer = Sdf.Layer.CreateAnonymous(".usda")
    layer.ImportFromString("#usda 1.0\n" + source + "\n")
    layer.Export(str(here / "bad" / (name + ".usdc")))

# OpenUSD sets the crate version once per process.
import os
import subprocess
import sys
subprocess.run([sys.executable, "-c",
                "from pxr import Sdf; import sys; Sdf.Layer.FindOrOpen(sys.argv[1]).Export(sys.argv[2])",
                str(here.parent / "usda" / "colours.usda"), str(here / "legacy.usdc")],
               env=dict(os.environ, USD_WRITE_NEW_USDC_FILES_AS_VERSION="0.7.0"), check=True)
