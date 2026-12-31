// Commerce screens of the staff page, owner only. Served only where the staff page route supplies this file.
// The server decides everything: each write needs a passkey confirmation of exactly that action and target.
(function () {
  'use strict';
  const TABS = [['orders', 'Orders'], ['cases', 'Cases'], ['refunds', 'Refund requests'], ['issues', 'Issues'],
    ['products', 'Products'], ['packages', 'Tebex packages'], ['access', 'Customer access'], ['store', 'Store status']];
  const STATES = {
    paid: 'Paid', review: 'In review', on_hold: 'On hold', disputed: 'In dispute', refunded: 'Refunded by Tebex', charged_back: 'Charged back', declined: 'Declined'
  };
  const reason = '<label>Reason, kept in the audit log<input name="reason" required minlength="10" maxlength="1000"></label>';

  /** `prove(intent)` runs the passkey ceremony, `security()` returns to the security screen. */
  window.staffCommerce = ({ $, esc, date, api, show, ask, action }, prove, security) => {
    const text = value => esc(value ?? '–');
    const options = (list, now) => list.map(([value, label]) => '<option value="' + esc(value) + '"' + (value === now ? ' selected' : '') + '>' + esc(label) + '</option>').join('');
    const nav = (current = '') => '<nav aria-label="Staff">' + [['security', 'Security'], ...TABS].map(([id, label]) =>
      '<button type="button" id="tab-' + id + '"' + (id === current ? ' aria-current="page"' : '') + '>' + label + '</button>').join('') + '</nav>';
    const state = value => text(STATES[value] || value);
    /** A change that is saved here while the decision register has not confirmed it yet. */
    const recorded = (note, r) => note + (r?.recorded === false ? '. The decision register has not confirmed it yet. It is checked every hour' : '');
    const fact = (label, value) => '<li>' + label + ': ' + text(value) + '</li>';

    function bind() {
      action('#tab-security', security);
      for (const [id] of TABS) action('#tab-' + id, () => open(id));
    }
    function page(id, title, html, note = '') {
      show(title, nav(id) + html, note);
      bind();
    }
    function explain(e) {
      $('#error').textContent = e.type === 'cancelled' ? 'The passkey request was cancelled. Nothing was changed.' :
        (Object.values(e.fields || {})[0] || e.message || 'Result unknown. Reload this screen before trying again.');
      $('#error').focus();
    }
    const tabOf = id => id.split('.')[0];
    async function open(id, ...args) {
      try {
        await screens[id](...args);
      } catch (e) {
        if (e.code === 401 || e.code === 419) throw e;
        page(tabOf(id), TABS.find(([tab]) => tab === tabOf(id))[1], '<p>This screen is not available.</p>');
        explain(e);
      }
    }
    /** Question, passkey, change, then a fresh screen. A refusal leaves the form as it is. */
    async function write({ question, intent, path, body, method = 'POST', then }) {
      if (!await ask(question)) return;
      try {
        const proof = await prove(intent);
        if (!proof.confirmed) throw new Error();
        await then(await api(path, body, method));
      } catch (e) {
        if (e.code === 401 || e.code === 419) throw e;
        explain(e);
      }
    }
    const why = form => form.elements.reason.value.trim();
    const done = (id, note, ...args) => async result => {
      await open(id, ...args);
      $('#status').textContent = recorded(note, result);
    };

    const screens = {
      async orders(status = '', q = '') {
        const rows = await api('admin/orders?status=' + encodeURIComponent(status) + '&q=' + encodeURIComponent(q));
        page('orders', 'Orders', '<form id="find"><label>Status<select name="status">' +
          options([['', 'All'], ...['on_hold', 'review', 'paid', 'disputed', 'refunded', 'charged_back', 'declined'].map(s => [s, STATES[s]])]) +
          '</select></label><label>Transaction or customer ID<input name="q" maxlength="100" value="' + esc(q) + '"></label><button type="submit">Show orders</button></form>' +
          (rows.map((r, i) => '<article><h2>' + text(r.total) + ' · ' + state(r.status) + '</h2><p>' + text(r.transactionId) + ' · ' + date(r.createdAt) +
            '</p><button id="order' + i + '">Open order</button></article>').join('') || '<p>No orders found.</p>') +
          '<h2>Read a payment from Tebex</h2><form id="reconcile"><label>Transaction ID<input name="transaction" required pattern="[A-Za-z0-9_\\-]{1,100}"></label>' +
          reason + '<button type="submit">Read payment</button></form>');
        $('[name=status]').value = status;
        action('#find', form => open('orders', form.elements.status.value, form.elements.q.value.trim()));
        rows.forEach((r, i) => action('#order' + i, () => open('orders.one', r.id)));
        action('#reconcile', form => {
          const transactionId = form.elements.transaction.value.trim();
          return write({ question: 'Read payment ' + transactionId + ' from Tebex and apply its state?', intent: { action: 'order.reconcile', target: transactionId },
            path: 'admin/orders/reconcile', body: { transactionId, reason: why(form) },
            then: async ({ result }) => done('orders', 'Tebex answer: ' + result.replaceAll('_', ' '), '', transactionId)() });
        });
      },

      async 'orders.one'(id) {
        const o = await api('admin/orders/' + encodeURIComponent(id));
        const accept = o.status === 'review' && !o.held && o.disputeOpen === false && o.userId && o.lines.length && o.lines.every(l => l.productId);
        const ended = ['refunded', 'charged_back', 'declined'].includes(o.status);
        const live = o.entitlements.filter(e => e.status !== 'revoked');
        page('orders', 'Order', '<ul>' + '<li>Status: ' + state(o.shown) + '</li>' + fact('Total', o.total) + fact('Tax', o.tax) + fact('Transaction', o.transactionId) +
          fact('Customer', o.userId) + fact('Last change', o.lastOp) + '</ul><h2>Products</h2><ul>' +
          o.lines.map(l => '<li>' + text(l.title) + ' · ' + text(l.paid) + (l.productId ? '' : ' · not linked to a product') + '</li>').join('') + '</ul>' +
          (o.issues.length ? '<h2>Issues</h2><ul>' + o.issues.map(i => '<li>' + text(i.kind) + ' · ' + text(i.status) + ' · ' + text(i.note) + '</li>').join('') + '</ul>' : '') +
          (o.cases.length ? '<h2>Cases</h2>' + o.cases.map((k, i) => '<p>' + text(k.reference) + ' · ' + text(k.outcome || k.status) +
            '</p><button id="case' + i + '">Open case ' + text(k.reference) + '</button>').join('') : '') +
          '<h2>Access</h2>' + (o.entitlements.map(e => '<p>' + text(e.productId) + ' · ' + text(e.status) + '</p>').join('') || '<p>None</p>') +
          (accept ? '<h2>Accept this order</h2><p>Gives the customer access. It moves no money.</p><form id="status-form">' + reason + '<button type="submit">Accept and give access</button></form>' : '') +
          (o.held || ended ? '' : '<h2>Pause access</h2><p>Stops access now and opens a case. This is not a refund. Refunds are made in Tebex, and only Tebex ends an order.</p><form id="pause">' +
            reason + '<button type="submit">Pause access</button></form>') +
          (live.length ? '<h2>Remove access only</h2><form id="revoke"><label>Access<select name="access">' + options(live.map(e => [e.id, e.productId])) +
            '</select></label>' + reason + '<button type="submit">Remove access</button></form>' : ''));
        o.cases.forEach((k, i) => action('#case' + i, () => open('cases.one', k.id)));
        action('#status-form', form => write({ question: 'Accept order ' + o.transactionId + ' and give access?', intent: { action: 'order.status', target: id + ':paid' },
          path: 'admin/orders/' + id + '/status', method: 'PATCH', body: { status: 'paid', reason: why(form), evidence: o.evidence }, then: done('orders.one', 'Order accepted', id) }));
        action('#pause', form => write({ question: 'Pause access for order ' + o.transactionId + '?', intent: { action: 'order.pause', target: id },
          path: 'admin/orders/' + id + '/pause', body: { reason: why(form) }, then: done('orders.one', 'Access paused', id) }));
        action('#revoke', form => {
          const access = form.elements.access.value;
          return write({ question: 'Remove this access?', intent: { action: 'entitlement.revoke', target: access },
            path: 'admin/entitlements/' + access, method: 'DELETE', body: { reason: why(form) }, then: done('orders.one', 'Access removed', id) });
        });
      },

      async cases(status = 'open') {
        const rows = await api('admin/cases?status=' + encodeURIComponent(status));
        page('cases', 'Cases', '<form id="which"><label>Show<select name="status">' + options([['open', 'Open cases'], ['settled', 'Settled cases']], status) +
          '</select></label><button type="submit">Show cases</button></form>' + (rows.map((r, i) => '<article><h2>' + text(r.reference) + (r.overdue ? ' · answer overdue' : '') + '</h2><p>' +
            text((r.reasons || '').replaceAll('_', ' ')) + (r.claimed ? ' · reported by a customer' : '') + '</p><p>' + (r.outcome ? 'Settled: ' + text(r.outcome) : text(r.nextAction) + ' · answer by ' + date(r.respondBy) + ', settle by ' + date(r.resolveBy)) +
            '</p><button id="case' + i + '">Open case</button></article>').join('') || '<p>No cases.</p>'));
        action('#which', form => open('cases', form.elements.status.value));
        rows.forEach((r, i) => action('#case' + i, () => open('cases.one', r.id)));
      },

      async 'cases.one'(id) {
        const k = await api('admin/cases/' + encodeURIComponent(id));
        const path = 'admin/cases/' + k.id;
        const row = (at, ...parts) => '<li>' + date(at) + ' · ' + parts.filter(Boolean).map(text).join(' · ') + '</li>';
        const claimants = [...new Map(k.claims.map(m => [m.userId, m])).values()];
        page('cases', 'Case ' + k.reference, '<ul>' + fact('Status', k.outcome || k.status) + fact('Transaction', k.transactionId) + fact('Account', k.userId) +
          (k.status === 'open' ? fact('Next step', k.nextAction) + '<li>Answer by: ' + date(k.respondBy) + '</li><li>Settle by: ' + date(k.resolveBy) + '</li>' : fact('Decision', k.resolution)) + '</ul>' +
          (k.order ? '<p>Order: ' + state(k.order.shown) + '</p><button id="order">Open order</button>' : '<p>There is no order for this payment here.</p>') +
          '<h2>Findings</h2><ul>' + k.items.map(i => row(i.createdAt, i.code.replaceAll('_', ' '), i.detail, i.source)).join('') + '</ul>' +
          '<h2>What Tebex reported</h2>' + (k.evidence.length ? '<ul>' + k.evidence.map(e => row(e.occurredAt || e.createdAt, e.type.replaceAll('.', ' '), e.paid)).join('') + '</ul>' : '<p>Nothing.</p>') +
          (claimants.length ? '<h2>Reports by customers</h2><p>A report is no proof. A transaction ID or an email address can be copied.</p><ul>' + claimants.map(m => row(m.createdAt, m.userId, m.statement)).join('') + '</ul>' : '') +
          (k.related.length ? '<h2>Other cases of this payment</h2>' + k.related.map((r, i) => '<p>' + text(r.reference) + ' · ' + text(r.status) + '</p><button id="related' + i + '">Open case ' + text(r.reference) + '</button>').join('') : '') +
          '<h2>History</h2><ul>' + k.events.map(e => row(e.createdAt, e.kind.replaceAll('_', ' '), e.note)).join('') + '</ul>' +
          (k.status !== 'open' ? '' :
            (claimants.length ? '<h2>Give the order its buyer</h2><p>Works only when the decision register and Tebex both name this checkout of this account.</p><form id="link"><label>Account<select name="user">' +
              options(claimants.map(m => [m.userId, m.userId])) + '</select></label>' + reason + '<button type="submit">Set buyer</button></form>' : '') +
            '<h2>Settle</h2><p>Released lifts this hold and is refused without proof. Closed keeps the order without access. Tell the customer the next step in Tebex. Neither is a refund.</p><form id="settle"><label>Outcome<select name="outcome">' +
            options([['released', 'Released, the records agree'], ['closed', 'Closed, no access']]) + '</select></label>' + reason + '<button type="submit">Settle case</button></form>'));
        action('#order', () => open('orders.one', k.order.id));
        k.related.forEach((r, i) => action('#related' + i, () => open('cases.one', r.id)));
        action('#link', form => {
          const userId = form.elements.user.value;
          return write({ question: 'Set account ' + userId + ' as the buyer?', intent: { action: 'case.link', target: k.id + ':' + userId },
            path: path + '/link', body: { userId, evidence: k.version, reason: why(form) }, then: done('cases.one', 'Buyer saved', id) });
        });
        action('#settle', form => {
          const outcome = form.elements.outcome.value;
          return write({ question: 'Settle case ' + k.reference + ' as ' + outcome + '?', intent: { action: 'case.settle', target: k.id + ':' + outcome },
            path: path + '/settle', body: { outcome, evidence: k.version, reason: why(form) }, then: done('cases.one', 'Case settled', id) });
        });
      },

      // Works while the store is closed. The other screens do not.
      async store() {
        const s = await api('admin/recovery');
        const r = s.run;
        // Cannot be read while the store is closed. The recovery check covers the copies then.
        const copies = s.open ? await api('admin/register') : null;
        page('store', 'Store status', '<p>' + (s.open ? 'The store is open.' : 'The store is closed: no checkout, no access, no decisions.') + '</p><ul>' + fact('Data epoch', s.epoch) + fact('Open cases', s.openCases) +
          (copies ? fact('Decision register', copies.lastSeq + ' entries, two copies reach ' + copies.copiedSeq) : '') + '</ul>' +
          (copies?.copyDue ? '<p><strong>Make two new copies of the decision register.</strong> The last ones are too old.</p>' : '') +
          (s.open ? '' : '<h2>Opening</h2><p>' + text(s.problem || 'Everything needed is recorded.') + '</p>' + (r ? '<ul>' + fact('Comparison', r.state) + '<li>Records compared up to: ' + date(r.cutoff) + '</li>' +
            fact('Reasons to stay closed', r.blockers) + fact('Differences, each in a case', r.findings) + fact('Repeated by', r.secondBy) + fact('Value of the result', r.fingerprint) + '</ul>' : '') +
            (r && !s.problem ? '<p>Orders with an open case stay without access after opening.</p><form id="open-store">' + reason + '<button type="submit">Open the store</button></form>' : '')));
        action('#open-store', form => write({ question: 'Open the store for everybody?', intent: { action: 'recovery.open', target: r.id + ':' + r.fingerprint },
          path: 'admin/recovery/open', body: { runId: r.id, reason: why(form) }, then: done('store', 'The store is open') }));
      },

      async refunds() {
        const rows = await api('admin/refund-requests?status=pending');
        page('refunds', 'Refund requests', '<p>Approving only records the decision. The customer reads that Tebex has not confirmed it yet. Make the refund in Tebex. Its event then removes the access.</p>' +
          (rows.map((r, i) => '<article><h2>' + text(r.total) + ' · order ' + state(r.orderStatus) + '</h2><p>' + text(r.transactionId) + ' · ' + date(r.createdAt) +
            '</p><p>' + text(r.reason) + '</p><form id="decide' + i + '"><label>Decision<select name="decision">' +
            options([['approved', 'Approve'], ['denied', 'Deny']]) + '</select></label>' + reason + '<button type="submit">Save decision</button></form></article>').join('') ||
            '<p>No open requests.</p>'));
        rows.forEach((r, i) => action('#decide' + i, form => {
          const decision = form.elements.decision.value;
          return write({ question: 'Record ' + decision + ' for ' + r.transactionId + '?', intent: { action: 'refund.decide', target: r.id + ':' + decision },
            path: 'admin/refund-requests/' + r.id + '/decide', method: 'PATCH', body: { decision, reason: why(form) }, then: done('refunds', 'Decision saved') });
        }));
      },

      async issues() {
        const rows = await api('admin/issues');
        page('issues', 'Issues', rows.map((r, i) => '<article><h2>' + text(r.kind.replaceAll('_', ' ')) + '</h2><p>' + date(r.createdAt) + ' · ' + text(r.transactionId) +
          '</p><p>' + text(r.note) + '</p>' + (r.orderId ? '<button id="see' + i + '">Open order</button>' : '') +
          '<form id="resolve' + i + '">' + reason + '<button type="submit">Mark as resolved</button></form></article>').join('') || '<p>No open issues.</p>');
        rows.forEach((r, i) => {
          action('#see' + i, () => open('orders.one', r.orderId));
          action('#resolve' + i, form => write({ question: 'Mark this issue as resolved?', intent: { action: 'issue.resolve', target: r.id },
            path: 'admin/issues/' + r.id + '/resolve', body: { reason: why(form) }, then: done('issues', 'Issue resolved') }));
        });
      },

      async products() {
        const rows = await api('admin/products');
        page('products', 'Products', rows.map((r, i) => '<article><h2>' + text(r.title) + '</h2><p>' + text(r.status) + ' · rights ' + text(r.rightsStatus) + ' · ' +
          (r.packageId ? 'sold as ' + text(r.packageName) + ', ' + text(r.price) + (r.packageActive ? '' : ', package inactive') : 'not on sale') +
          '</p><button id="product' + i + '">Open product</button></article>').join('') || '<p>No products.</p>');
        rows.forEach((r, i) => action('#product' + i, () => open('products.one', r.id)));
      },

      async 'products.one'(id) {
        const [rows, packages] = [await api('admin/products'), await api('admin/packages')];
        const p = rows.find(r => r.id === id);
        if (!p) return open('products');
        const free = packages.filter(k => k.packageId === p.packageId || (k.active && !k.productId));
        const path = 'admin/products/' + encodeURIComponent(id);
        page('products', p.title, '<ul>' + fact('Status', p.status) + fact('Rights', p.rightsStatus) + fact('Basis', p.basis) + fact('Reference', p.reference) +
          fact('Delivery', p.delivery) + fact('Tebex package', p.packageId && p.packageName + ' (' + p.packageId + ')') + fact('Price', p.price) + fact('File', p.fileVersion && p.fileName + ' ' + p.fileVersion) + '</ul>' +
          (p.rightsStatus === 'synthetic' ? '<p>A synthetic product can never be put on sale.</p>' :
            '<h2>Rights</h2><form id="rights"><label>Basis<select name="basis">' + options([['own_work', 'Own work'], ['commissioned', 'Commissioned'], ['licensed', 'Licensed']], p.basis) +
            '</select></label><label>Delivery<select name="delivery">' + options([['tebex', 'By Tebex'], ['site_file', 'File from this site']], p.delivery) +
            '</select></label><label>Licence or contract reference<input name="reference" required minlength="5" maxlength="500" value="' + esc(p.reference || '') + '"></label><button type="submit">Record rights</button></form>' +
            '<h2>Sale</h2><form id="map"><label>Tebex package<select name="package">' + options([['', 'Not on sale'], ...free.map(k => [k.packageId, k.name + ' · ' + k.price])], p.packageId || '') +
            '</select></label>' + reason + '<button type="submit">Save package</button></form>' +
            '<h2>Store page</h2><form id="show">' + reason + '<button type="submit">' + (p.status === 'published' ? 'Hide from the store' : 'Show in the store') + '</button></form>') +
          (p.delivery === 'site_file' ? '<h2>File</h2><form id="file"><label>Version<input name="version" required maxlength="50"></label>' +
            '<label>File name<input name="name" required maxlength="120"></label><label>Object key in private storage<input name="key" required maxlength="300"></label>' +
            '<label>SHA-256<input name="sha" required pattern="[0-9a-f]{64}"></label>' + reason + '<button type="submit">Publish file</button></form>' : '') +
          (p.fileId ? '<form id="withdraw">' + reason + '<button type="submit">Withdraw file</button></form>' : ''));
        const again = note => done('products.one', note, id);
        action('#rights', form => {
          const f = form.elements, body = { basis: f.basis.value, reference: f.reference.value.trim(), delivery: f.delivery.value };
          return write({ question: 'Record that you hold the rights to ' + p.title + '?', intent: { action: 'rights.verify', target: id + ':' + body.basis + ':' + body.delivery },
            path: path + '/rights', method: 'PUT', body, then: again('Rights recorded') });
        });
        action('#map', form => {
          const packageId = form.elements.package.value || null;
          return write({ question: packageId ? 'Sell ' + p.title + ' as package ' + packageId + '?' : 'Take ' + p.title + ' off sale?',
            intent: { action: 'package.map', target: id + ':' + (packageId || '') }, path: path + '/package', method: 'PUT',
            body: { packageId, reason: why(form) }, then: again('Package saved') });
        });
        action('#show', form => {
          const status = p.status === 'published' ? 'draft' : 'published';
          return write({ question: (status === 'draft' ? 'Hide ' : 'Show ') + p.title + (status === 'draft' ? ' from' : ' in') + ' the store?',
            intent: { action: 'product.status', target: id + ':' + status }, path: path + '/status', method: 'PUT', body: { status, reason: why(form) },
            then: again(status === 'draft' ? 'Product hidden' : 'Product published') });
        });
        action('#file', form => {
          const f = form.elements, body = { version: f.version.value.trim(), fileName: f.name.value.trim(), objectKey: f.key.value.trim(), sha256: f.sha.value.trim(), reason: why(form) };
          return write({ question: 'Offer version ' + body.version + ' to every customer who owns ' + p.title + '?', intent: { action: 'file.publish', target: id + ':' + body.sha256 },
            path: path + '/files', body, then: again('File published') });
        });
        action('#withdraw', form => write({ question: 'Withdraw this file? Open download links stop working.', intent: { action: 'file.withdraw', target: p.fileId },
          path: 'admin/files/' + p.fileId, method: 'DELETE', body: { reason: why(form) }, then: again('File withdrawn') }));
      },

      async packages() {
        const rows = await api('admin/packages');
        page('packages', 'Tebex packages', '<button id="sync">Copy packages from Tebex now</button>' +
          (rows.map(r => '<article><h2>' + text(r.name) + '</h2><p>' + text(r.packageId) + ' · ' + text(r.price) + ' · ' + (r.active ? 'active' : 'inactive') +
            ' · copied ' + date(r.syncedAt) + (r.productId ? ' · in use' : '') + '</p></article>').join('') || '<p>No packages copied yet.</p>'));
        action('#sync', () => write({ question: 'Copy the package list from Tebex? Prices on this site follow it.', intent: { action: 'package.sync', target: 'all' },
          path: 'admin/packages/sync', body: {}, then: r => done('packages', r.active + ' active packages copied')() }));
      },

      async access(userId = '') {
        const rows = userId ? await api('admin/entitlements/' + encodeURIComponent(userId)) : [];
        page('access', 'Customer access', '<form id="who"><label>Customer ID<input name="user" required minlength="36" maxlength="36" value="' + esc(userId) +
          '"></label><button type="submit">Show access</button></form>' + (!userId ? '' :
          (rows.map((r, i) => '<article><h2>' + text(r.product_name) + '</h2><p>' + text(r.status) + ' · ' + text(r.source.replaceAll('_', ' ')) + ' · ' + date(r.granted_at) + '</p>' +
            (r.status === 'revoked' ? '' : '<form id="remove' + i + '">' + reason + '<button type="submit">Remove access</button></form>') + '</article>').join('') || '<p>No products.</p>') +
          '<p>Only a purchase confirmed by Tebex gives access.</p>'));
        action('#who', form => open('access', form.elements.user.value.trim()));
        rows.forEach((r, i) => action('#remove' + i, form => write({ question: 'Remove access to ' + r.product_name + '?', intent: { action: 'entitlement.revoke', target: r.id },
          path: 'admin/entitlements/' + r.id, method: 'DELETE', body: { reason: why(form) }, then: done('access', 'Access removed', userId) })));
      }
    };
    return { nav, bind };
  };
})();
