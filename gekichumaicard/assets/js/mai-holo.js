/* maimai DX holo overlay, modeled on the Ongeki card gallery effect.
   The reference uses three stacked foil layers with different blend modes and
   an alpha mask. Here we build two masks from the local assets:
   body = background halftone minus the character silhouette minus UIMask;
   frame = frame holo lines minus UIMask. The character mask is only subtracted
   from body. Each group gets bottom/middle/top foil layers, so the multiply top
   layer still colors white areas that a single color-dodge layer would lose. */
(function () {
  'use strict';

  var W = 768;
  var H = 1052;
  var MASK_W = 384;
  var MASK_H = 526;
  var RES = window.ASSET_BASE + '/WebAssets/Resources_MAI/';
  var URLObj = window.URL || window.webkitURL;
  var MAX_CACHE = 24;
  var FRAME_FILE = {
    gold: 'Goldframe_holo.webp',
    goldOld: 'Goldframe_holo.webp',
    silver: 'Sliverframe_holo.webp',
    bronze: 'Bronzeframe_holo.webp',
    freedom: 'Freedomframe_holo.webp'
  };
  var COLORS = ['#dbcc57', '#78c738', '#39c0b7', '#4964d0', '#aa47d1', '#cc388c',
    '#cc388c', '#aa47d1', '#4964d0', '#39c0b7', '#78c738', '#dbcc57'];
  var FRAME_SHEET = 'linear-gradient(75deg,' + COLORS.map(function (color, index) {
    return color + ' ' + (index * 100 / 12).toFixed(3) + '%';
  }).join(',') + ', #dbcc57 100%)';
  var STATIC = Object.create(null);
  var cache = Object.create(null);
  var cacheOrder = [];
  var pending = Object.create(null);
  var sheets = null;
  var sheetsPending = null;

  function pad6(id) {
    var s = String(id == null ? '' : id).replace(/\D/g, '');
    while (s.length < 6) s = '0' + s;
    return s.slice(-6);
  }

  function loadImage(src) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.crossOrigin = 'anonymous';
      img.decoding = 'async';
      img.onload = function () { resolve(img); };
      img.onerror = function () { reject(new Error('mai-holo image failed: ' + src)); };
      img.src = src;
    });
  }

  function loadStatic(src) {
    if (!STATIC[src]) STATIC[src] = loadImage(src);
    return STATIC[src];
  }

  function readLayer(img, dx, dy, dw, dh) {
    var c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    var ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('mai-holo: 2d context unavailable');
    ctx.drawImage(img, dx, dy, dw, dh);
    var data = ctx.getImageData(0, 0, W, H).data;
    c.width = 0;
    c.height = 0;
    return data;
  }

  function addCoverage(cover, data, light) {
    for (var i = 0; i < data.length; i += 4) {
      var a = data[i + 3];
      if (!a) continue;
      var lum = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
      var m = light ? a * lum / 255 : a * (255 - lum) / 255;
      var idx = i >> 2;
      if (m > cover[idx]) cover[idx] = m;
    }
  }

  function cutCoverage(cover, data) {
    for (var i = 0; i < data.length; i += 4) {
      var a = data[i + 3];
      if (!a) continue;
      var idx = i >> 2;
      cover[idx] = cover[idx] * (255 - a) / 255;
    }
  }

  function revoke(url) {
    if (url && url.indexOf('blob:') === 0 && URLObj && URLObj.revokeObjectURL) {
      URLObj.revokeObjectURL(url);
    }
  }

  function blobFromCanvas(c) {
    return new Promise(function (resolve, reject) {
      if (c.toBlob && URLObj && URLObj.createObjectURL) {
        c.toBlob(function (blob) {
          if (!blob) { reject(new Error('mai-holo: empty blob')); return; }
          resolve(URLObj.createObjectURL(blob));
        }, 'image/png');
      } else {
        resolve(c.toDataURL('image/png'));
      }
    });
  }

  function encodeMask(cover) {
    var full = document.createElement('canvas');
    full.width = W;
    full.height = H;
    var fctx = full.getContext('2d');
    if (!fctx) throw new Error('mai-holo: 2d context unavailable');
    var image = fctx.createImageData(W, H);
    var data = image.data;
    for (var i = 0; i < cover.length; i += 1) {
      var j = i * 4;
      data[j] = 255;
      data[j + 1] = 255;
      data[j + 2] = 255;
      data[j + 3] = cover[i];
    }
    fctx.putImageData(image, 0, 0);
    var small = document.createElement('canvas');
    small.width = MASK_W;
    small.height = MASK_H;
    var sctx = small.getContext('2d');
    if (!sctx) throw new Error('mai-holo: 2d context unavailable');
    sctx.drawImage(full, 0, 0, MASK_W, MASK_H);
    full.width = 0;
    full.height = 0;
    return blobFromCanvas(small).then(function (url) {
      small.width = 0;
      small.height = 0;
      return url;
    });
  }

  function subtractCoverage(cover, cut) {
    for (var i = 0; i < cover.length; i += 1) {
      if (!cut[i]) continue;
      cover[i] = cover[i] * (255 - cut[i]) / 255;
    }
  }

  function remember(key, item) {
    if (cache[key]) {
      revoke(cache[key].body);
      revoke(cache[key].frame);
    }
    cache[key] = item;
    if (cacheOrder.indexOf(key) === -1) cacheOrder.push(key);
    while (cacheOrder.length > MAX_CACHE) {
      var old = cacheOrder.shift();
      if (old && cache[old]) {
        revoke(cache[old].body);
        revoke(cache[old].frame);
        delete cache[old];
      }
    }
  }

  function maskFor(card, passId) {
    var key = String(card.id) + '|' + passId;
    if (cache[key]) return Promise.resolve(cache[key]);
    if (pending[key]) return pending[key];
    var frameFile = FRAME_FILE[passId] || FRAME_FILE.gold;
    var jobs = [
      loadStatic(RES + 'Cardholo/Background.webp'),
      loadStatic(RES + 'Cardholo/Mask.webp'),
      loadStatic(RES + 'Cardholo/' + frameFile),
      loadImage(RES + 'Charamask/UI_CardCharaMask_' + pad6(card.id) + '.webp')
    ];
    pending[key] = Promise.all(jobs).then(function (images) {
      var body = new Uint8Array(W * H);
      var charaMask = new Uint8Array(W * H);
      var frame = new Uint8Array(W * H);
      addCoverage(body, readLayer(images[0], 0, 0, W, H), false);
      addCoverage(charaMask, readLayer(images[3], 0, 0, W, H), true);
      addCoverage(frame, readLayer(images[2], 0, 0, W, H), false);
      subtractCoverage(body, charaMask);
      var uiH = images[1].height || 1026;
      var ui = readLayer(images[1], 0, H - uiH, W, uiH);
      cutCoverage(body, ui);
      cutCoverage(frame, ui);
      return Promise.all([encodeMask(body), encodeMask(frame)]);
    }).then(function (urls) {
      var item = { body: urls[0], frame: urls[1] };
      remember(key, item);
      delete pending[key];
      return item;
    }, function (err) {
      delete pending[key];
      throw err;
    });
    return pending[key];
  }

  function paintGradient(ctx, angle) {
    var rad = angle * Math.PI / 180;
    var cx = W / 2;
    var cy = H / 2;
    var len = Math.abs(W * Math.cos(rad)) + Math.abs(H * Math.sin(rad));
    var x1 = cx - Math.cos(rad) * len / 2;
    var y1 = cy - Math.sin(rad) * len / 2;
    var x2 = cx + Math.cos(rad) * len / 2;
    var y2 = cy + Math.sin(rad) * len / 2;
    var grad = ctx.createLinearGradient(x1, y1, x2, y2);
    for (var i = 0; i <= 12; i += 1) {
      grad.addColorStop(i / 12, COLORS[i % 12]);
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
  }

  function drawTexture(ctx, img, alpha, comp, dx, dy, dw, dh) {
    if (!img) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.globalCompositeOperation = comp;
    ctx.drawImage(img, dx, dy, dw, dh);
    ctx.restore();
  }

  function drawBands(ctx, angle, alpha) {
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.rotate(angle * Math.PI / 180);
    ctx.globalCompositeOperation = 'screen';
    for (var i = -7; i <= 7; i += 1) {
      var a = alpha * (i % 3 === 0 ? 1 : 0.45);
      ctx.fillStyle = 'rgba(255,255,255,' + a + ')';
      ctx.fillRect(-W * 1.5, i * 82, W * 3, i % 2 ? 10 : 4);
    }
    ctx.restore();
  }

  function paintGlow(ctx, index) {
    var gx = W * (0.22 + index * 0.19);
    var gy = H * (0.18 + index * 0.26);
    var glow = ctx.createRadialGradient(gx, gy, 0, gx, gy, W * 0.9);
    glow.addColorStop(0, 'rgba(255,255,255,0.55)');
    glow.addColorStop(0.35, 'rgba(255,255,255,0.16)');
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();

    var shade = ctx.createRadialGradient(W - gx, H - gy, 0, W - gx, H - gy, W * 0.9);
    shade.addColorStop(0, 'rgba(0,0,0,0.12)');
    shade.addColorStop(0.6, 'rgba(0,0,0,0.05)');
    shade.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  function paintSpecks(ctx, seed) {
    var state = seed >>> 0;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (var i = 0; i < 900; i += 1) {
      state = (state * 1664525 + 1013904223) >>> 0;
      var x = (state >>> 9) % W;
      state = (state * 1664525 + 1013904223) >>> 0;
      var y = (state >>> 9) % H;
      ctx.fillStyle = 'rgba(255,255,255,' + (0.05 + (i % 5) * 0.02) + ')';
      ctx.fillRect(x, y, 1, 1);
    }
    ctx.restore();
  }

  function makeSheet(index, images) {
    var c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    var ctx = c.getContext('2d');
    if (!ctx) throw new Error('mai-holo: 2d context unavailable');
    var bg = images[0];
    var star = images[1];
    paintGradient(ctx, 75 + index * 14);
    paintGlow(ctx, index);
    drawTexture(ctx, bg, 0.10, 'soft-light', 0, 0, W, H);
    drawBands(ctx, 75 + index * 14, 0.06 + index * 0.025);
    if (index === 0) {
      drawTexture(ctx, star, 0.10, 'multiply', 0, 80, W, H * 0.92);
    } else if (index === 1) {
      drawTexture(ctx, star, 0.16, 'multiply', 0, 82, W, H * 0.92);
    } else {
      drawTexture(ctx, star, 0.20, 'multiply', 0, -36, W, H * 0.9);
    }
    paintSpecks(ctx, 0x9e3779b9 + index * 2654435761);
    return blobFromCanvas(c).then(function (url) {
      c.width = 0;
      c.height = 0;
      return url;
    });
  }

  function sheetsFor() {
    if (sheets) return Promise.resolve(sheets);
    if (sheetsPending) return sheetsPending;
    sheetsPending = Promise.all([
      loadStatic(RES + 'Cardholo/Background.webp'),
      loadStatic(RES + 'Cardholo/Fanmade_star.webp')
    ]).then(function (images) {
      return Promise.all([
        makeSheet(0, images),
        makeSheet(1, images),
        makeSheet(2, images)
      ]);
    }).then(function (urls) {
      sheets = { bottom: urls[0], middle: urls[1], top: urls[2] };
      sheetsPending = null;
      return sheets;
    }, function (err) {
      sheetsPending = null;
      throw err;
    });
    return sheetsPending;
  }

  function unmount(container) {
    if (!container) return;
    var old = container.__maiHolo;
    if (old && old.parentNode) old.parentNode.removeChild(old);
    container.__maiHolo = null;
  }

  function makeGroup(className) {
    var group = document.createElement('div');
    group.className = 'mai-card__holo-group ' + className;
    group.setAttribute('aria-hidden', 'true');
    return group;
  }

  function makeLayer(group, groupName, variant, z, opacity) {
    var el = document.createElement('div');
    el.className = 'mai-card__holo-layer mai-card__holo-layer--' + groupName + ' mai-card__holo-layer--' + variant;
    el.setAttribute('aria-hidden', 'true');
    el.style.zIndex = String(z);
    el.style.setProperty('--mai-holo-opacity', String(opacity));
    group.appendChild(el);
    return el;
  }

  function mount(container, card, passId, zIndex) {
    if (!container || !card) return null;
    unmount(container);
    var baseZ = typeof zIndex === 'number' ? zIndex : 25;
    var frameZ = baseZ + 10;
    var root = document.createElement('div');
    root.className = 'mai-card__holo';
    root.setAttribute('aria-hidden', 'true');
    var bodyGroup = makeGroup('mai-card__holo-group--body');
    var frameGroup = makeGroup('mai-card__holo-group--frame');
    root.appendChild(bodyGroup);
    root.appendChild(frameGroup);
    var glare = document.createElement('div');
    glare.className = 'mai-card__holo-glare';
    glare.setAttribute('aria-hidden', 'true');
    glare.style.zIndex = String(baseZ + 61);
    root.appendChild(glare);
    var specs = [
      { group: bodyGroup, name: 'body', variant: 'bottom', z: baseZ, opacity: 0.66 },
      { group: bodyGroup, name: 'body', variant: 'middle', z: baseZ + 1, opacity: 0.54 },
      { group: bodyGroup, name: 'body', variant: 'top', z: baseZ + 2, opacity: 0.50 },
      { group: frameGroup, name: 'frame', variant: 'bottom', z: frameZ, opacity: 0.90 },
      { group: frameGroup, name: 'frame', variant: 'middle', z: frameZ + 1, opacity: 0.80 },
      { group: frameGroup, name: 'frame', variant: 'top', z: frameZ + 2, opacity: 0.72 }
    ];
    var layers = specs.map(function (spec) {
      return { spec: spec, el: makeLayer(spec.group, spec.name, spec.variant, spec.z, spec.opacity) };
    });
    container.appendChild(root);
    container.__maiHolo = root;
    // The color sheet is now a shared CSS gradient (see assets/css/holo.css);
    // only the per-layer mask has to be generated here.
    maskFor(card, passId).then(function (masks) {
      if (root.parentNode !== container) return;
      layers.forEach(function (entry) {
        var mask = masks[entry.spec.name];
        if (!mask) return;
        entry.el.style.setProperty('--mai-holo-mask', 'url("' + mask + '")');
        entry.el.classList.add('is-ready');
      });
      glare.classList.add('is-ready');
    }).catch(function () {
      if (root.parentNode) root.parentNode.removeChild(root);
      if (container.__maiHolo === root) container.__maiHolo = null;
    });
    return root;
  }

  window.MaiHolo = {
    mount: mount,
    unmount: unmount,
    maskFor: maskFor,
    sheetsFor: sheetsFor,
    FRAME_FILE: FRAME_FILE,
    W: W,
    H: H
  };
})();