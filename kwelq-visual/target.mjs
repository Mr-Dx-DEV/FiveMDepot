import process from 'node:process';
// Same browser assertions for the frozen review overlay and the source Workers.
export async function local(port) {
  const module=process.argv.includes('--sources')?await import('../apps/local.mjs'):await import('./local.mjs');
  return module.local(port);
}
