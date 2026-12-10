/* ZMA demo account: search, ranking, data table, saved parameters and profile.
   Searches run on the server (api.php). The free countries and month come from the
   page (#demo-config), which reads them from the demo database. */
(function () {
  'use strict';

  var CONFIG = JSON.parse(document.getElementById('demo-config').textContent || '{}');
  var app = document.getElementById('app');
  var SAVED_KEY = 'zma-demo-saved-v3';
  // Everything that offers the full plan leads to the enquiry form.
  var PLAN_URL = '../index.html#contact';
  var LOCK_TAG = ' · Global Plan';
  var U = CONFIG.user || { name: 'Demo User', company: 'Demo Company', email: '', country: '' };
  function initials(n) { return String(n || 'D U').trim().split(/\s+/).slice(0, 2).map(function (w) { return w.charAt(0); }).join('').toUpperCase(); }

  var COUNTRIES = ['Argentina', 'Armenia', 'Bangladesh', 'Bolivia', 'Botswana', 'Burundi', 'Cameroon', 'Chile',
    'Colombia', 'Costa Rica', 'Directory United Kingdom', 'Dominican Republic', 'Ecuador', 'Ethiopia',
    'European Union', 'Ghana', 'India', 'Indonesia', 'Ivory Coast', 'Kazakhstan', 'Kenya', 'Lesotho', 'Malawi',
    'Malaysia', 'Mexico', 'Mongolia', 'Namibia', 'Nicaragua', 'Nigeria', 'Pakistan', 'Panama', 'Paraguay', 'Peru',
    'Philippines', 'Russia', 'Rwanda', 'Sao Tome and Principe', 'Saudi Arabia', 'Spain Dua', 'Spain Intra',
    'Sri Lanka', 'Tanzania', 'Turkey', 'Uganda', 'Ukraine', 'United Arab Emirates', 'United Kingdom',
    'United Kingdom Stat', 'United States', 'Uruguay', 'Uzbekistan', 'Venezuela', 'Vietnam'];
  var CRITERIA = {
    Imports: ['HS Code', 'Importer', 'Country of Origin', 'Supplier or Brand'],
    Exports: ['HS Code', 'Exporter', 'Country of Destination', 'Buyer']
  };
  // The platform's column names. Only the columns a country's data has are shown.
  function label(field, op) {
    var imp = op === 'Imports';
    return {
      date: 'Date', decl: imp ? 'Acceptance Number' : 'Declaration Number', customs: 'Customs',
      company_id: imp ? 'Importer ID' : 'Exporter ID', company: imp ? 'Importer' : 'Exporter',
      partner: imp ? 'Country of Origin' : 'Country of Destination', qty: 'Quantity', unit: 'Unit of Measure',
      hs: 'HS Code', hs_desc: 'HS Code Description', value: imp ? 'US $ CIF' : 'US $ FOB',
      product: 'Product Description', counterpart: imp ? 'Supplier or Brand' : 'Buyer', route: 'Transport Route',
      hs6: '6 Digit HS Code', hs6_desc: '6 Digits HS Code Description'
    }[field] || field;
  }

  // ---------------------------------------------------------------- helpers
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function money(n) {
    return '$' + Number(n).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function moneyShort(n) {
    if (n >= 1e9) return (n / 1e9).toFixed(n >= 1e10 ? 0 : 1).replace(/\.0$/, '') + 'B';
    if (n >= 1e6) return (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace(/\.0$/, '') + 'M';
    if (n >= 1e3) return Math.round(n / 1e3) + 'K';
    return String(Math.round(n));
  }
  function num(n) { return Number(n).toLocaleString('de-DE', { maximumFractionDigits: 3 }); }
  function dmy(v) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v || ''); return m ? m[3] + '/' + m[2] + '/' + m[1] : (v || ''); }
  function monthLabel(v) { if (!v) return ''; var p = v.split('-'); return p[1] + '/' + p[0]; }
  function ym(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); }
  function monthName(v) {
    if (!v) return '';
    var p = v.split('-');
    return new Date(+p[0], +p[1] - 1, 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
  }
  function demoMonth() { return CONFIG.month || ''; }
  // Each free country/operation covers its own month (US exports, for example, are December).
  function monthFor(country, op) { return (CONFIG.months || {})[country + '|' + op] || demoMonth(); }
  function formMonth() { var f = state.form; return f.country && f.operation ? monthFor(f.country, f.operation) : demoMonth(); }
  // "January 2026 (United States exports: December 2025)"
  function coverageText() {
    var main = demoMonth(), other = [];
    Object.keys(CONFIG.months || {}).forEach(function (k) {
      if (CONFIG.months[k] !== main) { var p = k.split('|'); other.push(p[0] + ' ' + p[1].toLowerCase() + ': ' + monthName(CONFIG.months[k])); }
    });
    return monthName(main) + (other.length ? ' (' + other.join('; ') + ')' : '');
  }
  function freeOps(country) { return (CONFIG.countries || {})[country] || []; }
  function isUnlocked(country, op) { var ops = freeOps(country); return ops.length > 0 && (!op || ops.indexOf(op) >= 0); }
  function freeList() {
    var c = Object.keys(CONFIG.countries || {});
    return c.length > 1 ? c.slice(0, -1).join(', ') + ' and ' + c[c.length - 1] : c[0] || 'no countries yet';
  }
  function store(get, value) {
    try {
      if (get) return JSON.parse(localStorage.getItem(SAVED_KEY) || 'null');
      localStorage.setItem(SAVED_KEY, JSON.stringify(value));
    } catch (e) { return null; }
  }
  function query(p, extra) {
    var q = ['country=' + encodeURIComponent(p.country), 'op=' + encodeURIComponent(p.operation),
      'criteria=' + encodeURIComponent(p.criteria || 'HS Code')];
    (p.chips || []).forEach(function (c) { q.push('chips[]=' + encodeURIComponent(c)); });
    Object.keys(extra || {}).forEach(function (k) { q.push(k + '=' + encodeURIComponent(extra[k])); });
    return q.join('&');
  }
  function api(action, p, extra) {
    return fetch('api.php?action=' + action + '&' + query(p, extra), { headers: { Accept: 'application/json' } })
      .then(function (r) { return r.json().catch(function () { return { ok: false, error: 'server' }; }); });
  }
  var ERRORS = {
    locked: 'That search is not part of the demo.',
    rate_limited: 'Too many searches in a short time. Please wait a minute and try again.',
    no_data: 'The demo data is being updated. Please try again shortly.',
    server: 'Something went wrong on our side. Please try again.'
  };

  var ICON = {
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
    chart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 20V4M4 20h16M8 16v-5M12 16V8M16 16v-3"/></svg>',
    table: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="4" width="18" height="16" rx="1.5"/><path d="M3 9h18M3 14h18M9 4v16"/></svg>',
    sheet: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" width="16" height="16"><rect x="5" y="3" width="14" height="18" rx="1.5"/><path d="M5 9h14M5 15h14M12 3v18"/></svg>',
    down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M7 18a4 4 0 0 1-.6-8A6 6 0 0 1 18 9a4 4 0 0 1 0 9M12 12v8m-3-3 3 3 3-3"/></svg>',
    dollar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="9"/><path d="M15 9c-.5-1-1.6-1.5-3-1.5-1.8 0-3 .9-3 2.2 0 3 6 1.6 6 4.6 0 1.3-1.3 2.2-3 2.2-1.5 0-2.7-.6-3.2-1.6M12 6v1.5M12 16.5V18"/></svg>',
    usd: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M16 7c-.7-1.2-2.1-2-4-2-2.4 0-4 1.2-4 3 0 4 8 2.2 8 6 0 1.8-1.7 3-4 3-2 0-3.5-.8-4.2-2.1M12 3v18"/></svg>',
    doc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6"/></svg>',
    building: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 21V8l8-5 8 5v13M4 21h16M9 21v-5h6v5M8 11h2m4 0h2"/></svg>',
    plane: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="m21 3-9.5 9.5M21 3l-6 18-3.5-8.5L3 9z"/></svg>',
    file: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M7 3h7l5 5v13H7zM14 3v5h5"/></svg>',
    find: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5M8 11l2 2 4-4"/></svg>',
    bookmark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" width="15" height="15"><path d="M6 3h12v18l-6-4-6 4z"/></svg>',
    x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    cal: '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M19 4h-1V2h-2v2H8V2H6v2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 16H5V10h14v10zm0-12H5V6h14v2zm-7 5h5v5h-5z"/></svg>',
    prev: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="m15 6-6 6 6 6"/></svg>',
    next: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="m9 6 6 6-6 6"/></svg>'
  };

  // ---------------------------------------------------------------- state
  function blankForm() { return { country: '', operation: '', start: '', end: '', criteria: '', chips: [] }; }
  var state = {
    form: blankForm(),
    result: null,         // { params, cards, ranking, fields, max_rows }
    loading: false,
    tab: 'ranking',
    sub: 'hs',
    chartType: 'horizontal',
    rankSort: { key: 'value', dir: -1 },
    data: { page: 0, size: 10, sort: 'date', dir: 'asc', col: '', q: '', rows: null, columns: [], total: 0, more: false, loading: false, error: '' },
    saved: { q: '', country: '', criteria: '', operation: '', page: 0, size: 10 },
    error: ''
  };

  // Saved Parameters start with one example per free country, using its most common HS code.
  function seedSaved() {
    var list = store(true);
    if (list) return list;
    var m = demoMonth();
    list = [];
    Object.keys(CONFIG.countries || {}).forEach(function (c) {
      var op = isUnlocked(c, 'Imports') ? 'Imports' : freeOps(c)[0];
      var hs = (CONFIG.examples || {})[c + '|' + op];
      m = monthFor(c, op);
      if (list.length < 4) list.push({ country: c, operation: op, start: m, end: m, criteria: 'HS Code', chips: hs ? [hs] : [], date: new Date().toISOString() });
    });
    store(false, list);
    return list;
  }

  // ---------------------------------------------------------------- modal + toast
  function modal(title, bodyHtml, actions, locked) {
    var back = document.createElement('div');
    back.className = 'modal-back';
    back.innerHTML = '<div class="modal" role="dialog" aria-modal="true" aria-label="' + esc(title) + '">' +
      '<div class="modal-head"><h3>' + esc(title) + '</h3>' + (locked ? '' : '<button type="button" aria-label="Close" data-close>&times;</button>') + '</div>' +
      '<div class="modal-body">' + bodyHtml + '</div>' +
      '<div class="modal-foot">' + (actions || '<button class="btn" type="button" data-close>Close</button>') + '</div></div>';
    function close() { back.remove(); document.removeEventListener('keydown', onKey); }
    function onKey(e) { if (e.key === 'Escape' && !locked) close(); }
    back.addEventListener('click', function (e) { if (!locked && (e.target === back || e.target.closest('[data-close]'))) close(); });
    document.addEventListener('keydown', onKey);
    document.body.appendChild(back);
    var first = back.querySelector('.modal-foot .btn');
    if (first) first.focus();
  }
  var PLAN_BUTTONS = '<button class="btn" type="button" data-close>Not now</button><a class="btn btn-primary" href="' + PLAN_URL + '">See the Global Plan</a>';
  function paywall(what) {
    modal('Available on the Global Plan',
      '<p>' + esc(what) + ' is part of the full ZMA account.</p>' +
      '<p>The demo lets you search one month of data for a few countries. With the Global Plan you search every country and month, and download the results.</p>',
      PLAN_BUTTONS);
  }
  function lockedMessage(what) {
    modal('Available on the Global Plan',
      '<p><b>' + esc(what) + '</b> isn\'t included in the demo.</p>' +
      '<p>The demo includes ' + esc(coverageText()) + ' for ' + esc(freeList()) + '. The Global Plan covers all ' +
      COUNTRIES.length + ' countries, imports and exports, and every month available.</p>', PLAN_BUTTONS);
  }
  // The demo session (15 minutes from sign-up) is over: nothing more can be searched.
  var ended = false;
  function endSession() {
    if (ended) return;
    ended = true;
    closePicker();
    modal('Your demo session has ended',
      '<p>Thanks for trying ZMA. To keep searching every country and month, and to download results, get the Global Plan.</p>',
      '<a class="btn" href="./">Start again</a><a class="btn btn-primary" href="' + PLAN_URL + '">Get the Global Plan</a>', true);
  }
  if (CONFIG.seconds_left > 0) setTimeout(endSession, CONFIG.seconds_left * 1000);
  var toastTimer;
  function toast(msg) {
    var t = document.querySelector('.toast');
    if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.hidden = true; }, 2600);
  }

  // ---------------------------------------------------------------- search form
  function options(list, selected, placeholder) {
    return '<option value="">' + esc(placeholder || 'Select...') + '</option>' + list.map(function (v) {
      return '<option' + (v === selected ? ' selected' : '') + '>' + esc(v) + '</option>';
    }).join('');
  }
  function countryOptions(selected) {
    var free = COUNTRIES.filter(function (c) { return isUnlocked(c); });
    // A free country that isn't in the platform's list still gets offered.
    Object.keys(CONFIG.countries || {}).forEach(function (c) { if (free.indexOf(c) < 0) free.push(c); });
    var locked = COUNTRIES.filter(function (c) { return !isUnlocked(c); });
    function opt(c, isLocked) {
      return '<option value="' + esc(c) + '"' + (c === selected ? ' selected' : '') + '>' + esc(c) + (isLocked ? LOCK_TAG : '') + '</option>';
    }
    return '<option value="">Select...</option>' +
      (free.length ? '<optgroup label="Free in the demo">' + free.map(function (c) { return opt(c, false); }).join('') + '</optgroup>' : '') +
      '<optgroup label="Global Plan only">' + locked.map(function (c) { return opt(c, true); }).join('') + '</optgroup>';
  }
  function operationOptions(country, selected) {
    return '<option value="">Select...</option>' + ['Imports', 'Exports'].map(function (op) {
      var isLocked = country && !isUnlocked(country, op);
      return '<option value="' + op + '"' + (op === selected ? ' selected' : '') + '>' + op + (isLocked ? LOCK_TAG : '') + '</option>';
    }).join('');
  }
  function placeholderFor(crit) {
    if (crit === 'HS Code' || !crit) return 'Search by Keyword or HS Code';
    return 'Search by ' + crit.toLowerCase();
  }

  function formHtml() {
    var f = state.form;
    var crits = f.operation ? CRITERIA[f.operation] : [];
    var hasAny = f.country || f.chips.length || state.result;
    var m = demoMonth();
    return '<form class="card search" id="search-form" autocomplete="off" novalidate>' +
      '<div class="grid4">' +
        '<div class="field"><label for="f-country">Country</label><select class="control" id="f-country">' + countryOptions(f.country) + '</select></div>' +
        '<div class="field"><label for="f-op">Operation</label><select class="control" id="f-op"' + (f.country ? '' : ' disabled') + '>' + operationOptions(f.country, f.operation) + '</select></div>' +
        monthField('start', 'Start', f.start) +
        monthField('end', 'End', f.end) +
      '</div>' +
      (m ? '<p class="demo-note">The demo covers ' + esc(coverageText()) + ' for ' + esc(freeList()) + '. Other countries and months are on the <a href="' + PLAN_URL + '">Global Plan</a>.</p>' :
        '<p class="demo-note">The demo data is being updated. Please check back shortly.</p>') +
      '<div class="row2">' +
        '<div class="field"><label for="f-crit">Criteria</label><select class="control" id="f-crit"' + (f.operation ? '' : ' disabled') + '>' + options(crits, f.criteria) + '</select></div>' +
        '<div class="field kw"><label for="f-kw">&nbsp;</label><span class="kw-box"><input class="control" id="f-kw" placeholder="' + esc(placeholderFor(f.criteria)) + '" value="' + esc(f.chips[0] || '') + '"><button type="button" id="kw-add" aria-label="Add">' + ICON.search + '</button></span></div>' +
      '</div>' +
      (state.error ? '<p class="err" role="alert">' + esc(state.error) + '</p>' : '') +
      '<div class="actions">' +
        (hasAny ? '<button class="btn" type="button" id="save-params">' + ICON.bookmark + 'Save Parameters</button><button class="btn" type="button" id="clean">' + ICON.x + 'Clean Result</button>' : '') +
        '<button class="btn btn-primary" type="submit"' + (state.loading ? ' disabled' : '') + '>' + (state.loading ? 'Searching…' : 'Search') + '</button>' +
      '</div>' +
    '</form>';
  }

  // ---------------------------------------------------------------- month picker (MM/YYYY + calendar, like the platform)
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function monthField(which, text, value) {
    return '<div class="field"><label for="f-' + which + '">' + text + '</label><div class="mp">' +
      '<input class="control" id="f-' + which + '" value="' + esc(monthLabel(value)) + '" placeholder="MM/YYYY" readonly data-mp="' + which + '">' +
      '<button type="button" class="mp-btn" data-mp="' + which + '" aria-label="Choose date">' + ICON.cal + '</button></div></div>';
  }
  var picker = null;
  function closePicker() { if (picker) { picker.el.remove(); picker = null; } }
  function openPicker(which, anchor) {
    var shown = picker && picker.which === which;
    closePicker();
    if (shown) return;
    var start = state.form[which] || formMonth() || ym(new Date());
    picker = { which: which, year: +start.split('-')[0], el: document.createElement('div') };
    picker.el.className = 'mp-pop';
    picker.el.setAttribute('role', 'dialog');
    picker.el.setAttribute('aria-label', 'Choose a month');
    anchor.appendChild(picker.el);
    drawPicker();
  }
  function drawPicker() {
    var y = picker.year, chosen = state.form[picker.which], free = formMonth();
    picker.el.innerHTML = '<div class="mp-head"><button type="button" data-mpy="-1" aria-label="Previous year">' + ICON.prev + '</button><b>' + y +
      '</b><button type="button" data-mpy="1" aria-label="Next year">' + ICON.next + '</button></div><div class="mp-grid">' +
      MONTHS.map(function (name, i) {
        var v = y + '-' + String(i + 1).padStart(2, '0');
        var cls = (v === chosen ? ' on' : '') + (v === free ? ' free' : ' locked');
        return '<button type="button" class="mp-m' + cls + '" data-mpm="' + v + '"' + (v === free ? '' : ' title="Global Plan"') + '>' + name + '</button>';
      }).join('') + '</div>' + (free ? '<p class="mp-note">Demo: ' + esc(monthName(free)) + ' only</p>' : '');
  }
  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-mp]');
    if (t) { e.preventDefault(); openPicker(t.getAttribute('data-mp'), t.closest('.mp')); return; }
    if (!picker) return;
    if ((t = e.target.closest('[data-mpy]'))) { picker.year += +t.getAttribute('data-mpy'); drawPicker(); return; }
    if ((t = e.target.closest('[data-mpm]'))) {
      var v = t.getAttribute('data-mpm');
      if (v !== formMonth()) { closePicker(); lockedMessage(monthName(v)); return; }
      state.form[picker.which] = v;
      var input = document.getElementById('f-' + picker.which);
      if (input) input.value = monthLabel(v);
      closePicker();
      return;
    }
    if (!e.target.closest('.mp-pop')) closePicker();
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closePicker(); });

  function bindForm() {
    var f = state.form;
    var form = document.getElementById('search-form');
    document.getElementById('f-country').addEventListener('change', function (e) {
      var picked = e.target.value;
      if (picked && !isUnlocked(picked)) { e.target.value = f.country; lockedMessage(picked); return; }
      f.country = picked;
      if (f.country) {
        // Imports first, like the platform.
        if (!f.operation || !isUnlocked(f.country, f.operation)) f.operation = isUnlocked(f.country, 'Imports') ? 'Imports' : freeOps(f.country)[0];
        f.start = f.end = monthFor(f.country, f.operation);
        if (!f.criteria || CRITERIA[f.operation].indexOf(f.criteria) < 0) f.criteria = 'HS Code';
      }
      state.error = '';
      renderSearch();
    });
    document.getElementById('f-op').addEventListener('change', function (e) {
      if (e.target.value && !isUnlocked(f.country, e.target.value)) {
        var op = e.target.value;
        e.target.value = f.operation;
        lockedMessage(f.country + ' ' + op.toLowerCase());
        return;
      }
      f.operation = e.target.value;
      if (f.operation) f.start = f.end = monthFor(f.country, f.operation);   // months always follow the choice
      if (CRITERIA[f.operation] && CRITERIA[f.operation].indexOf(f.criteria) < 0) { f.criteria = 'HS Code'; f.chips = []; }
      renderSearch();
    });
    document.getElementById('f-crit').addEventListener('change', function (e) { f.criteria = e.target.value; f.chips = []; renderSearch(); });
    var kw = document.getElementById('f-kw');
    // The keyword box holds one search term. Enter or the magnifier runs the search.
    function addChip() {
      var v = kw.value.trim();
      f.chips = v ? [v] : [];
      if (v && !f.criteria) f.criteria = 'HS Code';
      return !!v;
    }
    kw.addEventListener('input', addChip);
    kw.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); addChip(); runSearch(); }
    });
    document.getElementById('kw-add').addEventListener('click', function () { addChip(); runSearch(); });
    var save = document.getElementById('save-params');
    if (save) save.addEventListener('click', function () {
      addChip();
      if (!f.country || !f.operation) { state.error = 'Choose a country and operation before saving.'; renderSearch(); return; }
      var list = seedSaved();
      list.unshift({ country: f.country, operation: f.operation, start: f.start, end: f.end, criteria: f.criteria || 'HS Code', chips: f.chips.slice(), date: new Date().toISOString() });
      store(false, list.slice(0, 50));
      toast('Parameters saved. Find them under Saved Parameters.');
      renderSearch();
    });
    var clean = document.getElementById('clean');
    if (clean) clean.addEventListener('click', function () {
      state.form = blankForm();
      state.result = null;
      state.error = '';
      renderSearch();
    });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      addChip();
      runSearch();
    });
  }

  function runSearch() {
    var f = state.form;
    state.error = '';
    if (f.country && f.operation && !isUnlocked(f.country, f.operation)) { lockedMessage(f.country + ' ' + f.operation.toLowerCase()); return; }
    if (!f.country) state.error = 'Choose a country.';
    else if (!f.operation) state.error = 'Choose Imports or Exports.';
    if (state.error) { state.result = null; renderSearch(); return; }
    f.start = f.end = monthFor(f.country, f.operation);
    var params = JSON.parse(JSON.stringify(f));
    state.loading = true;
    renderSearch();
    api('search', params).then(function (res) {
      state.loading = false;
      if (!res.ok) {
        if (res.error === 'expired' || res.error === 'no_access') { state.loading = false; renderSearch(); endSession(); return; }
        if (res.error === 'locked') lockedMessage(f.country + ' ' + f.operation.toLowerCase());
        state.error = ERRORS[res.error] || ERRORS.server;
        state.result = null;
        renderSearch();
        return;
      }
      res.params = params;
      state.result = res;
      if (!res.ranking[state.sub]) state.sub = Object.keys(res.ranking)[0] || 'hs';
      state.rankSort = { key: 'value', dir: -1 };
      state.data = { page: 0, size: state.data.size, sort: 'date', dir: 'asc', col: '', q: '', rows: null, columns: [], total: 0, more: false, loading: false, error: '' };
      renderSearch();
      if (state.tab === 'data') loadData();
    }).catch(function () {
      state.loading = false;
      state.error = 'We could not reach the server. Please check your connection and try again.';
      renderSearch();
    });
  }

  // ---------------------------------------------------------------- results
  function statsHtml(r) {
    function card(lbl, icon, val) {
      return '<div class="card stat"><div class="stat-top">' + lbl + icon + '</div><div class="stat-val" title="' + esc(val) + '">' + esc(val) + '</div></div>';
    }
    var na = 'N/A';
    var imp = r && r.params.operation === 'Imports';
    var has = function (f) { return r && r.fields.indexOf(f) >= 0; };
    return '<div class="stats">' +
      card('CIF', ICON.dollar, r && imp && has('value') ? money(r.cards.value) : na) +
      card('FOB', ICON.usd, r && !imp && has('value') ? money(r.cards.value) : na) +
      card('Declarations', ICON.doc, has('decl') ? num(r.cards.declarations) : na) +
      card('Companies', ICON.building, r ? num(r.cards.companies) : na) +
      card('Destinations', ICON.plane, has('partner') ? num(r.cards.destinations) : na) +
      card('Total Records', ICON.file, r ? num(r.cards.total) : na) +
    '</div>';
  }

  function resultsHtml() {
    var r = state.result;
    var head = '<div class="results-head"><div class="tabs" role="tablist">' +
      '<button class="tab" role="tab" type="button" data-tab="ranking" aria-selected="' + (state.tab === 'ranking') + '">' + ICON.chart + 'Ranking</button>' +
      '<button class="tab" role="tab" type="button" data-tab="data" aria-selected="' + (state.tab === 'data') + '">' + ICON.table + 'Data</button>' +
      '</div><button class="btn btn-green" type="button" id="download-all" disabled title="Not available in the demo">' + ICON.sheet + 'Download Data Results</button></div>';
    var body;
    if (state.loading) body = statsHtml(null) + '<div class="spinner" aria-label="Searching"></div>';
    else if (!r) body = statsHtml(null) + '<div class="empty">' + ICON.find + 'Perform a search to obtain results</div>';
    else if (!r.cards.total) body = statsHtml(r) + '<div class="empty">' + ICON.find + 'No records match this search. Try another HS code or name.</div>';
    else body = statsHtml(r) + (state.tab === 'ranking' ? rankingHtml(r) : dataHtml(r));
    return head + body;
  }

  var SUBS = [['hs', 'HS Code'], ['company', 'Companies'], ['partner', 'Country'], ['customs', 'Customs']];

  function rankingHtml(r) {
    var sub = state.sub;
    var op = r.params.operation;
    var byCount = r.rank_by === 'count';
    var fmt = byCount ? num : money;
    var valLabel = byCount ? 'Records' : label('value', op);
    var names = { hs: 'HS Code', company: label('company', op), partner: label('partner', op), customs: 'Customs' };
    var rk = r.ranking[sub];
    var rows = rk.rows;
    var top = rows.slice(0, 10).map(function (x) { return { label: x.label, value: x.value }; });
    if (rk.others > 0) top.push({ label: 'Others', value: rk.others });

    var sk = state.rankSort;
    var sorted = rows.slice().sort(function (a, b) {
      var x = a[sk.key], y = b[sk.key];
      return (typeof x === 'number' ? x - y : String(x).localeCompare(String(y))) * sk.dir;
    });
    function th(k, text, cls) {
      var arrow = sk.key === k ? (sk.dir > 0 ? ' &#9650;' : ' &#9660;') : '';
      return '<th' + (cls ? ' class="' + cls + '"' : '') + '><button type="button" data-rsort="' + k + '">' + esc(text) + arrow + '</button></th>';
    }
    var table = '<table><thead><tr>' + th('label', names[sub]) + (sub === 'hs' ? th('desc', 'HS Code Description') : '') + th('value', valLabel, 'num') + '</tr></thead><tbody>' +
      sorted.map(function (x) {
        return '<tr><td title="' + esc(x.label) + '">' + esc(x.label) + '</td>' + (sub === 'hs' ? '<td title="' + esc(x.desc) + '">' + esc(x.desc) + '</td>' : '') + '<td class="num">' + fmt(x.value) + '</td></tr>';
      }).join('') + '</tbody></table>';
    var count = rk.count + ' ' + (rk.count === 1 ? 'result' : 'results') + (rk.count > rows.length ? ', top ' + rows.length + ' shown' : '');

    return '<div class="subtabs" role="tablist">' + SUBS.filter(function (s) { return r.ranking[s[0]]; }).map(function (s) {
        return '<button class="subtab" role="tab" type="button" data-sub="' + s[0] + '" aria-selected="' + (sub === s[0]) + '">' + s[1] + '</button>';
      }).join('') + '</div>' +
      '<div class="rank">' +
        '<div class="card"><div class="panel-head"><h3>' + esc(SUBS.filter(function (s) { return s[0] === sub; })[0][1]) + '</h3><div class="head-tools">' +
          '<select id="chart-type" aria-label="Chart type">' + [['horizontal', 'Horizontal'], ['vertical', 'Vertical'], ['pie', 'Pie']].map(function (o) {
            return '<option value="' + o[0] + '"' + (state.chartType === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select>' +
          '<button class="icon-btn" type="button" id="chart-dl" disabled title="Not available in the demo">' + ICON.down + '</button></div></div>' +
          '<div class="chart" id="chart">' + chartSvg(top, names[sub].toUpperCase(), valLabel, fmt) + '</div></div>' +
        '<div class="card"><div class="panel-head"><h3>' + esc(count) + '</h3><button class="icon-btn" type="button" id="table-dl" disabled title="Not available in the demo">' + ICON.down + '</button></div>' +
          '<div class="tbl-wrap">' + table + '</div></div>' +
      '</div>';
  }

  var PIE = ['#4f4be1', '#6f6cf0', '#8e8cf4', '#aeacf8', '#3a36b5', '#2b2890', '#5b8def', '#83aef4', '#b0cdf8', '#c9c8fb', '#d3d3df'];
  function trunc(s, n) { s = String(s); return s.length > n ? s.slice(0, n - 1) + '…' : s; }

  function chartSvg(items, axisTitle, valLabel, fmt) {
    fmt = fmt || money;
    var short = fmt === money ? moneyShort : function (v) { return v >= 1000 ? moneyShort(v) : String(Math.round(v)); };
    var max = Math.max.apply(null, items.map(function (i) { return i.value; })) || 1;
    var nice = niceMax(max);
    var type = state.chartType;
    var out = '';
    if (type === 'pie') {
      var total = items.reduce(function (s, i) { return s + i.value; }, 0) || 1;
      var cx = 150, cy = 150, rad = 120, ang = -Math.PI / 2;
      var slices = items.map(function (it, idx) {
        var a = it.value / total * Math.PI * 2;
        var x1 = cx + rad * Math.cos(ang), y1 = cy + rad * Math.sin(ang);
        ang += a;
        var x2 = cx + rad * Math.cos(ang), y2 = cy + rad * Math.sin(ang);
        var large = a > Math.PI ? 1 : 0;
        var d = items.length === 1 ? 'M' + cx + ' ' + (cy - rad) + 'a' + rad + ' ' + rad + ' 0 1 1 -0.01 0z'
          : 'M' + cx + ' ' + cy + 'L' + x1.toFixed(1) + ' ' + y1.toFixed(1) + 'A' + rad + ' ' + rad + ' 0 ' + large + ' 1 ' + x2.toFixed(1) + ' ' + y2.toFixed(1) + 'Z';
        return '<path d="' + d + '" fill="' + PIE[idx % PIE.length] + '" stroke="#fff" stroke-width="1.5"><title>' + esc(it.label) + ': ' + esc(fmt(it.value)) + ' (' + (it.value / total * 100).toFixed(1) + '%)</title></path>';
      }).join('');
      var legend = items.map(function (it, idx) {
        return '<g transform="translate(320,' + (24 + idx * 24) + ')"><rect width="12" height="12" rx="2" fill="' + PIE[idx % PIE.length] + '"/><text x="18" y="10" font-size="11" fill="#3b4152">' + esc(trunc(it.label, 30)) + ' · ' + (it.value / total * 100).toFixed(1) + '%</text></g>';
      }).join('');
      return '<svg viewBox="0 0 600 300" role="img" aria-label="' + esc(axisTitle) + ' share">' + slices + legend + '</svg>';
    }
    if (type === 'vertical') {
      var W = 600, H = 340, L = 56, B = 110, T = 20, bw = (W - L - 20) / items.length;
      out += grid(nice, function (v) { var y = T + (H - T - B) * (1 - v / nice); return '<line x1="' + L + '" x2="' + (W - 10) + '" y1="' + y + '" y2="' + y + '" stroke="#e8e8f0"/><text x="' + (L - 6) + '" y="' + (y + 4) + '" font-size="10" text-anchor="end" fill="#6b7180">' + short(v) + '</text>'; });
      items.forEach(function (it, i) {
        var h = (H - T - B) * it.value / nice, x = L + i * bw + bw * 0.18, y = H - B - h;
        out += '<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + (bw * 0.64).toFixed(1) + '" height="' + Math.max(1, h).toFixed(1) + '" fill="#4f4be1" rx="2"><title>' + esc(it.label) + ': ' + esc(fmt(it.value)) + '</title></rect>';
        out += '<text transform="translate(' + (x + bw * 0.32).toFixed(1) + ',' + (H - B + 12) + ') rotate(-40)" font-size="10" text-anchor="end" fill="#3b4152">' + esc(trunc(it.label, 22)) + '</text>';
      });
      return '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(axisTitle) + ' by value">' + out + '</svg><div class="legend"><i></i>' + esc(valLabel) + '</div>';
    }
    var rowH = 26, Lh = 190, Wd = 600, top = 26, Hh = top + items.length * rowH + 30;
    out += '<text x="' + (Lh - 6) + '" y="14" font-size="10" text-anchor="end" fill="#3b4152">' + esc(axisTitle) + '</text>';
    out += grid(nice, function (v) { var x = Lh + (Wd - Lh - 24) * v / nice; return '<line x1="' + x + '" x2="' + x + '" y1="' + top + '" y2="' + (Hh - 26) + '" stroke="#e8e8f0"/><text x="' + x + '" y="' + (Hh - 10) + '" font-size="10" text-anchor="middle" fill="#6b7180">' + short(v) + '</text>'; });
    items.forEach(function (it, i) {
      var y = top + i * rowH, w = (Wd - Lh - 24) * it.value / nice;
      out += '<text x="' + (Lh - 6) + '" y="' + (y + rowH / 2 + 4) + '" font-size="10.5" text-anchor="end" fill="#3b4152">' + esc(trunc(it.label, 30)) + '</text>';
      out += '<rect x="' + Lh + '" y="' + (y + 5) + '" width="' + Math.max(1, w).toFixed(1) + '" height="' + (rowH - 10) + '" fill="#4f4be1" rx="2"><title>' + esc(it.label) + ': ' + esc(fmt(it.value)) + '</title></rect>';
    });
    return '<svg viewBox="0 0 ' + Wd + ' ' + Hh + '" role="img" aria-label="' + esc(axisTitle) + ' by value">' + out + '</svg><div class="legend"><i></i>' + esc(valLabel) + '</div>';
  }
  function niceMax(v) {
    var p = Math.pow(10, Math.floor(Math.log10(v)));
    var m = v / p;
    return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p;
  }
  function grid(max, fn) { var s = ''; for (var i = 0; i <= 4; i++) s += fn(max * i / 4, i); return s; }

  // ---------------------------------------------------------------- data tab (rows come from the server a page at a time)
  function loadData() {
    var r = state.result, d = state.data;
    if (!r) return;
    d.loading = true;
    d.error = '';
    renderResults(false, true);
    api('data', r.params, { page: d.page, size: d.size, sort: d.sort, dir: d.dir, col: d.col, q: d.q }).then(function (res) {
      d.loading = false;
      if (!res.ok) {
        if (res.error === 'expired' || res.error === 'no_access') { endSession(); return; }
        d.error = ERRORS[res.error] || ERRORS.server; renderResults(); return;
      }
      d.rows = res.rows; d.columns = res.columns; d.total = res.total; d.more = res.more; d.page = res.page;
      renderResults(false, true);
    }).catch(function () { d.loading = false; d.error = 'We could not reach the server.'; renderResults(); });
  }

  function dataHtml(r) {
    var d = state.data, op = r.params.operation;
    var cols = d.columns.length ? d.columns : r.fields;
    if (d.rows === null && !d.loading && !d.error) { setTimeout(loadData, 0); }
    var head = cols.map(function (c) {
      var arrow = d.sort === c ? (d.dir === 'asc' ? ' &#9650;' : ' &#9660;') : '';
      var numeric = c === 'qty' || c === 'value';
      return '<th' + (numeric ? ' class="num"' : '') + '><button type="button" data-dsort="' + c + '">' + esc(label(c, op)) + arrow + '</button></th>';
    }).join('');
    var body;
    if (d.loading || d.rows === null) body = '<tr><td colspan="' + cols.length + '"><div class="spinner" aria-label="Loading"></div></td></tr>';
    else if (d.error) body = '<tr><td colspan="' + cols.length + '" class="empty">' + esc(d.error) + '</td></tr>';
    else body = d.rows.map(function (row) {
      return '<tr>' + row.map(function (v, i) {
        var c = cols[i];
        if (c === 'value') v = money(v || 0);
        else if (c === 'qty') v = num(v || 0);
        else if (c === 'date') v = dmy(v);
        var numeric = c === 'qty' || c === 'value';
        return '<td' + (numeric ? ' class="num"' : '') + ' title="' + esc(v) + '">' + esc(v) + '</td>';
      }).join('') + '</tr>';
    }).join('') || '<tr><td colspan="' + cols.length + '" class="empty">No rows match this filter.</td></tr>';
    var pages = Math.max(1, Math.ceil(d.total / d.size));
    var from = d.page * d.size;
    var shown = d.rows ? d.rows.length : 0;
    return '<div class="card data">' +
      '<div class="data-tools"><select id="d-col" aria-label="Filter column"><option value="">Filters: all columns</option>' +
        cols.filter(function (c) { return c !== 'qty' && c !== 'value'; }).map(function (c) {
          return '<option value="' + c + '"' + (d.col === c ? ' selected' : '') + '>' + esc(label(c, op)) + '</option>'; }).join('') +
      '</select><input class="control" id="d-q" placeholder="Select a filter column, then search..." value="' + esc(d.q) + '"></div>' +
      '<div class="tbl-wrap"><table><thead><tr>' + head + '</tr></thead><tbody>' + body + '</tbody></table></div>' +
      '<div class="pager">' +
        (d.more ? '<span class="pager-note">The demo shows the first ' + num(r.max_rows) + ' rows of ' + num(r.cards.total) + '. <a href="' + PLAN_URL + '">See them all</a></span>' : '') +
        'Rows per page <select id="d-size">' + [10, 20, 50, 100].map(function (n) {
          return '<option' + (n === d.size ? ' selected' : '') + '>' + n + '</option>'; }).join('') + '</select>' +
        '<span>' + (shown ? (from + 1) + '-' + (from + shown) : 0) + ' of ' + num(d.total) + '</span>' +
        '<span><button type="button" data-page="first" aria-label="First page"' + (d.page ? '' : ' disabled') + '>&laquo;</button>' +
        '<button type="button" data-page="prev" aria-label="Previous page"' + (d.page ? '' : ' disabled') + '>&lsaquo;</button>' +
        '<button type="button" data-page="next" aria-label="Next page"' + (d.page < pages - 1 ? '' : ' disabled') + '>&rsaquo;</button>' +
        '<button type="button" data-page="last" aria-label="Last page"' + (d.page < pages - 1 ? '' : ' disabled') + '>&raquo;</button></span>' +
      '</div></div>';
  }

  function bindResults() {
    var box = document.getElementById('results');
    box.addEventListener('click', function (e) {
      var t;
      if ((t = e.target.closest('[data-tab]'))) { state.tab = t.getAttribute('data-tab'); renderResults(); return; }
      if ((t = e.target.closest('[data-sub]'))) { state.sub = t.getAttribute('data-sub'); state.rankSort = { key: 'value', dir: -1 }; renderResults(); return; }
      if ((t = e.target.closest('[data-rsort]'))) {
        var k = t.getAttribute('data-rsort');
        state.rankSort = state.rankSort.key === k ? { key: k, dir: -state.rankSort.dir } : { key: k, dir: k === 'value' ? -1 : 1 };
        renderResults(); return;
      }
      var d = state.data;
      if ((t = e.target.closest('[data-dsort]'))) {
        var dk = t.getAttribute('data-dsort');
        if (d.sort === dk) d.dir = d.dir === 'asc' ? 'desc' : 'asc'; else { d.sort = dk; d.dir = 'asc'; }
        d.page = 0; loadData(); return;
      }
      if ((t = e.target.closest('[data-page]'))) {
        var p = t.getAttribute('data-page');
        var last = Math.max(0, Math.ceil(d.total / d.size) - 1);
        d.page = p === 'first' ? 0 : p === 'prev' ? Math.max(0, d.page - 1) : p === 'next' ? Math.min(last, d.page + 1) : last;
        loadData(); return;
      }
    });
    box.addEventListener('change', function (e) {
      var d = state.data;
      if (e.target.id === 'chart-type') { state.chartType = e.target.value; renderResults(); }
      else if (e.target.id === 'd-size') { d.size = +e.target.value; d.page = 0; loadData(); }
      else if (e.target.id === 'd-col') { d.col = e.target.value; d.page = 0; if (d.q) loadData(); }
    });
    var timer;
    box.addEventListener('input', function (e) {
      if (e.target.id !== 'd-q') return;
      clearTimeout(timer);
      var v = e.target.value;
      timer = setTimeout(function () { state.data.q = v.trim(); state.data.page = 0; loadData(); }, 450);
    });
  }
  function downloadChart() {
    var svg = document.querySelector('#chart svg');
    if (!svg) return;
    var clone = svg.cloneNode(true);
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.setAttribute('style', 'background:#fff;font-family:Roboto,Arial,sans-serif');
    var blob = new Blob([clone.outerHTML], { type: 'image/svg+xml' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'zma-demo-' + state.sub + '-chart.svg';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  // ---------------------------------------------------------------- views
  function renderSearch() {
    closePicker();
    app.innerHTML = formHtml() + '<section id="results"></section>';
    bindForm();
    renderResults(true);
  }
  // keepFocus: after a data reload, put the cursor back in the filter box.
  function renderResults(fresh, keepFocus) {
    var box = document.getElementById('results');
    if (!box) return;
    var hadFocus = keepFocus && document.activeElement && document.activeElement.id === 'd-q';
    box.innerHTML = resultsHtml();
    if (fresh) bindResults();
    var q = document.getElementById('d-q');
    if (q && (hadFocus || (keepFocus && state.data.q))) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
  }

  function renderSaved() {
    var list = seedSaved();
    var s = state.saved;
    var rows = list.map(function (x, i) { x._i = i; return x; }).filter(function (x) {
      if (s.country && x.country !== s.country) return false;
      if (s.criteria && x.criteria !== s.criteria) return false;
      if (s.operation && x.operation !== s.operation) return false;
      if (s.q && x.chips.join(' ').toLowerCase().indexOf(s.q.toLowerCase()) < 0) return false;
      return true;
    });
    var pages = Math.max(1, Math.ceil(rows.length / s.size));
    if (s.page >= pages) s.page = pages - 1;
    var from = s.page * s.size, slice = rows.slice(from, from + s.size);
    var countries = list.map(function (x) { return x.country; }).filter(function (v, i, a) { return a.indexOf(v) === i; }).sort();
    var crits = list.map(function (x) { return x.criteria; }).filter(function (v, i, a) { return a.indexOf(v) === i; });
    app.innerHTML = '<div class="card box">' +
      '<div class="page-title"><h1>Saved Parameters</h1><button class="btn" type="button" id="s-export" disabled title="Not available in the demo">' + ICON.down.replace('<svg', '<svg width="16" height="16"') + 'Export</button></div>' +
      '<div class="filters">' +
        '<input class="control grow" id="s-q" placeholder="Search by parameters" value="' + esc(s.q) + '">' +
        '<select class="control" id="s-country">' + options(countries, s.country, 'Filter by country') + '</select>' +
        '<select class="control" id="s-crit">' + options(crits, s.criteria, 'Filter by criteria') + '</select>' +
        '<select class="control" id="s-op">' + options(['Imports', 'Exports'], s.operation, 'Operation type') + '</select>' +
      '</div>' +
      '<div class="tbl-wrap"><table><thead><tr><th>Sl. No.</th><th>Country</th><th>Search Parameters</th><th>Date</th><th>Criteria</th><th>Operation</th><th></th></tr></thead><tbody>' +
      (slice.map(function (x, i) {
        return '<tr><td>' + (from + i + 1) + '</td><td>' + esc(x.country) + '</td><td>' + esc(x.chips.join(', ') || '(all)') + '</td><td>' +
          esc(new Date(x.date).toLocaleDateString('en-US')) + '</td><td>' + esc(x.criteria) + '</td><td>' + esc(x.operation === 'Imports' ? 'Import' : 'Export') +
          '</td><td><div class="row-actions"><button class="btn" type="button" data-repeat="' + x._i + '">Repeat</button><button class="btn" type="button" data-view="' + x._i + '">View</button><button class="btn" type="button" data-del="' + x._i + '" aria-label="Delete">' + ICON.x + '</button></div></td></tr>';
      }).join('') || '<tr><td colspan="7" class="empty">No saved parameters yet. Run a search and press Save Parameters.</td></tr>') +
      '</tbody></table></div>' +
      '<div class="pager">Rows per page <select id="s-size">' + [10, 15, 20, 25, 30].map(function (n) {
        return '<option' + (n === s.size ? ' selected' : '') + '>' + n + '</option>'; }).join('') + '</select>' +
        '<span>' + (rows.length ? (from + 1) + '-' + Math.min(from + s.size, rows.length) : 0) + ' of ' + rows.length + '</span>' +
        '<span><button type="button" data-spage="prev"' + (s.page ? '' : ' disabled') + ' aria-label="Previous page">&lsaquo;</button><button type="button" data-spage="next"' + (s.page < pages - 1 ? '' : ' disabled') + ' aria-label="Next page">&rsaquo;</button></span>' +
      '</div></div>';

    var qTimer;
    app.querySelector('#s-q').addEventListener('input', function (e) {
      clearTimeout(qTimer);
      qTimer = setTimeout(function () { s.q = e.target.value.trim(); s.page = 0; renderSaved(); var el = app.querySelector('#s-q'); el.focus(); el.setSelectionRange(el.value.length, el.value.length); }, 250);
    });
    app.querySelector('#s-country').addEventListener('change', function (e) { s.country = e.target.value; s.page = 0; renderSaved(); });
    app.querySelector('#s-crit').addEventListener('change', function (e) { s.criteria = e.target.value; s.page = 0; renderSaved(); });
    app.querySelector('#s-op').addEventListener('change', function (e) { s.operation = e.target.value; s.page = 0; renderSaved(); });
    app.querySelector('#s-size').addEventListener('change', function (e) { s.size = +e.target.value; s.page = 0; renderSaved(); });
  }
  function savedClicks(e) {
    if (location.hash.indexOf('#/saved') !== 0) return;
    var list = seedSaved(), t;
    if ((t = e.target.closest('[data-repeat]'))) {
      var x = list[+t.getAttribute('data-repeat')];
      if (!isUnlocked(x.country, x.operation)) { lockedMessage(x.country + ' ' + x.operation.toLowerCase()); return; }
      state.form = { country: x.country, operation: x.operation, start: monthFor(x.country, x.operation), end: monthFor(x.country, x.operation), criteria: x.criteria, chips: x.chips.slice() };
      state.result = null;
      location.hash = '#/';
      toast('Search parameters loaded. Press Search to run it.');
    } else if ((t = e.target.closest('[data-view]'))) {
      var v = list[+t.getAttribute('data-view')];
      modal('Search Parameters', '<p><b>' + esc(v.country) + '</b> · ' + esc(v.operation) + ' · ' + esc(monthLabel(v.start)) + ' to ' + esc(monthLabel(v.end)) + '</p>' +
        '<div class="chips flat"><b>' + esc(v.criteria) + ':</b>' + (v.chips.map(function (c) { return '<span class="chip">' + esc(c) + '</span>'; }).join('') || '<span class="chip">(all)</span>') + '</div>');
    } else if ((t = e.target.closest('[data-del]'))) {
      list.splice(+t.getAttribute('data-del'), 1);
      store(false, list);
      renderSaved();
    } else if ((t = e.target.closest('[data-spage]'))) {
      state.saved.page += t.getAttribute('data-spage') === 'next' ? 1 : -1;
      renderSaved();
    }
  }

  function renderProfile() {
    var today = new Date();
    app.innerHTML = '<div class="card box">' +
      '<div class="page-title"><h1>My Profile</h1></div>' +
      '<div class="big-avatar">' + esc(initials(U.name)) + '</div><p class="hint">Choose a JPG, JPEG, PNG, WEBP, or SVG file (max. 2 MB). Recommended size for a logo: 137 × 50 px.</p>' +
      '<div class="profile">' +
        '<div><h2>My Information</h2>' +
          '<input class="control" value="' + esc(U.name) + '" readonly aria-label="Name">' +
          '<input class="control" value="' + esc(U.email) + '" readonly aria-label="Email">' +
          '<input class="control" value="' + esc(U.country || '-') + '" readonly aria-label="Country">' +
          '<h2 class="mt">Update My Password</h2>' +
          '<input class="control" type="password" placeholder="New Password" disabled aria-label="New password">' +
          '<input class="control" type="password" placeholder="Repeat New Password" disabled aria-label="Repeat new password">' +
          '<p class="hint">The demo account has no password.</p>' +
        '</div>' +
        '<div><h2>My Profile Details</h2>' +
          '<input class="control" value="' + esc(U.company) + '" readonly aria-label="Company">' +
          '<input class="control" value="English" readonly aria-label="Language">' +
          '<input class="control" value="Manager" readonly aria-label="Role">' +
          '<input class="control" value="Commercial or marketing" readonly aria-label="Department">' +
          '<h2 class="mt">Subscription Information <span class="badge demo">Demo</span></h2>' +
          '<div class="sub-row"><span>Plan</span><span>Free demo, one month of data</span></div>' +
          '<div class="sub-row"><span>Start Date</span><span>' + esc(today.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })) + '</span></div>' +
          '<div class="sub-row"><span>Full access</span><a class="btn btn-primary btn-sm" href="' + PLAN_URL + '">Get the Global Plan</a></div>' +
          '<div class="sub-row"><span>Terms of Use</span><a class="btn btn-sm" href="../terms.html">View</a></div>' +
        '</div>' +
      '</div>' +
      '<div class="actions"><a class="btn" href="#/">Cancel</a><button class="btn btn-primary" type="button" id="p-update">Update</button></div>' +
    '</div>';
    app.querySelector('#p-update').addEventListener('click', function () { paywall('Editing your profile'); });
  }

  // ---------------------------------------------------------------- router + header
  function route() {
    var h = location.hash || '#/';
    var onSearch = !(h.indexOf('#/saved') === 0 || h.indexOf('#/profile') === 0);
    document.getElementById('nav-saved').hidden = !onSearch;
    document.getElementById('nav-back').hidden = onSearch;
    closeMenu();
    if (h.indexOf('#/saved') === 0) renderSaved();
    else if (h.indexOf('#/profile') === 0) renderProfile();
    else renderSearch();
    window.scrollTo(0, 0);
  }
  var menuBtn = document.getElementById('user-btn'), menu = document.getElementById('user-menu');
  function closeMenu() { menu.hidden = true; menuBtn.setAttribute('aria-expanded', 'false'); }
  menuBtn.addEventListener('click', function (e) {
    e.stopPropagation();
    menu.hidden = !menu.hidden;
    menuBtn.setAttribute('aria-expanded', String(!menu.hidden));
  });
  document.addEventListener('click', function (e) { if (!menu.hidden && !e.target.closest('.user')) closeMenu(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeMenu(); });

  app.addEventListener('click', savedClicks);
  window.addEventListener('hashchange', route);
  route();
})();
