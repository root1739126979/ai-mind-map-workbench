import { describe, expect, it } from 'vitest';

import { domainBoundary } from '../../src/domain/index';

interface BoundaryCheck {
  readonly name: string;
  readonly ownsOfficialFacts: boolean;
}

function summarizeBoundary(): BoundaryCheck {
  return {
    name: domainBoundary.name,
    ownsOfficialFacts: domainBoundary.responsibility.includes('Version'),
  };
}

describe('api domain boundary smoke', () => {
  it('documents that the domain layer owns official mind-map facts', () => {
    expect(summarizeBoundary()).toEqual({
      name: 'domain',
      ownsOfficialFacts: true,
    });
  });
});
