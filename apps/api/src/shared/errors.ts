export const APP_ERROR_CODES = [
  'validation_error',
  'conflict_error',
  'permission_error',
  'runtime_error',
  'external_io_error',
  'parse_error',
  'timeout_error',
  'cancelled_error',
  'internal_error',
] as const;

export type AppErrorCode = (typeof APP_ERROR_CODES)[number];

export interface AppErrorMetadata {
  readonly retryable: boolean;
  readonly user_fixable: boolean;
  readonly affects_official_data: boolean;
  readonly http_status: number;
}

export const APP_ERROR_METADATA = {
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
} as const satisfies Record<AppErrorCode, AppErrorMetadata>;

export interface AppErrorOptions {
  readonly code: AppErrorCode;
  readonly message: string;
  readonly request_id?: string;
  readonly retryable?: boolean;
  readonly user_fixable?: boolean;
  readonly affects_official_data?: boolean;
  readonly details?: unknown;
  readonly cause?: unknown;
}

export interface SerializedAppError {
  readonly error: {
    readonly code: AppErrorCode;
    readonly message: string;
    readonly request_id?: string;
    readonly retryable: boolean;
    readonly user_fixable: boolean;
    readonly affects_official_data: boolean;
    readonly details?: unknown;
  };
}

export interface ApiErrorResponse {
  readonly status: number;
  readonly body: SerializedAppError;
}

export interface ErrorRequestContext {
  readonly request_id: string;
}

export class AppError extends Error {
  readonly code: AppErrorCode;
  readonly request_id?: string;
  readonly retryable: boolean;
  readonly user_fixable: boolean;
  readonly affects_official_data: boolean;
  readonly details?: unknown;
  override readonly cause?: unknown;

  constructor(options: AppErrorOptions) {
    super(options.message);
    this.name = 'AppError';
    this.code = options.code;
    this.request_id = options.request_id;
    this.details = options.details;
    this.cause = options.cause;

    const metadata = APP_ERROR_METADATA[options.code];
    this.retryable = options.retryable ?? metadata.retryable;
    this.user_fixable = options.user_fixable ?? metadata.user_fixable;
    this.affects_official_data = options.affects_official_data ?? metadata.affects_official_data;
  }

  toJSON(): SerializedAppError {
    return serializeAppError(this);
  }
}

export function serializeAppError(error: AppError): SerializedAppError {
  const serialized: SerializedAppError['error'] = {
    code: error.code,
    message: error.message,
    request_id: error.request_id,
    retryable: error.retryable,
    user_fixable: error.user_fixable,
    affects_official_data: error.affects_official_data,
  };

  if (error.details !== undefined) {
    return {
      error: {
        ...serialized,
        details: error.details,
      },
    };
  }

  return { error: serialized };
}

export function toApiErrorResponse(error: unknown, requestContext?: ErrorRequestContext): ApiErrorResponse {
  const appError =
    error instanceof AppError
      ? withContextRequestId(error, requestContext)
      : new AppError({
          code: 'internal_error',
          message: 'Internal server error.',
          request_id: requestContext?.request_id,
          cause: error,
        });

  return {
    status: APP_ERROR_METADATA[appError.code].http_status,
    body: serializeAppError(appError),
  };
}

function withContextRequestId(error: AppError, requestContext?: ErrorRequestContext): AppError {
  if (error.request_id || !requestContext?.request_id) {
    return error;
  }

  return new AppError({
    code: error.code,
    message: error.message,
    request_id: requestContext.request_id,
    retryable: error.retryable,
    user_fixable: error.user_fixable,
    affects_official_data: error.affects_official_data,
    details: error.details,
    cause: error.cause,
  });
}
