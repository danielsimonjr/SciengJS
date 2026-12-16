import { sourceText } from "../graph/text.ts";
import { STRUCTURE_VERSION, type TreeNode, type TreeStructure } from "../structure/types.ts";
import { writeStructure } from "../structure/write.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { readNewick, type NewickTree } from "./reader.ts";

/** The tree schema of one tree: the flat node list of the reader, each node with the fields that the source gives. */
export function newickToTree(tree: NewickTree): TreeStructure {
  const nodes = tree.nodes.map((node): TreeNode => ({
    ...(node.name === undefined ? {} : { name: node.name }),
    ...(node.length === undefined ? {} : { length: node.length }),
    ...(node.support === undefined ? {} : { support: node.support }),
    ...(node.children.length === 0 ? {} : { children: node.children }),
  }));
  return { schema: "tree", version: STRUCTURE_VERSION, source: "newick", nodes };
}

/**
 * Renders one Newick source to json: the tree schema of the structure output. The output runs no layout, so it gives
 * no warning for a length. The worker calls this function for the newick:json pair. The pair takes no option.
 */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  const out = writeStructure(newickToTree(readNewick(sourceText(request.source))), request.settings.maxMemoryMb);
  return { bytes: out.bytes, warnings: out.warnings };
}
