/** What can be attached. Used by the composer before reading a file and by the backend again. */
export const MAX_FILES = 5;
export const MAX_FILE_BYTES = 5 * 1024 * 1024;

const TYPES: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  pdf: "application/pdf",
  txt: "text/plain",
  log: "text/plain",
  md: "text/markdown",
  markdown: "text/markdown",
  csv: "text/csv",
  tsv: "text/tab-separated-values",
  json: "application/json",
  xml: "text/xml",
  yaml: "text/yaml",
  yml: "text/yaml",
  html: "text/html",
};

/** By extension: Windows often reports no type for .md, and an Excel one for .csv. */
export function acceptedType(filename: string, _reported?: string) {
  return TYPES[filename.split(".").pop()?.toLowerCase() ?? ""] ?? null;
}

export const ACCEPT = Object.keys(TYPES).map((extension) => `.${extension}`).join(",");
