function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function valueForSchema(schema: unknown, depth: number): unknown {
  if (!isRecord(schema) || depth > 6) return null;
  if ("default" in schema) return schema.default;
  if ("const" in schema) return schema.const;
  if (Array.isArray(schema.examples) && schema.examples.length > 0) {
    return schema.examples[0];
  }
  if (Array.isArray(schema.enum) && schema.enum.length > 0) {
    return schema.enum[0];
  }

  for (const combinator of ["oneOf", "anyOf"]) {
    const options = schema[combinator];
    if (Array.isArray(options) && options.length > 0) {
      return valueForSchema(options[0], depth + 1);
    }
  }
  if (Array.isArray(schema.allOf)) {
    const merged: Record<string, unknown> = {};
    for (const part of schema.allOf) {
      const value = valueForSchema(
        { ...(isRecord(part) ? part : {}), type: "object" },
        depth + 1,
      );
      if (isRecord(value)) Object.assign(merged, value);
    }
    if (Object.keys(merged).length > 0) return merged;
  }

  let type = schema.type;
  if (Array.isArray(type)) {
    type = type.find((entry) => entry !== "null") ?? "null";
  }

  if (!type) {
    if (isRecord(schema.properties)) type = "object";
    else if (schema.items !== undefined) type = "array";
  }

  if (type === "object") {
    const properties = isRecord(schema.properties) ? schema.properties : {};
    const output: Record<string, unknown> = {};
    for (const [key, propertySchema] of Object.entries(properties)) {
      output[key] = valueForSchema(propertySchema, depth + 1);
    }
    return output;
  }
  if (type === "array") {
    return schema.items !== undefined ? [valueForSchema(schema.items, depth + 1)] : [];
  }
  if (type === "string") return "string";
  if (type === "integer" || type === "number") return 0;
  if (type === "boolean") return false;
  if (type === "null") return null;
  return {};
}

export function buildExampleArgs(schema: unknown): Record<string, unknown> {
  if (!isRecord(schema)) return {};
  const withType = { ...schema, type: schema.type ?? "object" };
  const value = valueForSchema(withType, 0);
  return isRecord(value) ? value : {};
}
