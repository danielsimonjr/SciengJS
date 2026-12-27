type Build = (source: string, copies: number) => string;
function repeat(text: string, n: number, copy: (s: string, i: number) => string): string {
  return Array.from({ length: n }, (_, i) => copy(text, i)).join("");
}

// These patterns select complete records of the pinned fixtures, not arbitrary user documents.
const graphml: Build = (s, n) => s.replace(/    <node id="n0"[\s\S]*?(?=    <locator)/,
  block => repeat(block, n, (t, i) => t.replace(/\bn[012]\b/g, "$&_" + i)));

const gexf: Build = (s, n) => s.replace(/<(nodes|edges)>\n([\s\S]*?)    <\/\1>/g,
  (_, tag: string, block: string) => "<" + tag + ">\n" + repeat(block, n,
    (t, i) => t.replace(/(id|source|target)="(\d+)"/g, '$1="$2_' + i + '"')) + "    </" + tag + ">");

const scxml: Build = (s, n) => s.replace(/  <state id="closed"[\s\S]*?<\/final>\n/,
  block => repeat(block, n, (t, i) => t.replace(/((?:id|target|initial)="|In\(')(\w+)/g, "$1$2_" + i)))
  .replace('initial="closed"', 'initial="closed_0"');

const cmmn: Build = (s, n) => s.replace(
  /      <cmmn:planItem id="pi_register"[\s\S]*?<\/cmmn:planItem>\n|      <cmmn:sentry id="s_file"[\s\S]*?<\/cmmn:sentry>\n|      <cmmn:humanTask id="ht_register".*\n/g,
  block => repeat(block, n, (t, i) => i === 0 ? t : t.replace(/\b(pi_register|en_register|ht_register|s_file|on_file)\b/g, "$&_" + i)));

const bpmn: Build = (s, n) => s.replace(
  /        <bpmn:flowNodeRef>pack.*\n|    <bpmn:task id="pack".*\n|    <bpmn:sequenceFlow id="f[35]".*\n|      <bpmndi:BPMNShape id="pack_di"[\s\S]*?<\/bpmndi:BPMNShape>\n|      <bpmndi:BPMNEdge id="f[35]_di"[\s\S]*?<\/bpmndi:BPMNEdge>\n/g,
  block => repeat(block, n, (t, i) => i === 0 ? t : t
    .replace(">pack<", ">pack_" + i + "<")
    .replace(/"(pack|f3|f5)(_di)?"/g, '"$1_' + i + '$2"')
    .replace(/x="(\d+)" y="(\d+)"/g, (pair, x, y) => {
      // Keep the endpoints on the common gateway and end event.
      if (y === "90" || y === "83") return pair;
      const dx = x === "335" || x === "618" ? 0 : i % 40 * 130;
      return 'x="' + (Number(x) + dx) + '" y="' + (Number(y) + Math.floor(i / 40) * 110) + '"';
    })));

const modelica: Build = (s, n) => s.replace(/    Tank tank;\n    Valve valve;\n|    connect\(tank.*\n/g,
  block => repeat(block, n, (t, i) => t.replace(/\b(tank|valve)\b/g, "$&" + i)));

export const graphs: Record<string, Build> = {
  graphml, gexf, scxml, cmmn, bpmn, modelica,
  dot: (s, n) => s.replace(/  a \[shape[\s\S]*?(?=})/, block =>
    repeat(block, n, (t, i) => t.replace(/\b[abc]\b/g, "$&" + i))),
  mermaid: (s, n) => s.replace(/loop Every[\s\S]*/, block =>
    repeat(block, n, (t, i) => t.replace("Poll", "Poll " + i))),
  sysml: (s, n) => repeat(s, n, (t, i) =>
    t.replace(/\b(Safety|BrakeSafety|vehicleSafety|Brake|Lamp|Vehicle)\b/g, "$&" + i)),
  newick: (s, n) => "(" + Array.from({ length: n }, (_, i) =>
    s.trim().slice(0, -1).replace(/t\d+/g, "$&_" + i)).join(",") + ");",
  dmn: (s, n) => s.replace(/      <rule>.*?580.*?<\/rule>\n/, rule =>
    repeat(rule, n, (t, i) => {
      // Split the first range into disjoint intervals under the UNIQUE hit policy.
      const upper = 581 - n + i;
      const range = i === 0 ? "&lt; " + upper : "[" + (upper - 1) + ".." + upper + ")";
      return t.replace("<rule>", '<rule id="r' + i + '">').replace("&lt; 580", range);
    })),
};
