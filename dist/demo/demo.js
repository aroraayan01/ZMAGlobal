/* ZMA demo account: search, ranking, data table, saved parameters and profile.
   All data comes from window.ZMA_DATA (sample-data.js). Nothing is sent anywhere. */
(function () {
  'use strict';

  var D = window.ZMA_DATA;
  var app = document.getElementById('app');
  var SAVED_KEY = 'zma-demo-saved-v2';
  var PLAN_URL = '../index.html#pricing';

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
  function num(n) { return Number(n).toLocaleString('de-DE'); }
  function monthLabel(v) { if (!v) return ''; var p = v.split('-'); return p[1] + '/' + p[0]; }
  function ym(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); }
  // The demo covers exactly one month (set in sample-data.js).
  function latestMonth() { return D.demo.month; }
  function monthName(v) {
    var p = v.split('-');
    return new Date(+p[0], +p[1] - 1, 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
  }
  var LOCK_TAG = ' · Global Plan';
  function store(get, value) {
    try {
      if (get) return JSON.parse(localStorage.getItem(SAVED_KEY) || 'null');
      localStorage.setItem(SAVED_KEY, JSON.stringify(value));
    } catch (e) { return null; }
  }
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
    x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><path d="M6 6l12 12M18 6 6 18"/></svg>'
  };

  // ---------------------------------------------------------------- state
  var state = {
    form: { country: '', operation: '', start: '', end: '', criteria: '', chips: [] },
    noticeClosed: false,
    result: null,
    tab: 'ranking',
    sub: 'hs',
    chartType: 'horizontal',
    rankSort: { key: 'value', dir: -1 },
    data: { page: 0, size: 10, col: '', q: '', sortKey: 'sort', sortDir: 1 },
    saved: { q: '', country: '', criteria: '', operation: '', page: 0, size: 10 },
    error: ''
  };

  function seedSaved() {
    var list = store(true);
    if (list) return list;
    var m = latestMonth();
    var examples = ['84279000', '63026000', '85414300'];
    // One example per free country, so every saved search works in the demo.
    list = Object.keys(D.demo.countries).slice(0, 3).map(function (c, i) {
      return { country: c, operation: D.demo.countries[c][0], start: m, end: m, criteria: 'HS Code', chips: [examples[i]], date: new Date().toISOString() };
    });
    store(false, list);
    return list;
  }

  // ---------------------------------------------------------------- modal + toast
  function modal(title, bodyHtml, actions) {
    var back = document.createElement('div');
    back.className = 'modal-back';
    back.innerHTML = '<div class="modal" role="dialog" aria-modal="true" aria-label="' + esc(title) + '">' +
      '<div class="modal-head"><h3>' + esc(title) + '</h3><button type="button" aria-label="Close" data-close>&times;</button></div>' +
      '<div class="modal-body">' + bodyHtml + '</div>' +
      '<div class="modal-foot">' + (actions || '<button class="btn" type="button" data-close>Close</button>') + '</div></div>';
    function close() { back.remove(); document.removeEventListener('keydown', onKey); }
    function onKey(e) { if (e.key === 'Escape') close(); }
    back.addEventListener('click', function (e) { if (e.target === back || e.target.closest('[data-close]')) close(); });
    document.addEventListener('keydown', onKey);
    document.body.appendChild(back);
    var first = back.querySelector('.modal-foot .btn');
    if (first) first.focus();
  }
  function paywall(what) {
    modal('Available on the Global Plan',
      '<p>' + esc(what) + ' is part of the full ZMA account.</p>' +
      '<p>The demo shows sample data so you can try the search, rankings and data table. With the Global Plan you search real trade records and download them.</p>',
      '<button class="btn" type="button" data-close>Not now</button><a class="btn btn-primary" href="' + PLAN_URL + '">See the Global Plan</a>');
  }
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

  function formHtml() {
    var f = state.form;
    var est = f.country && D.search && isEstimated(f.country) && !state.noticeClosed;
    var crits = f.operation ? D.criteria[f.operation] : [];
    var chips = f.chips.length ? '<div class="chips"><b>' + esc(f.criteria || 'Search') + ':</b>' + f.chips.map(function (c, i) {
      return '<span class="chip">' + esc(c) + '<button type="button" data-chip="' + i + '" aria-label="Remove ' + esc(c) + '">' + ICON.x + '</button></span>';
    }).join('') + '</div>' : '';
    var hasAny = f.country || f.chips.length || state.result;
    return '<form class="card search" id="search-form" autocomplete="off" novalidate>' +
      '<div class="grid4">' +
        '<div class="field"><label for="f-country">Country</label><select class="control" id="f-country">' + countryOptions(f.country) + '</select></div>' +
        '<div class="field"><label for="f-op">Operation</label><select class="control" id="f-op"' + (f.country ? '' : ' disabled') + '>' + operationOptions(f.country, f.operation) + '</select></div>' +
        '<div class="field"><label for="f-start">Start</label><input class="control" type="month" id="f-start" value="' + esc(f.start) + '" min="' + latestMonth() + '" max="' + latestMonth() + '" disabled></div>' +
        '<div class="field"><label for="f-end">End</label><input class="control" type="month" id="f-end" value="' + esc(f.end) + '" min="' + latestMonth() + '" max="' + latestMonth() + '" disabled></div>' +
      '</div>' +
      '<p class="demo-note">The demo covers ' + esc(monthName(latestMonth())) + ' for ' + esc(freeList()) + '. Other countries and months are on the <a href="' + PLAN_URL + '">Global Plan</a>.</p>' +
      (est ? '<div class="notice" role="note"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 9v4m0 4h.01M10.3 3.9 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/></svg>Estimated information based on data reported by partner countries<button type="button" id="notice-x" aria-label="Hide">' + ICON.x + '</button></div>' : '') +
      '<div class="row2">' +
        '<div class="field"><label for="f-crit">Criteria</label><select class="control" id="f-crit"' + (f.operation ? '' : ' disabled') + '>' + options(crits, f.criteria) + '</select></div>' +
        '<div class="field kw"><label for="f-kw">&nbsp;</label><span class="kw-box"><input class="control" id="f-kw" placeholder="' + esc(placeholderFor(f.criteria)) + '"><button type="button" id="kw-add" aria-label="Add">' + ICON.search + '</button></span></div>' +
      '</div>' + chips +
      (state.error ? '<p class="err" role="alert">' + esc(state.error) + '</p>' : '') +
      '<div class="actions">' +
        (hasAny ? '<button class="btn" type="button" id="save-params">' + ICON.bookmark + 'Save Parameters</button><button class="btn" type="button" id="clean">' + ICON.x + 'Clean Result</button>' : '') +
        '<button class="btn btn-primary" type="submit">Search</button>' +
      '</div>' +
    '</form>';
  }

  // Free countries first, then everything else marked as Global Plan only.
  function countryOptions(selected) {
    var free = D.countries.filter(function (c) { return D.isUnlocked(c); });
    var locked = D.countries.filter(function (c) { return !D.isUnlocked(c); });
    function opt(c, isLocked) {
      return '<option value="' + esc(c) + '"' + (c === selected ? ' selected' : '') + '>' + esc(c) + (isLocked ? LOCK_TAG : '') + '</option>';
    }
    return '<option value="">Select...</option>' +
      '<optgroup label="Free in the demo">' + free.map(function (c) { return opt(c, false); }).join('') + '</optgroup>' +
      '<optgroup label="Global Plan only">' + locked.map(function (c) { return opt(c, true); }).join('') + '</optgroup>';
  }
  function operationOptions(country, selected) {
    return '<option value="">Select...</option>' + ['Imports', 'Exports'].map(function (op) {
      var isLocked = country && !D.isUnlocked(country, op);
      return '<option value="' + op + '"' + (op === selected ? ' selected' : '') + '>' + op + (isLocked ? LOCK_TAG : '') + '</option>';
    }).join('');
  }
  function freeList() {
    var c = Object.keys(D.demo.countries);
    return c.length > 1 ? c.slice(0, -1).join(', ') + ' and ' + c[c.length - 1] : c[0] || 'no countries';
  }
  function lockedMessage(what) {
    modal('Available on the Global Plan',
      '<p><b>' + esc(what) + '</b> isn\'t included in the demo.</p>' +
      '<p>The demo includes ' + esc(monthName(latestMonth())) + ' for ' + esc(freeList()) + '. The Global Plan covers all ' +
      D.countries.length + ' countries, imports and exports, and every month available.</p>',
      '<button class="btn" type="button" data-close>Not now</button><a class="btn btn-primary" href="' + PLAN_URL + '">See the Global Plan</a>');
  }

  function placeholderFor(crit) {
    if (crit === 'HS Code' || !crit) return 'Search by Keyword or HS Code';
    return 'Search by ' + crit.toLowerCase().replace('hs code', 'HS code');
  }
  function isEstimated(country) { return ['India', 'Vietnam', 'Bangladesh', 'Nigeria', 'Saudi Arabia', 'United Arab Emirates', 'Malaysia'].indexOf(country) >= 0; }

  function bindForm() {
    var f = state.form;
    var form = document.getElementById('search-form');
    document.getElementById('f-country').addEventListener('change', function (e) {
      var picked = e.target.value;
      if (picked && !D.isUnlocked(picked)) {
        e.target.value = f.country;
        lockedMessage(picked);
        return;
      }
      f.country = picked;
      if (f.country) {
        if (!f.operation || !D.isUnlocked(f.country, f.operation)) f.operation = D.demo.countries[f.country][0];
        f.start = latestMonth();
        f.end = latestMonth();
        if (!f.criteria || D.criteria[f.operation].indexOf(f.criteria) < 0) f.criteria = 'HS Code';
      }
      state.noticeClosed = false;
      state.error = '';
      renderSearch();
    });
    document.getElementById('f-op').addEventListener('change', function (e) {
      if (e.target.value && !D.isUnlocked(f.country, e.target.value)) {
        var op = e.target.value;
        e.target.value = f.operation;
        lockedMessage(f.country + ' ' + op.toLowerCase());
        return;
      }
      f.operation = e.target.value;
      if (D.criteria[f.operation] && D.criteria[f.operation].indexOf(f.criteria) < 0) { f.criteria = 'HS Code'; f.chips = []; }
      renderSearch();
    });
    document.getElementById('f-crit').addEventListener('change', function (e) { f.criteria = e.target.value; f.chips = []; renderSearch(); });
    document.getElementById('f-start').addEventListener('change', function (e) { f.start = e.target.value; });
    document.getElementById('f-end').addEventListener('change', function (e) { f.end = e.target.value; });
    var kw = document.getElementById('f-kw');
    function addChip() {
      var v = kw.value.trim();
      if (!v) return false;
      if (!f.criteria) f.criteria = 'HS Code';
      if (f.chips.indexOf(v) < 0) f.chips.push(v);
      kw.value = '';
      return true;
    }
    kw.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); if (addChip()) { renderSearch(); document.getElementById('f-kw').focus(); } }
    });
    document.getElementById('kw-add').addEventListener('click', function () { if (addChip()) renderSearch(); });
    form.addEventListener('click', function (e) {
      var b = e.target.closest('[data-chip]');
      if (b) { f.chips.splice(+b.getAttribute('data-chip'), 1); renderSearch(); }
    });
    var nx = document.getElementById('notice-x');
    if (nx) nx.addEventListener('click', function () { state.noticeClosed = true; renderSearch(); });
    var save = document.getElementById('save-params');
    if (save) save.addEventListener('click', function () {
      addChip();
      if (!f.country || !f.operation || !f.start || !f.end) { state.error = 'Choose a country, operation and dates before saving.'; renderSearch(); return; }
      var list = seedSaved();
      list.unshift({ country: f.country, operation: f.operation, start: f.start, end: f.end, criteria: f.criteria || 'HS Code', chips: f.chips.slice(), date: new Date().toISOString() });
      store(false, list.slice(0, 50));
      toast('Parameters saved. Find them under Saved Parameters.');
      renderSearch();
    });
    var clean = document.getElementById('clean');
    if (clean) clean.addEventListener('click', function () {
      state.form = { country: '', operation: '', start: '', end: '', criteria: '', chips: [] };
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
    if (f.country && f.operation && !D.isUnlocked(f.country, f.operation)) { lockedMessage(f.country + ' ' + f.operation.toLowerCase()); return; }
    f.start = f.end = latestMonth();
    if (!f.country) state.error = 'Choose a country.';
    else if (!f.operation) state.error = 'Choose Imports or Exports.';
    else if (!f.start || !f.end) state.error = 'Choose a start and end month.';
    else if (f.start > f.end) state.error = 'The start month must be before the end month.';
    else {
      var a = f.start.split('-').map(Number), b = f.end.split('-').map(Number);
      if ((b[0] - a[0]) * 12 + (b[1] - a[1]) >= 12) state.error = 'The demo searches up to 12 months at a time.';
    }
    if (state.error) { state.result = null; renderSearch(); return; }
    app.querySelector('#results').innerHTML = '<div class="spinner" aria-label="Searching"></div>';
    setTimeout(function () {
      var res = D.search({ country: f.country, operation: f.operation, start: f.start, end: f.end, criteria: f.criteria || 'HS Code', chips: f.chips });
      state.result = summarise(res.records, f.operation);
      state.result.params = JSON.parse(JSON.stringify(f));
      state.data.page = 0;
      state.data.q = '';
      renderSearch();
    }, 450);
  }

  function summarise(records, op) {
    var total = 0, decl = {}, comp = {}, part = {};
    records.forEach(function (r) { total += r.value; decl[r.decl] = 1; comp[r.company] = 1; part[r.partner] = 1; });
    var imports = op === 'Imports';
    return {
      op: op,
      records: records,
      cif: imports ? total : total * 1.07,
      fob: imports ? total * 0.93 : total,
      declarations: Object.keys(decl).length,
      companies: Object.keys(comp).length,
      destinations: Object.keys(part).length
    };
  }

  // ---------------------------------------------------------------- results
  function statsHtml(r) {
    function card(label, icon, val) {
      return '<div class="card stat"><div class="stat-top">' + label + icon + '</div><div class="stat-val" title="' + esc(val) + '">' + esc(val) + '</div></div>';
    }
    var na = 'N/A';
    return '<div class="stats">' +
      card('CIF', ICON.dollar, r ? money(r.cif) : na) +
      card('FOB', ICON.usd, r ? money(r.fob) : na) +
      card('Declarations', ICON.doc, r ? String(r.declarations) : na) +
      card('Companies', ICON.building, r ? String(r.companies) : na) +
      card('Destinations', ICON.plane, r ? String(r.destinations) : na) +
      card('Total Records', ICON.file, r ? String(r.records.length) : na) +
    '</div>';
  }

  function resultsHtml() {
    var r = state.result;
    var head = '<div class="results-head"><div class="tabs" role="tablist">' +
      '<button class="tab" role="tab" type="button" data-tab="ranking" aria-selected="' + (state.tab === 'ranking') + '">' + ICON.chart + 'Ranking</button>' +
      '<button class="tab" role="tab" type="button" data-tab="data" aria-selected="' + (state.tab === 'data') + '">' + ICON.table + 'Data</button>' +
      '</div><button class="btn btn-green" type="button" id="download-all"' + (r && r.records.length ? '' : ' disabled') + '>' + ICON.sheet + 'Download Data Results</button></div>';
    var body;
    if (!r) body = statsHtml(null) + '<div class="empty">' + ICON.find + 'Perform a search to obtain results</div>';
    else if (!r.records.length) body = statsHtml(r) + '<div class="empty">' + ICON.find + 'No records match this search. Try another code or company.<br><small>Tip: in the demo, any HS code works, for example 84279000 or 6302.</small></div>';
    else body = statsHtml(r) + (state.tab === 'ranking' ? rankingHtml(r) : dataHtml(r));
    return head + body;
  }

  var SUBS = [['hs', 'HS Code'], ['company', 'Companies'], ['partner', 'Country'], ['customs', 'Customs']];

  function aggregate(records, key) {
    var map = {};
    records.forEach(function (r) {
      var k = r[key];
      if (!map[k]) map[k] = { label: k, value: 0, desc: key === 'hs' ? r.hsDesc : '' };
      map[k].value += r.value;
    });
    return Object.keys(map).map(function (k) { return map[k]; });
  }

  function rankingHtml(r) {
    var sub = state.sub;
    var key = sub;
    var imports = r.op === 'Imports';
    var valLabel = imports ? 'US $ CIF' : 'US $ FOB';
    var names = { hs: 'HS Code', company: imports ? 'Importer' : 'Exporter', partner: imports ? 'Country of Origin' : 'Country of Destination', customs: 'Customs' };
    var rows = aggregate(r.records, key);
    var byValue = rows.slice().sort(function (a, b) { return b.value - a.value; });
    var top = byValue.slice(0, 10);
    var rest = byValue.slice(10).reduce(function (s, x) { return s + x.value; }, 0);
    if (rest > 0) top.push({ label: 'Others', value: rest });

    var sk = state.rankSort;
    var sorted = rows.slice().sort(function (a, b) {
      var x = a[sk.key], y = b[sk.key];
      return (typeof x === 'number' ? x - y : String(x).localeCompare(String(y))) * sk.dir;
    });
    function th(k, label, cls) {
      var arrow = sk.key === k ? (sk.dir > 0 ? ' &#9650;' : ' &#9660;') : '';
      return '<th' + (cls ? ' class="' + cls + '"' : '') + '><button type="button" data-rsort="' + k + '">' + esc(label) + arrow + '</button></th>';
    }
    var table = '<table><thead><tr>' + th('label', names[sub]) + (sub === 'hs' ? th('desc', 'HS Code Description') : '') + th('value', valLabel, 'num') + '</tr></thead><tbody>' +
      sorted.map(function (x) {
        return '<tr><td title="' + esc(x.label) + '">' + esc(x.label) + '</td>' + (sub === 'hs' ? '<td>' + esc(x.desc) + '</td>' : '') + '<td class="num">' + money(x.value) + '</td></tr>';
      }).join('') + '</tbody></table>';

    return '<div class="subtabs" role="tablist">' + SUBS.map(function (s) {
        return '<button class="subtab" role="tab" type="button" data-sub="' + s[0] + '" aria-selected="' + (sub === s[0]) + '">' + s[1] + '</button>';
      }).join('') + '</div>' +
      '<div class="rank">' +
        '<div class="card"><div class="panel-head"><h3>' + esc(SUBS.filter(function (s) { return s[0] === sub; })[0][1]) + '</h3><div class="head-tools">' +
          '<select id="chart-type" aria-label="Chart type">' + [['horizontal', 'Horizontal'], ['vertical', 'Vertical'], ['pie', 'Pie']].map(function (o) {
            return '<option value="' + o[0] + '"' + (state.chartType === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select>' +
          '<button class="icon-btn" type="button" id="chart-dl" title="Download chart">' + ICON.down + '</button></div></div>' +
          '<div class="chart" id="chart">' + chartSvg(top, names[sub].toUpperCase(), valLabel) + '</div></div>' +
        '<div class="card"><div class="panel-head"><h3>' + rows.length + ' ' + (rows.length === 1 ? 'result' : 'results') + '</h3><button class="icon-btn" type="button" id="table-dl" title="Download table">' + ICON.down + '</button></div>' +
          '<div class="tbl-wrap">' + table + '</div></div>' +
      '</div>';
  }

  var PIE = ['#4f4be1', '#6f6cf0', '#8e8cf4', '#aeacf8', '#3a36b5', '#2b2890', '#5b8def', '#83aef4', '#b0cdf8', '#c9c8fb', '#d3d3df'];

  function trunc(s, n) { s = String(s); return s.length > n ? s.slice(0, n - 1) + '…' : s; }

  function chartSvg(items, axisTitle, valLabel) {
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
        return '<path d="' + d + '" fill="' + PIE[idx % PIE.length] + '" stroke="#fff" stroke-width="1.5"><title>' + esc(it.label) + ': ' + esc(money(it.value)) + ' (' + (it.value / total * 100).toFixed(1) + '%)</title></path>';
      }).join('');
      var legend = items.map(function (it, idx) {
        return '<g transform="translate(320,' + (24 + idx * 24) + ')"><rect width="12" height="12" rx="2" fill="' + PIE[idx % PIE.length] + '"/><text x="18" y="10" font-size="11" fill="#3b4152">' + esc(trunc(it.label, 30)) + ' · ' + (it.value / total * 100).toFixed(1) + '%</text></g>';
      }).join('');
      return '<svg viewBox="0 0 600 300" role="img" aria-label="' + esc(axisTitle) + ' share">' + slices + legend + '</svg>';
    }
    if (type === 'vertical') {
      var W = 600, H = 340, L = 56, B = 110, T = 20, bw = (W - L - 20) / items.length;
      out += grid(nice, function (v, i) { var y = T + (H - T - B) * (1 - v / nice); return '<line x1="' + L + '" x2="' + (W - 10) + '" y1="' + y + '" y2="' + y + '" stroke="#e8e8f0"/><text x="' + (L - 6) + '" y="' + (y + 4) + '" font-size="10" text-anchor="end" fill="#6b7180">' + moneyShort(v) + '</text>'; });
      items.forEach(function (it, i) {
        var h = (H - T - B) * it.value / nice, x = L + i * bw + bw * 0.18, y = H - B - h;
        out += '<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + (bw * 0.64).toFixed(1) + '" height="' + Math.max(1, h).toFixed(1) + '" fill="#4f4be1" rx="2"><title>' + esc(it.label) + ': ' + esc(money(it.value)) + '</title></rect>';
        var lx = x + bw * 0.32, ly = H - B + 12;
        out += '<text transform="translate(' + lx.toFixed(1) + ',' + ly + ') rotate(-40)" font-size="10" text-anchor="end" fill="#3b4152">' + esc(trunc(it.label, 22)) + '</text>';
      });
      return '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(axisTitle) + ' by value">' + out + '</svg><div class="legend"><i></i>' + esc(valLabel) + '</div>';
    }
    var rowH = 26, Lh = 190, Wd = 600, top = 26, Hh = top + items.length * rowH + 30;
    out += '<text x="' + (Lh - 6) + '" y="14" font-size="10" text-anchor="end" fill="#3b4152">' + esc(axisTitle) + '</text>';
    out += grid(nice, function (v) { var x = Lh + (Wd - Lh - 24) * v / nice; return '<line x1="' + x + '" x2="' + x + '" y1="' + top + '" y2="' + (Hh - 26) + '" stroke="#e8e8f0"/><text x="' + x + '" y="' + (Hh - 10) + '" font-size="10" text-anchor="middle" fill="#6b7180">' + moneyShort(v) + '</text>'; });
    items.forEach(function (it, i) {
      var y = top + i * rowH, w = (Wd - Lh - 24) * it.value / nice;
      out += '<text x="' + (Lh - 6) + '" y="' + (y + rowH / 2 + 4) + '" font-size="10.5" text-anchor="end" fill="#3b4152">' + esc(trunc(it.label, 30)) + '</text>';
      out += '<rect x="' + Lh + '" y="' + (y + 5) + '" width="' + Math.max(1, w).toFixed(1) + '" height="' + (rowH - 10) + '" fill="#4f4be1" rx="2"><title>' + esc(it.label) + ': ' + esc(money(it.value)) + '</title></rect>';
    });
    return '<svg viewBox="0 0 ' + Wd + ' ' + Hh + '" role="img" aria-label="' + esc(axisTitle) + ' by value">' + out + '</svg><div class="legend"><i></i>' + esc(valLabel) + '</div>';
  }
  function niceMax(v) {
    var p = Math.pow(10, Math.floor(Math.log10(v)));
    var m = v / p;
    return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p;
  }
  function grid(max, fn) { var s = ''; for (var i = 0; i <= 4; i++) s += fn(max * i / 4, i); return s; }

  function dataHtml(r) {
    var cols = D.columns[r.op];
    var d = state.data;
    var rows = r.records;
    if (d.q) {
      var q = d.q.toLowerCase();
      rows = rows.filter(function (rec) {
        if (d.col) return String(rec[d.col]).toLowerCase().indexOf(q) >= 0;
        return cols.some(function (c) { return String(rec[c[0]]).toLowerCase().indexOf(q) >= 0; });
      });
    }
    if (d.sortKey) {
      var k = d.sortKey === 'date' ? 'sort' : d.sortKey;
      rows = rows.slice().sort(function (a, b) {
        var x = a[k], y = b[k];
        return (typeof x === 'number' ? x - y : String(x).localeCompare(String(y))) * d.sortDir;
      });
    }
    var pages = Math.max(1, Math.ceil(rows.length / d.size));
    if (d.page >= pages) d.page = pages - 1;
    var from = d.page * d.size, slice = rows.slice(from, from + d.size);
    var head = cols.map(function (c) {
      var key = c[0] === 'date' ? 'sort' : c[0];
      var arrow = d.sortKey === key ? (d.sortDir > 0 ? ' &#9650;' : ' &#9660;') : '';
      return '<th' + (c[2] ? ' class="num"' : '') + '><button type="button" data-dsort="' + key + '">' + esc(c[1]) + arrow + '</button></th>';
    }).join('');
    var body = slice.map(function (rec) {
      return '<tr>' + cols.map(function (c) {
        var v = rec[c[0]];
        if (c[2] === 'money') v = money(v);
        else if (c[2] === 'num') v = num(v);
        return '<td' + (c[2] ? ' class="num"' : '') + ' title="' + esc(v) + '">' + esc(v) + '</td>';
      }).join('') + '</tr>';
    }).join('') || '<tr><td colspan="' + cols.length + '" class="empty">No rows match this filter.</td></tr>';
    return '<div class="card data">' +
      '<div class="data-tools"><select id="d-col" aria-label="Filter column"><option value="">Filters: all columns</option>' +
        cols.map(function (c) { return '<option value="' + c[0] + '"' + (d.col === c[0] ? ' selected' : '') + '>' + esc(c[1]) + '</option>'; }).join('') +
      '</select><input class="control" id="d-q" placeholder="Select a filter column, then search..." value="' + esc(d.q) + '"></div>' +
      '<div class="tbl-wrap"><table><thead><tr>' + head + '</tr></thead><tbody>' + body + '</tbody></table></div>' +
      '<div class="pager">Rows per page <select id="d-size">' + [10, 20, 50, 100].map(function (n) {
        return '<option' + (n === d.size ? ' selected' : '') + '>' + n + '</option>'; }).join('') + '</select>' +
        '<span>' + (rows.length ? (from + 1) + '-' + Math.min(from + d.size, rows.length) : 0) + ' of ' + rows.length + '</span>' +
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
      if ((t = e.target.closest('[data-dsort]'))) {
        var dk = t.getAttribute('data-dsort');
        if (state.data.sortKey === dk) state.data.sortDir = -state.data.sortDir; else { state.data.sortKey = dk; state.data.sortDir = 1; }
        renderResults(); return;
      }
      if ((t = e.target.closest('[data-page]'))) {
        var p = t.getAttribute('data-page'), d = state.data;
        var total = filteredCount();
        var last = Math.max(0, Math.ceil(total / d.size) - 1);
        d.page = p === 'first' ? 0 : p === 'prev' ? Math.max(0, d.page - 1) : p === 'next' ? Math.min(last, d.page + 1) : last;
        renderResults(); return;
      }
      if (e.target.closest('#download-all')) { paywall('Downloading search results'); return; }
      if (e.target.closest('#table-dl')) { paywall('Downloading ranking tables'); return; }
      if (e.target.closest('#chart-dl')) { downloadChart(); return; }
    });
    box.addEventListener('change', function (e) {
      if (e.target.id === 'chart-type') { state.chartType = e.target.value; renderResults(); }
      else if (e.target.id === 'd-size') { state.data.size = +e.target.value; state.data.page = 0; renderResults(); }
      else if (e.target.id === 'd-col') { state.data.col = e.target.value; state.data.page = 0; renderResults(); }
    });
    var timer;
    box.addEventListener('input', function (e) {
      if (e.target.id !== 'd-q') return;
      clearTimeout(timer);
      var v = e.target.value;
      timer = setTimeout(function () {
        state.data.q = v.trim();
        state.data.page = 0;
        renderResults();
        var q = document.getElementById('d-q');
        if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
      }, 250);
    });
  }
  function filteredCount() {
    var r = state.result, d = state.data;
    if (!r) return 0;
    if (!d.q) return r.records.length;
    var cols = D.columns[r.op], q = d.q.toLowerCase();
    return r.records.filter(function (rec) {
      if (d.col) return String(rec[d.col]).toLowerCase().indexOf(q) >= 0;
      return cols.some(function (c) { return String(rec[c[0]]).toLowerCase().indexOf(q) >= 0; });
    }).length;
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
    app.innerHTML = formHtml() + '<section id="results"></section>';
    bindForm();
    renderResults(true);
  }
  function renderResults(fresh) {
    var box = document.getElementById('results');
    box.innerHTML = resultsHtml();
    if (fresh) bindResults();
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
      '<div class="page-title"><h1>Saved Parameters</h1><button class="btn" type="button" id="s-export">' + ICON.down.replace('<svg', '<svg width="16" height="16"') + 'Export</button></div>' +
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

    app.querySelector('#s-export').addEventListener('click', function () { paywall('Exporting saved parameters'); });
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
      if (!D.isUnlocked(x.country, x.operation)) { lockedMessage(x.country + ' ' + x.operation.toLowerCase()); return; }
      state.form = { country: x.country, operation: x.operation, start: latestMonth(), end: latestMonth(), criteria: x.criteria, chips: x.chips.slice() };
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
      '<div class="big-avatar">DU</div><p class="hint">Choose a JPG, JPEG, PNG, WEBP, or SVG file (max. 2 MB). Recommended size for a logo: 137 × 50 px.</p>' +
      '<div class="profile">' +
        '<div><h2>My Information</h2>' +
          '<input class="control" value="Demo" readonly aria-label="First name">' +
          '<input class="control" value="User" readonly aria-label="Last name">' +
          '<input class="control" value="demo@zmaglobal.app" readonly aria-label="Email">' +
          '<input class="control" value="United States" readonly aria-label="Country">' +
          '<h2 class="mt">Update My Password</h2>' +
          '<input class="control" type="password" placeholder="New Password" disabled aria-label="New password">' +
          '<input class="control" type="password" placeholder="Repeat New Password" disabled aria-label="Repeat new password">' +
          '<p class="hint">The demo account has no password.</p>' +
        '</div>' +
        '<div><h2>My Profile Details</h2>' +
          '<input class="control" value="Demo Company" readonly aria-label="Company">' +
          '<input class="control" value="English" readonly aria-label="Language">' +
          '<input class="control" value="Manager" readonly aria-label="Role">' +
          '<input class="control" value="Commercial or marketing" readonly aria-label="Department">' +
          '<h2 class="mt">Subscription Information <span class="badge demo">Demo</span></h2>' +
          '<div class="sub-row"><span>Plan</span><span>Demo account, sample data</span></div>' +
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
