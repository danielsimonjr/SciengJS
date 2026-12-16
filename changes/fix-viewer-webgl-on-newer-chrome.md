kind: Fixed

The viewer page of the mesh stage now draws on a Chrome build that does not start software WebGL by itself. The pairs are `step`, `iges`, `brep` and `cad` to `png`. Before, the render failed with "Error creating WebGL context" on a host with no graphics hardware. The browser stage adds the software WebGL flags for a viewer page only.
