"use client";

import { useAppPreferences } from "@/components/providers/app-preferences-provider";
import { useTheme } from "@/components/providers/theme-provider";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ChevronDown, Desktop, Github, MoonStar, Sun } from "@/components/ui/icons";

export const REPOSITORY = "https://github.com/thiagorufino1/mcp-playground";
const action = "inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground";

export function AppHeader() {
  const { locale, setLocale, t } = useAppPreferences();
  const { theme, setTheme } = useTheme();
  const ThemeIcon = theme === "light" ? Sun : theme === "dark" ? MoonStar : Desktop;

  return (
    <header className="flex h-12 shrink-0 items-center gap-2 border-b border-border bg-card px-3">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/icon.svg" alt="" className="size-6" />
      <span className="text-panel font-semibold tracking-tight">MCP Playground</span>
      <span className="flex-1" />
      <a href={REPOSITORY} target="_blank" rel="noreferrer" className={action} aria-label={t("play.repo")} title={t("play.repo")}>
        <Github className="size-[18px]" />
      </a>
      <DropdownMenu>
        <DropdownMenuTrigger
          className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-ui text-muted-foreground hover:bg-muted hover:text-foreground"
          aria-label={`${t("language.label")}: ${locale}`}
          title={t("language.label")}
        >
          {locale === "en" ? "EN" : "PT-BR"}
          <ChevronDown className="size-3" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuRadioGroup value={locale} onValueChange={(value) => setLocale(value as typeof locale)}>
            <DropdownMenuRadioItem value="en">{t("language.en")}</DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="pt-BR">{t("language.pt")}</DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      <DropdownMenu>
        <DropdownMenuTrigger className={action} aria-label={t("theme.label")} title={t("theme.label")}>
          <ThemeIcon className="size-[18px]" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuRadioGroup value={theme} onValueChange={(value) => setTheme(value as typeof theme)}>
            <DropdownMenuRadioItem value="light">{t("theme.light")}</DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="dark">{t("theme.dark")}</DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="system">{t("theme.system")}</DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      <span className="text-meta text-muted-foreground">v{process.env.NEXT_PUBLIC_APP_VERSION}</span>
    </header>
  );
}
