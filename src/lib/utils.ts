import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// Without this, tailwind-merge reads the custom sizes as colours and drops one of the two.
const twMerge = extendTailwindMerge({
  extend: { classGroups: { "font-size": [{ text: ["hello", "chat", "panel", "ui", "code", "meta"] }] } },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
