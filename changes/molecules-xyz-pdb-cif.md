kind: Added

The input types `xyz` and `pdb` draw a molecule in the 3D viewer of the mesh stage. Each atom is a sphere with the colour of its element, and each bond is a cylinder. The engine computes the bonds from the distances of the atoms, and it keeps the `CONECT` bonds of a PDB file. The outputs are `html`, `png`, `webp`, `jpeg` and `glb`. The options are `style` (`ball-stick`, `spacefill` or `stick`), `hydrogens`, and `water` for a PDB file.
