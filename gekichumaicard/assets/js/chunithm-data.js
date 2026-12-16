/* CHUNITHM archive data layer: one build-time JSON index (350 cards).
 * The page never parses Card.xml; run tools/build_data.py after adding cards.
 */
(function () {
  'use strict';

  var DATA_URL = './assets/data/chunithm-cards.json?v=1';
  var RES_ROOT = window.ASSET_BASE + '/WebAssets/Resources_CHU/';
  var meta = window.CHU_META || {};
  var categoryById = Object.create(null);
  var difficultyById = Object.create(null);
  var cache = null;

  (meta.categories || []).forEach(function (entry) { categoryById[String(entry.id)] = entry.name; });
  (meta.difficulties || []).forEach(function (entry) { difficultyById[String(entry.id)] = entry.name; });

  function padId(value) {
    var digits = String(value || '').replace(/\D/g, '');
    while (digits.length < 8) digits = '0' + digits;
    return digits.slice(-8);
  }

  function buildCard(raw) {
    var label = String(raw.labelType);
    var difType = String(raw.difType);
    return {
      id: padId(raw.id),
      idNum: parseInt(raw.id, 10) || 0,
      charaName: raw.charaName || '未命名字符',
      categoryId: raw.labelType,
      category: categoryById[label] || '',
      difficultyId: raw.difType,
      difficulty: difficultyById[difType] || '',
      miss: Number(raw.miss) || 0,
      combo: Number(raw.combo) || 0,
      chain: Number(raw.chain) || 0,
      skillName: raw.skillName || '',
      skillText: raw.skillText || '',
      bg: RES_ROOT + 'Background/UI_CCH_Card_BG_0' + label + '.webp',
      chara: RES_ROOT + 'Chara/' + (raw.charaFile || ('CHU_card_' + raw.id + '.webp')),
      param: RES_ROOT + 'Parameter/UI_CCH_Card_Parameter_Base_' + difType + '.webp',
      label: RES_ROOT + 'Label/UI_CCH_Card_Label_0' + label + '.webp',
      logo: RES_ROOT + 'Logo/UI_CCH_Card_LabelLogo_0' + label + '.webp'
    };
  }

  function load(onProgress) {
    if (cache) return cache;

    cache = fetch(DATA_URL, { credentials: 'same-origin' }).then(function (response) {
      if (!response.ok) throw new Error('无法读取卡面数据 ' + DATA_URL + '（HTTP ' + response.status + '）');
      return response.json();
    }).then(function (payload) {
      var list = (payload && payload.cards ? payload.cards : []).map(buildCard);
      list.sort(function (a, b) { return a.idNum - b.idNum; });
      if (!list.length) throw new Error('卡面数据为空，请重新运行 tools/build_data.py。');
      if (typeof onProgress === 'function') onProgress(list.length, list.length);
      return list;
    }).catch(function (error) {
      cache = null;
      throw error;
    });

    return cache;
  }

  function loadOne(rawId) {
    var id = padId(rawId);
    if (id.length !== 8) return Promise.reject(new Error('卡片 ID 必须是 8 位数字。'));
    return load().then(function (list) {
      for (var i = 0; i < list.length; i += 1) {
        if (list[i].id === id) return list[i];
      }
      throw new Error('没有找到卡片 ID ' + id + '。请从图鉴列表重新进入。');
    });
  }

  window.ChuData = {
    load: load,
    loadAll: load,
    loadOne: loadOne,
    dataUrl: DATA_URL,
    resRoot: RES_ROOT,
    buildCard: buildCard
  };
})();
