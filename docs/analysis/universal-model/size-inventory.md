# Source files for the model size test

This worksheet has no signature. It gives the input files for the [size test](../../superpowers/plans/2026-12-17-universal-model-plan.md#the-kill-criterion). The first 53 files come from `a4c43869830f08d279da7804af15c06d861947a4`. The Lean, YAML and MDZ rows use the new document samples. The [results](fit2-results.md) give the sizes and ratios.

## Selection

Use the largest positive test input of each type in `test/corpus/`. The paths in the table start there. Exclude error cases, expected outputs, scripts, licences and test reports. The files are test inputs. They can contain artificial data. For example, the [CDF writer](../../../test/corpus/cdf/nasa/README.md) makes the series in `rebuild.cdf`. The [mesh file list](../../../test/corpus/mesh/README.md) gives the origin of the STEP, IGES and BREP files.

Use the type of the corpus test to separate files with the same format. The `.h5` files give the HDF5 cases. The file `hdf5/example.nc` gives the netCDF-4 case. The folder `netcdf` holds the classic cases. The USDZ search includes packages in `usdc`. The HTML reader takes `render-html-six.html` as input. Its Markdown file is an expected output.

## Input files and proposed generators

| Type | Source | Bytes | SHA-256 | Proposed method |
|---|---|---:|---|---|
| `dot` | `dot/styles.dot` | 366 | `b0038831a075aebefb9451a9e80378cfc9085d1c74bb76cefd45076c8b893b07` | Copy the three nodes and edges. Change each node name. |
| `mermaid` | `mermaid/sequence-blocks.mmd` | 252 | `7e305d2dcc3389e717d2cd5ec8b091fde788893580c96f63fed01ee50fc98cfb` | Repeat the message blocks. Keep the two participants. |
| `math` | `math/matrix.tex` | 131 | `4f9cc04511553c7737661ba8eea92571d7126856ad573248f3d16aac594dd89e` | Repeat the matrix expression. Change its subscripts. |
| `tikz` | `tikz/preamble-bare.tex` | 395 | `a84de76cb1825618b7aacd1ae32a4d27bbc643437e70fe1acdf3adc5365f4da0` | Copy the nodes and arrows. Change the node names. Keep one preamble. |
| `plot` | `plot/markers.json` | 711 | `85b8051a8da0b80b16bd92ae720d17e63360fdd5448a1dd09bc8b5434c34902b` | Extend the paired arrays of each trace. |
| `csv` | `csv/quotes.csv` | 88 | `a91b456cefb0b0a1bf09a609436e8a341f0216184392f74b11bdaea628fb4994` | Repeat the quoted rows. Increase the time. |
| `tsv` | `tsv/plain.tsv` | 37 | `a3267a950a3cbde743d8bd4b01eaaaa36fa0f194f8ee60370a13f6ad2be59a7b` | Repeat the rows. Increase the time. |
| `jcamp` | `jcamp/infrared-affn.jdx` | 555 | `7b2ddfc490d582dd3ac01657c2079775205f670531d06ebc44565bd85b74cb06` | Repeat the samples. Set the count and the last coordinate. |
| `smiles` | `smiles/caffeine.smiles` | 27 | `da0b9dc5d6c1fcea4e3f26bbee75003710a1e98767711204be56157c8ce5ad61` | Join copies with a dot. Close each ring in its copy. |
| `mol` | `mol/glycine-zwitterion.mol` | 554 | `5aad3510e07a6ec9f8945ac9ac7fb82c9bbd60758f1498eb191a2082a6f4157c` | Copy atoms and bonds. Update counts, indices and charge records. |
| `sdf` | `sdf/five.sdf` | 2380 | `2cc125214e69567b182e90efc011ddfcc16b2c1f396e41e4df9cac3951a2ffe0` | Repeat the records. Change each title. |
| `sysml` | `sysml/requirements-nested.sysml` | 555 | `7628c29b236ff53a5794f3140018671099b7288e46fe4424f332d821e1c83d94` | Repeat the declarations. Change names and references together. |
| `wavedrom` | `wavedrom/wave-characters.json` | 590 | `54773a9f7433dac3d20cd1060ffee174c8b1231fafbe50812039b4d2bb456d9a` | Repeat signal rows with new names. Keep the bus data. |
| `vcd` | `vcd/scopes.vcd` | 564 | `ccbfa01950ce9b1ecae870b828be58d3684a0e62debba88891e4e998975c406a` | Repeat the value changes at later times. |
| `bpmn` | `bpmn/positions.bpmn` | 6020 | `126867f94f5fb7caca9b67c6832f7014f973706408ec245e39f986b8d253730e` | Copy tasks and flows with their diagram positions. Update IDs and links. |
| `scxml` | `scxml/nested.scxml` | 1447 | `c47fa213431a39df7b676b90848c48106e09cd4187d72d8baaeecdc14d749d42` | Copy states and transitions. Change the targets with the IDs. |
| `cmmn` | `cmmn/claim.cmmn` | 5613 | `ccf2cf10ce2afdbe844954206dbb6d0ea11252fd5e7b3f2044c6d401dc2618dd` | Copy plan items, definitions and sentries. Update references. |
| `modelica` | `modelica/skipped.mo` | 1273 | `58052381a4319542e71ea142cd5d9cd2e4e38dd18bb8540269ce95ba8c06cc34` | Repeat the components and connections in `Plant`. Change the names. |
| `touchstone` | `touchstone/filter-ri.snp` | 2138 | `1f682468f637e04fada8e00d38260db92fb299f9ea70999acbc46e8d9e11d19f` | Repeat the two-port records at higher frequencies. |
| `newick` | `newick/deep.nwk` | 477 | `5127d801f23cb7e9528e01fa46d5d76ab434f94990014d41f9e28e7d5d672d2b` | Use one root for copies of the tree. Give each leaf a new name. |
| `dmn` | `dmn/loan.dmn` | 3052 | `0977761b300a50c21a6ab45c72694883490505e2cb14d74ecb154ba8c3214c6e` | Copy rules in one decision table. Change the rule IDs. |
| `mathml` | `mathml/scripts.mml` | 1222 | `8b6d7dd79244e1938922d3de4c6557fc693a2f3ec3e5813e6cf05824c33d71e0` | Repeat the formula inside one row. Keep the outer element. |
| `graphml` | `graphml/vendor.graphml` | 1369 | `9577ddee2501ad5eb61f4fbbe350de728e7a85525fd71a6fe978a299d470a4f8` | Copy nodes and edges in the first graph. Update IDs and endpoints. |
| `gexf` | `gexf/attributes.gexf` | 1308 | `9135c5e2c8be440541a6d89284b4bdf83ac95c99b92ea6003cab2e82621b85a5` | Copy nodes and edges. Keep one set of attribute definitions. |
| `geojson` | `geojson/styles.geojson` | 1859 | `2e477adde4b53f441f6a43e848db199406e98b3d8129aa5e7b3ebef2de8af00c` | Repeat the features. Give each copy a new ID. |
| `wkt` | `wkt/empty.wkt` | 177 | `636eeb7a2a27722a08546b78162a0a9152d1b2704ec6888e5e865284ea6590f5` | Repeat the lines. Keep the point in the collection. |
| `gpx` | `gpx/mixed.gpx` | 1020 | `7f82318e3e8c3e5310997470862521b0e0fb9f330ba0837a5d5580df4726d519` | Copy tracks and routes. Change names and times. |
| `dxf` | `dxf/engine-outline.dxf` | 2518 | `9cb864d05f36d33e422324c4c7048b9572675e640d18c5b2b53069000796fed2` | Copy the drawing entities. Change handles and positions. |
| `step` | `mesh/red_cube_blue_cylinder.step` | 18322 | `1fd5c7d9325bcfb9863365faf84554f89e7e7a5e86760a0fc8d5db00619d9ef5` | Make a compound of copies. Write a new STEP file with new entity numbers. |
| `iges` | `mesh/cube-10x10mm.igs` | 11421 | `8bcbc86a044f592ba2a1a18f89a905358a85aa5093c0dd0756771b1b022b4c6f` | Copy solids. Write the directory and parameter records again. |
| `brep` | `mesh/cylinder1.brep` | 11166 | `0b167ee0ffa6d587c411080cc32f2aaf44036fd40c85ca4161687e9e2af06dad` | Make a compound of copies. Write the shape tables again. |
| `stl` | `stl/two-solids.stl` | 3098 | `6fdd7449d7cfcb759b550311c5e5f81461a9935e58158fa2d39df87ce3cc17a8` | Repeat the solids with new names and positions. |
| `glb` | `glb/strided.glb` | 960 | `b2a5b1eb310857349bbe8b9742f4b82edebd6d8e642a5ee08cf30cf911e6b094` | Extend the vertex and index buffers. Update lengths and offsets. |
| `obj` | `obj/quads-groups.obj` | 573 | `3a2f042a7b3efbdab49f9cd7f8ea736857723b9486f91d96e324630b492e833a` | Copy groups with new names. Update vertex indices in faces. |
| `3mf` | `3mf/box-engine.3mf` | 3104 | `92b626d181415c01064047ba70f43386673464e29485615a84aa3f54126f4203` | Copy objects and build items. Update references and make a new package. |
| `ply` | `ply/little.ply` | 346 | `d50a84382c5d764e2af70914bb2982c0ec4777d1f1490f4216bc104d9b59ed07` | Repeat the vertex records in the same byte order. Update the count. |
| `usda` | `usda/prim-kinds.usda` | 2571 | `a139f8109b25589fa640d126f4067884f9c8896d44bc3141382e8f3b562d5f58` | Copy the geometry scope with new names. |
| `usdc` | `usdc/box-quads.usdc` | 2718 | `199e28441bcb4336d9ebe387d8ae2ccaa59c8be1b02066d48419901b8c453537` | Copy meshes with new paths. Write a new binary layer. |
| `usdz` | `usdc/binary.usdz` | 2884 | `cf796ac00fa7ab1ba0a9112bbafa08dbda085c12bfcf21a9f742b9d14d5c9d92` | Use the binary layer method. Pack the layer at a 64-byte boundary. |
| `fits` | `fits/tables.fits` | 20160 | `73f94d7fef96c856483192415f0aa70f8cdaa0b9109ce6ea8b9b52811c3bc308` | Repeat table rows. Set `NAXIS2` and pad each data block. |
| `cdf` | `cdf/nasa/rebuild.cdf` | 20736 | `22f437dcc43ec57cd79f14be6f6eeb6870c42c5a4ce2467b9eb9df9e96e000e3` | Extend `series` in the corpus writer. Keep the compression method. |
| `las` | `las/tile.las` | 615 | `d1c91f586c97ed7306fa9ad96ed01ff5e7e2b89988dcacd4746056245a03d95b` | Repeat points. Update the point and return counts. |
| `dicom` | `dicom/grey.dcm` | 390 | `5b44950b0f4d71c1952c98ea8527c95e21a8d90d9279d83583cb29b830bc2414` | Tile the pixels. Update dimensions and the pixel data length. |
| `netcdf` | `netcdf/classic5.nc` | 1140 | `972a488ca4112334deec1a874a8f2a9d815012502d40f214e00bfe2fbfc3ed81` | Extend the time dimension. Repeat records at later times. |
| `hdf5` | `hdf5/v0.h5` | 7664 | `9b4b2e5cba157dd74debc14ce9693ef7cc1a49034f03dbf62bfcbc08eac51888` | Extend the image rows in the corpus writer. Keep the chunk shape. |
| `netcdf4` | `hdf5/example.nc` | 10830 | `9ec863256d630ebe9c47a0907086534ab8d71dd3b23e6db99503d3772ac792f0` | Extend the rows of `temperature`. Keep the units and compression. |
| `cad` | `cad/plate-bore.json` | 161 | `550d2695480a66ae022aeae347a11ab0b39f5ed79540ed3fbb2e222055641745` | Use a union of translated copies of the difference. |
| `xyz` | `molecule/benzene.xyz` | 359 | `9df5e6d48a142a4a92ae089cb4204e40d754185cf70786e1c641f24eb333c924` | Copy atoms with a translation. Update the atom count. |
| `pdb` | `molecule/peptide.pdb` | 1371 | `79773adb666f462a146301a81ab035c52d82e7dd161b3d81f4bf07d8da880675` | Copy the residues. Change atom numbers and residue numbers. |
| `cif` | `molecule/diamond.cif` | 723 | `68d1702477adb2a2d1f7ef28dbdf31747750ef20c5ce636772c2db0ace9b51ff` | Extend the atom loop with new labels and positions. |
| `html` | `html/render-html-six.html` | 4656 | `672b23b8d358235f8a849bb34dc7f9c90b8ed748083b0afd5e2807c397a1e74a` | Copy body sections with new IDs. Keep network access off. |
| `markdown` | `markdown/report.md` | 710 | `5043ce9e84ebbd5b100388901e1abb1ab6c5b2892eeb9d4e57e77a54cb9acad9` | Repeat the sections. Update headings and local links. |
| `mdz` | `mdz/sample.mdz` | 611 | `9fad332653dfb43255f1ded71bb4c4bfeca874c5e71eef8a0da34b86cb516331` | Repeat the sample with new headings. Pack the Markdown and manifest in one ZIP file. |
| `ipynb` | `ipynb/analysis.ipynb` | 4196 | `286647240a5328051097c70278e9831bd3d21fba959e0949fda86a7ffa8621f3` | Copy the cells with their outputs. Give each cell a new ID. |
| `lean` | `lean/sample.lean` | 167 | `f07986ab6301a7d7d9dbe348d5eddd60e2af0370b60cac3e541c96084b6eee86` | Keep one import. Repeat the declarations in new namespaces. |
| `yaml` | `yaml/sample.yaml` | 153 | `193174d133b2fcc14bca7f7f40831290ce03ab2560f340e7a81668a8b1690c95` | Copy the sensor records in one sequence. Change each sensor name. |

## Work before the size test

Each row needs a generator and a check of the generated inputs. Use the same settings for the two sizes. Start with the default settings. Record each limit key and its value, including `maxMathChars` for math and `maxChemChars` for SMILES and MOL. Keep the source positions that the reader gives. List the readers with no positions at P1b. Repeat the test at the end of the slice if a reader then gives positions.

1. Generate valid inputs near 100 KiB and 1 MiB. Record the actual sizes. If a limit stops the reader below 1 MiB, find the largest accepted size `N` in bytes. Use sizes near `N/10` and `N`.
2. Record the state of each type and the reason. Use `measured`, `capped at N bytes` or `not measured`. The owner must set the minimum count of measured types. A limit with a key counts at the specified setting. For a limit with no key, report the ratio but exclude it from the count.
3. Divide the increase in model bytes by the increase in source bytes. Use the JCS text. For a container, include the JSON region and the array bytes. Stop if more than three counted types have a ratio above 16. For each such type, give the largest source that fits the model limit.
