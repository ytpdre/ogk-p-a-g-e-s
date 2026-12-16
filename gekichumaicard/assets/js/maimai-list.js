/* maimai DX archive: JSON-backed version filter, 24-card pages, and previews. */
(function () {
  'use strict';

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

  var data = window.MaiData;
  var pageSize = (data && Number(data.PER_PAGE)) || 24;
  var state = { version: '', q: '', page: 1 };
  var cards = [];
  var loading = true;
  var loadError = null;
  var searchTimer = 0;
  var decors = {};
  var renderedRoots = [];
  var emptyMode = 'filter';

  function numberOr(value, fallback) {
    var parsed = parseInt(value, 10);
    return isFinite(parsed) ? parsed : fallback;
  }

  function readStateFromUrl() {
    var params;
    try {
      params = new URLSearchParams(window.location.search);
    } catch (error) {
      params = null;
    }
    if (!params) return;

    var version = params.get('version');
    if (version && data && data.VERSIONS.some(function (item) { return item.name === version; })) {
      state.version = version;
    }
    state.q = params.get('q') || '';
    state.page = Math.max(1, numberOr(params.get('page'), 1));
  }

  function syncUrl() {
    if (!window.history || !window.history.replaceState) return;
    var params = new URLSearchParams();
    if (state.version) params.set('version', state.version);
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

  function syncControls() {
    if (decors.version) decors.version.setValue(state.version, true);
    searchInput.value = state.q;
  }

  function validateState() {
    if (!data) return;
    if (state.version && !data.VERSIONS.some(function (item) { return item.name === state.version; })) {
      state.version = '';
    }
  }

  function matchesFilters(card) {
    if (state.version && card.versionName !== state.version) return false;

    var query = state.q.toLocaleLowerCase().replace(/\s+/g, ' ').trim();
    if (query && data.searchText(card).indexOf(query) === -1) return false;
    return true;
  }

  function filteredCards() {
    return cards.filter(matchesFilters).sort(function (a, b) {
      return Number(a.id) - Number(b.id);
    });
  }

  function destroyRendered() {
    renderedRoots.forEach(function (root) {
      if (root && typeof root.__destroy === 'function') root.__destroy();
    });
    renderedRoots = [];
  }

  function formatId(card) {
    return card.dirId || String(card.id || '');
  }

  function buildCard(card) {
    var item = document.createElement('article');
    item.className = 'card-item';

    var link = document.createElement('a');
    link.className = 'card-item__link';
    link.href = './maimai-detail.html?id=' + encodeURIComponent(card.id);
    link.setAttribute('aria-label', '查看 ' + card.name + ' 的 maimai DX 卡面');

    var art = document.createElement('div');
    art.className = 'card-item__art';
    art.setAttribute('aria-hidden', 'true');

    var metaNode = document.createElement('div');
    metaNode.className = 'card-item__meta';

    var idNode = document.createElement('span');
    idNode.className = 'card-item__id';
    idNode.textContent = 'ID ' + formatId(card);

    var nameNode = document.createElement('h3');
    nameNode.className = 'card-item__name';
    nameNode.textContent = card.name;

    var badges = document.createElement('div');
    badges.className = 'card-item__badges';

    var versionBadge = document.createElement('span');
    versionBadge.className = 'badge badge--mai';
    versionBadge.textContent = card.versionName;

    var areaNode = document.createElement('span');
    areaNode.className = 'card-item__category';
    areaNode.textContent = card.area;

    badges.appendChild(versionBadge);
    badges.appendChild(areaNode);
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
      if (window.MaiCard && typeof window.MaiCard.render === 'function') {
        window.MaiCard.render(built.art, built.card, { detail: false, state: { passId: 'gold' } });
        var root = built.art.querySelector('.mai-card');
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
    grid.setAttribute('aria-busy', 'false');
    pager.hidden = true;
  }

  function showLoading(loaded, total) {
    loading = true;
    loadingBox.hidden = false;
    grid.hidden = true;
    grid.setAttribute('aria-busy', 'true');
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
        '数据读取失败：' + loadError + '。请确认 Web 目录通过本地服务器打开，并检查 assets/data/maimai-cards.json。',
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
      showEmpty('没有匹配的卡面', '换一个游戏版本，或清空搜索词后再试。', 'filter');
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
    if (!data || typeof data.load !== 'function') {
      loading = false;
      loadError = '未加载数据模块';
      render();
      return;
    }

    loading = true;
    loadError = null;
    showLoading(0, data.TOTAL || 331);

    data.load(function (loaded, total) {
      if (loading) {
        var amount = Math.max(0, Math.min(1, total ? loaded / total : 0));
        loadingText.textContent = '正在载入卡面数据… ' + loaded + ' / ' + total;
        loadingBar.style.width = (amount * 100).toFixed(1) + '%';
      }
    }).then(function (list) {
      cards = list;
      loading = false;
      loadError = null;
      loadingBox.hidden = true;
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
    state.version = '';
    state.q = '';
    state.page = 1;
    if (decors.version) decors.version.setValue('', true);
    searchInput.value = '';
    emptyMode = 'filter';
    render();
  }

  function bindSelect() {
    if (!window.DecoSelect || typeof window.DecoSelect.create !== 'function') {
      throw new Error('未加载自定义下拉模块');
    }

    var wrapper = document.querySelector('[data-deco-select="version"]');
    if (!wrapper) return;
    var options = [{ value: '', label: '全部版本' }];
    data.VERSIONS.forEach(function (version) {
      options.push({ value: version.name, label: version.name });
    });

    decors.version = window.DecoSelect.create(wrapper, {
      options: options,
      onChange: function (option) {
        state.version = option.value;
        state.page = 1;
        render();
      }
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
    if (!data) {
      showEmpty('缺少站点数据', '未找到 MaiData，请检查 maimai-data.js。', 'error');
      return;
    }

    readStateFromUrl();
    bindSelect();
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
