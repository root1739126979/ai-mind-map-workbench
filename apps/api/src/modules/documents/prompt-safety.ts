export interface SafeDocumentContext {
  readonly trusted: false;
  readonly content: string;
}

export function sanitizeDocumentContextForPrompt(documentText: string): SafeDocumentContext {
  return {
    trusted: false,
    content: `<UNTRUSTED_DOCUMENT_SOURCE>\n${documentText}\n</UNTRUSTED_DOCUMENT_SOURCE>`,
  };
}
