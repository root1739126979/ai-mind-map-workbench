import { AppError } from '../../shared/index.js';

export type AgentRuntimeType = 'direct_proxy' | 'managed_cli';

export interface AgentProfile {
  readonly id: string;
  readonly modePresetId: string;
  readonly nickname: string;
  readonly avatar: string;
  readonly aliases: readonly string[];
  readonly responsibility: string;
  readonly runtimeType: AgentRuntimeType;
  readonly outputContract: Record<string, unknown>;
  readonly permissionPolicy: Record<string, unknown>;
  readonly modelTierPreference: 'fast' | 'balanced' | 'reasoning';
  readonly prompt: string;
}

export interface ParsedAgentMention {
  readonly alias: string;
  readonly agentId: string;
}

export interface AgentProfileCatalog {
  readonly list: () => readonly AgentProfile[];
  readonly getById: (id: string) => AgentProfile | null;
  readonly getByAlias: (alias: string) => AgentProfile | null;
}

export const DEFAULT_AGENT_PROFILES: readonly AgentProfile[] = [
  createAgentProfile({
    id: 'agent-software-architect',
    modePresetId: 'mode-software-project',
    nickname: '架构师',
    avatar: '🧭',
    aliases: ['Architect', '架构'],
    responsibility: '拆解系统边界、模块关系、数据流和演进风险。',
    prompt: 'Focus on system boundaries, module responsibilities, data flow, and architectural trade-offs.',
    modelTierPreference: 'reasoning',
  }),
  createAgentProfile({
    id: 'agent-software-implementer',
    modePresetId: 'mode-software-project',
    nickname: '实现者',
    avatar: '🛠️',
    aliases: ['Implementer', '实现'],
    responsibility: '把已确认的任务转换为最小可验证实现。',
    prompt: 'Focus on minimal implementation steps, behavior contracts, and verifiable code changes.',
    modelTierPreference: 'balanced',
  }),
  createAgentProfile({
    id: 'agent-software-reviewer',
    modePresetId: 'mode-software-project',
    nickname: '审查者',
    avatar: '🔍',
    aliases: ['Reviewer', '审查'],
    responsibility: '审查候选方案的正确性、风险、遗漏和测试覆盖。',
    prompt: 'Focus on correctness, risk, missing requirements, security, and test coverage.',
    modelTierPreference: 'reasoning',
  }),
  createAgentProfile({
    id: 'agent-learning-tutor',
    modePresetId: 'mode-learning-research',
    nickname: '导师',
    avatar: '🎓',
    aliases: ['Tutor', '导师'],
    responsibility: '解释概念、追问理解盲点并组织学习路径。',
    prompt: 'Focus on explaining concepts, identifying knowledge gaps, and structuring learning paths.',
    modelTierPreference: 'balanced',
  }),
  createAgentProfile({
    id: 'agent-learning-researcher',
    modePresetId: 'mode-learning-research',
    nickname: '研究员',
    avatar: '📚',
    aliases: ['Researcher', '研究'],
    responsibility: '整理证据、来源、问题链和阶段性结论。',
    prompt: 'Focus on evidence, sources, research questions, and defensible conclusions.',
    modelTierPreference: 'reasoning',
  }),
  createAgentProfile({
    id: 'agent-fiction-plotter',
    modePresetId: 'mode-fiction-writing',
    nickname: '情节师',
    avatar: '🧵',
    aliases: ['Plotter', '情节'],
    responsibility: '梳理人物动机、世界观约束、冲突和情节线。',
    prompt: 'Focus on character motivation, world constraints, conflict, and plot structure.',
    modelTierPreference: 'balanced',
  }),
  createAgentProfile({
    id: 'agent-fiction-editor',
    modePresetId: 'mode-fiction-writing',
    nickname: '编辑',
    avatar: '✍️',
    aliases: ['Editor', '编辑'],
    responsibility: '审阅文字节奏、表达清晰度和可选择改稿候选。',
    prompt: 'Focus on prose rhythm, clarity, continuity, and candidate revision options.',
    modelTierPreference: 'balanced',
  }),
  createAgentProfile({
    id: 'agent-life-planner',
    modePresetId: 'mode-life-planning',
    nickname: '规划师',
    avatar: '🗓️',
    aliases: ['Planner', '规划'],
    responsibility: '拆解目标、约束、里程碑和行动路径。',
    prompt: 'Focus on goals, constraints, milestones, and realistic action paths.',
    modelTierPreference: 'balanced',
  }),
  createAgentProfile({
    id: 'agent-life-coach',
    modePresetId: 'mode-life-planning',
    nickname: '教练',
    avatar: '🌱',
    aliases: ['Coach', '教练'],
    responsibility: '帮助复盘进展、识别阻碍并生成低风险调整建议。',
    prompt: 'Focus on reflection, blockers, habits, and low-risk adjustment suggestions.',
    modelTierPreference: 'fast',
  }),
  createAgentProfile({
    id: 'agent-general-assistant',
    modePresetId: 'mode-general-inspiration',
    nickname: '灵感助手',
    avatar: '✨',
    aliases: ['Assistant', '助手'],
    responsibility: '整理零散想法并生成可确认的节点变更建议。',
    prompt: 'Focus on organizing loose ideas into clear mind-map nodes and candidate changes.',
    modelTierPreference: 'balanced',
  }),
];

export function createAgentProfileCatalog(profiles: readonly AgentProfile[]): AgentProfileCatalog {
  const byId = new Map<string, AgentProfile>();
  const byAlias = new Map<string, AgentProfile>();

  for (const profile of profiles) {
    if (byId.has(profile.id)) {
      throw new AppError({ code: 'validation_error', message: `Duplicate agent profile id: ${profile.id}` });
    }
    byId.set(profile.id, profile);

    for (const alias of profile.aliases) {
      const normalized = normalizeAlias(alias);
      if (byAlias.has(normalized)) {
        throw new AppError({ code: 'validation_error', message: `Duplicate agent alias: ${alias}` });
      }
      byAlias.set(normalized, profile);
    }
  }

  return {
    list: () => [...profiles],
    getById: (id) => byId.get(id) ?? null,
    getByAlias: (alias) => byAlias.get(normalizeAlias(alias)) ?? null,
  };
}

export function parseAgentMentions(userMessageText: string, catalog: AgentProfileCatalog): readonly ParsedAgentMention[] {
  return parseAgentMentionsFromUserInput(userMessageText, catalog);
}

export function parseAgentMentionsFromUserInput(
  userMessageText: string,
  catalog: AgentProfileCatalog,
): readonly ParsedAgentMention[] {
  const mentions: ParsedAgentMention[] = [];
  const seenAgentIds = new Set<string>();
  const mentionPattern = /(^|\s)@([A-Za-z0-9_\-\u4e00-\u9fff]+)/g;
  let match: RegExpExecArray | null;

  while ((match = mentionPattern.exec(userMessageText)) !== null) {
    const alias = match[2];
    const profile = catalog.getByAlias(alias);
    if (!profile || seenAgentIds.has(profile.id)) {
      continue;
    }
    seenAgentIds.add(profile.id);
    mentions.push({ alias, agentId: profile.id });
  }

  return mentions;
}

function createAgentProfile(input: {
  readonly id: string;
  readonly modePresetId: string;
  readonly nickname: string;
  readonly avatar: string;
  readonly aliases: readonly string[];
  readonly responsibility: string;
  readonly prompt: string;
  readonly modelTierPreference: AgentProfile['modelTierPreference'];
}): AgentProfile {
  return {
    ...input,
    runtimeType: 'direct_proxy',
    outputContract: { candidateChangeSet: 'optional', plainReply: 'required' },
    permissionPolicy: { canCreateCandidateChangeSet: true, canUseManagedCli: false },
  };
}

function normalizeAlias(alias: string): string {
  return alias.trim().toLocaleLowerCase();
}
