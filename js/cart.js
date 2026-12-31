/* FiveMDepot — Cart. Prices, availability and ownership come from the server on every load. */
(function () {
  'use strict';
  var S = window.Store, esc = S.esc;
  var box = document.getElementById('cart');

  function message(title, text, extra) {
    box.innerHTML = '<div class="empty" role="status"><b>' + title + '</b>' + text + (extra || '') + '</div>';
  }
  function line(i) {
    var state = i.owned ? '<span class="small up">✓ You already own this. It will not be charged.</span>'
      : i.available ? '<span class="small muted">Digital resource</span>'
        : '<span class="small down">Not available to buy right now. Remove it to keep your cart tidy.</span>';
    return '<div class="cart-line"><a href="' + S.productUrl(i.slug) + '"><img src="' + esc(i.image || S.catArt({ slug: 'box' })) + '" alt="" data-fallback="images/store/cat-default.svg"></a>' +
      '<div><h3><a href="' + S.productUrl(i.slug) + '">' + esc(i.title) + '</a></h3>' + state +
      '<br><button class="rm" data-rm="' + esc(i.id) + '" aria-label="Remove ' + esc(i.title) + '">Remove</button></div>' +
      '<b style="font-size:17px">' + (i.available && !i.owned ? esc(i.priceText) : '') + '</b></div>';
  }
  function draw(q) {
    box.innerHTML = '<div class="cart-grid"><div class="panel">' + q.lines.map(line).join('') + '</div>' +
      '<aside class="panel panel-pad summary"><h2 style="font-size:18px;margin-bottom:12px">Order summary</h2>' +
      (q.buyable
        ? '<div class="sum-row total"><span>Total</span><span>' + esc(q.total) + '</span></div>' +
          '<p class="small muted" style="margin:8px 0 14px">Tax is added at checkout where it applies.</p>' +
          '<a class="btn btn-primary btn-lg btn-block" href="account/checkout">Checkout</a>' +
          '<p class="small muted" style="text-align:center;margin-top:12px">Payment, tax and receipts are handled by Tebex.</p>'
        : '<p class="small muted">Nothing in your cart can be bought right now.</p>' +
          (q.lines.some(function (i) { return i.owned; }) ? '<a class="link-more" href="account/library">Go to your library →</a>' : '')) +
      '</aside></div>';
  }
  function load() {
    if (!S.cart.items().length) {
      message('Your cart is empty', 'Find scripts, maps, vehicles and server packs for your server.', '<br><br><a class="btn btn-primary" href="store">Browse the store</a>');
      return;
    }
    S.nav().then(function () {
      if (!S.isOpen()) {
        message('Checkout is not open yet', 'This is a catalogue preview. Your cart stays saved in this browser.', '<br><br><a class="btn btn-primary" href="store">Browse the store</a>');
        return;
      }
      return S.cart.quote().then(function (q) { if (q.key === S.cart.key()) draw(q); });
    }).catch(function () {
      message('Could not load your cart', 'Current prices could not be checked.', '<br><br><button class="btn btn-primary" data-retry>Try again</button>');
    });
  }

  box.addEventListener('click', function (e) {
    var rm = e.target.closest('[data-rm]');
    if (rm) { S.cart.remove(rm.dataset.rm); load(); box.setAttribute('tabindex', '-1'); box.focus(); }
    if (e.target.closest('[data-retry]')) load();
  });
  window.addEventListener('storage', function (e) { if (e.key === 'fivemdepot-cart') load(); });
  load();
})();
