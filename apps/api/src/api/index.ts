import type {
  ApplyCandidateChangeSetInput,
  ApplyCandidateOperationsInput,
  CandidateApplyResult,
  CandidateChangeSetWithOperations,
  CandidateOperationPayload,
  CandidateOperationRecord,
  CandidatePreviewResult,
  CreateCandidateChangeSetInput,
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
  readonly createCandidateChangeSet: (input: CreateCandidateChangeSetInput) => Promise<CandidateChangeSetWithOperations>;
  readonly getCandidateChangeSet: (id: string) => Promise<CandidateChangeSetWithOperations | null>;
  readonly previewCandidateChangeSet: (id: string) => Promise<CandidatePreviewResult>;
  readonly applyCandidateChangeSet: (input: ApplyCandidateChangeSetInput) => Promise<CandidateApplyResult>;
  readonly applyCandidateOperations: (input: ApplyCandidateOperationsInput) => Promise<CandidateApplyResult>;
  readonly rejectCandidateChangeSet: (id: string) => Promise<CandidateChangeSetWithOperations>;
  readonly editCandidateOperation: (input: { readonly candidateChangeSetId: string; readonly candidateOperationId: string; readonly payload: CandidateOperationPayload; readonly editedBy?: string }) => Promise<CandidateOperationRecord>;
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

      if (request.method === 'POST' && matches(segments, ['candidate-change-sets'])) {
        return {
          status: 201,
          body: await services.createCandidateChangeSet(readBody<CreateCandidateChangeSetInput>(request.body)),
        };
      }

      if (segments[0] === 'candidate-change-sets' && segments[1]) {
        const candidateChangeSetId = segments[1];
        if (request.method === 'GET' && segments.length === 2) {
          const candidate = await services.getCandidateChangeSet(candidateChangeSetId);
          if (!candidate) {
            throw new AppError({ code: 'validation_error', message: `Candidate change set not found: ${candidateChangeSetId}` });
          }
          return { status: 200, body: candidate };
        }

        if (request.method === 'POST' && segments.length === 3 && segments[2] === 'preview') {
          return { status: 200, body: await services.previewCandidateChangeSet(candidateChangeSetId) };
        }

        if (request.method === 'POST' && segments.length === 3 && segments[2] === 'apply') {
          return {
            status: 200,
            body: await services.applyCandidateChangeSet({
              ...readBody<Omit<ApplyCandidateChangeSetInput, 'candidateChangeSetId'>>(request.body),
              candidateChangeSetId,
            }),
          };
        }

        if (request.method === 'POST' && segments.length === 3 && segments[2] === 'apply-operations') {
          return {
            status: 200,
            body: await services.applyCandidateOperations({
              ...readBody<Omit<ApplyCandidateOperationsInput, 'candidateChangeSetId'>>(request.body),
              candidateChangeSetId,
            }),
          };
        }

        if (request.method === 'POST' && segments.length === 3 && segments[2] === 'reject') {
          return { status: 200, body: await services.rejectCandidateChangeSet(candidateChangeSetId) };
        }
      }

      if (request.method === 'PATCH' && segments.length === 2 && segments[0] === 'candidate-operations') {
        const body = readBody<{ readonly candidateChangeSetId: string; readonly payload: CandidateOperationPayload; readonly editedBy?: string }>(
          request.body,
        );
        return {
          status: 200,
          body: await services.editCandidateOperation({
            candidateOperationId: segments[1],
            candidateChangeSetId: body.candidateChangeSetId,
            payload: body.payload,
            editedBy: body.editedBy,
          }),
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
