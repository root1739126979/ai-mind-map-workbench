export const projectMetadata = {
  name: 'ai-mind-map-workbench',
  displayName: 'AI Mind Map Workbench',
  phase: 'phase-0-foundation',
} as const;

export interface ApiHealthContract {
  service: typeof projectMetadata.name;
  status: 'ok';
  version: string;
}

export interface CandidateChangeSetContractPlaceholder {
  readonly kind: 'candidate_change_set_placeholder';
  readonly note: 'Formal schema will be defined in a later phase';
}
