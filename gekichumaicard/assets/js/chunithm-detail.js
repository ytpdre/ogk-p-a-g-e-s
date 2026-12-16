/* CHUNITHM detail: read the build-time card index, render all layers, add to the shared cart. */
(function () {
  'use strict';

  var meta = window.CHU_META;
  var root = document.getElementById('detail-root');
  var loadingBox = document.getElementById('detail-loading');
  var errorPanel = document.getElementById('detail-error');
  var errorText = document.getElementById('detail-error-text');
  var preview = document.getElementById('card-preview');
  var nameNode = document.getElementById('detail-name');
  var idNode = document.getElementById('detail-id');
  var categoryNode = document.getElementById('detail-category');
  var difficultyNode = document.getElementById('detail-difficulty');
  var priceNode = document.getElementById('detail-price');
  var unitPriceNode = document.getElementById('unit-price');
  var missNode = document.getElementById('detail-miss');
  var comboNode = document.getElementById('detail-combo');
  var chainNode = document.getElementById('detail-chain');
  var skillName = document.getElementById('detail-skill-name');
  var skillText = document.getElementById('detail-skill-text');
  var cardNumberInput = document.getElementById('card-number');
  var cardError = document.getElementById('card-error');
  var qtyInput = document.getElementById('qty-input');
  var qtyMinus = document.getElementById('qty-minus');
  var qtyPlus = document.getElementById('qty-plus');
  var lineTotal = document.getElementById('line-total');
  var addButton = document.getElementById('add-cart');
  var addSuccess = document.getElementById('add-success');
  var unitPrice = 3;
  var CARD_NUMBER_MAX = 20;
  var currentCard = null;
  var previewCard = null;
  var wired = false;

  function formatId(value) {
    var text = String(value || '').replace(/\D/g, '');
    return text.replace(/(\d{4})(?=\d)/g, '$1 ');
  }

  function stripCardInput() {
    if (!cardNumberInput) return '';
    var raw = cardNumberInput.value;
    var caret = raw.length;
    try { caret = cardNumberInput.selectionStart; } catch (error) { caret = raw.length; }
    var digitsBefore = raw.slice(0, Math.max(0, caret)).replace(/\D/g, '').length;
    var digits = raw.replace(/\D/g, '').slice(0, CARD_NUMBER_MAX);
    if (cardNumberInput.value !== digits) {
      cardNumberInput.value = digits;
      var position = Math.min(digitsBefore, digits.length);
      try { cardNumberInput.setSelectionRange(position, position); } catch (error) { /* ignore */ }
    }
    return digits;
  }

  function formatCardInput() {
    if (!cardNumberInput) return;
    cardNumberInput.value = formatId(cardNumberInput.value.replace(/\D/g, '').slice(0, CARD_NUMBER_MAX));
  }

  function difficultyKey(value) {
    return String(value || '').toLowerCase();
  }

  function getCardId() {
    var params;
    try {
      params = new URLSearchParams(window.location.search);
    } catch (error) {
      return '';
    }
    return (params.get('id') || '').replace(/\D/g, '');
  }

  function showError(message) {
    root.hidden = true;
    loadingBox.hidden = true;
    errorPanel.hidden = false;
    if (message) errorText.textContent = message;
  }

  function quantity() {
    var value = parseInt(qtyInput.value, 10);
    if (!value || value < 1) value = 1;
    if (value > 99) value = 99;
    qtyInput.value = String(value);
    return value;
  }

  function updateTotal() {
    lineTotal.textContent = '￥' + (unitPrice * quantity());
  }

  function setCardNumberError(message) {
    if (message) {
      cardError.textContent = message;
      cardError.hidden = false;
    } else {
      cardError.textContent = '';
      cardError.hidden = true;
    }
  }

  function fill(card) {
    currentCard = card;
    document.title = card.charaName + ' · 中二节奏 · 印卡图鉴';
    nameNode.textContent = card.charaName;
    idNode.textContent = formatId(card.id);
    categoryNode.textContent = card.category;
    difficultyNode.textContent = card.difficulty;
    difficultyNode.className = 'badge badge--' + difficultyKey(card.difficulty);
    priceNode.textContent = '￥' + unitPrice;
    if (unitPriceNode) unitPriceNode.textContent = '￥' + unitPrice;
    missNode.textContent = String(card.miss);
    comboNode.textContent = String(card.combo);
    chainNode.textContent = String(card.chain);
    skillName.textContent = card.skillName;
    skillText.textContent = card.skillText;

    preview.textContent = '';
    previewCard = window.ChuCard.render(preview, card, { detail: true, cardNumber: cardNumberInput.value });

    root.hidden = false;
    loadingBox.hidden = true;
    errorPanel.hidden = true;
    updateTotal();
  }

  function addToCart() {
    if (!currentCard) return;
    if (!window.CartStore || typeof window.CartStore.add !== 'function') {
      setCardNumberError('购物车模块未加载，请刷新页面后重试。');
      return;
    }

    var digits = cardNumberInput.value.replace(/\D/g, '');
    if (digits.length !== CARD_NUMBER_MAX) {
      setCardNumberError('请输入完整的 20 位卡号，当前为 ' + digits.length + ' 位。');
      cardNumberInput.focus();
      return;
    }

    setCardNumberError('');
    var qty = quantity();
    var result = window.CartStore.add({
      game: 'chunithm',
      gameTitle: 'CHUNITHM',
      gameSlug: 'chunithm',
      cardId: currentCard.id,
      cardName: currentCard.charaName,
      category: currentCard.category,
      difficulty: currentCard.difficulty,
      cardNumber: digits,
      unitPrice: unitPrice,
      quantity: qty,
      thumbBg: currentCard.bg,
      thumbChara: currentCard.chara
    });

    if (!result.ok) {
      setCardNumberError('购物车写入失败，请检查浏览器是否允许本地存储。');
      return;
    }

    addSuccess.textContent = '已加入购物车，当前共 ' + result.count + ' 件。';
    addSuccess.hidden = false;
    if (window.SiteUI && typeof window.SiteUI.toast === 'function') {
      window.SiteUI.toast('已加入购物车 · 共 ' + result.count + ' 件');
    }
  }

  function wire() {
    if (wired) return;
    wired = true;

    qtyMinus.addEventListener('click', function () {
      qtyInput.value = String(Math.max(1, quantity() - 1));
      updateTotal();
    });

    qtyPlus.addEventListener('click', function () {
      qtyInput.value = String(Math.min(99, quantity() + 1));
      updateTotal();
    });

    qtyInput.addEventListener('input', updateTotal);
    qtyInput.addEventListener('blur', updateTotal);

    cardNumberInput.addEventListener('focus', stripCardInput);
    cardNumberInput.addEventListener('input', function () {
      var digits = stripCardInput();
      if (previewCard && typeof previewCard.__setCardNumber === 'function') {
        previewCard.__setCardNumber(digits);
      }
      setCardNumberError('');
      addSuccess.hidden = true;
    });
    cardNumberInput.addEventListener('blur', formatCardInput);

    addButton.addEventListener('click', addToCart);
  }

  function init() {
    if (!meta) {
      showError('图鉴元数据未加载，请返回图鉴页刷新。');
      return;
    }

    unitPrice = Number(meta.price) || 3;
    priceNode.textContent = '￥' + unitPrice;
    if (unitPriceNode) unitPriceNode.textContent = '￥' + unitPrice;

    if (!window.ChuData || typeof window.ChuData.loadOne !== 'function') {
      showError('数据模块未加载，请刷新页面后重试。');
      return;
    }

    var id = getCardId();
    if (!/^\d{8}$/.test(id)) {
      showError('链接缺少有效的 8 位卡片 ID。请从图鉴列表重新进入。');
      return;
    }

    window.ChuData.loadOne(id).then(function (card) {
      if (!card) {
        showError('没有找到卡片 ID ' + formatId(id) + ' 的卡面数据。请从图鉴列表重新进入。');
        return;
      }
      wire();
      fill(card);
    }).catch(function (error) {
      var message = error && error.message ? error.message : String(error);
      showError('读取卡面数据失败：' + message + '。请确认 Web 目录通过本地服务器打开，且 assets/data/chunithm-cards.json 已生成。');
    });
  }

  try {
    init();
  } catch (error) {
    showError(error && error.message ? error.message : String(error));
  }
})();
