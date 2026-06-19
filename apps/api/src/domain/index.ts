export const domainBoundary = {
  name: 'domain',
  responsibility:
    'Mind map aggregates, CandidateChangeSet, ChangeLog, Version, Branch, permissions, and invariants.',
} as const;

export interface DomainModulePlaceholder {
  moduleName: string;
  ownsOfficialFacts: boolean;
}

export * from './operations';
export * from './graph-validator';
export * from './mind-map-service';
export * from './versioned-mutation-service';
export * from './node-service';
export * from './graph-service';
export * from './snapshot-service';
export * from './prisma-domain-repository';
export * from './candidate-operation-schema';
export * from './candidate-state-machine';
export * from './candidate-repository';
export * from './candidate-change-service';
export * from './candidate-preview-service';
