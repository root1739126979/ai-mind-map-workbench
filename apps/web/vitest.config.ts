import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    name: 'web-unit',
    environment: 'node',
    include: ['tests/**/*.test.{ts,tsx}'],
  },
});
