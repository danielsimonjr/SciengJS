# Viewer reload tool

Install the repository dependencies with `bun install --frozen-lockfile`.
From the repository root, run the tool with the path to one model file.

```sh
bun tools/viewer/watch.ts test/corpus/cad/cube-sphere.json
```

Use `.json` or `.cad` for a CAD document, `.step` or `.stp` for STEP, `.iges` or `.igs` for IGES, or `.brep` for BREP.

Open the address that the tool shows. Keep the page open and save a change to the model file. The page loads the new model after a successful render. If a render fails, read the error in the terminal and correct the file. The page shows the last successful render until you save a valid model.

The tool serves the viewer on `127.0.0.1`. It answers only a request whose Host and Origin are its own address. A request with a foreign Host, a foreign Origin, or a Sec-Fetch-Site of same-site or cross-site gets 403. The browser loads the same pinned fourJS Math modules as the standard HTML viewer. To stop the tool, press Ctrl+C in the terminal.
