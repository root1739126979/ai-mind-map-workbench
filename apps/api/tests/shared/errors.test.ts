import { describe, expect, it } from 'vitest';

import {
  APP_ERROR_CODES,
  APP_ERROR_METADATA,
  AppError,
  serializeAppError,
  toApiErrorResponse,
} from '../../src/shared/errors';
import { createRequestContext } from '../../src/shared/request-context';

describe('shared AppError serialization', () => {
  it('defines the exact Phase 0 error code set', () => {
    expect(APP_ERROR_CODES).toEqual([
      'validation_error',
      'conflict_error',
      'permission_error',
      'runtime_error',
      'external_io_error',
      'parse_error',
      'timeout_error',
      'cancelled_error',
      'internal_error',
    ]);
  });

  it('attaches stable metadata defaults for every code', () => {
    expect(Object.keys(APP_ERROR_METADATA).sort()).toEqual([...APP_ERROR_CODES].sort());

    expect(APP_ERROR_METADATA).toMatchObject({
      validation_error: {
        retryable: false,
        user_fixable: true,
        affects_official_data: false,
        http_status: 400,
      },
      conflict_error: {
        retryable: false,
        user_fixable: true,
        affects_official_data: false,
        http_status: 409,
      },
      permission_error: {
        retryable: false,
        user_fixable: true,
        affects_official_data: false,
        http_status: 403,
      },
      runtime_error: {
        retryable: true,
        user_fixable: false,
        affects_official_data: false,
        http_status: 503,
      },
      external_io_error: {
        retryable: true,
        user_fixable: false,
        affects_official_data: false,
        http_status: 502,
      },
      parse_error: {
        retryable: false,
        user_fixable: true,
        affects_official_data: false,
        http_status: 422,
      },
      timeout_error: {
        retryable: true,
        user_fixable: false,
        affects_official_data: false,
        http_status: 504,
      },
      cancelled_error: {
        retryable: false,
        user_fixable: true,
        affects_official_data: false,
        http_status: 499,
      },
      internal_error: {
        retryable: false,
        user_fixable: false,
        affects_official_data: false,
        http_status: 500,
      },
    });
  });

  it('serializes with a stable API response shape and excludes cause', () => {
    const error = new AppError({
      code: 'validation_error',
      message: 'Title is required.',
      request_id: 'req_test_123',
      details: { field: 'title', reason: 'missing' },
      cause: new Error('database details should not leak'),
    });

    expect(serializeAppError(error)).toEqual({
      error: {
        code: 'validation_error',
        message: 'Title is required.',
        request_id: 'req_test_123',
        retryable: false,
        user_fixable: true,
        affects_official_data: false,
        details: { field: 'title', reason: 'missing' },
      },
    });

    expect(JSON.stringify(error)).toBe(
      '{"error":{"code":"validation_error","message":"Title is required.","request_id":"req_test_123","retryable":false,"user_fixable":true,"affects_official_data":false,"details":{"field":"title","reason":"missing"}}}',
    );
  });

  it('converts known AppError instances to API responses with status metadata', () => {
    const context = createRequestContext({ request_id: 'req_context_456' });
    const error = new AppError({
      code: 'conflict_error',
      message: 'Version has changed.',
    });

    expect(toApiErrorResponse(error, context)).toEqual({
      status: 409,
      body: {
        error: {
          code: 'conflict_error',
          message: 'Version has changed.',
          request_id: 'req_context_456',
          retryable: false,
          user_fixable: true,
          affects_official_data: false,
        },
      },
    });
  });

  it('converts unknown errors to internal_error without leaking details', () => {
    expect(toApiErrorResponse(new Error('secret failure'), { request_id: 'req_unknown_789' })).toEqual({
      status: 500,
      body: {
        error: {
          code: 'internal_error',
          message: 'Internal server error.',
          request_id: 'req_unknown_789',
          retryable: false,
          user_fixable: false,
          affects_official_data: false,
        },
      },
    });
  });
});
