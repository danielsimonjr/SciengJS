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
