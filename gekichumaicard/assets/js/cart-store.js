/* Cross-game cart store. One localStorage key, one line per game + card ID + physical card number + print variant. */
(function () {
  'use strict';

  var KEY = 'sega_cardmaker_cart_v1';
  var SHIPPING_KEY = 'sega_cardmaker_shipping_v1';
  var MAX_QTY = 99;
  var memory = [];
  var VARIANT_FIELDS = [
    'passId', 'ratingMode', 'rating', 'username', 'friendCode',
    'mu3KaikaMode', 'mu3ShowKaika', 'mu3ShowRarity', 'mu3ShowSkill', 'mu3ShowCharaName', 'mu3ShowGrade',
    'mu3ShowUserName', 'mu3ShowQrCode', 'mu3ShowMaxAttack', 'mu3ShowStars',
    'mu3StarCount', 'mu3SpecialPrint'
  ];
  var TEXT_FIELDS = [
    'gameTitle', 'gameSlug', 'cardName', 'category', 'difficulty',
    'thumbBg', 'thumbChara', 'thumbFrame',
    'passId', 'passName', 'ratingMode', 'rating', 'username', 'friendCode',
    'uniqueId', 'versionName', 'area',
    'mu3KaikaMode', 'mu3ShowKaika', 'mu3ShowRarity', 'mu3ShowSkill', 'mu3ShowCharaName', 'mu3ShowGrade',
    'mu3ShowUserName', 'mu3ShowQrCode', 'mu3ShowMaxAttack', 'mu3ShowStars',
    'mu3StarCount', 'mu3SpecialPrint'
  ];

  function text(value) {
    return String(value == null ? '' : value).trim();
  }

  function normalizeNumber(value) {
    return String(value == null ? '' : value).replace(/\D/g, '');
  }

  /* DX rating is displayed as five digits, so keep it a string and preserve leading zeros. */
  function normalizeRating(value) {
    var digits = normalizeNumber(value);
    if (!digits) return '';
    while (digits.length < 5) digits = '0' + digits;
    return digits;
  }

  function normalizeRatingMode(value) {
    var mode = text(value).toLowerCase();
    return mode === 'b50' || mode === 'b40' ? mode : '';
  }

  function normalizeKaikaMode(value) {
    var mode = text(value).toLowerCase();
    return mode === 'normal' || mode === 'kaika' || mode === 'chokaika' ? mode : '';
  }

  function normalizeFlag(value) {
    var upper = text(value).toUpperCase();
    return upper === 'TRUE' || upper === 'FALSE' ? upper : '';
  }

  function defaultGameTitle(game) {
    if (game === 'maimai') return 'maimai DX';
    if (game === 'chunithm') return 'CHUNITHM';
    return game;
  }

  /* Same physical card + same print variant shares one cart line; the variant keeps
     cards for different passes / rating modes / players apart. */
  function variantKey(item) {
    return VARIANT_FIELDS
      .map(function (field) { return text(item[field]); })
      .filter(Boolean)
      .join('|');
  }

  function itemKey(item) {
    return [item.game, item.cardId, item.cardNumber, variantKey(item)].join('|');
  }

  function normalizeItem(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var game = text(raw.game);
    var cardId = text(raw.cardId);
    var cardNumber = normalizeNumber(raw.cardNumber);
    if (!game || !cardId || cardNumber.length !== 20) return null;
    var item = {
      key: '',
      game: game,
      gameTitle: text(raw.gameTitle) || defaultGameTitle(game),
      gameSlug: text(raw.gameSlug) || game,
      cardId: cardId,
      cardName: text(raw.cardName),
      category: text(raw.category),
      difficulty: text(raw.difficulty),
      cardNumber: cardNumber,
      unitPrice: Math.max(0, Number(raw.unitPrice) || 0),
      quantity: Math.max(1, Math.min(MAX_QTY, parseInt(raw.quantity, 10) || 1)),
      thumbBg: text(raw.thumbBg),
      thumbChara: text(raw.thumbChara),
      thumbFrame: text(raw.thumbFrame),
      passId: text(raw.passId),
      passName: text(raw.passName),
      ratingMode: normalizeRatingMode(raw.ratingMode),
      rating: normalizeRating(raw.rating),
      username: text(raw.username),
      friendCode: text(raw.friendCode),
      uniqueId: text(raw.uniqueId),
      versionName: text(raw.versionName),
      area: text(raw.area),
      mu3KaikaMode: normalizeKaikaMode(raw.mu3KaikaMode),
      mu3ShowKaika: normalizeFlag(raw.mu3ShowKaika),
      mu3ShowRarity: normalizeFlag(raw.mu3ShowRarity),
      mu3ShowSkill: normalizeFlag(raw.mu3ShowSkill),
      mu3ShowCharaName: normalizeFlag(raw.mu3ShowCharaName),
      mu3ShowGrade: normalizeFlag(raw.mu3ShowGrade),
      mu3ShowUserName: normalizeFlag(raw.mu3ShowUserName),
      mu3ShowQrCode: normalizeFlag(raw.mu3ShowQrCode),
      mu3ShowMaxAttack: normalizeFlag(raw.mu3ShowMaxAttack),
      mu3ShowStars: normalizeFlag(raw.mu3ShowStars),
      mu3StarCount: normalizeNumber(raw.mu3StarCount),
      mu3SpecialPrint: normalizeFlag(raw.mu3SpecialPrint)
    };
    item.key = itemKey(item);
    return item;
  }

  function refresh(target, source) {
    TEXT_FIELDS.forEach(function (field) {
      if (source[field]) target[field] = source[field];
    });
    target.unitPrice = source.unitPrice;
    target.key = itemKey(target);
  }

  function mergeInto(target, source) {
    target.quantity = Math.min(MAX_QTY, target.quantity + source.quantity);
    refresh(target, source);
  }

  function dedupe(items) {
    var map = {};
    var order = [];
    items.forEach(function (raw) {
      var item = normalizeItem(raw);
      if (!item) return;
      if (map[item.key]) mergeInto(map[item.key], item);
      else {
        map[item.key] = item;
        order.push(item.key);
      }
    });
    return order.map(function (key) { return map[key]; });
  }

  function read() {
    try {
      var raw = window.localStorage.getItem(KEY);
      if (!raw) return memory.slice();
      var parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return memory.slice();
      memory = dedupe(parsed);
      return memory.slice();
    } catch (error) {
      return memory.slice();
    }
  }

  function emit() {
    var items = read();
    var count = items.reduce(function (sum, item) { return sum + item.quantity; }, 0);
    var subtotal = items.reduce(function (sum, item) { return sum + item.quantity * item.unitPrice; }, 0);
    window.dispatchEvent(new CustomEvent('cart:change', {
      detail: { count: count, subtotal: subtotal, items: items }
    }));
  }

  function write(items) {
    memory = dedupe(items);
    try {
      window.localStorage.setItem(KEY, JSON.stringify(memory));
    } catch (error) {
      /* localStorage can be unavailable in private or file contexts; memory still works. */
    }
    emit();
    return memory.slice();
  }

  function add(raw) {
    var item = normalizeItem(raw);
    if (!item) return { ok: false, reason: 'invalid' };
    var items = read();
    var found = items.find(function (entry) { return entry.key === item.key; });
    if (found) mergeInto(found, item);
    else items.push(item);
    var saved = write(items);
    return {
      ok: true,
      item: saved.find(function (entry) { return entry.key === item.key; }) || null,
      count: saved.reduce(function (sum, entry) { return sum + entry.quantity; }, 0)
    };
  }

  function updateQuantity(key, quantity) {
    var next = parseInt(quantity, 10) || 0;
    var items = read().map(function (item) {
      if (item.key !== key) return item;
      item.quantity = Math.max(0, Math.min(MAX_QTY, next));
      return item;
    }).filter(function (item) { return item.quantity > 0; });
    return write(items);
  }

  function remove(key) {
    return write(read().filter(function (item) { return item.key !== key; }));
  }

  function clear() {
    return write([]);
  }

  function count() {
    return read().reduce(function (sum, item) { return sum + item.quantity; }, 0);
  }

  function subtotal() {
    return read().reduce(function (sum, item) { return sum + item.quantity * item.unitPrice; }, 0);
  }

  function loadShipping() {
    try {
      var raw = window.localStorage.getItem(SHIPPING_KEY);
      if (!raw) return { name: '', phone: '', address: '' };
      var parsed = JSON.parse(raw);
      return {
        name: String(parsed.name || ''),
        phone: String(parsed.phone || ''),
        address: String(parsed.address || '')
      };
    } catch (error) {
      return { name: '', phone: '', address: '' };
    }
  }

  function saveShipping(value) {
    var shipping = {
      name: String((value && value.name) || '').trim(),
      phone: String((value && value.phone) || '').trim(),
      address: String((value && value.address) || '').trim()
    };
    try {
      window.localStorage.setItem(SHIPPING_KEY, JSON.stringify(shipping));
    } catch (error) {
      /* no-op */
    }
    return shipping;
  }

  function formatCardNumber(value) {
    return normalizeNumber(value).replace(/(\d{4})(?=\d)/g, '$1 ');
  }

  window.addEventListener('storage', function (event) {
    if (event.key === KEY) emit();
  });

  window.CartStore = {
    KEY: KEY,
    SHIPPING_KEY: SHIPPING_KEY,
    MAX_QTY: MAX_QTY,
    all: read,
    add: add,
    updateQuantity: updateQuantity,
    remove: remove,
    clear: clear,
    count: count,
    subtotal: subtotal,
    loadShipping: loadShipping,
    saveShipping: saveShipping,
    formatCardNumber: formatCardNumber
  };
})();
