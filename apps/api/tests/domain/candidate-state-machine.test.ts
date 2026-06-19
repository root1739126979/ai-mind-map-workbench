import { describe, expect, it } from 'vitest';

import { AppError } from '../../src/shared/index.js';
import { assertCandidateSetTransition } from '../../src/domain/index.js';

describe('assertCandidateSetTransition', () => {
  it('allows pending candidates to reach terminal or partial states', () => {
    expect(() => assertCandidateSetTransition('pending', 'applied')).not.toThrow();
    expect(() => assertCandidateSetTransition('pending', 'partially_applied')).not.toThrow();
    expect(() => assertCandidateSetTransition('pending', 'rejected')).not.toThrow();
    expect(() => assertCandidateSetTransition('pending', 'superseded')).not.toThrow();
  });

  it('rejects terminal state rollback', () => {
    expect(() => assertCandidateSetTransition('applied', 'pending')).toThrow(AppError);
    expect(() => assertCandidateSetTransition('partially_applied', 'applied')).toThrow(AppError);
    expect(() => assertCandidateSetTransition('rejected', 'superseded')).toThrow(AppError);
  });
});
