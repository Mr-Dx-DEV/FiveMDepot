/* FiveMDepot commerce prototype (non-shipping). In-memory synthetic data only:
   no network, storage, cookies or payment fields. Reload to reset. */
(function () {
  'use strict';

  // ---------------------------------------------------------------- fixtures
  // Synthetic exchange rates for this visual mock only.
  var RATES = { USD: 100, GBP: 82, EUR: 94, AUD: 152, CAD: 138, PLN: 398 };
  function prices(usdMinor) {
    var out = {};
    Object.keys(RATES).forEach(function (c) { out[c] = Math.round(usdMinor * RATES[c] / 100); });
    return out;
  }
  var PRODUCTS = {
    dispatch: { id: 'dispatch', title: 'Sample Dispatch Console', kind: 'Script', price: prices(1999), sale: prices(400), delivery: 'Asset Escrow (Cfx.re account)' },
    harbor: { id: 'harbor', title: 'Demo Harbor District MLO', kind: 'Map', price: prices(2499), delivery: 'Asset Escrow (Cfx.re account)' },
    pack: { id: 'pack', title: 'Example Starter Server Pack', kind: 'Server pack', price: prices(5999), delivery: 'Download after purchase (Phase 6)', includes: ['Example job framework', 'Example HUD', 'Example inventory'] },
    hud: { id: 'hud', title: 'Placeholder HUD Bundle', kind: 'Script', price: prices(999), delivery: 'Asset Escrow (Cfx.re account)' },
    liveries: { id: 'liveries', title: 'Sample Livery Set', kind: 'Vehicle', price: prices(799), delivery: 'Download (Phase 6)', unmapped: true },
    hours: { id: 'hours', title: 'Setup assistance block (hypothetical)', kind: 'Quantity example', price: prices(1500), delivery: 'Not a FiveM asset', quantity: true }
  };

  function order(id, date, status, ids, extra) {
    var o = { id: id, date: date, status: status, currency: 'USD', ref: 'tbx-••••' + id.slice(-4), refund: null,
      lines: ids.map(function (p) { return { id: p, title: PRODUCTS[p].title, qty: 1, paid: PRODUCTS[p].price.USD }; }) };
    Object.keys(extra || {}).forEach(function (k) { o[k] = extra[k]; });
    return o;
  }

  function seed() {
    return {
      cart: [{ id: 'dispatch', qty: 1 }, { id: 'harbor', qty: 1 }],
      removed: null, coupon: '', couponApplied: false, couponTries: 0, couponError: '',
      terms: false, termsError: false, busy: false, step: 0, pending: null, result: null,
      orders: [
        order('ord-demo-1042', '2026-11-30T14:05:00Z', 'paid', ['hud']),
        order('ord-demo-1033', '2026-11-12T09:40:00Z', 'disputed', ['liveries']),
        order('ord-demo-1027', '2026-10-28T18:22:00Z', 'refunded', ['dispatch']),
        order('ord-demo-1019', '2026-10-02T11:10:00Z', 'charged_back', ['harbor']),
        order('ord-demo-1008', '2026-09-20T08:00:00Z', 'declined', ['pack']),
        order('ord-demo-1003', '2026-09-03T16:45:00Z', 'review', ['hours'])
      ],
      openCheckout: { date: '2026-12-13T20:15:00Z', ids: ['pack'] }
    };
  }

  var S = seed();
  var ui = { buyer: 'active', data: 'normal', currency: 'USD', quantityDemo: false };

  // ---------------------------------------------------------------- helpers
  function $(sel, root) { return (root || document).querySelector(sel); }
  function esc(v) {
    return String(v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function money(minor, currency) {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: currency || ui.currency }).format(minor / 100);
  }
  function day(iso) { return new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(iso)); }
  function say(msg) { var l = $('#live'); l.textContent = ''; setTimeout(function () { l.textContent = msg; }, 30); }
  function badge(tone, text) { return '<span class="badge ' + tone + '">' + esc(text) + '</span>'; }
  function note(kind, text) {
    var tone = { Verified: 'ok', Unverified: 'warn', Proposal: 'info' }[kind];
    return '<p class="note">' + badge(tone, kind) + esc(text) + '</p>';
  }
  function alertBox(tone, html, role) { return '<div class="alert ' + tone + '"' + (role ? ' role="' + role + '"' : '') + '>' + html + '</div>'; }
  function btn(act, label, opts) {
    opts = opts || {};
    return '<button type="button" class="btn ' + (opts.cls || '') + '" data-act="' + act + '"' +
      (opts.arg !== undefined ? ' data-arg="' + esc(opts.arg) + '"' : '') +
      (opts.label ? ' aria-label="' + esc(opts.label) + '"' : '') +
      (opts.disabled ? ' disabled' : '') + '>' + label + '</button>';
  }
  function link(hash, label, cls) { return '<a class="btn ' + (cls || '') + '" href="#' + hash + '">' + esc(label) + '</a>'; }

  // ---------------------------------------------------------------- domain mock
  var ORDER_STATUS = {
    paid: ['ok', 'Paid'], declined: ['bad', 'Payment declined'], review: ['warn', 'Under review'],
    disputed: ['warn', 'Disputed'], refunded: ['info', 'Refunded'], charged_back: ['bad', 'Charged back']
  };
  // Architecture §6. Missing pairs are ignored: refunded and charged_back are terminal.
  var TRANSITIONS = {
    refunded: { paid: 'refunded', review: 'refunded', disputed: 'refunded', declined: 'refunded' },
    dispute_opened: { paid: 'disputed' },
    dispute_won: { disputed: 'paid' },
    dispute_lost: { disputed: 'charged_back' },
    completed: { declined: 'paid' }
  };
  var ENTITLEMENT = { paid: 'active', disputed: 'suspended', refunded: 'revoked', charged_back: 'revoked' };

  function visibleOrders() { return ui.data === 'empty' ? [] : S.orders; }
  function entitlement(pid) {
    if (ui.buyer !== 'active') return null;
    var found = null;
    for (var i = 0; i < S.orders.length; i++) {
      var o = S.orders[i];
      if (!o.lines.some(function (l) { return l.id === pid; })) continue;
      var e = ENTITLEMENT[o.status];
      if (e === 'active') return { state: e, order: o };
      if (e && !found) found = { state: e, order: o };
    }
    return found;
  }
  function owned(pid) { var e = entitlement(pid); return !!e && e.state !== 'revoked'; }
  function blockReason(pid) {
    var p = PRODUCTS[pid];
    if (p.unmapped) return 'Not available to buy';
    if (ui.data === 'stale') return 'Price unconfirmed';
    if (owned(pid)) return entitlement(pid).state === 'active' ? 'Already owned' : 'Access suspended';
    return '';
  }
  function cartItems() { return ui.data === 'empty' ? [] : S.cart; }
  function buyable() { return cartItems().filter(function (i) { return !blockReason(i.id); }); }
  function count() { return cartItems().reduce(function (n, i) { return n + i.qty; }, 0); }
  // Stands in for Tebex basket totals. The real Worker must never calculate price, discount or tax.
  function basket(withCoupon) {
    var t = { list: 0, sale: 0, coupon: 0 };
    buyable().forEach(function (i) {
      var p = PRODUCTS[i.id];
      t.list += p.price[ui.currency] * i.qty;
      if (p.sale) t.sale += p.sale[ui.currency] * i.qty;
    });
    t.subtotal = t.list - t.sale;
    if (withCoupon && S.couponApplied) t.coupon = Math.round(t.subtotal / 10);
    t.tax = Math.round((t.subtotal - t.coupon) / 5);
    t.total = t.subtotal - t.coupon + t.tax;
    return t;
  }

  // ---------------------------------------------------------------- shared views
  function loadingView() {
    return '<div aria-busy="true"><p class="sr-only">Loading</p><div class="skeleton"></div><div class="skeleton tall"></div><div class="skeleton"></div><div class="skeleton"></div></div>';
  }
  function errorView(title) {
    return '<h1 tabindex="-1">' + esc(title) + '</h1>' +
      alertBox('bad', '<strong>We could not load this right now.</strong><br>Your cart is kept. Check purchase status before retrying payment.', 'alert') +
      '<div class="row">' + btn('retry', 'Try again', { cls: 'btn-primary' }) + link('product', 'Browse the store') + '</div>';
  }
  function staleBanner() {
    return ui.data === 'stale' ? alertBox('warn', '<strong>Prices have not been confirmed recently.</strong> Buying is paused until they refresh.') : '';
  }

  function lineRows(inDrawer) {
    return cartItems().map(function (i) {
      var p = PRODUCTS[i.id], why = blockReason(i.id), where = inDrawer ? 'd' : 'c';
      var unit = p.price[ui.currency] - (p.sale ? p.sale[ui.currency] : 0);
      return '<li class="line"><div class="thumb" aria-hidden="true">' + esc(p.kind.charAt(0)) + '</div><div>' +
        '<h3>' + esc(p.title) + '</h3><div class="small muted">' + esc(p.kind) + ' · ' + esc(p.delivery) + '</div>' +
        (why ? '<div>' + badge('warn', why + ' — not charged') + '</div>' : '') +
        '<div class="row">' +
        (p.quantity
          ? '<span class="qty" role="group" aria-label="Quantity">' +
              '<button type="button" class="btn btn-sm" data-act="qty" data-arg="' + i.id + ':-1" data-fk="' + where + 'minus" aria-label="Decrease quantity of ' + esc(p.title) + '"' + (i.qty <= 1 ? ' disabled' : '') + '>−</button>' +
              '<output aria-live="polite">' + i.qty + '</output>' +
              '<button type="button" class="btn btn-sm" data-act="qty" data-arg="' + i.id + ':1" data-fk="' + where + 'plus" aria-label="Increase quantity of ' + esc(p.title) + '"' + (i.qty >= 10 ? ' disabled' : '') + '>+</button></span>'
          : '<span class="small muted">Quantity 1 (one licence)</span>') +
        '<button type="button" class="link" data-act="remove" data-arg="' + i.id + '" aria-label="Remove ' + esc(p.title) + '">Remove</button></div></div>' +
        '<div class="mono">' + (p.sale && !why ? '<s class="muted small"><span class="sr-only">Regular price </span>' + money(p.price[ui.currency] * i.qty) + '</s><br>' : '') +
        money(unit * i.qty) + '</div></li>';
    }).join('');
  }

  function emptyCart() {
    return '<div class="center"><h2>Your cart is empty</h2><p class="muted">Add a script, map or server pack to get started.</p>' + link('product', 'Browse the store', 'btn-primary') + '</div>';
  }
  function undoBar() {
    return S.removed ? alertBox('info', esc(PRODUCTS[S.removed.item.id].title) + ' removed. ' + btn('undo', 'Undo', { cls: 'btn-sm' })) : '';
  }

  function couponForm() {
    if (S.couponApplied) {
      return '<p>' + badge('ok', 'Demo discount preview') + ' ' + btn('uncoupon', 'Remove code', { cls: 'btn-sm' }) + '</p>';
    }
    var locked = S.couponTries >= 5;
    return '<form data-form="coupon" novalidate><label for="coupon">Coupon code <span class="small muted">(try DEMO10)</span></label>' +
      '<div class="row"><input class="field" id="coupon" name="coupon" maxlength="50" autocomplete="off" value="' + esc(S.coupon) + '"' +
      (S.couponError ? ' aria-invalid="true" aria-describedby="couponErr"' : '') + (locked ? ' disabled' : '') + '>' +
      '<button type="submit" class="btn" data-fk="couponApply"' + (locked ? ' disabled' : '') + '>Apply</button></div>' +
      (S.couponError ? '<p class="small alert bad" id="couponErr" role="alert">' + esc(S.couponError) + '</p>' : '') + '</form>';
  }

  // ---------------------------------------------------------------- screens
  var SCREENS = {};

  SCREENS.product = function () {
    var pid = ui.product || 'dispatch', p = PRODUCTS[pid], cur = ui.currency;
    if (ui.data === 'empty') return '<div class="center"><h1 tabindex="-1">No products to show</h1><p class="muted">Nothing is published in this category yet.</p></div>';
    var why = blockReason(pid), inCart = S.cart.some(function (i) { return i.id === pid; });
    var ent = entitlement(pid);
    var options = Object.keys(PRODUCTS).filter(function (k) { return k !== 'hours' || ui.quantityDemo; }).map(function (k) {
      var o = PRODUCTS[k];
      return '<label class="option"><input type="radio" name="product" value="' + k + '" data-fk="opt-' + k + '"' + (k === pid ? ' checked' : '') + '>' +
        '<span>' + esc(o.title) + '<br><span class="small muted">' + esc(o.kind) + (owned(k) ? (entitlement(k).state === 'active' ? ' · Owned' : ' · Access suspended') : '') + (o.unmapped ? ' · Unavailable' : '') + '</span></span>' +
        '<span class="mono">' + (o.unmapped ? '—' : money(o.price[cur] - (o.sale ? o.sale[cur] : 0))) + '</span></label>';
    }).join('');
    var cta;
    if (why === 'Already owned') cta = alertBox('ok', '<strong>You own this.</strong> Purchased ' + day(ent.order.date) + '.') + link('library', 'View in library', 'btn-primary btn-block');
    else if (why === 'Access suspended') cta = alertBox('warn', 'Access is suspended while a payment dispute is open.') + link('orders', 'View purchases', 'btn-block');
    else if (why) cta = btn('noop', esc(why), { cls: 'btn-block', disabled: true });
    else if (inCart) cta = btn('open-cart', 'In your cart — view cart', { cls: 'btn-block' });
    else cta = btn('add', 'Add to cart', { cls: 'btn-primary btn-block', arg: pid });

    return staleBanner() + '<div class="split"><div>' +
      '<div class="art" aria-hidden="true">Synthetic artwork placeholder</div>' +
      '<h1 tabindex="-1">' + esc(p.title) + '</h1><p>Illustrative product description. Features, framework support and licence terms come from FiveMDepot content; price and checkout come from the Tebex package.</p>' +
      '<div class="panel"><h2>Details</h2><dl class="facts"><dt>Type</dt><dd>' + esc(p.kind) + '</dd><dt>Delivery</dt><dd>' + esc(p.delivery) + '</dd><dt>Frameworks</dt><dd>Example: ESX, QBCore</dd><dt>Licence</dt><dd>One server licence (placeholder wording)</dd>' +
      (p.includes ? '<dt>Includes</dt><dd>' + p.includes.map(esc).join(', ') + '</dd>' : '') + '</dl></div>' +
      note('Unverified', 'How Asset Escrow grants and revokes delivery on the buyer’s Cfx.re account must be proven in the Tebex spike.') +
      '</div><div class="panel">' +
      '<fieldset class="options"><legend><h2>Purchase options</h2></legend>' + options + '</fieldset>' +
      '<label class="check"><input type="checkbox" id="qtyDemo" data-fk="qtyDemo"' + (ui.quantityDemo ? ' checked' : '') + '><span class="small muted">Show a hypothetical quantity-enabled package</span></label>' +
      (p.unmapped ? '' : '<div class="price">' + money(p.price[cur] - (p.sale ? p.sale[cur] : 0)) + ' <span class="small muted">' + cur + '</span></div>' +
        (p.sale ? '<p>' + badge('ok', 'Simulated sale') + ' <s class="muted"><span class="sr-only">Regular price </span>' + money(p.price[cur]) + '</s></p>' : '') +
        '<p class="small muted">Tax is added by Tebex at checkout where it applies.</p>') +
      cta +
      note('Verified', 'Tebex supports regional pricing in USD, GBP, EUR, AUD, CAD and PLN.') +
      note('Proposal', 'First release shows one store currency. The currency selector previews a later phase. One-off purchases only; subscriptions are undecided (D4).') +
      '</div></div>';
  };

  SCREENS.cart = function () {
    var head = '<h1 tabindex="-1">Your cart</h1>';
    if (!cartItems().length) return head + undoBar() + emptyCart();
    var t = basket(false);
    var go = buyable().length
      ? link('checkout', 'Go to checkout', 'btn-primary btn-block')
      : btn('noop', 'Nothing to check out', { cls: 'btn-block', disabled: true });
    return head + staleBanner() + undoBar() + '<div class="split"><div class="panel"><ul class="list">' + lineRows(false) + '</ul></div>' +
      '<section class="panel" aria-labelledby="sumH"><h2 id="sumH">Summary</h2>' +
      '<div class="sum"><span>Items</span><span>' + money(t.list) + '</span></div>' +
      (t.sale ? '<div class="sum"><span>Sale discount</span><span>−' + money(t.sale) + '</span></div>' : '') +
      '<div class="sum total"><span>Estimate before tax</span><span>' + money(t.subtotal) + '</span></div>' +
      '<p class="small muted">Coupon codes and final tax are confirmed at checkout.</p>' + go +
      note('Proposal', 'The cart stores product IDs only. A server quote refreshes names, prices and ownership. Coupons need a Tebex basket, so they are entered at the checkout step.') +
      '</section></div>';
  };

  SCREENS.checkout = function () {
    var head = '<h1 tabindex="-1">Checkout</h1>';
    if (ui.data === 'error') return errorView('Checkout');
    if (S.pending && S.pending.stage === 'returned') return head + alertBox('info', 'A simulated payment is awaiting confirmation.') + link('result', 'Check payment status');
    if (!cartItems().length) return head + emptyCart();
    if (ui.buyer === 'guest') {
      return head + '<div class="panel center"><h2>Sign in to continue</h2><p>Purchases are tied to a FiveMDepot account so you can find them again. Guest checkout is not offered. Your cart is kept.</p>' +
        '<div class="row">' + btn('sign-in', 'Sign in (simulated)', { cls: 'btn-primary' }) + link('cart', 'Back to cart') + '</div>' +
        note('Proposal', 'Access is never granted by matching an email address, so guest orders are not supported.') + '</div>';
    }
    if (ui.buyer === 'unverified') {
      return head + '<div class="panel center"><h2>Verify your email first</h2><p>Open the link we sent to <span class="mono">buyer@example.invalid</span>, then return here.</p>' +
        '<div class="row">' + btn('verify', 'I have verified (simulated)', { cls: 'btn-primary' }) + link('cart', 'Back to cart') + '</div></div>';
    }
    if (!buyable().length) return head + staleBanner() + alertBox('warn', 'Nothing in your cart can be bought right now.') + link('cart', 'Back to cart');
    var t = basket(true);
    return head + '<div class="split"><div><div class="panel"><h2>Review</h2><p class="small muted">Buying as <span class="mono">buyer@example.invalid</span></p><ul class="list">' + lineRows(false) + '</ul></div>' +
      '<div class="panel">' + couponForm() + note('Verified', 'Tebex baskets support applying and removing coupon codes.') + '</div></div>' +
      '<section class="panel" aria-labelledby="payH"><h2 id="payH">Example order total</h2>' +
      '<div class="sum"><span>Items</span><span>' + money(t.list) + '</span></div>' +
      (t.sale ? '<div class="sum"><span>Sale discount</span><span>−' + money(t.sale) + '</span></div>' : '') +
      (t.coupon ? '<div class="sum"><span>Coupon</span><span>−' + money(t.coupon) + '</span></div>' : '') +
      '<div class="sum"><span>Tax (example)</span><span>' + money(t.tax) + '</span></div>' +
      '<div class="sum total"><span>Total</span><span>' + money(t.total) + '</span></div>' +
      '<label class="check"><input type="checkbox" id="terms" data-fk="terms"' + (S.terms ? ' checked' : '') + (S.termsError ? ' aria-invalid="true" aria-describedby="termsErr"' : '') + '><span>I accept the Terms and Refund Policy <span class="small muted">(placeholder)</span></span></label>' +
      (S.termsError ? '<p class="alert bad small" id="termsErr" role="alert">Accept the terms to continue.</p>' : '') +
      btn('start', 'Continue to Tebex (simulation)', { cls: 'btn-primary btn-block' }) +
      '<p class="small muted">Payment happens on Tebex, the seller of record. FiveMDepot never sees your card details.</p>' +
      note('Verified', 'Hosted checkout: the Worker creates a basket and redirects to the Tebex checkout link.') + '</section></div>';
  };

  SCREENS.redirect = function () {
    if (!S.busy) return noCheckout();
    var steps = ['Creating a demo basket', 'Preparing authorization', 'Opening the authorization example'];
    return '<div class="panel center"><div class="spinner" aria-hidden="true"></div><h1 tabindex="-1">Taking you to Tebex</h1>' +
      '<ol class="steps">' + steps.map(function (s, i) {
        return '<li' + (i < S.step ? ' class="done"' : i === S.step ? ' aria-current="step"' : '') + '>' + s + '</li>';
      }).join('') + '</ol><p class="small muted">Do not close this tab.</p>' + btn('abort', 'Stop and return to cart') + '</div>';
  };

  SCREENS.authorize = function () {
    if (!S.pending || S.pending.stage !== 'authorize') return noCheckout();
    return '<div class="panel center hosted"><p>' + badge('info', 'Placeholder for an external page') + '</p><h1 tabindex="-1">Authorize your Cfx.re account</h1>' +
      '<p>Tebex may ask you to identify the account that receives the delivery. This does not create or link a FiveMDepot account.</p>' +
      '<div class="row">' + btn('authorized', 'Simulate authorization', { cls: 'btn-primary' }) + btn('auth-fail', 'Simulate failure') + '</div>' +
      note('Unverified', 'Basket authorization exists generically. FiveM / Cfx.re account, redirect and failure behaviour are unproven.') + '</div>';
  };

  SCREENS.hosted = function () {
    if (!S.pending || S.pending.stage !== 'hosted') return noCheckout();
    return '<div class="panel center hosted"><p>' + badge('info', 'Stand-in for Tebex hosted checkout') + '</p><h1 tabindex="-1">External checkout</h1>' +
      '<p class="price">' + money(S.pending.total, S.pending.currency) + '</p><p>The real page is designed and run by Tebex. This prototype has no payment fields on purpose.</p>' +
      '<div class="row">' + btn('pay-ok', 'Simulate payment', { cls: 'btn-primary' }) + btn('pay-fail', 'Decline payment') + btn('pay-cancel', 'Cancel') + '</div></div>';
  };

  function noCheckout() {
    return '<div class="center"><h1 tabindex="-1">No checkout in progress</h1><p class="muted">Start from your cart to see this step.</p>' + link('cart', 'View cart', 'btn-primary') + '</div>';
  }

  SCREENS.result = function () {
    var r = ui.preview || S.result || 'pending';
    var views = {
      pending: ['info', 'Awaiting confirmation', 'You are back from Tebex. We show the purchase as complete only after Tebex confirms it to our server.'],
      paid: ['ok', 'Payment confirmed', 'Your items are in your library. No receipt is sent in this simulation.'],
      delayed: ['warn', 'Still waiting', 'Confirmation is taking longer than usual. Please do not pay again. This order will appear in your purchases when it arrives.'],
      review: ['warn', 'Payment under review', 'We received a payment that needs a manual check before access is granted. Please do not pay again.'],
      failed: ['bad', 'Payment declined', 'The payment did not go through and no access was granted. Your cart is kept.'],
      cancelled: ['info', 'Checkout cancelled', 'You left before paying. Your cart is kept.']
    };
    var v = views[r], actions = '', sim = '';
    if (r === 'pending' || r === 'delayed') {
      actions = btn('poll', 'Check again', { cls: 'btn-primary' }) + link('orders', 'View purchases');
      if (S.pending && S.pending.stage === 'returned') sim = '<p class="small muted">Prototype: simulate what the server receives</p><div class="row">' +
        btn('hook-paid', 'payment.completed', { cls: 'btn-sm' }) + btn('hook-review', 'Mismatched payment', { cls: 'btn-sm' }) + btn('hook-none', 'Nothing yet', { cls: 'btn-sm' }) + '</div>';
    } else if (r === 'paid') actions = link('library', 'Go to library', 'btn-primary') + link('orders', 'View receipt details');
    else if (r === 'review') actions = link('orders', 'View purchases', 'btn-primary');
    else actions = link('cart', 'Return to cart', 'btn-primary') + link('product', 'Keep browsing');

    var previews = '<p class="small muted">Preview any outcome</p><div class="row">' + Object.keys(views).map(function (k) {
      return '<button type="button" class="btn btn-sm" data-act="preview" data-arg="' + k + '" aria-pressed="' + (k === r) + '">' + k + '</button>';
    }).join('') + '</div>';

    return '<div class="panel center">' + (r === 'pending' ? '<div class="spinner" aria-hidden="true"></div>' : '<p>' + badge(v[0], v[1]) + '</p>') +
      '<h1 tabindex="-1">' + v[1] + '</h1><p>' + v[2] + '</p><div class="row">' + actions + '</div>' + sim + '<hr>' + previews +
      note('Proposal', 'The return page is never proof of payment. A signed webhook or reconciliation settles the order.') + '</div>';
  };

  SCREENS.orders = function () {
    var head = '<h1 tabindex="-1">Purchases</h1>';
    if (ui.buyer !== 'active') return head + signedOut();
    var open = S.openCheckout && ui.data !== 'empty'
      ? '<div class="panel"><h2>Open checkout</h2><div class="row between"><span>' + S.openCheckout.ids.map(function (i) { return esc(PRODUCTS[i].title); }).join(', ') +
        '<br><span class="small muted">Started ' + day(S.openCheckout.date) + ' · not paid</span></span><span class="row">' + btn('resume', 'Resume', { cls: 'btn-sm' }) + btn('dismiss', 'Dismiss', { cls: 'btn-sm' }) + '</span></div></div>'
      : '';
    var rows = visibleOrders().map(function (o) {
      var s = ORDER_STATUS[o.status];
      return '<li class="order-row"><div><h3>' + o.lines.map(function (l) { return esc(l.title); }).join(', ') + '</h3><div class="small muted">' + day(o.date) + ' · <span class="mono">' + esc(o.id) + '</span></div>' + badge(s[0], s[1]) +
        (o.refund ? ' ' + badge('info', 'Refund requested') : '') + '</div>' +
        '<div class="mono">' + money(total(o), o.currency) + '</div>' +
        '<a class="btn btn-sm" href="#order/' + esc(o.id) + '" aria-label="Details for order ' + esc(o.id) + '">Details</a></li>';
    }).join('');
    return head + open + (rows ? '<div class="panel"><ul class="list">' + rows + '</ul></div>' : '<div class="center"><h2>No purchases yet</h2><p class="muted">Completed orders appear here.</p>' + link('product', 'Browse the store', 'btn-primary') + '</div>') +
      note('Proposal', 'Orders are filtered by the signed-in user. Another user’s order ID returns “not found”.');
  };

  function lineSum(o) { return o.lines.reduce(function (n, l) { return n + l.paid * l.qty; }, 0); }
  function total(o) { return o.totalMinor !== undefined ? o.totalMinor : lineSum(o); }
  function signedOut() {
    return '<div class="panel center"><p>Sign in with a verified account to see this.</p>' + btn('sign-in', 'Sign in (simulated)', { cls: 'btn-primary' }) + '</div>';
  }

  SCREENS.order = function () {
    if (ui.buyer !== 'active') return '<h1 tabindex="-1">Order</h1>' + signedOut();
    var o = visibleOrders().filter(function (x) { return x.id === ui.orderId; })[0];
    if (!o) return '<div class="center"><h1 tabindex="-1">Order not found</h1>' + link('orders', 'Back to purchases', 'btn-primary') + '</div>';
    var s = ORDER_STATUS[o.status];
    var explain = {
      paid: 'Access is active.',
      declined: 'No money was taken for this attempt and no access was granted.',
      review: 'A staff member is checking this payment. Access is not granted yet.',
      disputed: 'A payment dispute is open. Access is suspended until it is resolved.',
      refunded: 'This order was refunded and its access was revoked. Another purchase of the same item is unaffected.',
      charged_back: 'The dispute was lost. Access from this order was revoked.'
    }[o.status];
    var events = [['completed', 'payment.completed'], ['dispute_opened', 'dispute opened'], ['dispute_won', 'dispute won'], ['dispute_lost', 'dispute lost'], ['refunded', 'refunded']];
    var actions = '';
    if (o.status === 'paid') actions = o.refund
      ? alertBox('info', 'Refund requested. Staff will review it; nothing has been refunded yet.')
      : btn('refund', 'Request a refund');

    return '<p><a href="#orders">← Purchases</a></p><h1 tabindex="-1">Order ' + esc(o.id) + '</h1><p>' + badge(s[0], s[1]) + '</p>' + alertBox(s[0], esc(explain)) +
      '<div class="split"><div class="panel"><h2>Items</h2>' + o.lines.map(function (l) {
        return '<div class="sum"><span>' + esc(l.title) + ' × ' + l.qty + '</span><span>' + money(l.paid * l.qty, o.currency) + '</span></div>';
      }).join('') + (total(o) !== lineSum(o) ? '<div class="sum"><span>Tax and discounts</span><span>' + money(total(o) - lineSum(o), o.currency) + '</span></div>' : '') +
      '<div class="sum total"><span>Total</span><span>' + money(total(o), o.currency) + '</span></div>' + actions + '</div>' +
      '<div class="panel"><h2>Receipt details</h2><dl class="facts"><dt>Date</dt><dd>' + day(o.date) + '</dd><dt>Currency</dt><dd>' + o.currency + '</dd><dt>Reference</dt><dd class="mono">' + esc(o.ref) + '</dd><dt>Seller</dt><dd>Tebex (merchant of record)</dd></dl>' +
      '<p class="small muted">The official receipt or tax invoice is issued by Tebex. FiveMDepot does not issue one.</p></div></div>' +
      '<div class="panel"><h2>Prototype: simulate a Tebex event</h2><div class="row">' + events.map(function (e) {
        return btn('event', e[1], { cls: 'btn-sm', arg: e[0] });
      }).join('') + '</div>' + note('Verified', 'Tebex sends webhooks for completed, declined, refunded and disputed payments.') +
      note('Unverified', 'Who can start a refund, and partial refund payloads. No site button moves money.') + '</div>';
  };

  SCREENS.library = function () {
    var head = '<h1 tabindex="-1">Library</h1>';
    if (ui.buyer !== 'active') return head + signedOut();
    var seen = {}, cards = '';
    visibleOrders().forEach(function (o) {
      o.lines.forEach(function (l) {
        if (seen[l.id]) return;
        var e = entitlement(l.id);
        if (!e) return;
        seen[l.id] = 1;
        var tone = { active: ['ok', 'Owned'], suspended: ['warn', 'Suspended'], revoked: ['bad', 'Revoked'] }[e.state];
        var p = PRODUCTS[l.id];
        cards += '<article class="panel"><h2>' + esc(p.title) + '</h2><p>' + badge(tone[0], tone[1]) + '</p><p class="small muted">' + esc(p.delivery) + '</p>' +
          btn('noop', e.state === 'active' ? 'Download not yet available' : 'No access', { cls: 'btn-block', disabled: true }) +
          '<p class="small"><a href="#order/' + esc(e.order.id) + '">View order</a></p></article>';
      });
    });
    return head + (cards ? '<div class="cards">' + cards + '</div>' : '<div class="center"><h2>Nothing owned yet</h2>' + link('product', 'Browse the store', 'btn-primary') + '</div>') +
      note('Proposal', 'Phase 5 records entitlements; Phase 6 adds short-lived signed downloads. Escrowed assets are delivered by Tebex / Cfx.re, not by this page.');
  };

  // ---------------------------------------------------------------- render
  var NAV = [['product', 'Product'], ['cart', 'Cart'], ['checkout', 'Checkout'], ['result', 'Payment states'], ['orders', 'Purchases'], ['library', 'Library']];
  var screen = 'product';

  function render(focusHeading) {
    var active = document.activeElement;
    var key = active && (active.id || active.getAttribute('data-fk') ||
      (active.getAttribute('data-act') && active.getAttribute('data-act') + '|' + (active.getAttribute('data-arg') || '')));

    var needsData = ['product', 'cart', 'orders', 'order', 'library'].indexOf(screen) !== -1;
    var titles = { product: 'Product', cart: 'Your cart', orders: 'Purchases', order: 'Order', library: 'Library' };
    var body = needsData && ui.data === 'error' ? errorView(titles[screen])
      : ui.data === 'loading' && (needsData || screen === 'checkout') ? '<h1 tabindex="-1">Loading</h1>' + loadingView()
      : SCREENS[screen]();

    $('#app').innerHTML = '<header class="top"><a class="logo" href="#product">FiveM<span>Depot</span></a><nav aria-label="Store"><a href="#product">Store</a><a href="#library">Library</a><a href="#orders">Purchases</a></nav>' +
      '<button type="button" class="btn btn-sm" data-act="open-cart" data-fk="cartBtn" aria-haspopup="dialog">Cart <span class="badge">' + count() + '</span><span class="sr-only"> items</span></button></header>' +
      '<main class="main" id="main" tabindex="-1"><p class="small muted">Simulation only · prices, tax, discounts and orders are fictional. No Tebex connection.</p>' + body + '</main><footer class="foot">Prototype only. Not affiliated with Rockstar Games or Cfx.re.</footer>';

    var cur = screen === 'order' ? 'orders' : ['redirect', 'authorize', 'hosted'].indexOf(screen) !== -1 ? 'checkout' : screen;
    $('#screenNav').innerHTML = NAV.map(function (n) {
      return '<a href="#' + n[0] + '"' + (n[0] === cur ? ' aria-current="page"' : '') + '>' + n[1] + '</a>';
    }).join('');

    if ($('#drawer').open) renderDrawer();
    else $('#drawer').replaceChildren();
    if (focusHeading || active.tagName === 'H1') { var h = $('#app h1'); if (h) h.focus(); }
    else if (key && !active.isConnected && !$('#drawer').open && !$('#modal').open) restore($('#app'), key);
  }

  function restore(root, key) {
    var el = null;
    var parts = key.split('|');
    if (parts.length === 2) el = root.querySelector('[data-act="' + parts[0] + '"]' + (parts[1] ? '[data-arg="' + parts[1] + '"]' : ''));
    else el = root.querySelector('#' + CSS.escape(key) + ', [data-fk="' + key + '"]');
    if (el && !el.disabled) el.focus();
    else if (!root.contains(document.activeElement)) { var h = root.querySelector('h1, h2'); if (h) { h.tabIndex = -1; h.focus(); } }
  }

  function renderDrawer() {
    var d = $('#drawer'), active = document.activeElement;
    var key = d.contains(active) && (active.getAttribute('data-fk') || (active.getAttribute('data-act') || '') + '|' + (active.getAttribute('data-arg') || ''));
    var items = cartItems(), t = basket(false);
    var body = ui.data === 'loading' ? loadingView()
      : ui.data === 'error' ? alertBox('bad', 'Could not refresh your cart. Your items are kept.', 'alert') + btn('retry', 'Try again')
      : undoBar() + (items.length ? '<ul class="list">' + lineRows(true) + '</ul>' : emptyCart());
    d.innerHTML = '<div class="dlg-head"><h2 id="drawerTitle" tabindex="-1">Demo cart (' + count() + ')</h2>' + btn('close-cart', 'Close', { cls: 'btn-sm' }) + '</div>' +
      '<div class="dlg-body">' + body + '</div>' +
      (items.length && ui.data !== 'loading' && ui.data !== 'error' ? '<div class="dlg-foot"><div class="sum total"><span>Estimate before tax</span><span>' + money(t.subtotal) + '</span></div>' +
        '<div class="row">' + link('cart', 'View cart') + (buyable().length ? link('checkout', 'Checkout', 'btn-primary') : '') + '</div></div>' : '');
    if (key) {
      restore(d, key);
      if (!d.contains(document.activeElement)) $('#drawerTitle').focus();
    }
  }

  function openDrawer() {
    var d = $('#drawer');
    d.returnTarget = document.activeElement;
    renderDrawer();
    if (!d.open) d.showModal();
  }
  function closeDialogs() { [$('#drawer'), $('#modal')].forEach(function (d) { if (d.open) d.close(); }); }

  // ---------------------------------------------------------------- flow
  var timers = [];
  function stopTimers() { timers.forEach(clearTimeout); timers = []; S.busy = false; }
  function go(hash) { if (location.hash === '#' + hash) route(); else location.hash = hash; }

  function route() {
    var parts = location.hash.slice(1).split('/');
    var next = Object.hasOwn(SCREENS, parts[0]) ? parts[0] : 'product';
    if (parts[0] === 'main') return;
    if (next !== 'redirect' && S.busy) { stopTimers(); S.pending = null; }
    screen = next;
    if (screen !== 'result') ui.preview = null;
    if (next === 'order') ui.orderId = parts[1];
    closeDialogs();
    render(true);
    say('Viewing ' + screen + ' screen');
  }

  function startCheckout() {
    if (S.busy) return;
    if (!S.terms) { S.termsError = true; render(); $('#terms').focus(); return; }
    S.terms = false;
    S.busy = true;
    S.step = 0;
    S.result = null;
    ui.preview = null;
    S.pending = { stage: 'redirect', total: basket(true).total, currency: ui.currency, ids: buyable().map(function (i) { return { id: i.id, qty: i.qty }; }) };
    go('redirect');
    [1, 2, 3].forEach(function (n) {
      timers.push(setTimeout(function () {
        S.step = n;
        if (n === 3) { S.pending.stage = 'authorize'; stopTimers(); go('authorize'); } else render();
      }, n * 500));
    });
  }

  function finish(result) { ui.preview = null; S.result = result; go('result'); }

  function resetReview() {
    S.terms = S.termsError = false;
    if (S.pending && S.pending.stage !== 'returned') {
      stopTimers();
      S.pending = null;
    }
  }

  function settle(status) {
    ui.preview = null;
    var n = 1050 + S.orders.length;
    var o = order('ord-demo-' + n, new Date().toISOString(), status, S.pending.ids.map(function (i) { return i.id; }));
    o.currency = S.pending.currency;
    // Lines keep their own amounts; tax and coupon stay a separate adjustment, as reported.
    o.lines.forEach(function (l, i) {
      var p = PRODUCTS[l.id];
      l.qty = S.pending.ids[i].qty;
      l.paid = p.price[o.currency] - (p.sale ? p.sale[o.currency] : 0);
    });
    o.totalMinor = S.pending.total;
    S.orders.unshift(o);
    if (S.openCheckout && S.openCheckout.ids.length === o.lines.length &&
        o.lines.every(function (line) { return S.openCheckout.ids.includes(line.id); })) S.openCheckout = null;
    S.terms = S.couponApplied = false;
    S.coupon = S.couponError = '';
    if (status === 'paid') S.cart = S.cart.filter(function (c) { return !S.pending.ids.some(function (i) { return i.id === c.id; }); });
    S.pending = null;
  }

  var ACTIONS = {
    add: function (id) {
      resetReview();
      if (!S.cart.some(function (i) { return i.id === id; })) S.cart.push({ id: id, qty: 1 });
      S.removed = null;
      render();
      $('#app .panel [data-act="open-cart"]').focus();
      openDrawer();
      say(PRODUCTS[id].title + ' added to cart');
    },
    'open-cart': openDrawer,
    'close-cart': function () { $('#drawer').close(); },
    remove: function (id) {
      var i = S.cart.findIndex(function (c) { return c.id === id; });
      if (i < 0) return;
      resetReview();
      S.removed = { item: S.cart.splice(i, 1)[0], index: i };
      render();
      var undo = $(($('#drawer').open ? '#drawer' : '#app') + ' [data-act="undo"]');
      if (undo) undo.focus();
      say(PRODUCTS[id].title + ' removed');
    },
    undo: function () { if (!S.removed) return; resetReview(); S.cart.splice(S.removed.index, 0, S.removed.item); var id = S.removed.item.id; S.removed = null; render(); if ($('#drawer').open) $('#drawerTitle').focus(); else $('#app h1').focus(); say(PRODUCTS[id].title + ' restored'); },
    qty: function (arg) {
      resetReview();
      var p = arg.split(':');
      S.cart.forEach(function (c) { if (c.id === p[0]) c.qty = Math.min(10, Math.max(1, c.qty + Number(p[1]))); });
      render();
    },
    'sign-in': function () { ui.buyer = 'active'; $('#ctlBuyer').value = 'active'; render(true); say('Signed in (simulated)'); },
    verify: function () { ui.buyer = 'active'; $('#ctlBuyer').value = 'active'; render(true); say('Email verified (simulated)'); },
    retry: function () { ui.data = 'normal'; $('#ctlData').value = 'normal'; render(true); say('Loaded'); },
    uncoupon: function () { resetReview(); S.couponApplied = false; S.coupon = ''; render(); $('#coupon').focus(); say('Coupon removed'); },
    start: startCheckout,
    abort: function () { stopTimers(); S.pending = null; go('cart'); },
    authorized: function () { S.pending.stage = 'hosted'; go('hosted'); },
    'auth-fail': function () { S.pending = null; finish('cancelled'); },
    'pay-ok': function () { S.pending.stage = 'returned'; finish('pending'); },
    'pay-fail': function () { if (!S.pending) return; settle('declined'); finish('failed'); },
    'pay-cancel': function () { S.pending = null; finish('cancelled'); },
    preview: function (r) { ui.preview = r; render(); },
    poll: function () { say('No new confirmation yet'); },
    'hook-paid': function () { if (!S.pending) return; settle('paid'); S.result = 'paid'; render(true); },
    'hook-review': function () { if (!S.pending) return; settle('review'); S.result = 'review'; render(true); },
    'hook-none': function () { ui.preview = null; S.result = 'delayed'; render(true); },
    resume: function () { resetReview(); S.removed = null; S.cart = S.openCheckout.ids.map(function (id) { return { id: id, qty: 1 }; }); go('checkout'); },
    dismiss: function () { S.openCheckout = null; render(true); say('Checkout dismissed. A later payment would still be recorded.'); },
    event: function (name) {
      var o = S.orders.filter(function (x) { return x.id === ui.orderId; })[0];
      var next = o && TRANSITIONS[name][o.status];
      if (!next) { say('Event recorded. No change to this order.'); return; }
      resetReview();
      o.status = next;
      if (next === 'refunded' || next === 'charged_back') o.refund = null;
      render();
      say('Order is now ' + ORDER_STATUS[next][1]);
    },
    refund: function () {
      var m = $('#modal');
      m.innerHTML = '<form data-form="refund" novalidate><div class="dlg-head"><h2 id="modalTitle">Request a refund</h2></div><div class="dlg-body">' +
        '<p>Simulation only. No request is sent, money moved or access removed.</p><label for="reason">Reason</label>' +
        '<textarea class="field" id="reason" rows="4" maxlength="1000" aria-describedby="reasonErr"></textarea><p class="small" id="reasonErr" role="alert"></p></div>' +
        '<div class="dlg-foot row"><button type="submit" class="btn btn-primary">Simulate request</button>' + btn('close-modal', 'Cancel') + '</div></form>';
      m.showModal();
      $('#reason').focus();
    },
    'close-modal': function () { $('#modal').close(); }
  };

  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-act]');
    if (el && ACTIONS[el.getAttribute('data-act')]) ACTIONS[el.getAttribute('data-act')](el.getAttribute('data-arg'));
    var a = e.target.closest('#drawer a[href^="#"]');
    if (a) $('#drawer').close();
    if (e.target === $('#drawer')) $('#drawer').close(); // backdrop
  });
  // The skip link moves focus without changing the screen hash.
  $('#skipLink').addEventListener('click', function (e) { e.preventDefault(); $('#main').focus(); });

  document.addEventListener('submit', function (e) {
    e.preventDefault();
    var form = e.target.getAttribute('data-form');
    if (form === 'coupon') {
      var code = $('#coupon').value.trim().toUpperCase();
      if (!code) {
        S.couponError = 'Enter a coupon code.';
        render();
        $('#coupon').focus();
        return;
      }
      S.coupon = code;
      if (code === 'DEMO10') { resetReview(); S.couponApplied = true; S.couponError = ''; say('Coupon applied'); }
      else {
        S.couponTries += 1;
        S.couponError = S.couponTries >= 5 ? 'Too many attempts. Try again later.' : 'That code could not be applied.';
      }
      render();
      var next = $('#coupon:not([disabled])') || $('#app [data-act="uncoupon"]') || $('#app h1');
      next.focus();
    } else if (form === 'refund') {
      var reason = $('#reason').value.trim();
      if (!reason) { $('#reasonErr').textContent = 'Tell us why you are asking.'; $('#reason').setAttribute('aria-invalid', 'true'); $('#reason').focus(); return; }
      S.orders.forEach(function (o) { if (o.id === ui.orderId) o.refund = reason; });
      $('#modal').close();
      render(true);
      say('Refund request simulated');
    }
  });

  document.addEventListener('change', function (e) {
    var t = e.target;
    if (t.name === 'product') { ui.product = t.value; render(); }
    else if (t.id === 'qtyDemo') {
      resetReview();
      S.removed = null;
      ui.quantityDemo = t.checked;
      ui.product = t.checked ? 'hours' : 'dispatch';
      if (!t.checked) S.cart = S.cart.filter(function (i) { return i.id !== 'hours'; });
      render();
    } else if (t.id === 'terms') { S.terms = t.checked; if (t.checked) { S.termsError = false; render(); } }
    else if (t.id === 'ctlTheme') document.documentElement.setAttribute('data-theme', t.value);
    else if (t.id === 'ctlAccent') document.documentElement.setAttribute('data-accent', t.value);
    else if (t.id === 'ctlViewport') $('#viewport').setAttribute('data-size', t.value);
    else if (t.id === 'ctlNotes') document.body.classList.toggle('hide-notes', !t.checked);
    else if (t.id === 'ctlBuyer') {
      resetReview();
      S.pending = S.result = ui.preview = null;
      S.couponApplied = false;
      S.coupon = S.couponError = '';
      ui.buyer = t.value;
      render();
    }
    else if (t.id === 'ctlData') { resetReview(); ui.data = t.value; render(); }
    else if (t.id === 'ctlCurrency') { resetReview(); ui.currency = t.value; render(); }
  });

  $('#ctlReset').addEventListener('click', function () { location.hash = ''; location.reload(); });
  // Close events are asynchronous: restore focus only if nothing else has claimed it.
  function lostFocus() { var a = document.activeElement; return !a || a === document.body || !!a.closest('dialog:not([open])'); }
  $('#drawer').addEventListener('close', function () { var target = $('#drawer').returnTarget; var b = target && target.isConnected ? target : $('#app [data-fk="cartBtn"]'); if (b && lostFocus()) b.focus(); });
  $('#modal').addEventListener('close', function () { var b = $('#app [data-act="refund"]') || $('#app h1'); if (b && lostFocus()) b.focus(); });
  window.addEventListener('hashchange', route);
  route();
})();
