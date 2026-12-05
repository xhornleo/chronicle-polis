import { defineConfig } from 'vite';

export default defineConfig({
  root: '.',
  publicDir: false,
  server: {
    port: 4179,
    host: '127.0.0.1',
  },
  build: {
    outDir: 'dist-preview',
    rollupOptions: {
      input: {
        main: 'index.html',
        native: 'native-preview.html',
      },
    },
  },
});
