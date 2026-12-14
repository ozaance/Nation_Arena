import { defineConfig } from 'vitest/config';
import type { Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

// Relais local admin <-> diffusion via le websocket du serveur Vite (fonctionne aussi avec une source navigateur OBS).
const relay = (): Plugin => ({
  name: 'na-relay',
  configureServer(server) {
    server.ws.on('na:msg', (data) => server.ws.send('na:msg', data));
  },
});

export default defineConfig({
  plugins: [react(), relay()],
  build: { rollupOptions: { input: { main: resolve(import.meta.dirname, 'index.html'), admin: resolve(import.meta.dirname, 'admin.html'), character: resolve(import.meta.dirname, 'character.html') } } },
  test: { environment: 'node', testTimeout: 120000 },
});
