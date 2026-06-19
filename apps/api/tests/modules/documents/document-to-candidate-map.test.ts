import { describe, expect, it } from 'vitest';

import { createDocumentCandidateMap } from '../../../src/modules/documents/document-to-candidate-map.js';

describe('document import to candidate change', () => {
  it('turns parsed chunks into CandidateChangeSet operations through the safety gate', async () => {
    const calls: string[] = [];
    const result = await createDocumentCandidateMap(
      {
        mindMapId: 'mind-map-1',
        branchId: 'branch-1',
        baseVersionId: 'version-1',
        documentId: 'document-1',
      },
      {
        async getChunks() {
          return [{ id: 'chunk-1', titlePath: ['Intro'], content: 'Build a project map.' }];
        },
        runtime: {
          async invoke(input) {
            calls.push(`runtime:${input.contextPackage.items[0].content}`);
            return {
              rawOutput: 'structured map',
              structuredOutput: {
                operations: [
                  { type: 'create_node', nodeId: 'node-doc-1', parentNodeId: 'root', sortOrder: 0, title: 'Project map' },
                ],
              },
            };
          },
        },
        candidates: {
          async create(input) {
            calls.push(`candidate:${input.source}:${input.operations.length}`);
            return { candidateChangeSetId: 'candidate-1' };
          },
        },
      },
    );

    expect(result).toEqual({ candidateChangeSetId: 'candidate-1' });
    expect(calls).toEqual(['runtime:Intro\nBuild a project map.', 'candidate:document_import:1']);
  });
});
