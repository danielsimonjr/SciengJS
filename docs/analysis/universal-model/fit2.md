# Second fit check

## Protocol before the size test

The [interim decision](signatures/interim-p1.md) sets the start tree.
The [P1 stop criteria](signatures/kill.md) set the budgets.
This protocol records the implementation choices of the lead after the native input probes.
It gives no pilot or release approval.

Use each of the 53 [pinned files](size-inventory.md).
Use the default limits at both sizes.
The minimum count is **40**. All 37 types without a cap and all three types with a key must count.
The other 13 caps have no key. Print their results too.
The keyed limits are `maxMathChars` of 8000 for math and MathML and `maxCadNodes` of 10000 for CAD.
The ring and atom limits stop the SMILES and MOL probes first.
The VCD probe repeats scopes with aliases of the original signals.
This keeps all declarations in the reader result and keeps the default time window.

Use 102400 and 1048576 bytes as targets. For a cap of N bytes use N/10 and N instead.
The generator stops at the last whole record that fits.
Use the actual increase in canonical JSON bytes plus array bytes over the actual increase in input bytes.
Four counted ratios above 16 stop the work. No rounded number enters that test.
No type can disappear from the report.

These readers have no original source positions in the native result of the probe.
The list is 3mf, bpmn, brep, cad, cif, dicom, dmn, dot, geojson, glb, gpx, hdf5, iges, ipynb, math,
mol, netcdf, netcdf4, newick, obj, pdb, plot, ply, smiles, step, stl, usdc, usdz, wavedrom, wkt and xyz.
Repeat the DOT test after the addition of positions.

## What the check covers

The test uses the native reader result before a view drops details.
The lexical model of TikZ uses control sequences, groups and the preamble. It does not execute TeX.
The math reader uses the XML tree of the generated MathML. Its offsets refer to that tree.
The HTML adapter removes the parent cycle. The child order supplies the same relation.
The dataset adapter reads each sample of each lazy variable.
The molecule adapter uses the public atom and bond accessors of the toolkit.
The check of byte coverage belongs to the slice.

Each type declares its scalar slots in `test/model/fit2/slots.ts`.
A native collection retains its key and order. A rectangular list can use a dense array.
Equal records can share a set of typed columns. DOT nodes use core IDs and edges use references.
The tests check the wire document with the P1 reader.
They compare the result of the inverse mapping with the native result by leaf type, count and structure.
There is no exception for a loss or for opaque content in this mapping.
