/* O.N.G.E.K.I. archive data layer: one build-time JSON index, dict lookups, asset URLs. */
(function () {
  'use strict';

  var meta = window.ONGEKI_META || {};
  var RARITY_ORDER = { N: 0, R: 1, SR: 2, SRPlus: 3, SSR: 4 };
  var SKILL_LABELS = { attack: '攻击', assist: '辅助', boost: '强化', guard: '防御', none: '无技能' };
  var SKILL_ICON_ORDER = ['Attack', 'DangerAttack', 'Guard', 'DangerGuard', 'Boost', 'DangerBoost', 'Support'];

  var data = {
    cards: [],
    skills: [],
    dict: null,
    skillsById: {},
    versionsById: {},
    schoolsById: {},
    gradesById: {},
    rightsById: {},
    personalitiesById: {}
  };

  var loadPromise = null;

  function indexById(list) {
    var map = {};
    (list || []).forEach(function (item) {
      map[String(item.id)] = item;
    });
    return map;
  }

  function pad3(value) {
    var text = String(value == null ? 0 : value);
    while (text.length < 3) text = '0' + text;
    return text;
  }

  function formatId(value) {
    var text = String(value || '');
    if (/^\d{6}$/.test(text)) return text.slice(0, 3) + ' ' + text.slice(3);
    return text;
  }

  function versionName(id) {
    var item = data.versionsById[String(id)];
    return item ? item.name : '';
  }

  function schoolName(id) {
    var item = data.schoolsById[String(id)];
    return item ? item.name : '';
  }

  function gradeName(id) {
    var item = data.gradesById[String(id)];
    return item ? item.name : '';
  }

  function rightsName(id) {
    var item = data.rightsById[String(id)];
    return item ? item.name : '';
  }

  function personalityName(id) {
    var item = data.personalitiesById[String(id)];
    return item ? item.name : '';
  }

  function personalityNames(card) {
    return (card.personalityIds || []).map(personalityName).filter(Boolean);
  }

  function skillLabel(type) {
    return SKILL_LABELS[type] || type || '';
  }

  function assetUrl(kind, card) {
    var template = meta.assets && meta.assets[kind];
    if (!template || !card) return '';
    var id = kind === 'rights' ? pad3(card.rightsId) : card.id;
    return (meta.resRoot || '') + template.replace(/\{id\}/g, id).replace(/\{rightsId\}/g, id);
  }

  function hasAsset(kind, card) {
    var flags = card && card.flags ? card.flags : null;
    if (!flags) return false;
    if (kind === 'thumb') return Boolean(flags.hasThumb);
    if (kind === 'chara') return Boolean(flags.hasChara);
    if (kind === 'mask') return Boolean(flags.hasMask);
    if (kind === 'rights') return Boolean(flags.hasRights);
    if (kind === 'specialPrint') return Boolean(flags.hasSpecialPrint);
    return false;
  }

  function thumbUrl(card) {
    return hasAsset('thumb', card) ? assetUrl('thumb', card) : '';
  }

  function searchText(card) {
    if (card.__search) return card.__search;
    var parts = [
      card.name,
      card.nickname,
      card.charaName,
      card.id,
      card.cardNumber,
      formatId(card.id),
      schoolName(card.schoolId),
      gradeName(card.gradeId),
      versionName(card.versionId),
      card.rarity,
      card.attribute
    ].concat(personalityNames(card), card.skillId ? [data.skillsById[card.skillId] ? data.skillsById[card.skillId].name : ''] : []);
    card.__search = parts.join(' ').replace(/\s+/g, ' ').toLocaleLowerCase();
    return card.__search;
  }

  function skillIconsOf(card) {
    if (card.__skillIcons) return card.__skillIcons;
    var icons = {};
    [card.skillId, card.superSkillId].forEach(function (id) {
      var skill = id && data.skillsById[id];
      if (skill && skill.categoryIcon && skill.categoryIcon !== 'None') icons[skill.categoryIcon] = true;
    });
    card.__skillIcons = icons;
    return icons;
  }

  function rarityIndex(rarity) {
    return Object.prototype.hasOwnProperty.call(RARITY_ORDER, rarity) ? RARITY_ORDER[rarity] : 99;
  }

  function decorate(card) {
    card.__rarityIndex = rarityIndex(card.rarity);
    card.__attack = Array.isArray(card.levelParam) ? Number(card.levelParam[9]) || 0 : 0;
    card.__idNum = Number(card.id) || 0;
    card.__search = '';
    card.__skillIcons = null;
  }

  function sortOptions(list) {
    return (list || []).slice().sort(function (a, b) {
      return String(a.name).localeCompare(String(b.name), 'ja');
    });
  }

  function versionOptions() {
    return data.dict.versions.slice().sort(function (a, b) {
      return Number(a.order) - Number(b.order);
    }).map(function (item) {
      return { value: String(item.id), label: item.name };
    });
  }

  function schoolOptions() {
    return sortOptions(data.dict.schools).map(function (item) {
      return { value: String(item.id), label: item.id === '0' ? '未登记' : item.name };
    });
  }

  function gradeOptions() {
    return sortOptions(data.dict.grades).map(function (item) {
      return { value: String(item.id), label: item.id === '0' ? '未登记' : item.name };
    });
  }

  function personalityOptions() {
    return sortOptions(data.dict.personalities).map(function (item) {
      return { value: String(item.id), label: item.name };
    });
  }

  function skillIconOptions() {
    var used = {};
    data.skills.forEach(function (skill) {
      if (skill.categoryIcon && skill.categoryIcon !== 'None') used[skill.categoryIcon] = true;
    });
    return SKILL_ICON_ORDER.filter(function (icon) {
      return used[icon];
    }).map(function (icon) {
      return { value: icon, label: icon };
    });
  }

  function fetchJson(url) {
    return fetch(url, { credentials: 'same-origin' }).then(function (response) {
      if (!response.ok) throw new Error('HTTP ' + response.status + ' — ' + url);
      return response.json();
    });
  }

  function load() {
    if (loadPromise) return loadPromise;
    if (!meta || !meta.dataUrl) {
      loadPromise = Promise.reject(new Error('缺少 ONGEKI_META'));
      return loadPromise;
    }

    loadPromise = Promise.all([fetchJson(meta.dataUrl), fetchJson(meta.skillsUrl)]).then(function (results) {
      var cardsPayload = results[0];
      var skillsPayload = results[1];

      data.cards = Array.isArray(cardsPayload.cards) ? cardsPayload.cards : [];
      data.dict = cardsPayload.dict || { versions: [], schools: [], grades: [], rights: [], personalities: [] };
      data.skills = Array.isArray(skillsPayload.skills) ? skillsPayload.skills : [];

      data.versionsById = indexById(data.dict.versions);
      data.schoolsById = indexById(data.dict.schools);
      data.gradesById = indexById(data.dict.grades);
      data.rightsById = indexById(data.dict.rights);
      data.personalitiesById = indexById(data.dict.personalities);
      data.skillsById = indexById(data.skills);

      data.cards.forEach(decorate);
      return data;
    });

    return loadPromise;
  }

  window.OngekiData = {
    RARITY_ORDER: RARITY_ORDER,
    SKILL_LABELS: SKILL_LABELS,
    load: load,
    get cards() { return data.cards; },
    get skills() { return data.skills; },
    get dict() { return data.dict; },
    get skillsById() { return data.skillsById; },
    formatId: formatId,
    pad3: pad3,
    versionName: versionName,
    schoolName: schoolName,
    gradeName: gradeName,
    rightsName: rightsName,
    personalityNames: personalityNames,
    skillLabel: skillLabel,
    skillIconsOf: skillIconsOf,
    searchText: searchText,
    rarityIndex: rarityIndex,
    assetUrl: assetUrl,
    thumbUrl: thumbUrl,
    hasAsset: hasAsset,
    versionOptions: versionOptions,
    schoolOptions: schoolOptions,
    gradeOptions: gradeOptions,
    personalityOptions: personalityOptions,
    skillIconOptions: skillIconOptions
  };
})();
