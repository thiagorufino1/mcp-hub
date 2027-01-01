"use client";

import { useAppPreferences } from "@/components/providers/app-preferences-provider";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Check, ChevronDown, Hand } from "@/components/ui/icons";
import { policyKey, resolvePolicy, type ToolPolicies, type ToolPolicy } from "@/lib/tool-policy";
import type { McpDiscoveredTool, McpServerConfig } from "@/types/mcp";

export type PolicyProps = {
  policies: ToolPolicies;
  onPolicy: (server: McpServerConfig, tool: McpDiscoveredTool, policy: ToolPolicy) => void;
  onGroupPolicy: (server: McpServerConfig, tools: McpDiscoveredTool[], policy: ToolPolicy) => void;
  onToolEnabled: (server: McpServerConfig, tool: McpDiscoveredTool, enabled: boolean) => void;
};

// Turning a tool off is the switch next to this control.
const OPTIONS = ["ask", "allow"] as const;

/** The approval menu of one tool, or of a whole group, which can hold more than one rule. */
export function PolicyMenu({ label, value, onChange }: { label: string; value: "ask" | "allow" | "mixed"; onChange: (policy: ToolPolicy) => void }) {
  const { t } = useAppPreferences();
  const Icon = value === "allow" ? Check : Hand;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`${label}: ${t(`play.${value}`)}`}
        className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md px-2 text-meta text-foreground hover:bg-muted"
      >
        <Icon className="size-3.5" />
        {t(`play.${value}`)}
        <ChevronDown className="size-3 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuRadioGroup value={value} onValueChange={(next) => onChange(next as ToolPolicy)}>
          {OPTIONS.map((option) => (
            <DropdownMenuRadioItem key={option} value={option} className="text-ui">
              {t(`play.${option}`)}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function ToolPolicySelect({ server, tool, policies, onPolicy }: Pick<PolicyProps, "policies" | "onPolicy"> & { server: McpServerConfig; tool: McpDiscoveredTool }) {
  const resolved = resolvePolicy(policies[policyKey(server.id, tool.name)], tool);
  return <PolicyMenu label={tool.name} value={resolved === "block" ? "ask" : resolved} onChange={(policy) => onPolicy(server, tool, policy)} />;
}
