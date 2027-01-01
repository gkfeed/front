import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { readerFixturesPlugin } from './dev/readerFixturesPlugin';
import { createDevApiProxy } from './dev/apiProxy';
import { readerDiagnosticsPlugin } from './dev/readerDiagnosticsPlugin';

export default defineConfig({
  plugins: [react(), readerFixturesPlugin(), readerDiagnosticsPlugin()],
  server: {
    allowedHosts: ['gkfeed.local'],
    proxy: {
      '/bff': {
        target: process.env.BFF_TARGET ?? 'http://127.0.0.1:3000',
      },
      '/api/v1': createDevApiProxy(),
      '/api/v2': createDevApiProxy(),
      '/mcp': createDevApiProxy(),
    },
  },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: 'react',
          include: ['src/react/**/*.test.{ts,tsx}'],
          setupFiles: ['./src/react/testSetup.ts'],
        },
      },
      {
        extends: true,
        test: {
          name: 'other',
          include: ['src/**/*.test.{ts,tsx}', 'server/**/*.test.ts', 'shared/**/*.test.ts', 'dev/**/*.test.ts'],
          exclude: ['src/react/**'],
        },
      },
    ],
  },
});
