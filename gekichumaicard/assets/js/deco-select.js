/* Art Deco listbox: a keyboard-operable replacement for the native select. */
(function () {
  'use strict';

  var counter = 0;

  function create(wrapper, config) {
    var settings = Array.isArray(config) ? { options: config } : (config || {});
    var trigger = wrapper.querySelector('[data-deco-trigger]') || wrapper.querySelector('.deco-select__trigger');
    var panel = wrapper.querySelector('[data-deco-panel]') || wrapper.querySelector('.deco-select__panel');
    var valueNode = wrapper.querySelector('[data-deco-value]') || wrapper.querySelector('.deco-select__value');
    if (!trigger || !panel || !valueNode) return null;

    var list = [];
    var selected = 0;
    var active = 0;
    var open = false;
    var api = {};
    var panelId = panel.id || ('deco-panel-' + (++counter));
    panel.id = panelId;

    trigger.setAttribute('aria-controls', panelId);
    trigger.setAttribute('aria-expanded', 'false');

    function nodes() {
      return panel.querySelectorAll('[role="option"]');
    }

    function updateSelection() {
      Array.prototype.forEach.call(nodes(), function (node, index) {
        node.setAttribute('aria-selected', index === selected ? 'true' : 'false');
      });
    }

    function setActive(index, focus) {
      var items = nodes();
      if (!items.length) return;
      active = Math.max(0, Math.min(index, items.length - 1));
      Array.prototype.forEach.call(items, function (node, itemIndex) {
        var on = itemIndex === active;
        if (on) node.setAttribute('data-active', '');
        else node.removeAttribute('data-active');
        node.tabIndex = on ? 0 : -1;
      });
      if (focus) items[active].focus({ preventScroll: true });
    }

    function render() {
      panel.replaceChildren();
      list.forEach(function (item, index) {
        var node = document.createElement('div');
        node.className = 'deco-select__option';
        node.id = panelId + '-option-' + index;
        node.setAttribute('role', 'option');
        node.setAttribute('aria-selected', index === selected ? 'true' : 'false');
        node.tabIndex = -1;
        node.dataset.index = String(index);
        node.textContent = item.label;
        panel.appendChild(node);
      });
      updateSelection();
    }

    function emit() {
      var item = list[selected];
      if (!item) return;
      wrapper.dispatchEvent(new CustomEvent('deco:change', {
        bubbles: true,
        detail: { value: item.value, label: item.label }
      }));
      if (typeof settings.onChange === 'function') settings.onChange(item);
    }

    function setValue(value, silent) {
      var index = -1;
      for (var i = 0; i < list.length; i += 1) {
        if (list[i].value === String(value)) { index = i; break; }
      }
      if (index < 0) return false;
      selected = index;
      valueNode.textContent = list[index].label;
      valueNode.setAttribute('data-value', list[index].value);
      updateSelection();
      if (!silent) emit();
      return true;
    }

    function setOptions(next) {
      var previous = api.value;
      list = (next || []).map(function (item) {
        return { value: String(item.value), label: String(item.label) };
      });
      if (!list.length) {
        valueNode.textContent = '';
        valueNode.removeAttribute('data-value');
        panel.replaceChildren();
        return;
      }
      var found = -1;
      for (var i = 0; i < list.length; i += 1) {
        if (list[i].value === previous) { found = i; break; }
      }
      selected = found >= 0 ? found : 0;
      active = selected;
      render();
      setValue(list[selected].value, true);
    }

    function openMenu() {
      if (open || !list.length) return;
      open = true;
      panel.hidden = false;
      wrapper.classList.add('is-open');
      trigger.setAttribute('aria-expanded', 'true');
      setActive(selected, document.activeElement === trigger);
    }

    function closeMenu(returnFocus) {
      if (!open) return;
      open = false;
      panel.hidden = true;
      wrapper.classList.remove('is-open');
      trigger.setAttribute('aria-expanded', 'false');
      if (returnFocus) trigger.focus({ preventScroll: true });
    }

    function choose(index) {
      var item = list[index];
      if (!item) return;
      setValue(item.value, false);
      closeMenu(true);
    }

    trigger.addEventListener('click', function (event) {
      event.preventDefault();
      if (open) closeMenu(true);
      else openMenu();
    });

    trigger.addEventListener('keydown', function (event) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        if (!open) openMenu();
        else setActive(selected, true);
      } else if (event.key === 'Escape') {
        closeMenu(false);
      }
    });

    panel.addEventListener('click', function (event) {
      var option = event.target.closest ? event.target.closest('[role="option"]') : null;
      if (!option) return;
      choose(Number(option.dataset.index));
    });

    panel.addEventListener('keydown', function (event) {
      var items = nodes();
      if (!items.length) return;
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        setActive(active + 1, true);
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        setActive(active - 1, true);
      } else if (event.key === 'Home') {
        event.preventDefault();
        setActive(0, true);
      } else if (event.key === 'End') {
        event.preventDefault();
        setActive(items.length - 1, true);
      } else if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        choose(active);
      } else if (event.key === 'Escape') {
        event.preventDefault();
        closeMenu(true);
      } else if (event.key === 'Tab') {
        closeMenu(true);
      }
    });

    document.addEventListener('click', function (event) {
      if (open && !wrapper.contains(event.target)) closeMenu(false);
    });

    Object.defineProperty(api, 'value', {
      get: function () { return list[selected] ? list[selected].value : ''; }
    });
    api.setOptions = setOptions;
    api.setValue = setValue;
    api.open = openMenu;
    api.close = closeMenu;
    api.destroy = function () { closeMenu(false); };

    api.setOptions(settings.options || []);
    return api;
  }

  window.DecoSelect = { create: create };
})();
