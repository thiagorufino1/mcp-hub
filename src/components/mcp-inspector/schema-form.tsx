"use client";

import { useAppPreferences } from "@/components/providers/app-preferences-provider";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { fieldsOf, parseFieldValue, type Field } from "@/lib/schema-form";

type Args = Record<string, unknown>;

const shown = (value: unknown) => (value === undefined ? "" : typeof value === "string" ? value : JSON.stringify(value));

/**
 * The inputs are uncontrolled, so what is being typed is never rewritten under the cursor.
 * Give the form a new `key` to load other values into it.
 */
export function SchemaForm({ schema, value, onChange }: { schema: unknown; value: Args; onChange: (next: Args) => void }) {
  const { t } = useAppPreferences();
  const fields = fieldsOf(schema);

  function set(field: Field, text: string) {
    const next = { ...value };
    const parsed = parseFieldValue(field, text);
    if (parsed === undefined) delete next[field.name];
    else next[field.name] = parsed;
    onChange(next);
  }

  if (fields.length === 0) return <p className="text-ui text-muted-foreground">{t("inspector.noArguments")}</p>;

  return (
    <div className="space-y-3">
      {fields.map((field) => {
        const id = `arg-${field.name}`;
        const current = value[field.name];
        const select = "h-9 w-full rounded-md border border-border bg-background px-2 text-ui outline-none focus-visible:ring-1 focus-visible:ring-ring";
        return (
          <div key={field.name} className="space-y-1">
            <label htmlFor={id} className="flex items-baseline gap-2 text-ui font-medium">
              <span className="font-mono text-code">{field.name}</span>
              {field.required && <span className="text-meta text-destructive">{t("inspector.required")}</span>}
            </label>
            {field.description && <p className="text-meta text-muted-foreground">{field.description}</p>}
            {field.kind === "boolean" || field.kind === "enum" ? (
              <select
                id={id}
                className={select}
                aria-required={field.required}
                defaultValue={current === undefined ? "" : String(field.kind === "enum" ? field.options?.indexOf(current) : current)}
                onChange={(event) => set(field, event.target.value)}
              >
                <option value="">-</option>
                {field.kind === "boolean"
                  ? ["true", "false"].map((option) => <option key={option}>{option}</option>)
                  : field.options?.map((option, index) => (
                      <option key={index} value={index}>
                        {shown(option)}
                      </option>
                    ))}
              </select>
            ) : field.kind === "json" ? (
              <Textarea id={id} aria-required={field.required} defaultValue={shown(current)} placeholder="JSON" className="min-h-16 font-mono text-code" onChange={(event) => set(field, event.target.value)} />
            ) : (
              <Input
                id={id}
                aria-required={field.required}
                inputMode={field.kind === "number" ? "decimal" : undefined}
                defaultValue={shown(current)}
                onChange={(event) => set(field, event.target.value)}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
