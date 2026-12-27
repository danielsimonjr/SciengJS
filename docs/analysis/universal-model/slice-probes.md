# Tests before the pilot

The [second fit check](fit2.md) tests the internal reader results.
The tests in `test/model/slice/` exercise six paths on small sources.
Each path has a case in the [route table](../../../test/model/routes.ts).
The public registry has no new input or output type.

## Scope of each path

| Source | Model path | Evidence |
|---|---|---|
| DOT | Named flat graphs with resolved attributes, relations and positions | Three source files give the same graph and SVG. An edit of a label changes the drawing. |
| Markdown | The first part of the pump report through its DOT fence | The HTML matches the native page. The diagram still draws after removal of the fence text. |
| FITS | A dense image in the container with its cards, comments, scales and mask | The three files give the same PNG at two alignments and three settings. The 36 physical samples include a blank and a NaN. |
| GPX | A typed document with a map level | The five files have 3093 bytes. The source model keeps the metadata and elevations. The 11 warnings refer to the map conversion. |
| Graph drawing | Graphviz drawing operations from the checked graph | The test checks the source links, rejects a stale drawing and preserves an edit of a coordinate. |
| DXF | Block references and placements through the generic expander | The 26 placements of the block sample give the native SVG. Each cell in a rotated grid gets its own transform. |

The tests check the source byte ranges for syntax and typed values.
The tests reject unsupported forms. A new form needs coverage of its own.
The drawing reader has only the primitives and styles of the basic graph sample.
The image reader has no FITS table or cube path.
The DXF test covers the 1135 bytes of `blocks.dxf`.

## Measurements and restrictions

The DOT probe with positions gives 547880 and 5526612 canonical bytes for inputs of 102323 and 1047453 bytes.
The ratio is 5.268. The count above 16 stays at two of 40.
The size job repeats this measurement and the first measurement.

The [observation file](../../../test/model/slice/observed.json) records the fields and kinds that each path writes and reads.
The test excludes the validator, digest and container decoder from the reads.
The DXF observer starts at the placement step after the cost check of the expander.
The test fails on an unread entry outside the list of section 9 of the [decision record](decision.md).
Each worker test disables network access. The tests check the SVG outputs with both HTML and XML readers.
Run `bun test test/model/slice` to repeat the checks.

These tests prepare the work before the pilot.
The interim decision names only the P1 baseline. The decision gives no permission to create a tag.
The P1b and end snapshots remain pending.
The prototype vocabularies and observation file stay under the test directory until the slice has its start snapshot.
The final route checks, the end record and the pilot require those later steps.
