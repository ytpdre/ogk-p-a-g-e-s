/* Cart page: renders cross-game cart lines, validates shipping and exports an XLSX
   workbook that always carries three worksheets in fixed order — CHUNITHM,
   maimai DX and O.N.G.E.K.I. — even when a game has no cards in the cart. */
(function () {
  'use strict';

  var DRAFT_KEY = 'sega_cardmaker_shipping_draft_v1';
  var MAX_QTY = 99;

  function pad2(value) {
    return String(value).padStart(2, '0');
  }

  function money(value) {
    return (Number(value) || 0).toFixed(2);
  }

  function stampFile(date) {
    return date.getFullYear() + pad2(date.getMonth() + 1) + pad2(date.getDate()) +
      '-' + pad2(date.getHours()) + pad2(date.getMinutes());
  }

  function stampDisplay(date) {
    return date.getFullYear() + '-' + pad2(date.getMonth() + 1) + '-' + pad2(date.getDate()) +
      ' ' + pad2(date.getHours()) + ':' + pad2(date.getMinutes());
  }

  function colName(index) {
    var name = '';
    var n = Number(index) + 1;
    while (n > 0) {
      var remainder = (n - 1) % 26;
      name = String.fromCharCode(65 + remainder) + name;
      n = Math.floor((n - 1) / 26);
    }
    return name;
  }

  function make(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function titleOf(item) {
    if (item.gameTitle) return item.gameTitle;
    if (item.game === 'maimai') return 'maimai DX';
    if (item.game === 'ongeki') return '音.击.';
    return 'CHUNITHM';
  }

  /* Card identifier used by the print backend: CHU keeps its 8 digits, maimai
     and O.N.G.E.K.I. use the 6-digit game card ID (also the asset-file suffix). */
  function cardIdOf(item) {
    var raw = String(item.cardId == null ? '' : item.cardId).replace(/\D/g, '');
    if (!raw) return '';
    if (item.game === 'chunithm') return raw.padStart(8, '0').slice(-8);
    return raw.padStart(6, '0').slice(-6);
  }

  function displayRating(value) {
    var text = String(value == null ? '' : value).replace(/\D/g, '');
    if (!text) return '';
    return text.replace(/^0+(?=\d)/, '').slice(-5);
  }

  function formatCardNumber(value) {
    if (window.CartStore && typeof window.CartStore.formatCardNumber === 'function') {
      return window.CartStore.formatCardNumber(value);
    }
    return String(value || '').replace(/(\d{4})(?=\d)/g, '$1 ');
  }

  function difficultyKey(value) {
    var key = String(value || '').toLowerCase();
    if (key === 'basic' || key === 'advanced' || key === 'expert' || key === 'master' || key === 'ultima') {
      return key;
    }
    return '';
  }

  function toast(message) {
    if (window.SiteUI && typeof window.SiteUI.toast === 'function') {
      window.SiteUI.toast(message);
    }
  }

  function fallbackLabel(item) {
    if (item.game === 'maimai') return 'MAI';
    if (item.game === 'ongeki') return 'MU3';
    return 'CHU';
  }

  /* Paint order inside the thumbnail: background, then character, then the
     optional frame on top. */
  function makeThumb(item) {
    var thumb = make('div', 'cart-item__thumb');
    var images = [item.thumbBg, item.thumbChara, item.thumbFrame];
    if (!item.thumbBg && !item.thumbChara && !item.thumbFrame) {
      thumb.appendChild(make('div', 'cart-item__fallback', fallbackLabel(item)));
      return thumb;
    }
    images.forEach(function (source, index) {
      if (!source) return;
      var image = make('img');
      image.alt = index === 1 ? (item.cardName || '') : '';
      image.loading = 'lazy';
      if (index === 2) image.className = 'cart-item__frame';
      image.src = source;
      image.addEventListener('error', function () {
        if (image.parentNode) image.parentNode.removeChild(image);
      });
      thumb.appendChild(image);
    });
    return thumb;
  }

  function makeQuantity(item) {
    var wrap = make('div', 'cart-item__qty qty');
    var minus = make('button', 'cart-item__step', '−');
    minus.type = 'button';
    minus.dataset.action = 'decrease';
    minus.dataset.key = item.key;
    minus.setAttribute('aria-label', '减少数量');
    var input = make('input', 'cart-item__qty-input');
    input.type = 'number';
    input.min = '1';
    input.max = String(MAX_QTY);
    input.value = String(item.quantity);
    input.dataset.action = 'set';
    input.dataset.key = item.key;
    input.setAttribute('aria-label', '数量');
    var plus = make('button', 'cart-item__step', '+');
    plus.type = 'button';
    plus.dataset.action = 'increase';
    plus.dataset.key = item.key;
    plus.setAttribute('aria-label', '增加数量');
    wrap.appendChild(minus);
    wrap.appendChild(input);
    wrap.appendChild(plus);
    return wrap;
  }

  function maiSubtitle(item) {
    var parts = [];
    if (item.category) parts.push(item.category);
    var mode = String(item.ratingMode || '').toUpperCase();
    var rating = [mode, displayRating(item.rating)].filter(Boolean).join(' ');
    if (rating) parts.push(rating);
    if (item.username) parts.push(item.username);
    return parts.join(' · ');
  }

  function maiExtra(item) {
    var parts = [];
    var pass = item.passName || item.passId || '';
    if (pass) parts.push('Pass：' + pass);
    if (item.versionName) parts.push('版本：' + item.versionName);
    if (item.area) parts.push('区域：' + item.area);
    if (item.friendCode) parts.push('好友码：' + item.friendCode);
    return parts.join(' · ');
  }

  function chuMeta(item) {
    return [item.category, item.versionName].filter(Boolean).join(' · ');
  }

  var MU3_RARITY_KEYS = { N: 'n', R: 'r', SR: 'sr', 'SR+': 'srplus', SSR: 'ssr' };

  function mu3RarityKey(value) {
    return MU3_RARITY_KEYS[String(value || '').toUpperCase()] || '';
  }

  function mu3Flag(value) {
    return String(value == null ? '' : value).toUpperCase() === 'TRUE';
  }

  function mu3ModeLabel(value) {
    if (value === 'kaika') return '解花';
    if (value === 'chokaika') return '超解花';
    return '普通';
  }

  function mu3StarCount(item) {
    return String(Number(item.mu3StarCount) || 0);
  }

  /* Print variant summary: only mention the layers this line actually prints. */
  function mu3Extra(item) {
    var parts = [];
    if (mu3Flag(item.mu3ShowKaika)) parts.push('解花：' + mu3ModeLabel(item.mu3KaikaMode));
    if (mu3Flag(item.mu3ShowStars)) parts.push(mu3StarCount(item) + ' 星');
    if (mu3Flag(item.mu3SpecialPrint)) parts.push('特殊打印');
    if (mu3Flag(item.mu3ShowUserName) && item.username) parts.push('用户名：' + item.username);
    return parts.join(' · ');
  }

  function mu3HiddenText(item) {
    var flags = [
      item.mu3ShowRarity, item.mu3ShowSkill, item.mu3ShowCharaName, item.mu3ShowGrade,
      item.mu3ShowUserName, item.mu3ShowQrCode, item.mu3ShowStars, item.mu3ShowKaika
    ];
    var hidden = flags.filter(function (flag) { return !mu3Flag(flag); }).length;
    return hidden ? '隐藏 ' + hidden + ' 项' : '';
  }

  function makeItem(item) {
    var gameClass = item.game === 'maimai' ? ' cart-item--maimai' : (item.game === 'ongeki' ? ' cart-item--mu3' : '');
    var row = make('article', 'cart-item' + gameClass);
    row.appendChild(makeThumb(item));

    var body = make('div', 'cart-item__body');
    var head = make('div', 'cart-item__head');
    head.appendChild(make('span', 'cart-item__game', titleOf(item)));
    var badgeText = item.game === 'maimai' ? item.category : (item.game === 'ongeki' ? item.category : item.difficulty);
    if (badgeText) {
      var key = item.game === 'maimai' ? '' : (item.game === 'ongeki' ? '' : difficultyKey(item.difficulty));
      var rarityKey = item.game === 'ongeki' ? mu3RarityKey(item.category) : '';
      var badgeClass = rarityKey
        ? ' cart-item__badge--mu3-' + rarityKey
        : (key ? ' cart-item__badge--' + key : '');
      head.appendChild(make('span', 'cart-item__badge' + badgeClass, badgeText));
    }
    body.appendChild(head);

    if (item.cardName) body.appendChild(make('h3', 'cart-item__name', item.cardName));

    if (item.game === 'maimai') {
      var subtitle = maiSubtitle(item);
      if (subtitle) body.appendChild(make('p', 'cart-item__subtitle', subtitle));
      var extra = maiExtra(item);
      if (extra) body.appendChild(make('p', 'cart-item__extra', extra));
    } else if (item.game === 'ongeki') {
      var mu3Meta = [item.difficulty, item.versionName].filter(Boolean).join(' · ');
      if (mu3Meta) body.appendChild(make('p', 'cart-item__meta', mu3Meta));
      var mu3Line = [mu3Extra(item), mu3HiddenText(item)].filter(Boolean).join(' · ');
      if (mu3Line) body.appendChild(make('p', 'cart-item__extra', mu3Line));
    } else {
      var meta = chuMeta(item);
      if (meta) body.appendChild(make('p', 'cart-item__meta', meta));
    }
    body.appendChild(make('p', 'cart-item__number', '卡号 ' + formatCardNumber(item.cardNumber)));
    row.appendChild(body);

    var side = make('aside', 'cart-item__side');
    side.appendChild(make('p', 'cart-item__price', '￥' + money(item.unitPrice)));
    side.appendChild(makeQuantity(item));
    side.appendChild(make('p', 'cart-item__line', '小计 ￥' + money(item.unitPrice * item.quantity)));
    var removeButton = make('button', 'cart-item__remove', '移除');
    removeButton.type = 'button';
    removeButton.dataset.action = 'remove';
    removeButton.dataset.key = item.key;
    side.appendChild(removeButton);
    row.appendChild(side);
    return row;
  }

  /* One worksheet per game. Every merge, subtotal row and note row is derived from
     the rows actually pushed, so changing the item count never breaks the layout. */
  function buildOrderSheet(game, items, shipping, now) {
    var mai = game === 'maimai';
    var lastColumn = mai ? 8 : 3;
    var lastLetter = colName(lastColumn);
    var rows = [];
    var merges = [];
    var rowHeights = {};

    function addRow(row, height) {
      rows.push(row);
      var rowNumber = rows.length;
      if (height) rowHeights[rowNumber] = height;
      return rowNumber;
    }

    function mergeAll(rowNumber) {
      merges.push('A' + rowNumber + ':' + lastLetter + rowNumber);
    }

    function mergeValue(rowNumber) {
      merges.push('B' + rowNumber + ':' + lastLetter + rowNumber);
    }

    var titleRow = addRow([{ v: '印卡订单 · ' + (mai ? 'maimai DX' : 'CHUNITHM'), s: 2 }], 28);
    mergeAll(titleRow);
    addRow(['导出时间', stampDisplay(now)]);

    addRow([]);
    mergeAll(addRow([{ v: '收货信息', s: 2 }], 22));
    mergeValue(addRow(['收货人', shipping.name || '']));
    mergeValue(addRow(['手机', shipping.phone || '']));
    mergeValue(addRow(['收货地址', { v: shipping.address || '', s: 4 }], 56));

    addRow([]);
    mergeAll(addRow([{ v: '商品清单', s: 2 }], 22));

    var header = mai
      ? ['卡片ID', '卡名', '版本', '商品数量', 'Pass类型', 'DXRating', '用户名', '卡号', '好友码']
      : ['卡片ID', '卡名', '商品数量', '卡号'];
    addRow(header.map(function (label) { return { v: label, s: 1 }; }));

    items.forEach(function (item) {
      if (mai) {
        addRow([
          cardIdOf(item),
          item.cardName || '',
          item.versionName || '',
          { v: item.quantity, t: 'n' },
          item.passName || item.passId || '',
          displayRating(item.rating),
          item.username || '',
          formatCardNumber(item.cardNumber),
          item.friendCode || ''
        ]);
      } else {
        addRow([cardIdOf(item), item.cardName || '', { v: item.quantity, t: 'n' }, formatCardNumber(item.cardNumber)]);
      }
    });

    addRow([]);
    var total = items.reduce(function (sum, item) {
      return sum + (Number(item.unitPrice) || 0) * (Number(item.quantity) || 0);
    }, 0);
    var subtotalRow = new Array(lastColumn + 1).fill(null);
    subtotalRow[0] = { v: '合计', s: 2 };
    subtotalRow[lastColumn] = { v: '￥' + money(total), s: 2 };
    var subtotalRowNumber = addRow(subtotalRow);
    merges.push('A' + subtotalRowNumber + ':' + colName(lastColumn - 1) + subtotalRowNumber);

    mergeAll(addRow([{
      v: '备注：卡面由玩家自行印制，卡号与收货信息由买家提供，请核对无误后再提交订单。',
      s: 4
    }], 34));

    return {
      sheetName: mai ? 'maimai DX' : 'CHUNITHM',
      columns: mai ? [14, 28, 14, 10, 12, 12, 16, 30, 14] : [14, 30, 12, 26],
      rows: rows,
      merges: merges,
      rowHeights: rowHeights
    };
  }

  var MU3_HEADER = [
    '卡片ID', '卡名', '数量', '卡号', '用户名', '显示解花/超解花', '解花状态',
    '显示稀有度/属性图标', '显示技能框', '显示角色名', '显示年级标', '显示用户名',
    '显示二维码', '显示星星/MAX攻击力', '星星数量', '特殊打印'
  ];
  var MU3_COLUMNS = [14, 30, 8, 24, 12, 16, 12, 18, 12, 12, 12, 12, 12, 18, 10, 12];

  function mu3Row(item) {
    return [
      cardIdOf(item),
      item.cardName || '',
      { v: item.quantity, t: 'n' },
      String(item.cardNumber || ''),
      item.username || '',
      mu3Flag(item.mu3ShowKaika) ? 'TRUE' : 'FALSE',
      item.mu3KaikaMode || 'normal',
      mu3Flag(item.mu3ShowRarity) ? 'TRUE' : 'FALSE',
      mu3Flag(item.mu3ShowSkill) ? 'TRUE' : 'FALSE',
      mu3Flag(item.mu3ShowCharaName) ? 'TRUE' : 'FALSE',
      mu3Flag(item.mu3ShowGrade) ? 'TRUE' : 'FALSE',
      mu3Flag(item.mu3ShowUserName) ? 'TRUE' : 'FALSE',
      mu3Flag(item.mu3ShowQrCode) ? 'TRUE' : 'FALSE',
      mu3Flag(item.mu3ShowStars) ? 'TRUE' : 'FALSE',
      mu3StarCount(item),
      mu3Flag(item.mu3SpecialPrint) ? 'TRUE' : 'FALSE'
    ];
  }

  /* O.N.G.E.K.I. sheet: same visual template as the CHU/MAI sheets (title, export
     time, shipping block, item header, subtotal, note) with its 16 print columns. */
  function buildMu3Sheet(items, shipping, now) {
    var lastColumn = MU3_HEADER.length - 1;
    var lastLetter = colName(lastColumn);
    var rows = [];
    var merges = [];
    var rowHeights = {};

    function addRow(row, height) {
      rows.push(row);
      var rowNumber = rows.length;
      if (height) rowHeights[rowNumber] = height;
      return rowNumber;
    }

    function mergeAll(rowNumber) {
      merges.push('A' + rowNumber + ':' + lastLetter + rowNumber);
    }

    function mergeValue(rowNumber) {
      merges.push('B' + rowNumber + ':' + lastLetter + rowNumber);
    }

    var titleRow = addRow([{ v: '印卡订单 · O.N.G.E.K.I.', s: 2 }], 28);
    mergeAll(titleRow);
    addRow(['导出时间', stampDisplay(now)]);

    addRow([]);
    mergeAll(addRow([{ v: '收货信息', s: 2 }], 22));
    mergeValue(addRow(['收货人', shipping.name || '']));
    mergeValue(addRow(['手机', shipping.phone || '']));
    mergeValue(addRow(['收货地址', { v: shipping.address || '', s: 4 }], 56));

    addRow([]);
    mergeAll(addRow([{ v: '商品清单', s: 2 }], 22));

    addRow(MU3_HEADER.map(function (label) { return { v: label, s: 1 }; }));

    items.forEach(function (item) {
      addRow(mu3Row(item));
    });

    addRow([]);
    var total = items.reduce(function (sum, item) {
      return sum + (Number(item.unitPrice) || 0) * (Number(item.quantity) || 0);
    }, 0);
    var subtotalRow = new Array(lastColumn + 1).fill(null);
    subtotalRow[0] = { v: '合计', s: 2 };
    subtotalRow[lastColumn] = { v: '￥' + money(total), s: 2 };
    var subtotalRowNumber = addRow(subtotalRow);
    merges.push('A' + subtotalRowNumber + ':' + colName(lastColumn - 1) + subtotalRowNumber);

    mergeAll(addRow([{
      v: '备注：卡面由玩家自行印制，卡号与收货信息由买家提供，请核对无误后再提交订单。',
      s: 4
    }], 34));

    return {
      sheetName: 'O.N.G.E.K.I.',
      columns: MU3_COLUMNS.slice(),
      rows: rows,
      merges: merges,
      rowHeights: rowHeights
    };
  }

  function safeFilePart(value) {
    var text = String(value == null ? '' : value).replace(/[\\/:*?"<>|]/g, '_').trim();
    return text || '未署名';
  }

  var GAME_ORDER = ['chunithm', 'maimai', 'ongeki'];

  /* Every export carries the same three worksheets in the same order. A game with
     no cards still gets a template sheet (title, shipping block, headers and
     合计 ￥0.00) so downstream print tooling can rely on the fixed layout. */
  function buildOrder(items, shipping) {
    var now = new Date();
    var grouped = {};
    items.forEach(function (item) {
      /* Only the three archive games are exported; anything unexpected (e.g. an
         old localStorage entry) falls back to the CHUNITHM sheet, as before. */
      var game = GAME_ORDER.indexOf(item.game) === -1 ? 'chunithm' : item.game;
      if (!grouped[game]) grouped[game] = [];
      grouped[game].push(item);
    });

    var sheets = GAME_ORDER.map(function (game) {
      var gameItems = grouped[game] || [];
      return game === 'ongeki'
        ? buildMu3Sheet(gameItems, shipping, now)
        : buildOrderSheet(game, gameItems, shipping, now);
    });

    return {
      filename: '印卡订单_' + stampFile(now) + '_' + safeFilePart(shipping.name) + '.xlsx',
      sheets: sheets
    };
  }

  function fieldValue(id) {
    var node = document.getElementById(id);
    return node ? String(node.value == null ? '' : node.value).trim() : '';
  }

  function setField(id, value) {
    var node = document.getElementById(id);
    if (node) node.value = value == null ? '' : String(value);
  }

  function readShipping() {
    return {
      name: fieldValue('ship-name'),
      phone: fieldValue('ship-phone'),
      address: fieldValue('ship-address')
    };
  }

  function validateShipping(shipping) {
    if (!shipping.name) return '请填写收货人姓名。';
    if (!shipping.phone) return '请填写手机号码。';
    if (!/^[0-9+\-\s()]{6,20}$/.test(shipping.phone)) {
      return '手机号码格式不正确，请填写 6-20 位数字或 + - 空格 括号。';
    }
    if (!shipping.address) return '请填写收货地址。';
    if (shipping.address.length < 4) return '收货地址过短，请填写详细地址。';
    return '';
  }

  function showError(message) {
    var node = document.getElementById('shipping-error');
    if (node) node.textContent = message || '';
  }

  function setStatus(message) {
    var node = document.getElementById('export-status');
    if (node) node.textContent = message || '';
  }

  function saveDraft() {
    try {
      window.localStorage.setItem(DRAFT_KEY, JSON.stringify(readShipping()));
    } catch (error) {
      /* ignore storage failures */
    }
  }

  function loadDraft() {
    var saved = window.CartStore.loadShipping();
    var draft = null;
    try {
      var raw = window.localStorage.getItem(DRAFT_KEY);
      if (raw) draft = JSON.parse(raw);
    } catch (error) {
      draft = null;
    }
    setField('ship-name', (draft && draft.name) || saved.name || '');
    setField('ship-phone', (draft && draft.phone) || saved.phone || '');
    setField('ship-address', (draft && draft.address) || saved.address || '');
  }

  function saveWorkbook(book) {
    var api = window.SegaXlsx;
    if (!api) throw new Error('XLSX 模块未加载');
    if (typeof api.downloadBook === 'function') {
      api.downloadBook({ filename: book.filename, sheets: book.sheets });
      return;
    }
    var sheet = book.sheets[0];
    if (typeof api.download === 'function') {
      api.download({
        filename: book.filename,
        sheetName: sheet.sheetName,
        columns: sheet.columns,
        rows: sheet.rows,
        merges: sheet.merges,
        rowHeights: sheet.rowHeights
      });
      return;
    }
    throw new Error('XLSX 模块未提供下载方法');
  }

  function exportOrder(event) {
    if (event && typeof event.preventDefault === 'function') event.preventDefault();
    var items = window.CartStore.all();
    if (!items.length) {
      showError('购物车为空，请先添加卡面。');
      return;
    }
    var shipping = readShipping();
    var invalid = validateShipping(shipping);
    if (invalid) {
      showError(invalid);
      return;
    }
    showError('');
    window.CartStore.saveShipping(shipping);

    var button = document.getElementById('export-order');
    var label = button ? button.textContent : '';
    if (button) {
      button.disabled = true;
      button.textContent = '正在生成…';
    }
    setStatus('正在生成 XLSX 文件…');

    window.setTimeout(function () {
      try {
        var book = buildOrder(items, shipping);
        saveWorkbook(book);
        var message = '订单已生成，包含 ' + book.sheets.length + ' 个工作表：' +
          book.sheets.map(function (sheet) { return sheet.sheetName; }).join('、') + '。';
        setStatus(message);
        toast('订单已生成，下载已开始。');
      } catch (error) {
        setStatus('');
        showError('订单生成失败：' + (error && error.message ? error.message : error));
      } finally {
        if (button) {
          button.disabled = false;
          button.textContent = label;
        }
      }
    }, 30);
  }

  function render() {
    var items = window.CartStore.all();
    var statusNode = document.getElementById('cart-status');
    if (statusNode) statusNode.hidden = true;
    var list = document.getElementById('cart-items');
    var empty = document.getElementById('cart-empty');
    var layout = document.getElementById('cart-layout');
    var countLabel = document.getElementById('cart-count-label');
    var summaryQty = document.getElementById('summary-qty');
    var summarySubtotal = document.getElementById('summary-subtotal');
    var exportButton = document.getElementById('export-order');
    var totalQuantity = items.reduce(function (sum, item) { return sum + item.quantity; }, 0);
    var totalPrice = items.reduce(function (sum, item) {
      return sum + item.quantity * (Number(item.unitPrice) || 0);
    }, 0);

    if (list) {
      list.textContent = '';
      items.forEach(function (item) { list.appendChild(makeItem(item)); });
    }
    if (empty) empty.hidden = items.length > 0;
    if (layout) layout.hidden = items.length === 0;
    if (countLabel) {
      countLabel.textContent = items.length
        ? items.length + ' 项 / ' + totalQuantity + ' 张'
        : '0 项 / 0 张';
    }
    if (summaryQty) summaryQty.textContent = totalQuantity + ' 张';
    if (summarySubtotal) summarySubtotal.textContent = '￥' + money(totalPrice);
    if (exportButton) exportButton.disabled = items.length === 0;
  }

  function onItemsClick(event) {
    var target = event.target;
    var trigger = target && target.closest ? target.closest('[data-action]') : null;
    if (!trigger) return;
    var action = trigger.dataset ? trigger.dataset.action : trigger.getAttribute('data-action');
    var key = trigger.dataset ? trigger.dataset.key : trigger.getAttribute('data-key');
    if (!action || !key) return;
    var items = window.CartStore.all();
    var item = items.find(function (entry) { return entry.key === key; });
    if (!item) return;
    if (action === 'remove') {
      window.CartStore.remove(key);
      return;
    }
    if (action === 'increase') {
      window.CartStore.updateQuantity(key, Math.min(MAX_QTY, item.quantity + 1));
      return;
    }
    if (action === 'decrease') {
      window.CartStore.updateQuantity(key, item.quantity - 1);
    }
  }

  function onItemsChange(event) {
    var input = event.target;
    if (!input) return;
    var action = input.dataset ? input.dataset.action : input.getAttribute('data-action');
    if (action !== 'set') return;
    var key = input.dataset ? input.dataset.key : input.getAttribute('data-key');
    if (!key) return;
    var quantity = parseInt(input.value, 10);
    if (!isFinite(quantity) || quantity < 1) quantity = 1;
    if (quantity > MAX_QTY) quantity = MAX_QTY;
    input.value = String(quantity);
    window.CartStore.updateQuantity(key, quantity);
  }

  function onClear() {
    if (!window.CartStore.all().length) return;
    if (window.confirm && !window.confirm('确定要清空购物车吗？')) return;
    window.CartStore.clear();
    setStatus('');
  }

  function onShippingInput() {
    showError('');
    saveDraft();
  }

  function init() {
    var list = document.getElementById('cart-items');
    var clearButton = document.getElementById('cart-clear');
    var form = document.getElementById('shipping-form');
    if (list) {
      list.addEventListener('click', onItemsClick);
      list.addEventListener('change', onItemsChange);
    }
    if (clearButton) clearButton.addEventListener('click', onClear);
    if (form) form.addEventListener('submit', exportOrder);
    ['ship-name', 'ship-phone', 'ship-address'].forEach(function (id) {
      var field = document.getElementById(id);
      if (field) field.addEventListener('input', onShippingInput);
    });
    loadDraft();
    render();
  }

  window.addEventListener('cart:change', render);
  init();
})();
