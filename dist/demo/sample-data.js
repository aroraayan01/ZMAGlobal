/* ZMA demo: sample data.
 *
 * Everything the demo shows comes from ZMA_DATA.search(). The records below are
 * MADE UP: company names, numbers and values are generated, seeded by the search,
 * so the same search always gives the same answer. To show real data later,
 * replace search() with code that returns real records in the same shape
 * (see the columns lists), or load them from a file and filter here.
 */
(function () {
  'use strict';

  var COUNTRIES = ['Argentina', 'Armenia', 'Bangladesh', 'Bolivia', 'Botswana', 'Burundi', 'Cameroon', 'Chile',
    'Colombia', 'Costa Rica', 'Directory United Kingdom', 'Dominican Republic', 'Ecuador', 'Ethiopia',
    'European Union', 'Ghana', 'India', 'Indonesia', 'Ivory Coast', 'Kazakhstan', 'Kenya', 'Lesotho', 'Malawi',
    'Malaysia', 'Mexico', 'Mongolia', 'Namibia', 'Nicaragua', 'Nigeria', 'Pakistan', 'Panama', 'Paraguay', 'Peru',
    'Philippines', 'Russia', 'Rwanda', 'Sao Tome and Principe', 'Saudi Arabia', 'Spain Dua', 'Spain Intra',
    'Sri Lanka', 'Tanzania', 'Turkey', 'Uganda', 'Ukraine', 'United Arab Emirates', 'United Kingdom',
    'United Kingdom Stat', 'United States', 'Uruguay', 'Uzbekistan', 'Venezuela', 'Vietnam'];

  // ---- WHAT THE DEMO GIVES AWAY FOR FREE
  // One month, a handful of countries. Every other country shows as locked
  // ("Global Plan"). When the real data arrives, set the month it covers and list
  // the countries with the operations it has for each.
  var DEMO = {
    month: '2026-09',
    countries: {
      'Vietnam': ['Imports', 'Exports'],
      'India': ['Imports', 'Exports'],
      'United States': ['Imports', 'Exports']
    }
  };
  function isUnlocked(country, operation) {
    var ops = DEMO.countries[country];
    return !!ops && (!operation || ops.indexOf(operation) >= 0);
  }

  // Countries whose figures are estimated from partner-country reports.
  var ESTIMATED = ['India', 'Vietnam', 'Bangladesh', 'Nigeria', 'Saudi Arabia', 'United Arab Emirates', 'Malaysia'];

  var CRITERIA = {
    Imports: ['HS Code', 'Importer', 'Country of Origin', 'Supplier or Brand'],
    Exports: ['HS Code', 'Exporter', 'Country of Destination', 'Buyer']
  };

  var COLUMNS = {
    Imports: [
      ['date', 'Date'], ['decl', 'Acceptance Number'], ['customs', 'Customs'], ['companyId', 'Importer ID'],
      ['company', 'Importer'], ['partner', 'Country of Origin'], ['qty', 'Quantity', 'num'], ['unit', 'Unit of Measure'],
      ['hs', 'HS Code'], ['hsDesc', 'HS Code Description'], ['value', 'US $ CIF', 'money'], ['product', 'Product Description'],
      ['counterpart', 'Supplier or Brand'], ['route', 'Transport Route'], ['hs6', '6 Digit HS Code'], ['hs6Desc', '6 Digits HS Code Description']
    ],
    Exports: [
      ['date', 'Date'], ['decl', 'Declaration Number'], ['customs', 'Customs'], ['companyId', 'Exporter ID'],
      ['company', 'Exporter'], ['partner', 'Country of Destination'], ['qty', 'Quantity', 'num'], ['unit', 'Unit of Measure'],
      ['hs', 'HS Code'], ['hsDesc', 'HS Code Description'], ['value', 'US $ FOB', 'money'], ['product', 'Product Description'],
      ['counterpart', 'Buyer'], ['route', 'Transport Route'], ['hs6', '6 Digit HS Code'], ['hs6Desc', '6 Digits HS Code Description']
    ]
  };

  // A spread of common goods. Descriptions are short plain-English summaries.
  var HS = [
    ['84279000', 'Other fork-lift and works trucks with lifting equipment', 'Forklift truck', 'UNITS', 9000, 60000],
    ['84661000', 'Tool holders and self-opening dieheads', 'Tool holder set', 'PIECES', 20, 900],
    ['73259900', 'Other cast articles of iron or steel', 'Cast steel fitting', 'KILOGRAMS', 2, 9],
    ['96031000', 'Brooms and brushes of twigs or other plant materials', 'Natural fibre broom', 'PIECES', 1, 6],
    ['85171300', 'Smartphones', 'Smartphone', 'UNITS', 90, 700],
    ['85414300', 'Photovoltaic cells assembled in modules or panels', 'Solar panel', 'PIECES', 60, 240],
    ['87032300', 'Passenger cars, petrol, 1,500 to 3,000 cc', 'Passenger car', 'UNITS', 9000, 42000],
    ['84295200', 'Machinery with a 360 degree revolving superstructure', 'Hydraulic excavator', 'UNITS', 40000, 260000],
    ['40111000', 'New rubber tyres for cars', 'Car tyre', 'PIECES', 25, 160],
    ['61091000', 'T-shirts and vests of cotton, knitted', 'Cotton T-shirt', 'PIECES', 1.5, 9],
    ['63026000', 'Toilet and kitchen linen of cotton terry towelling', 'Cotton bath towel', 'PIECES', 1, 7],
    ['52010000', 'Cotton, not carded or combed', 'Raw cotton', 'KILOGRAMS', 1.4, 2.6],
    ['09012100', 'Roasted coffee, not decaffeinated', 'Roasted coffee beans', 'KILOGRAMS', 6, 18],
    ['10063000', 'Semi-milled or wholly milled rice', 'Milled white rice', 'KILOGRAMS', .35, .9],
    ['15111000', 'Crude palm oil', 'Crude palm oil', 'KILOGRAMS', .7, 1.1],
    ['03061700', 'Frozen shrimps and prawns', 'Frozen shrimp', 'KILOGRAMS', 6, 14],
    ['30049000', 'Other medicaments, packaged for retail sale', 'Packaged medicine', 'KILOGRAMS', 15, 220],
    ['39011000', 'Polyethylene, specific gravity below 0.94', 'LDPE granules', 'KILOGRAMS', 1, 1.8],
    ['72085100', 'Hot-rolled flat steel, more than 10 mm thick', 'Hot-rolled steel plate', 'KILOGRAMS', .6, 1.1],
    ['94036000', 'Other wooden furniture', 'Wooden furniture', 'PIECES', 30, 400],
    ['71131900', 'Jewellery of other precious metal', 'Gold jewellery', 'GRAMS', 50, 90],
    ['29152100', 'Acetic acid', 'Acetic acid', 'KILOGRAMS', .5, 1.2]
  ];

  var PARTNERS = [['China', 30], ['United States', 8], ['Germany', 7], ['Japan', 6], ['South Korea', 6], ['India', 5],
    ['Italy', 4], ['Turkey', 3], ['Thailand', 3], ['France', 3], ['Vietnam', 3], ['Brazil', 2], ['Spain', 2],
    ['Netherlands', 2], ['United Kingdom', 2], ['Mexico', 2], ['Malaysia', 2], ['Indonesia', 2],
    ['United Arab Emirates', 2], ['Taiwan', 2]];

  var CUSTOMS = ['Main Seaport Customs', 'International Airport Customs', 'Free Trade Zone Customs',
    'Industrial Park Customs', 'Northern Border Customs', 'Inland Container Depot', 'Express Courier Customs',
    'Capital City Customs', 'Southern Port Customs', 'Eastern Border Customs', 'Rail Terminal Customs'];
  var ROUTES = [['Sea', 62], ['Air', 18], ['Road', 15], ['Rail', 5]];

  var W1 = ['Pacific', 'Golden', 'Blue Ocean', 'Evergreen', 'Summit', 'Delta', 'Sunrise', 'Atlas', 'Orion', 'Harbor',
    'Crescent', 'Northstar', 'Silverline', 'Greenfield', 'Meridian', 'Lotus', 'Phoenix', 'Apex', 'Coral', 'Zenith',
    'Horizon', 'Riverstone', 'Bluebird', 'Eastgate', 'Westwind', 'Redwood', 'Kingsway', 'Starlight', 'Unity', 'Prime'];
  var W2 = ['Trading', 'Industrial', 'Logistics', 'Import Export', 'Manufacturing', 'Supply', 'Machinery', 'Commerce',
    'Distribution', 'Holdings', 'Equipment', 'Global', 'Enterprises', 'Materials', 'Technologies'];
  var SUFFIX = {
    'Vietnam': 'Co., Ltd', 'India': 'Pvt Ltd', 'Indonesia': '', 'United States': 'LLC', 'Mexico': 'S.A. de C.V.',
    'Spain Dua': 'S.L.', 'Spain Intra': 'S.L.', 'Turkey': 'A.S.', 'Russia': 'LLC', 'Ukraine': 'LLC',
    'Argentina': 'S.A.', 'Chile': 'S.A.', 'Colombia': 'S.A.S.', 'Peru': 'S.A.C.', 'Malaysia': 'Sdn Bhd',
    'Philippines': 'Inc.', 'United Kingdom': 'Ltd', 'United Kingdom Stat': 'Ltd', 'Directory United Kingdom': 'Ltd',
    'Pakistan': '(Pvt) Ltd', 'Bangladesh': 'Ltd', 'Kenya': 'Ltd', 'Nigeria': 'Ltd', 'Ghana': 'Ltd',
    'United Arab Emirates': 'LLC', 'Saudi Arabia': 'Co.', 'Brazil': 'Ltda', 'European Union': 'GmbH'
  };

  // ---- seeded randomness, so a search always returns the same numbers
  function hash(s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function pick(r, list) { return list[Math.floor(r() * list.length)]; }
  function weighted(r, list) {
    var total = 0, i;
    for (i = 0; i < list.length; i++) total += list[i][1];
    var x = r() * total;
    for (i = 0; i < list.length; i++) { x -= list[i][1]; if (x <= 0) return list[i][0]; }
    return list[0][0];
  }
  function digits(r, n) { var s = String(1 + Math.floor(r() * 9)); while (s.length < n) s += Math.floor(r() * 10); return s; }

  function companies(country, kind, n) {
    var r = rng(hash(country + '|' + kind));
    var suffix = kind === 'local' ? (SUFFIX[country] || 'Ltd') : '';
    var out = [], seen = {};
    while (out.length < n) {
      var name = pick(r, W1) + ' ' + pick(r, W2);
      if (kind === 'local' && country === 'Indonesia') name = 'PT ' + name;
      if (suffix) name += ' ' + suffix;
      if (kind !== 'local') name += pick(r, [' Co., Ltd', ' Inc.', ' GmbH', ' Ltd', ' S.p.A.', ' Corp.', ' AG', ' Co.']);
      name = name.toUpperCase();
      if (seen[name]) continue;
      seen[name] = 1;
      out.push({ name: name, id: digits(r, 10) });
    }
    return out;
  }

  function hsInfo(code) {
    for (var i = 0; i < HS.length; i++) if (HS[i][0] === code) return HS[i];
    return [code, 'Goods classified under HS ' + code, 'Goods under HS ' + code, 'PIECES', 5, 80];
  }

  // Codes for one chip: an exact code, every sample code that starts with it, or a padded code.
  function codesFor(chip) {
    var c = chip.replace(/\D/g, '');
    if (!c) return [];
    var hits = HS.filter(function (h) { return h[0].indexOf(c) === 0; }).map(function (h) { return h[0]; });
    if (hits.length) return hits;
    while (c.length < 8) c += '0';
    return [c.slice(0, 8)];
  }

  function months(start, end) {
    var a = start.split('-').map(Number), b = end.split('-').map(Number);
    return Math.max(1, (b[0] - a[0]) * 12 + (b[1] - a[1]) + 1);
  }

  /* params: { country, operation ('Imports'|'Exports'), start 'YYYY-MM', end 'YYYY-MM',
               criteria, chips: [strings] }
     returns: { records: [...], estimated: bool } */
  function search(p) {
    // Locked countries, operations and months never return records, whatever the page asks for.
    if (!isUnlocked(p.country, p.operation) || p.start !== DEMO.month || p.end !== DEMO.month) {
      return { records: [], estimated: false, locked: true };
    }
    var op = p.operation;
    var crit = p.criteria;
    var chips = p.chips || [];
    var codes = [];
    if (crit === 'HS Code') {
      chips.forEach(function (ch) {
        if (/\d/.test(ch)) codes = codes.concat(codesFor(ch));
        else HS.forEach(function (h) { if (h[1].toLowerCase().indexOf(ch.toLowerCase()) >= 0) codes.push(h[0]); });
      });
      if (chips.length && !codes.length) return { records: [], estimated: ESTIMATED.indexOf(p.country) >= 0 };
    }
    var key = [p.country, op, p.start, p.end].join('|');
    var r = rng(hash(key + '|' + codes.join(',')));
    if (!codes.length) {
      var pool = HS.slice();
      for (var k = 0; k < 7; k++) codes.push(pool.splice(Math.floor(r() * pool.length), 1)[0][0]);
    }
    codes = codes.filter(function (c, i) { return codes.indexOf(c) === i; });

    var locals = companies(p.country, 'local', 140);
    var foreigners = companies(p.country, 'foreign', 90);
    var partners = PARTNERS.filter(function (x) { return x[0] !== p.country; });
    var startParts = p.start.split('-').map(Number);
    var span = months(p.start, p.end);
    var count = Math.min(4000, Math.round((180 + r() * 700) * Math.sqrt(span) * Math.min(codes.length, 3) / 2));

    var records = [];
    var decl = null, declLeft = 0, declInfo = null;
    for (var i = 0; i < count; i++) {
      if (declLeft <= 0) {
        var co = locals[Math.min(locals.length - 1, Math.floor(Math.pow(r(), 2.2) * locals.length))];
        var m = Math.floor(r() * span);
        var y = startParts[0] + Math.floor((startParts[1] - 1 + m) / 12);
        var mo = (startParts[1] - 1 + m) % 12 + 1;
        var day = 1 + Math.floor(r() * 28);
        declInfo = {
          date: (day < 10 ? '0' : '') + day + '/' + (mo < 10 ? '0' : '') + mo + '/' + y,
          sort: y * 10000 + mo * 100 + day,
          customs: weighted(r, CUSTOMS.map(function (c, j) { return [c, CUSTOMS.length - j]; })),
          company: co,
          partner: weighted(r, partners),
          counterpart: foreigners[Math.floor(Math.pow(r(), 1.8) * foreigners.length)].name,
          route: weighted(r, ROUTES)
        };
        decl = digits(r, 12);
        declLeft = 1 + Math.floor(Math.pow(r(), 2) * 4);
      }
      declLeft--;
      var h = hsInfo(pick(r, codes));
      var qty = h[3] === 'UNITS' ? 1 + Math.floor(Math.pow(r(), 3) * 6)
        : h[3] === 'KILOGRAMS' ? Math.round(50 + Math.pow(r(), 2) * 24000)
        : Math.round(5 + Math.pow(r(), 2) * 3000);
      var unitPrice = h[4] + r() * (h[5] - h[4]);
      records.push({
        date: declInfo.date, sort: declInfo.sort, decl: decl, customs: declInfo.customs,
        companyId: declInfo.company.id, company: declInfo.company.name, partner: declInfo.partner,
        qty: qty, unit: h[3], hs: h[0], hsDesc: h[1], value: Math.round(qty * unitPrice * 100) / 100,
        product: (h[2] + ', ' + pick(r, ['model ', 'type ', 'grade ', 'ref. ']) + digits(r, 3) + pick(r, ['', ', new', ', brand new', ', packed'])).toUpperCase(),
        counterpart: declInfo.counterpart, route: declInfo.route, hs6: h[0].slice(0, 6), hs6Desc: h[1]
      });
    }

    // Company / country / brand criteria filter the generated records by name.
    if (crit !== 'HS Code' && chips.length) {
      var field = /Importer|Exporter/.test(crit) ? 'company' : /Country/.test(crit) ? 'partner' : 'counterpart';
      var needles = chips.map(function (c) { return c.toLowerCase(); });
      records = records.filter(function (rec) {
        var v = rec[field].toLowerCase();
        return needles.some(function (n) { return v.indexOf(n) >= 0; });
      });
    }
    records.sort(function (a, b) { return a.sort - b.sort; });
    return { records: records, estimated: ESTIMATED.indexOf(p.country) >= 0 };
  }

  // A few names a demo visitor can type into the company criteria and get results for.
  function exampleCompanies(country) {
    return companies(country, 'local', 140).slice(0, 5).map(function (c) { return c.name; });
  }

  window.ZMA_DATA = {
    countries: COUNTRIES,
    criteria: CRITERIA,
    columns: COLUMNS,
    hsCodes: HS.map(function (h) { return [h[0], h[1]]; }),
    search: search,
    demo: DEMO,
    isUnlocked: isUnlocked,
    exampleCompanies: exampleCompanies
  };
})();
