"""Check the packaged layer with OpenUSD and compare it with the input meshes."""
import json
import math
from pathlib import Path
import struct
import sys
from zipfile import ZipFile, ZIP_STORED

from pxr import Usd, UsdGeom, UsdShade, UsdUtils


def check_mesh(mesh, part):
    """Compare the mesh connectivity, colours and material assignments with the expected part."""
    points = mesh.GetPointsAttr().Get()
    assert len(points) == part["vertices"]
    assert list(mesh.GetFaceVertexCountsAttr().Get()) == [3] * part["triangles"]
    indices = mesh.GetFaceVertexIndicesAttr().Get()
    assert len(indices) == 3 * part["triangles"] and 0 <= min(indices) <= max(indices) < len(points)
    binding = UsdShade.MaterialBindingAPI(mesh)
    subsets = binding.GetMaterialBindSubsets()
    colours = mesh.GetDisplayColorAttr().Get()
    assert len(colours) == (part["triangles"] if subsets else 1)
    targets = {tuple(s.GetIndicesAttr().Get()): s for s in subsets} if subsets else {tuple(range(part["triangles"])): mesh}
    assert len(targets) == len(part["groups"])
    for group in part["groups"]:
        target = targets[tuple(group["triangles"])]
        material, _ = UsdShade.MaterialBindingAPI(target).ComputeBoundMaterial()
        shader, _, _ = material.ComputeSurfaceSource()
        assert shader.GetIdAttr().Get() == "UsdPreviewSurface"
        rgb = shader.GetInput("diffuseColor").Get()
        assert math.dist(rgb, group["rgb"]) < 2e-6
        assert all(math.dist(colours[i if subsets else 0], rgb) < 2e-6 for i in group["triangles"])
    return points


def check(path, expected):
    """Verify the archive layout and compare the USD stage with the expected model."""
    with ZipFile(path) as archive:
        assert archive.testzip() is None
        layer, = archive.infolist()
        assert layer.filename == "model.usda" and layer.compress_type == ZIP_STORED
        with path.open("rb") as f:
            f.seek(layer.header_offset + 26)
            assert (layer.header_offset + 30 + sum(struct.unpack("<HH", f.read(4)))) % 64 == 0
    stage = Usd.Stage.Open(str(path))
    assert stage.GetDefaultPrim().GetName() == "model"
    assert UsdGeom.GetStageMetersPerUnit(stage) == 0.001
    assert UsdGeom.GetStageUpAxis(stage) == expected["axis"]
    meshes = [UsdGeom.Mesh(p) for p in stage.Traverse() if p.IsA(UsdGeom.Mesh)]
    assert len(meshes) == len(expected["parts"])
    points = []
    for mesh, part in zip(meshes, expected["parts"]):
        transform = mesh.ComputeLocalToWorldTransform(Usd.TimeCode.Default())
        for point in check_mesh(mesh, part):
            x, y, z = point
            world = transform.Transform(point)
            target = (x, z, -y) if expected["axis"] == "Y" else (x, y, z)
            assert math.dist(world, target) < 1e-6 * max(1, math.hypot(*target))
            points.append(point)
    for key, func in [("min", min), ("max", max)]:
        bound = [func(axis) for axis in zip(*points)]
        assert math.dist(bound, expected[key]) < 1e-5, (bound, expected[key])
    checker = UsdUtils.ComplianceChecker(arkit=expected["axis"] == "Y")
    checker.CheckCompliance(str(path))
    for warning in checker.GetWarnings():
        print(path.name, warning)
    return checker.GetErrors() + checker.GetFailedChecks()


if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("Enable Python assertions for this check")
    folder = Path(sys.argv[1]).resolve()
    print("OpenUSD", Usd.GetVersion())
    manifest = json.loads((folder / "usdz/manifest.json").read_text(encoding="utf-8"))
    failures = {}
    for name, expected in manifest.items():
        issues = check(folder / name, expected)
        if issues:
            failures[name] = issues
        print(name, issues or "passed")
    assert len(manifest) == 54 and not failures, len(failures)
