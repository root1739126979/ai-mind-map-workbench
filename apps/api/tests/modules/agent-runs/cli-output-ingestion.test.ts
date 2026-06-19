import { describe, expect, it } from 'vitest';

import { createCliOutputIngestionPlanner } from '../../../src/modules/agent-runs/cli-output-ingestion.js';

const planner = createCliOutputIngestionPlanner({
  rawOutputLogRefFactory: ({ agentRunId }) => `agent-runs/${agentRunId}/cli-output.json`,
});

describe('CLI output ingestion planner', () => {
  it('plans a chat message draft from structured CLI output', () => {
    const plan = planner.planIngestion({
      agentRunId: 'run-1',
      stdout: JSON.stringify({ type: 'chat_message', content: 'I mapped the next steps.' }),
      stderr: '',
    });

    expect(plan).toEqual({
      rawOutputLogRef: 'agent-runs/run-1/cli-output.json',
      parseStatus: 'parsed',
      schemaErrors: [],
      chatMessageDraft: { content: 'I mapped the next steps.' },
    });
  });

  it('plans a candidate change set draft from structured operations', () => {
    const operations = [
      {
        type: 'create_node',
        nodeId: 'node-new',
        parentNodeId: 'node-root',
        sortOrder: 0,
        title: 'Implementation Plan',
      },
    ] as const;

    const plan = planner.planIngestion({
      agentRunId: 'run-2',
      stdout: JSON.stringify({ type: 'candidate_change_set', operations }),
      stderr: 'non-fatal diagnostic',
    });

    expect(plan).toEqual({
      rawOutputLogRef: 'agent-runs/run-2/cli-output.json',
      parseStatus: 'parsed',
      schemaErrors: [],
      candidateChangeSetDraft: { operations },
    });
  });

  it('records failed parse status and schema errors for invalid JSON', () => {
    const plan = planner.planIngestion({
      agentRunId: 'run-3',
      stdout: '{not-json',
      stderr: '',
    });

    expect(plan.rawOutputLogRef).toBe('agent-runs/run-3/cli-output.json');
    expect(plan.parseStatus).toBe('failed');
    expect(plan.schemaErrors).toContain('CLI output is not valid JSON.');
    expect(plan.chatMessageDraft).toBeUndefined();
    expect(plan.candidateChangeSetDraft).toBeUndefined();
  });

  it('rejects output attempting direct formal mind map mutation', () => {
    const plan = planner.planIngestion({
      agentRunId: 'run-4',
      stdout: JSON.stringify({
        type: 'direct_mind_map_mutation',
        operations: [{ type: 'edit_node', target: 'official_graph', nodeId: 'node-1' }],
      }),
      stderr: '',
    });

    expect(plan).toEqual({
      rawOutputLogRef: 'agent-runs/run-4/cli-output.json',
      parseStatus: 'rejected',
      schemaErrors: ['CLI output cannot directly mutate the formal mind map.'],
    });
  });
});
