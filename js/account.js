/* FiveMDepot — Buyer account: library, orders, wishlist, support, settings */
(function () {
  'use strict';
  var S = window.Store, esc = S.esc;
  var nav = document.getElementById('acctNav'), page = document.getElementById('acctPage');
  var user = null, overview = null;

  function date(s) { var d = new Date(String(s || '').replace(' ', 'T')); return isNaN(d) ? '—' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }); }
  var STATUS = { AWAITING_PAYMENT: ['st-warn', 'Awaiting payment'], CANCELLED: ['st-muted', 'Cancelled'], PENDING: ['st-warn', 'Awaiting payment check'], VERIFIED: ['st-ok', 'Paid'], COMPLETED: ['st-ok', 'Completed'], REJECTED: ['st-bad', 'Payment rejected'], REFUNDED: ['st-muted', 'Refunded'] };
  function badge(s) { var x = STATUS[s] || ['st-muted', s]; return '<span class="st ' + x[0] + '">' + x[1] + '</span>'; }

  function modal(title, bodyHtml, actions) {
    var w = document.createElement('div');
    w.className = 'modal-wrap';
    w.innerHTML = '<div class="modal" role="dialog" aria-modal="true" aria-label="' + esc(title) + '"><div class="modal-head"><h3>' + esc(title) + '</h3><button class="icon-btn" data-x aria-label="Close">✕</button></div>' +
      '<form class="modal-body">' + bodyHtml + '</form><div class="modal-foot"></div></div>';
    var close = function () { w.remove(); document.removeEventListener('keydown', onKey); };
    var onKey = function (e) { if (e.key === 'Escape') close(); };
    actions.forEach(function (a) {
      var b = document.createElement('button');
      b.className = 'btn btn-sm ' + (a.primary ? 'btn-primary' : 'btn-ghost');
      b.textContent = a.label;
      b.addEventListener('click', function () {
        if (!a.run) return close();
        b.disabled = true;
        Promise.resolve(a.run(w.querySelector('form'))).then(function (keep) { if (keep !== false) close(); })
          .catch(function (e) { S.toast(e.message, 'error'); }).finally(function () { b.disabled = false; });
      });
      w.querySelector('.modal-foot').appendChild(b);
    });
    w.querySelector('form').addEventListener('submit', function (e) { e.preventDefault(); w.querySelector('.modal-foot .btn-primary').click(); });
    w.querySelector('[data-x]').addEventListener('click', close);
    w.addEventListener('mousedown', function (e) { if (e.target === w) close(); });
    document.addEventListener('keydown', onKey);
    document.body.appendChild(w);
    var f = w.querySelector('input, textarea, select, button.btn-primary'); if (f) f.focus();
  }

  // ---------- Tabs ----------
  var TABS = {
    library: { label: 'My library', render: library },
    orders: { label: 'Orders', render: orders },
    wishlist: { label: 'Wishlist', render: wishlist },
    subscription: { label: 'Subscription', render: subscription },
    support: { label: 'Support', render: support },
    settings: { label: 'Account settings', render: settings }
  };

  function drawNav(active) {
    var st = overview.stats;
    var adminLink = user.role === 'ADMIN' ? '<a href="admin/">Admin panel →</a>' : '';
    nav.innerHTML = '<div class="who"><b>' + esc(user.name) + '</b><span class="muted small">' + esc(user.email) + '</span></div>' +
      '<button data-tab="library" class="' + (active === 'library' ? 'on' : '') + '">My library<span class="n">' + st.purchases + '</span></button>' +
      '<button data-tab="orders" class="' + (active === 'orders' ? 'on' : '') + '">Orders' + (st.pending ? '<span class="n">' + st.pending + ' pending</span>' : '') + '</button>' +
      '<button data-tab="wishlist" class="' + (active === 'wishlist' ? 'on' : '') + '">Wishlist<span class="n">' + st.wishlist + '</span></button>' +
      '<button data-tab="subscription" class="' + (active === 'subscription' ? 'on' : '') + '">Subscription</button>' +
      '<button data-tab="support" class="' + (active === 'support' ? 'on' : '') + '">Support</button>' +
      '<button data-tab="settings" class="' + (active === 'settings' ? 'on' : '') + '">Account settings</button>' + adminLink +
      '<button data-logout>Log out</button>';
  }

  function show(tab, extra) {
    if (!TABS[tab]) tab = 'library';
    history.replaceState(null, '', location.pathname + '?tab=' + tab + (extra || ''));
    drawNav(tab);
    page.innerHTML = '<div class="skeleton" style="height:260px"></div>';
    TABS[tab].render();
  }

  nav.addEventListener('click', function (e) {
    var t = e.target.closest('[data-tab]');
    if (t) show(t.dataset.tab);
    // Log out is handled by the shared handler in store.js ([data-logout])
  });

  // ---------- Library ----------
  function library() {
    S.v1('GET', 'account/library').then(function (rows) {
      var st = overview.stats;
      page.innerHTML = '<h1>My library</h1>' +
        '<div class="stats"><div class="panel stat-box"><small>Products owned</small><b>' + st.purchases + '</b></div>' +
        '<div class="panel stat-box"><small>Total spent</small><b>' + S.money(st.spent) + '</b></div>' +
        '<div class="panel stat-box"><small>Pending orders</small><b>' + st.pending + '</b></div>' +
        '<div class="panel stat-box"><small>Wishlist</small><b>' + st.wishlist + '</b></div></div>' +
        (st.pending ? '<div class="notice">⏳ You have ' + st.pending + ' order(s) waiting for a payment check. They appear here as soon as they’re approved.</div>' : '') +
        (rows.length ? '<div class="lib">' + rows.map(function (r) {
          return '<div class="panel lib-item"><a href="' + S.productUrl(r.slug) + '"><img src="' + esc(r.image || 'images/store/cat-default.svg') + '" alt="" data-fallback="images/store/cat-default.svg"></a>' +
            '<div><h3><a href="' + S.productUrl(r.slug) + '">' + esc(r.title) + '</a></h3><span class="small muted">Version ' + esc(r.version) + ' · updated ' + date(r.updated_at) + '</span>' +
            (r.my_rating ? '<div class="stars small">' + '★★★★★'.slice(0, r.my_rating) + '</div>' : '') + '</div>' +
            '<div class="lib-actions">' + (r.has_file ? '<a class="btn btn-primary btn-sm" href="api/v1.php?r=account/download/' + encodeURIComponent(r.id) + '">⬇ Download</a>' : '<span class="small muted">File coming soon</span>') +
            (r.changelog ? '<button class="btn btn-ghost btn-sm" data-changelog="' + esc(r.id) + '">Changelog</button>' : '') +
            '<a class="btn btn-ghost btn-sm" href="' + S.productUrl(r.slug) + '#reviews">' + (r.my_rating ? 'Edit review' : 'Review') + '</a></div></div>';
        }).join('') + '</div>'
          : '<div class="empty"><b>No purchases yet</b>Everything you buy shows up here with downloads and updates.<br><br><a class="btn btn-primary" href="store">Browse the store</a></div>');
      page.onclick = function (e) {
        var c = e.target.closest('[data-changelog]');
        if (!c) return;
        var r = rows.filter(function (x) { return x.id === c.dataset.changelog; })[0];
        modal('Changelog — ' + r.title, '<div class="changelog">' + esc(r.changelog) + '</div>', [{ label: 'Close' }]);
      };
    }).catch(fail);
  }

  // ---------- Orders ----------
  function orders() {
    S.v1('GET', 'account/orders').then(function (rows) {
      page.innerHTML = '<h1>Orders</h1>' + (rows.length ? rows.map(function (o) {
        return '<div class="panel order"><div class="order-head"><span><b class="mono">#' + esc(o.id.slice(0, 8)) + '</b> · ' + date(o.created_at) + ' · ' + esc(o.payment_method === 'LEMONSQUEEZY' ? 'Lemon Squeezy' : (o.payment_method || 'Free')) +
          (o.transaction_id ? ' · <span class="mono">' + esc(o.transaction_id) + '</span>' : '') + '</span>' + badge(o.status) + '</div>' +
          o.items.map(function (i) {
            return '<div class="order-line"><span>' + (i.slug ? '<a href="' + S.productUrl(i.slug) + '">' + esc(i.title) + '</a>' : '<span class="muted">Removed product</span>') + '</span><span>' + S.money(i.price_paid) + '</span></div>';
          }).join('') +
          '<div class="order-line"><b>Total</b><b>' + S.money(o.total_amount) + '</b></div>' +
          (o.status === 'PENDING' ? '<div class="order-note">We’re checking your payment. This usually takes a few hours. ' +
            '<a class="link" href="dashboard/buyer.html?tab=support&new=1&order=' + encodeURIComponent(o.id) + '">Need help with this order?</a></div>' : '') +
          (o.status === 'AWAITING_PAYMENT' ? '<div class="order-note">This order isn’t paid yet.' + (o.admin_note ? ' ' + esc(o.admin_note) : '') +
            '<div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap"><button class="btn btn-primary btn-sm" data-pay="' + esc(o.id) + '">Pay now</button>' +
            '<button class="btn btn-ghost btn-sm" data-cancel="' + esc(o.id) + '">Cancel order</button></div></div>' : '') +
          (o.status === 'REJECTED' && o.admin_note ? '<div class="order-note down">Reason: ' + esc(o.admin_note) + '. <a class="link" href="dashboard/buyer.html?tab=support&new=1&order=' + encodeURIComponent(o.id) + '">Open a ticket</a> if you think this is a mistake.</div>' : '') +
          ((o.status === 'VERIFIED' || o.status === 'COMPLETED') && o.total_amount > 0 ? '<div style="padding:0 18px 14px;text-align:right">' +
            '<button class="btn btn-ghost btn-sm" data-refund="' + esc(o.id) + '">Request refund</button></div>' : '') +
          (o.status === 'REFUNDED' ? '<div class="order-note">This order was refunded. The licence has ended and the download was removed from your library.</div>' : '') +
          '</div>';
      }).join('') : '<div class="empty"><b>No orders yet</b><a class="link-more" href="store">Start shopping →</a></div>');
      page.onclick = function (e) {
        var pay = e.target.closest('[data-pay]'), cancel = e.target.closest('[data-cancel]');
        if (pay) {
          pay.disabled = true;
          S.v1('POST', 'account/orders/' + encodeURIComponent(pay.dataset.pay) + '/pay', {}).then(function (r) {
            return S.openCheckout(r.checkout);
          }).catch(fail).then(function () { pay.disabled = false; });
          return;
        }
        if (cancel) {
          S.v1('POST', 'account/orders/' + encodeURIComponent(cancel.dataset.cancel) + '/cancel', {}).then(function () { S.toast('Order cancelled', 'success'); show('orders'); }).catch(fail);
          return;
        }
        var b = e.target.closest('[data-refund]');
        if (!b) return;
        modal('Request a refund', '<p class="muted small" style="margin-bottom:12px">Tell us what went wrong. Our team reviews every request.</p>' +
          '<label class="field"><span>What’s the problem?</span><textarea class="input" name="reason" rows="4" maxlength="2000" required></textarea></label>',
          [{ label: 'Cancel' }, { label: 'Send request', primary: true, run: function (f) {
            return S.v1('POST', 'account/refunds', { order_id: b.dataset.refund, reason: f.reason.value }).then(function () { S.toast('Refund request sent', 'success'); });
          } }]);
      };
    }).catch(fail);
  }

  // ---------- Wishlist ----------
  function wishlist() {
    S.v1('GET', 'account/wishlist').then(function (rows) {
      page.innerHTML = '<h1>Wishlist</h1>' + (rows.length ? '<div class="lib">' + rows.map(function (r) {
        var price = r.sale_price != null ? r.sale_price : r.price;
        return '<div class="panel lib-item"><a href="' + S.productUrl(r.slug) + '"><img src="' + esc(r.image || 'images/store/cat-default.svg') + '" alt="" data-fallback="images/store/cat-default.svg"></a>' +
          '<div><h3><a href="' + S.productUrl(r.slug) + '">' + esc(r.title) + '</a></h3><b>' + (price ? S.money(price) : '<span class="up">Free</span>') + '</b>' +
          (r.status !== 'PUBLISHED' ? ' <span class="small down">no longer available</span>' : '') + '</div>' +
          '<div class="lib-actions">' + (r.status === 'PUBLISHED' ? '<button class="btn btn-primary btn-sm" data-cart="' + esc(r.id) + '">Add to cart</button>' : '') +
          '<button class="btn btn-ghost btn-sm" data-unwish="' + esc(r.id) + '">Remove</button></div></div>';
      }).join('') + '</div>' : '<div class="empty"><b>Your wishlist is empty</b>Tap the ♥ on any product to save it for later.</div>');
      page.onclick = function (e) {
        var c = e.target.closest('[data-cart]'), u = e.target.closest('[data-unwish]');
        if (c) { var r = rows.filter(function (x) { return x.id === c.dataset.cart; })[0]; S.cart.add(r); }
        if (u) S.v1('POST', 'account/wishlist/' + encodeURIComponent(u.dataset.unwish), { on: false }).then(function () { overview.stats.wishlist--; show('wishlist'); }).catch(fail);
      };
    }).catch(fail);
  }

  // ---------- Support tickets ----------
  var TICKET_CATS = { payment: 'Payment / order', download: 'Download problem', install: 'Installation help', refund: 'Refund', general: 'General question' };
  var TICKET_ST = { open: ['st-warn', 'Waiting for staff'], answered: ['st-ok', 'Staff replied'], closed: ['st-muted', 'Closed'] };
  function tbadge(s) { var x = TICKET_ST[s] || ['st-muted', s]; return '<span class="st ' + x[0] + '">' + x[1] + '</span>'; }
  function time(s) { var d = new Date(String(s || '').replace(' ', 'T')); return isNaN(d) ? '' : d.toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); }

  function support() {
    var q = new URLSearchParams(location.search);
    if (q.get('ticket')) return ticket(q.get('ticket'));
    Promise.all([S.v1('GET', 'account/tickets'), S.v1('GET', 'account/orders').catch(function () { return []; }), S.nav()]).then(function (res) {
      var rows = res[0], myOrders = res[1], discord = (res[2].settings || {}).social_discord;
      page.innerHTML = '<div class="tk-top"><h1>Support</h1><button class="btn btn-primary btn-sm" data-new>+ New ticket</button></div>' +
        '<div class="tk-help panel panel-pad"><div><b>Fastest help: Discord</b><span class="small muted">Open a ticket in our Discord server — we usually reply within minutes when online.</span></div>' +
        (discord ? '<a class="btn btn-sm discord-btn" href="' + esc(discord) + '" target="_blank" rel="noopener">Open Discord ↗</a>' : '') + '</div>' +
        (rows.length ? '<div class="panel tk-list">' + rows.map(function (t) {
          return '<a class="tk-row" href="dashboard/buyer.html?tab=support&ticket=' + encodeURIComponent(t.id) + '" data-open="' + esc(t.id) + '">' +
            '<span class="mono muted">#' + t.number + '</span><span class="tk-subj"><b>' + esc(t.subject) + '</b><small class="muted">' + esc(TICKET_CATS[t.category] || t.category) + ' · ' + t.messages + ' message' + (+t.messages === 1 ? '' : 's') + ' · updated ' + time(t.updated_at) + '</small></span>' + tbadge(t.status) + '</a>';
        }).join('') + '</div>'
          : '<div class="empty"><b>No tickets yet</b>Problem with a payment, download or install? Open a ticket and our team will reply here and by email.</div>');
      page.onclick = function (e) {
        if (e.target.closest('[data-new]')) return newTicket(myOrders);
        var o = e.target.closest('[data-open]');
        if (o && !e.ctrlKey && !e.metaKey) { e.preventDefault(); ticket(o.dataset.open); }
      };
      if (q.get('new')) { history.replaceState(null, '', location.pathname + '?tab=support'); newTicket(myOrders, q.get('order')); }
    }).catch(fail);
  }

  function newTicket(myOrders, orderId) {
    var opts = '<option value="">— Not about a specific order —</option>' + myOrders.map(function (o) {
      return '<option value="' + esc(o.id) + '"' + (o.id === orderId ? ' selected' : '') + '>#' + esc(o.id.slice(0, 8).toUpperCase()) + ' · ' + S.money(o.total_amount) + ' · ' + esc((STATUS[o.status] || [0, o.status])[1]) + '</option>';
    }).join('');
    modal('New support ticket',
      '<label class="field"><span>Topic</span><select class="input" name="category">' + Object.keys(TICKET_CATS).map(function (k) {
        return '<option value="' + k + '"' + (orderId && k === 'payment' ? ' selected' : '') + '>' + TICKET_CATS[k] + '</option>';
      }).join('') + '</select></label>' +
      '<label class="field"><span>Order</span><select class="input" name="order_id">' + opts + '</select></label>' +
      '<label class="field"><span>Subject</span><input class="input" name="subject" maxlength="200" placeholder="e.g. Paid but order still pending"' + (orderId ? ' value="Question about order #' + esc(orderId.slice(0, 8).toUpperCase()) + '"' : '') + '></label>' +
      '<label class="field"><span>Message</span><textarea class="input" name="message" rows="5" maxlength="5000" placeholder="Describe the problem. For payments, include your transaction ID and the email you paid with."></textarea></label>',
      [{ label: 'Cancel' }, { label: 'Open ticket', primary: true, run: function (f) {
        return S.v1('POST', 'account/tickets', { category: f.category.value, order_id: f.order_id.value, subject: f.subject.value.trim(), message: f.message.value.trim() })
          .then(function (r) { S.toast('Ticket #' + r.number + ' opened — we’ll reply by email', 'success'); ticket(r.id); })
          .catch(function (err) { var k = Object.keys(err.fields || {}); throw new Error(k.length ? err.fields[k[0]] : err.message); });
      } }]);
  }

  function ticket(id) {
    history.replaceState(null, '', location.pathname + '?tab=support&ticket=' + encodeURIComponent(id));
    S.v1('GET', 'account/tickets/' + encodeURIComponent(id)).then(function (t) {
      page.innerHTML = '<a class="link-more" href="dashboard/buyer.html?tab=support" data-back>← All tickets</a>' +
        '<div class="tk-top"><h1 style="font-size:24px">' + esc(t.subject) + '</h1>' + tbadge(t.status) + '</div>' +
        '<p class="small muted" style="margin-bottom:16px">Ticket <b class="mono">#' + t.number + '</b> · ' + esc(TICKET_CATS[t.category] || t.category) +
        (t.order_id ? ' · order <span class="mono">#' + esc(t.order_id.slice(0, 8).toUpperCase()) + '</span>' : '') + ' · opened ' + time(t.created_at) + '</p>' +
        '<div class="tk-thread">' + t.messages.map(function (m) {
          return '<div class="tk-msg' + (m.is_staff ? ' staff' : '') + '"><div class="tk-meta"><b>' + (m.is_staff ? 'FiveMDepot support' : esc(m.name || 'You')) + '</b><span class="muted">' + time(m.created_at) + '</span></div><div class="tk-body">' + esc(m.body) + '</div></div>';
        }).join('') + '</div>' +
        '<form class="panel panel-pad tk-reply" id="tkReply"><label class="field"><span>' + (t.status === 'closed' ? 'Reply to reopen this ticket' : 'Your reply') + '</span><textarea class="input" name="message" rows="4" maxlength="5000"></textarea></label>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn-primary btn-sm" type="submit">Send reply</button>' +
        (t.status !== 'closed' ? '<button class="btn btn-ghost btn-sm" type="button" data-close>Mark as solved</button>' : '') + '</div></form>';
      page.onclick = function (e) {
        if (e.target.closest('[data-back]')) { e.preventDefault(); show('support'); return; }
        if (e.target.closest('[data-close]')) S.v1('POST', 'account/tickets/' + encodeURIComponent(t.id) + '/close', {}).then(function () { S.toast('Ticket closed', 'success'); ticket(t.id); }).catch(fail);
      };
      page.onsubmit = function (e) {
        e.preventDefault();
        var f = e.target, btn = f.querySelector('[type=submit]');
        if (f.message.value.trim().length < 2) { S.toast('Write a message first', 'error'); return; }
        btn.disabled = true;
        S.v1('POST', 'account/tickets/' + encodeURIComponent(t.id) + '/reply', { message: f.message.value.trim() })
          .then(function () { S.toast('Reply sent', 'success'); ticket(t.id); }).catch(function (err) { btn.disabled = false; fail(err); });
      };
    }).catch(function (e) { S.toast(e.message, 'error'); show('support'); });
  }

  // ---------- Subscription (pricing page plans) ----------
  var SUB_STATUS = { active: ['st-ok', 'Active'], on_trial: ['st-ok', 'Free trial'], past_due: ['st-warn', 'Payment due'], unpaid: ['st-warn', 'Unpaid'], paused: ['st-muted', 'Paused'], cancelled: ['st-muted', 'Cancelled'], expired: ['st-muted', 'Ended'] };
  function subscription() {
    page.innerHTML = '<h1>Subscription</h1><div class="skeleton" style="height:160px"></div>';
    S.v1('GET', 'account/subscription').then(function (r) {
      if (!r.subscriptions.length) {
        page.innerHTML = '<h1>Subscription</h1><div class="empty"><b>No subscription yet</b>Every plan starts with a free trial.' +
          '<p style="margin-top:14px"><a class="btn btn-primary" href="pricing">See plans</a></p></div>';
        return;
      }
      page.innerHTML = '<h1>Subscription</h1>' + r.subscriptions.map(function (s) {
        var st = SUB_STATUS[s.status] || ['st-muted', s.status];
        var when = s.status === 'cancelled' && s.scheduled_change_at ? 'Access until ' + date(s.scheduled_change_at)
          : s.status === 'expired' ? (s.scheduled_change_at ? 'Ended on ' + date(s.scheduled_change_at) : '')
          : s.status === 'paused' || s.status === 'unpaid' || !s.current_period_end ? ''
          : (s.status === 'on_trial' ? 'First payment on ' : 'Renews on ') + date(s.current_period_end);
        return '<div class="panel panel-pad" style="max-width:560px;margin-bottom:14px"><h2 style="font-size:18px">' + esc(s.plan_name) +
          ' <span class="st ' + st[0] + '">' + st[1] + '</span></h2>' + (when ? '<p class="muted" style="margin-top:6px">' + esc(when) + '</p>' : '') + '</div>';
      }).join('') +
        '<p class="muted small" style="max-width:560px;margin-bottom:14px">Change your card, cancel, or download invoices in Lemon Squeezy’s secure portal.</p>' +
        '<button class="btn btn-primary" id="portalBtn">Manage subscription</button>';
      document.getElementById('portalBtn').onclick = function () {
        var b = this; b.disabled = true;
        S.v1('POST', 'account/subscription/portal', {}).then(function (p) { location.href = p.url; })
          .catch(function (e) { b.disabled = false; fail(e); });
      };
    }).catch(fail);
  }

  // ---------- Settings ----------
  function settings() {
    location.assign('/account/profile');
  }

  function fail(e) { S.toast(e.message, 'error'); if (/log in/i.test(e.message)) location.href = S.loginUrl(); }

  S.me().then(function (u) {
    if (!u) { location.replace(S.loginUrl('dashboard/buyer.html')); return; }
    user = u;
    return S.v1('GET', 'account/overview').then(function (o) {
      overview = o;
      var q0 = new URLSearchParams(location.search), keep = '';
      ['ticket', 'new', 'order'].forEach(function (k) { if (q0.get(k)) keep += '&' + k + '=' + encodeURIComponent(q0.get(k)); });
      show(q0.get('tab') || 'library', keep);
    });
  }).catch(function (e) { page.innerHTML = '<div class="empty"><b>Could not load your account</b>' + esc(e.message) + '</div>'; });
})();
