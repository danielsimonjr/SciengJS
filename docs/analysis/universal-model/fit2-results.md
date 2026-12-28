# Second fit results

The [protocol](fit2.md) sets the minimum at 40 types. The test counted 42.
Of these, 2 have a ratio above 16. The size row does not stop the work.
All 56 fixture mappings have zero loss leaves and zero opaque bytes.
The sizes are bytes. The leaf count and source positions refer to the [original files](size-inventory.md).
The two model sizes include canonical JSON and array payloads. The ratio uses their difference.
The [raw measurements](../../../test/model/fit2/sizes.json) separate the two parts.

| Input | Leaves | Positions | State | Count | Small source | Large source | Small model | Large model | Ratio |
|---|---:|---|---|---|---:|---:|---:|---:|---:|
| 3mf | 148 | no | measured | yes | 100662 | 1047648 | 100064 | 1047861 | 1.001 |
| bpmn | 199 | no | measured | yes | 101688 | 1047178 | 98127 | 989896 | 0.943 |
| brep | 2100 | no | measured | yes | 98076 | 1047357 | 40981 | 432327 | 0.412 |
| cad | 13 | no | capped at 472638 bytes (maxCadNodes 10000) | yes | 47078 | 472638 | 154765 | 1545148 | 3.267 |
| cdf | 20025 | yes | measured | yes | 102396 | 1048576 | 251414 | 8330533 | 8.539 |
| cif | 29 | no | measured | yes | 102343 | 1047817 | 62492 | 637161 | 0.608 |
| cmmn | 204 | yes | capped at 241539 bytes | no | 23752 | 241539 | 17995 | 171125 | 0.703 |
| csv | 20 | yes | measured | yes | 102386 | 1048571 | 137653 | 1618817 | 1.565 |
| dicom | 22 | no | measured | yes | 102146 | 1046914 | 102740 | 1047514 | 1.000 |
| dmn | 93 | no | capped at 64546 bytes | no | 6372 | 64546 | 13901 | 172728 | 2.730 |
| dot | 38 | no | measured | yes | 102323 | 1047453 | 475883 | 4738120 | 4.510 |
| dxf | 127 | yes | measured | yes | 101384 | 1046229 | 66624 | 673971 | 0.643 |
| fits | 158 | yes | measured | yes | 100800 | 1048320 | 51298 | 572445 | 0.550 |
| geojson | 68 | no | measured | yes | 101435 | 1048510 | 129822 | 1331548 | 1.269 |
| gexf | 55 | yes | capped at 455561 bytes | no | 44969 | 455561 | 155362 | 1572726 | 3.452 |
| glb | 68 | no | measured | yes | 102288 | 1048372 | 102716 | 1048805 | 1.000 |
| gpx | 41 | no | measured | yes | 102115 | 1048342 | 164397 | 1678911 | 1.601 |
| graphml | 34 | yes | capped at 463814 bytes | no | 45954 | 463814 | 75555 | 761997 | 1.643 |
| hdf5 | 68 | no | measured | yes | 101200 | 1045812 | 16551 | 151095 | 0.142 |
| html | 2143 | yes | measured | yes | 101377 | 1048241 | 2699019 | 28804595 | 27.571 |
| iges | 219 | no | measured | yes | 100197 | 1039068 | 22958 | 235442 | 0.226 |
| ipynb | 64 | no | capped at 603877 bytes | no | 60357 | 603877 | 85138 | 847979 | 1.404 |
| jcamp | 159 | yes | measured | yes | 102392 | 1048565 | 127891 | 1228167 | 1.163 |
| las | 65 | yes | measured | yes | 102365 | 1048566 | 81613 | 823236 | 0.784 |
| lean | 7 | yes | capped at 817628 bytes | no | 81602 | 817628 | 32983 | 340868 | 0.418 |
| markdown | 95 | yes | measured | yes | 102067 | 1048200 | 737667 | 7544603 | 7.194 |
| math | 293 | no | capped at 7874 bytes (maxMathChars 8000) | yes | 738 | 7874 | 90385 | 921862 | 116.519 |
| mathml | 302 | yes | capped at 210936 bytes (maxMathChars 8000) | yes | 20680 | 210936 | 236903 | 2426853 | 11.511 |
| mdz | 391 | no | measured | yes | 102400 | 1048565 | 212865 | 2172278 | 2.071 |
| mermaid | 76 | yes | measured | yes | 102350 | 1048542 | 1094303 | 11226845 | 10.709 |
| modelica | 91 | yes | capped at 21346 bytes | no | 2110 | 21346 | 12276 | 175935 | 8.508 |
| mol | 66 | no | capped at 46490 bytes | no | 4266 | 46490 | 3107 | 22726 | 0.465 |
| netcdf | 159 | no | measured | yes | 102396 | 1048572 | 79934 | 770659 | 0.730 |
| netcdf4 | 38 | no | measured | yes | 100000 | 1046288 | 36350 | 393490 | 0.377 |
| newick | 284 | no | capped at 28344 bytes | no | 2792 | 28344 | 68891 | 666342 | 23.382 |
| obj | 132 | no | measured | yes | 102192 | 1048256 | 198680 | 1881599 | 1.779 |
| pdb | 84 | no | measured | yes | 101339 | 1047627 | 34813 | 367372 | 0.351 |
| plot | 46 | no | measured | yes | 102394 | 1048571 | 103950 | 1050134 | 1.000 |
| ply | 35 | no | measured | yes | 102377 | 1048555 | 150554 | 1590430 | 1.522 |
| scxml | 120 | yes | capped at 67189 bytes | no | 6289 | 67189 | 21759 | 234799 | 3.498 |
| sdf | 309 | yes | capped at 479450 bytes | no | 47850 | 479450 | 190613 | 1908904 | 3.981 |
| smiles | 202 | no | capped at 431 bytes | no | 26 | 431 | 2181 | 11918 | 24.042 |
| step | 2788 | no | measured | yes | 94675 | 1039883 | 45196 | 484506 | 0.465 |
| stl | 298 | no | measured | yes | 100582 | 1046170 | 57747 | 607294 | 0.581 |
| sysml | 67 | yes | measured | yes | 101956 | 1046920 | 526123 | 5317320 | 5.070 |
| tikz | 117 | yes | measured | yes | 102319 | 1048561 | 1491248 | 14928708 | 14.201 |
| touchstone | 255 | yes | measured | yes | 102390 | 1048565 | 92665 | 952855 | 0.909 |
| tsv | 20 | yes | measured | yes | 102397 | 1048573 | 215501 | 2483208 | 2.397 |
| usda | 407 | yes | measured | yes | 101216 | 1048049 | 391166 | 4052789 | 3.867 |
| usdc | 65 | no | measured | yes | 102151 | 1048441 | 263580 | 2786683 | 2.666 |
| usdz | 67 | no | measured | yes | 102297 | 1048334 | 263625 | 2786058 | 2.666 |
| vcd | 202 | yes | measured | yes | 102007 | 1048414 | 389883 | 4039050 | 3.856 |
| wavedrom | 267 | no | capped at 11441 bytes | no | 1142 | 11441 | 20732 | 193846 | 16.809 |
| wkt | 23 | no | capped at 111875 bytes | no | 11098 | 111875 | 72231 | 722441 | 6.452 |
| xyz | 50 | no | measured | yes | 101893 | 1045382 | 69130 | 713723 | 0.683 |
| yaml | 9 | no | measured | yes | 102278 | 1048470 | 405677 | 4139140 | 3.946 |

## Sources above the ratio

For math, SMILES, Newick and WaveDrom the large sample is the last whole input before the native cap.
The last HTML sample under the model limit has 2425077 input bytes and 67097531 model bytes.
The next section gives 2426529 input bytes and an error at maxModelBytes.

## Manifest fields

The checked fixture documents use the following core fields.

- f001 document.scieng
- f002 document.vocabularies
- f003 document.root
- f004 document.source
- f008 header.version
- f009 header.minVersion
- f011 binding.id
- f012 binding.version
- f013 binding.minVersion
- f014 binding.required
- f016 source.type
- f017 source.bytes
- f019 element.type
- f020 element.id
- f021 element.key
- f022 element.children
- f025 element.props
- f065 array.dtype
- f066 array.shape
- f067 array.dims
- f068 array.values

The larger probes also use these storage fields and container rules.

- f070 array.chunks
- f088 chunk.offset
- f089 chunk.length
- f090 chunk.decodedLength
- f091 chunk.codecs
- f092 chunk.checksum
- f097 strings.offsets
- f098 strings.bytes
- c01 magic
- c02 header
- c03 alignment
- c04 flags
- c05 regions
- c06 checkOrder
- c07 padding
- c08 precount
- c09 version

## Generators

- `3mf` Copy both objects with new names and positions. Write the package and build references again.
- `bpmn` Repeat the packing task with its lane, flows, shapes and waypoints.
- `brep` Build a compound of translated cylinders. Write the geometry and shape tables again.
- `cad` Take the union of translated differences. Copy 2500 exceeds the default maxCadNodes of 10000.
- `cdf` Repeat series with NASA adaptive Huffman compression. Requires the optional SpacePy writer.
- `cif` Extend the cell along its first axis with new atom labels and fractional coordinates.
- `cmmn` Repeat the registration task, plan item and sentry. Copy 489 exceeds the fixed 500 items.
- `csv` Repeat quoted records at later times.
- `dicom` Tile the four grey samples and update the dimensions and pixel length.
- `dmn` Split a decision range into disjoint rules. Rule copy 499 takes the table past its fixed 500 rules.
- `dot` Copy the three nodes and edges with distinct names and the original styles.
- `dxf` Translate both polylines of the text drawing. The entities have no handles.
- `fits` Extend the ASCII table with full blocks of magnitude rows. Update NAXIS2.
- `geojson` Repeat features with new IDs and indexed names. Keep the source indentation.
- `gexf` Repeat the nodes and edges with shared attribute declarations. Copy 667 exceeds the fixed 2000 nodes.
- `glb` Extend the vertex and index buffers with translated boxes. Write the buffer views and accessors again.
- `gpx` Repeat routes and tracks with new names and point times.
- `graphml` Repeat the first graph's nodes and edges. Copy 667 exceeds the fixed 2000 nodes.
- `hdf5` Extend the compressed image by repeating its rows and keep the chunk shape. Requires the optional h5py writer.
- `html` Repeat body sections with new IDs and matching references. Parse offline without script execution.
- `iges` Copy the solid with new placement and directory pointers. Write the parameter records again.
- `ipynb` Repeat cells with their outputs and new IDs up to 2000 cells. Rendering limits diagrams and formulas to 64.
- `jcamp` Repeat the infrared samples in AFFN form with one coordinate per sample. Update LASTX and NPOINTS.
- `las` Repeat the five points and update the LAS 1.4 point and first-return counts.
- `lean` Keep one import. Copy each pair of declarations in a new namespace up to the fixed entry limit.
- `markdown` Repeat sections with distinct headings and links. Rendering has a separate limit of 64 diagram blocks.
- `math` Repeat matrices with distinct subscripts up to the 8000-character limit.
- `mathml` Repeat the formula in one row up to 8000 elements or token characters.
- `mdz` Keep the manifest and entry point. Repeat the Markdown with distinct headings in one stored ZIP file.
- `mermaid` Repeat the message blocks with indexed polls and the same participants.
- `modelica` Repeat the tank, valve and connection. Pair 249 exceeds the fixed 500 nodes in the default graph view.
- `mol` Translate glycine fragments and renumber bonds and charges. Copy 101 exceeds the fixed 500 atoms.
- `netcdf` Extend the unlimited time dimension with repeated CDF-5 records at later times.
- `netcdf4` Repeat temperature rows with the same units, compression and chunk shape. Requires the optional netCDF4 writer.
- `newick` Put renamed trees under one root. Tree 49 exceeds the fixed 2000 leaves.
- `obj` Copy the groups with new names, vertex positions and face indices.
- `pdb` Translate atoms and renumber atom serials, residues and explicit connections.
- `plot` Extend each trace in turn with the next x value and a repeated y sample.
- `ply` Copy the coloured vertices and quad in the same byte order. Change the positions, indices and counts.
- `scxml` Rename states and transition targets together. Copy 56 exceeds the fixed 500 states.
- `sdf` Repeat five records with new titles. Batch 201 exceeds the fixed 1000 records.
- `smiles` Join caffeine fragments with dots. Copy 17 exceeds the fixed 32 rings. One fragment fits the small target.
- `step` Make a compound of translated solids. Give each copy new entity numbers and names.
- `stl` Copy the two solids with new names and vertex positions.
- `sysml` Repeat the requirements and parts with new top-level names and matching references.
- `tikz` Repeat named node pairs and arrows under one preamble. Check the lexical model without running TeX.
- `touchstone` Repeat the complex two-port samples at higher frequencies.
- `tsv` Repeat tab-separated records at later times.
- `usda` Copy the geometry scope with new names and vertex positions.
- `usdc` Copy the box under new paths and transforms. Write the binary layer tables again.
- `usdz` Copy the binary layer boxes with new paths and transforms. Store the layer on a 64-byte boundary.
- `vcd` Repeat named scopes and signal declarations as aliases. Keep the original dump, changes and default selection.
- `wavedrom` Repeat named signals with their bus labels up to the fixed 256-row limit.
- `wkt` Repeat the rows and shift the point longitude. Copy 626 exceeds the fixed 5000 geometries.
- `xyz` Translate the atom coordinates and update the atom count.
- `yaml` Repeat the sensor records in a sequence with distinct sensor names.
