# Checks of the 3D exports

The owner requested exchange files for 3D models and an interactive PDF.
The target viewer for PDF is Acrobat Reader.
Chromium 156.0.8078.79 on Linux showed the same STEP poster for both models in the [earlier browser check](https://github.com/danielsimonjr/SciengJS/issues/268).
The checks below cover file contents and static images. They cannot show how a user sees or moves a model.

## Run the checks

1. In GitHub Actions, run [3D exchange checks](../../.github/workflows/3d-exchange.yml) on the branch to check.
2. Download `sciengjs-3d-review` from the successful run. It holds the generated examples, measurements and `review.csv`.
3. Compare the measurements in each JSON file with the viewer. The input paths start at `test/corpus`.
4. Record the viewer, version, device, system, warnings and result on each applicable row. Each result starts as pending.

The workflow runs on Ubuntu 24.04 with read access. It installs the readers for this job only.
The scripts use known examples. Do not give untrusted files to these external tools.

## USDZ (issue 245)

The 27 inputs cover CAD, STEP, IGES, BREP, STL, GLB, OBJ, 3MF, USDA and USDC.
Each input gives two packages. The Z file has the default orientation. The Y file uses `upAxis: "Y"`.
OpenUSD 26.03 read all 54 packages. It also ran the ARKit checks on the 27 Y files.
The Python ZIP reader checked the CRC, storage method, single layer and 64-byte alignment.

The checks compare the unit, bounds, vertex and triangle counts, material groups and display colours to the input meshes.
OpenUSD also transforms every point to world space.
A point `(x, y, z)` must become `(x, z, -y)` in a Y file. The root rotation preserves the face order.
The STL example gives the same Y file through `.scng` and `.scng.json`.

A device check remains open. Compare scale, orientation and colours in Quick Look on iPhone or iPad and Preview on Mac.
A failure record needs the file, the exact viewer message and a defect issue.

## U3D and PRC (issues 266 and 267)

The [12 examples](../../scripts/3d/cases.mjs) cover all 11 mesh inputs.
The two packages use a text layer and a binary layer. The complete set has 18 meshes and 832 triangles for each format.
See the [USDZ, PRC and PDF run](https://github.com/danielsimonjr/SciengJS/actions/runs/52173280093) and the [U3D run](https://github.com/danielsimonjr/SciengJS/actions/runs/52173479006).

- [IFX](https://github.com/ningfei/u3d/tree/5c141d9f0d366357e2b7cf93af2eade284a334be) reads the U3D models. The checks cover triangles, indices, normals, colours, units, projection, clipping and light.
  Each file has its own process. After IFX shutdown the test exits directly to avoid a fault in the Linux texture plugin during cleanup.
- [PRCTools](https://github.com/vectorgraphics/asymptote/tree/3a73c3571a795e63e4f682931d81a64e4e180a63/prc/PRCTools) reads Adobe PRC 8137. The checks compare the part tree, names, positions, normals, triangle indices, styles and units to the input meshes.
  The first box in `colours.usda` gives a separate check of the visible faces and the colours of all six sides.
- For STEP, look for a red cube and a blue cylinder. The PRC tree has two parts and five product occurrences. The IGES cube measures 10 mm on each axis.
- Compare the initial U3D view, lighting and face colours in a second viewer. For PRC, inspect the tree and the units as well.

The [PRC report](prc-check.md) describes the public schema. Verification of PRC 10001 needs the text of ISO 14739-1.

## 3D PDF (issue 268)

The [PDF version table](https://github.com/pdf-association/arlington-pdf-model/blob/322cf4186d54bbfe1712c81c6bc617da8488904b/tsv/1.7/3DView.tsv)
lists lighting and render mode from PDF 1.7. The U3D page used to declare PDF 1.6.
Both variants now declare 1.7. Only the PRC variant declares Adobe extension level 3.

The camera frame had a reflection. The axes now point left, up and forward.
Their orientation follows the [camera construction in media9](https://github.com/AmerMathSoc/texml/blob/342dc4c9/lib/texmf/texmf-dist/tex/latex/media9/media9.sty#L1237-L1290).
Each view aims at the centre. The near and far planes enclose the model.
The 45 degree field of view applies to the shorter side.

- qpdf 11.9.0 checked 24 pages and exposed the objects of all 96 views.
  Each stream matched the bytes of its separate model file. The annotation requires explicit activation.
- Poppler 24.02.0 drew each page with annotations hidden. Each pair gave the same poster pixels.
  At 72 dpi each STEP poster had 29298 red pixels and 39811 blue pixels under the test thresholds.
- Acrobat Reader disables 3D by default. Only activate a trusted sample. Keep the global security settings.
  Check rotation, isometric, front, top and right views, colours and lighting for both streams. Compare the result with the browser poster.

The writer has no PDF/E-1 mode. Its PDF version, view settings, font use and absent profile metadata need a separate review against ISO 24517-1.
No file declares PDF/E conformance.
