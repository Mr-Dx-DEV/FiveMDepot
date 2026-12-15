#!/usr/bin/env node
// Verify frontend JavaScript syntax with Node.js --check
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const jsDir = 'js';
const files = readdirSync(jsDir)
  .filter((f) => f.endsWith('.js'))
  .map((f) => join(jsDir, f))
  .filter((p) => statSync(p).isFile());

files.push('admin/app.js');
let failed = 0;
for (const file of files) {
  const result = spawnSync(process.execPath, ['--check', file], {
    encoding: 'utf8',
    stdio: 'pipe',
  });
  
  if (result.status !== 0) {
    console.error(`✗ ${file}`);
    if (result.stderr) console.error(result.stderr);
    failed++;
  } else {
    console.log(`✓ ${file}`);
  }
}

if (failed > 0) {
  console.error(`\n${failed} file(s) with syntax errors`);
  process.exit(1);
}

console.log(`\n✓ All ${files.length} JS files have valid syntax`);
