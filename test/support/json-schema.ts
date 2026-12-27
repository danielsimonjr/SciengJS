/** Check the subset of draft 2020-12 in the structure and model output. Reject unknown keywords. */
export type Schema = Record<string, unknown>;

const KEYWORDS = new Set([
  "$schema", "$id", "$defs", "$ref", "$comment", "title", "description", "type", "const", "enum", "required", "properties",
  "additionalProperties", "items", "minItems", "maxItems", "minimum", "maximum", "anyOf", "oneOf", "not", "if", "then",
  "propertyNames", "prefixItems", "minLength", "maxLength", "pattern", "dependentRequired",
]);

function typeOf(value: unknown): string {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  return typeof value;
}

function typeMatches(type: string, value: unknown): boolean {
  if (type === "integer") return typeof value === "number" && Number.isInteger(value);
  if (type === "number") return typeof value === "number" && Number.isFinite(value);
  return typeOf(value) === type;
}

/** The explicit stack also holds the checks that depend on the result of another schema. */
export function validate(root: Schema, value: unknown): string[] {
  const tasks: (() => void)[] = [];
  const errors: string[] = [];
  function schedule(rule: unknown, item: unknown, path: string, problems: string[]) {
    if (rule === false) problems.push(path + ": not permitted");
    else if (rule !== true && rule !== undefined) tasks.push(() => check(rule as Schema, item, path, problems));
  }
  function check(schema: Schema, value: unknown, path: string, problems: string[]) {
    for (const key of Object.keys(schema)) {
      if (!KEYWORDS.has(key)) throw new Error(`the validator does not know the keyword ${key} at ${path}`);
    }
    if (typeof schema.$ref === "string") {
      const name = /^#\/\$defs\/([A-Za-z]+)$/.exec(schema.$ref)?.[1];
      const defs = root.$defs as Record<string, Schema> | undefined;
      if (!name || !defs || !Object.hasOwn(defs, name)) throw new Error(`the reference ${schema.$ref} names no definition`);
      schedule(defs[name], value, path, problems);
    }
    if (typeof schema.type === "string" && !typeMatches(schema.type, value)) {
      problems.push(`${path}: must be ${schema.type}, is ${typeOf(value)}`);
      return;
    }
    if ("const" in schema && value !== schema.const) problems.push(`${path}: must be ${JSON.stringify(schema.const)}`);
    if (Array.isArray(schema.enum) && !schema.enum.includes(value)) problems.push(path + ": not in enum");
    if (typeof value === "number") {
      if (typeof schema.minimum === "number" && value < schema.minimum) problems.push(path + ": below minimum");
      if (typeof schema.maximum === "number" && value > schema.maximum) problems.push(path + ": above maximum");
    }
    if (typeof value === "string") {
      if (typeof schema.pattern === "string" && !new RegExp(schema.pattern,"u").test(value)) problems.push(path + ": pattern mismatch");
      if (typeof schema.minLength === "number" && [...value].length < schema.minLength) problems.push(path + ": too short");
      if (typeof schema.maxLength === "number" && [...value].length > schema.maxLength) problems.push(path + ": too long");
    }
    for (const key of ["anyOf","oneOf"]) {
      const choices = schema[key];
      if (!Array.isArray(choices)) continue;
      const results: string[][] = choices.map(() => []);
      tasks.push(() => {
        const matches = results.filter(result => !result.length).length;
        if (!matches || (key === "oneOf" && matches > 1)) problems.push(path + ": failed " + key);
      });
      choices.forEach((option, i) => schedule(option, value, path, results[i]));
    }
    if ("not" in schema) {
      const negative: string[] = [];
      tasks.push(() => { if (!negative.length) problems.push(path + ": excluded by not"); });
      schedule(schema.not, value, path, negative);
    }
    if ("if" in schema) {
      const condition: string[] = [];
      tasks.push(() => { if (!condition.length) schedule(schema.then, value, path, problems); });
      schedule(schema.if, value, path, condition);
    }
    if (Array.isArray(value)) {
      if (typeof schema.minItems === "number" && value.length < schema.minItems) problems.push(path + ": too few items");
      if (typeof schema.maxItems === "number" && value.length > schema.maxItems) problems.push(path + ": too many items");
      const prefix = (schema.prefixItems ?? []) as Schema[];
      value.forEach((item, i) => schedule(i < prefix.length ? prefix[i] : schema.items, item, path + "[" + i + "]", problems));
    } else if (typeof value === "object" && value !== null) {
      const properties = (schema.properties ?? {}) as Record<string, Schema>;
      const required = [...(schema.required ?? []) as string[]];
      for (const [name, needs] of Object.entries((schema.dependentRequired ?? {}) as Record<string,string[]>)) {
        if (Object.hasOwn(value,name)) required.push(...needs);
      }
      for (const name of required) if (!Object.hasOwn(value, name)) problems.push(path + ": lacks " + name);
      for (const [name, item] of Object.entries(value)) {
        schedule(schema.propertyNames, name, path + "." + name, problems);
        schedule(Object.hasOwn(properties, name) ? properties[name] : schema.additionalProperties, item, path + "." + name, problems);
      }
    }
  }
  schedule(root, value, "$", errors);
  while (tasks.length) tasks.pop()!();
  return errors;
}

/** The names of the properties that a schema declares for the value at each path of the value, for a test of unknown fields. */
export function undeclaredFields(schema: Schema, value: unknown, root: Schema = schema, path = "$"): string[] {
  let current = schema;
  if (typeof current.$ref === "string") current = (root.$defs as Record<string, Schema>)[current.$ref.replace("#/$defs/", "")]!;
  if (Array.isArray(value)) {
    return current.items === undefined ? [] : value.flatMap((item, index) => undeclaredFields(current.items as Schema, item, root, `${path}[${index}]`));
  }
  if (typeof value !== "object" || value === null) return [];
  if (current.additionalProperties !== undefined) return [];
  const properties = (current.properties ?? {}) as Record<string, Schema>;
  return Object.entries(value).flatMap(([name, item]) =>
    Object.hasOwn(properties, name) ? undeclaredFields(properties[name]!, item, root, `${path}.${name}`) : [`${path}.${name}`],
  );
}
