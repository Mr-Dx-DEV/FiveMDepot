// Lets the local tools in this folder run the same code as the Worker, without a build.
// Node reads the TypeScript itself. Only the missing file endings of the Worker imports are added here.
import { registerHooks } from 'node:module';
import { URL } from 'node:url';

const ROOT = new URL('../worker/src/', import.meta.url).href;
registerHooks({
  resolve(specifier, context, next) {
    const ours = specifier.startsWith('.') && context.parentURL?.startsWith(ROOT) && !/\.(ts|mjs|js|json)$/.test(specifier);
    return next(ours ? specifier + '.ts' : specifier, context);
  },
});

/** @param {string} path below worker/src @returns {Promise<any>} */
export const load = (path) => import(new URL(path, ROOT).href);

/**
 * The local development databases. There is deliberately no remote mode.
 * @param {string | undefined} persistTo another folder than .wrangler/state
 */
export async function localDatabases(persistTo) {
  const { resolve } = await import('node:path');
  const { getPlatformProxy } = await import('wrangler');
  const proxy = await getPlatformProxy({
    environment: 'development', remoteBindings: false, envFiles: [],
    ...(persistTo ? { persist: { path: resolve(persistTo, 'v3') } } : {}),
  });
  const env = /** @type {any} */ (proxy.env);
  return { db: env.DB, register: env.REGISTER, dispose: () => proxy.dispose() };
}

/**
 * Takes `--name value` out of the arguments.
 * @param {string[]} args @param {string} name
 */
export function option(args, name) {
  const at = args.indexOf('--' + name);
  return at >= 0 ? args.splice(at, 2)[1] : undefined;
}
