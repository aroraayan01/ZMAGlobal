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

  function mailto(to, subject, body) {
    location.href = 'mailto:' + to + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
  }
  function validEmail(v) { return /^\S+@\S+\.\S+$/.test(v.trim()); }

  var privacy = document.getElementById('privacy-request');
  if (privacy) {
    privacy.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var f = privacy.elements, err = privacy.querySelector('.err');
      if (!f.name.value.trim() || !validEmail(f.email.value) || !f.confirm.checked) { err.hidden = false; return; }
      err.hidden = true;
      var type = f.type.options[f.type.selectedIndex].text;
      var body = [
        'Request: ' + type,
        'Name: ' + f.name.value.trim(),
        'Email: ' + f.email.value.trim(),
        'Country / state of residence: ' + (f.region.value.trim() || 'not given'),
        f.agent.checked ? 'I am an authorised agent making this request on someone else\'s behalf.' : '',
        '',
        'Details:',
        f.details.value.trim() || '(none)',
        '',
        'I confirm the information above is accurate and that I am the person it concerns or their authorised agent.'
      ].filter(function (l, i, a) { return l !== '' || a[i - 1] !== ''; }).join('\n');
      mailto(privacy.getAttribute('data-to'), 'Privacy request: ' + type, body);
    });
  }

  var enquiry = document.getElementById('enquiry');
  function choosePlan(name) {
    if (!enquiry || !name) return;
    var sel = enquiry.elements.plan;
    for (var i = 0; i < sel.options.length; i++) if (sel.options[i].text === name) sel.selectedIndex = i;
  }
  document.querySelectorAll('[data-plan]').forEach(function (a) {
    a.addEventListener('click', function () { choosePlan(a.getAttribute('data-plan')); });
  });
  if (enquiry) {
    enquiry.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var f = enquiry.elements, err = enquiry.querySelector('.err');
      if (!f.name.value.trim() || !validEmail(f.email.value)) { err.hidden = false; return; }
      err.hidden = true;
      var plan = f.plan.options[f.plan.selectedIndex].text;
      var lines = [
        'Name: ' + f.name.value.trim(),
        'Company: ' + (f.company.value.trim() || '-'),
        'Email: ' + f.email.value.trim(),
        'What we sell: ' + (f.product.value.trim() || '-'),
        'Where we would like to sell: ' + (f.markets.value.trim() || '-'),
        'Interested in: ' + plan
      ];
      if (f.readiness.value) lines.push('Readiness check: ' + f.readiness.value);
      if (f.message.value.trim()) lines.push('', f.message.value.trim());
      mailto(enquiry.getAttribute('data-to'), 'Enquiry: ' + plan + ' (' + (f.company.value.trim() || f.name.value.trim()) + ')', lines.join('\n'));
    });
  }

  var quiz = document.getElementById('readiness');
  if (quiz) {
    var gaps = {
      q1: ['First orders', 'You haven\'t exported before, so the first few orders are worth planning carefully.'],
      q2: ['Choosing a market', 'Pick a first market based on evidence rather than gut feel.'],
      q3: ['Export pricing', 'Work out what the product costs once it lands (shipping, duties, fees) before you quote anyone.'],
      q4: ['Documents and rules', 'Find out which paperwork and product requirements apply before an order arrives.'],
      q5: ['Capacity', 'Make sure you can deliver a bigger order before you win one.'],
      q6: ['Who owns it', 'Someone needs to be responsible for exporting day to day.']
    };
    var stages = [
      { max: 4, stage: 'Early days', title: 'There\'s some groundwork to do first.', plan: 'Picking a market',
        text: 'Which is completely normal, and much better found out now than after the first order.' },
      { max: 8, stage: 'Getting there', title: 'You\'ve got a decent start.', plan: 'Global buyers',
        text: 'Some of the basics are in place. Sorting out the gaps below is usually what turns interest from abroad into actual orders.' },
      { max: 12, stage: 'In good shape', title: 'You look ready to grow.', plan: 'Global buyers',
        text: 'The basics are there. The next question is how to add markets without taking on a lot more work.' }
    ];
    var result = document.getElementById('readiness-result');
    var qErr = quiz.querySelector('.quiz-err');

    quiz.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var score = 0, weak = [], partly = [];
      for (var i = 1; i <= 6; i++) {
        var picked = quiz.querySelector('input[name="q' + i + '"]:checked');
        if (!picked) { qErr.hidden = false; return; }
        var v = +picked.value;
        score += v;
        if (v === 0) weak.push('q' + i); else if (v === 1) partly.push('q' + i);
      }
      qErr.hidden = true;

      var s = stages.filter(function (x) { return score <= x.max; })[0];
      var focus = (weak.length ? weak : partly).slice(0, 3);
      document.getElementById('score-num').textContent = score;
      document.getElementById('score-stage').textContent = s.stage;
      document.getElementById('score-title').textContent = s.title;
      document.getElementById('score-text').textContent = s.text;
      document.getElementById('score-bar').style.width = (score / 12 * 100) + '%';

      var g = document.getElementById('score-gaps');
      g.innerHTML = '';
      if (focus.length) {
        var h = document.createElement('h4');
        h.textContent = focus.length === 1 ? 'One thing to look at' : 'Where we\'d start';
        g.appendChild(h);
        var ul = document.createElement('ul');
        focus.forEach(function (k) {
          var li = document.createElement('li');
          var b = document.createElement('strong');
          b.textContent = gaps[k][0] + ': ';
          li.appendChild(b);
          li.appendChild(document.createTextNode(gaps[k][1]));
          ul.appendChild(li);
        });
        g.appendChild(ul);
      }
      var note = document.createElement('p');
      note.className = 'result-note';
      note.textContent = 'This is a rough guide based on six answers, not advice for your particular situation.';
      g.appendChild(note);

      var planBtn = document.getElementById('score-plan');
      planBtn.textContent = 'Talk to us about this';
      planBtn.onclick = function () {
        choosePlan(s.plan);
        if (enquiry) {
          enquiry.elements.readiness.value = score + '/12 (' + s.stage + ')' +
            (focus.length ? ', look at: ' + focus.map(function (k) { return gaps[k][0].toLowerCase(); }).join(', ') : '');
        }
      };
      result.hidden = false;
      result.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });

    document.getElementById('score-reset').addEventListener('click', function () {
      quiz.reset();
      result.hidden = true;
      quiz.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  // buyer shortlist request: carries the details into the enquiry form
  var buyerForm = document.getElementById('buyer-request');
  if (buyerForm && enquiry) {
    buyerForm.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var f = buyerForm.elements, err = buyerForm.querySelector('.err');
      if (!f.product.value.trim()) { err.hidden = false; f.product.focus(); return; }
      err.hidden = true;
      var e = enquiry.elements;
      e.product.value = f.product.value.trim() + (f.hs.value.trim() ? ' (HS ' + f.hs.value.trim() + ')' : '');
      if (f.markets.value.trim()) e.markets.value = f.markets.value.trim();
      choosePlan('Global buyers');
      if (!e.message.value.trim()) e.message.value = 'We would like a shortlist of buyers for this product.';
      document.getElementById('contact').scrollIntoView({ behavior: 'smooth', block: 'start' });
      setTimeout(function () { e.name.focus({ preventScroll: true }); }, 400);
    });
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
