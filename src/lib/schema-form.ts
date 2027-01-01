/**
 * The fields of a form for a tool's input schema. Deliberately small: flat properties get a control
 * and anything nested is typed as JSON, which avoids a form library and its second set of styles.
 */
export type Field = {
  name: string;
  kind: "string" | "number" | "boolean" | "enum" | "json";
  required: boolean;
  description?: string;
  options?: unknown[];
};

type Property = { type?: string | string[]; enum?: unknown[]; description?: string };
type Schema = { properties?: Record<string, unknown>; required?: string[] } | undefined;

function kindOf({ type, enum: options }: Property): Field["kind"] {
  if (options) return "enum";
  const types = (Array.isArray(type) ? type : [type]).filter((item) => item !== "null");
  if (types.length !== 1) return "json";
  if (types[0] === "string" || types[0] === "boolean") return types[0];
  return types[0] === "number" || types[0] === "integer" ? "number" : "json";
}

export function fieldsOf(schema: unknown): Field[] {
  const { properties = {}, required = [] } = (schema as Schema) ?? {};
  return Object.entries(properties).map(([name, value]) => {
    const property = (value ?? {}) as Property;
    // The server wrote the schema: anything that is not what it should be is left out, not rendered.
    const options = Array.isArray(property.enum) ? property.enum : undefined;
    const description = typeof property.description === "string" ? property.description : undefined;
    return { name, kind: kindOf({ ...property, enum: options }), required: Array.isArray(required) && required.includes(name), description, options };
  });
}

const asNumber = (text: string) => (text.trim() !== "" && Number.isFinite(Number(text)) ? Number(text) : undefined);

/** `undefined` leaves the property out. Text that is not yet valid is kept as it was typed. */
export function parseFieldValue(field: Field, text: string): unknown {
  if (text === "") return undefined;
  switch (field.kind) {
    case "string":
      return text;
    case "boolean":
      return text === "true";
    case "enum":
      return field.options?.[Number(text)];
    case "number":
      // "1." and "1.50" are still being typed.
      return String(Number(text)) === text ? Number(text) : text;
    default:
      try {
        return JSON.parse(text);
      } catch {
        return text;
      }
  }
}

export function coerceArgs(schema: unknown, args: Record<string, unknown>) {
  const result = { ...args };
  for (const field of fieldsOf(schema)) {
    const value = result[field.name];
    if (field.kind === "number" && typeof value === "string") result[field.name] = asNumber(value) ?? value;
  }
  return result;
}
