(function () {
  document.querySelectorAll('[data-year]').forEach(function (el) { el.textContent = new Date().getFullYear(); });

  var header = document.getElementById('top');
  if (header) {
    var onScroll = function () { header.classList.toggle('scrolled', window.scrollY > 8); };
    addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  // legal pages: highlight the current section in the contents list
  var tocLinks = document.querySelectorAll('.toc a[href^="#"]');
  if (tocLinks.length && 'IntersectionObserver' in window) {
    var byId = {};
    tocLinks.forEach(function (a) { byId[a.getAttribute('href').slice(1)] = a; });
    var spy = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        tocLinks.forEach(function (a) { a.classList.remove('on'); });
        if (byId[e.target.id]) byId[e.target.id].classList.add('on');
      });
    }, { rootMargin: '-20% 0px -70% 0px' });
    Object.keys(byId).forEach(function (id) {
      var h = document.getElementById(id);
      if (h) spy.observe(h);
    });
  }

  var gpc = document.getElementById('gpc-status');
  if (gpc) {
    gpc.textContent = navigator.globalPrivacyControl
      ? 'Global Privacy Control detected in your browser: honoured as an opt-out'
      : 'No Global Privacy Control signal detected in your browser';
  }

  // enquiry form: posts to the Google Apps Script web app set in site.config.json (formEndpoint).
  // With no endpoint configured the form stays hidden and the contact card shows instead.
  var enquiry = document.getElementById('enquiry');
  if (enquiry) {
    var endpoint = enquiry.getAttribute('data-endpoint');
    if (endpoint) {
      document.getElementById('form-fallback').hidden = true;
      enquiry.hidden = false;
      document.querySelectorAll('[data-form-only]').forEach(function (el) { el.hidden = false; });
      enquiry.elements.started.value = Date.now();

      var err = enquiry.querySelector('.err');
      var btn = enquiry.querySelector('button[type="submit"]');
      var fail = function (msg) {
        err.textContent = msg;
        err.hidden = false;
        btn.disabled = false;
        btn.textContent = 'Send enquiry';
      };
      var messages = {
        too_fast: 'That was quick! Please wait a few seconds and send it again.',
        bad_email: 'Please check your email address.',
        rate_limited: 'We have already had a few messages from this address. Please call, WhatsApp or email us instead.'
      };

      enquiry.addEventListener('submit', function (ev) {
        ev.preventDefault();
        var f = enquiry.elements;
        if (!f.name.value.trim()) return fail('Please add your name.');
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.value.trim())) return fail('Please add a valid email address.');
        err.hidden = true;
        btn.disabled = true;
        btn.textContent = 'Sending…';
        var data = {};
        ['name', 'company', 'email', 'phone', 'product', 'side', 'countries', 'message', 'website', 'started'].forEach(function (k) {
          data[k] = f[k].value;
        });
        // Sent as text/plain so the browser makes a simple request that Apps Script accepts.
        fetch(endpoint, { method: 'POST', body: JSON.stringify(data) })
          .then(function (r) { return r.json(); })
          .then(function (res) {
            if (!res.ok) return fail(messages[res.error] || 'Something went wrong. Please call, WhatsApp or email us instead.');
            var done = document.getElementById('enquiry-done');
            done.querySelector('[data-done-email]').textContent = f.email.value.trim();
            enquiry.hidden = true;
            done.hidden = false;
          })
          .catch(function () { fail('We could not send that. Please check your connection, or call, WhatsApp or email us instead.'); });
      });
    }
  }

  // tools tabs
  var tabs = [].slice.call(document.querySelectorAll('.tab'));
  function selectTab(tab, focus) {
    tabs.forEach(function (t) {
      var on = t === tab;
      t.setAttribute('aria-selected', on);
      t.tabIndex = on ? 0 : -1;
      document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
    });
    if (focus) tab.focus();
  }
  tabs.forEach(function (t, i) {
    t.addEventListener('click', function () { selectTab(t); });
    t.addEventListener('keydown', function (e) {
      var d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (d) { e.preventDefault(); selectTab(tabs[(i + d + tabs.length) % tabs.length], true); }
    });
  });

  // landed cost calculator
  var lc = document.getElementById('landed');
  if (lc) {
    var num = function (n) { var v = parseFloat(lc.elements[n].value); return isFinite(v) && v > 0 ? v : 0; };
    var put = function (id, v) { document.getElementById(id).textContent = v; };
    var calc = function () {
      var cur = (lc.elements.cur.value || '').trim().toUpperCase();
      var fmt = function (v) {
        return (cur ? cur + ' ' : '') + v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      };
      var units = Math.max(1, Math.round(num('units')));
      var goods = num('unit') * units;
      var fi = num('freight') + num('ins');
      var dutyBase = lc.elements.basis.value === 'cif' ? goods + fi : goods;
      var duty = dutyBase * num('duty') / 100;
      var other = num('other');
      var total = goods + fi + duty + other;
      var vat = (goods + fi + duty) * num('vat') / 100;
      var margin = Math.min(num('margin'), 95) / 100;
      put('lc-goods', fmt(goods));
      put('lc-fi', fmt(fi));
      put('lc-duty', fmt(duty));
      put('lc-other', fmt(other));
      put('lc-total', fmt(total));
      put('lc-vat', fmt(vat));
      put('lc-unit', fmt(total / units));
      put('lc-price', fmt(total / units / (1 - margin)));
    };
    lc.addEventListener('input', calc);
    lc.addEventListener('submit', function (e) { e.preventDefault(); });
    calc();
  }

  // incoterms explorer (simplified Incoterms 2020)
  var journey = document.getElementById('inco-journey');
  if (journey) {
    var legs = ['Loading at the seller\'s premises', 'Export clearance', 'Transport to the port or terminal',
      'Loading onto the ship or main carrier', 'Main carriage', 'Unloading at destination', 'Import clearance and duties'];
    var noIns = 'Insurance: no obligation either way. Whoever carries the risk usually insures.';
    var terms = [
      { c: 'EXW', n: 'Ex Works', pay: 0, risk: 0, sea: false, ins: noIns,
        s: 'You make the goods available at your premises. The buyer does everything else, including loading and export clearance.' },
      { c: 'FCA', n: 'Free Carrier', pay: 3, risk: 3, sea: false, ins: noIns,
        s: 'You clear the goods for export and hand them to the buyer\'s carrier at the named place.' },
      { c: 'CPT', n: 'Carriage Paid To', pay: 5, risk: 3, sea: false, ins: noIns,
        s: 'You pay for transport to the named destination, but the risk passes as soon as the goods are handed to the first carrier.' },
      { c: 'CIP', n: 'Carriage and Insurance Paid To', pay: 5, risk: 3, sea: false,
        ins: 'Insurance: the seller must insure the goods, at the higher level of cover (Institute Cargo Clauses A).',
        s: 'Like CPT, but you also insure the goods for the buyer, even though the risk is theirs after handover.' },
      { c: 'DAP', n: 'Delivered at Place', pay: 5, risk: 5, sea: false, ins: noIns,
        s: 'You deliver to the named destination, ready for unloading. The buyer unloads and handles import clearance and duties.' },
      { c: 'DPU', n: 'Delivered at Place Unloaded', pay: 6, risk: 6, sea: false, ins: noIns,
        s: 'You deliver and unload at the named destination. The buyer handles import clearance and duties.' },
      { c: 'DDP', n: 'Delivered Duty Paid', pay: 7, risk: 7, sea: false, ins: noIns,
        s: 'You deliver to the named destination cleared for import, duties paid. The most cost and risk for the seller.' },
      { c: 'FAS', n: 'Free Alongside Ship', pay: 3, risk: 3, sea: true, ins: noIns,
        s: 'You clear the goods for export and deliver them alongside the buyer\'s vessel at the port of shipment.' },
      { c: 'FOB', n: 'Free On Board', pay: 4, risk: 4, sea: true, ins: noIns,
        s: 'You load the goods onto the buyer\'s vessel. The risk passes once they are on board.' },
      { c: 'CFR', n: 'Cost and Freight', pay: 5, risk: 4, sea: true, ins: noIns,
        s: 'You pay the sea freight to the destination port, but the risk passes once the goods are on board at the port of shipment.' },
      { c: 'CIF', n: 'Cost, Insurance and Freight', pay: 5, risk: 4, sea: true,
        ins: 'Insurance: the seller must insure the goods, at the minimum level of cover (Institute Cargo Clauses C).',
        s: 'Like CFR, but you also insure the goods for the voyage, even though the risk is the buyer\'s once loaded.' }
    ];
    var showTerm = function (t) {
      document.getElementById('inco-code').textContent = t.c;
      document.getElementById('inco-name').textContent = t.n;
      document.getElementById('inco-sum').textContent = t.s;
      document.getElementById('inco-ins').textContent = t.ins;
      journey.innerHTML = '';
      legs.forEach(function (leg, i) {
        if (i === t.risk) {
          var r = document.createElement('div');
          r.className = 'risk-mark';
          r.setAttribute('aria-label', 'Risk passes to the buyer here');
          journey.appendChild(r);
        }
        var d = document.createElement('div');
        var seller = i < t.pay;
        d.className = 'leg ' + (seller ? 'seller' : 'buyer');
        d.innerHTML = '<span class="leg-n">' + (i + 1) + '</span><span class="leg-name"></span><span class="leg-who">' + (seller ? 'Seller' : 'Buyer') + '</span>';
        d.querySelector('.leg-name').textContent = leg;
        journey.appendChild(d);
      });
      if (t.risk === legs.length) {
        var r2 = document.createElement('div');
        r2.className = 'risk-mark';
        r2.setAttribute('aria-label', 'Risk passes to the buyer here');
        journey.appendChild(r2);
      }
      document.querySelectorAll('.pick').forEach(function (b) { b.setAttribute('aria-pressed', b.textContent === t.c); });
    };
    terms.forEach(function (t) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'pick';
      b.textContent = t.c;
      b.title = t.n;
      b.addEventListener('click', function () { showTerm(t); });
      document.getElementById(t.sea ? 'inco-sea' : 'inco-any').appendChild(b);
    });
    showTerm(terms[8]);
  }
})();
