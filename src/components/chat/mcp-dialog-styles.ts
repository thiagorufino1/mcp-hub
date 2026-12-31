// The shadcn color classes (bg-background, bg-primary...) generate nothing in this
// project, so dialogs take their colors from the CSS variables, like the other dialogs.
// globals.css also sets `font: inherit` on buttons and fields, outside any layer, which
// beats text-* and font-* utilities on them: put those on a child or parent element.
export const dialogContent =
  "gap-0 overflow-hidden rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-0 shadow-[0_20px_48px_rgba(15,23,42,0.10)] dark:shadow-[0_24px_64px_rgba(0,0,0,0.45)]";
export const dialogHeader = "border-b border-[var(--color-border)] px-6 py-4 pr-12";
export const dialogTitle = "text-base font-semibold text-foreground";
export const dialogDescription = "text-[13px] text-[var(--color-text-secondary)]";
export const dialogBody = "min-w-0 bg-[var(--color-bg)] px-6 py-5";
export const dialogFooter = "border-t border-[var(--color-border)] bg-[var(--color-bg)] px-6 py-4";
export const field =
  "w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 focus-visible:border-[var(--color-primary)] focus-visible:outline-none";
export const primaryButton = "rounded-lg text-white shadow-sm hover:opacity-90";
export const primaryButtonStyle = { background: "var(--gradient-action)" };
export const secondaryButton =
  "rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-surface-muted)]";
