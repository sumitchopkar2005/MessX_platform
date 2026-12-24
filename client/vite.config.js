import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const apiTarget =
    process.env.VITE_API_PROXY_TARGET ||
    process.env.VITE_API_URL ||
    env.VITE_API_PROXY_TARGET ||
    env.VITE_API_URL ||
    'http://127.0.0.1:5500';
  const proxy = {
    '/api': apiTarget,
    '/uploads': apiTarget,
    '/socket.io': { target: apiTarget, ws: true },
  };

  return {
    plugins: [
      react(),
      VitePWA({
        strategies: 'injectManifest',
        srcDir: 'src',
        filename: 'sw.js',
        registerType: 'autoUpdate',
        injectRegister: false,
        injectManifest: {
          globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        },
        manifest: {
          name: 'MessX — Mess Management',
          short_name: 'MessX',
          description:
            'The complete digital operating system for your mess: billing, payments, leaves, menus and updates.',
          theme_color: '#0e1726',
          background_color: '#f7f5f0',
          display: 'standalone',
          orientation: 'portrait',
          start_url: '/',
          scope: '/',
          icons: [
            { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
            { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        },
        devOptions: { enabled: false },
      }),
    ],
    server: {
      host: '127.0.0.1',
      port: 5180,
      strictPort: true,
      proxy,
    },
    preview: {
      host: '127.0.0.1',
      port: 5180,
      proxy,
    },
  };
});
