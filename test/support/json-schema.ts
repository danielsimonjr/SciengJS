/**
 * A validator for the subset of JSON Schema (draft 2020-12) that the schema files of `schemas/` use. The keywords are
 * type, const, enum, required, properties, additionalProperties (a schema), items, minItems, maxItems, minimum, anyOf
 * and a `$ref` to `#/$defs/<name>`. A keyword outside this list makes the validator throw, so that a schema file cannot
 * use a rule that no test applies.
 */
export type Schema = Record<string, unknown>;

const KEYWORDS = new Set([
  "$schema", "$id", "$defs", "$ref", "title", "description", "type", "const", "enum", "required", "properties",
  "additionalProperties", "items", "minItems", "maxItems", "minimum", "anyOf",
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

function check(schema: Schema, value: unknown, path: string, root: Schema, problems: string[]): void {
  for (const key of Object.keys(schema)) {
    if (!KEYWORDS.has(key)) throw new Error(`the validator does not know the keyword ${key} at ${path}`);
  }
  if (typeof schema.$ref === "string") {
    const name = /^#\/\$defs\/([A-Za-z]+)$/.exec(schema.$ref)?.[1];
    const target = name === undefined ? undefined : (root.$defs as Record<string, Schema> | undefined)?.[name];
    if (target === undefined) throw new Error(`the reference ${schema.$ref} names no definition`);
    check(target, value, path, root, problems);
    return;
  }
  if (typeof schema.type === "string" && !typeMatches(schema.type, value)) {
    problems.push(`${path}: must be ${schema.type}, is ${typeOf(value)}`);
    return;
  }
  if ("const" in schema && value !== schema.const) problems.push(`${path}: must be ${JSON.stringify(schema.const)}`);
  if (Array.isArray(schema.enum) && !schema.enum.includes(value)) problems.push(`${path}: ${JSON.stringify(value)} is not in the enum`);
  if (typeof schema.minimum === "number" && typeof value === "number" && value < schema.minimum) problems.push(`${path}: is less than ${schema.minimum}`);
  if (Array.isArray(schema.anyOf)) {
    const passes = (schema.anyOf as Schema[]).some((option) => {
      const inner: string[] = [];
      check(option, value, path, root, inner);
      return inner.length === 0;
    });
    if (!passes) problems.push(`${path}: matches no schema of anyOf`);
  }
  if (Array.isArray(value)) {
    if (typeof schema.minItems === "number" && value.length < schema.minItems) problems.push(`${path}: has fewer than ${schema.minItems} items`);
    if (typeof schema.maxItems === "number" && value.length > schema.maxItems) problems.push(`${path}: has more than ${schema.maxItems} items`);
    if (schema.items !== undefined) value.forEach((item, index) => check(schema.items as Schema, item, `${path}[${index}]`, root, problems));
  } else if (typeof value === "object" && value !== null) {
    const record = value as Record<string, unknown>;
    const properties = (schema.properties ?? {}) as Record<string, Schema>;
    for (const name of (schema.required ?? []) as string[]) {
      if (!Object.hasOwn(record, name)) problems.push(`${path}: lacks ${name}`);
    }
    for (const [name, item] of Object.entries(record)) {
      if (Object.hasOwn(properties, name)) check(properties[name]!, item, `${path}.${name}`, root, problems);
      else if (schema.additionalProperties !== undefined) check(schema.additionalProperties as Schema, item, `${path}.${name}`, root, problems);
    }
  }
}

/** Checks a value against a schema and returns the problems, each with the path of its value. A valid value gives an empty list. */
export function validate(schema: Schema, value: unknown): string[] {
  const problems: string[] = [];
  check(schema, value, "$", schema, problems);
  return problems;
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
