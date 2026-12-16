/* Shared site chrome: cart badge, cross-tab refresh, and a single toast region. */
(function () {
  'use strict';

  var region = null;

  function ensureRegion() {
    if (region && region.isConnected) return region;
    region = document.createElement('div');
    region.className = 'toast-region';
    region.setAttribute('role', 'status');
    region.setAttribute('aria-live', 'polite');
    document.body.appendChild(region);
    return region;
  }

  function syncCartCount() {
    var count = window.CartStore ? window.CartStore.count() : 0;
    var nodes = document.querySelectorAll('[data-cart-count]');
    Array.prototype.forEach.call(nodes, function (node) {
      node.textContent = count > 99 ? '99+' : String(count);
      node.setAttribute('title', '购物车共 ' + count + ' 件');
    });
  }

  function toast(message, tone) {
    var host = ensureRegion();
    var item = document.createElement('div');
    item.className = 'toast' + (tone === 'error' ? ' toast--error' : '');
    item.setAttribute('role', tone === 'error' ? 'alert' : 'status');
    item.textContent = message;
    host.appendChild(item);
    window.setTimeout(function () {
      item.remove();
    }, 3200);
  }

  window.addEventListener('cart:change', syncCartCount);
  window.addEventListener('storage', function (event) {
    if (event.key === 'sega_cardmaker_cart_v1') syncCartCount();
  });
  document.addEventListener('DOMContentLoaded', syncCartCount);
  syncCartCount();

  window.SiteUI = {
    toast: toast,
    syncCartCount: syncCartCount
  };
})();
