import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, Plugin } from 'vite';

function copyDirWithoutMeta(srcDir: string, destDir: string): void {
  if (!fs.existsSync(srcDir)) return;
  fs.mkdirSync(destDir, { recursive: true });
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    if (entry.name.endsWith('.meta') || entry.name === '.DS_Store') continue;
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      copyDirWithoutMeta(srcPath, destPath);
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function copyRuntimeAssetsPlugin(outDir: string): Plugin {
  return {
    name: 'copy-chronicle-runtime-assets',
    closeBundle() {
      const root = process.cwd();
      const outRoot = path.resolve(root, outDir);
      copyDirWithoutMeta(path.join(root, 'assets', 'art'), path.join(outRoot, 'assets', 'art'));
      copyDirWithoutMeta(
        path.join(root, 'assets', 'resources', 'audio'),
        path.join(outRoot, 'assets', 'resources', 'audio')
      );
      copyDirWithoutMeta(path.join(root, 'docs', 'media'), path.join(outRoot, 'media'));
    },
  };
}

export default defineConfig({
  root: '.',
  publicDir: false,
  server: {
    port: 4179,
    host: '127.0.0.1',
  },
  build: {
    outDir: 'dist-web',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        main: 'index.html',
      },
    },
  },
  plugins: [copyRuntimeAssetsPlugin('dist-web')],
});
