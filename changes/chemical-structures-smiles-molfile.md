kind: Added

The input types `smiles` and `mol` draw a chemical structure from a SMILES text or a V2000 Molfile, to `svg`, `png` and `pdf`. The browser stage also gives `webp` and `jpeg`. The new stage `chem` uses the toolkit `openchemlib` 9.26.0 (BSD-3-Clause), which is a new runtime dependency that the owner approved. The stage checks each source before the toolkit loads. The limits are 500 atoms, 8 bonds of one atom and 32 rings. The SVG of the toolkit goes through the output sanitiser. The package has the new subpath `./chem`. The count of pairs is now 123.
