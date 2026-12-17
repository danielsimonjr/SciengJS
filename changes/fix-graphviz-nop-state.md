kind: Fixed

A check of a DOT source, or the `json` output of a graph, no longer changes a later `neato` drawing with fixed positions. The engine `nop` of Graphviz sets a global flag of its module, and no call clears the flag. With the flag set, `neato` read a fixed position in points, not in inches. The drawing became small, and the nodes went one on the other. The engine now sends each call of `nop` to a second Graphviz module.
