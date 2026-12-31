"""Run at repository root. Validate staged replacements only. No historical blob access."""
from pathlib import Path
import json,hashlib,re,sys
folder=Path('.wrangler/km03-local/containment-Ad57uQ')
records=json.loads((folder/'summary.json').read_bytes())['replacements']
assert set(records)=={'database.sql','config.php','core/catalog.php'}
def digest(content):return hashlib.sha256(content).hexdigest()
clean={}
for path,ref in records.items():
 data=(folder/path).read_bytes()
 assert digest(data)==ref['after']
 assert not re.search(rb"INSERT\s+(?:IGNORE\s+)?INTO\s+[\x60\"']?(?:users|orders|customers|payments)\b|\$2[aby]\$\d\d\$|define\(\s*['\"]DB_(?:USER|PASS)|[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}",data,re.I)
 if path=='config.php':
  for key in [b"!defined('DB_USER')",b"!defined('DB_PASS')",b"define('SITE_EMAIL', '')"]:assert key in data
 clean[path]=digest(data)
cfg=Path('ops/km041/requirements.json')
assert all(not row.get('enabled') for row in json.loads(cfg.read_bytes()).values() if isinstance(row,dict))
with open(sys.argv[1],'x') as f:json.dump(dict(sanitized=clean,template=digest(cfg.read_bytes()),issuerRetirementVerified=False),f,indent=2)
