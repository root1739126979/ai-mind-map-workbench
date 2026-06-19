import { describe, expect, it } from 'vitest';

import {
  RuntimeTraceStore,
  appendTraceEvent,
  createRequestTrace,
  getTraceByRequestId,
  recordDuration,
  recordError,
} from '../../src/modules/observability/index.js';

describe('runtime observability tracing', () => {
  it('generates request ids and accepts caller-provided request ids', () => {
    const generated = createRequestTrace();
    const accepted = createRequestTrace({ requestId: 'request-user-supplied' });

    expect(generated.requestId).toEqual(expect.any(String));
    expect(generated.requestId).not.toHaveLength(0);
    expect(accepted.requestId).toBe('request-user-supplied');
  });

  it('links request, task, run, message, candidate, change log, and version ids through events', () => {
    const store = new RuntimeTraceStore();
    const trace = createRequestTrace({ requestId: 'request-1' }, store);

    appendTraceEvent(
      trace,
      {
        name: 'runtime.failure',
        taskId: 'task-1',
        agentRunId: 'agent-run-1',
        chatMessageId: 'chat-message-1',
        candidateChangeSetId: 'candidate-change-set-1',
        changeLogId: 'change-log-1',
        versionId: 'version-1',
        metadata: {
          userMessage: '@Mapper update this node',
          runtimeCall: 'direct_proxy.invoke',
          rawReply: '{ malformed json',
          candidateChange: 'candidate-change-set-1',
          versionChange: 'version-1',
        },
      },
      store,
    );

    const stored = getTraceByRequestId('request-1', store);

    expect(stored?.requestId).toBe('request-1');
    expect(stored?.events).toEqual([
      expect.objectContaining({
        requestId: 'request-1',
        name: 'runtime.failure',
        taskId: 'task-1',
        agentRunId: 'agent-run-1',
        chatMessageId: 'chat-message-1',
        candidateChangeSetId: 'candidate-change-set-1',
        changeLogId: 'change-log-1',
        versionId: 'version-1',
        metadata: expect.objectContaining({
          userMessage: '@Mapper update this node',
          runtimeCall: 'direct_proxy.invoke',
          rawReply: '{ malformed json',
          candidateChange: 'candidate-change-set-1',
          versionChange: 'version-1',
        }),
      }),
    ]);
  });

  it('records key durations and classified errors queryable by request id', () => {
    const store = new RuntimeTraceStore();
    const trace = createRequestTrace({ requestId: 'request-2' }, store);

    recordDuration(trace, 'runtime.invoke', 42, { agentRunId: 'agent-run-2' }, store);
    recordError(
      trace,
      {
        classification: 'schema_validation',
        message: 'Runtime reply did not match schema.',
        code: 'invalid_runtime_reply',
        agentRunId: 'agent-run-2',
        chatMessageId: 'chat-message-2',
      },
      store,
    );

    const stored = getTraceByRequestId('request-2', store);

    expect(stored?.durations).toEqual([
      expect.objectContaining({
        requestId: 'request-2',
        name: 'runtime.invoke',
        durationMs: 42,
        agentRunId: 'agent-run-2',
      }),
    ]);
    expect(stored?.errors).toEqual([
      expect.objectContaining({
        requestId: 'request-2',
        classification: 'schema_validation',
        message: 'Runtime reply did not match schema.',
        code: 'invalid_runtime_reply',
        agentRunId: 'agent-run-2',
        chatMessageId: 'chat-message-2',
      }),
    ]);
  });
});
