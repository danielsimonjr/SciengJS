kind: Fixed

The `usda` and `usdz` outputs now give the prims their identifiers in linear time (issue 294). On a clash of names, the writer searched the suffixes from 1 again for each prim. Thus N meshes of one name cost about N * N / 2 set lookups. Each parent now keeps the next number to try for each base name. The identifiers stay the same, also when a mesh name such as `part_1` comes before or after the clashes. A render of `glb` to `usda` with 33000 meshes of one name took 203.7 s on Bun, so the default time limit stopped it. The render now takes 0.9 s.
