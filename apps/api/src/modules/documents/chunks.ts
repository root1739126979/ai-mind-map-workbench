import { createContentHash } from '../file-storage/index.js';

export interface ParsedDocumentChunkInput {
  readonly documentId: string;
  readonly sequence: number;
  readonly titlePath: readonly string[];
  readonly content: string;
  readonly location: Record<string, unknown>;
  readonly metadata?: Record<string, unknown>;
}

export interface DocumentChunkRecord extends ParsedDocumentChunkInput {
  readonly id: string;
  readonly contentHash: string;
  readonly metadata: Record<string, unknown>;
}

export function chunkPlainTextDocument(input: {
  readonly documentId: string;
  readonly text: string;
  readonly targetChunkChars?: number;
  readonly overlapChars?: number;
}): readonly ParsedDocumentChunkInput[] {
  const targetChunkChars = input.targetChunkChars ?? 1200;
  const overlapChars = input.overlapChars ?? 120;
  const chunks: ParsedDocumentChunkInput[] = [];
  let titlePath: string[] = [];
  let cursor = 0;
  let sequence = 0;

  while (cursor < input.text.length) {
    const end = Math.min(input.text.length, cursor + targetChunkChars);
    const content = input.text.slice(cursor, end).trim();
    if (content.length > 0) {
      const heading = extractLastHeading(content);
      if (heading) {
        titlePath = [heading];
      }
      chunks.push({
        documentId: input.documentId,
        sequence,
        titlePath: [...titlePath],
        content,
        location: { startOffset: cursor, endOffset: end },
      });
      sequence += 1;
    }
    if (end === input.text.length) {
      break;
    }
    cursor = Math.max(end - overlapChars, cursor + 1);
  }

  return chunks;
}

export function createDocumentChunks(inputs: readonly ParsedDocumentChunkInput[]): readonly DocumentChunkRecord[] {
  return inputs.map((input) => ({
    ...input,
    id: `${input.documentId}:chunk:${input.sequence}`,
    contentHash: createContentHash(input.content),
    metadata: input.metadata ?? {},
  }));
}

function extractLastHeading(content: string): string | null {
  const headings = [...content.matchAll(/^#{1,6}\s+(.+)$/gm)].map((match) => match[1].trim());
  return headings.at(-1) ?? null;
}
