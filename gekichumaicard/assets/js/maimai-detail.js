/* maimai DX card customiser: live blueprint preview, validation, cart payload. */
(function () {
  'use strict';

  var els = {
    preview: document.getElementById('card-preview'),
    loading: document.getElementById('detail-loading'),
    root: document.getElementById('detail-root'),
    error: document.getElementById('detail-error'),
    errorText: document.getElementById('detail-error-text'),
    name: document.getElementById('detail-name'),
    versionBadge: document.getElementById('detail-version'),
    passBadge: document.getElementById('detail-pass'),
    id: document.getElementById('detail-id'),
    area: document.getElementById('detail-area'),
    unique: document.getElementById('detail-unique'),
    price: document.getElementById('detail-price'),
    versionStat: document.getElementById('detail-version-stat'),
    areaStat: document.getElementById('detail-area-stat'),
    uniqueStat: document.getElementById('detail-unique-stat'),
    ratingInput: document.getElementById('rating-input'),
    ratingError: document.getElementById('rating-error'),
    ratingTier: document.getElementById('rating-tier'),
    usernameInput: document.getElementById('username-input'),
    usernameError: document.getElementById('username-error'),
    friendInput: document.getElementById('friend-code'),
    friendError: document.getElementById('friend-error'),
    cardInput: document.getElementById('card-number'),
    cardError: document.getElementById('card-error'),
    qtyInput: document.getElementById('qty-input'),
    qtyMinus: document.getElementById('qty-minus'),
    qtyPlus: document.getElementById('qty-plus'),
    lineTotal: document.getElementById('line-total'),
    addCart: document.getElementById('add-cart'),
    success: document.getElementById('add-success')
  };

  var TIER_CN = {
    White: '白', Blue: '蓝', Green: '绿', Yellow: '黄', Red: '红',
    Purple: '紫', Bronze: '铜', Silver: '银', Gold: '金',
    Platinum: '白金', Rainbow: '彩虹'
  };

  var card = null;
  var qty = 1;
  var drawFrame = 0;
  var composing = false;
  var DEFAULT_USERNAME = (window.MaiCard && window.MaiCard.DEFAULT_USERNAME) || 'maimaiDX';
  var state = {
    passId: 'gold',
    ratingMode: 'b50',
    rating: '',
    username: '',
    friendCode: '',
    cardNumber: ''
  };

  function setError(node, message) {
    if (!node) return;
    node.textContent = message || '';
    node.hidden = !message;
  }

  function clearErrors() {
    setError(els.ratingError, '');
    setError(els.usernameError, '');
    setError(els.friendError, '');
    setError(els.cardError, '');
  }

  function usernameError(value) {
    if (!value) return '请输入用户名。';
    if (!value.trim()) return '用户名不能只由空格组成。';
    if (Array.from(value).length > 8) return '用户名最多 8 个字符。';
    if (/[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/.test(value)) return '用户名不能包含汉字。';
    if (!/^[\x20-\x7e\u2190-\u21ff\u25a0-\u25ff\u2600-\u27bf\u3000-\u303f\u3040-\u309f\u30a0-\u30ff\uff01-\uff5e\uff66-\uff9f]+$/.test(value)) {
      return '仅支持英文、数字、平假名、片假名、空格与符号。';
    }
    return '';
  }

  function currentPass() {
    return window.MaiData ? window.MaiData.passById(state.passId) : null;
  }

  function currentPrice() {
    return window.MaiData ? Number(window.MaiData.PRICE) || 6 : 6;
  }

  var PASS_OPTIONS = {
    b50: ['gold', 'freedom'],
    b40: ['goldOld', 'silver', 'bronze']
  };

  function syncPassOptions() {
    var allowed = PASS_OPTIONS[state.ratingMode] || PASS_OPTIONS.b50;
    Array.prototype.forEach.call(document.querySelectorAll('[data-pass-option]'), function (label) {
      var id = label.getAttribute('data-pass-option');
      label.hidden = allowed.indexOf(id) === -1;
    });
    if (allowed.indexOf(state.passId) === -1) state.passId = allowed[0];
    var modeInput = document.querySelector('input[name="rating-mode"][value="' + state.ratingMode + '"]');
    if (modeInput) modeInput.checked = true;
    var input = document.querySelector('input[name="pass"][value="' + state.passId + '"]');
    if (input) input.checked = true;
  }

  function previewState() {
    return {
      passId: state.passId,
      ratingMode: state.ratingMode,
      rating: state.rating,
      username: state.username,
      friendCode: state.friendCode,
      cardNumber: state.cardNumber
    };
  }

  function drawPreview() {
    if (!card || !window.MaiCard || typeof window.MaiCard.render !== 'function') return;
    window.MaiCard.render(els.preview, card, {
      detail: true,
      state: previewState(),
      holo: true,
      sample: false
    });
  }

  function schedulePreview() {
    if (drawFrame) window.cancelAnimationFrame(drawFrame);
    if (window.requestAnimationFrame) {
      drawFrame = window.requestAnimationFrame(function () {
        drawFrame = 0;
        drawPreview();
      });
    } else {
      drawPreview();
    }
  }

  function updatePassBadge() {
    var pass = currentPass();
    if (!pass) return;
    els.passBadge.textContent = pass.name + (pass.sub ? ' · ' + pass.sub : '');
  }

  function updateTier() {
    if (!window.MaiData) return;
    var tier = window.MaiData.ratingTier(state.ratingMode, state.rating || '0');
    var cn = TIER_CN[tier.label] || tier.label;
    els.ratingTier.textContent = cn + ' · ' + tier.label;
    els.ratingTier.style.color = tier.color;
  }

  function setQty(next) {
    var parsed = parseInt(next, 10);
    if (!isFinite(parsed)) parsed = 1;
    qty = Math.min(99, Math.max(1, parsed));
    els.qtyInput.value = String(qty);
    els.lineTotal.textContent = '￥' + String(qty * currentPrice());
  }

  function syncUsername() {
    var next = Array.from(els.usernameInput.value).slice(0, 8).join('');
    if (els.usernameInput.value !== next) els.usernameInput.value = next;
    state.username = next;
    setError(els.usernameError, '');
    schedulePreview();
  }

  function restoreDefaultUsername() {
    if (!state.username || state.username.trim()) return;
    state.username = DEFAULT_USERNAME;
    els.usernameInput.value = DEFAULT_USERNAME;
    setError(els.usernameError, '');
    schedulePreview();
  }

  function syncRating() {
    state.rating = window.MaiData ? window.MaiData.digits(els.ratingInput.value, 5) : '';
    if (els.ratingInput.value !== state.rating) els.ratingInput.value = state.rating;
    setError(els.ratingError, '');
    updateTier();
    schedulePreview();
  }

  function syncFriend() {
    state.friendCode = window.MaiData ? window.MaiData.digits(els.friendInput.value, 15) : '';
    if (els.friendInput.value !== state.friendCode) els.friendInput.value = state.friendCode;
    setError(els.friendError, '');
    schedulePreview();
  }

  function groupCardNumber(value) {
    return String(value || '').replace(/\D/g, '').slice(0, 20).replace(/(\d{4})(?=\d)/g, '$1 ');
  }

  function syncCardNumber() {
    var input = els.cardInput;
    var raw = input.value;
    var caret = raw.length;
    try { caret = input.selectionStart; } catch (error) { caret = raw.length; }
    var digitsBefore = raw.slice(0, Math.max(0, caret)).replace(/\D/g, '').length;
    var digits = window.MaiData ? window.MaiData.digits(raw, 20) : '';
    state.cardNumber = digits;
    if (input.value !== digits) {
      input.value = digits;
      var position = Math.min(digitsBefore, digits.length);
      try { input.setSelectionRange(position, position); } catch (error) { /* ignore */ }
    }
    setError(els.cardError, '');
    schedulePreview();
  }

  function formatCardInput() {
    if (!els.cardInput) return;
    els.cardInput.value = groupCardNumber(els.cardInput.value);
  }

  function validate() {
    var errors = [];
    restoreDefaultUsername();

    if (state.cardNumber.length !== 20) {
      errors.push({
        node: els.cardError,
        message: '卡号需为 20 位数字，当前 ' + state.cardNumber.length + ' 位。',
        focus: els.cardInput
      });
    }

    if (!state.rating) {
      errors.push({ node: els.ratingError, message: '请输入 DX Rating。', focus: els.ratingInput });
    }

    var userMessage = usernameError(state.username);
    if (userMessage) {
      errors.push({ node: els.usernameError, message: userMessage, focus: els.usernameInput });
    }

    return errors;
  }

  function applyErrors(errors) {
    clearErrors();
    if (!errors.length) return;
    errors.forEach(function (item) {
      setError(item.node, item.message);
    });
    var first = errors[0].focus;
    if (first && typeof first.focus === 'function') {
      first.focus();
      if (typeof first.scrollIntoView === 'function') {
        first.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  }

  function addToCart() {
    if (!card || !window.CartStore) return;
    var errors = validate();
    if (errors.length) {
      applyErrors(errors);
      els.success.hidden = true;
      return;
    }

    clearErrors();
    var pass = currentPass();
    var passLabel = pass ? (pass.sub ? pass.name + ' (' + pass.sub + ')' : pass.name) : 'Gold';
    var payload = {
      game: 'maimai',
      gameTitle: 'maimai DX',
      gameSlug: 'maimai',
      cardId: card.id,
      cardName: card.name,
      category: passLabel,
      difficulty: passLabel,
      cardNumber: state.cardNumber,
      unitPrice: currentPrice(),
      quantity: qty,
      thumbBg: window.MaiData.baseUrl(card, state.passId),
      thumbChara: card.chara,
      thumbFrame: window.MaiData.frameUrl(state.passId),
      passId: state.passId,
      passName: passLabel,
      ratingMode: state.ratingMode,
      rating: window.MaiData.formatRating(state.rating),
      username: state.username,
      friendCode: state.friendCode,
      uniqueId: window.MaiData.uniqueIdText(card),
      versionName: card.versionName,
      area: card.area
    };

    var result;
    try {
      result = window.CartStore.add(payload);
    } catch (error) {
      result = { ok: false, error: error };
    }

    if (!result || !result.ok) {
      els.success.hidden = false;
      els.success.textContent = '加入购物车失败，请重试或检查浏览器存储权限。';
      return;
    }

    var added = result.item && result.item.quantity ? result.item.quantity : qty;
    els.success.hidden = false;
    els.success.textContent = '已加入购物车：' + card.name + ' · ' + passLabel
      + ' · ' + window.MaiData.displayRating(state.rating) + ' · ' + state.username
      + ' × ' + added + '。';
    if (window.SiteUI && typeof window.SiteUI.toast === 'function') {
      window.SiteUI.toast('已加入购物车');
    }
  }

  function fillCard() {
    if (!card) return;
    els.name.textContent = card.name;
    els.versionBadge.textContent = card.versionName;
    els.id.textContent = card.dirId;
    els.area.textContent = card.area;
    els.unique.textContent = window.MaiData.uniqueIdText(card);
    els.price.textContent = '￥' + String(currentPrice());
    els.versionStat.textContent = card.versionName;
    els.areaStat.textContent = card.area;
    els.uniqueStat.textContent = window.MaiData.uniqueIdText(card);
    els.lineTotal.textContent = '￥' + String(currentPrice());
    syncPassOptions();
    updatePassBadge();
    updateTier();
    document.title = card.name + ' · maimai DX · 印卡图鉴';
  }

  function showError(message) {
    els.loading.hidden = true;
    els.root.hidden = true;
    els.error.hidden = false;
    if (message) els.errorText.textContent = message;
  }

  function bindEvents() {
    Array.prototype.forEach.call(document.querySelectorAll('input[name="pass"]'), function (input) {
      input.addEventListener('change', function () {
        if (!input.checked) return;
        state.passId = input.value;
        updatePassBadge();
        schedulePreview();
      });
    });

    Array.prototype.forEach.call(document.querySelectorAll('input[name="rating-mode"]'), function (input) {
      input.addEventListener('change', function () {
        if (!input.checked) return;
        state.ratingMode = input.value === 'b40' ? 'b40' : 'b50';
        syncPassOptions();
        updatePassBadge();
        updateTier();
        schedulePreview();
      });
    });

    els.usernameInput.addEventListener('compositionstart', function () {
      composing = true;
    });
    els.usernameInput.addEventListener('compositionend', function () {
      composing = false;
      syncUsername();
    });
    els.usernameInput.addEventListener('input', function () {
      if (composing) return;
      syncUsername();
    });
    els.usernameInput.addEventListener('blur', restoreDefaultUsername);

    els.ratingInput.addEventListener('input', syncRating);
    els.friendInput.addEventListener('input', syncFriend);
    els.cardInput.addEventListener('focus', syncCardNumber);
    els.cardInput.addEventListener('input', syncCardNumber);
    els.cardInput.addEventListener('blur', formatCardInput);

    els.qtyMinus.addEventListener('click', function () { setQty(qty - 1); });
    els.qtyPlus.addEventListener('click', function () { setQty(qty + 1); });
    els.qtyInput.addEventListener('input', function () {
      var parsed = parseInt(els.qtyInput.value, 10);
      if (isFinite(parsed) && parsed >= 1 && parsed <= 99) {
        qty = parsed;
        els.lineTotal.textContent = '￥' + String(qty * currentPrice());
      }
    });
    els.qtyInput.addEventListener('change', function () { setQty(els.qtyInput.value); });
    els.qtyInput.addEventListener('blur', function () { setQty(els.qtyInput.value); });

    els.addCart.addEventListener('click', addToCart);
  }

  function init() {
    bindEvents();

    if (!window.MaiData) {
      showError('未加载数据模块，请检查 maimai-data.js。');
      return;
    }

    var params;
    try {
      params = new URLSearchParams(window.location.search);
    } catch (error) {
      params = null;
    }
    var raw = params ? (params.get('id') || '') : '';
    var digits = raw.replace(/\D/g, '');
    if (!digits) {
      showError('链接缺少卡片 ID。请从 maimai DX 图鉴列表重新进入。');
      return;
    }

    window.MaiData.load().then(function (list) {
      var wanted = String(Number(digits));
      var found = null;
      for (var i = 0; i < list.length; i += 1) {
        if (list[i].id === wanted || list[i].dirId === digits) {
          found = list[i];
          break;
        }
      }

      if (!found) {
        showError('卡片 ID ' + digits + ' 不在当前数据中。请从图鉴列表重新进入。');
        return;
      }

      card = found;
      fillCard();
      setQty(1);
      els.loading.hidden = true;
      els.root.hidden = false;
      drawPreview();
    }).catch(function (error) {
      showError('数据读取失败：' + (error && error.message ? error.message : String(error))
        + '。请确认 Web 目录通过本地服务器打开，且 assets/data/maimai-cards.json 已生成。');
    });
  }

  try {
    init();
  } catch (error) {
    showError(error && error.message ? error.message : String(error));
  }
})();
