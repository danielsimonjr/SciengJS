/**
 * The mapper from the model of a DMN file to the `decision` schema of the structure output. The output holds the
 * requirements graph and each decision table. An entry of a rule is the text of the file: the mapper never evaluates
 * a FEEL expression. The mapper runs no layout.
 */
import { STRUCTURE_VERSION, type DecisionNode, type DecisionStructure, type DecisionTable } from "../structure/types.ts";
import type { DmnModel, DmnNode, DmnNodeKind } from "./model.ts";

/** The name of each node kind in the output: the local name of its element. */
const KIND_NAMES: Readonly<Record<DmnNodeKind, DecisionNode["kind"]>> = {
  decision: "decision",
  input: "inputData",
  knowledge: "businessKnowledgeModel",
  source: "knowledgeSource",
};

/** One field with a text, or no field for the empty text. */
function given<K extends string>(key: K, text: string | undefined): { [P in K]?: string } {
  return (text === undefined || text === "" ? {} : { [key]: text }) as { [P in K]?: string };
}

/** The table of one decision. The field `node` is the position of the decision in the node list. */
function tableOf(node: DmnNode): DecisionTable {
  const table = node.table!;
  return {
    node: node.key,
    // The reader accepts only the names of the schema.
    hitPolicy: table.hitPolicy as DecisionTable["hitPolicy"],
    ...(table.aggregation === undefined ? {} : { aggregation: table.aggregation as NonNullable<DecisionTable["aggregation"]> }),
    inputs: table.inputs.map((input) => ({ ...given("label", input.label), ...given("expression", input.expression), ...given("typeRef", input.typeRef) })),
    outputs: table.outputs.map((output) => ({ ...given("label", output.label), ...given("name", output.name), ...given("typeRef", output.typeRef) })),
    annotations: [...table.annotations],
    rules: table.rules.map((rule) => ({ inputs: [...rule.inputs], outputs: [...rule.outputs], annotations: [...rule.annotations] })),
  };
}

/**
 * The `decision` schema of one model. The graph is always the whole graph of the file, so the position of a node is
 * the same for each call. With a decision, the table list holds only the table of that decision, and the
 * field `decision` holds its `id`.
 */
export function dmnToStructure(model: DmnModel, decision?: DmnNode): DecisionStructure {
  const nodes = model.nodes.map((node): DecisionNode => ({ ...given("id", node.id), name: node.name, kind: KIND_NAMES[node.kind] }));
  const edges = model.requirements.map((requirement) => ({ source: requirement.from, target: requirement.to, kind: requirement.kind }));
  const holders = decision === undefined ? model.nodes.filter((node) => node.table !== undefined) : [decision];
  return { schema: "decision", version: STRUCTURE_VERSION, source: "dmn", ...given("name", model.name), ...given("decision", decision?.id), nodes, edges, tables: holders.map(tableOf) };
}
