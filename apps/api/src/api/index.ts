export const apiBoundary = {
  name: 'api',
  responsibility: 'HTTP controllers, request DTOs, response DTOs, and OpenAPI surface.',
} as const;

export interface ApiRoutePlaceholder {
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  path: string;
  description: string;
}
