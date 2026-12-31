import { Hono, type Context } from 'hono';
import type { AppEnv } from '../app';
import { ApiError, MESSAGES } from '../lib/errors';
import { ok } from '../lib/http';
import { visibility } from '../lib/catalogue-db';
import { home, listing, listingQuerySchema, nav, packs, productPage, slugParam } from '../lib/catalogue';
import { validQuery } from '../lib/validation';

/**
 * Read-only public catalogue: /api/v2/catalogue/* (parity with api/store.php, CAT-1…CAT-6).
 *
 *   GET nav                    category tree + public settings (header/footer)
 *   GET home                   home page product rows, popular tags, stats
 *   GET categories/:slug       listing (slug "all" = every product); q, tags, min, max, sort, page, per_page
 *   GET products/:slug         product detail with related products
 *   GET packs                  server pack landing data
 *
 * No session, no cookies, no writes. Only published products with recorded rights are visible;
 * synthetic fixtures never appear in production (lib/catalogue-db.ts visibility()).
 */
export const catalogueRoutes = new Hono<AppEnv>();

const PATHS = ['/nav', '/home', '/packs', '/categories/:slug', '/products/:slug'];

/** D1 is bound only in the local development environment until the remote databases exist. */
export function catalogueDb(c: Context<AppEnv>): D1Database {
  const db = c.env.DB;
  if (!db) throw new ApiError(503, 'catalogue_unavailable', MESSAGES.unavailable);
  return db;
}

export const catalogueVisibility = (c: Context<AppEnv>) => visibility(c.get('config').environment);

// Public data that changes when an admin edits it: browsers revalidate every time (legacy no-cache).
catalogueRoutes.use('*', async (c, next) => {
  await next();
  if (c.res.status === 200) c.header('Cache-Control', 'no-cache');
});

catalogueRoutes.get('/nav', async (c) => {
  const data = await nav(catalogueDb(c), catalogueVisibility(c));
  return ok(c, c.get('storeOpen') ? { ...data, commerce: true } : data);
});

catalogueRoutes.get('/home', async (c) => ok(c, await home(catalogueDb(c), catalogueVisibility(c))));

catalogueRoutes.get('/packs', async (c) => ok(c, await packs(catalogueDb(c), catalogueVisibility(c))));

catalogueRoutes.get('/categories/:slug', validQuery(listingQuerySchema), async (c) => {
  const slug = c.req.param('slug');
  const db = catalogueDb(c);
  const params = c.req.valid('query');
  const data = slug === 'all' || slugParam.safeParse(slug).success ? await listing(db, catalogueVisibility(c), slug, params) : null;
  if (!data) throw new ApiError(404, 'not_found', 'Category not found');
  return ok(c, data, data.meta);
});

catalogueRoutes.get('/products/:slug', async (c) => {
  const slug = c.req.param('slug');
  const db = catalogueDb(c);
  const data = slugParam.safeParse(slug).success ? await productPage(db, catalogueVisibility(c), slug) : null;
  if (!data) throw new ApiError(404, 'not_found', 'Product not found');
  return ok(c, data);
});

catalogueRoutes.on(['POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'], PATHS, (c) => {
  c.header('Allow', 'GET, HEAD');
  throw new ApiError(405, 'method_not_allowed', 'Method not allowed');
});
