/**
 * The public surface of the BPMN stage. The surface holds the strict XML reader, the mapper of the BPMN 2.0 subset, the
 * DOT writer, the SVG writer for a file with complete positions, and the SVG render.
 */
export {
  readXml,
  xmlAttribute,
  xmlPosition,
  MAX_XML_ATTRIBUTES,
  MAX_XML_ELEMENTS,
  MAX_XML_NAME,
  MAX_XML_TEXT,
  MAX_XML_VALUE,
  type XmlAttribute,
  type XmlDocument,
  type XmlElement,
} from "../xml/strict.ts";
export { readBpmn, BPMN_NAMESPACE, type BpmnAttachment, type BpmnFlow, type BpmnFrame, type BpmnModel, type BpmnNode, type BpmnNodeKind } from "./model.ts";
export { MAX_BPMN_COORDINATE, MAX_BPMN_NUMBER, MAX_BPMN_PAGE, type BpmnBounds, type BpmnDiagram, type BpmnEdge, type BpmnPoint, type BpmnShape } from "./di.ts";
export { drawBpmn, type BpmnDrawing } from "./svg.ts";
export { bpmnToDot } from "./dot.ts";
export { renderBpmnSvg, type BpmnSvg } from "./render.ts";
