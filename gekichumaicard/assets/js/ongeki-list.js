/* O.N.G.E.K.I. archive: build-time index, filters, sorting, 24-card pages, thumbnail grid. */
(function () {
  'use strict';

  var meta = window.ONGEKI_META;
  var grid = document.getElementById('card-grid');
  var empty = document.getElementById('archive-empty');
  var emptyTitle = document.getElementById('empty-title');
  var emptyText = document.getElementById('empty-text');
  var emptyReset = document.getElementById('empty-reset');
  var pager = document.getElementById('pager');
  var countNode = document.getElementById('result-count');
  var orderNode = document.getElementById('archive-order');
  var searchInput = document.getElementById('filter-search');
  var resetButton = document.getElementById('filter-reset');
  var loadingBox = document.getElementById('archive-loading');
  var loadingText = document.getElementById('archive-loading-text');
  var loadingBar = document.getElementById('archive-loading-bar');

  var pageSize = (meta && Number(meta.perPage)) || 24;
  var state = {
    rarity: '',
    attribute: '',
    version: '',
    school: '',
    personality: '',
    skill: '',
    sort: 'id',
    q: '',
    page: 1
  };

  var cards = [];
  var loading = true;
  var loadError = null;
  var searchTimer = 0;
  var decors = {};
  var configs = [];
  var sortConfig = null;
  var emptyMode = 'filter';

  var FILTER_CONFIG = [
    {
      kind: 'rarity',
      allLabel: '全部稀有度',
      optionList: function () {
        return meta.rarities.map(function (item) {
          return { value: item.id, label: item.label || item.id };
        });
      },
      match: function (card, value) { return card.rarity === value; }
    },
    {
      kind: 'attribute',
      allLabel: '全部属性',
      optionList: function () {
        return meta.attributes.map(function (item) {
          return { value: item.id, label: item.label || item.id };
        });
      },
      match: function (card, value) { return card.attribute === value; }
    },
    {
      kind: 'version',
      allLabel: '全部版本',
      optionList: function () { return window.OngekiData.versionOptions(); },
      match: function (card, value) { return String(card.versionId) === value; }
    },
    {
      kind: 'school',
      allLabel: '全部学校 · 代表',
      optionList: function () { return window.OngekiData.schoolOptions(); },
      match: function (card, value) { return String(card.schoolId) === value; }
    },
    {
      kind: 'personality',
      allLabel: '全部组合',
      optionList: function () { return window.OngekiData.personalityOptions(); },
      match: function (card, value) {
        return (card.personalityIds || []).some(function (id) {
          return String(id) === value;
        });
      }
    },
    {
      kind: 'skill',
      allLabel: '全部技能',
      optionList: function () { return window.OngekiData.skillIconOptions(); },
      match: function (card, value) {
        return Boolean(window.OngekiData.skillIconsOf(card)[value]);
      }
    }
  ];

  function numberOr(value, fallback) {
    var parsed = parseInt(value, 10);
    return isFinite(parsed) ? parsed : fallback;
  }

  function formatId(value) {
    return window.OngekiData ? window.OngekiData.formatId(value) : String(value || '');
  }

  function readStateFromUrl() {
    var params;
    try {
      params = new URLSearchParams(window.location.search);
    } catch (error) {
      params = null;
    }
    if (!params) return;

    FILTER_CONFIG.forEach(function (cfg) {
      var value = params.get(cfg.kind);
      if (value) state[cfg.kind] = value;
    });

    var sort = params.get('sort');
    if (sort) state.sort = sort;
    state.q = params.get('q') || '';
    state.page = Math.max(1, numberOr(params.get('page'), 1));
  }

  function syncUrl() {
    if (!window.history || !window.history.replaceState) return;
    var params = new URLSearchParams();
    FILTER_CONFIG.forEach(function (cfg) {
      if (state[cfg.kind]) params.set(cfg.kind, state[cfg.kind]);
    });
    if (state.sort && state.sort !== 'id') params.set('sort', state.sort);
    if (state.q) params.set('q', state.q);
    if (state.page > 1) params.set('page', String(state.page));

    var query = params.toString();
    var url = window.location.pathname + (query ? '?' + query : '') + window.location.hash;
    try {
      window.history.replaceState(null, '', url);
    } catch (error) {
      /* file:// pages can refuse replaceState; filters still work. */
    }
  }

  function sortLabel() {
    if (!sortConfig) return '卡片 ID';
    var found = sortConfig.options.filter(function (item) {
      return item.value === state.sort;
    })[0];
    return found ? found.label : '卡片 ID';
  }

  function syncControls() {
    FILTER_CONFIG.forEach(function (cfg) {
      if (decors[cfg.kind]) decors[cfg.kind].setValue(state[cfg.kind], true);
    });
    if (decors.sort) decors.sort.setValue(state.sort, true);
    searchInput.value = state.q;
    orderNode.textContent = '按' + sortLabel() + ' · 每页 ' + pageSize + ' 张 · 构建期索引';
  }

  function sanitizeState() {
    FILTER_CONFIG.forEach(function (cfg) {
      if (!state[cfg.kind]) return;
      var values = cfg.optionList().map(function (item) { return item.value; });
      if (values.indexOf(state[cfg.kind]) === -1) state[cfg.kind] = '';
    });
    if (!sortConfig || !sortConfig.options.some(function (item) { return item.value === state.sort; })) {
      state.sort = 'id';
    }
  }

  function matchesFilters(card) {
    for (var i = 0; i < FILTER_CONFIG.length; i += 1) {
      var cfg = FILTER_CONFIG[i];
      var value = state[cfg.kind];
      if (value && !cfg.match(card, value)) return false;
    }

    var query = state.q.toLocaleLowerCase().replace(/\s+/g, ' ').trim();
    if (query && window.OngekiData.searchText(card).indexOf(query) === -1) return false;
    return true;
  }

  function sortCards(list) {
    return list.sort(function (a, b) {
      if (state.sort === 'rarity') {
        return (a.__rarityIndex - b.__rarityIndex) || (a.__idNum - b.__idNum);
      }
      if (state.sort === 'name') {
        return String(a.name).localeCompare(String(b.name), 'ja') || (a.__idNum - b.__idNum);
      }
      if (state.sort === 'attack') {
        return (b.__attack - a.__attack) || (a.__idNum - b.__idNum);
      }
      return a.__idNum - b.__idNum;
    });
  }

  function filteredCards() {
    return sortCards(cards.filter(matchesFilters));
  }

  function buildCard(card, index) {
    var item = document.createElement('article');
    item.className = 'card-item';
    item.style.setProperty('--card-index', String(index));

    var link = document.createElement('a');
    link.className = 'card-item__link';
    var backQuery = window.location.search || '';
    link.href = './ongeki-detail.html?id=' + encodeURIComponent(card.id) +
      (backQuery ? '&back=' + encodeURIComponent('./ongeki.html' + backQuery) : '');
    link.setAttribute('aria-label', '查看 ' + card.name + ' 的卡面');

    var art = document.createElement('div');
    art.className = 'card-item__art card-item__art--mu3';

    var thumb = window.OngekiData.thumbUrl(card);
    if (thumb) {
      var image = document.createElement('img');
      image.className = 'mu3-thumb';
      image.src = thumb;
      image.alt = '';
      image.loading = 'lazy';
      image.decoding = 'async';
      image.width = 256;
      image.height = 356;
      image.addEventListener('error', function () {
        image.remove();
        art.classList.add('is-missing');
      });
      art.appendChild(image);
    } else {
      art.classList.add('is-missing');
    }

    var metaNode = document.createElement('div');
    metaNode.className = 'card-item__meta';

    var idNode = document.createElement('span');
    idNode.className = 'card-item__id';
    idNode.textContent = 'ID ' + formatId(card.id);

    var nameNode = document.createElement('h3');
    nameNode.className = 'card-item__name';
    nameNode.textContent = card.name;

    var badges = document.createElement('div');
    badges.className = 'card-item__badges';

    var rarity = document.createElement('span');
    rarity.className = 'badge mu3-badge--' + String(card.rarity).toLowerCase();
    rarity.textContent = card.rarity === 'SRPlus' ? 'SR+' : card.rarity;

    var attribute = document.createElement('span');
    attribute.className = 'card-item__attr mu3-attr--' + String(card.attribute).toLowerCase();
    attribute.textContent = attributeLabel(card.attribute);

    var version = document.createElement('span');
    version.className = 'card-item__category';
    version.textContent = window.OngekiData.versionName(card.versionId);

    badges.appendChild(rarity);
    badges.appendChild(attribute);
    badges.appendChild(version);
    metaNode.appendChild(idNode);
    metaNode.appendChild(nameNode);
    metaNode.appendChild(badges);
    link.appendChild(art);
    link.appendChild(metaNode);
    item.appendChild(link);

    return item;
  }

  function attributeLabel(attribute) {
    var found = (meta.attributes || []).filter(function (item) {
      return item.id === attribute;
    })[0];
    return found ? found.label : attribute;
  }

  function renderGrid(items) {
    var fragment = document.createDocumentFragment();
    items.forEach(function (card, index) {
      fragment.appendChild(buildCard(card, index));
    });
    grid.textContent = '';
    grid.appendChild(fragment);
  }

  function pageWindow(current, total) {
    if (total <= 7) {
      var all = [];
      for (var i = 1; i <= total; i += 1) all.push(i);
      return all;
    }

    var pages = [1];
    var start = Math.max(2, current - 1);
    var end = Math.min(total - 1, current + 1);

    if (current <= 3) {
      start = 2;
      end = Math.min(4, total - 1);
    }
    if (current >= total - 2) {
      start = Math.max(2, total - 3);
      end = total - 1;
    }

    if (start > 2) pages.push('gap');
    for (var page = start; page <= end; page += 1) pages.push(page);
    if (end < total - 1) pages.push('gap');
    pages.push(total);
    return pages;
  }

  function pageButton(label, page, current, disabled) {
    var button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    if (page !== null) button.setAttribute('data-page', String(page));
    if (current) button.setAttribute('aria-current', 'page');
    button.disabled = Boolean(disabled);
    return button;
  }

  function goToPage(value, total) {
    var page = numberOr(value, state.page);
    page = Math.max(1, Math.min(total, page));
    if (page === state.page) return;
    state.page = page;
    render();
    grid.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function renderPager(current, total) {
    pager.textContent = '';
    if (total <= 1) {
      pager.hidden = true;
      return;
    }

    pager.hidden = false;

    var previous = pageButton('上一页', current - 1, false, current === 1);
    previous.setAttribute('aria-label', '上一页');
    pager.appendChild(previous);

    var pages = document.createElement('div');
    pages.className = 'pager__pages';
    pageWindow(current, total).forEach(function (page) {
      if (page === 'gap') {
        var gap = document.createElement('span');
        gap.className = 'pager__gap';
        gap.textContent = '…';
        gap.setAttribute('aria-hidden', 'true');
        pages.appendChild(gap);
        return;
      }
      var button = pageButton(String(page), page, page === current, false);
      button.setAttribute('aria-label', '第 ' + page + ' 页');
      pages.appendChild(button);
    });
    pager.appendChild(pages);

    var next = pageButton('下一页', current + 1, false, current === total);
    next.setAttribute('aria-label', '下一页');
    pager.appendChild(next);

    var jump = document.createElement('form');
    jump.className = 'pager__jump';
    jump.noValidate = true;
    jump.setAttribute('aria-label', '跳转到指定页');
    var jumpLabel = document.createElement('label');
    jumpLabel.className = 'pager__jump-label';
    jumpLabel.textContent = '跳至';
    var jumpInput = document.createElement('input');
    jumpInput.type = 'number';
    jumpInput.min = '1';
    jumpInput.max = String(total);
    jumpInput.step = '1';
    jumpInput.value = String(current);
    jumpInput.className = 'pager__jump-input';
    jumpInput.id = 'pager-jump';
    jumpInput.setAttribute('aria-label', '页码，1 到 ' + total);
    jumpLabel.htmlFor = 'pager-jump';
    var jumpButton = document.createElement('button');
    jumpButton.type = 'submit';
    jumpButton.className = 'pager__jump-go';
    jumpButton.textContent = '跳转';
    jump.appendChild(jumpLabel);
    jump.appendChild(jumpInput);
    jump.appendChild(jumpButton);
    jump.addEventListener('submit', function (event) {
      event.preventDefault();
      goToPage(jumpInput.value, total);
    });
    pager.appendChild(jump);
  }

  function showEmpty(title, text, mode) {
    if (loadingBox) loadingBox.hidden = true;
    emptyMode = mode || 'filter';
    emptyTitle.textContent = title;
    emptyText.textContent = text;
    emptyReset.textContent = emptyMode === 'error' ? '重新读取' : '重置筛选';
    emptyReset.setAttribute('data-mode', emptyMode);
    empty.hidden = false;
    grid.hidden = true;
    pager.hidden = true;
  }

  function showLoading() {
    loading = true;
    loadingBox.hidden = false;
    grid.hidden = true;
    empty.hidden = true;
    pager.hidden = true;
    countNode.textContent = '正在读取卡面索引…';
    loadingText.textContent = '正在读取 ' + ((meta && meta.total) || '') + ' 张卡面索引…';
    loadingBar.style.width = '18%';
  }

  function render() {
    if (loading) return;
    loadingBox.hidden = true;

    if (loadError) {
      showEmpty(
        '无法读取卡面数据',
        '卡面索引读取失败：' + loadError + '。请确认 Web 目录通过本地服务器打开，并检查 Web/assets/data/。',
        'error'
      );
      countNode.textContent = '卡面索引读取失败';
      return;
    }

    var matches = filteredCards();
    var totalPages = Math.max(1, Math.ceil(matches.length / pageSize));
    if (state.page > totalPages) state.page = totalPages;
    if (state.page < 1) state.page = 1;

    empty.hidden = true;
    grid.hidden = false;
    pager.hidden = true;

    if (matches.length === 0) {
      showEmpty('没有匹配的卡面', '换一组筛选条件，或清空搜索词后再试。', 'filter');
      countNode.textContent = '共 0 张 · 没有匹配结果';
    } else {
      var start = (state.page - 1) * pageSize;
      renderGrid(matches.slice(start, start + pageSize));
      renderPager(state.page, totalPages);
      countNode.textContent = '共 ' + matches.length + ' 张 · 第 ' + state.page + ' / ' + totalPages + ' 页';
    }

    grid.setAttribute('aria-busy', 'false');
    syncUrl();
  }

  function buildConfigs() {
    configs = FILTER_CONFIG.slice();
    sortConfig = {
      options: meta.sortOptions.map(function (item) {
        return { value: item.id, label: item.label };
      })
    };
  }

  function bindSelects() {
    if (!window.DecoSelect || typeof window.DecoSelect.create !== 'function') {
      throw new Error('未加载自定义下拉模块');
    }
    if (Object.keys(decors).length) return;

    FILTER_CONFIG.forEach(function (cfg) {
      var options = [{ value: '', label: cfg.allLabel }].concat(cfg.optionList());
      var wrapper = document.querySelector('[data-deco-select="' + cfg.kind + '"]');
      if (!wrapper) return;
      decors[cfg.kind] = window.DecoSelect.create(wrapper, {
        options: options,
        onChange: function (option) {
          state[cfg.kind] = option.value;
          state.page = 1;
          render();
        }
      });
    });

    var sortWrapper = document.querySelector('[data-deco-select="sort"]');
    if (sortWrapper && sortConfig) {
      decors.sort = window.DecoSelect.create(sortWrapper, {
        options: sortConfig.options,
        onChange: function (option) {
          state.sort = option.value;
          state.page = 1;
          render();
        }
      });
    }
  }

  function bindEvents() {
    searchInput.addEventListener('input', function () {
      state.q = searchInput.value.trim();
      state.page = 1;
      window.clearTimeout(searchTimer);
      searchTimer = window.setTimeout(render, 180);
    });

    resetButton.addEventListener('click', resetFilters);
    emptyReset.addEventListener('click', function () {
      if (emptyReset.getAttribute('data-mode') === 'error') loadData();
      else resetFilters();
    });

    pager.addEventListener('click', function (event) {
      var target = event.target.closest('button[data-page]');
      if (!target || target.disabled) return;
      var page = numberOr(target.getAttribute('data-page'), 1);
      if (page === state.page) return;
      state.page = page;
      render();
      grid.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  function resetFilters() {
    FILTER_CONFIG.forEach(function (cfg) {
      state[cfg.kind] = '';
      if (decors[cfg.kind]) decors[cfg.kind].setValue('', true);
    });
    state.sort = 'id';
    state.q = '';
    state.page = 1;
    if (decors.sort) decors.sort.setValue('id', true);
    searchInput.value = '';
    if (orderNode) orderNode.textContent = '按' + sortLabel() + ' · 每页 ' + pageSize + ' 张 · 构建期索引';
    emptyMode = 'filter';
    render();
  }

  function loadData() {
    if (!window.OngekiData || typeof window.OngekiData.load !== 'function') {
      loading = false;
      loadError = '未加载数据模块';
      render();
      return;
    }

    loading = true;
    loadError = null;
    showLoading();

    window.OngekiData.load().then(function (payload) {
      cards = payload.cards;
      buildConfigs();
      sanitizeState();
      bindSelects();
      loadingBar.style.width = '100%';
      loading = false;
      loadError = null;
      loadingBox.hidden = true;
      grid.setAttribute('aria-busy', 'false');
      syncControls();
      render();
    }).catch(function (error) {
      loading = false;
      loadError = error && error.message ? error.message : String(error);
      loadingBox.hidden = true;
      render();
    });
  }

  function init() {
    if (!meta) {
      showEmpty('缺少站点元数据', '未找到 ONGEKI_META，请检查 ongeki-meta.js。', 'error');
      return;
    }

    readStateFromUrl();
    bindEvents();
    loadData();
  }

  try {
    init();
  } catch (error) {
    loading = false;
    loadError = error && error.message ? error.message : String(error);
    render();
  }
})();
