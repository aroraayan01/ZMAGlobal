(function () {
  document.querySelectorAll('[data-year]').forEach(function (el) { el.textContent = new Date().getFullYear(); });

  var header = document.getElementById('top');
  if (header) {
    var onScroll = function () { header.classList.toggle('scrolled', window.scrollY > 8); };
    addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  var reveals = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px' });
    reveals.forEach(function (el) { io.observe(el); });
  } else {
    reveals.forEach(function (el) { el.classList.add('in'); });
  }

  // Legal pages: highlight the section being read in the contents list.
  var tocLinks = document.querySelectorAll('.toc a[href^="#"]');
  if (tocLinks.length && 'IntersectionObserver' in window) {
    var byId = {};
    tocLinks.forEach(function (a) { byId[a.getAttribute('href').slice(1)] = a; });
    var spy = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        tocLinks.forEach(function (a) { a.classList.remove('on'); });
        var link = byId[e.target.id];
        if (link) link.classList.add('on');
      });
    }, { rootMargin: '-20% 0px -70% 0px' });
    Object.keys(byId).forEach(function (id) {
      var h = document.getElementById(id);
      if (h) spy.observe(h);
    });
  }

  // Privacy choices: report whether the browser is sending Global Privacy Control.
  var gpc = document.getElementById('gpc-status');
  if (gpc) {
    gpc.textContent = navigator.globalPrivacyControl
      ? 'Global Privacy Control detected in your browser: honoured as an opt-out'
      : 'No Global Privacy Control signal detected in your browser';
  }

  // Privacy request form. It's a static site, so it prepares an email rather than posting anywhere.
  var form = document.getElementById('privacy-request');
  if (form) {
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var err = form.querySelector('.err');
      var f = form.elements;
      if (!f.name.value.trim() || !/^\S+@\S+\.\S+$/.test(f.email.value.trim()) || !f.confirm.checked) {
        err.hidden = false;
        return;
      }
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
      location.href = 'mailto:' + form.getAttribute('data-to') +
        '?subject=' + encodeURIComponent('Privacy request: ' + type) +
        '&body=' + encodeURIComponent(body);
    });
  }

  // Enquiry form: prepares an email, like the privacy form. Plan buttons pre-select a plan.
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
      if (!f.name.value.trim() || !/^\S+@\S+\.\S+$/.test(f.email.value.trim())) { err.hidden = false; return; }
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
      lines.push('', f.message.value.trim() || '');
      location.href = 'mailto:' + enquiry.getAttribute('data-to') +
        '?subject=' + encodeURIComponent('Enquiry: ' + plan + ' (' + (f.company.value.trim() || f.name.value.trim()) + ')') +
        '&body=' + encodeURIComponent(lines.join('\n').trim());
    });
  }

  // Export Readiness Check: scores six answers in the browser. Nothing is sent or stored.
  var quiz = document.getElementById('readiness');
  if (quiz) {
    var gaps = {
      q1: ['First export orders', 'You haven\'t exported yet, so the first orders deserve a careful plan.'],
      q2: ['Market choice', 'Choose a first market on evidence, not instinct.'],
      q3: ['Export pricing', 'Work out the landed cost, including shipping, duties and fees, before you quote.'],
      q4: ['Documents and product rules', 'Check which paperwork and product requirements apply before an order arrives.'],
      q5: ['Capacity', 'Make sure you can deliver a bigger order before you win one.'],
      q6: ['Ownership', 'Someone needs to own exporting day to day.']
    };
    var stages = [
      { max: 4, stage: 'Getting started', title: 'You\'re at the starting line.', plan: 'Export Review',
        text: 'There\'s groundwork to do before the first shipment, and now is exactly the right time to do it.' },
      { max: 8, stage: 'Ready to launch', title: 'You\'re close.', plan: 'Launch',
        text: 'The foundations are partly there. Closing the gaps below is what turns interest abroad into orders.' },
      { max: 12, stage: 'Ready to scale', title: 'You\'re ready to grow.', plan: 'Export Desk',
        text: 'The basics are in place. The next step is more markets, without more overhead.' }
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
        var h = document.createElement('h4'); h.textContent = 'Worth fixing first'; g.appendChild(h);
        var ul = document.createElement('ul');
        focus.forEach(function (k) {
          var li = document.createElement('li');
          var b = document.createElement('strong'); b.textContent = gaps[k][0] + '. ';
          li.appendChild(b); li.appendChild(document.createTextNode(gaps[k][1])); ul.appendChild(li);
        });
        g.appendChild(ul);
      }
      var note = document.createElement('p'); note.className = 'result-note';
      note.textContent = 'General pointers based on your answers, not advice for your specific situation.';
      g.appendChild(note);
      var planBtn = document.getElementById('score-plan');
      planBtn.textContent = 'Ask about ' + s.plan;
      planBtn.onclick = function () {
        choosePlan(s.plan);
        if (enquiry) enquiry.elements.readiness.value = score + '/12 (' + s.stage + ')' +
          (focus.length ? '; focus: ' + focus.map(function (k) { return gaps[k][0]; }).join(', ') : '');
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
})();
