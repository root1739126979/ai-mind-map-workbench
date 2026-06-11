import { describe, expect, it } from 'vitest';

import { projectMetadata } from '../../src/index';

describe('project metadata contract', () => {
  it('exposes stable package metadata for app smoke tests', () => {
    expect(projectMetadata).toMatchObject({
      name: 'ai-mind-map-workbench',
      displayName: 'AI Mind Map Workbench',
      phase: 'phase-0-foundation',
    });
  });
});
