import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    name: 'shared-unit',
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
