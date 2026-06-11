import { describe, expect, it } from 'vitest';

import {
  createRequestContext,
  getRequestIdFromHeaders,
  REQUEST_ID_HEADER,
  withRequestId,
} from '../../src/shared/request-context';

describe('request context helpers', () => {
  it('uses x-request-id as the inbound and outbound header convention', () => {
    expect(REQUEST_ID_HEADER).toBe('x-request-id');
    expect(getRequestIdFromHeaders({ 'x-request-id': 'req_inbound_123' })).toBe('req_inbound_123');
    expect(getRequestIdFromHeaders({ 'X-Request-ID': 'req_case_456' })).toBe('req_case_456');
    expect(getRequestIdFromHeaders({ 'x-request-id': ['req_first', 'req_second'] })).toBe('req_first');
  });

  it('generates a req-prefixed id when inbound headers do not provide one', () => {
    const context = createRequestContext({ headers: {} });

    expect(context.request_id).toMatch(/^req_[a-z0-9]+_[a-z0-9]+$/);
  });

  it('preserves optional request context fields', () => {
    expect(
      createRequestContext({
        request_id: 'req_explicit_789',
        user_id: 'user-1',
        session_id: 'session-1',
        trace_id: 'trace-1',
      }),
    ).toEqual({
      request_id: 'req_explicit_789',
      user_id: 'user-1',
      session_id: 'session-1',
      trace_id: 'trace-1',
    });
  });

  it('returns outbound headers with the current request id', () => {
    expect(withRequestId({ request_id: 'req_outbound_123' })).toEqual({
      'x-request-id': 'req_outbound_123',
    });

    expect(withRequestId({ request_id: 'req_outbound_123' }, { accept: 'application/json' })).toEqual({
      accept: 'application/json',
      'x-request-id': 'req_outbound_123',
    });
  });
});
