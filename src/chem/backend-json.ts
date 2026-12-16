import { RenderError } from "../errors.ts";
import { sourceText } from "../graph/text.ts";
import type { RecordsStructure } from "../structure/types.ts";
import { STRUCTURE_VERSION } from "../structure/types.ts";
import { writeStructure } from "../structure/write.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { checkSdfRecord, readSdf } from "./sdf.ts";

/**
 * Renders sdf to json: the records schema of the structure output, with the data fields of each record. The record
 * reader reads the file, and the Molfile check of each record gives its atom count and its bond count. The toolkit
 * does not load. The pair takes no option.
 */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  for (const key of Object.keys(request.options)) throw new RenderError("E_INPUT", `sdf to json takes no option ${key}`);
  const structure: RecordsStructure = {
    schema: "records",
    version: STRUCTURE_VERSION,
    source: "sdf",
    records: readSdf(sourceText(request.source)).map((record) => {
      const checked = checkSdfRecord(record);
      return {
        number: record.number,
        line: record.line,
        ...(record.name === undefined ? {} : { name: record.name }),
        atoms: checked.atoms,
        bonds: checked.bonds,
        fields: record.fields,
      };
    }),
  };
  const out = writeStructure(structure, request.settings.maxMemoryMb);
  return { bytes: out.bytes, warnings: out.warnings };
}
