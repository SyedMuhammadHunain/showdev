import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { SERVER_PORT, WEB_DEV_PORT } from './src/shared/config.ts';

export default defineConfig({
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: WEB_DEV_PORT,
    strictPort: true,
    proxy: { '/api': `http://127.0.0.1:${SERVER_PORT}` },
  },
});
