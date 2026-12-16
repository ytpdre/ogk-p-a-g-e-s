/* maimai DX card renderer: blueprint-driven layers, list and detail modes. */
(function () {
  'use strict';

  var W = 768;
  var H = 1052;
  var RES = window.ASSET_BASE + '/WebAssets/Resources_MAI/';

  var PASS_NAME_RECT = {
    gold: { x: 47, y: 25, w: 338, h: 112 },
    goldOld: { x: 47, y: 25, w: 338, h: 112 },
    silver: { x: 51, y: 23, w: 363, h: 110 },
    bronze: { x: 55, y: 27, w: 374, h: 105 },
    freedom: { x: 43, y: 24, w: 415, h: 115 }
  };

  var DEFAULTS = {
    passId: 'gold',
    ratingMode: 'b50',
    rating: '16668',
    username: 'maimaiDX',
    friendCode: '',
    cardNumber: '00000000000000000000'
  };

  var QR_RECT = { x: 580.02, y: 865.93, w: 109, h: 109 };

  /* Card number text box in the 768x1052 canvas; change x/y/w/h here to move it. */
  var CARD_NUMBER_RECT = { x: 110, y: 999.19, w: 350, h: 28 };
  var ICON_RECTS = [
    { x: 25.25, y: 874.01 },
    { x: 136.25, y: 873.01 },
    { x: 243.25, y: 875.01 }
  ];

  function make(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function makeImage(src, className, alt, eager) {
    var img = document.createElement('img');
    img.className = className || '';
    img.src = src;
    img.alt = alt || '';
    img.draggable = false;
    img.decoding = 'async';
    img.loading = eager ? 'eager' : 'lazy';
    return img;
  }

  function place(canvas, src, rect, className, z, eager) {
    var img = makeImage(src, 'mai-card__layer ' + className, '', eager);
    img.style.left = rect.x + 'px';
    img.style.top = rect.y + 'px';
    img.style.width = rect.w + 'px';
    img.style.height = rect.h + 'px';
    img.style.zIndex = String(z);
    canvas.appendChild(img);
    return img;
  }

  function fill(canvas, src, className, z, eager) {
    var img = makeImage(src, 'mai-card__layer mai-card__layer--fill ' + className, '', eager);
    img.style.zIndex = String(z);
    canvas.appendChild(img);
    return img;
  }

  function addText(canvas, className, rect, value, options) {
    var opts = options || {};
    var el = make('div', 'mai-card__text ' + className + (opts.align ? ' mai-card__text--' + opts.align : ''), value);
    el.style.left = rect.x + 'px';
    el.style.top = rect.y + 'px';
    el.style.width = rect.w + 'px';
    el.style.height = rect.h + 'px';
    el.style.fontSize = (opts.size || 18) + 'px';
    if (opts.color) el.style.color = opts.color;
    if (opts.spacing != null) el.style.letterSpacing = opts.spacing + 'px';
    if (opts.numeric) el.classList.add('mai-card__text--numeric');
    canvas.appendChild(el);
    return el;
  }

  function fitOne(el, max, min) {
    if (!el) return;
    var size = max;
    el.style.fontSize = size + 'px';
    var guard = 0;
    while (size > min && el.scrollWidth > el.clientWidth + 1 && guard < 40) {
      size -= 1;
      el.style.fontSize = size + 'px';
      guard += 1;
    }
  }

  function fitAll(root) {
    if (!root || !root.__texts) return;
    root.__texts.forEach(function (entry) {
      fitOne(entry.el, entry.max, entry.min);
    });
  }

  function setScale(root) {
    if (!root) return;
    var width = root.clientWidth;
    if (!width && root.parentElement) width = root.parentElement.clientWidth;
    if (!width) width = W;
    root.style.setProperty('--mai-scale', String(width / W));
  }

  function passDateText() {
    var now = new Date();
    var utc8 = new Date(now.getTime() + 8 * 60 * 60 * 1000);
    var expiry = new Date(Date.UTC(utc8.getUTCFullYear(), utc8.getUTCMonth(), utc8.getUTCDate() + 14));
    return expiry.getUTCFullYear() + '/' + (expiry.getUTCMonth() + 1) + '/' + expiry.getUTCDate();
  }

  function build(card, options) {
    if (!window.MaiData) throw new Error('MaiData 未加载');
    var opts = options || {};
    var detail = opts.detail !== false;
    var state = Object.assign({}, DEFAULTS, opts.state || {});
    var pass = window.MaiData.passById(state.passId);
    var ratingMode = state.ratingMode === 'b40' ? 'b40' : 'b50';
    var ratingValue = window.MaiData.formatRating(state.rating);
    var ratingDisplay = window.MaiData.displayRating(state.rating);
    var cardNumber = window.MaiData.digits(state.cardNumber, 20) || DEFAULTS.cardNumber;
    var username = String(state.username || DEFAULTS.username).slice(0, 8);
    var friendCode = window.MaiData.digits(state.friendCode, 15);

    var root = make('div', 'mai-card');
    var canvas = make('div', 'mai-card__canvas');
    root.appendChild(canvas);
    root.__texts = [];

    fill(canvas, window.MaiData.baseUrl(card, pass.id), 'mai-card__layer--base', 10, detail);
    fill(canvas, card.chara, 'mai-card__layer--chara', 20, detail);

    if (detail) {
      fill(canvas, window.MaiData.frameUrl(pass.id), 'mai-card__layer--frame', 30, true);
      place(canvas, window.MaiData.passNameUrl(pass.id), PASS_NAME_RECT[pass.id] || PASS_NAME_RECT.gold, 'mai-card__layer--passname', 40, true);
      place(canvas, window.MaiData.passIconUrl(pass.id), { x: ICON_RECTS[0].x, y: ICON_RECTS[0].y, w: 109, h: 109 }, 'mai-card__layer--icon', 45, true);
      place(canvas, RES + 'CardFrame/UI_CMA_Icon_Master_00.webp', { x: ICON_RECTS[1].x, y: ICON_RECTS[1].y, w: 109, h: 109 }, 'mai-card__layer--icon', 46, true);
      place(canvas, RES + 'CardFrame/UI_CMA_Icon_Rating_00.webp', { x: ICON_RECTS[2].x, y: ICON_RECTS[2].y, w: 109, h: 109 }, 'mai-card__layer--icon', 47, true);

      var ratingBase = ratingMode === 'b40'
        ? { x: 461.34, y: 33.58, w: 269, h: 70 }
        : { x: 461.34, y: 33.58, w: 270, h: 72 };
      place(canvas, window.MaiData.ratingBaseUrl(ratingMode, ratingValue), ratingBase, 'mai-card__layer--ratingbase', 50, true);

      // Blueprint: B50 Figure is at (461.34, 32.58), B40 Figure at (461.34, 28.58); digits sit at +22.2.
      var digitY = ratingMode === 'b40' ? 28.58 + 22.2 : 32.58 + 22.2;
      var digitRects = [112.43, 140.8, 169.8, 198.8, 226.8].map(function (offsetX) {
        return { x: 461.34 + offsetX, y: digitY };
      });
      var digits = ratingDisplay.split('');
      var startIndex = 5 - digits.length;
      digits.forEach(function (digit, index) {
        var r = digitRects[startIndex + index];
        place(canvas, window.MaiData.ratingDigitUrl(ratingMode, digit), { x: r.x, y: r.y, w: 30, h: ratingMode === 'b40' ? 34 : 32 }, 'mai-card__layer--ratingdigit', 55, true);
      });

      place(canvas, RES + 'CardUI/UI_CMA_SerialCode_Base_00.webp', { x: 141.5, y: 999.19, w: 486, h: 28 }, 'mai-card__layer--ui', 60, true);
      place(canvas, RES + 'CardUI/UI_CMA_Name_Base_00.webp', { x: 0, y: 796.41, w: 302, h: 78 }, 'mai-card__layer--ui', 60, true);
      place(canvas, RES + 'CardUI/UI_CMA_QRCode_Base_00.webp', { x: 553.62, y: 840.19, w: 159, h: 159 }, 'mai-card__layer--ui', 60, true);
      place(canvas, RES + 'CardUI/UI_CMA_User_Name_Base_00.webp', { x: 462.54, y: 110.14, w: 266, h: 40 }, 'mai-card__layer--ui', 60, true);
      place(canvas, RES + 'CardUI/UI_CMA_FriendCode_Base_00.webp', { x: 462.54, y: 148.14, w: 266, h: 35 }, 'mai-card__layer--ui', 60, true);
      if (!friendCode) {
        place(canvas, RES + 'CardUI/UI_CMA_No_FriendCode_00.webp', { x: 536.03, y: 159.73, w: 190, h: 12 }, 'mai-card__layer--ui', 61, true);
      }

      root.__texts.push({ el: addText(canvas, 'mai-card__text--chara', { x: 3.05, y: 802, w: 248.36, h: 22.9 }, card.name, { size: 15, color: '#654405', align: 'center' }), max: 15, min: 9 });
      root.__texts.push({ el: addText(canvas, 'mai-card__text--user', { x: 467.11, y: 112.6, w: 189.91, h: 34.08 }, username, { size: 30, color: '#111111', align: 'left', spacing: 1 }), max: 30, min: 14 });
      if (friendCode) {
        root.__texts.push({ el: addText(canvas, 'mai-card__text--friend', { x: 535.36, y: 152.06, w: 190.01, h: 26.5 }, friendCode, { size: 18, color: '#111111', align: 'left', numeric: true }), max: 18, min: 10 });
      }
      root.__texts.push({ el: addText(canvas, 'mai-card__text--pass', { x: 41.24, y: 836.07, w: 98.22, h: 18.92 }, 'ブースト期限', { size: 15, color: '#654405', align: 'left' }), max: 15, min: 9 });
      root.__texts.push({ el: addText(canvas, 'mai-card__text--date', { x: 153.33, y: 835.07, w: 127.04, h: 22.34 }, passDateText(), { size: 20, color: '#654405', align: 'left', numeric: true }), max: 20, min: 10 });
      root.__texts.push({ el: addText(canvas, 'mai-card__text--serial', CARD_NUMBER_RECT, cardNumber, { size: 15, color: '#ffffff', align: 'center', spacing: 1, numeric: true }), max: 15, min: 9 });
      root.__texts.push({ el: addText(canvas, 'mai-card__text--maimai', { x: 410.12, y: 1000.65, w: 102.28, h: 20.98 }, '[maimai DX]', { size: 17, color: '#ffffff', align: 'center' }), max: 17, min: 9 });
      root.__texts.push({ el: addText(canvas, 'mai-card__text--unique', { x: 510.4, y: 1003.94, w: 89.73, h: 17.69 }, window.MaiData.uniqueIdText(card), { size: 16, color: '#ffffff', align: 'center', numeric: true }), max: 16, min: 8 });

      place(canvas, RES + 'CardUI/UI_DMY_QRCode_00.webp', QR_RECT, 'mai-card__layer--qr', 75, true);

      if (opts.holo && window.MaiHolo && typeof window.MaiHolo.mount === 'function') {
        window.MaiHolo.mount(canvas, card, pass.id, 25);
      }
    }

    if (opts.sample !== false && detail) {
      var watermark = make('div', 'mai-card__watermark');
      watermark.setAttribute('aria-hidden', 'true');
      for (var i = 0; i < 8; i += 1) watermark.appendChild(make('span', '', 'SAMPLE'));
      canvas.appendChild(watermark);
    }

    root.__setScale = function () { setScale(root); };
    root.__fit = function () { fitAll(root); };
    root.__destroy = function () {};
    root.__card = card;
    return root;
  }

  function render(container, card, options) {
    if (!container || !card) return null;
    if (container.__maiCard && container.__maiCard.__destroy) container.__maiCard.__destroy();
    container.textContent = '';
    var root = build(card, options);
    container.appendChild(root);
    container.__maiCard = root;
    root.__setScale();
    root.__fit();
    if (window.requestAnimationFrame) {
      window.requestAnimationFrame(function () {
        if (!root.isConnected) return;
        root.__setScale();
        root.__fit();
      });
    }
    if (document.fonts && document.fonts.ready && document.fonts.ready.then) {
      document.fonts.ready.then(function () {
        if (root.isConnected) root.__fit();
      });
    }
    if (window.ResizeObserver) {
      var observer = new ResizeObserver(function () { setScale(root); });
      observer.observe(root);
      root.__destroy = function () { observer.disconnect(); };
    } else {
      var onResize = function () { setScale(root); };
      window.addEventListener('resize', onResize);
      root.__destroy = function () { window.removeEventListener('resize', onResize); };
    }
    return root;
  }

  window.MaiCard = {
    render: render,
    build: build,
    W: W,
    H: H,
    CARD_NUMBER_RECT: CARD_NUMBER_RECT,
    DEFAULT_USERNAME: DEFAULTS.username
  };
})();
