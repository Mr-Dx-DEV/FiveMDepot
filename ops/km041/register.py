import csv,json,sys,hashlib
from pathlib import Path
q=Path(sys.argv[1])
out=q/'delivery'
out.mkdir(exist_ok=True)
source=Path('../K10-lab-20261219/deliverables/Findings.csv')
with source.open(encoding='utf-8-sig',newline='') as f:original=list(csv.DictReader(f))
assert [r['ID'] for r in original]==[f'{n:02d}' for n in range(1,21)]
states={'E':'External evidence required','D':'Owner decision required','I':'Independent verification required','P':'Partially remediated','V':'Remediated and locally verified'}
notes="""E|Verified fail-closed DB bootstrap and sanitized seed hashes. No database binding in the six outputs.|containment.json|Inventory grants, every reuse, replicas and backup jobs. Retire old grants and sessions at issuer.
E|Confirmed the staged SQL has no user insert or password hash. Local operator credentials excluded from packages.|containment.json and inventory.json|Prove no import or disable shared identities and invalidate every surviving session and reset link.
E|No historical signing key carried into the build. Replacement schema starts disabled.|requirements.json|Map all deployments, rotate surviving signing trust together and invalidate prior sessions.
E|Separated browser restrictions from server credentials. No integration switched on.|requirements.json|Resolve Resend and Google separately, including domain, usage and billing records.
E|Preserved restricted sanitized replacements, frozen evidence and disabled build proposal.|baseline.json and ci.proposed.yml|Retire service reuses and obtain dated host, GitHub, installation, rule and exposure evidence.
I|Hashed source inputs, supplementary tools and two output trees. Prepared fresh offline packet.|identity.json and comparison.json|Obtain independently held approved digest and clean-runner repeat with separate reviewer.
P|Verified session grant consumption, workflow ACLs, CSRF, expiry, throttling, revocation and shutdown.|routes.json and tests.json|Durable transactional service, identity enrolment, audit retention and authorized staging matrix still required.
P|Replayed signed test identities, wrong-key and anonymous denial. Alternate URLs disabled in six configs.|routes.json and manifests|Require actual issuer, distinct audiences, policy, MFA, bypass and alternate origin evidence.
P|Isolated per-site projection, subject and tab. Tested revocation, consent, quota, deletion and offline behavior.|tests.json and routes.json|No hosted guide service. Require separate privacy, retention, budget and provider validation.
D|Reconciled owner and community decisions and both existing pins without adding rights claims.|inventory.json|Resolve devyn-backitems placement, version rights, notices, media approvals and policies.
E|Compared all 29 recorded IDs, currency and cents. No held links or IDs in public payloads.|inventory.json|Reconcile sanitized Creator inventory and per-item delivery, revocation, platform and pricing clearance.
P|Tested authenticated encryption, interrupted writes, workspace rows, restored media and access restrictions in disposable profiles.|profile.json and recovery.json|Independent key custody, offsite retention, approved objectives and actual recovery rehearsal outstanding.
V|Restored all seven aliases. Confirmed status, destinations, query discard, no loops and preview denial.|routes.json and verify-routes.mjs|Include regression in each clean release build. Owner cutover still separate.
P|Added bounded local decode, re-encoding and per-site content hashes. Verified invalid files, corruption and cross-site denial.|recovery.json and profile.json|Hosted quarantine, rights evidence, scanning and deletion schedule required before uploads.
P|Completed offline Windows install and hash inventory. Updated inactive workflow to require prior pins.|dependencies.json and ci.proposed.yml|Require independent cache origin, advisory review and protected ephemeral runner rehearsal.
D|Verified hosting publication denial and held order processing. No live contact channel activated.|tests.json and inventory.json|Approve accurate business identity, data-handling channels and separate hosting operating plan.
V|Reproduced exactly 1, 5 and 1 deferred-constraint diagnostics. Recovery assertions passed. No additional occurrences in full suite.|tests.json|Track emulator limitation. Treat positive-path or changed counts as a new blocker.
V|Asserted MIME and exact bytes. No binary decoding warning. SQLite warning remains visible with two successful local rehearsals.|tests.json and recovery.json|Retest pinned SQLite behavior on toolchain change. No hosted parity claim.
P|Recorded prerequisites, fixed fixture ordering, isolated login counters and reran control center and permission workflows.|tests.json and reproduction guide|Original request trace unavailable. Verify on separate clean Windows profile with same fixtures.
V|Verified defaults and held catalogue digest. Unchanged visual assets and no live provider bindings.|inventory.json and comparison.json|Maintain MP34B HOLD and repeat isolation checks on any change.""".splitlines()
rows=[]
for old,n in zip(original,notes,strict=True):
 state,action,proof,gate=n.split('|')
 rows.append(dict(old,Disposition=states[state],Work=action,Proof=proof,Remaining=gate))
with (out/'Findings.csv').open('x',encoding='utf-8-sig',newline='') as f:
 w=csv.DictWriter(f,fieldnames=rows[0]);w.writeheader();w.writerows(rows)
with (out/'Findings.csv').open(encoding='utf-8-sig',newline='') as f:
 assert [{k:r[k] for k in original[0]} for r in csv.DictReader(f)]==original
with (out/'findings.json').open('x',encoding='utf8') as f:json.dump(rows,f,ensure_ascii=False,indent=2)
print(len(rows),hashlib.sha256(source.read_bytes()).hexdigest())
