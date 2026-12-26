import { writeFileSync } from "node:fs";
import { dicom } from "../support/dicom.ts";
writeFileSync(new URL("./dicom/grey.dcm", import.meta.url), dicom());
