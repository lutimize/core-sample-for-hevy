import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    target: 'es2023',
    assetsInlineLimit: 0,
    rolldownOptions: { input: { main: 'index.html', privacy: 'privacy.html' } },
  },
});
