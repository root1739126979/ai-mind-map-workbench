import { AppError } from '../shared/index.js';

export type CandidateSetStatus = 'pending' | 'partially_applied' | 'applied' | 'rejected' | 'superseded';
export type CandidateOperationStatus = 'pending' | 'applied' | 'skipped' | 'failed';

const ALLOWED_SET_TRANSITIONS: Record<CandidateSetStatus, readonly CandidateSetStatus[]> = {
  pending: ['applied', 'partially_applied', 'rejected', 'superseded'],
  partially_applied: [],
  applied: [],
  rejected: [],
  superseded: [],
};

export function assertCandidateSetTransition(from: CandidateSetStatus, to: CandidateSetStatus): void {
  if (from === to) {
    return;
  }

  if (!ALLOWED_SET_TRANSITIONS[from].includes(to)) {
    throw new AppError({
      code: 'validation_error',
      message: `Candidate change set cannot transition from ${from} to ${to}.`,
    });
  }
}
