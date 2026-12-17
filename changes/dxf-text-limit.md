kind: Security

The block expansion of the `dxf` input now limits the text that it puts in the drawing to 10 MiB of UTF-8 bytes. Each copy of a text adds the bytes of its text. A drawing over the limit rejects with `E_LIMIT` before the engine writes the SVG. A drawing with no insert stays in the limit when its source is in the default limit of the source.
