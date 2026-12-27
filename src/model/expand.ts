import { limitError } from "../errors.ts";
import { count, fields, invalid, list, object, text } from "./fields.ts";
import { streamModelJson } from "./json.ts";
import { IdScope } from "./names.ts";
import type { Checked, Element } from "./reader.ts";

const identity = [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1];

function multiply(a: number[], b: number[]): number[] {
  const result = new Array<number>(16).fill(0);
  for (let col = 0; col < 4; col++) for (let row = 0; row < 4; row++) {
    for (let i = 0; i < 4; i++) result[col*4+row] += a[i*4+row]*b[col*4+i];
    if (!Number.isFinite(result[col*4+row])) invalid("non-finite placement");
  }
  return result;
}

function vector(value: unknown, fallback: number): number[] {
  const values = list(value);
  if ((values.length !== 2 && values.length !== 3) || !values.every(Number.isFinite)) invalid("invalid vector");
  return [Number(values[0]),Number(values[1]),Number(values[2] ?? fallback)];
}

function placement(use: Element, definition: Element, index: number): number[] {
  const result = identity.slice();
  const point = vector(definition.basePoint ?? [0,0],0);
  for (let i=0;i<3;i++) result[i+12] = -point[i];
  let matrix = result;
  for (const raw of list(use.transform,true)) {
    const step = fields(raw,["type","value"]);
    const m = identity.slice();
    if (step.type === "translate" || step.type === "scale") {
      const scale = step.type === "scale";
      const values = vector(step.value,scale ? 1 : 0);
      values.forEach((v,i)=> { m[scale ? i*5 : 12+i] = v; });
    } else if (step.type === "rotate") {
      if (!Number.isFinite(step.value)) invalid("invalid angle");
      const angle = (Number(step.value) % 360) * Math.PI / 180;
      m[0] = m[5] = Math.cos(angle);
      m[1] = Math.sin(angle);
      m[4] = -m[1];
    } else if (step.type === "matrix") {
      const entries = list(step.value);
      if (entries.length !== 16 || !entries.every(Number.isFinite)) invalid("invalid matrix");
      matrix = multiply(entries as number[],matrix);
      continue;
    } else invalid("invalid transform");
    matrix = multiply(m,matrix);
  }
  for (const raw of list(use.repeat,true)) {
    const repeat = fields(raw,["count","step","frame"]);
    const n = count(repeat.count,1);
    const axis = ["x","y","z"].indexOf(text(repeat.frame));
    if (axis < 0 || !Number.isFinite(repeat.step)) invalid("invalid repeat step");
    matrix[12+axis] += (index % n)*Number(repeat.step);
    if (!Number.isFinite(matrix[12+axis])) invalid("non-finite repeat");
    index = Math.floor(index/n);
  }
  return matrix;
}

function repeats(use: Element, cap: number): number {
  let product = 1;
  for (const raw of list(use.repeat,true)) {
    const n = count(fields(raw).count,1);
    if (n > cap/product) throw limitError("maxExpansion","too many repeated placements");
    product *= n;
  }
  return product;
}

function children(node: Element): Element[] {
  const result = (node.children ?? []).slice();
  for (const level of node.levels ?? []) result.push(level.node);
  if (node.type === "core:embed" && object(node.root)) result.push(node.root as Element);
  return result;
}

interface Cost { count: number; depth: number; flat: number; bytes: number; embeds: number }

// One scan per placed definition. Repeated uses multiply the resulting cost.
// Each use pays separately for the values it supplies to inherited fields.
function copyCost(definition: Element, cap: number) {
  let bytes = 0;
  const inherited = new Map<string,number>();
  streamModelJson(definition, token => { bytes = Math.min(cap,bytes+Buffer.byteLength(token)); }, false, value => {
    if (object(value)) {
      if (Object.hasOwn(value,"offset") && Object.hasOwn(value,"length") && Number.isSafeInteger(value.decodedLength)) {
        bytes = Math.min(cap,bytes+count(value.decodedLength));
      }
      if (typeof value.type === "string" && object(value.props)) for (const [name,prop] of Object.entries(value.props)) {
        if (object(prop) && prop.byUse === true) inherited.set(name,(inherited.get(name) ?? 0)+1);
      }
    }
    return value;
  });
  return {bytes,inherited};
}

/** Checks every edge for cycles and computes the cost before allocating copies. */
export function checkExpansion(checked: Checked, flatten = false): number {
  const {model,definitions,limits} = checked;
  if (!definitions.size) return 0;
  const costs = new Map<Element,Cost>();
  const copies = new Map<Element,ReturnType<typeof copyCost>>();
  const cap = limits.maxSourceBytes+1;
  let remaining = limits.maxSourceBytes - (checked.contentBytes ?? 0);
  const active = new Set<Element>();
  const stack = [{node:model.root,leave:false}];
  while (stack.length) {
    const {node,leave} = stack.pop()!;
    if (costs.has(node)) continue;
    const target = definitions.get(node);
    const nested = children(node);
    if (!leave) {
      if (active.has(node)) invalid("cyclic use");
      active.add(node);
      stack.push({node,leave:true});
      if (target) stack.push({node:target,leave:false});
      for (const child of nested) {
        // The validator has already checked unused definitions for cycles.
        if (flatten && checked.kinds?.get(child)?.definition) continue;
        stack.push({node:child,leave:false});
      }
      continue;
    }
    active.delete(node);
    const cost: Cost = { count:0, depth:0, flat:1, bytes:0, embeds:node.type === "core:embed" ? 1 : 0 };
    for (const child of nested) {
      if (checked.kinds?.get(child)?.definition) continue;
      const sub = costs.get(child)!;
      cost.count = Math.min(limits.maxExpansion+1,cost.count+sub.count);
      cost.depth = Math.max(cost.depth,sub.depth);
      cost.bytes = Math.min(cap,cost.bytes+sub.bytes);
      cost.embeds = Math.min(limits.maxEmbeds+1,cost.embeds+sub.embeds);
      cost.flat = Math.min(limits.maxModelElements+1,cost.flat+sub.flat);
    }
    if (target) {
      const sub = costs.get(target)!;
      const n = repeats(node,limits.maxExpansion);
      placement(node,target,n-1);
      cost.count = Math.min(limits.maxExpansion+1,n*(sub.count+1));
      cost.depth = sub.depth+1;
      cost.flat = Math.min(limits.maxModelElements+1,n*sub.flat);
      cost.embeds = Math.min(limits.maxEmbeds+1,n*sub.embeds);
      if (flatten) {
        let copy = copies.get(target);
        if (!copy) {
          copy = copyCost(target,cap);
          remaining -= copy.bytes;
          if (remaining < 0) throw limitError("maxSourceBytes","placed content too large");
          copies.set(target,copy);
        }
        let bytes = copy.bytes + sub.bytes;
        for (const [key,times] of copy.inherited) {
          const value = node.props?.[key];
          if (value !== undefined) streamModelJson(value,token=>{bytes += times*Buffer.byteLength(token);});
        }
        cost.bytes = Math.min(cap,n*bytes);
      }
    }
    if (cost.depth > limits.maxUseDepth) throw limitError("maxUseDepth","placement depth exceeded");
    costs.set(node,cost);
  }
  const root = costs.get(model.root)!;
  if (root.count > limits.maxExpansion) throw limitError("maxExpansion","too many placements");
  if (flatten && root.bytes + (checked.contentBytes ?? 0) > limits.maxSourceBytes) throw limitError("maxSourceBytes","placed content too large");
  if (flatten && root.embeds > limits.maxEmbeds) throw limitError("maxEmbeds","too many placed embeds");
  return root.flat;
}

/** One resolved placement. The matrix uses column-major order and includes enclosing transforms. */
export interface Placement {
  id: string;
  definition: Element;
  copy: Element;
  matrix: number[];
}

// Copy the element tree first, then remap links. Data buffers stay shared and read-only.
function placedTree(checked: Checked, target: Element, use: Element, parent: string, index: number, ids: IdScope) {
  const copies = new Map<Element,Element>();
  const names = new Map<string,string>();
  const work = [{source:target,parent,index}];
  while (work.length) {
    const job = work.pop()!;
    const {source} = job;
    const key = typeof source.key === "string" ? source.key : undefined;
    const id = ids.allocate({parentId:job.parent,kind:source.type,key,index:job.index,copy:true});
    const copy = {...source,id};
    if (source.id !== undefined) names.set(source.id,id);
    copies.set(source,copy);
    const counts = new Map<string,number>();
    const jobs = [];
    for (const child of source.children ?? []) {
      if (checked.kinds?.get(child)?.definition) continue;
      const token = JSON.stringify([child.type,child.key]);
      const i = counts.get(token) ?? 0;
      counts.set(token,i+1);
      jobs.push({source:child,parent:id,index:i});
    }
    for (let i=jobs.length-1;i>=0;i--) work.push(jobs[i]);
  }
  const remap = (ref: unknown) => typeof ref === "string" ? names.get(ref) ?? ref : ref;
  for (const [source,copy] of copies) {
    if (source.children) copy.children = source.children.filter(child=>copies.has(child)).map(child=>copies.get(child)!);
    if (source.ends) copy.ends = source.ends.map(end=>({...end,ref:remap(end.ref)}));
    if (source.props) {
      copy.props = {...source.props};
      for (const [name,value] of Object.entries(source.props)) {
        if (checked.kinds?.get(source)?.props[name] === "ref") copy.props[name] = remap(value);
        if (object(value) && value.byUse === true) {
          if (!Object.hasOwn(use.props ?? {},name)) invalid("missing inherited property");
          copy.props[name] = use.props![name];
        }
      }
    }
  }
  return copies;
}

/** Visits placed definitions in draw order, excluding their original declarations. */
export function expandUses(checked: Checked): Placement[] {
  if (checkExpansion(checked,true) > checked.limits.maxModelElements) throw limitError("maxModelElements","flattened model too large");
  const result: Placement[] = [];
  if (!checked.definitions.size) return result;
  const written = new Set<string>();
  for (const node of checked.kinds?.keys() ?? []) if (node.id && node.id !== "#root") written.add(node.id);
  const ids = new IdScope(written);
  const stack = [{node:checked.model.root,parentId:"#root",matrix:identity,index:0,copies:new Map<Element,Element>()}];
  while (stack.length) {
    const job = stack.pop()!;
    const {node,index} = job;
    const target = checked.definitions.get(node);
    let {parentId,matrix,copies} = job;
    const instance = copies.get(node) ?? node;
    if (target) {
      const useId = instance.id ?? (index ? parentId : ids.allocate({parentId,kind:node.type,index:0,copy:true}));
      if (index+1 < repeats(node,checked.limits.maxExpansion)) stack.push({...job,index:index+1,parentId:useId});
      matrix = multiply(matrix,placement(node,target,index));
      copies = placedTree(checked,target,instance,useId,index,ids);
      const copy = copies.get(target)!;
      parentId = copy.id!;
      result.push({id:parentId,definition:target,copy,matrix});
    } else if (instance.id) parentId = instance.id;
    for (const child of children(target ?? node).reverse()) {
      if (!checked.kinds?.get(child)?.definition) stack.push({node:child,parentId,matrix,index:0,copies});
    }
  }
  return result;
}
