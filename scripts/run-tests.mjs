import { build } from 'esbuild';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const testsDir = resolve('tests');
const entries = readdirSync(testsDir)
  .filter((f) => f.endsWith('.test.ts'))
  .sort()
  .map((f) => join(testsDir, f));

if (entries.length === 0) {
  console.error('No tests/*.test.ts files found.');
  process.exit(1);
}

const outDir = mkdtempSync(join(tmpdir(), 'chronicle-polis-tests-'));
try {
  await build({
    entryPoints: entries,
    outdir: outDir,
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node20',
    outExtension: { '.js': '.mjs' },
    external: ['node:*'],
  });
  const builtFiles = readdirSync(outDir)
    .filter((f) => f.endsWith('.mjs'))
    .sort()
    .map((f) => join(outDir, f));
  const res = spawnSync(process.execPath, ['--test', ...builtFiles], { stdio: 'inherit' });
  process.exit(res.status ?? 1);
} finally {
  rmSync(outDir, { recursive: true, force: true });
}
