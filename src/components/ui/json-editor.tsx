"use client";

import { useRef, type TextareaHTMLAttributes } from "react";

import { cn } from "@/lib/utils";

/**
 * A textarea with line numbers that scrolls sideways instead of wrapping, so the line and column
 * of an error can be found. Not a code editor library: that is all the two places using it need.
 */
export function JsonEditor({ value, className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement> & { value: string }) {
  const gutter = useRef<HTMLPreElement>(null);
  const numbers = value.split("\n").map((_, index) => index + 1).join("\n");

  return (
    <div className={cn("flex h-48 overflow-hidden rounded-md border border-border bg-background focus-within:ring-1 focus-within:ring-ring", className)}>
      <pre ref={gutter} aria-hidden className="shrink-0 select-none overflow-hidden border-r border-border bg-muted px-2 py-2 text-right font-mono text-code leading-5 text-muted-foreground">
        {numbers}
        {"\n\n"}
      </pre>
      <textarea
        {...props}
        value={value}
        wrap="off"
        spellCheck={false}
        onScroll={(event) => {
          if (gutter.current) gutter.current.scrollTop = event.currentTarget.scrollTop;
        }}
        className="app-scroll min-w-0 flex-1 resize-none whitespace-pre bg-transparent px-2 py-2 font-mono text-code leading-5 outline-none"
      />
    </div>
  );
}
