# Development D1 evidence

13 December 2026 · **READY** · Restricted preview infrastructure only

| Property | Confirmed |
|---|---|
| Name | `fivemdepot-dev` |
| Database UUID | `142c2bc5-b4ed-4b07-b231-cfccac50188b` |
| Location | APAC requested, creation confirmed APAC, seed import served in APAC |
| Binding | `env.preview.d1_databases[0]` → `DB`, migrations under `worker/migrations` |
| Final database detail | 188,416 bytes after import |
| Production | No remote production DB created or queried. Production and PR previews remain unbound. |

The account initially contained zero databases. Project-local Wrangler created the approved DB with `npx --no-install wrangler d1 create fivemdepot-dev --location apac --no-update-config`. No automatic config edit occurred. The API name and UUID were rechecked against the resolved preview binding before each write operation. Cloudflare's D1 metadata field `version: production` identifies the current [storage subsystem](https://developers.cloudflare.com/d1/reference/time-travel/). The database identity and binding establish the environment.

## Migration record

The fresh database had zero application tables. Only the following files were present and unchanged from the reviewed commit. Wrangler applied them with `d1 migrations apply fivemdepot-dev --remote --env preview`.

| Order | File | Result |
|---|---|---|
| 1 | `0001_platform.sql` | Applied. Settings, activity log and webhook ledger. |
| 2 | `0002_platform_integrity.sql` | Applied. Constrained table rebuild with copy-before-replacement, on the empty platform schema. |
| 3 | `0003_catalogue.sql` | Applied. Catalogue tables, links, indexes, status, price and rights checks. |

Remote ledger matched all three in order. Wrangler reported no pending migrations. Foreign-key checks returned no violations before or after import. No database was reset, replaced or deleted.

## Preview-only data

[Reviewed seed](../../worker/preview/catalogue.synthetic.sql) is separate from the local seed and migrations. SHA-256 of the imported bytes was `9ce1c341760cc1f2d6098bb023635fbd9c680be2329c6409fedd89b3114accd1`. The narrow Git ignore exception covers only that file. No changes to the public asset allowlist.

Nine insert statements with key-specific conflict handling. No update, delete, media URL, account, payment, credential or historical data. Local replay in an isolated development DB produced identical records. A local negative insert confirmed that publishing an unverified product fails. No negative writes ran remotely.

All target tables were empty before import. One remote `d1 execute fivemdepot-dev --remote --env preview --file worker/preview/catalogue.synthetic.sql --yes` completed nine queries in 3.49 ms. Wrangler reported 102 rows read and 298 written, including index effects. These figures cover the import only.

| Remote check | Result |
|---|---|
| Products | 28 total, 25 published synthetic, 2 drafts including an unverified control, 1 archived |
| Public sample | 2 featured, 1 free, 1 server pack |
| Taxonomy | 5 categories, 3 tag groups, 6 tags, 4 category links and 32 product links |
| Private/platform tables | Settings, activity log and webhook ledger all empty |
| Publication | Gate present in remote schema, zero violations, zero unexpected published rows |
| Production predicate on development data | Zero eligible products |

All preview IDs use `fx-pv-`. Production queries require verified rights and exclude `fx-` fixture products and categories. The binding is isolated as an independent protection. Never import the sample into production. Treat the pseudo-random database identifier as configuration, never as authorization. Further remote data actions require new approval.
