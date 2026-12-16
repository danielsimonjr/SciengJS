import { DIAGNOSTIC_CODES, type Diagnostic, type DiagnosticCode, type DiagnosticSeverity } from "./diagnostics.ts";
import { ENGINE_VERSION } from "./version.ts";

/** One rule of the SARIF tool driver: a diagnostic code and its meaning. */
export interface SarifRule {
  id: string;
  shortDescription: { text: string };
}

/** The location of a SARIF result: the file of the source and, when the diagnostic has a line, the region. */
export interface SarifLocation {
  physicalLocation: {
    artifactLocation: { uri: string };
    region?: { startLine: number; startColumn?: number };
  };
}

/** One result of a SARIF run: one diagnostic. */
export interface SarifResult {
  ruleId: string;
  /** The index of the rule in the driver. A code that the writer does not know has no index. */
  ruleIndex?: number;
  level: "error" | "warning" | "note";
  message: { text: string };
  locations?: SarifLocation[];
}

/** A SARIF 2.1.0 log with one run. */
export interface SarifLog {
  $schema: string;
  version: "2.1.0";
  runs: {
    tool: { driver: { name: string; version: string; rules: SarifRule[] } };
    columnKind: "utf16CodeUnits";
    results: SarifResult[];
  }[];
}

/** The options of the SARIF writer. */
export interface SarifOptions {
  /** The URI of the file of the source. Without it, a result has no location, because a SARIF location needs a file. */
  uri?: string;
}

/** The meaning of each diagnostic code, as the design gives it. */
const RULE_TEXT: Record<DiagnosticCode, string> = {
  E_INPUT: "The source has a fault of syntax or of a value.",
  E_UNSUPPORTED: "The source needs a part that the stage does not hold.",
  E_LIMIT: "The source is over a limit: the size, the nesting, the memory or a limit of a stage.",
  E_TIMEOUT: "The check did not finish within the time limit.",
  W_STAGE: "The stage read the source and changed or ignored a part of it.",
  I_NO_CHECK: "The stage of the source has no check.",
};

/** The SARIF level of each severity. */
const LEVEL: Record<DiagnosticSeverity, SarifResult["level"]> = { error: "error", warning: "warning", info: "note" };

/** The location of one diagnostic in the file `uri`. */
function locationOf(diagnostic: Diagnostic, uri: string): SarifLocation {
  const location: SarifLocation = { physicalLocation: { artifactLocation: { uri } } };
  if (diagnostic.line !== undefined) {
    const region: { startLine: number; startColumn?: number } = { startLine: diagnostic.line };
    if (diagnostic.column !== undefined) region.startColumn = diagnostic.column;
    location.physicalLocation.region = region;
  }
  return location;
}

/**
 * Writes a list of diagnostics as one SARIF 2.1.0 log with one run. The function is pure: it reads no file and it
 * does not change the list. The driver has one rule for each diagnostic code. A column counts UTF-16 code units, and
 * the run says so in `columnKind`.
 */
export function toSarif(diagnostics: readonly Diagnostic[], options: SarifOptions = {}): SarifLog {
  const rules: SarifRule[] = DIAGNOSTIC_CODES.map((id) => ({ id, shortDescription: { text: RULE_TEXT[id] } }));
  const results = diagnostics.map((diagnostic): SarifResult => {
    const ruleIndex = (DIAGNOSTIC_CODES as readonly string[]).indexOf(diagnostic.code);
    return {
      ruleId: diagnostic.code,
      ...(ruleIndex < 0 ? {} : { ruleIndex }),
      level: LEVEL[diagnostic.severity],
      message: { text: diagnostic.message },
      ...(options.uri === undefined ? {} : { locations: [locationOf(diagnostic, options.uri)] }),
    };
  });
  return {
    $schema: "https://json.schemastore.org/sarif-2.1.0.json",
    version: "2.1.0",
    runs: [{ tool: { driver: { name: "sciengjs", version: ENGINE_VERSION, rules } }, columnKind: "utf16CodeUnits", results }],
  };
}
