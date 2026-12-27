# Convert files to and from the universal model

[Issue 344](https://github.com/danielsimonjr/SciengJS/issues/344) covers every SciengJS format.
Use the [file codec](scng-files.md) for validation, container storage and conversion between the two representations.

## Store and recover a source

The root API exports `packSourceFile(type, source, format)` and `unpackSourceFile(path, data)`.
The first function returns a model file with bytes, a media type, a format and warnings.
The default format is `scng`. Use `model` for editable JSON.
The second function returns the original type and source with any warnings.
Both calls take data in memory. For untrusted data use a worker with time and memory limits.

The source type can be any native input type or any output format except the two model formats.
For example, use `dot` to store DOT text, `pdf` to store a PDF file or `png` to store a PNG file.
A source file preserves one file, including a byte order mark. The writer does not collect side files or resolve links.
An archive checks its representation and encoding. To check the source language use `check` or render it.
The calling code must treat the returned content as untrusted.

- Use version 0.1, the required `doc` vocabulary and a `doc:document` root with title `SciengJS source v1`.
- For text use one `doc:code` child. Its `language` is the format name. Its `text` is the source.
- For bytes use one or more `doc:code` children. Append `+base64` to the format name.
  Each child holds canonical base64 for 3 MiB of bytes, except for the final part.
  An empty file uses one part. Byte input for a text format must be valid UTF-8.
- Keep the [Lean and YAML](lean-yaml.md) two-block representation for those render pairs.
  Check the stored structure against a fresh read before recovery.
- Require an exact source document. Extra children, mixed formats and unknown settings cannot become render instructions.
  Charge the original bytes to the 10 MiB source limit. A complete version 1 source document
  uses one format token of at most 32 characters, or at most four base64 blocks with the same token.
  Count the text as UTF-8 or count the bytes represented by canonical base64. Exclude the fixed title and format tokens.
  Other documents keep the usual charge for every string property. A Lean or YAML view that would exceed
  that budget uses the single source form with a warning. Render to JSON to obtain the view again.
  The model input has a separate 64 MiB file limit. The configured source limit applies to the restored source.
  A size above a limit gives `E_LIMIT`. Bad data gives `E_INPUT`. An unsupported profile gives `E_UNSUPPORTED`.

## Render a model file

Each of the 55 native input types has the output formats `scng` and `model`.
The normal source rules apply to `render`. The existing Lean and YAML pairs retain their parsed structure.
Other pairs use the source document. This avoids a conversion through a drawing that can omit data.

For the reverse direction, the request type `scng` takes binary data. The type `model` takes text or UTF-8 bytes.
Each stored format has seven [basic outputs](basic-exports.md). The source also selects its native pairs in `capabilities()`.
The engine opens the file in a worker, then checks the output request, options and stage requirements.
Both steps share the time limit. The caller controls the configuration. A model cannot change the network policy.
A request for another model format uses the file codec directly. It never nests one model in another.

Use `unpackSourceFile` to recover an input without a writer or a stored output without a reader.
For example, a stored DOT file can give a new SVG. A stored PNG returns its exact bytes through recovery.
There is no rule that reconstructs a DOT graph from a PNG.
