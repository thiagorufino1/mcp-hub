import type { AttachmentAdapter, CompleteAttachment, PendingAttachment } from "@assistant-ui/react";

import { ACCEPT, acceptedType, MAX_FILE_BYTES, MAX_FILES } from "@/lib/attachment-types";

function readDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

/**
 * The library's adapters match on the reported MIME type only, which Windows often leaves empty
 * for .md or .csv, and have none for PDF. This one goes by extension and sends the file itself;
 * the backend turns it into what the provider can read.
 */
export function createFileAttachments(messages: { unsupported: string; tooLarge: string; tooMany: string }, count: () => number): AttachmentAdapter {
  return {
    accept: ACCEPT,
    async add({ file }): Promise<PendingAttachment> {
      const type = acceptedType(file.name, file.type);
      if (!type) throw new Error(`${file.name}: ${messages.unsupported}`);
      if (file.size > MAX_FILE_BYTES) throw new Error(`${file.name}: ${messages.tooLarge}`);
      if (count() >= MAX_FILES) throw new Error(`${file.name}: ${messages.tooMany}`);
      return {
        id: crypto.randomUUID(),
        type: type.startsWith("image/") ? "image" : "document",
        name: file.name,
        contentType: type,
        file,
        status: { type: "requires-action", reason: "composer-send" },
      };
    },
    async send(attachment): Promise<CompleteAttachment> {
      const url = await readDataUrl(attachment.file);
      return {
        ...attachment,
        status: { type: "complete" },
        content: [
          { type: "file", data: `data:${attachment.contentType};base64,${url.slice(url.indexOf(",") + 1)}`, mimeType: attachment.contentType!, filename: attachment.name },
        ],
      };
    },
    async remove() {},
  };
}
