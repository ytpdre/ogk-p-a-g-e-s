/* CHUNITHM card renderer. Builds a 768 x 1052 logical card and scales it to fit. */
(function () {
  'use strict';

  var W = 768;
  var H = 1052;
  var FIGURE_BASE = window.ASSET_BASE + '/WebAssets/Resources_CHU/Figure/UI_NUM_9pt_Parameter_';
  // CardNumber in CHU.ocdocument: cb anchor, x=-4mm, y=1007mm, 300x20.
  // cb => left = W/2 + x - width/2; top = H - y - height.
  var CARD_NUMBER_RECT = { left: 230, top: 25, width: 300, height: 20 };
  var DEFAULT_CARD_NUMBER = '00000000000000000000';

  function make(tag, className, text) {
    var el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
  }

  function makeImage(src, className, width, height, alt, eager) {
    var img = document.createElement('img');
    img.className = className;
    img.src = src;
    img.alt = alt || '';
    img.width = width;
    img.height = height;
    img.decoding = 'async';
    img.loading = eager ? 'eager' : 'lazy';
    img.draggable = false;
    return img;
  }

  function fillLayer(src, className, alt, eager) {
    return makeImage(src, 'chu-card__layer chu-card__layer--fill ' + className, W, H, alt, eager);
  }

  function addSlot(canvas, src, x, y, width, height, rotation, anchor) {
    var slot = make('div', 'chu-card__slot');
    slot.style.left = x + 'px';
    slot.style.top = y + 'px';
    slot.style.width = width + 'px';
    slot.style.height = height + 'px';
    var shift = anchor === 'lt' ? '0' : '-50%';
    slot.style.transform = 'translate(' + shift + ', ' + shift + ') rotate(' + rotation + 'deg)';
    slot.appendChild(makeImage(src, '', width, height, '', false));
    canvas.appendChild(slot);
    return slot;
  }

  function addFigureGroup(canvas, digits, config) {
    var group = make('div', 'chu-card__figures');
    group.style.left = config.x + 'px';
    group.style.top = config.y + 'px';
    group.style.width = config.w + 'px';
    group.style.height = config.h + 'px';
    var transform = 'rotate(' + config.rot + 'deg)';
    if (config.scale && config.scale < 1) transform += ' scale(' + config.scale.toFixed(4) + ')';
    group.style.transform = transform;

    config.slots.forEach(function (slot, index) {
      if (config.hideLeading && index < config.hideLeading) return;
      var digit = digits[index];
      var img = makeImage(FIGURE_BASE + pad(digit, 2) + '.webp', '', 37, 40, '', true);
      img.style.left = slot.left + 'px';
      img.style.top = slot.top + 'px';
      group.appendChild(img);
    });

    group.setAttribute('aria-hidden', 'true');
    canvas.appendChild(group);
    return group;
  }

  function pad(value, length) {
    var text = String(value);
    while (text.length < length) text = '0' + text;
    return text.slice(-length);
  }

  function formatCardNumber(value) {
    var digits = String(value || '').replace(/\D/g, '').slice(0, 20) || DEFAULT_CARD_NUMBER;
    return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
  }

  function fitSingleLine(el, max, min) {
    var size = max;
    el.style.fontSize = size + 'px';
    while (size > min && el.scrollWidth > el.clientWidth + 1) {
      size -= 1;
      el.style.fontSize = size + 'px';
    }
  }

  function fitMultiline(el, max, min) {
    var size = max;
    el.style.fontSize = size + 'px';
    while (size > min && el.scrollHeight > el.clientHeight + 1) {
      size -= 1;
      el.style.fontSize = size + 'px';
    }
  }

  function fitText(root) {
    var chara = root.querySelector('.chu-card__text--chara');
    var skillName = root.querySelector('.chu-card__text--skillname');
    var skillDesc = root.querySelector('.chu-card__text--skilldesc');
    if (chara) fitSingleLine(chara, 24, 13);
    if (skillName) fitSingleLine(skillName, 24, 13);
    if (skillDesc) fitMultiline(skillDesc, 24, 8);
  }

  function setScale(root) {
    var width = root.clientWidth;
    if (!width) return;
    root.style.setProperty('--chu-scale', String(width / W));
  }

  function addText(canvas, className, rect, value) {
    var el = make('div', 'chu-card__text ' + className, value);
    el.style.left = rect.left + 'px';
    el.style.top = rect.top + 'px';
    el.style.width = rect.width + 'px';
    el.style.height = rect.height + 'px';
    canvas.appendChild(el);
    return el;
  }

  function build(card, options) {
    var detail = !!options.detail;
    var root = make('div', 'chu-card chu-card--' + (detail ? 'detail' : 'list'));
    var canvas = make('div', 'chu-card__canvas');
    var cardNumberText = null;

    root.setAttribute('data-card-id', card.id);
    if (detail) {
      root.setAttribute('role', 'img');
      root.setAttribute('aria-label', card.charaName + '，' + card.category + '，' + card.difficulty + '，卡片 ID ' + card.id);
    } else {
      root.setAttribute('aria-hidden', 'true');
    }

    canvas.appendChild(fillLayer(card.bg, 'chu-card__layer--bg', '', detail));
    canvas.appendChild(fillLayer(card.chara, 'chu-card__layer--chara', detail ? card.charaName : '', detail));

    if (detail) {
      canvas.appendChild(fillLayer(card.param, 'chu-card__layer--param', '', true));
      addSlot(canvas, card.logo, 424, 79.61, 341, 176, 0, 'lt');
      addSlot(canvas, card.label, 49.36, 566.36, 125, 36, 90);
      addSlot(canvas, card.label, 284.69, 1002.13, 125, 36, 0);
      addSlot(canvas, card.label, 718.3, 766.91, 125, 36, -90);

      // MISS 数字组：x / y 调整整组位置，slots 调整单个数字，前导零不显示。
      var missLeading = 2 - String(card.miss).length;
      addFigureGroup(canvas, pad(card.miss, 2).split(''), {
        x: 10, y: 880, w: 74, h: 40, rot: 90,
        hideLeading: missLeading > 0 ? missLeading : 0,
        slots: [{ left: 0, top: 0 }, { left: 25, top: 0 }]
      });

      // COMBO 数字组：DownFigure（无旋转，x 由左至右为百 / 十 / 个位，前导零不显示）。
      var comboLeading = 3 - String(card.combo).length;
      addFigureGroup(canvas, pad(card.combo, 3).split(''), {
        x: 569.25, y: 978.86, w: 94.25, h: 40, rot: 0,
        hideLeading: comboLeading > 0 ? comboLeading : 0,
        slots: [
          { left: 0, top: -1 },
          { left: 25, top: -1 },
          { left: 50.75, top: -2 }
        ]
      });

      // CHAIN 数字组：RightFigure（旋转 -90，x 由下至上为千 / 百 / 十 / 个位，前导零不显示）。
      var chainDigits = pad(card.chain, 4).split('');
      var chainLeading = 4 - String(card.chain).length;
      addFigureGroup(canvas, chainDigits, {
        x: 667.75, y: 396.47, w: 94.25, h: 40, rot: -90,
        hideLeading: chainLeading > 0 ? chainLeading : 0,
        slots: [
          { left: -25.07, top: -1 },
          { left: 0, top: -1 },
          { left: 25, top: -1 },
          { left: 50.75, top: -2 }
        ]
      });

      addText(canvas, 'chu-card__text--chara', { left: 38.4, top: 49, width: 691.2, height: 30 }, card.charaName);
      addText(canvas, 'chu-card__text--skillname', { left: 98, top: 856, width: 576, height: 30 }, card.skillName);
      addText(canvas, 'chu-card__text--skilldesc', { left: 89, top: 899.17, width: 585, height: 54.83 }, card.skillText);
      cardNumberText = addText(canvas, 'chu-card__text--cardnumber', CARD_NUMBER_RECT, '');
      cardNumberText.setAttribute('aria-hidden', 'true');

      var watermark = make('div', 'chu-card__watermark');
      watermark.setAttribute('aria-hidden', 'true');
      for (var watermarkIndex = 0; watermarkIndex < 8; watermarkIndex += 1) {
        watermark.appendChild(make('span', '', 'SAMPLE'));
      }
      canvas.appendChild(watermark);
    }

    root.appendChild(canvas);
    root.addEventListener('contextmenu', function (event) { event.preventDefault(); });
    root.addEventListener('dragstart', function (event) { event.preventDefault(); });

    root.__fit = function () {
      if (!root.isConnected) return;
      setScale(root);
      fitText(root);
    };

    root.__destroy = function () {
      if (root.__observer) root.__observer.disconnect();
    };

    if (detail) {
      root.__setCardNumber = function (value) {
        cardNumberText.textContent = formatCardNumber(value);
      };
      root.__setCardNumber(options.cardNumber || '');
    }

    if (typeof ResizeObserver !== 'undefined') {
      var observer = new ResizeObserver(function () {
        if (root.isConnected) setScale(root);
      });
      observer.observe(root);
      root.__observer = observer;
    } else {
      window.addEventListener('resize', function () { if (root.isConnected) setScale(root); });
    }

    return root;
  }

  function render(container, card, options) {
    var root = build(card, options || {});
    container.appendChild(root);
    requestAnimationFrame(function () { root.__fit(); });
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () { root.__fit(); });
    }
    return root;
  }

  window.ChuCard = {
    render: render,
    build: build,
    W: W,
    H: H,
    CARD_NUMBER_RECT: CARD_NUMBER_RECT
  };
})();
