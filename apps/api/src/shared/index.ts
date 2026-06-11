export const apiSharedBoundary = {
  name: 'api-shared',
  responsibility: 'API-local cross-cutting utilities such as errors and request context.',
} as const;

export * from './errors';
export * from './request-context';
