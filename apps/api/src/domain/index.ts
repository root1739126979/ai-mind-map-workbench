export const domainBoundary = {
  name: 'domain',
  responsibility:
    'Mind map aggregates, CandidateChangeSet, ChangeLog, Version, Branch, permissions, and invariants.',
} as const;

export interface DomainModulePlaceholder {
  moduleName: string;
  ownsOfficialFacts: boolean;
}
