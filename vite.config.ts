import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Extra hostnames (the hosted preview host) come from the environment so no
// VM-specific hostname ends up in the repository.
const allowedHosts = (process.env.VITE_DEV_ALLOWED_HOSTS ?? '')
  .split(',')
  .map((host) => host.trim())
  .filter(Boolean);

export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 3007,
    strictPort: false,
    allowedHosts,
  },
  preview: { host: '0.0.0.0', port: 3007 },
  worker: { format: 'es' },
  build: {
    target: 'es2022',
    sourcemap: false,
  },
});
