kind: Added

The pair `cad` to `svg` gives the third-angle drawing of a CAD document as an SVG, with no browser. A STEP, IGES or BREP file now renders to the same drawing, as `svg` and as `pdf`. Each of these pairs takes the option `title`. The limits `maxCadFacets`, `maxDrawingFacets` and `maxMemoryMb` hold for each drawing. The SVG output goes through the output sanitiser. The message of the limit `maxDrawingFacets` now says `the limit of the drawing`.
