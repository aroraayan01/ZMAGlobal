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
      { max: 4, stage: 'Early days', title: 'There\'s some groundwork to do first.', plan: 'Export Review',
        text: 'Which is completely normal, and much better found out now than after the first order.' },
      { max: 8, stage: 'Getting there', title: 'You\'ve got a decent start.', plan: 'Launch',
        text: 'Some of the basics are in place. Sorting out the gaps below is usually what turns interest from abroad into actual orders.' },
      { max: 12, stage: 'In good shape', title: 'You look ready to grow.', plan: 'Export Desk',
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
      planBtn.textContent = 'Ask about ' + s.plan;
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
})();
