"""Supply the shader resources missing from the usd-core 25.5.1 wheel (OpenUSD issue 3983)."""
from pathlib import Path
from urllib.request import urlopen

from pxr import Plug, Usd

if Usd.GetVersion() != (0, 25, 5):
    raise RuntimeError("Use the OpenUSD release that matches the shader definitions")
revision = "1595c62ea8381b5b22eb8621afc8652f89b6136d"  # v25.05.01
for name, directory in [("usdHydra", "usdHydra"), ("usdShaders", "plugin/usdShaders")]:
    plugin = Plug.Registry().GetPluginWithName(name)
    if not plugin:
        continue
    extra = ["empty"] if name == "usdHydra" else ["previewSurface", "uvTexture", "primvarReader", "transform2d"]
    for file in ["shaderDefs.usda"] + [s + ".glslfx" for s in extra]:
        destination = Path(plugin.resourcePath) / "shaders" / file
        if destination.exists():
            continue
        url = f"https://raw.githubusercontent.com/PixarAnimationStudios/OpenUSD/{revision}/pxr/usd/{directory}/shaders/{file}"
        with urlopen(url, timeout=30) as response:
            data = response.read()
        destination.parent.mkdir(parents=True, exist_ok=True)
        destination.write_bytes(data)
