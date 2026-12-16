/* O.N.G.E.K.I. detail: read the card + its skills from the build-time JSON index
   (assets/data/mu3-cards.json + mu3-skills.json), compose the card, wire the
   display toggles, then add the configured print to the cart. */
(function () {
  'use strict';

  var meta = window.ONGEKI_META || {};
  var root = document.getElementById('detail-root');
  var loadingBox = document.getElementById('detail-loading');
  var errorPanel = document.getElementById('detail-error');
  var errorText = document.getElementById('detail-error-text');
  var preview = document.getElementById('card-preview');
  var nameNode = document.getElementById('detail-name');
  var badgesNode = document.getElementById('detail-badges');
  var idNode = document.getElementById('detail-id');
  var priceNode = document.getElementById('detail-price');
  var unitPriceNode = document.getElementById('unit-price');
  var factsNode = document.getElementById('detail-facts');
  var attackNode = document.getElementById('attack-list');
  var skillNormal = document.getElementById('skill-normal');
  var skillNormalName = document.getElementById('skill-normal-name');
  var skillNormalText = document.getElementById('skill-normal-text');
  var skillNormalType = document.getElementById('skill-normal-type');
  var skillSuper = document.getElementById('skill-super');
  var skillSuperName = document.getElementById('skill-super-name');
  var skillSuperText = document.getElementById('skill-super-text');
  var skillSuperType = document.getElementById('skill-super-type');
  var toggleGrid = document.getElementById('toggle-grid');
  var kaikaSeg = document.getElementById('kaika-seg');
  var kaikaNote = document.getElementById('kaika-note');
  var starPicker = document.getElementById('star-picker');
  var starNote = document.getElementById('star-note');
  var flashMode = document.getElementById('flash-mode');
  var holoInput = document.getElementById('holo-toggle');
  var specialRow = document.getElementById('special-print-row');
  var specialInput = document.getElementById('use-special-print');
  var usernameInput = document.getElementById('username-input');
  var cardNumberInput = document.getElementById('card-number');
  var cardError = document.getElementById('card-error');
  var qtyInput = document.getElementById('qty-input');
  var qtyMinus = document.getElementById('qty-minus');
  var qtyPlus = document.getElementById('qty-plus');
  var lineTotal = document.getElementById('line-total');
  var addButton = document.getElementById('add-cart');
  var addSuccess = document.getElementById('add-success');

  var CARD_NUMBER_MAX = 20;
  var USERNAME_MAX = 8;
  var ATTACK_LABELS = ['0 星', '1 星', '2 星', '3 星', '4 星', '5 星', '7 星', '9 星', '11 星', 'MAX'];
  var price = Number(meta.price) || 6;
  var visibleControls = [];
  var currentCard = null;
  var previewCard = null;
  var wired = false;
  var state = {
    show: {},
    kaikaMode: 'normal',
    starCount: 1,
    holo: true,
    useSpecialPrint: false,
    cardNumber: '',
    userName: ''
  };

  function make(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function bool(value) {
    return value ? 'TRUE' : 'FALSE';
  }

  function pad(value, length) {
    var text = String(value);
    while (text.length < length) text = '0' + text;
    return text.slice(-length);
  }

  function formatId(value) {
    var text = String(value || '').replace(/\D/g, '');
    if (text.length === 6) return text.slice(0, 3) + ' ' + text.slice(3);
    return text;
  }

  function formatCardInput(value) {
    return String(value || '').replace(/\D/g, '').replace(/(\d{4})(?=\d)/g, '$1 ');
  }

  function stripCardInput() {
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

  function rarityLabel(value) {
    var item = (meta.rarities || []).find(function (entry) { return entry.id === value; });
    return item ? (item.label || item.id) : String(value || '');
  }

  function attributeLabel(value) {
    var item = (meta.attributes || []).find(function (entry) { return entry.id === value; });
    return item ? (item.label || item.id) : String(value || '');
  }

  function modeLabel(value) {
    var item = (meta.kaikaModes || []).find(function (entry) { return entry.id === value; });
    return item ? item.label : value;
  }

  function skillTypeLabel(skill) {
    var icon = skill && skill.categoryIcon ? String(skill.categoryIcon) : '';
    return icon === 'None' ? '' : icon;
  }

  function skillOf(id) {
    if (!id || !window.OngekiData) return null;
    return window.OngekiData.skillsById[String(id)] || null;
  }

  function viewOf(card) {
    var data = window.OngekiData;
    var view = Object.assign({}, card);
    view.schoolName = data.schoolName(card.schoolId);
    view.gradeName = data.gradeName(card.gradeId);
    view.versionName = data.versionName(card.versionId);
    view.rightsName = data.rightsName(card.rightsId);
    view.personalityNames = data.personalityNames(card);
    view.thumbUrl = data.thumbUrl(card);
    return view;
  }

  function starCap(card) {
    var caps = meta.starCaps || {};
    return Number(caps[card.rarity] || 11);
  }

  function getCardId() {
    var params;
    try { params = new URLSearchParams(window.location.search); } catch (error) { return ''; }
    return (params.get('id') || '').replace(/\D/g, '');
  }

  /* The list page passes its current query string as ?back=, so leaving the
     detail page restores exactly the filters / page the visitor came from. */
  function applyBackLink() {
    var link = document.getElementById('detail-back');
    if (!link) return;
    var params;
    try { params = new URLSearchParams(window.location.search); } catch (error) { return; }
    var back = params.get('back') || '';
    if (back.indexOf('./ongeki.html') !== 0) return;
    link.href = back;
  }

  function showError(message) {
    root.hidden = true;
    loadingBox.hidden = true;
    errorPanel.hidden = false;
    if (message && errorText) errorText.textContent = message;
  }

  function setCardNumberError(message) {
    if (!cardError) return;
    if (message) {
      cardError.textContent = message;
      cardError.hidden = false;
    } else {
      cardError.textContent = '';
      cardError.hidden = true;
    }
  }

  function quantity() {
    var value = parseInt(qtyInput.value, 10);
    if (!value || value < 1) value = 1;
    if (value > 99) value = 99;
    qtyInput.value = String(value);
    return value;
  }

  function updateTotal() {
    lineTotal.textContent = '￥' + (price * quantity());
  }

  function defaultShow() {
    var show = {};
    visibleControls.forEach(function (control) {
      show[control.id] = control.default !== false;
    });
    return show;
  }

  function allVisibleOff() {
    return visibleControls.every(function (control) { return !state.show[control.id]; });
  }

  function refreshFlashMode() {
    if (!flashMode) return;
    var on = visibleControls.filter(function (control) { return state.show[control.id]; }).length;
    if (on === 0) flashMode.textContent = '全消闪';
    else if (on === visibleControls.length) flashMode.textContent = '全要素闪';
    else flashMode.textContent = '要素闪';
  }

  function refreshSpecialPrint() {
    if (!specialRow || !specialInput) return;
    var available = !!(currentCard && currentCard.isSpecialPrint && currentCard.flags && currentCard.flags.hasSpecialPrint);
    var allowed = available && allVisibleOff();
    specialRow.hidden = !allowed;
    if (!allowed) {
      state.useSpecialPrint = false;
      specialInput.checked = false;
    }
  }

  function applyPreview() {
    if (!previewCard) return;
    var show = {};
    Object.keys(state.show).forEach(function (key) { show[key] = !!state.show[key]; });
    show.maxAttack = !!state.show.stars;
    show.bgBorders = true;
    previewCard.__setState({
      show: show,
      kaikaMode: state.kaikaMode,
      starCount: state.starCount,
      holo: state.holo,
      useSpecialPrint: state.useSpecialPrint
    });
    previewCard.__setCardNumber(state.cardNumber);
    previewCard.__setUserName(state.userName);
    if (kaikaNote) kaikaNote.textContent = modeLabel(state.kaikaMode);
    if (starNote) starNote.textContent = state.starCount + ' 星';
    refreshFlashMode();
  }

  function buildToggles() {
    if (!toggleGrid) return;
    toggleGrid.textContent = '';
    visibleControls.forEach(function (control) {
      var label = make('label', 'mu3-switch');
      var input = document.createElement('input');
      input.type = 'checkbox';
      input.checked = state.show[control.id] !== false;
      input.setAttribute('data-control', control.id);
      input.addEventListener('change', function () {
        state.show[control.id] = input.checked;
        refreshSpecialPrint();
        applyPreview();
      });
      label.appendChild(input);
      label.appendChild(make('span', 'mu3-switch__box'));
      label.appendChild(make('span', 'mu3-switch__label', control.label));
      toggleGrid.appendChild(label);
    });
  }

  function buildKaika() {
    if (!kaikaSeg) return;
    kaikaSeg.textContent = '';
    (meta.kaikaModes || []).forEach(function (mode) {
      var button = make('button', 'mu3-seg__btn', mode.label);
      button.type = 'button';
      button.dataset.mode = mode.id;
      button.setAttribute('aria-pressed', mode.id === state.kaikaMode ? 'true' : 'false');
      button.addEventListener('click', function () {
        state.kaikaMode = mode.id;
        Array.prototype.forEach.call(kaikaSeg.querySelectorAll('button'), function (node) {
          node.setAttribute('aria-pressed', node.dataset.mode === mode.id ? 'true' : 'false');
        });
        applyPreview();
      });
      kaikaSeg.appendChild(button);
    });
  }

  function buildStars() {
    if (!starPicker) return;
    starPicker.textContent = '';
    var cap = starCap(currentCard);
    for (var i = 1; i <= cap; i += 1) {
      (function (count) {
        var button = make('button', 'mu3-star', String(count));
        button.type = 'button';
        button.dataset.count = String(count);
        button.setAttribute('aria-pressed', count === state.starCount ? 'true' : 'false');
        button.addEventListener('click', function () {
          state.starCount = count;
          Array.prototype.forEach.call(starPicker.querySelectorAll('button'), function (node) {
            node.setAttribute('aria-pressed', node.dataset.count === String(count) ? 'true' : 'false');
          });
          applyPreview();
        });
        starPicker.appendChild(button);
      }(i));
    }
  }

  function addFact(label, value) {
    var row = make('div', 'detail-stat');
    row.appendChild(make('dt', '', label));
    row.appendChild(make('dd', '', value == null || value === '' ? '—' : String(value)));
    factsNode.appendChild(row);
  }

  function fillFacts(card) {
    if (!factsNode) return;
    factsNode.textContent = '';
    addFact('稀有度', rarityLabel(card.rarity));
    addFact('属性', attributeLabel(card.attribute));
    addFact('年级', card.gradeName);
    addFact('学校 · 代表', card.schoolName);
    addFact('组合', (card.personalityNames || []).join(' / '));
    addFact('卡面版本', card.versionName);
    addFact('卡面编号', card.cardNumber);
    addFact('版权', card.rightsName);
    addFact('称号', card.nickname);
    addFact('特殊打印', card.isSpecialPrint ? '是' : '否');
  }

  function fillAttack(card) {
    if (!attackNode) return;
    attackNode.textContent = '';
    ATTACK_LABELS.forEach(function (label, index) {
      var row = make('div', 'mu3-attack__row');
      row.appendChild(make('span', 'mu3-attack__label', label));
      var raw = card.levelParam ? Number(card.levelParam[index]) || 0 : 0;
      var text = raw > 0 ? String(raw) : '—';
      var strong = make('strong', 'mu3-attack__value', text);
      if (!raw) strong.className += ' mu3-attack__value--empty';
      row.appendChild(strong);
      attackNode.appendChild(row);
    });
  }

  function fillSkills(card) {
    var normal = skillOf(card.skillId);
    var hasNormal = !!(normal && normal.type !== 'none');
    skillNormal.hidden = !hasNormal;
    if (hasNormal) {
      skillNormalName.textContent = normal.name || '';
      skillNormalText.textContent = normal.info || '';
      skillNormalType.textContent = skillTypeLabel(normal);
    }
    var superSkill = skillOf(card.superSkillId);
    var hasSuper = !!(superSkill && superSkill.type !== 'none');
    skillSuper.hidden = !hasSuper;
    if (hasSuper) {
      skillSuperName.textContent = superSkill.name || '';
      skillSuperText.textContent = superSkill.info || '';
      skillSuperType.textContent = skillTypeLabel(superSkill);
    }
  }

  function fillBadges(card) {
    badgesNode.textContent = '';
    badgesNode.appendChild(make('span', 'badge mu3-badge--' + card.rarity.toLowerCase(), rarityLabel(card.rarity)));
    badgesNode.appendChild(make('span', 'badge mu3-attr--' + card.attribute.toLowerCase(), attributeLabel(card.attribute)));
    badgesNode.appendChild(make('span', 'badge', card.versionName));
  }

  function fill(card) {
    currentCard = card;
    visibleControls = (meta.showControls || []).filter(function (control) { return !control.hidden; });
    state.show = defaultShow();
    state.kaikaMode = 'normal';
    state.starCount = 1;
    state.holo = true;
    state.useSpecialPrint = false;
    state.userName = '';
    state.cardNumber = '';

    price = Number(meta.price) || 6;
    document.title = card.name + ' · ' + (meta.gameTitle || '音.击.') + ' · 印卡图鉴';
    nameNode.textContent = card.name;
    fillBadges(card);
    idNode.textContent = formatId(card.id);
    priceNode.textContent = '￥' + price;
    unitPriceNode.textContent = '￥' + price;
    fillFacts(card);
    fillAttack(card);
    fillSkills(card);
    buildToggles();
    buildKaika();
    buildStars();
    if (holoInput) holoInput.checked = state.holo;
    refreshSpecialPrint();

    preview.textContent = '';
    previewCard = window.Mu3Card.render(preview, card, {
      detail: true,
      show: state.show,
      kaikaMode: state.kaikaMode,
      starCount: state.starCount,
      holo: state.holo,
      useSpecialPrint: state.useSpecialPrint,
      cardNumber: state.cardNumber,
      userName: state.userName
    });

    root.hidden = false;
    loadingBox.hidden = true;
    errorPanel.hidden = true;
    applyPreview();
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

    var result = window.CartStore.add({
      game: meta.gameSlug || 'ongeki',
      gameTitle: meta.gameTitle || '音.击.',
      gameSlug: meta.gameSlug || 'ongeki',
      cardId: currentCard.id,
      cardName: currentCard.name,
      category: rarityLabel(currentCard.rarity),
      difficulty: attributeLabel(currentCard.attribute),
      cardNumber: digits,
      unitPrice: price,
      quantity: quantity(),
      thumbBg: '',
      thumbChara: currentCard.thumbUrl || window.OngekiData.thumbUrl(currentCard),
      thumbFrame: '',
      username: state.userName,
      versionName: currentCard.versionName,
      mu3KaikaMode: state.kaikaMode,
      mu3ShowRarity: bool(state.show.rarityAttribute),
      mu3ShowSkill: bool(state.show.skillFrame),
      mu3ShowCharaName: bool(state.show.charaName),
      mu3ShowGrade: bool(state.show.grade),
      mu3ShowUserName: bool(state.show.userName),
      mu3ShowQrCode: bool(state.show.qrcode),
      mu3ShowKaika: bool(state.show.kaika),
      mu3ShowMaxAttack: bool(state.show.stars),
      mu3ShowStars: bool(state.show.stars),
      mu3StarCount: String(state.starCount),
      mu3SpecialPrint: bool(state.useSpecialPrint)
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

    usernameInput.addEventListener('input', function () {
      var value = usernameInput.value.slice(0, USERNAME_MAX);
      if (usernameInput.value !== value) usernameInput.value = value;
      state.userName = value;
      if (previewCard) previewCard.__setUserName(value);
    });

    cardNumberInput.addEventListener('focus', stripCardInput);
    cardNumberInput.addEventListener('input', function () {
      var digits = stripCardInput();
      state.cardNumber = digits;
      if (previewCard) previewCard.__setCardNumber(digits);
      setCardNumberError('');
      addSuccess.hidden = true;
    });
    cardNumberInput.addEventListener('blur', function () {
      cardNumberInput.value = formatCardInput(cardNumberInput.value);
    });

    specialInput.addEventListener('change', function () {
      state.useSpecialPrint = specialInput.checked;
      applyPreview();
    });

    if (holoInput) {
      holoInput.addEventListener('change', function () {
        state.holo = holoInput.checked;
        applyPreview();
      });
    }

    addButton.addEventListener('click', addToCart);
  }

  function init() {
    if (!meta) {
      showError('图鉴元数据未加载，请返回图鉴页刷新。');
      return;
    }
    applyBackLink();
    price = Number(meta.price) || 6;
    if (unitPriceNode) unitPriceNode.textContent = '￥' + price;
    if (!window.Mu3Card || !window.OngekiData) {
      showError('卡面合成或数据模块未加载，请刷新页面后重试。');
      return;
    }

    var id = getCardId();
    if (!/^\d{6}$/.test(id)) {
      showError('链接缺少有效的 6 位卡片 ID。请从图鉴列表重新进入。');
      return;
    }

    window.OngekiData.load().then(function () {
      var found = null;
      var list = window.OngekiData.cards;
      for (var i = 0; i < list.length; i += 1) {
        if (list[i].id === id) { found = list[i]; break; }
      }
      if (!found) {
        showError('没有找到卡片 ID ' + formatId(id) + ' 的卡面数据。请从图鉴列表重新进入。');
        return;
      }
      wire();
      fill(viewOf(found));
    }).catch(function (error) {
      var message = error && error.message ? error.message : String(error);
      showError('读取卡面数据失败：' + message + '。请确认 Web 目录通过本地服务器打开，且 assets/data/mu3-cards.json 已生成。');
    });
  }

  try {
    init();
  } catch (error) {
    showError(error && error.message ? error.message : String(error));
  }
})();