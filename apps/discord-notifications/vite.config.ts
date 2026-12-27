import preact from '@preact/preset-vite';
import { defineConfig } from 'vite';
import { bridgething, daemonProxy } from './scripts/bridgething';

export default defineConfig(async ({ command }) => ({
  plugins: [preact(), bridgething()],
  build: {
    target: 'es2022',
    sourcemap: false,
  },
  server: command === 'serve' ? { host: true, proxy: await daemonProxy() } : {},
}));
