import type {
  CreateMindMapInput,
  CreateRootNodeInput,
  EditNodeInput,
  MoveNodeInput,
  MindMapCreationResult,
  NodeMutationResult,
} from '../domain/index.js';
import { AppError, toApiErrorResponse } from '../shared/index.js';

export const apiBoundary = {
  name: 'api',
  responsibility: 'HTTP controllers, request DTOs, response DTOs, and OpenAPI surface.',
} as const;

export interface ApiRoutePlaceholder {
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  path: string;
  description: string;
}

export interface Phase1ApiServices {
  readonly createMindMap: (input: CreateMindMapInput) => Promise<MindMapCreationResult>;
  readonly createRootNode: (input: CreateRootNodeInput) => Promise<NodeMutationResult>;
  readonly editNode: (input: EditNodeInput) => Promise<NodeMutationResult>;
  readonly moveNode: (input: MoveNodeInput) => Promise<NodeMutationResult>;
}

export interface ApiHandlerRequest {
  readonly method: string;
  readonly path: string;
  readonly body: unknown;
  readonly requestId: string;
}

export interface ApiHandlerResponse {
  readonly status: number;
  readonly body: unknown;
}

export type Phase1ApiHandler = (request: ApiHandlerRequest) => Promise<ApiHandlerResponse>;

export function createPhase1ApiHandler(services: Phase1ApiServices): Phase1ApiHandler {
  return async (request) => {
    try {
      const segments = splitPath(request.path);

      if (request.method === 'POST' && matches(segments, ['mind-maps'])) {
        return {
          status: 201,
          body: await services.createMindMap(readBody<CreateMindMapInput>(request.body)),
        };
      }

      const branchRoute = matchBranchRoute(segments);
      if (branchRoute) {
        if (request.method === 'POST' && branchRoute.tail.length === 1 && branchRoute.tail[0] === 'root-node') {
          return {
            status: 201,
            body: await services.createRootNode({
              ...readBody<Omit<CreateRootNodeInput, 'mindMapId' | 'branchId'>>(request.body),
              mindMapId: branchRoute.mindMapId,
              branchId: branchRoute.branchId,
            }),
          };
        }

        if (
          request.method === 'PATCH' &&
          branchRoute.tail.length === 2 &&
          branchRoute.tail[0] === 'nodes'
        ) {
          return {
            status: 200,
            body: await services.editNode({
              ...readBody<Omit<EditNodeInput, 'mindMapId' | 'branchId' | 'nodeId'>>(request.body),
              mindMapId: branchRoute.mindMapId,
              branchId: branchRoute.branchId,
              nodeId: branchRoute.tail[1],
            }),
          };
        }

        if (
          request.method === 'POST' &&
          branchRoute.tail.length === 3 &&
          branchRoute.tail[0] === 'nodes' &&
          branchRoute.tail[2] === 'move'
        ) {
          return {
            status: 200,
            body: await services.moveNode({
              ...readBody<Omit<MoveNodeInput, 'mindMapId' | 'branchId' | 'nodeId'>>(request.body),
              mindMapId: branchRoute.mindMapId,
              branchId: branchRoute.branchId,
              nodeId: branchRoute.tail[1],
            }),
          };
        }
      }

      throw new AppError({
        code: 'validation_error',
        message: `Route not found: ${request.method} ${request.path}`,
      });
    } catch (error) {
      const response = toApiErrorResponse(error, { request_id: request.requestId });
      return {
        status: response.status === 400 ? 404 : response.status,
        body: response.body,
      };
    }
  };
}

function splitPath(path: string): string[] {
  return path
    .split('?')[0]
    .split('/')
    .filter((segment) => segment.length > 0)
    .map((segment) => decodeURIComponent(segment));
}

function matches(segments: readonly string[], pattern: readonly string[]): boolean {
  return segments.length === pattern.length && segments.every((segment, index) => pattern[index] === segment);
}

function matchBranchRoute(segments: readonly string[]):
  | {
      readonly mindMapId: string;
      readonly branchId: string;
      readonly tail: readonly string[];
    }
  | null {
  if (segments.length < 4 || segments[0] !== 'mind-maps' || segments[2] !== 'branches') {
    return null;
  }

  return {
    mindMapId: segments[1],
    branchId: segments[3],
    tail: segments.slice(4),
  };
}

function readBody<T>(body: unknown): T {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new AppError({
      code: 'validation_error',
      message: 'Request body must be a JSON object.',
    });
  }

  return body as T;
}
