// Commerce pages of the account area. Served only where the account page route supplies this file.
(function () {
  'use strict';
  const uuid = /^[0-9a-f-]{36}$/;
  const labels = {
    paid: 'Paid', review: 'Being checked', on_hold: 'On hold, we are checking this order', refunded: 'Refunded', disputed: 'In dispute, access paused',
    charged_back: 'Charged back', declined: 'Declined'
  };
  const esc = value => String(value).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  // Our decision is not the refund. Only Tebex pays money back.
  const refund = {
    pending: 'sent, a person will review it', approved: 'approved by us, not yet confirmed by Tebex', denied: 'declined'
  };
  /** Status, and the amount unless it is still being checked. */
  const summary = o => esc(labels[o.status] || 'Being checked') + (o.total == null ? '' : ' · ' + esc(o.total));
  const held = o => o.caseReference ? '<p>Case ' + esc(o.caseReference) + '. You keep your rights to this order and its refund while we check it.</p>' : '';
  const closed = e => {
    if (e.code !== 503) throw e;
    return '<p>Purchases are not available right now.</p>';
  };

  const delivery = r => {
    if (r.download) return '<button id="get-' + esc(r.id) + '" data-download="' + esc(r.productSlug) + '">Download version ' + esc(r.download.version) + '</button>';
    return '<p>' + (r.delivery === 'site_file' ? 'The download is not available yet.' :
      'Delivered by Tebex to the account you signed in with at checkout.') + '</p>' +
      '<button id="open-' + esc(r.id) + '" data-product="' + esc(r.productSlug) + '">Check access</button>';
  };

  async function library({ api, date }) {
    let rows;
    try { rows = await api('account/entitlements'); } catch (e) { return closed(e); }
    return rows.map(r => '<article><h2>' + esc(r.productName) + '</h2><p>Added ' + date(r.grantedAt) + '</p>' + delivery(r) + '</article>').join('') ||
      '<p>No products yet.</p><a href="/store">Browse the store</a>';
  }

  async function orders({ api, date }) {
    let rows, cases;
    try { [rows, cases] = [await api('account/orders'), await api('account/cases')]; } catch (e) { return closed(e); }
    return (rows.map(r => '<article><h2>' + summary(r) + '</h2><p>' + date(r.createdAt) +
      '</p>' + held(r) + '<button id="order-' + esc(r.id) + '" data-order="' + esc(r.id) + '">Details</button></article>').join('') || '<p>No orders yet.</p>') +
      (cases.length ? '<h2>Your cases</h2>' + cases.map(k => '<article><h3>' + esc(k.reference) + ' · ' + (k.status === 'open' ? 'Open' : 'Settled') + '</h3><p>' +
        (k.transactionId ? 'Transaction ' + esc(k.transactionId) + ' · ' : '') + (k.status === 'open' ? 'We answer by ' + date(k.respondBy) + ' and settle it by ' + date(k.resolveBy) +
        '. Your case never runs out.' : 'Settled on ' + date(k.settledAt) + (k.orderId ? '. The order above shows the result.' :
          '. We could not prove that this payment belongs to this account. Contact support with your reference or ask Tebex to check your receipt and refund options. You can report it again with more details.')) + '</p></article>').join('') : '') +
      '<h2>Is a purchase missing?</h2><p>Tell us the transaction ID of your Tebex receipt. A person compares it with the records of the payment.</p>' +
      '<form id="claim"><label>Transaction ID<input name="transaction" required maxlength="100" pattern="[A-Za-z0-9_\\-]{1,100}" autocomplete="off"></label>' +
      '<label>What did you buy, and when?<input name="statement" required minlength="10" maxlength="1000"></label><button type="submit">Report a missing purchase</button></form>';
  }

  function bind(client, back) {
    const { $, api, action, show } = client;
    for (const button of document.querySelectorAll('[data-product]')) action('#' + button.id, async () => {
      const access = await api('account/products/' + encodeURIComponent(button.dataset.product) + '/access');
      $('#status').textContent = access.productName + ': access confirmed.';
    });
    for (const button of document.querySelectorAll('[data-download]')) action('#' + button.id, async () => {
      const file = await api('account/products/' + encodeURIComponent(button.dataset.download) + '/download', {});
      $('#status').textContent = 'Your download of ' + file.fileName + ' is starting.';
      location.assign(file.url);
    });
    action('#claim', async form => {
      const k = await api('account/cases', { transactionId: form.elements.transaction.value.trim(), statement: form.elements.statement.value.trim() });
      await back();
      $('#status').textContent = 'Case ' + k.reference + ' is open.' + (k.signInAgain ? ' Sign out, sign in again and repeat the report, so we can match the order to you.' : '');
    });
    for (const button of document.querySelectorAll('[data-order]')) action('#' + button.id, async () => {
      const o = await api('account/orders/' + encodeURIComponent(button.dataset.order));
      show('Order', '<p>' + summary(o) + '</p>' + held(o) + '<ul>' +
        o.lines.map(l => '<li>' + esc(l.title) + (l.paid == null ? '' : ' · ' + esc(l.paid)) + '</li>').join('') + '</ul>' +
        (o.refundStatus ? '<p>Refund request: ' + esc(refund[o.refundStatus] || 'being checked') + '</p>' : '') +
        (o.canRefund ? '<form><label>Why do you want a refund?<input name="reason" required minlength="10" maxlength="1000"></label>' +
          '<button type="submit">Request refund</button></form><p>The request is reviewed by a person. Any refund is made by Tebex.</p>' : '') +
        '<button id="back">All orders</button>');
      action('#back', back);
      action('form', async form => {
        await api('account/orders/' + encodeURIComponent(o.id) + '/refund', { reason: form.elements.reason.value.trim() });
        await back();
        $('#status').textContent = 'Refund request sent';
      });
    });
  }

  // The shop keeps its cart in this browser (js/store.js). Only the product names are used here.
  const CART = 'fivemdepot-cart';
  const saved = () => {
    try { return JSON.parse(localStorage.getItem(CART)).filter(i => typeof i?.slug === 'string'); } catch { return []; }
  };
  const quote = (api, slugs) => api('store/quote?items=' + slugs.map(encodeURIComponent).join(','));
  async function forgetOwned(api) {
    const cart = saved().slice(0, 10);
    if (!cart.length) return;
    const owned = new Set((await quote(api, cart.map(i => i.slug))).items.filter(i => i.owned).map(i => i.slug));
    localStorage.setItem(CART, JSON.stringify(saved().filter(i => !owned.has(i.slug))));
  }

  // The return page is never proof of payment. It only shows what the server has confirmed.
  async function settle({ api, show }, ref, back) {
    const links = '<p><a href="/account/orders">Your orders</a></p>';
    const restart = '<p><a href="/account/checkout">Return to checkout</a></p><p><a href="/store">Back to the store</a></p>';
    for (let i = 0; i < 20; i++) {
      const { order, expired } = await api('store/checkout/status/' + encodeURIComponent(ref));
      if (order?.status === 'paid') {
        show('Payment confirmed', '<p>Your product is in your library.</p><p><a href="/account/library">My products</a></p>' + links);
        return forgetOwned(api).catch(() => {});
      }
      // After a declined attempt the buyer can pay again on the same page, so keep waiting for that payment.
      if (order && !(order.status === 'declined' && back === 'complete')) return show('Order received', '<p>' + (labels[order.status] || 'Being checked') + '</p>' + links);
      if (back === 'cancel') return show('Checkout cancelled', '<p>No payment is recorded for this checkout.</p>' + restart);
      if (expired && back !== 'complete') return show('Checkout expired', '<p>No payment is recorded for this checkout.</p>' + restart);
      if (i === 0) show('Waiting for confirmation', '<p>This can take a moment. You can close this page. A confirmed payment appears in your orders.</p>' + links);
      await new Promise(resolve => setTimeout(resolve, 1500));
    }
  }

  const reasons = {
    legal_unpublished: 'Purchases are not open yet. The terms, the refund policy and the contact page are not published.',
    already_owned: 'You already own one of these products. Remove it from your cart.',
    409: 'The price or the products changed. Start the checkout again.',
    404: 'This checkout was not found. Start again.',
    429: 'Too many checkouts. Please wait and try again.',
    503: 'Payment is not available right now. Nothing was charged. Try again later.'
  };
  /** One step towards payment: the sign-in at Tebex, or its payment page. Refusals are explained here. */
  async function step({ api, show, action }, path, body) {
    let next;
    try {
      next = await api(path, body);
    } catch (e) {
      if (e.code === 401 || e.code === 419) throw e;
      return show('Checkout stopped', '<p role="alert">' + (reasons[e.type] || reasons[e.code] || 'The result is unknown. Nothing is bought until you pay at Tebex.') +
        '</p><p><a href="/account/checkout">Start the checkout again</a></p><p><a href="/cart.html">Your cart</a></p>');
    }
    const leave = url => {
      const target = new URL(url);
      if (target.protocol !== 'https:' && target.origin !== location.origin) throw new Error();
      location.assign(target.href);
    };
    if (next.checkoutUrl) return leave(next.checkoutUrl);
    show('Sign in at Tebex', '<p>Tebex needs the game account that receives your purchase. You return here before you pay.</p>' +
      next.signIn.map((link, i) => '<button id="signin' + i + '">Continue with ' + esc(link.name) + '</button>').join(' '));
    next.signIn.forEach((link, i) => action('#signin' + i, () => leave(link.url)));
  }

  async function checkout(client) {
    const { api, show, action, query, $ } = client;
    const ref = query.get('ref');
    if (ref && uuid.test(ref)) {
      if (query.get('status') === 'signin') {
        show('Checkout', '<p>Preparing your payment page…</p>');
        return step(client, 'store/checkout/' + ref + '/continue', {});
      }
      // Not awaited, so the page is usable while it waits.
      settle(client, ref, query.get('status')).catch(() => {
        $('#error').textContent = 'Could not check this payment. See your orders for its state.';
      });
      return;
    }
    const one = query.get('product');
    const slugs = one ? [one] : saved().map(i => i.slug).slice(0, 10);
    if (!slugs.length) return show('Checkout', '<p>Your cart is empty.</p><a href="/store">Browse the store</a>');
    let q;
    try { q = await quote(api, slugs); } catch (e) { return show('Checkout', closed(e)); }
    const buy = q.items.filter(i => i.available && !i.owned);
    if (!buy.length && q.items.some(i => i.owned))
      return show('Already yours', '<p>These products are in your library.</p><a href="/account/library">My products</a>');
    const state = i => i.owned ? 'Already yours, not charged' : i.available ? i.price : 'Not available right now';
    show('Checkout', '<ul>' + q.items.map(i => '<li>' + esc(i.title || i.slug) + ' · ' + esc(state(i)) + '</li>').join('') + '</ul>' +
      (buy.length ? '<p><strong>Total ' + esc(q.total || 'shown by Tebex') + '</strong></p><p>Tax is added by Tebex where it applies. Tebex handles payment and receipts.</p>' +
        '<p>The <a href="/terms" target="_blank" rel="noopener">terms</a> and the <a href="/refunds" target="_blank" rel="noopener">refund policy</a> apply.</p>' +
        '<button id="pay">Continue to payment</button> ' : '<p>Nothing here can be bought right now.</p>') + '<a href="/cart.html">Edit cart</a>');
    action('#pay', () => step(client, 'store/checkout', { items: buy.map(i => ({ productSlug: i.slug })) }));
  }

  window.commercePages = { library, orders, checkout, bind };
})();
