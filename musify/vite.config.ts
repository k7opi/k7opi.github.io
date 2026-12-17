import { defineConfig, loadEnv, type ProxyOptions } from 'vite';

const DEFAULT_API_TARGET = 'https://musicplayer-261259-9-1300751866.sh.run.tcloudbase.com';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const target = env.VITE_DEV_PROXY_TARGET || env.VITE_API_BASE_URL || DEFAULT_API_TARGET;
  const proxy: Record<string, ProxyOptions> = {
    '/api': { target, changeOrigin: true, secure: true },
    '/users': { target, changeOrigin: true, secure: true },
  };

  return {
    base: '/',
    build: {
      outDir: 'dist',
    },
    esbuild: {
      jsx: 'automatic',
    },
    server: {
      host: '0.0.0.0',
      port: 5173,
      strictPort: true,
      proxy,
    },
    preview: {
      host: '0.0.0.0',
      port: 4173,
      strictPort: true,
      proxy,
    },
  };
});
