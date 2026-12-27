# Basic outputs of a model source file

[Issue 347](https://github.com/danielsimonjr/SciengJS/issues/347) adds seven outputs to the
[source file profile](source-files.md). Both `.scng` and `.scng.json` use the same rules.
There is no change to the file encoding or version.

## Select an output

Use `render` or `renderAll` with the model type `scng` or `model`.
The root API lists the seven names in `MODEL_BASIC_FORMATS`. Call `modelBasicRoutes()`
to get one entry per stored `type` and output `format`. Each entry gives the usual method in `via`.
This list describes the formats. A file still has to meet the source, stage and size requirements.
Use `capabilities()` for the native pairs and their stages.

- Use a native pair first. Keep its options, errors and warnings. For a stored `md` file use the Markdown reader.
- A new route takes no options. Use the same worker, time, memory and network limits as a native render.
  Only the caller can select the configuration. A source cannot choose a module or an executable.
- Use a native SVG for a static HTML page. For a source with only a raster view, embed the PNG
  in SVG or a page. Use the browser for print, document capture and image conversion as necessary.
  Report a raster view in a vector format. A capture does not retain links or controls.
- For a stored SVG, remove unsafe markup. Check raster image sizes before use.
  A stored JSON file can give a table of its data. Limit the size of a preview and report any omission.
- For PDF and 3D formats use a supported drawing, poster or an inspection view.
  Identify an inspection view in the output and in a warning. An original PDF can contain active content.
  Treat recovered files and copies as untrusted.
- A format outside the seven still needs an existing pair or a model conversion.
  Use `unpackSourceFile` for the exact file, including a byte order mark.

## JSON

Keep native structure data where available. For a stored JSON file check the syntax and keep
the original JSON text without its byte order mark. This preserves numbers and key order.
For a source with no structure writer, give a warning and a record with these fields.

| Field | Value |
| --- | --- |
| `schema` | `"source-file"` |
| `version` | `1` |
| `source` | Stored format name |
| `bytes` | Original byte count |
| `encoding` | `"utf8"` for text or `"base64"` for bytes |
| `data` | Complete text or standard base64 with padding |

This record can include private data from the original file. The record is distinct from an editable model.

## Stage requirements and limits

A route describes the normal method. The source can select another method as shown below.
A valid mesh with open surfaces can give an isometric triangle view when there is no closed solid to draw.
Keep the drawing limits. Report the approximate depth order and any loss of colour.
A failed source read or a size error does not select a different writer.

| `via` | Method and limits |
| --- | --- |
| `native` | Use the native pair. A Mermaid header for the browser selects a source record for JSON. A PLY point cloud uses the browser viewer for a raster view in SVG or PDF. |
| `markdown` | Use the Markdown HTML or PDF writer for a saved `md` file. |
| `source` | Write the record above. This operation does not check the source language. |
| `svg` | Put the native SVG in a static HTML page. The native stage still applies, including TeX bundles for TikZ. |
| `png` | Use the native PNG in a static view. The browser prints the PDF. |
| `document` | Use a browser to capture HTML, Markdown or a notebook. The capture can omit hidden content in scroll areas. SVG and HTML contain a static PNG. |
| `json` | Use at most 200 rows for a view. Preserve number literals. Report any text or row limit. The JSON output keeps the complete text. |
| `media` | Check SVG and remove links. Check raster headers and dimensions. Keep a same-format raster file as supplied. This check does not decode every pixel. Use a browser to decode still WebP for other outputs. |
| `binary` | Use the static views of SciengJS files below. |

For a new SVG view use the raster stage for PNG and a browser for WebP, JPEG and PDF.
A raster file or embedded PNG can have at most 4 MiB, 8192 pixels per side
and 16777216 pixels in total. These limits also apply to the decoded PNG of a WebP file.
A source that exceeds a limit can still permit recovery.

### Plots of scientific data

For a CDF plot without `y`, choose a numeric series that meets the plot limits.
Prefer a series with more than one record. Name the selection in a warning.
Use the supplied variable if the caller sets `y`. A direct CDF plot still requires `y`.
For a one-dimensional netCDF, netCDF-4 or HDF5 variable, use the line plot for WebP and JPEG.
Keep the colour map for a two-dimensional plane.

### Static binary views

The following readers cover the output profiles of SciengJS. Other file profiles can fail.

- For a PDF use one classic cross-reference table, direct stream lengths and the first page.
  Draw paths and simple text. Fonts and positions can differ. Omit effects, clipping and actions.
  If there is no supported drawing, show the first supported RGB image or a file inspection.
- For a 3D PDF use the RGB poster. For either PDF type, a PDF output keeps the original file and gives a warning.
- For fixed-resolution U3D or PRC 8137 triangles, give an isometric view with approximate depth order.
  Omit materials and assembly transforms. Apply the part, facet and drawing limits.

## Verify a build

Set `SCIENG_BROWSER` and configure the TeX bundles as for a TikZ render.
Run `node test/smoke/basic-exports.mjs` from the project root after a build.
The script verifies the source files in the size inventory and creates the ten other samples with the YAML writers.
It checks recovery and the seven output formats for each model. The report is CSV.
To check selected types only, append their names to the command.
