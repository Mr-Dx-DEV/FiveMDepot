/* FiveMDepot — old checkout address. Buying happens on the account pages, which hold the session. */
(function () {
  'use strict';
  var S = window.Store;
  S.nav().then(function () {
    if (S.isOpen()) { location.replace('account/checkout'); return; }
    document.getElementById('checkout').innerHTML = '<div class="empty" role="status"><b>Checkout is not open yet</b>This is a catalogue preview. ' +
      '<a class="link-more" href="store">Browse the store →</a></div>';
  });
})();
