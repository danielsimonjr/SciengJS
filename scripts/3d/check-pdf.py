"""Check SciengJS 3D PDFs with qpdf 11+, Poppler and Pillow. This does not activate the model."""
import base64
import io
import json
import math
from pathlib import Path
import subprocess
import sys

from PIL import Image

CASES = "step iges brep stl glb obj 3mf cad usda usdc usdz binary-package".split()
# Direction from the model centre to the camera, with a world-space reference for up.
VIEWS = {
    "Isometric": ((1, -1, 1), (0, 0, 1)),
    "Front": ((0, -1, 0), (0, 0, 1)),
    "Top": ((0, 0, 1), (0, 1, 0)),
    "Right": ((1, 0, 0), (0, 0, 1)),
}


def cross(a, b):
    """Return the cross product of two three-dimensional vectors."""
    return [a[1]*b[2] - a[2]*b[1], a[2]*b[0] - a[0]*b[2], a[0]*b[1] - a[1]*b[0]]


def unit(v):
    """Scale the vector to unit length."""
    length = math.hypot(*v)
    return [x / length for x in v]


def check_camera(view, name, bounds):
    """Check the view name, camera basis, clipping planes and fit around the model."""
    assert view["/Type"] == "/3DView" and view["/MS"] == "/M"
    assert view["/XN"] == view["/IN"] == "u:" + name
    assert view["/LS"]["/Subtype"] == "/CAD" and view["/RM"]["/Subtype"] == "/Solid"
    projection = view["/P"]
    assert projection["/Subtype"] == "/P" and projection["/FOV"] == 45
    assert projection["/PS"] == "/Min"
    offset, vertical = VIEWS[name]
    forward = unit([-x for x in offset])
    left = unit(cross(vertical, forward))
    up = cross(forward, left)
    matrix, distance = view["/C2W"], view["/CO"]
    assert projection["/CS"] == "/XNF"
    assert 0 < projection["/N"] < distance - bounds["radius"]
    assert projection["/F"] > distance + bounds["radius"]
    assert len(matrix) == 12 and math.dist(matrix[:9], left + up + forward) < 1e-8, (name, matrix)
    target = [matrix[9+i] + distance * matrix[6+i] for i in range(3)]
    assert math.dist(target, bounds["center"]) < 1e-8 * max(1, distance), (name, target)
    assert 0 < bounds["radius"] < distance * math.sin(math.radians(projection["/FOV"] / 2))


def check_passive(value):
    """Reject active content and automatic actions in the PDF object tree."""
    # Inspect parsed objects. Byte searches can confuse text in binary streams with PDF keys.
    if isinstance(value, dict):
        assert not value.keys() & {"/OpenAction", "/AA", "/JS", "/JavaScript", "/OnInstantiate", "/EmbeddedFiles"}
        assert value.get("/S") != "/JavaScript" and value.get("/A", "/XA") == "/XA"
        for item in value.values():
            check_passive(item)
    elif isinstance(value, list):
        for item in value:
            check_passive(item)


def check_file(folder, case, kind, bounds):
    """Check one PDF, its embedded model, camera views and poster pixels."""
    model = folder / f"{case}.{kind}"
    pdf = folder / f"{case}.{kind}.pdf"
    print(f"Checking {pdf.name}", flush=True)
    subprocess.run(["qpdf", "--check", pdf], stdout=subprocess.DEVNULL, check=True)
    info, objects = json.loads(subprocess.check_output([
        "qpdf", "--json=2", "--json-key=qpdf", "--json-stream-data=inline", "--decode-level=none", pdf
    ]))["qpdf"]
    assert info["pdfversion"] == "1.7"
    check_passive(objects)

    def value(ref):
        """Read the PDF value of an indirect object."""
        return objects["obj:" + ref]["value"]

    def stream(ref):
        """Read the stream of an indirect object."""
        return objects["obj:" + ref]["stream"]

    trailer = objects["trailer"]["value"]
    assert "/Encrypt" not in trailer
    root = value(trailer["/Root"])
    if kind == "prc":
        assert root["/Extensions"]["/ADBE"] == {"/BaseVersion": "/1.7", "/ExtensionLevel": 3}
    else:
        assert "/Extensions" not in root
    pages = value(root["/Pages"])
    assert pages["/Count"] == 1
    page_ref, = pages["/Kids"]
    page = value(page_ref)
    assert page["/MediaBox"] == [0, 0, 792, 612]
    annot_ref, = page["/Annots"]
    annot = value(annot_ref)
    assert annot["/Subtype"] == "/3D" and annot["/P"] == page_ref and annot["/F"] == 4
    assert annot["/Rect"] == [36, 20, 756, 560]
    assert annot["/3DA"] == {"/A": "/XA", "/D": "/PI"}
    artwork = stream(annot["/3DD"])
    spec = artwork["dict"]
    assert spec["/Type"] == "/3D" and spec["/Subtype"] == "/" + kind.upper()
    assert base64.b64decode(artwork["data"], validate=True) == model.read_bytes()
    views = spec["/VA"]
    assert len(views) == len(VIEWS) and annot["/3DV"] == spec["/DV"] == views[0]
    for name, ref in zip(VIEWS, views):
        check_camera(value(ref), name, bounds)

    poster = annot["/AP"]["/N"]
    assert poster == page["/Resources"]["/XObject"]["/Poster"]
    form = stream(poster)["dict"]
    assert form["/Subtype"] == "/Form" and form["/BBox"] == [0, 0, 720, 540]
    image = stream(form["/Resources"]["/XObject"]["/Im"])["dict"]
    assert image["/Subtype"] == "/Image" and (image["/Width"], image["/Height"]) == (960, 720)

    # Poppler must show the model even when all annotations are hidden.
    png = subprocess.check_output(["pdftoppm", "-singlefile", "-hide-annotations", "-r", "72", "-png", pdf])
    rendered = Image.open(io.BytesIO(png)).convert("RGB")
    assert rendered.size == (792, 612)
    pixels = rendered.crop((36, 52, 756, 592))
    assert any(high - low > 25 for low, high in pixels.getextrema()), "empty poster"
    if case == "step":
        red = sum(r > max(g, b) + 40 for r, g, b in pixels.getdata())
        blue = sum(b > max(g, r) + 40 for r, g, b in pixels.getdata())
        assert min(red, blue) > 100, (red, blue)
        print(f"STEP poster pixels: {red} red, {blue} blue")
    return pixels.tobytes()


def main(folder):
    """Check the U3D and PRC files and compare the posters for each case."""
    if not __debug__:
        raise RuntimeError("Enable Python assertions for this check")
    subprocess.run(["qpdf", "--version"], check=True)
    subprocess.run(["pdftoppm", "-v"], check=True)
    for case in CASES:
        bounds = json.loads((folder / f"{case}.json").read_text(encoding="utf-8"))
        u3d = check_file(folder, case, "u3d", bounds)
        prc = check_file(folder, case, "prc", bounds)
        assert u3d == prc, f"{case} poster pixels differ"
    print(f"Verified {len(CASES)*2} PDFs, {len(CASES)*2*len(VIEWS)} views and {len(CASES)} poster pairs")


if __name__ == "__main__":
    main(Path(sys.argv[1]))
