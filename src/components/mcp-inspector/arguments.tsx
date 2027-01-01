"use client";

import { useAppPreferences } from "@/components/providers/app-preferences-provider";
import { Input } from "@/components/ui/input";

/** Prompt arguments and URI template variables: named text values. */
export function TextArguments({ fields, values, onChange }: {
  fields: { name: string; description?: string; required?: boolean }[];
  values: Record<string, string>;
  onChange: (next: Record<string, string>) => void;
}) {
  const { t } = useAppPreferences();

  return (
    <div className="space-y-3">
      {fields.map((field) => (
        <label key={field.name} className="block space-y-1">
          <span className="flex items-baseline gap-2">
            <span className="font-mono text-code font-medium">{field.name}</span>
            {field.required && <span className="text-meta text-destructive">{t("inspector.required")}</span>}
          </span>
          {field.description && <span className="block text-meta text-muted-foreground">{field.description}</span>}
          <Input value={Object.hasOwn(values, field.name) ? values[field.name] : ""} aria-required={field.required} onChange={(event) => onChange({ ...values, [field.name]: event.target.value })} />
        </label>
      ))}
    </div>
  );
}
