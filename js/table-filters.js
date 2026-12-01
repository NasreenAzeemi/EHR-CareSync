// table-filters.js – Per-column header filters for CareSync tables
// -----------------------------------------------------------------
// Adds a funnel button to every column header (except the Actions column).
// Clicking it opens a small panel with a text box ("contains") or, for columns
// configured as selects, a dropdown. Filters from different columns combine (AND).
//
// Two modes:
//   * DOM mode (default): rows already in <tbody> are hidden / shown. A
//     MutationObserver re-applies the filters whenever the page re-renders the
//     table body (search box, gender filter, delete ...). A "csfilter" event is
//     dispatched on the table with { visible, total, active }.
//   * Manual mode (opts.manual = true): the module only keeps the filter state
//     and calls opts.onChange(); the page filters its own data using
//     api.matches(cellTexts). Used by the Appointments page so counts stay exact.
//
// Usage:
//   const api = CSFilters.init(tableEl, {
//     columns: { 3: { type: 'select', options: ['A+', 'B+'], match: 'exact' } },
//     manual: false, onChange: () => {}
//   });
(function () {
  'use strict';

  const ACTION_RE = /^actions?$/i;
  let uid = 0;

  function norm(v) {
    return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().toLowerCase();
  }

  function init(table, opts) {
    if (!table || table._csFilters) return table && table._csFilters;
    opts = opts || {};
    const columns = opts.columns || {};
    const manual = !!opts.manual;
    const thead = table.tHead;
    const tbody = table.tBodies[0];
    if (!thead || !thead.rows.length) return null;

    const id = ++uid;
    const filters = {};            // colIndex -> raw filter value
    const buttons = {};            // colIndex -> <button>
    const labels = {};             // colIndex -> column name
    let openIdx = null;
    let panel = null;

    // ---- Build header buttons ------------------------------------
    Array.from(thead.rows[0].cells).forEach((th, i) => {
      const label = th.textContent.trim();
      if (th.dataset.filter === 'off' || ACTION_RE.test(label) || !label) return;
      labels[i] = label;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cs-filter-btn';
      btn.setAttribute('aria-label', 'Filter by ' + label);
      btn.setAttribute('aria-haspopup', 'dialog');
      btn.setAttribute('aria-expanded', 'false');
      btn.title = 'Filter ' + label;
      btn.innerHTML = '<i class="bi bi-funnel" aria-hidden="true"></i>';
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        openIdx === i ? closePanel(true) : openPanel(i);
      });
      th.appendChild(btn);
      buttons[i] = btn;
    });

    // ---- Panel -----------------------------------------------------
    function buildPanel() {
      panel = document.createElement('div');
      panel.className = 'cs-filter-panel';
      panel.id = 'csFilterPanel' + id;
      panel.setAttribute('role', 'dialog');
      panel.hidden = true;
      panel.addEventListener('click', (e) => e.stopPropagation());
      panel.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') { e.stopPropagation(); closePanel(true); }
      });
      document.body.appendChild(panel);
    }

    function openPanel(i) {
      if (!panel) buildPanel();
      closePanel(false);
      openIdx = i;
      const cfg = columns[i] || {};
      const fieldId = 'csFilterField' + id;
      panel.setAttribute('aria-label', 'Filter ' + labels[i]);
      panel.innerHTML = '';

      const lbl = document.createElement('label');
      lbl.setAttribute('for', fieldId);
      lbl.textContent = 'Filter ' + labels[i];
      panel.appendChild(lbl);

      let field;
      if (cfg.type === 'select') {
        field = document.createElement('select');
        field.className = 'form-select form-select-sm';
        const all = document.createElement('option');
        all.value = '';
        all.textContent = 'All';
        field.appendChild(all);
        cfg.options.forEach((o) => {
          const op = document.createElement('option');
          op.value = o;
          op.textContent = o;
          field.appendChild(op);
        });
        field.addEventListener('change', () => setFilter(i, field.value));
      } else {
        field = document.createElement('input');
        field.type = 'search';
        field.className = 'form-control form-control-sm';
        field.placeholder = 'e.g. ' + (cfg.example || labels[i].toLowerCase());
        field.autocomplete = 'off';
        field.addEventListener('input', () => setFilter(i, field.value));
      }
      field.id = fieldId;
      field.value = filters[i] || '';
      panel.appendChild(field);

      const clear = document.createElement('button');
      clear.type = 'button';
      clear.className = 'btn btn-link btn-sm p-0 mt-2 text-decoration-none';
      clear.textContent = 'Clear this filter';
      clear.addEventListener('click', () => { setFilter(i, ''); field.value = ''; field.focus(); });
      panel.appendChild(clear);

      panel.hidden = false;
      buttons[i].setAttribute('aria-expanded', 'true');
      position(i);
      field.focus();
    }

    function position(i) {
      const r = buttons[i].getBoundingClientRect();
      const width = panel.offsetWidth || 230;
      let left = r.left + window.scrollX - 8;
      const maxLeft = window.scrollX + document.documentElement.clientWidth - width - 8;
      left = Math.max(window.scrollX + 8, Math.min(left, maxLeft));
      panel.style.left = left + 'px';
      panel.style.top = (r.bottom + window.scrollY + 6) + 'px';
    }

    function closePanel(returnFocus) {
      if (openIdx === null) return;
      const btn = buttons[openIdx];
      if (panel) panel.hidden = true;
      btn.setAttribute('aria-expanded', 'false');
      openIdx = null;
      if (returnFocus) btn.focus();
    }

    document.addEventListener('click', () => closePanel(false));
    window.addEventListener('resize', () => closePanel(false));
    // Scrolling the page or the horizontally scrollable table moves the header
    window.addEventListener('scroll', () => closePanel(false), true);

    // ---- State -----------------------------------------------------
    function setFilter(i, value) {
      value = String(value || '');
      if (value.trim() === '') delete filters[i]; else filters[i] = value;
      const active = i in filters;
      buttons[i].classList.toggle('is-active', active);
      buttons[i].title = active ? 'Filter ' + labels[i] + ' (active: ' + filters[i] + ')' : 'Filter ' + labels[i];
      changed();
    }

    function hasActive() { return Object.keys(filters).length > 0; }

    function clear() {
      Object.keys(filters).forEach((k) => { delete filters[k]; });
      Object.keys(buttons).forEach((k) => {
        buttons[k].classList.remove('is-active');
        buttons[k].title = 'Filter ' + labels[k];
      });
      closePanel(false);
      changed();
    }

    // cells: array (index = column) of the cell's text for one row
    function matches(cells) {
      return Object.keys(filters).every((k) => {
        const cfg = columns[k] || {};
        const cell = norm(cells[k]);
        const want = norm(filters[k]);
        if (cfg.type === 'select') {
          return cfg.match === 'exact' ? cell === want : cell.startsWith(want);
        }
        return cell.includes(want);
      });
    }

    // ---- DOM mode ---------------------------------------------------
    let observer = null;
    function applyDom() {
      if (!tbody) return;
      if (observer) observer.disconnect();
      Array.from(tbody.querySelectorAll('.cs-filter-empty')).forEach((n) => n.remove());

      const rows = Array.from(tbody.rows).filter((tr) => {
        const first = tr.cells[0];
        return !(first && first.colSpan > 1);   // skip "no records" message rows
      });
      let visible = 0;
      rows.forEach((tr) => {
        const cells = Array.from(tr.cells).map((c) => c.textContent);
        const ok = matches(cells);
        tr.hidden = !ok;
        if (ok) visible++;
      });

      if (rows.length > 0 && visible === 0) {
        const tr = document.createElement('tr');
        tr.className = 'cs-filter-empty';
        tr.innerHTML = '<td colspan="' + thead.rows[0].cells.length + '">No rows match the column filters.</td>';
        tbody.appendChild(tr);
      }
      table.dispatchEvent(new CustomEvent('csfilter', {
        detail: { visible: visible, total: rows.length, active: hasActive() }
      }));
      if (observer) observer.observe(tbody, { childList: true });
    }

    function changed() {
      if (manual) { if (opts.onChange) opts.onChange(); } else { applyDom(); }
    }

    if (!manual && tbody) {
      observer = new MutationObserver(applyDom);
      observer.observe(tbody, { childList: true });
      applyDom();
    }

    const api = { matches: matches, clear: clear, hasActive: hasActive, closePanel: closePanel };
    table._csFilters = api;
    return api;
  }

  window.CSFilters = { init: init };
})();
