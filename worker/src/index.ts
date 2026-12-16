/**
 * FiveMDepot Worker entry point.
 *
 * Static pages, CSS, JS and images are served by Workers static assets (dist/public) without
 * invoking this code. Only paths listed in `assets.run_worker_first` (currently /api/*) reach it.
 */
import { createApp } from './app';
import type { Bindings } from './lib/config';

const app = createApp();

export default {
  fetch: app.fetch,
} satisfies ExportedHandler<Bindings>;
