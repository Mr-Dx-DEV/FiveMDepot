// Only this map is exposed to the local Worker. Never mount the project directory.
import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import { isAllowed, SECRET_PATTERNS, MAX_FILE_BYTES } from '../../scripts/asset-policy.mjs';
const paths = [
  'favicon.svg', 'css/store.css', 'css/design-system.css', 'css/standalone.css',
  'images/photos/hero-city.jpg',
  ...['hero-city','scripts','vehicles','mlos-maps','server-packs','clothing','free-assets'].map(n=>'images/photos/'+n+'-640.jpg'),
];
export function assets() {
  const map = new Map();
  for (const name of paths) {
    const custom = name==='css/standalone.css';
    if (!custom && !isAllowed(name)) throw Error('Unapproved asset '+name);
    const bytes = readFileSync(new URL(custom ? '../standalone.css' : '../../'+name,import.meta.url));
    const type = name.endsWith('.jpg') ? 'image/jpeg' : name.endsWith('.svg') ? 'image/svg+xml' : 'text/css';
    if (bytes.length>MAX_FILE_BYTES || SECRET_PATTERNS.some(r=>r.test(bytes.toString('latin1')))) throw Error('Asset rejected '+name);
    map.set('/'+name,{bytes,type});
  }
  return map;
}
