export const runtimeBoundary = {
  name: 'runtime',
  responsibility:
    'Thin AI runtime boundary. Direct Proxy/cc-switch adapters and Managed CLI validation live behind this port.',
} as const;

export interface AiRuntimePortPlaceholder {
  provider: 'cc-switch-direct-proxy' | 'managed-cli-validation';
  mayModifyOfficialMindMap: false;
}
