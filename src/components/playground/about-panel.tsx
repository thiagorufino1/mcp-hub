"use client";

import { useAppPreferences } from "@/components/providers/app-preferences-provider";
import { ProviderLogo } from "@/components/setup/provider-logo";
import { PROVIDERS } from "@/components/setup/provider-selector";
import { buttonVariants } from "@/components/ui/button";
import { Brain, Github } from "@/components/ui/icons";

import { cn } from "@/lib/utils";

import { REPOSITORY } from "./app-header";

export function AboutPanel() {
  const { t } = useAppPreferences();
  const facts = [
    [t("about.version"), `v${process.env.NEXT_PUBLIC_APP_VERSION}`],
    [t("about.author"), "Thiago Rufino"],
    [t("about.license"), "Apache-2.0"],
  ];

  return (
    <div className="space-y-3 text-ui">
      <div className="flex flex-wrap items-center gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icon.svg" alt="" className="size-10" />
        <div className="min-w-0 flex-1">
          <p>{t("about.purpose")}</p>
          <dl className="mt-1 flex flex-wrap gap-x-4 text-meta">
            {facts.map(([label, value]) => (
              <div key={label} className="flex gap-1">
                <dt className="text-muted-foreground">{label}:</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </div>
        <a href={REPOSITORY} target="_blank" rel="noreferrer" title={REPOSITORY} className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>
          <Github />
          {t("play.repo")}
        </a>
      </div>
      <ul className="list-disc space-y-1.5 border-y border-border py-3 pl-5" data-about-features>
        {t("about.features").split("\n").map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
      <section className="rounded-xl border border-border p-3">
        <h3 className="mb-2 flex items-center gap-2 font-semibold">
          <Brain className="size-4 shrink-0 text-muted-foreground" />
          {t("about.providers")}
        </h3>
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5" data-about-providers>
          {PROVIDERS.map((provider) => (
            <li key={provider.id} className="flex items-center gap-2">
              <ProviderLogo provider={provider.id} flat className="size-7 shrink-0 rounded-lg" iconClassName="size-4" />
              <span className="min-w-0 truncate">{provider.name}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
