import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath, URL } from 'node:url';

const repoRoot = fileURLToPath(new URL('../..', import.meta.url));

function readPort(value: string | undefined, fallback: number, name: string): number {
  if (value === undefined || value === '') {
    return fallback;
  }
  const port = Number(value);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid ${name} in root .env: "${value}"`);
  }
  return port;
}

export default defineConfig(({ mode }) => {
  // Same root .env as the API, so the proxy always targets the port the API listens on.
  // Only VITE_-prefixed variables are exposed to browser code (envDir below).
  const env = loadEnv(mode, repoRoot, '');
  const apiPort = readPort(env.API_PORT, 3000, 'API_PORT');
  const webPort = readPort(env.WEB_PORT, 5173, 'WEB_PORT');
  const proxy = {
    '/api': { target: `http://127.0.0.1:${apiPort}`, changeOrigin: true },
  };

  return {
    plugins: [react(), tailwindcss()],
    envDir: repoRoot,
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    server: { host: 'localhost', port: webPort, strictPort: true, proxy },
    preview: { host: 'localhost', port: webPort, strictPort: true, proxy },
  };
});
