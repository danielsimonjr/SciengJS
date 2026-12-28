# Markdown Zipped Container

Issue [352](https://github.com/danielsimonjr/SciengJS/issues/352) adds offline documents.
Use the [MDZ 2.0 RC1 specification](https://github.com/danielsimonjr/mdz/blob/master/spec/MDZ_FORMAT_SPECIFICATION_v2.0.md).
The file extension is `.mdz`. The proposed media type is `application/vnd.mdz-container+zip`.

## Read

- The input type `mdz` takes bytes. The public `check` function reads the container without drawing a page.
- Accept the supported MDZ 2.0 and legacy 1.1 subsets. Read stored and deflated ZIP members in memory.
- Check the manifest version, document fields, entry points, declared assets, paths, sizes, CRCs and supported digests. Check the physical order of local headers for 2.0.
- Reject unsafe or conflicting names. Do not extract files to disk. Reject encrypted archives and unsupported compression.
- Limit the archive to 1024 entries and the expanded data to 32 MiB. The configured source, worker and output limits still apply.
- Limit the manifest to 100000 JSON values. Limit page input to 100000 lines and the tables to 100000 cells after padding.
  A local image reference can have up to 4096 characters. The existing limits on the size and count of images apply.
- The manifest reader can use the bounded JSON parser and canonical JSON writer of `model/json.ts`.
  Use only these two helpers to reject duplicate keys and to check a manifest checksum. Keep model validation separate.
- Check SHA-256 and SHA-512. Warn on BLAKE3 and signatures. The reader and renderer report a digest mismatch as `E_INTEGRITY`.
  The check API reports this fault of the input as an `E_INPUT` diagnostic.
- The `./mdz` module gives `readMdz` for the manifest, primary Markdown, file map and warnings.
  The map preserves the bytes of embedded data, including the source of a MathTS workbook.
- The `md` output gives the original primary bytes with the other resources as assets. The `json` structure gives the manifest, primary text and file inventory.
- The `html` and `pdf` outputs use the Markdown document stage. The browser draws the whole page for PNG, WebP and JPEG.
  The SVG wraps a static PNG. The page options include `strict`. WebP and JPEG also take `quality`.
- Resolve safe local images in memory. Disable network access. Do not execute embedded scripts, cells, kernels or included documents.
  Show unsupported features as static content or report their omission. A digest does not authenticate a signer.
- Both model formats preserve the original archive for exact recovery with `unpackSourceFile`. A stored archive uses the same native views.

## Write

- The output `mdz` accepts Markdown, HTML, Jupyter, CAD, DMN, Lean and YAML. Each existing Markdown writer keeps its options.
  Markdown input accepts an optional title. The HTML conversion follows the explicit image download and browser options of that stage.
- The `./mdz` module gives `writeMdz` for Markdown with an optional title and embedded files. Write UTF-8 names and text.
- Write a deterministic MDZ 2.0 ZIP. Put `manifest.json` first and `document.md` second. Order the assets by section 10.2.
  Derive the document UUID from the content. Use a fixed UTC date for generated documents. Include SHA-256 digests for the content and assets.
- The static reader and writer do not implement a full viewer, profiles, signature checks or interactive notebooks.
