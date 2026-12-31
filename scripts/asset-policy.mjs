// Public asset policy: the single source of truth for what may be served from the static site.
// Used by build-assets.mjs (what to copy) and verify-assets.mjs (what is allowed to exist).
//
// Allowlist, not denylist: a file is published only if a rule below explicitly allows it.
// Excluded on purpose (see docs/project/ARCHITECTURE_REVIEW.md and SECURITY_AUDIT.md):
//   PHP sources, SQL dumps/migrations, config*, env files, docs, tools, uploads/, worker sources,
//   images/products/ (promotional media for products whose redistribution rights are unverified),
//   images/articles/ (only referenced from database content; returns with the Phase 3 content work),
//   robots.txt (generated per environment by the Worker, worker/src/routes/pages.ts).

// Explicit paths: a new HTML page, admin script or photo requires review.
// Product and article media remain excluded pending licence and provenance review.
export const LOCAL_IDENTITY = [
  'auth.html', 'account.html', 'staff.html', 'css/identity.css',
  'js/auth-client.js', 'js/auth.js', 'js/account-new.js', 'js/staff-auth.js',
  'js/account-commerce.js', 'js/staff-commerce.js',
];
export const PUBLIC_FILES = [
  '404.html', 'admin.html', 'cart.html', 'category.html', 'checkout.html',
  'documentation.html', 'free-assets.html', 'index.html', 'pricing.html', 'product.html',
  'server-packs.html', 'shop.html', 'welcome.html', 'wishlist.html', 'favicon.svg',
  'dashboard/admin.html', 'dashboard/buyer.html', 'admin/index.html', 'admin/app.css', 'admin/app.js',
  ...['articles', 'dashboard', 'products', 'sales', 'site', 'taxonomy'].map((n) => `admin/pages/${n}.js`),
  ...['design-system', 'hero', 'modern', 'pages', 'pricing', 'store'].map((n) => `css/${n}.css`),
  ...['auth-scene', 'cart', 'category', 'checkout', 'home', 'product', 'server-packs', 'store']
    .map((n) => `js/${n}.js`),
  'images/store/hero-city.svg', 'images/photos/CREDITS.txt',
  ...['clothing', 'default', 'free-assets', 'mlos-maps', 'scripts', 'server-packs', 'vehicles']
    .map((n) => `images/store/cat-${n}.svg`),
  ...['city-traffic', 'clothing', 'default', 'free-assets', 'hero-city', 'mlos-maps', 'police', 'scripts', 'server-packs', 'vehicles']
    .flatMap((n) => [`images/photos/${n}.jpg`, `images/photos/${n}-640.jpg`]),
];

/** Files the build generates itself (Workers static-assets control files). */
export const GENERATED_FILES = ['_headers', '_redirects'];

/** Defence in depth: never allowed, even if a rule above were widened by mistake. */
export const FORBIDDEN_EXTENSIONS = [
  '.php', '.phtml', '.phar', '.inc',
  '.sql', '.sqlite', '.sqlite3', '.db', '.dump', '.bak', '.backup', '.old', '.orig', '.swp',
  '.env', '.ini', '.conf', '.cfg', '.toml', '.yaml', '.yml', '.jsonc', '.lock',
  '.md', '.markdown', '.py', '.sh', '.ps1', '.bat', '.cmd',
  '.ts', '.mts', '.cts', '.mjs', '.cjs', '.map',
  '.pem', '.key', '.crt', '.p12', '.pfx',
  '.zip', '.rar', '.7z', '.tar', '.gz', '.tgz', '.bz2', '.xz',
  '.log',
];

/** Top-level directories that must never appear in the public output. */
export const FORBIDDEN_TOP_DIRS = [
  'api', 'core', 'migrations', 'docs', 'tools', 'uploads', 'worker', 'scripts', 'node_modules',
  'dist', 'test', 'tests', 'legacy', 'coverage',
];

/** Exact file names (any directory) that must never be published. */
export const FORBIDDEN_NAMES = [
  'database.sql', 'config.php', 'config.local.php', 'config.local.example.php', 'wrangler.jsonc',
  'wrangler.json', 'wrangler.toml', 'package.json', 'package-lock.json', 'tsconfig.json',
  'AGENTS.md', 'CLAUDE.md', 'README.md', 'CREDENTIALS', 'id_rsa',
];

/** Image folders that must stay out until their rights/provenance are documented. */
export const FORBIDDEN_PREFIXES = ['images/products/', 'images/articles/'];

/** Content markers that indicate a credential or private config leaked into a public file. */
export const SECRET_PATTERNS = [
  /\b(?:DB_PASS(?:WORD)?|SESSION_SECRET|TURNSTILE_SECRET_KEY|EMAIL_API_KEY|CLOUDFLARE_API_(?:TOKEN|KEY)|TEBEX_(?:PRIVATE_KEY|WEBHOOK_SECRET|PUBLIC_TOKEN)|(?:GOOGLE|DISCORD)_CLIENT_SECRET)\b["']?\s*[:=]\s*["']?[^\s"',;}{]{6,}/i,
  /\b(?:gh[pousr]_|github_pat_|AIza|AKIA)[\w-]{16,}/,
  /define\(\s*['"]DB_PASS['"]/,
  /\b(?:LEMONSQUEEZY|PADDLE|TEBEX|STRIPE|DISCORD|GOOGLE)_[A-Z_]*(?:SECRET|API_KEY|PRIVATE_KEY)\s*[=:]\s*['"]?[A-Za-z0-9_\-.]{12,}/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}/, // bcrypt hash
  /\bsk_live_[A-Za-z0-9]{10,}/,
  /\bwhsec_[A-Za-z0-9]{10,}/,
  /\bpdl_(?:live|sdbx)_apikey_[A-Za-z0-9]{10,}/,
];

/** Workers static assets limits (https://developers.cloudflare.com/workers/static-assets/). */
export const MAX_FILE_BYTES = 25 * 1024 * 1024;
export const MAX_FILE_COUNT = 20000; // Free plan per-version limit

/**
 * Is this repository-relative path (forward slashes) allowed by the allowlist?
 * @param {string} rel
 */
export function isAllowed(rel) {
  return PUBLIC_FILES.includes(rel);
}
