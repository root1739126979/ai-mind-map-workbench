import { randomUUID } from 'node:crypto';

export interface RuntimeTraceLinks {
  readonly requestId?: string;
  readonly taskId?: string;
  readonly agentRunId?: string;
  readonly chatMessageId?: string;
  readonly candidateChangeSetId?: string;
  readonly changeLogId?: string;
  readonly versionId?: string;
}

export interface RuntimeTraceEvent extends Required<Pick<RuntimeTraceLinks, 'requestId'>> {
  readonly name: string;
  readonly taskId?: string;
  readonly agentRunId?: string;
  readonly chatMessageId?: string;
  readonly candidateChangeSetId?: string;
  readonly changeLogId?: string;
  readonly versionId?: string;
  readonly metadata?: Record<string, unknown>;
  readonly occurredAt: Date;
}

export interface RuntimeTraceDuration extends Required<Pick<RuntimeTraceLinks, 'requestId'>> {
  readonly name: string;
  readonly durationMs: number;
  readonly taskId?: string;
  readonly agentRunId?: string;
  readonly chatMessageId?: string;
  readonly candidateChangeSetId?: string;
  readonly changeLogId?: string;
  readonly versionId?: string;
  readonly occurredAt: Date;
}

export interface RuntimeTraceError extends Required<Pick<RuntimeTraceLinks, 'requestId'>> {
  readonly classification: string;
  readonly message: string;
  readonly code?: string;
  readonly taskId?: string;
  readonly agentRunId?: string;
  readonly chatMessageId?: string;
  readonly candidateChangeSetId?: string;
  readonly changeLogId?: string;
  readonly versionId?: string;
  readonly occurredAt: Date;
}

export interface RuntimeTrace extends Required<Pick<RuntimeTraceLinks, 'requestId'>> {
  readonly createdAt: Date;
  readonly events: readonly RuntimeTraceEvent[];
  readonly durations: readonly RuntimeTraceDuration[];
  readonly errors: readonly RuntimeTraceError[];
}

export type CreateRequestTraceInput = RuntimeTraceLinks;
export type AppendTraceEventInput = Omit<RuntimeTraceEvent, 'requestId' | 'occurredAt'> &
  RuntimeTraceLinks & {
    readonly occurredAt?: Date;
  };
export type RecordDurationInput = RuntimeTraceLinks & { readonly occurredAt?: Date };
export type RecordErrorInput = Omit<RuntimeTraceError, 'requestId' | 'occurredAt'> &
  RuntimeTraceLinks & {
    readonly occurredAt?: Date;
  };

export class RuntimeTraceStore {
  private readonly traces = new Map<string, MutableRuntimeTrace>();

  createTrace(input: CreateRequestTraceInput = {}): RuntimeTrace {
    const requestId = input.requestId ?? randomUUID();
    const existing = this.traces.get(requestId);
    if (existing) {
      return cloneTrace(existing);
    }

    const trace: MutableRuntimeTrace = {
      requestId,
      createdAt: new Date(),
      events: [],
      durations: [],
      errors: [],
    };
    this.traces.set(requestId, trace);
    return cloneTrace(trace);
  }

  appendEvent(requestId: string, input: AppendTraceEventInput): RuntimeTraceEvent {
    const trace = this.getOrCreateMutableTrace(requestId);
    const event: RuntimeTraceEvent = {
      requestId,
      name: input.name,
      ...pickTraceLinks(input),
      metadata: input.metadata,
      occurredAt: input.occurredAt ?? new Date(),
    };

    trace.events.push(event);
    return event;
  }

  recordDuration(requestId: string, name: string, durationMs: number, input: RecordDurationInput = {}): RuntimeTraceDuration {
    if (!Number.isFinite(durationMs) || durationMs < 0) {
      throw new Error('Runtime trace duration must be a non-negative finite number.');
    }

    const trace = this.getOrCreateMutableTrace(requestId);
    const duration: RuntimeTraceDuration = {
      requestId,
      name,
      durationMs,
      ...pickTraceLinks(input),
      occurredAt: input.occurredAt ?? new Date(),
    };

    trace.durations.push(duration);
    return duration;
  }

  recordError(requestId: string, input: RecordErrorInput): RuntimeTraceError {
    const trace = this.getOrCreateMutableTrace(requestId);
    const error: RuntimeTraceError = {
      requestId,
      classification: input.classification,
      message: input.message,
      code: input.code,
      ...pickTraceLinks(input),
      occurredAt: input.occurredAt ?? new Date(),
    };

    trace.errors.push(error);
    return error;
  }

  getTraceByRequestId(requestId: string): RuntimeTrace | null {
    const trace = this.traces.get(requestId);
    return trace ? cloneTrace(trace) : null;
  }

  clear(): void {
    this.traces.clear();
  }

  private getOrCreateMutableTrace(requestId: string): MutableRuntimeTrace {
    const existing = this.traces.get(requestId);
    if (existing) {
      return existing;
    }

    const trace: MutableRuntimeTrace = {
      requestId,
      createdAt: new Date(),
      events: [],
      durations: [],
      errors: [],
    };
    this.traces.set(requestId, trace);
    return trace;
  }
}

const defaultRuntimeTraceStore = new RuntimeTraceStore();

export function createRequestTrace(input: CreateRequestTraceInput = {}, store = defaultRuntimeTraceStore): RuntimeTrace {
  return store.createTrace(input);
}

export function appendTraceEvent(
  trace: RuntimeTraceLinks,
  input: AppendTraceEventInput,
  store = defaultRuntimeTraceStore,
): RuntimeTraceEvent {
  return store.appendEvent(resolveRequestId(trace, input), input);
}

export function recordDuration(
  trace: RuntimeTraceLinks,
  name: string,
  durationMs: number,
  links: RecordDurationInput = {},
  store = defaultRuntimeTraceStore,
): RuntimeTraceDuration {
  return store.recordDuration(resolveRequestId(trace, links), name, durationMs, links);
}

export function recordError(
  trace: RuntimeTraceLinks,
  input: RecordErrorInput,
  store = defaultRuntimeTraceStore,
): RuntimeTraceError {
  return store.recordError(resolveRequestId(trace, input), input);
}

export function getTraceByRequestId(requestId: string, store = defaultRuntimeTraceStore): RuntimeTrace | null {
  return store.getTraceByRequestId(requestId);
}

function resolveRequestId(trace: RuntimeTraceLinks, input: RuntimeTraceLinks): string {
  const requestId = input.requestId ?? trace.requestId;
  if (!requestId) {
    throw new Error('Runtime trace requestId is required.');
  }

  return requestId;
}

function pickTraceLinks(input: RuntimeTraceLinks): Omit<RuntimeTraceLinks, 'requestId'> {
  return {
    taskId: input.taskId,
    agentRunId: input.agentRunId,
    chatMessageId: input.chatMessageId,
    candidateChangeSetId: input.candidateChangeSetId,
    changeLogId: input.changeLogId,
    versionId: input.versionId,
  };
}

interface MutableRuntimeTrace extends Required<Pick<RuntimeTraceLinks, 'requestId'>> {
  readonly createdAt: Date;
  readonly events: RuntimeTraceEvent[];
  readonly durations: RuntimeTraceDuration[];
  readonly errors: RuntimeTraceError[];
}

function cloneTrace(trace: MutableRuntimeTrace): RuntimeTrace {
  return {
    requestId: trace.requestId,
    createdAt: trace.createdAt,
    events: [...trace.events],
    durations: [...trace.durations],
    errors: [...trace.errors],
  };
}
