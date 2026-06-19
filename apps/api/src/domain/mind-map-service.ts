import { AppError } from '../shared/index.js';

export interface CreateMindMapInput {
  readonly title: string;
  readonly defaultModeId?: string;
  readonly createdBy?: string;
}

export interface MindMapCreationResult {
  readonly mindMapId: string;
  readonly branchId: string;
  readonly initialVersionId: string;
}

export interface MindMapCreationRepository {
  readonly createMindMap: (input: {
    readonly title: string;
    readonly defaultModeId?: string;
    readonly createdBy?: string;
  }) => Promise<{ readonly mindMapId: string }>;
  readonly createBranch: (input: {
    readonly mindMapId: string;
    readonly name: string;
    readonly createdBy?: string;
  }) => Promise<{ readonly branchId: string }>;
  readonly createVersion: (input: {
    readonly mindMapId: string;
    readonly branchId: string;
    readonly sequence: number;
    readonly reason: string;
    readonly createdBy?: string;
  }) => Promise<{ readonly versionId: string }>;
  readonly setBranchCurrentVersion: (input: {
    readonly branchId: string;
    readonly versionId: string;
  }) => Promise<void>;
  readonly setMindMapCurrentMainBranch: (input: {
    readonly mindMapId: string;
    readonly branchId: string;
  }) => Promise<void>;
}

export async function createMindMap(
  input: CreateMindMapInput,
  repository: MindMapCreationRepository,
): Promise<MindMapCreationResult> {
  const title = input.title.trim();
  if (title.length === 0) {
    throw new AppError({
      code: 'validation_error',
      message: 'Mind map title must be a non-empty string.',
    });
  }

  const mindMap = await repository.createMindMap({
    title,
    defaultModeId: input.defaultModeId,
    createdBy: input.createdBy,
  });
  const branch = await repository.createBranch({
    mindMapId: mindMap.mindMapId,
    name: 'main',
    createdBy: input.createdBy,
  });
  const version = await repository.createVersion({
    mindMapId: mindMap.mindMapId,
    branchId: branch.branchId,
    sequence: 1,
    reason: 'initial',
    createdBy: input.createdBy,
  });

  await repository.setBranchCurrentVersion({
    branchId: branch.branchId,
    versionId: version.versionId,
  });
  await repository.setMindMapCurrentMainBranch({
    mindMapId: mindMap.mindMapId,
    branchId: branch.branchId,
  });

  return {
    mindMapId: mindMap.mindMapId,
    branchId: branch.branchId,
    initialVersionId: version.versionId,
  };
}
