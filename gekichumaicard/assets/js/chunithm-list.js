/* CHUNITHM archive: XML-backed filters, 24-card pages, and the two-layer preview. */
(function () {
  'use strict';

  var meta = window.CHU_META;
  var grid = document.getElementById('card-grid');
  var empty = document.getElementById('archive-empty');
  var emptyTitle = document.getElementById('empty-title');
  var emptyText = document.getElementById('empty-text');
  var emptyReset = document.getElementById('empty-reset');
  var pager = document.getElementById('pager');
  var countNode = document.getElementById('result-count');
  var searchInput = document.getElementById('filter-search');
  var resetButton = document.getElementById('filter-reset');
  var loadingBox = document.getElementById('archive-loading');
  var loadingText = document.getElementById('archive-loading-text');
  var loadingBar = document.getElementById('archive-loading-bar');

  var pageSize = (meta && Number(meta.perPage)) || 24;
  var RANGE_KEYS = ['miss', 'combo', 'chain'];
  var DEFAULT_BOUNDS = {
    miss: { min: 0, max: 0 },
    combo: { min: 0, max: 0 },
    chain: { min: 0, max: 0 }
  };

  var bounds = cloneBounds(DEFAULT_BOUNDS);
  var state = {
    category: '',
    difficulty: '',
    q: '',
    page: 1,
    ranges: defaultRanges()
  };
  var rangeTouched = false;
  var urlRanges = null;
  var cards = [];
  var loading = true;
  var loadError = null;
  var searchTimer = 0;
  var decors = {};
  var renderedRoots = [];
  var emptyMode = 'filter';

  function cloneBounds(source) {
    return {
      miss: { min: source.miss.min, max: source.miss.max },
      combo: { min: source.combo.min, max: source.combo.max },
      chain: { min: source.chain.min, max: source.chain.max }
    };
  }

  function defaultRanges() {
    return {
      miss: { min: 0, max: 0 },
      combo: { min: 0, max: 0 },
      chain: { min: 0, max: 0 }
    };
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function numberOr(value, fallback) {
    var parsed = parseInt(value, 10);
    return isFinite(parsed) ? parsed : fallback;
  }

  function formatId(value) {
    var text = String(value || '');
    if (/^\d{8}$/.test(text)) return text.slice(0, 4) + ' ' + text.slice(4);
    return text;
  }

  function rangeField(key) {
    return document.querySelector('[data-range="' + key + '"]');
  }

  function rangeInputs(key) {
    return {
      min: document.getElementById('range-' + key + '-min'),
      max: document.getElementById('range-' + key + '-max')
    };
  }

  function rangeOutput(key) {
    return document.getElementById('range-' + key + '-value');
  }

  function rangeFill(key) {
    return document.getElementById('range-' + key + '-fill');
  }

  function currentRange(key) {
    return state.ranges[key] || bounds[key] || { min: 0, max: 0 };
  }

  function readStateFromUrl() {
    var params;
    try {
      params = new URLSearchParams(window.location.search);
    } catch (error) {
      params = null;
    }
    if (!params) return;

    var category = params.get('category');
    if (category && meta && meta.categories.some(function (item) {
      return String(item.id) === category;
    })) {
      state.category = category;
    }

    var difficulty = params.get('difficulty');
    if (difficulty && meta && meta.difficulties.some(function (item) {
      return String(item.id) === difficulty;
    })) {
      state.difficulty = difficulty;
    }

    state.q = params.get('q') || '';
    state.page = Math.max(1, numberOr(params.get('page'), 1));

    urlRanges = {
      miss: { min: null, max: null },
      combo: { min: null, max: null },
      chain: { min: null, max: null }
    };
    RANGE_KEYS.forEach(function (key) {
      var rawMin = params.get(key + '-min');
      var rawMax = params.get(key + '-max');
      if (rawMin !== null) urlRanges[key].min = numberOr(rawMin, null);
      if (rawMax !== null) urlRanges[key].max = numberOr(rawMax, null);
    });
  }

  function syncUrl() {
    if (!window.history || !window.history.replaceState) return;
    var params = new URLSearchParams();
    if (state.category) params.set('category', state.category);
    if (state.difficulty) params.set('difficulty', state.difficulty);
    if (state.q) params.set('q', state.q);
    RANGE_KEYS.forEach(function (key) {
      var range = currentRange(key);
      var base = bounds[key];
      if (range.min !== base.min) params.set(key + '-min', String(range.min));
      if (range.max !== base.max) params.set(key + '-max', String(range.max));
    });
    if (state.page > 1) params.set('page', String(state.page));

    var query = params.toString();
    var url = window.location.pathname + (query ? '?' + query : '') + window.location.hash;
    try {
      window.history.replaceState(null, '', url);
    } catch (error) {
      /* file:// pages can refuse replaceState; filters still work. */
    }
  }

  function syncControls() {
    if (decors.category) decors.category.setValue(state.category, true);
    if (decors.difficulty) decors.difficulty.setValue(state.difficulty, true);
    searchInput.value = state.q;
    RANGE_KEYS.forEach(function (key) {
      var range = currentRange(key);
      var inputs = rangeInputs(key);
      if (inputs.min) inputs.min.value = String(range.min);
      if (inputs.max) inputs.max.value = String(range.max);
      updateRangeUI(key);
    });
  }

  function updateRangeUI(key) {
    var range = currentRange(key);
    var base = bounds[key] || range;
    var field = rangeField(key);
    var output = rangeOutput(key);
    var fill = rangeFill(key);
    var span = Math.max(1, base.max - base.min);
    var left = clamp((range.min - base.min) / span * 100, 0, 100);
    var right = clamp((range.max - base.min) / span * 100, 0, 100);

    if (output) output.textContent = cards.length ? range.min + ' – ' + range.max : '读取中';
    if (fill) {
      fill.style.left = left + '%';
      fill.style.right = (100 - right) + '%';
    }
    if (field) {
      field.classList.toggle('is-filtered', range.min !== base.min || range.max !== base.max);
    }
  }

  function setRange(key, minValue, maxValue, source) {
    if (!cards.length) return;
    var base = bounds[key];
    var min = clamp(numberOr(minValue, base.min), base.min, base.max);
    var max = clamp(numberOr(maxValue, base.max), base.min, base.max);
    if (min > max) {
      if (source === 'min') min = max;
      else max = min;
    }

    state.ranges[key] = { min: min, max: max };
    rangeTouched = true;
    var inputs = rangeInputs(key);
    if (inputs.min) inputs.min.value = String(min);
    if (inputs.max) inputs.max.value = String(max);
    updateRangeUI(key);
    state.page = 1;
    render();
  }

  function applyRangeBounds() {
    RANGE_KEYS.forEach(function (key) {
      var actualMin = null;
      var actualMax = null;

      cards.forEach(function (card) {
        var value = Number(card[key]);
        if (!isFinite(value)) return;
        if (actualMin === null || value < actualMin) actualMin = value;
        if (actualMax === null || value > actualMax) actualMax = value;
      });

      if (actualMin === null) actualMin = 0;
      if (actualMax === null) actualMax = actualMin;
      if (actualMax < actualMin) actualMax = actualMin;
      bounds[key] = { min: actualMin, max: actualMax };

      var explicit = urlRanges ? urlRanges[key] : null;
      var range = state.ranges[key] || { min: actualMin, max: actualMax };
      var lower = explicit && explicit.min !== null
        ? explicit.min
        : (rangeTouched ? range.min : actualMin);
      var upper = explicit && explicit.max !== null
        ? explicit.max
        : (rangeTouched ? range.max : actualMax);

      range.min = clamp(numberOr(lower, actualMin), actualMin, actualMax);
      range.max = clamp(numberOr(upper, actualMax), actualMin, actualMax);
      if (range.min > range.max) {
        var swap = range.min;
        range.min = range.max;
        range.max = swap;
      }
      state.ranges[key] = range;

      var inputs = rangeInputs(key);
      if (inputs.min) {
        inputs.min.min = String(actualMin);
        inputs.min.max = String(actualMax);
      }
      if (inputs.max) {
        inputs.max.min = String(actualMin);
        inputs.max.max = String(actualMax);
      }
    });
  }

  function validateState() {
    if (state.category && !meta.categories.some(function (item) {
      return String(item.id) === state.category;
    })) state.category = '';
    if (state.difficulty && !meta.difficulties.some(function (item) {
      return String(item.id) === state.difficulty;
    })) state.difficulty = '';

    RANGE_KEYS.forEach(function (key) {
      var range = state.ranges[key];
      var base = bounds[key];
      range.min = clamp(range.min, base.min, base.max);
      range.max = clamp(range.max, base.min, base.max);
      if (range.min > range.max) range.min = range.max;
    });
  }

  function matchesFilters(card) {
    if (state.category && String(card.categoryId) !== state.category) return false;
    if (state.difficulty && String(card.difficultyId) !== state.difficulty) return false;

    var query = state.q.toLocaleLowerCase().replace(/\s+/g, ' ').trim();
    if (query) {
      var haystack = [
        card.charaName,
        card.id,
        card.category,
        card.difficulty,
        card.skillName,
        card.skillText
      ].join(' ').replace(/\s+/g, ' ').toLocaleLowerCase();
      if (haystack.indexOf(query) === -1) return false;
    }

    return RANGE_KEYS.every(function (key) {
      var range = currentRange(key);
      var value = Number(card[key]);
      if (!isFinite(value)) return false;
      return value >= range.min && value <= range.max;
    });
  }

  function filteredCards() {
    return cards.filter(matchesFilters).sort(function (a, b) {
      return Number(a.idNum) - Number(b.idNum);
    });
  }

  function destroyRendered() {
    renderedRoots.forEach(function (root) {
      if (root && typeof root.__destroy === 'function') root.__destroy();
    });
    renderedRoots = [];
  }

  function buildCard(card) {
    var item = document.createElement('article');
    item.className = 'card-item';

    var link = document.createElement('a');
    link.className = 'card-item__link';
    link.href = './chunithm-detail.html?id=' + encodeURIComponent(card.id);
    link.setAttribute('aria-label', '查看 ' + card.charaName + ' 的卡面');

    var art = document.createElement('div');
    art.className = 'card-item__art';
    art.setAttribute('aria-hidden', 'true');

    var metaNode = document.createElement('div');
    metaNode.className = 'card-item__meta';

    var idNode = document.createElement('span');
    idNode.className = 'card-item__id';
    idNode.textContent = 'ID ' + formatId(card.id);

    var nameNode = document.createElement('h3');
    nameNode.className = 'card-item__name';
    nameNode.textContent = card.charaName;

    var badges = document.createElement('div');
    badges.className = 'card-item__badges';

    var badge = document.createElement('span');
    badge.className = 'badge badge--' + String(card.difficulty).toLowerCase();
    badge.textContent = card.difficulty;

    var category = document.createElement('span');
    category.className = 'card-item__category';
    category.textContent = card.category;

    badges.appendChild(badge);
    badges.appendChild(category);
    metaNode.appendChild(idNode);
    metaNode.appendChild(nameNode);
    metaNode.appendChild(badges);
    link.appendChild(art);
    link.appendChild(metaNode);
    item.appendChild(link);

    return { item: item, art: art, card: card };
  }

  function renderGrid(items) {
    destroyRendered();
    var fragment = document.createDocumentFragment();
    var pending = [];

    items.forEach(function (card) {
      var built = buildCard(card);
      fragment.appendChild(built.item);
      pending.push(built);
    });

    grid.textContent = '';
    grid.appendChild(fragment);

    pending.forEach(function (built) {
      if (window.ChuCard && typeof window.ChuCard.render === 'function') {
        window.ChuCard.render(built.art, built.card, { detail: false });
        var root = built.art.querySelector('.chu-card');
        if (root) renderedRoots.push(root);
      }
    });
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

  function renderPager(current, total) {
    pager.textContent = '';
    if (total <= 1) {
      pager.hidden = true;
      return;
    }

    pager.hidden = false;

    var previous = pageButton('上一页', current - 1, false, current === 1);
    previous.setAttribute('aria-label', '上一页');
    var next = pageButton('下一页', current + 1, false, current === total);
    next.setAttribute('aria-label', '下一页');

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

    pager.appendChild(previous);
    pager.appendChild(pages);
    pager.appendChild(next);

    function goToPage(value) {
      var page = numberOr(value, current);
      page = Math.max(1, Math.min(total, page));
      if (page === state.page) {
        jumpInput.value = String(page);
        return;
      }
      state.page = page;
      render();
      grid.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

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
      goToPage(jumpInput.value);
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

  function showLoading(loaded, total) {
    loading = true;
    loadingBox.hidden = false;
    grid.hidden = true;
    empty.hidden = true;
    pager.hidden = true;
    countNode.textContent = '正在载入卡面数据…';
    var amount = Math.max(0, Math.min(1, total ? loaded / total : 0));
    loadingText.textContent = '正在载入卡面数据… ' + loaded + ' / ' + total;
    loadingBar.style.width = (amount * 100).toFixed(1) + '%';
  }

  function render() {
    if (loading) return;

    loadingBox.hidden = true;

    if (loadError) {
      showEmpty(
        '无法读取卡面数据',
        '数据读取失败：' + loadError + '。请确认 Web 目录通过本地服务器打开，并检查 assets/data/chunithm-cards.json。',
        'error'
      );
      countNode.textContent = '数据读取失败';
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
      showEmpty('没有匹配的卡面', '换一个分类、难度或数值范围，或清空搜索词后再试。', 'filter');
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

  function loadData() {
    if (!window.ChuData || typeof window.ChuData.load !== 'function') {
      loading = false;
      loadError = '未加载数据模块';
      render();
      return;
    }

    loading = true;
    loadError = null;
    showLoading(0, (meta && meta.total) || 350);

    window.ChuData.load(function (loaded, total) {
      if (loading) {
        loadingText.textContent = '正在载入卡面数据… ' + loaded + ' / ' + total;
        loadingBar.style.width = (Math.max(0, Math.min(1, total ? loaded / total : 0)) * 100).toFixed(1) + '%';
      }
    }).then(function (list) {
      cards = list;
      loading = false;
      loadError = null;
      loadingBox.hidden = true;
      applyRangeBounds();
      validateState();
      syncControls();
      render();
    }).catch(function (error) {
      loading = false;
      loadError = error && error.message ? error.message : String(error);
      loadingBox.hidden = true;
      render();
    });
  }

  function resetFilters() {
    state.category = '';
    state.difficulty = '';
    state.q = '';
    state.page = 1;
    state.ranges = cloneBounds(bounds);
    rangeTouched = false;
    urlRanges = null;
    if (decors.category) decors.category.setValue('', true);
    if (decors.difficulty) decors.difficulty.setValue('', true);
    searchInput.value = '';
    RANGE_KEYS.forEach(function (key) {
      var range = state.ranges[key];
      var inputs = rangeInputs(key);
      if (inputs.min) inputs.min.value = String(range.min);
      if (inputs.max) inputs.max.value = String(range.max);
      updateRangeUI(key);
    });
    emptyMode = 'filter';
    render();
  }

  function bindSelects() {
    if (!window.DecoSelect || typeof window.DecoSelect.create !== 'function') {
      throw new Error('未加载自定义下拉模块');
    }

    Array.prototype.forEach.call(document.querySelectorAll('[data-deco-select]'), function (wrapper) {
      var kind = wrapper.getAttribute('data-deco-select');
      var source = kind === 'category' ? meta.categories : meta.difficulties;
      var allLabel = kind === 'category' ? '全部分类' : '全部难度';
      var options = [{ value: '', label: allLabel }];

      source.forEach(function (item) {
        options.push({ value: String(item.id), label: item.name });
      });

      decors[kind] = window.DecoSelect.create(wrapper, {
        options: options,
        onChange: function (option) {
          if (kind === 'category') state.category = option.value;
          else state.difficulty = option.value;
          state.page = 1;
          render();
        }
      });
    });
  }

  function bindRanges() {
    RANGE_KEYS.forEach(function (key) {
      var inputs = rangeInputs(key);
      if (!inputs.min || !inputs.max) return;

      inputs.min.addEventListener('input', function () {
        setRange(key, inputs.min.value, inputs.max.value, 'min');
      });
      inputs.max.addEventListener('input', function () {
        setRange(key, inputs.min.value, inputs.max.value, 'max');
      });
    });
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

  function init() {
    if (!meta) {
      showEmpty('缺少站点元数据', '未找到 CHU_META，请检查 chunithm-meta.js。', 'error');
      return;
    }

    readStateFromUrl();
    bindSelects();
    bindRanges();
    bindEvents();
    syncControls();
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
