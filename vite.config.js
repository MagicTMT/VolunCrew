import { defineConfig } from 'vite';

const apiPort = process.env.API_PORT || '3001';

export default defineConfig({
  server: {
    proxy: {
      '/api': `http://localhost:${apiPort}`,
    },
  },
});
