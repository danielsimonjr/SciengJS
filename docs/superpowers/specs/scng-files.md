# Scieng Universal Model files

[Issue 339](https://github.com/danielsimonjr/SciengJS/issues/339) covers the two forms of the same model.
The [core](2026-11-01-scieng-engine-design.md#the-model-core) defines the fields, limits and version rules.
The [container](2026-11-01-scieng-engine-design.md#the-container-bytes) defines the bytes.

| File ending | Format | Media type | Use |
|---|---|---|---|
| `.scng` | `scng` | `application/vnd.scieng.model` | Default for storage and exchange, with optional binary data |
| `.scng.json` | `model` | `application/vnd.scieng.model+json` | UTF-8 text for edits, tools and version control |

## Names

Match the full ending of the last part of a file path. Accept upper and lower case.
Both slash and backslash separate parts. At least one character must come before the ending.
A plain `.json` name has no model format. Do not infer a format from the content.
Write the ending in lower case. Replace the complete known ending and keep all other dots.
For example, `run.2.SCNG.JSON` becomes `run.2.scng`.
The version is in the document. A name has no effect on version checks.

## Content

A text file holds one JSON object. Use UTF-8 without a byte order mark.
The example gives a complete document for `note.scng.json`.

```json
{
  "scieng": { "version": "0.1", "minVersion": "0.1" },
  "root": { "type": "core:comment", "props": { "text": "Pump 1" } }
}
```

A binary file starts with `89 53 43 4e 47 0d 0a 1a` in hex.
The fixed header has 64 bytes. The JSON region ends at a multiple of 64 bytes.
Only the binary form can store chunks. A file can have an empty binary region.

## File API

The experimental package entry `@danielsimonjr/sciengjs/model` works in memory.
The caller supplies a name and the data. The engine opens no path and makes no network request.

- `MODEL_FILE_FORMATS` gives the extension, media type and binary flag of each format.
- `modelFormatFromPath(path)` returns the format or `undefined`.
- `modelFileName(path, format)` changes a known ending or adds an ending to a base name.
  The default is `scng`.
- `readModelFile(path, source)` accepts bytes for either form. A string is valid only for text.
  The result gives the format, the model, the warnings and a map of decoded chunks by reference.
- `convertModelFile(path, source, format)` returns bytes, format, media type and warnings.
  The default output is `scng`. A copy in the same format preserves the bytes.
  Text becomes a container with inline data. A container with no binary data can become text.
  A container with binary data must stay binary. Never discard a chunk or write an external reference.

Both operations check the input before a result. The default core limits apply.
The JSON limit is 64 MiB. The array budget is 512 MiB and includes the container and the required copies.
For untrusted data use a worker with time and memory limits. The functions run in the calling thread.
An unknown file ending, an unsupported version or a conversion that would lose data gives `E_UNSUPPORTED`.
Malformed data gives `E_INPUT`. A size above a limit gives `E_LIMIT`.
The [source file API](source-files.md) covers each native input and output. The render API can also read a stored source.
