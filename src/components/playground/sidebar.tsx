"use client";

import { useState, type ComponentType } from "react";

import { useAppPreferences } from "@/components/providers/app-preferences-provider";
import {
  Backup,
  Brain,
  ChartBar,
  FileText,
  Info,
  MessageSquare,
  MessageSquarePlus,
  Microscope,
  Plug,
  SidebarCollapse,
  SidebarExpand,
} from "@/components/ui/icons";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

/** What fills the main area. The panels above it are windows over either one. */
export type View = "chat" | "inspector";

export type Panel = "prompt" | "models" | "mcp" | "usage" | "backup" | "about";

export const PANEL_TITLES = {
  prompt: "play.systemPrompt",
  models: "play.models",
  mcp: "play.mcp",
  usage: "play.usage",
  backup: "backup.title",
  about: "play.about",
} as const;

const PANEL_ICONS: Record<Panel, ComponentType<{ className?: string }>> = {
  prompt: FileText,
  models: Brain,
  mcp: Plug,
  usage: ChartBar,
  backup: Backup,
  about: Info,
};

type ItemProps = {
  expanded: boolean;
  label: string;
  Icon: ComponentType<{ className?: string }>;
  active?: boolean;
  onClick: () => void;
};

function Item({ expanded, label, Icon, active, onClick }: ItemProps) {
  const button = (
    <button
      type="button"
      aria-label={label}
      aria-current={active ? "page" : undefined}
      onClick={onClick}
      className={cn(
        "flex h-9 w-full items-center gap-2.5 rounded-lg px-[9px] text-ui text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
        active && "bg-muted text-foreground",
      )}
    >
      <Icon className="size-[18px] shrink-0" />
      {expanded && <span className="truncate">{label}</span>}
    </button>
  );
  if (expanded) return button;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{button}</TooltipTrigger>
      <TooltipContent side="right">{label}</TooltipContent>
    </Tooltip>
  );
}

type Props = {
  view: View;
  onView: (next: View) => void;
  panel: Panel | null;
  onPanel: (next: Panel | null) => void;
  onNewChat: () => void;
};

export function Sidebar({ view, onView, panel, onPanel, onNewChat }: Props) {
  const { t } = useAppPreferences();
  const [expanded, setExpanded] = useState(false);
  const toggle = (id: Panel) => () => onPanel(id);
  const show = (next: View) => () => {
    onPanel(null);
    onView(next);
  };
  const item = (id: Panel) => (
    <Item key={id} expanded={expanded} label={t(PANEL_TITLES[id])} Icon={PANEL_ICONS[id]} active={panel === id} onClick={toggle(id)} />
  );

  return (
    <TooltipProvider delayDuration={200}>
      <nav className={cn("flex shrink-0 flex-col gap-1 border-r border-border bg-card p-2 transition-[width] duration-150", expanded ? "w-52" : "w-[53px]")}>
        <Item
          expanded={expanded}
          label={t(expanded ? "play.collapse" : "play.expand")}
          Icon={expanded ? SidebarCollapse : SidebarExpand}
          onClick={() => setExpanded((value) => !value)}
        />
        <Item
          expanded={expanded}
          label={t("play.newChat")}
          Icon={MessageSquarePlus}
          onClick={() => {
            show("chat")();
            onNewChat();
          }}
        />
        <div className="my-1 h-px bg-border" />
        <Item expanded={expanded} label={t("play.playground")} Icon={MessageSquare} active={panel === null && view === "chat"} onClick={show("chat")} />
        {(["prompt", "models", "mcp", "usage"] as const).map(item)}
        <div className="my-1 h-px bg-border" />
        <Item expanded={expanded} label="MCP Inspector" Icon={Microscope} active={panel === null && view === "inspector"} onClick={show("inspector")} />
        <span className="flex-1" />
        {item("backup")}
        {item("about")}
      </nav>
    </TooltipProvider>
  );
}
