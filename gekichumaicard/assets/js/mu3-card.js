/* O.N.G.E.K.I. card renderer. Rebuilds the official 768 x 1052 blueprint as a
   DOM layer stack (blueprint: GekiChuMaiCARD/ONGEKI/MU3.ocdocument). The stack
   is scaled to fit its container, exactly like card-render.js does for CHUNITHM. */
(function () {
  'use strict';

  var W = 768;
  var H = 1052;
  var meta = window.ONGEKI_META || {};
  var RES = meta.resRoot || window.ASSET_BASE + '/WebAssets/Resources_MU3/';
  var CE = RES + 'CardElement/';
  var PACK = RES + 'CardmakerPack/';

  var ATTR_IDX = { Fire: '00', Aqua: '01', Leaf: '02' };
  var ATTR_ICON = { Fire: '00_Red', Aqua: '01_Bule', Leaf: '02_Green' };
  var RARE_ICON = { N: '00_N', R: '01_R', SR: '02_SR', SRPlus: '05_SRPlus', SSR: '03_SSR' };
  var SKILL_FRAME = {
    attack: ['00', 'Attack'],
    assist: ['01', 'Assist'],
    guard: ['02', 'Guard'],
    boost: ['03', 'Boost']
  };
  var STAR_X = [-4, 32, 69, 106, 143, 180, 217, 254, 291, 328, 365];
  /* LevelParam columns are 0/1/2/3/4/5/7/9/11 stars + MAX (index 9). */
  var STAR_LEVELS = [0, 1, 2, 3, 4, 5, 7, 9, 11];
  /* Stroke widths live here (the fill hides the inner half, so the visible
     outline is roughly half of these values). */
  var NAME_STROKE = '#2592C1 12px';
  var TITLE_STROKE = '#2592C1 8px';
  var MODE_LABEL = { normal: '普通', kaika: '解花', chokaika: '超解花' };
  var DEFAULTS = {
    kaika: true,
    rarityAttribute: true,
    skillFrame: true,
    charaName: true,
    grade: true,
    userName: true,
    qrcode: true,
    maxAttack: true,
    stars: true,
    bgBorders: true
  };

  function make(tag, className) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    return node;
  }

  function place(node, box) {
    var left = Number(box.x) || 0;
    var top = Number(box.y) || 0;
    var width = Number(box.width) || 0;
    var height = Number(box.height) || 0;
    if (box.anchor === 'cc') {
      left -= width / 2;
      top -= height / 2;
    } else if (box.anchor === 'cb') {
      left = W / 2 + left - width / 2;
      top = H - top - height;
    }
    node.style.left = left + 'px';
    node.style.top = top + 'px';
    if (width) node.style.width = width + 'px';
    if (height) node.style.height = height + 'px';
    if (box.rotate) node.style.transform = 'rotate(' + box.rotate + 'deg)';
  }

  function addImage(parent, box) {
    var img = make('img', 'mu3-card__layer' + (box.className ? ' ' + box.className : ''));
    img.alt = box.alt || '';
    img.draggable = false;
    img.loading = 'eager';
    img.decoding = 'async';
    img.width = Number(box.width) || 1;
    img.height = Number(box.height) || 1;
    img.style.objectFit = box.fit || 'contain';
    place(img, box);
    img.addEventListener('error', function () { img.hidden = true; });
    if (box.src) img.src = box.src;
    parent.appendChild(img);
    return img;
  }

  function addText(parent, box) {
    var node = make('div', 'mu3-card__text' + (box.className ? ' ' + box.className : ''));
    place(node, box);
    node.style.color = box.color || '#ffffff';
    node.style.fontFamily = box.font || "'SEGA MaruGothic DB', sans-serif";
    node.style.fontSize = (Number(box.size) || 16) + 'px';
    node.style.textAlign = box.align === 'end' ? 'right' : (box.align === 'center' ? 'center' : 'left');
    node.style.justifyContent = box.align === 'end' ? 'flex-end' : (box.align === 'center' ? 'center' : 'flex-start');
    node.style.alignItems = box.valign === 'center' ? 'center' : 'flex-start';
    if (box.stroke) node.style.webkitTextStroke = box.stroke;
    if (box.spacing) node.style.letterSpacing = box.spacing;
    if (box.lineHeight) node.style.lineHeight = String(box.lineHeight);
    if (box.wrap) node.style.whiteSpace = box.wrap;
    if (box.text) node.textContent = box.text;
    parent.appendChild(node);
    return node;
  }

  function addGroup(parent, className) {
    var group = make('div', 'mu3-card__group ' + className);
    parent.appendChild(group);
    return group;
  }

  function imageUrl(path) {
    return path;
  }

  function cardAsset(kind, card) {
    var template = meta.assets && meta.assets[kind];
    if (!template || !card) return '';
    var id = kind === 'rights' ? pad3(card.rightsId) : card.id;
    return RES + template.replace(/\{id\}/g, id).replace(/\{rightsId\}/g, id);
  }

  function pad3(value) {
    var text = String(value == null ? '' : value);
    while (text.length < 3) text = '0' + text;
    return text;
  }

  // 卡面 art 有「普通 / HOLO 材质」两套差分素材：
  //   N/R 背景  Background/UI_Card_BG_{R}_{attr}  ↔ Background/UI_Card_BG_Horo_{R}_{attr}
  //   SR 边框   Frame/UI_Card_frame_SR_{attr}     ↔ Frame/UI_Card_Frame_Horo_SR_00（单图案）
  // HOLO 开关打开时换成 holo 版 art（板材卡同样切换：板材只是箔膜层，
  // art 仍是 HOLO 材质版的卡面）。箔膜覆盖图案另由 mu3-holo.js 计算。
  function frameUrl(card, holo) {
    var attr = ATTR_IDX[card.attribute] || '00';
    if (card.rarity === 'N' || card.rarity === 'R') {
      return CE + 'Frame/UI_Card_frame_' + card.rarity + '_' + attr + '.webp';
    }
    if (card.rarity === 'SR') {
      return CE + (holo ? 'Frame/UI_Card_Frame_Horo_SR_00.webp' : 'Frame/UI_Card_frame_SR_' + attr + '.webp');
    }
    if (card.rarity === 'SRPlus') return CE + 'Frame/UI_Card_frame_SRPlus_00.webp';
    if (card.rarity === 'SSR') return CE + 'Frame/UI_Card_frame_SSR_00.webp';
    return '';
  }

  function backgroundUrl(card, holo) {
    if (card.rarity !== 'N' && card.rarity !== 'R') return '';
    var attr = ATTR_IDX[card.attribute] || '00';
    return CE + 'Background/UI_Card_BG_' + (holo ? 'Horo_' : '') + card.rarity + '_' + attr + '.webp';
  }

  function skillUrl(skill) {
    if (!skill || !SKILL_FRAME[skill.type]) return '';
    var frame = SKILL_FRAME[skill.type];
    return CE + 'Skill/UI_Card_Skill_' + frame[0] + '_' + frame[1] + (skill.danger ? '_Danger' : '') + '.webp';
  }

  function starUrl(filled) {
    return CE + 'Star/UI_Card_star_' + (filled ? '00' : '01') + '.webp';
  }

  function skillOf(card, state) {
    /* 列表页与详情页都使用构建期 JSON 数据层（OngekiData）。 */
    var factory = window.OngekiData || window.Mu3Xml;
    if (!factory || !factory.skillsById) return null;
    var id = state.kaikaMode === 'chokaika' && card.superSkillId ? card.superSkillId : card.skillId;
    if (!id) return null;
    return factory.skillsById[String(id)] || null;
  }

  function starCap(card) {
    var caps = meta.starCaps || {};
    return Number(caps[card.rarity] || 11);
  }

  /* ModeName 文本 = 卡片「学校 · 代表」字段的文案（dict.schools 的 name）；
     学校 id 0（文案为 "-"）、空值不显示。 */
  function schoolTextOf(card) {
    var text = card.schoolName;
    if (text == null) {
      var factory = window.OngekiData || window.Mu3Xml;
      if (factory && typeof factory.schoolName === 'function') text = factory.schoolName(card.schoolId);
    }
    text = text == null ? '' : String(text).trim();
    return text === '-' ? '' : text;
  }

  function build(card, options) {
    var detail = !!options.detail;
    var root = make('div', 'mu3-card mu3-card--' + (detail ? 'detail' : 'list'));
    var canvas = make('div', 'mu3-card__canvas');
    var state = {
      show: Object.assign({}, DEFAULTS, options.show || {}),
      kaikaMode: options.kaikaMode || 'normal',
      starCount: Math.max(0, Number(options.starCount) || 0),
      useSpecialPrint: !!options.useSpecialPrint,
      cardNumber: String(options.cardNumber || ''),
      userName: String(options.userName || ''),
      holo: options.holo !== false
    };
    var refs = {};
    var cap = starCap(card);
    var skill = null;

    root.setAttribute('data-card-id', card.id);
    if (detail) {
      root.setAttribute('role', 'img');
      root.setAttribute('aria-label', card.charaName + '，' + card.rarity + '，' + card.attribute + '，卡片 ID ' + card.id);
    } else {
      root.setAttribute('aria-hidden', 'true');
    }

    refs.bg = addImage(canvas, {
      className: 'mu3-card__layer--fill mu3-card__bg',
      src: backgroundUrl(card, state.holo), x: 0, y: 0, width: W, height: H, fit: 'cover'
    });
    var lowFrame = (card.rarity === 'N' || card.rarity === 'R') ? frameUrl(card, state.holo) : '';
    var highFrame = lowFrame ? '' : frameUrl(card, state.holo);
    refs.frameLow = addImage(canvas, {
      className: 'mu3-card__layer--fill mu3-card__frame mu3-card__frame--low',
      src: lowFrame, x: 0, y: 0, width: W, height: H, fit: 'cover'
    });
    refs.chara = addImage(canvas, {
      className: 'mu3-card__layer--fill mu3-card__chara',
      src: card.flags && card.flags.hasChara ? cardAsset('chara', card) : '',
      x: 0, y: 0, width: W, height: H, fit: 'cover',
      alt: detail ? card.charaName : ''
    });
    refs.placeholder = make('div', 'mu3-card__placeholder');
    refs.placeholder.textContent = '卡面素材待补';
    canvas.appendChild(refs.placeholder);

    /* SR / SRPlus / SSR frame must sit above the character art (blueprint
       order: N/R frame, chara, SR+ frame, name, badges...). */
    refs.frameHigh = addImage(canvas, {
      className: 'mu3-card__layer--fill mu3-card__frame mu3-card__frame--high',
      src: highFrame, x: 0, y: 0, width: W, height: H, fit: 'cover'
    });

    /* Chara name group: 3D icon + character name + title + mode. */
    refs.charaName = addGroup(canvas, 'mu3-card__group--chara-name');
    refs.icon3d = addImage(refs.charaName, {
      className: 'mu3-card__icon3d',
      src: CE + 'CardUI/UI_Card_CMN_3D_Icon_00.webp',
      x: 586.25, y: 748.75, width: 107.59, height: 28.76, rotate: -6.4
    });
    refs.nameText = addText(refs.charaName, {
      className: 'mu3-card__name',
      x: 7.09, y: 740.5, width: 693.84, height: 41.38, rotate: -6.4,
      size: 44, color: '#ffffff', font: "'SEGA Humming', 'SEGA MaruGothic DB', sans-serif",
      align: 'end', valign: 'center', stroke: NAME_STROKE, spacing: '0.2px',
      text: card.charaName
    });
    refs.titleText = addText(refs.charaName, {
      className: 'mu3-card__title',
      x: -13.91, y: 694.5, width: 693.84, height: 41.38, rotate: -6.4,
      size: 20, color: '#ffffff', font: "'SEGA Humming', 'SEGA MaruGothic DB', sans-serif",
      align: 'end', valign: 'center', stroke: TITLE_STROKE, spacing: '1.5px',
      text: card.nickname || ''
    });
    refs.modeText = addText(refs.charaName, {
      className: 'mu3-card__mode',
      x: -107.05, y: 787.43, width: 693.84, height: 41.38, rotate: -6.4,
      size: 15, color: '#ffffff', font: "'SEGA Humming', 'SEGA MaruGothic DB', sans-serif",
      align: 'end', valign: 'center', stroke: '#000000 3px',
      text: ''
    });

    /* User name group. */
    refs.userName = addGroup(canvas, 'mu3-card__group--user-name');
    refs.userNameBase = addImage(refs.userName, {
      src: CE + 'CardUI/UI_Card_UserName_00.webp',
      x: 556, y: 790.97, width: 212, height: 56
    });
    refs.userNameText = addText(refs.userName, {
      className: 'mu3-card__username',
      x: 602.32, y: 814.58, width: 168.85, height: 23.59,
      size: 16, color: '#000000', align: 'center', valign: 'center', spacing: '7px',
      text: state.userName
    });

    /* Rarity / attribute badges. */
    refs.rarityGroup = addGroup(canvas, 'mu3-card__group--rarity');
    refs.attribute = addImage(refs.rarityGroup, {
      src: CE + 'Icon/UI_Card_Attribute_' + (ATTR_ICON[card.attribute] || '00_Red') + '.webp',
      x: 19.95, y: 22.24, width: 130, height: 130
    });
    refs.rare = addImage(refs.rarityGroup, {
      src: CE + 'Icon/UI_Card_Rare_' + (RARE_ICON[card.rarity] || '00_N') + '.webp',
      x: 118.86, y: 25.49, width: 208, height: 118
    });

    refs.kaika = addImage(canvas, {
      className: 'mu3-card__kaika',
      x: 25, y: 160.25, width: 174, height: 152
    });

    refs.grade = addImage(canvas, {
      className: 'mu3-card__grade',
      src: gradeUrl(card),
      x: 631.7, y: 0, width: 94, height: 142
    });

    /* Skill block. */
    refs.skill = addGroup(canvas, 'mu3-card__group--skill');
    refs.skillFrame = addImage(refs.skill, {
      src: '', x: 29.95, y: 840.54, width: 628, height: 108
    });
    refs.skillTitle = addText(refs.skill, {
      className: 'mu3-card__skill-title',
      x: 137.98, y: 847.42, width: 427.02, height: 23.69,
      size: 18, color: '#ffffff', font: "'SEGA Humming', 'SEGA MaruGothic DB', sans-serif",
      align: 'left', valign: 'center', spacing: '1.4px',
      text: ''
    });
    refs.skillText = addText(refs.skill, {
      className: 'mu3-card__skill-text',
      x: 135.24, y: 874.68, width: 424.81, height: 58.14,
      size: 15, color: '#000000', align: 'left', valign: 'top', lineHeight: 1.2, spacing: '-0.5px',
      wrap: 'pre-line', text: ''
    });

    /* Max attack block. */
    refs.attack = addGroup(canvas, 'mu3-card__group--attack');
    refs.maxIcon = addImage(refs.attack, {
      src: CE + 'Attack/UI_Card_max_00.webp',
      x: 41.83, y: 742.05, width: 103, height: 30
    });
    refs.digits = [18.7, 58.7, 100.7].map(function (x) {
      return addImage(refs.attack, { x: x, y: 772.05, width: 70, height: 70 });
    });

    /* Star block: eleven empty slots, eleven filled slots. */
    refs.stars = addGroup(canvas, 'mu3-card__group--stars');
    refs.emptyStars = [];
    refs.filledStars = [];
    for (var i = 0; i < 11; i += 1) {
      refs.emptyStars.push(addImage(refs.stars, {
        src: starUrl(false), x: 155.94 + STAR_X[i], y: 791.99, width: 50, height: 50
      }));
      refs.filledStars.push(addImage(refs.stars, {
        src: starUrl(true), x: 155.94 + STAR_X[i], y: 791.99, width: 50, height: 50
      }));
    }

    if (card.flags && card.flags.hasRights) {
      refs.rights = addImage(canvas, {
        src: cardAsset('rights', card),
        x: 28, y: 942, width: 520, height: 64
      });
    }

    /* QR block. */
    refs.qr = addGroup(canvas, 'mu3-card__group--qr');
    refs.qrBase = addImage(refs.qr, {
      src: CE + 'CardUI/UI_Card_qr_base_00.webp',
      x: 556.38, y: 842.97, width: 158, height: 158
    });
    refs.qrDummy = addImage(refs.qr, {
      src: CE + 'CardUI/UI_Card_qr_dummy_00.webp',
      x: 635.38, y: 921.97, width: 113, height: 113, anchor: 'cc'
    });

    /* Bottom text strip. */
    refs.cardText = addGroup(canvas, 'mu3-card__group--card-text');
    refs.rightsPlate = addImage(refs.cardText, {
      src: CE + 'CardUI/UI_Card_rightsplate_00.webp',
      x: 0, y: 0, width: W, height: 48, anchor: 'cb'
    });
    refs.tagText = addText(refs.cardText, {
      className: 'mu3-card__tag',
      x: 395.27, y: 1009.27, width: 139, height: 20,
      size: 17, color: '#ffffff', align: 'center', valign: 'center',
      text: '[O.N.G.E.K.I.]'
    });
    refs.cardIdText = addText(refs.cardText, {
      className: 'mu3-card__card-id',
      x: 533.28, y: 1008.01, width: 175, height: 20,
      size: 18, color: '#ffffff', align: 'center', valign: 'center', spacing: '0.8px',
      text: card.cardNumber || ''
    });
    refs.cardNumberText = addText(refs.cardText, {
      className: 'mu3-card__card-number',
      x: -151.49, y: 22.73, width: 300, height: 20, anchor: 'cb',
      size: 17, color: '#ffffff', align: 'center', valign: 'center', spacing: '0.1px',
      text: ''
    });

    /* Holo (镭射) overlay: coverage mask from the MU3Holo blueprint, blended over the card. */
    if (window.Mu3Holo && typeof window.Mu3Holo.mount === 'function') {
      refs.holo = window.Mu3Holo.mount(canvas, card, {
        holo: state.holo,
        show: state.show,
        kaikaMode: state.kaikaMode,
        useSpecialPrint: state.useSpecialPrint
      });
    }

    /* Watermark. */
    if (options.watermark !== false) {
      var watermark = make('div', 'mu3-card__watermark');
      watermark.setAttribute('aria-hidden', 'true');
      for (var w = 0; w < 8; w += 1) {
        var span = make('span');
        span.textContent = meta.watermark || 'SAMPLE';
        watermark.appendChild(span);
      }
      canvas.appendChild(watermark);
    }

    function setHidden(node, hidden) {
      if (node) node.hidden = !!hidden;
    }

    function digitUrl(digit) {
      return CE + 'Attack/UI_Card_NUM_attack_' + digit + '.webp';
    }

    function apply() {
      var show = state.show;
      var flags = card.flags || {};
      var special = state.useSpecialPrint && card.isSpecialPrint && flags.hasSpecialPrint;
      var charaSrc = special
        ? cardAsset('specialPrint', card)
        : (flags.hasChara ? cardAsset('chara', card) : '');
      if (charaSrc && refs.chara.getAttribute('src') !== charaSrc) refs.chara.src = charaSrc;
      refs.chara.hidden = !charaSrc;
      refs.placeholder.hidden = !!(flags.hasChara || flags.hasSpecialPrint);
      var bgSrc = backgroundUrl(card, state.holo);
      refs.bg.hidden = !bgSrc || special;
      if (bgSrc && refs.bg.getAttribute('src') !== bgSrc) refs.bg.src = bgSrc;
      var lowSrc = (card.rarity === 'N' || card.rarity === 'R') ? frameUrl(card, state.holo) : '';
      var highSrc = lowSrc ? '' : frameUrl(card, state.holo);
      refs.frameLow.hidden = !lowSrc || !show.bgBorders || special;
      refs.frameHigh.hidden = !highSrc || !show.bgBorders || special;
      if (lowSrc && refs.frameLow.getAttribute('src') !== lowSrc) refs.frameLow.src = lowSrc;
      if (highSrc && refs.frameHigh.getAttribute('src') !== highSrc) refs.frameHigh.src = highSrc;

      setHidden(refs.charaName, !show.charaName);
      setHidden(refs.icon3d, !card.isCommonModel);
      refs.titleText.hidden = !card.nickname;
      var modeText = schoolTextOf(card);
      refs.modeText.textContent = modeText;
      refs.modeText.hidden = !(card.isCommonModel && modeText);

      setHidden(refs.userName, !show.userName);
      refs.userNameText.textContent = state.userName;

      setHidden(refs.rarityGroup, !show.rarityAttribute);
      setHidden(refs.grade, !show.grade || !gradeUrl(card));
      var kaikaSrc = state.kaikaMode === 'chokaika'
        ? CE + 'Kaika/UI_Card_PrintMark_02_tyoukaika.webp'
        : CE + 'Kaika/UI_Card_PrintMark_01_kaika.webp';
      if (refs.kaika.getAttribute('src') !== kaikaSrc) refs.kaika.src = kaikaSrc;
      setHidden(refs.kaika, !show.kaika || state.kaikaMode === 'normal');

      skill = skillOf(card, state);
      var skSrc = skillUrl(skill);
      var hasSkill = !!(skill && skill.type && skill.type !== 'none');
      setHidden(refs.skill, !show.skillFrame || !hasSkill);
      if (skSrc) refs.skillFrame.src = skSrc;
      refs.skillTitle.textContent = hasSkill ? (skill.name || '') : '';
      refs.skillText.textContent = hasSkill ? (skill.info || '') : '';

      setHidden(refs.stars, !show.stars);
      refs.emptyStars.forEach(function (img, index) { img.hidden = index >= cap; });
      var count = Math.max(0, Math.min(Number(state.starCount) || 0, cap));
      refs.filledStars.forEach(function (img, index) { img.hidden = index >= count; });

      setHidden(refs.attack, !show.maxAttack);
      var attackIndex = 0;
      for (var li = 0; li < STAR_LEVELS.length; li += 1) {
        if (STAR_LEVELS[li] <= count) attackIndex = li;
      }
      var attack = Number(card.levelParam && card.levelParam[attackIndex]) ||
        Number(card.levelParam && card.levelParam[9]) || 0;
      var digits = String(attack);
      while (digits.length < 3) digits = ' ' + digits;
      digits = digits.slice(-3).split('');
      refs.digits.forEach(function (img, index) {
        var digit = digits[index];
        if (digit === ' ') { img.hidden = true; return; }
        img.hidden = false;
        var url = digitUrl(digit);
        if (img.getAttribute('src') !== url) img.src = url;
      });

      setHidden(refs.qr, !show.qrcode);
      refs.cardNumberText.textContent = state.cardNumber
        ? String(state.cardNumber).replace(/(\d{4})(?=\d)/g, '$1 ')
        : '';

      if (refs.holo && typeof refs.holo.update === 'function') {
        refs.holo.update({
          holo: state.holo,
          show: show,
          kaikaMode: state.kaikaMode,
          useSpecialPrint: state.useSpecialPrint
        });
      }
    }

    function setScale() {
      var width = root.clientWidth;
      if (!width) return;
      root.style.setProperty('--mu3-scale', String(width / W));
    }

    apply();
    canvas.appendChild(make('div', 'mu3-card__guard'));
    root.appendChild(canvas);
    root.addEventListener('contextmenu', function (event) { event.preventDefault(); });
    root.addEventListener('dragstart', function (event) { event.preventDefault(); });

    root.__setState = function (patch) {
      if (!patch) return;
      Object.keys(patch).forEach(function (key) {
        if (key === 'show') state.show = Object.assign({}, state.show, patch.show);
        else state[key] = patch[key];
      });
      apply();
    };
    root.__setCardNumber = function (value) { state.cardNumber = String(value || ''); apply(); };
    root.__setUserName = function (value) { state.userName = String(value || ''); apply(); };
    root.__fit = function () { if (root.isConnected) setScale(); };
    root.__destroy = function () { if (root.__observer) root.__observer.disconnect(); };

    if (typeof ResizeObserver !== 'undefined') {
      var observer = new ResizeObserver(function () { if (root.isConnected) setScale(); });
      observer.observe(root);
      root.__observer = observer;
    } else {
      window.addEventListener('resize', function () { if (root.isConnected) setScale(); });
    }

    return root;
  }

  function gradeUrl(card) {
    var id = Number(card.gradeId);
    if (!id || id < 1 || id > 6) return '';
    return CE + 'Grade/UI_Card_Grade_0000' + id + '.webp';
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

  window.Mu3Card = {
    render: render,
    W: W,
    H: H,
    DEFAULTS: DEFAULTS,
    STAR_X: STAR_X
  };
})();