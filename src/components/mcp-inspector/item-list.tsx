"use client";

import { useState, type ReactNode } from "react";

import { useAppPreferences } from "@/components/providers/app-preferences-provider";
import { cn } from "@/lib/utils";

export type Item = { key: string; name: string; hint?: string; badge?: string };

/** The list on the left and the chosen item on the right, as tools, resources and prompts are shown. */
export function ItemList({ items, children }: { items: Item[]; children: (key: string) => ReactNode }) {
  const { t } = useAppPreferences();
  const [chosen, setChosen] = useState<string | null>(null);
  const current = items.find((item) => item.key === chosen) ?? items[0];

  if (!current) return <p className="text-ui text-muted-foreground">{t("inspector.empty")}</p>;

  return (
    <div className="grid gap-4 md:grid-cols-[minmax(16rem,26rem)_minmax(0,1fr)]">
      <ul className="app-scroll max-h-[60vh] space-y-0.5 overflow-y-auto rounded-lg border border-border p-1">
        {items.map((item) => (
          <li key={item.key}>
            <button
              type="button"
              aria-current={item.key === current.key ? "true" : undefined}
              onClick={() => setChosen(item.key)}
              className={cn("w-full rounded-md px-2 py-1.5 text-left hover:bg-muted", item.key === current.key && "bg-muted")}
            >
              <span className="flex items-center gap-2">
                <span className="min-w-0 flex-1 break-words font-mono text-code">{item.name}</span>
                {item.badge && <span className="text-meta text-muted-foreground">{item.badge}</span>}
              </span>
              {item.hint && <span className="line-clamp-2 break-words text-meta text-muted-foreground">{item.hint}</span>}
            </button>
          </li>
        ))}
      </ul>
      <div key={current.key} className="min-w-0 space-y-3">
        {children(current.key)}
      </div>
    </div>
  );
}
