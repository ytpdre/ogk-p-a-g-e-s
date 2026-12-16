/* maimai DX archive data layer: build-time JSON index, version/pass/rating rules. */
(function () {
  'use strict';

  var CARDS_URL = './assets/data/maimai-cards.json?v=1';
  var RES_ROOT = window.ASSET_BASE + '/WebAssets/Resources_MAI/';
  var BASES_URL = './assets/data/maimai-bases.json';
  var PRICE = 6;
  var PER_PAGE = 24;

  var VERSIONS = [
    { name: 'CiRCLE+', code: '1.65', min: 650101, order: 13 },
    { name: 'CiRCLE', code: '1.60', min: 600101, order: 12 },
    { name: 'PRiSM+', code: '1.55', min: 550101, order: 11 },
    { name: 'PRiSM', code: '1.50', min: 500101, order: 10 },
    { name: 'BUDDiES+', code: '1.45', min: 450101, order: 9 },
    { name: 'BUDDiES', code: '1.40', min: 400101, order: 8 },
    { name: 'FESTiVAL+', code: '1.35', min: 350101, order: 7 },
    { name: 'FESTiVAL', code: '1.30', min: 300101, order: 6 },
    { name: 'UNiVERSE+', code: '1.25', min: 250101, order: 5 },
    { name: 'UNiVERSE', code: '1.20', min: 200101, order: 4 },
    { name: 'Splash+', code: '1.15', min: 150101, order: 3 },
    { name: 'Splash', code: '1.10', min: 100101, order: 2 },
    { name: 'DX+', code: '1.09', min: 50101, order: 1 },
    { name: 'DX', code: '1.00', min: 101, order: 0 }
  ];
  var VERSION_BY_ORDER = VERSIONS.slice().sort(function (a, b) { return a.order - b.order; });

  var PASSES = [
    {
      id: 'gold', name: 'Gold', sub: 'LevelUp',
      frame: 'UI_CMA_Card_Frame_00_Gold.webp', passName: 'UI_CMA_PassName_00.webp',
      icon: 'UI_CMA_Icon_LevelUp_00.webp', baseType: 4, tone: '#e3c46a'
    },
    {
      id: 'goldOld', name: 'Gold', sub: 'PowerUp',
      frame: 'UI_CMA_Card_Frame_00_Gold.webp', passName: 'UI_CMA_PassName_00.webp',
      icon: 'UI_CMA_Icon_PowerUp_00.webp', baseType: 4, tone: '#c9a84c'
    },
    {
      id: 'silver', name: 'Silver', sub: '',
      frame: 'UI_CMA_Card_Frame_01_Silver.webp', passName: 'UI_CMA_PassName_01.webp',
      icon: 'UI_CMA_Icon_Sliver_00.webp', baseType: 3, tone: '#c0c6cf'
    },
    {
      id: 'bronze', name: 'Bronze', sub: '',
      frame: 'UI_CMA_Card_Frame_02_Bronze.webp', passName: 'UI_CMA_PassName_02.webp',
      icon: 'UI_CMA_Icon_Bronze_00.webp', baseType: 2, tone: '#c58a55'
    },
    {
      id: 'freedom', name: 'Freedom', sub: '',
      frame: 'UI_CMA_Card_Frame_03_Freedom.webp', passName: 'UI_CMA_PassName_03.webp',
      icon: 'UI_CMA_Icon_Freedom_00.webp', baseType: 6, tone: '#e08a3c'
    }
  ];

  var cache = null;
  var baseMap = null;
  var cards = [];

  function pad(value, length) {
    var text = String(value == null ? '' : value);
    while (text.length < length) text = '0' + text;
    return text.slice(-length);
  }

  function versionOf(id) {
    var index = Math.floor(Number(id) / 50000);
    if (!isFinite(index) || index < 0) index = 0;
    if (index > 13) index = 13;
    return VERSION_BY_ORDER[index] || VERSION_BY_ORDER[0];
  }

  function fetchText(url) {
    return fetch(url, { cache: 'force-cache' }).then(function (response) {
      if (!response.ok) throw new Error('HTTP ' + response.status + ' · ' + url);
      return response.text();
    });
  }

  function load(onProgress) {
    if (cache) return cache;

    cache = Promise.all([
      fetchText(CARDS_URL).then(function (text) { return JSON.parse(text); }),
      fetchText(BASES_URL).then(function (text) { return JSON.parse(text); })
    ]).then(function (pair) {
      var payload = pair[0];
      baseMap = pair[1];
      var list = (payload && payload.cards ? payload.cards : []).map(function (raw) {
        return {
          id: String(Number(raw.id)),
          dirId: raw.dirId,
          name: raw.name || 'UNKNOWN',
          area: raw.area || '未知区域',
          mapId: String(Number(raw.mapId) || 0),
          uniqueId: String(Number(raw.uniqueId) || 0),
          versionName: raw.versionName,
          versionCode: raw.versionCode,
          versionOrder: raw.versionOrder,
          chara: RES_ROOT + 'Chara/UI_CardChara_' + pad(raw.id, 6) + '.webp'
        };
      }).sort(function (a, b) { return Number(a.id) - Number(b.id); });

      if (!list.length) throw new Error('卡面数据为空，请重新运行 tools/build_data.py。');
      cards = list;
      if (typeof onProgress === 'function') onProgress(list.length, list.length);
      return cards;
    }).catch(function (error) {
      cache = null;
      throw error;
    });

    return cache;
  }

  function passById(id) {
    for (var i = 0; i < PASSES.length; i += 1) {
      if (PASSES[i].id === id) return PASSES[i];
    }
    return PASSES[0];
  }

  function hasBase(type, mapId) {
    return Boolean(baseMap && baseMap[String(type)] && baseMap[String(type)].indexOf(mapId) >= 0);
  }

  function baseUrl(card, passId) {
    var pass = passById(passId);
    var type = pass.baseType;
    var mapId = pad(card.mapId, 6);
    if (!hasBase(type, mapId)) {
      if (type === 2 || type === 3) type = 4;
      if (!hasBase(type, mapId)) type = 6;
    }
    return RES_ROOT + 'CardBase/UI_CardBase_' + pad(type, 7) + '_' + mapId + '.webp';
  }

  function frameUrl(passId) {
    return RES_ROOT + 'CardFrame/' + passById(passId).frame;
  }

  function passNameUrl(passId) {
    return RES_ROOT + 'CardFrame/' + passById(passId).passName;
  }

  function passIconUrl(passId) {
    return RES_ROOT + 'CardFrame/' + passById(passId).icon;
  }

  function ratingTier(mode, value) {
    var rating = Math.max(0, Math.min(99999, parseInt(value, 10) || 0));
    if (mode === 'b40') {
      if (rating >= 8500) return { index: 10, label: 'Rainbow', color: '#e26a9a' };
      if (rating >= 8000) return { index: 9, label: 'Gold', color: '#e3c46a' };
      if (rating >= 7000) return { index: 8, label: 'Silver', color: '#c8d0da' };
      if (rating >= 6000) return { index: 7, label: 'Bronze', color: '#c58a55' };
      if (rating >= 5000) return { index: 6, label: 'Purple', color: '#a67bd6' };
      if (rating >= 4000) return { index: 5, label: 'Red', color: '#d95c62' };
      if (rating >= 3000) return { index: 4, label: 'Yellow', color: '#dfc04a' };
      if (rating >= 2000) return { index: 3, label: 'Green', color: '#63c08a' };
      if (rating >= 1000) return { index: 2, label: 'Blue', color: '#5aa9dd' };
      return { index: 1, label: 'White', color: '#e8edf2' };
    }
    if (rating >= 15000) return { index: 10, label: 'Rainbow', color: '#e26a9a' };
    if (rating >= 14500) return { index: 9, label: 'Platinum', color: '#d9dde3' };
    if (rating >= 14000) return { index: 8, label: 'Gold', color: '#e3c46a' };
    if (rating >= 13000) return { index: 7, label: 'Silver', color: '#c8d0da' };
    if (rating >= 12000) return { index: 6, label: 'Bronze', color: '#c58a55' };
    if (rating >= 10000) return { index: 5, label: 'Purple', color: '#a67bd6' };
    if (rating >= 7000) return { index: 4, label: 'Red', color: '#d95c62' };
    if (rating >= 4000) return { index: 3, label: 'Yellow', color: '#dfc04a' };
    if (rating >= 2000) return { index: 2, label: 'Green', color: '#63c08a' };
    if (rating >= 1000) return { index: 1, label: 'Blue', color: '#5aa9dd' };
    return { index: 0, label: 'White', color: '#e8edf2' };
  }

  function ratingBaseUrl(mode, value) {
    var tier = ratingTier(mode, value);
    var prefix = mode === 'b40' ? 'UI_CMA_Old_Rating_Base_' : 'UI_CMA_Rating_Base_';
    return RES_ROOT + 'DXRating/' + prefix + pad(tier.index, 2) + '.webp';
  }

  function ratingDigitUrl(mode, digit) {
    var prefix = mode === 'b40' ? 'UI_NUM_Drating_' : 'UI_NUM_Rating_';
    return RES_ROOT + 'DXRating/Figure/' + prefix + String(digit) + '.webp';
  }

  function ratingDigits(value) {
    return pad(Math.max(0, Math.min(99999, parseInt(value, 10) || 0)), 5).split('');
  }

  function formatRating(value) {
    return pad(Math.max(0, Math.min(99999, parseInt(value, 10) || 0)), 5);
  }

  function displayRating(value) {
    var text = String(value == null ? '' : value).replace(/\D/g, '');
    if (!text) return '';
    return text.replace(/^0+(?=\d)/, '').slice(-5);
  }

  function uniqueIdText(card) {
    return card.versionCode + '-' + pad(card.uniqueId, 4);
  }

  function cardLabel(card) {
    return card.name + ' · ' + card.versionName;
  }

  function searchText(card) {
    return [card.name, card.id, card.area, card.versionName, uniqueIdText(card)]
      .join(' ').normalize('NFKC').toLocaleLowerCase();
  }

  function formatCardNumber(value) {
    return String(value || '').replace(/\D/g, '').slice(0, 20).replace(/(\d{4})(?=\d)/g, '$1 ');
  }

  function digits(value, max) {
    return String(value || '').replace(/\D/g, '').slice(0, max);
  }

  window.MaiData = {
    load: load,
    VERSIONS: VERSIONS,
    PASSES: PASSES,
    PRICE: PRICE,
    PER_PAGE: PER_PAGE,
    TOTAL: 331,
    versionOf: versionOf,
    passById: passById,
    baseUrl: baseUrl,
    frameUrl: frameUrl,
    passNameUrl: passNameUrl,
    passIconUrl: passIconUrl,
    ratingTier: ratingTier,
    ratingBaseUrl: ratingBaseUrl,
    ratingDigitUrl: ratingDigitUrl,
    ratingDigits: ratingDigits,
    formatRating: formatRating,
    displayRating: displayRating,
    uniqueIdText: uniqueIdText,
    cardLabel: cardLabel,
    searchText: searchText,
    formatCardNumber: formatCardNumber,
    digits: digits
  };
})();
