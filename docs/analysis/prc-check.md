# PRC output checks

Issue 267 requests an exchange file for a reader of 3D documents. The writer uses the Adobe PRC 8137 format.
The [machine-readable schema](https://github.com/ralovich/prc-rs/blob/c275ddd792c710b9ecc34e4e6e3c5d328a3e7e2c/src/prc.json)
has the MIT licence. It gives 8137 as its format version.
The [ISO catalogue](https://www.iso.org/standard/54948.html) gives 10001 for ISO 14739-1:2014.
The full ISO text needs a licence. This check covers 8137 only.

## Check with a second reader

The second reader is [PRCTools of Asymptote](https://github.com/vectorgraphics/asymptote/tree/3a73c3571a795e63e4f682931d81a64e4e180a63/prc/PRCTools).
The reader has the LGPL licence, version 3 or later. The engine includes no code from the reader.
Build the command in the `prc` folder of that revision with a C++ compiler and zlib.

```sh
g++ -O1 -Iinclude -std=c++17 -o describe PRCTools/bitData.cc PRCTools/inflation.cc PRCTools/iPRCFile.cc PRCTools/describePRC.cc PRCTools/describeMain.cc PRCdouble.cc -lz
./describe sample.prc
```

For each row, render the source from `test/corpus/` with `format: "prc"` and the default options.
Give the bytes to the command as `sample.prc`.
Check the part count, the product tree, the tessellations and the root reference in the model section.
The number of triangle indices in the report includes one normal offset and one position offset for each corner.
Divide that count by six for the triangle count.

| Type | File | Parts | Occurrences | Triangles |
|---|---|---:|---:|---:|
| cad | `cad/plate-bore.json` | 1 | 1 | 144 |
| step | `mesh/red_cube_blue_cylinder.step` | 2 | 5 | 292 |
| iges | `mesh/cube-10x10mm.igs` | 1 | 3 | 12 |
| brep | `mesh/cylinder1.brep` | 1 | 2 | 228 |
| stl | `stl/box-binary.stl` | 1 | 1 | 12 |
| glb | `glb/two-nodes.glb` | 2 | 3 | 24 |
| obj | `obj/quads-groups.obj` | 2 | 3 | 24 |
| 3mf | `3mf/assembly-inch.3mf` | 3 | 4 | 36 |
| usda | `usda/colours.usda` | 2 | 3 | 24 |
| usdz | `usdz/box.usdz` | 1 | 1 | 12 |

The command read all six sections of each file. The automated comparison found equal indices for all 808 triangles.
The positions and the normals of the sources agreed within the six significant digits of the reader output.
The STEP report gave the names `blue_cylinder` and `red_cube`, two RGB styles and two children of the root.

A visual check by a person in a PRC viewer remains open. Check the scale, normals, colours and names.
Record the viewer, its version and the result with issue 267.
