// Public asset policy: the single source of truth for what may be served from the static site.
// Used by build-assets.mjs (what to copy) and verify-assets.mjs (what is allowed to exist).
//
// Allowlist, not denylist: a file is published only if a rule below explicitly allows it.
// Excluded on purpose (see docs/project/ARCHITECTURE_REVIEW.md and SECURITY_AUDIT.md):
//   PHP sources, SQL dumps/migrations, config*, env files, docs, tools, uploads/, worker sources,
//   images/products/ (promotional media for products whose redistribution rights are unverified),
//   images/articles/ (only referenced from database content; returns with the Phase 3 content work).

/**
 * @typedef {{ dir: string, exts: string[], recursive: boolean }} DirRule
 * @typedef {{ files: string[] }} FileRule
 */

/** @type {Array<DirRule | FileRule>} */
export const ALLOW_RULES = [
  { dir: '', exts: ['.html'], recursive: false }, // top-level pages (incl. 404.html and redirect stubs)
  { files: ['favicon.svg', 'robots.txt'] },
  { dir: 'css', exts: ['.css'], recursive: true },
  { dir: 'js', exts: ['.js'], recursive: true },
  { dir: 'admin', exts: ['.html', '.css', '.js'], recursive: true },
  { dir: 'dashboard', exts: ['.html'], recursive: false },
  { dir: 'images/store', exts: ['.svg'], recursive: true }, // own SVG artwork
  { dir: 'images/photos', exts: ['.jpg', '.txt'], recursive: true }, // CC0 photos, see CREDITS.txt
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
  const slash = rel.lastIndexOf('/');
  const dir = slash === -1 ? '' : rel.slice(0, slash);
  const name = slash === -1 ? rel : rel.slice(slash + 1);
  const ext = name.includes('.') ? name.slice(name.lastIndexOf('.')).toLowerCase() : '';
  for (const rule of ALLOW_RULES) {
    if ('files' in rule) {
      if (rule.files.includes(rel)) return true;
      continue;
    }
    const inDir = rule.recursive
      ? rule.dir === '' || dir === rule.dir || dir.startsWith(rule.dir + '/')
      : dir === rule.dir;
    if (inDir && rule.exts.includes(ext)) return true;
  }
  return false;
}
