/* O.N.G.E.K.I. holo (镭射) compositor for the detail preview.
   Rebuilds the coverage mask described by GekiChuMaiCARD/ONGEKI/MU3Holo.ocdocument:
   dark artwork in the blueprint composite becomes foil, white protection shapes
   (UI plates, text strokes, icons) erase it. The mask is then tinted by a prismatic
   sheet and blended over the card, mirroring the mai-holo.js technique. */
(function () {
  'use strict';

  var meta = window.ONGEKI_META || {};
  var W = 768;
  var H = 1052;
  var RES = meta.resRoot || window.ASSET_BASE + '/WebAssets/Resources_MU3/';
  var CE = RES + 'CardElement/';
  var PACK = RES + 'CardmakerPack/';
  var ATTR_ICON = { Fire: '00_Red', Aqua: '01_Bule', Leaf: '02_Green' };
  var RARE_ICON = { N: '00_N', R: '01_R', SR: '02_SR', SRPlus: '05_SRPlus', SSR: '03_SSR' };
  var SHOW_KEYS = ['kaika', 'rarityAttribute', 'skillFrame', 'charaName', 'grade', 'userName', 'qrcode', 'stars'];
  var DILATE = 5;
  var MAX_CACHE = 20;
  var URL_OBJ = window.URL || window.webkitURL || null;
  var CAN_BLOB = !!(URL_OBJ && URL_OBJ.createObjectURL && document.createElement('canvas').toBlob);
  var DILATE_OFFSETS = [
    [0, 0], [DILATE, 0], [-DILATE, 0], [0, DILATE], [0, -DILATE],
    [3.5, 3.5], [3.5, -3.5], [-3.5, 3.5], [-3.5, -3.5]
  ];
  var FONT_STACK = '"SEGA Humming", "SEGA MaruGothic DB", sans-serif';

  var imageCache = {};
  var maskCache = {};
  var maskOrder = [];
  var maskPending = {};
  var fontsReady = null;

  function pad3(value) {
    var text = String(value == null ? '' : value);
    while (text.length < 3) text = '0' + text;
    return text;
  }

  /* ModeName 文字保护层与正卡一致：取卡片「学校 · 代表」文案（dict.schools）；
     学校 id 0（"-"）或空值不绘制。 */
  function schoolTextOf(card) {
    var text = card.schoolName;
    if (text == null && window.OngekiData && typeof window.OngekiData.schoolName === 'function') {
      text = window.OngekiData.schoolName(card.schoolId);
    }
    text = text == null ? '' : String(text).trim();
    return text === '-' ? '' : text;
  }

  function loadImage(src) {
    if (!src) return Promise.resolve(null);
    if (imageCache[src]) return imageCache[src];
    imageCache[src] = new Promise(function (resolve) {
      var image = new Image();
      image.crossOrigin = 'anonymous';
      image.decoding = 'async';
      image.onload = function () { resolve(image); };
      image.onerror = function () { resolve(null); };
      image.src = src;
    });
    return imageCache[src];
  }

  function ensureFonts() {
    if (fontsReady) return fontsReady;
    var tasks = [];
    if (document.fonts && document.fonts.load) {
      ['400 44px "SEGA Humming"', '400 20px "SEGA Humming"', '400 44px "SEGA MaruGothic DB"'].forEach(function (spec) {
        try { tasks.push(document.fonts.load(spec).catch(function () { return null; })); } catch (error) { /* ignore */ }
      });
    }
    fontsReady = Promise.all(tasks).catch(function () { return null; });
    return fontsReady;
  }

  function canvasOf() {
    var canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    return canvas;
  }

  function contextOf(canvas) {
    return canvas.getContext('2d', { willReadFrequently: true });
  }

  function skillOf(card, kaikaMode) {
    /* 列表页与详情页都使用构建期 JSON 数据层（OngekiData）。 */
    var factory = window.OngekiData || window.Mu3Xml;
    if (!factory || !factory.skillsById) return null;
    var id = kaikaMode === 'chokaika' && card.superSkillId ? card.superSkillId : card.skillId;
    if (!id) return null;
    var skill = factory.skillsById[String(id)];
    if (!skill || !skill.type || skill.type === 'none') return null;
    return skill;
  }

  /* Build the ordered blueprint operations. Every holo-art layer is full canvas;
     protection shapes are placed with the same boxes used by mu3-card.js. */
  function buildOps(card, state) {
    var ops = [];
    var flags = card.flags || {};
    var show = state.show || {};
    var rare = card.rarity || 'N';
    var attr = card.attribute || 'Fire';
    var kaikaMode = state.kaikaMode || 'normal';
    var allOff = SHOW_KEYS.every(function (key) { return !show[key]; });
    var bgRare = rare === 'SRPlus' ? 'SR' : rare;

    function art(src, mask) { ops.push({ kind: 'art', src: src, mask: mask || '' }); }
    function shape(src, box) { ops.push({ kind: 'shape', src: src, box: box }); }
    function plate(src, box) { ops.push({ kind: 'plate', src: src, box: box }); }
    function text(opts) { ops.push({ kind: 'text', opts: opts }); }

    /* 93 cards ship a dedicated full-card foil plate (UI_Card_Holo). Its line art
       is *transparent on a white base* (unlike the generic foil pattern layers),
       so it has to be flattened over pure black: transparent lines become the
       foil, the white base becomes the untouched card. The plate already combines
       the background / character / frame foil effects, therefore none of the
       generic foil layers below are drawn for these cards. */
    if (flags.hasCardHolo) {
      ops.push({ kind: 'fill', color: '#000000' });
      art(PACK + 'UI_Card_Holo/Base/UI_Card_Holo_' + card.id + '.webp');
    } else {
      /* 1. background foil, keyed by rarity. */
      art(CE + 'BackgroundHolo/UI_Card_Horo_BG_' + bgRare + '_00.webp');

      /* 2. N / R frame foil. */
      if (rare === 'N' || rare === 'R') {
        art(CE + 'FrameHolo/UI_Card_Horo_Frame_' + rare + '_00.webp');
      }

      /* 3. character foil pattern clipped by the per-card character mask. */
      if (flags.hasMask) {
        art(CE + 'CharaHolo/UI_Card_Horo_CharaMask_00.webp',
          PACK + 'UI_Card_Chara_Mask/Base/UI_Card_Chara_Mask_' + card.id + '.webp');
      }

      /* 4. SR / SR+ / SSR frame foil (drawn above the character, like the blueprint).
         Frame art itself is swapped by mu3-card.js; here we only add the foil pattern. */
      if (rare === 'SR') {
        art(CE + 'FrameHolo/UI_Card_Horo_Frame_SR_01.webp');
      } else if (rare === 'SRPlus' || rare === 'SSR') {
        art(CE + 'FrameHolo/UI_Card_Horo_Frame_SSR_00.webp');
      }
    }

    /* 6. signature foil: only in full-clear flash (all element toggles off). */
    if (allOff && card.isSpecialPrint && flags.hasSpecialPrint) {
      art(PACK + 'UI_Card_Holo_SignMask/Base/UI_Card_Holo_SignMask_' + card.id + '.webp');
      art(CE + 'CharaHolo/UI_Card_Horo_Sign_Mask_00.webp',
        PACK + 'UI_Card_Holo_Sign/Base/UI_Card_Holo_Sign_' + card.id + '.webp');
    }

    /* 7. white protection shapes (erase foil under visible UI elements). */
    if (show.skillFrame && skillOf(card, kaikaMode)) {
      plate(CE + 'SkillMask/UI_Card_Skill_Mask.webp', { x: 29.95, y: 836.54, w: 632, h: 112 });
    }

    plate(CE + 'CardUIMask/UI_Card_rightsplate_Mask.webp', { x: 0, y: H - 51, w: 768, h: 51 });

    if (show.grade) {
      var gradeId = Number(card.gradeId);
      if (gradeId >= 1 && gradeId <= 6) {
        shape(CE + 'Grade/UI_Card_Grade_0000' + gradeId + '.webp', { x: 631.7, y: 0, w: 94, h: 142 });
      }
    }

    if (show.charaName) {
      if (card.isCommonModel) {
        shape(CE + 'CardUI/UI_Card_CMN_3D_Icon_00.webp', { x: 586.25, y: 748.75, w: 107.59, h: 28.76, rotate: -6.4 });
      }
      if (card.charaName) {
        text({ text: card.charaName, box: { x: 7.09, y: 740.5, w: 693.84, h: 41.38, rotate: -6.4 }, size: 44, stroke: 12, align: 'end', spacing: 0.2 });
      }
      if (card.nickname) {
        text({ text: card.nickname, box: { x: -13.91, y: 694.5, w: 693.84, h: 41.38, rotate: -6.4 }, size: 20, stroke: 8, align: 'end', spacing: 1.5 });
      }
      var modeText = schoolTextOf(card);
      if (card.isCommonModel && modeText) {
        text({ text: modeText, box: { x: -107.05, y: 787.43, w: 693.84, h: 41.38, rotate: -6.4 }, size: 15, stroke: 3, align: 'end' });
      }
    }

    if (show.userName) {
      shape(CE + 'CardUI/UI_Card_UserName_00.webp', { x: 556, y: 790.97, w: 212, h: 56 });
    }

    if (show.qrcode) {
      shape(CE + 'CardUI/UI_Card_qr_base_00.webp', { x: 556.38, y: 842.97, w: 158, h: 158 });
    }

    if (show.stars) {
      /* Star mask differs by rarity: N cards have 11 star slots (Mask_00, 400px wide),
         R/SR/SRPlus/SSR have 5 slots (Mask_01, content only covers the first ~5). */
      var starMask = rare === 'N' ? 'UI_Card_Star_Mask_00.webp' : 'UI_Card_Star_Mask_01.webp';
      plate(CE + 'StarMask/' + starMask, { x: 150.91, y: 787.75, w: 419, h: 58 });
      plate(CE + 'AttackMask/UI_Card_max_Mask.webp', { x: 24.57, y: 735.06, w: 138, h: 107 });
    }

    if (show.rarityAttribute) {
      shape(CE + 'Icon/UI_Card_Attribute_' + (ATTR_ICON[attr] || ATTR_ICON.Fire) + '.webp', { x: 19.95, y: 22.24, w: 130, h: 130 });
      shape(CE + 'Icon/UI_Card_Rare_' + (RARE_ICON[rare] || RARE_ICON.N) + '.webp', { x: 118.86, y: 25.49, w: 208, h: 118 });
    }

    if (show.kaika && kaikaMode !== 'normal') {
      var printMark = kaikaMode === 'chokaika'
        ? CE + 'Kaika/UI_Card_PrintMark_02_tyoukaika.webp'
        : CE + 'Kaika/UI_Card_PrintMark_01_kaika.webp';
      shape(printMark, { x: 25, y: 160.25, w: 174, h: 152 });
    }

    if (flags.hasRights) {
      shape(PACK + 'UI_Rights/Base/UI_Rights_' + pad3(card.rightsId) + '.webp', { x: 28, y: 942, w: 520, h: 64 });
    }

    return ops;
  }

  function drawImageBox(ctx, image, box) {
    var x = box.x;
    var y = box.y;
    var w = box.w;
    var h = box.h;
    if (box.rotate) {
      ctx.save();
      ctx.translate(x + w / 2, y + h / 2);
      ctx.rotate(box.rotate * Math.PI / 180);
      ctx.drawImage(image, -w / 2, -h / 2, w, h);
      ctx.restore();
    } else {
      ctx.drawImage(image, x, y, w, h);
    }
  }

  function resetTemp(ctx) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, W, H);
  }

  function drawMasked(ctx, temp, image, mask) {
    var tctx = temp.getContext('2d');
    resetTemp(tctx);
    tctx.drawImage(image, 0, 0, W, H);
    tctx.globalCompositeOperation = 'destination-in';
    tctx.drawImage(mask, 0, 0, W, H);
    tctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(temp, 0, 0);
  }

  function drawWhiteShape(ctx, temp, image, box) {
    var tctx = temp.getContext('2d');
    resetTemp(tctx);
    DILATE_OFFSETS.forEach(function (offset) {
      drawImageBox(tctx, image, { x: box.x + offset[0], y: box.y + offset[1], w: box.w, h: box.h, rotate: box.rotate });
    });
    tctx.globalCompositeOperation = 'source-in';
    tctx.fillStyle = '#ffffff';
    tctx.fillRect(0, 0, W, H);
    tctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(temp, 0, 0);
  }

  function drawWhiteText(ctx, temp, opts) {
    var box = opts.box;
    var tctx = temp.getContext('2d');
    resetTemp(tctx);
    tctx.save();
    tctx.translate(box.x + box.w / 2, box.y + box.h / 2);
    tctx.rotate((box.rotate || 0) * Math.PI / 180);
    tctx.font = '400 ' + opts.size + 'px ' + FONT_STACK;
    try { tctx.letterSpacing = (opts.spacing || 0) + 'px'; } catch (error) { /* ignore */ }
    tctx.textAlign = opts.align === 'end' ? 'right' : (opts.align === 'center' ? 'center' : 'left');
    tctx.textBaseline = 'middle';
    tctx.lineJoin = 'round';
    tctx.lineCap = 'round';
    tctx.fillStyle = '#ffffff';
    tctx.strokeStyle = '#ffffff';
    tctx.lineWidth = opts.stroke || 0;
    var anchorX = opts.align === 'end' ? box.w / 2 : (opts.align === 'center' ? 0 : -box.w / 2);
    if (opts.stroke) tctx.strokeText(opts.text, anchorX, 0);
    tctx.fillText(opts.text, anchorX, 0);
    tctx.restore();
    ctx.drawImage(temp, 0, 0);
  }

  function drawOps(ops, images) {
    var main = canvasOf();
    var ctx = contextOf(main);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);
    var temp = canvasOf();

    ops.forEach(function (op) {
      if (op.kind === 'fill') {
        ctx.fillStyle = op.color || '#000000';
        ctx.fillRect(0, 0, W, H);
        return;
      }
      if (op.kind === 'text') {
        drawWhiteText(ctx, temp, op.opts);
        return;
      }
      var image = images[op.src];
      if (!image) return;
      if (op.kind === 'art') {
        var mask = op.mask ? images[op.mask] : null;
        if (op.mask && !mask) return;
        if (mask) drawMasked(ctx, temp, image, mask);
        else ctx.drawImage(image, 0, 0, W, H);
      } else if (op.kind === 'plate') {
        ctx.drawImage(image, op.box.x, op.box.y, op.box.w, op.box.h);
      } else if (op.kind === 'shape') {
        drawWhiteShape(ctx, temp, image, op.box);
      }
    });

    return main;
  }

  /* Foil coverage = darkness of the blueprint composite (verified against the
     legacy OpenCard print export FMU3Holo_*.png). */
  function toCoverageCanvas(source) {
    var sourceCtx = contextOf(source);
    var input = sourceCtx.getImageData(0, 0, W, H).data;
    var outCanvas = canvasOf();
    var outCtx = contextOf(outCanvas);
    var image = outCtx.createImageData(W, H);
    var output = image.data;
    var total = W * H;
    for (var i = 0, p = 0; i < total; i += 1, p += 4) {
      var lum = input[p] * 0.2126 + input[p + 1] * 0.7152 + input[p + 2] * 0.0722;
      var alpha = 255 - lum;
      if (alpha < 0) alpha = 0; else if (alpha > 255) alpha = 255;
      output[p] = 255;
      output[p + 1] = 255;
      output[p + 2] = 255;
      output[p + 3] = alpha;
    }
    outCtx.putImageData(image, 0, 0);
    return outCanvas;
  }

  function blobUrl(canvas) {
    return new Promise(function (resolve, reject) {
      if (!CAN_BLOB) {
        try { resolve(canvas.toDataURL('image/png')); } catch (error) { reject(error); }
        return;
      }
      try {
        canvas.toBlob(function (blob) {
          if (!blob) {
            try { resolve(canvas.toDataURL('image/png')); } catch (error) { reject(error); }
            return;
          }
          resolve(URL_OBJ.createObjectURL(blob));
        }, 'image/png');
      } catch (error) {
        try { resolve(canvas.toDataURL('image/png')); } catch (inner) { reject(inner); }
      }
    });
  }

  function compose(card, state) {
    var startedAt = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    var ops = buildOps(card, state);
    var sources = {};
    ops.forEach(function (op) {
      if (op.src) sources[op.src] = true;
      if (op.mask) sources[op.mask] = true;
    });
    var list = Object.keys(sources);
    return ensureFonts().then(function () {
      return Promise.all(list.map(loadImage));
    }).then(function (images) {
      var map = {};
      list.forEach(function (src, index) { map[src] = images[index]; });
      var canvas = toCoverageCanvas(drawOps(ops, map));
      var endedAt = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
      api.lastComposeMs = Math.round(endedAt - startedAt);
      api.lastSources = list.length;
      api.lastOpFiles = ops.map(function (op) {
        var base = (op.src || '').split('/').pop();
        return op.kind + ':' + (base || op.color || '');
      });
      return canvas;
    });
  }

  function variantKey(card, state) {
    var bits = SHOW_KEYS.map(function (key) { return state.show && state.show[key] ? '1' : '0'; }).join('');
    return [card.id, bits, state.kaikaMode || 'normal', state.useSpecialPrint ? 1 : 0].join('|');
  }

  function maskFor(key, factory) {
    if (maskCache[key]) return Promise.resolve(maskCache[key]);
    if (maskPending[key]) return maskPending[key];
    var promise = factory().then(blobUrl).then(function (url) {
      maskCache[key] = url;
      maskOrder.push(key);
      while (maskOrder.length > MAX_CACHE) {
        var stale = maskOrder.shift();
        var staleUrl = maskCache[stale];
        if (staleUrl && URL_OBJ && staleUrl.indexOf('blob:') === 0) {
          try { URL_OBJ.revokeObjectURL(staleUrl); } catch (error) { /* ignore */ }
        }
        delete maskCache[stale];
      }
      return url;
    });
    maskPending[key] = promise;
    promise.then(function () { delete maskPending[key]; }, function () { delete maskPending[key]; });
    return promise;
  }

  function makeLayer(className) {
    var node = document.createElement('div');
    node.className = className;
    return node;
  }

  function mount(canvas, card, options) {
    options = options || {};
    if (!canvas || !card) return null;

    var root = makeLayer('mu3-card__holo');
    root.setAttribute('aria-hidden', 'true');
    var layers = [
      makeLayer('mu3-card__holo-layer mu3-card__holo-layer--bottom'),
      makeLayer('mu3-card__holo-layer mu3-card__holo-layer--middle'),
      makeLayer('mu3-card__holo-layer mu3-card__holo-layer--top')
    ];
    layers.forEach(function (layer) { root.appendChild(layer); });
    root.appendChild(makeLayer('mu3-card__holo-layer mu3-card__holo-layer--glare'));
    canvas.appendChild(root);

    var state = {
      holo: options.holo !== false,
      show: Object.assign({}, options.show || {}),
      kaikaMode: options.kaikaMode || 'normal',
      useSpecialPrint: !!options.useSpecialPrint
    };
    var token = 0;

    function refresh() {
      token += 1;
      var current = token;
      if (!state.holo) {
        root.classList.remove('is-ready');
        return;
      }
      var snapshot = {
        show: Object.assign({}, state.show),
        kaikaMode: state.kaikaMode,
        useSpecialPrint: state.useSpecialPrint
      };
      var key = variantKey(card, snapshot);
      maskFor(key, function () { return compose(card, snapshot); }).then(function (url) {
        if (current !== token) return;
        var value = 'url("' + url + '")';
        layers.forEach(function (layer) { layer.style.setProperty('--mu3-holo-mask', value); });
        root.classList.add('is-ready');
      }).catch(function () {
        if (current !== token) return;
        root.classList.remove('is-ready');
      });
    }

    function update(patch) {
      if (!patch) return;
      if (Object.prototype.hasOwnProperty.call(patch, 'holo')) state.holo = !!patch.holo;
      if (patch.show) state.show = Object.assign({}, state.show, patch.show);
      if (patch.kaikaMode) state.kaikaMode = patch.kaikaMode;
      if (Object.prototype.hasOwnProperty.call(patch, 'useSpecialPrint')) state.useSpecialPrint = !!patch.useSpecialPrint;
      refresh();
    }

    refresh();

    return {
      update: update,
      destroy: function () {
        token += 1;
        if (root.parentNode) root.parentNode.removeChild(root);
      }
    };
  }

  var api = {};
  window.Mu3Holo = api;
  api.lastComposeMs = 0;
  api.lastSources = 0;
  Object.assign(api, {
    mount: mount,
    W: W,
    H: H,
    SHOW_KEYS: SHOW_KEYS.slice(),
    clearCache: function () {
      Object.keys(maskCache).forEach(function (key) {
        var url = maskCache[key];
        if (url && URL_OBJ && url.indexOf('blob:') === 0) {
          try { URL_OBJ.revokeObjectURL(url); } catch (error) { /* ignore */ }
        }
      });
      maskCache = {};
      maskOrder = [];
    }
  });
})();