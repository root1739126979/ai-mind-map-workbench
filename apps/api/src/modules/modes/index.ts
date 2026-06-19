import { AppError } from '../../shared/index.js';

export interface ContextBudgetPolicy {
  readonly maxTokens: number;
  readonly currentNodeTokens: number;
  readonly parentChainTokens: number;
  readonly childSummaryTokens: number;
  readonly contextEdgeTokens: number;
  readonly sourceRefTokens: number;
}

export interface ModePreset {
  readonly id: string;
  readonly slug: string;
  readonly name: string;
  readonly systemPrompt: string;
  readonly defaultAgentAliases: readonly string[];
  readonly nodeTemplate: Record<string, unknown>;
  readonly contextEdgeRules: Record<string, unknown>;
  readonly exportTemplate: string;
  readonly toolPermissions: Record<string, unknown>;
  readonly contextBudgetPolicy: ContextBudgetPolicy;
}

export interface ModePresetCatalog {
  readonly list: () => readonly ModePreset[];
  readonly getById: (id: string) => ModePreset | null;
  readonly getBySlug: (slug: string) => ModePreset | null;
}

const standardBudget: ContextBudgetPolicy = {
  maxTokens: 8000,
  currentNodeTokens: 2500,
  parentChainTokens: 1200,
  childSummaryTokens: 1200,
  contextEdgeTokens: 1600,
  sourceRefTokens: 1500,
};

export const DEFAULT_MODE_PRESETS: readonly ModePreset[] = [
  createDefaultModePreset({
    id: 'mode-software-project',
    slug: 'software-project',
    name: '软件项目',
    systemPrompt: '你是软件项目模式的 AI 协作助手，优先沉淀需求、架构、任务拆解、代码执行上下文和可审查候选变更。',
    defaultAgentAliases: ['Architect', 'Implementer', 'Reviewer'],
  }),
  createDefaultModePreset({
    id: 'mode-learning-research',
    slug: 'learning-research',
    name: '学习研究',
    systemPrompt: '你是学习研究模式的 AI 协作助手，优先沉淀概念、证据、问题链、来源引用和阶段性结论。',
    defaultAgentAliases: ['Tutor', 'Researcher'],
  }),
  createDefaultModePreset({
    id: 'mode-fiction-writing',
    slug: 'fiction-writing',
    name: '文学创作',
    systemPrompt: '你是文学创作模式的 AI 协作助手，优先沉淀人物、世界观、情节线、冲突和可选择的改稿候选。',
    defaultAgentAliases: ['Plotter', 'Editor'],
  }),
  createDefaultModePreset({
    id: 'mode-life-planning',
    slug: 'life-planning',
    name: '生活规划',
    systemPrompt: '你是生活规划模式的 AI 协作助手，优先沉淀目标、约束、行动路径、复盘节点和低风险候选变更。',
    defaultAgentAliases: ['Planner', 'Coach'],
  }),
  createDefaultModePreset({
    id: 'mode-general-inspiration',
    slug: 'general-inspiration',
    name: '通用灵感',
    systemPrompt: '你是通用灵感模式的 AI 协作助手，优先帮助用户把零散想法整理成清晰节点和可确认候选变更。',
    defaultAgentAliases: ['Assistant'],
  }),
];

export function createModePresetCatalog(presets: readonly ModePreset[]): ModePresetCatalog {
  const byId = new Map<string, ModePreset>();
  const bySlug = new Map<string, ModePreset>();

  for (const preset of presets) {
    if (byId.has(preset.id)) {
      throw new AppError({ code: 'validation_error', message: `Duplicate mode preset id: ${preset.id}` });
    }
    if (bySlug.has(preset.slug)) {
      throw new AppError({ code: 'validation_error', message: `Duplicate mode preset slug: ${preset.slug}` });
    }
    byId.set(preset.id, preset);
    bySlug.set(preset.slug, preset);
  }

  return {
    list: () => [...presets],
    getById: (id) => byId.get(id) ?? null,
    getBySlug: (slug) => bySlug.get(slug) ?? null,
  };
}

export function resolveModePresetForMindMap(
  mindMap: { readonly defaultModeId?: string | null },
  catalog: ModePresetCatalog,
): ModePreset {
  if (mindMap.defaultModeId) {
    const mode = catalog.getById(mindMap.defaultModeId);
    if (!mode) {
      throw new AppError({ code: 'validation_error', message: `Mode preset not found: ${mindMap.defaultModeId}` });
    }
    return mode;
  }

  const fallback = catalog.getBySlug('general-inspiration');
  if (!fallback) {
    throw new AppError({ code: 'validation_error', message: 'Default general inspiration mode preset is missing.' });
  }
  return fallback;
}

function createDefaultModePreset(input: {
  readonly id: string;
  readonly slug: string;
  readonly name: string;
  readonly systemPrompt: string;
  readonly defaultAgentAliases: readonly string[];
}): ModePreset {
  return {
    ...input,
    nodeTemplate: { title: '', summary: '', body: '' },
    contextEdgeRules: { allowSuggestedEdges: true, requireUserConfirmation: true },
    exportTemplate: '# {{mindMapTitle}}\n\n{{nodes}}',
    toolPermissions: { directProxy: true, managedCli: false, fileSystem: false },
    contextBudgetPolicy: standardBudget,
  };
}
