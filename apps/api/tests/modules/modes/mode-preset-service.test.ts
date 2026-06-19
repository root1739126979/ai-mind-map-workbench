import { describe, expect, it } from 'vitest';

import { DEFAULT_MODE_PRESETS, createModePresetCatalog, resolveModePresetForMindMap } from '../../../src/modules/modes/index.js';

describe('mode preset service', () => {
  it('provides the five default mode presets as AI behavior source of truth', () => {
    const catalog = createModePresetCatalog(DEFAULT_MODE_PRESETS);

    expect(catalog.list().map((preset) => preset.slug)).toEqual([
      'software-project',
      'learning-research',
      'fiction-writing',
      'life-planning',
      'general-inspiration',
    ]);
    expect(catalog.getBySlug('software-project')).toMatchObject({
      name: '软件项目',
      systemPrompt: expect.stringContaining('软件项目'),
      contextBudgetPolicy: expect.objectContaining({ maxTokens: expect.any(Number) }),
    });
  });

  it('rejects duplicate preset slugs to keep stable mode identity', () => {
    expect(() =>
      createModePresetCatalog([
        DEFAULT_MODE_PRESETS[0],
        { ...DEFAULT_MODE_PRESETS[1], id: 'mode-duplicate', slug: DEFAULT_MODE_PRESETS[0].slug },
      ]),
    ).toThrow(/duplicate/i);
  });

  it('resolves the explicit mind map mode or falls back to general inspiration', () => {
    const catalog = createModePresetCatalog(DEFAULT_MODE_PRESETS);

    expect(resolveModePresetForMindMap({ defaultModeId: 'mode-software-project' }, catalog).slug).toBe('software-project');
    expect(resolveModePresetForMindMap({ defaultModeId: null }, catalog).slug).toBe('general-inspiration');
  });
});
