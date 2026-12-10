// Bundles the built site (dist/) into ONE self-contained HTML file: zma-single.html.
// All five pages live in it; a tiny router shows one at a time (#terms, #privacy, ...).
// Fonts, images, CSS and JS are inlined, so the file works on its own.
// Run `node build.mjs` first, then `node build-single.mjs`.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const dist = path.join(root, 'dist');
const out = path.join(root, 'zma-single.html');
const config = JSON.parse(fs.readFileSync(path.join(root, 'site.config.json'), 'utf8'));
const read = p => fs.readFileSync(path.join(dist, p), 'utf8');
const dataUri = (p, type) => `data:${type};base64,${fs.readFileSync(path.join(dist, p)).toString('base64')}`;

// Page file -> id of its wrapper in the single file. Home keeps its section ids as they are;
// the other pages get their ids prefixed, because several pages reuse ids like "contact".
const pages = [
  ['index.html', 'home'],
  ['terms.html', 'terms'],
  ['privacy.html', 'privacy'],
  ['refunds.html', 'refunds'],
  ['privacy-choices.html', 'privacy-choices'],
];
const pageId = Object.fromEntries(pages);
const prefix = id => (id === 'home' ? '' : `${id}-`);

// Rewrite links between pages into in-file hashes.
function fixLinks(html, currentId) {
  return html.replace(/href="([^"]*)"/g, (m, href) => {
    if (/^(https?:|mailto:|tel:)/.test(href)) return m;
    // The demo is a separate app that only exists on the live site.
    if (href.startsWith('demo/')) return `href="https://${config.domain}/${href}"`;
    const [file, hash] = href.split('#');
    const target = file ? pageId[file] : currentId;
    if (!target) return m;
    if (!hash) return `href="#${target}"`;
    return `href="#${prefix(target)}${hash}"`;
  });
}

const index = read('index.html');
const header = index.match(/<a class="skip"[\s\S]*?<\/header>/)[0];
const footer = index.match(/<footer[\s\S]*?<\/footer>/)[0];

// The identity is all inline SVG, so fonts are the only binary assets to inline.
let css = read('assets/site.css')
  .replace(/url\("fonts\/([\w-]+\.woff2)"\)/g, (_, f) => `url("${dataUri(`assets/fonts/${f}`, 'font/woff2')}")`);
css += '\n.page[hidden] { display: none !important; }\n';

const icon = dataUri('assets/icon.png', 'image/png');
const js = read('assets/site.js');

const sections = pages.map(([file, id]) => {
  const html = read(file);
  const title = html.match(/<title>([^<]*)<\/title>/)[1];
  let body = html.match(/<main id="main">([\s\S]*?)<\/main>/)[1];
  // site.js finds these two by their exact ids, so they keep them (they are unique anyway).
  const keep = new Set(['gpc-status', 'privacy-request']);
  if (prefix(id)) body = body.replace(/\sid="([^"]+)"/g, (m, x) => (keep.has(x) ? m : ` id="${prefix(id)}${x}"`));
  body = fixLinks(body, id);
  return `<div class="page" id="${id}" data-title="${title}"${id === 'home' ? '' : ' hidden'}>\n${body}\n</div>`;
}).join('\n\n');

const description = index.match(/<meta name="description" content="([^"]*)">/)[1];
const homeTitle = index.match(/<title>([^<]*)<\/title>/)[1];

const router = `
(function () {
  var pages = [].slice.call(document.querySelectorAll('.page'));
  var home = document.getElementById('home');
  var current = null;
  function route() {
    var id = decodeURIComponent(location.hash.slice(1));
    var target = id ? document.getElementById(id) : null;
    var page = target ? (target.classList.contains('page') ? target : target.closest('.page')) : home;
    if (!page) { page = home; target = null; }
    var switching = page !== current;
    current = page;
    pages.forEach(function (p) { p.hidden = p !== page; });
    document.title = page.getAttribute('data-title');
    page.querySelectorAll('.reveal').forEach(function (el) { el.classList.add('in'); });
    if (target && target !== page) { if (switching) target.scrollIntoView({ behavior: 'instant' }); }
    else window.scrollTo({ top: 0, behavior: switching ? 'instant' : 'auto' });
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href^="#"]');
    if (a && a.getAttribute('href') === location.hash) { e.preventDefault(); current = null; route(); }
  });
  addEventListener('hashchange', route);
  route();
})();`;

const doc = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${homeTitle}</title>
<meta name="description" content="${description}">
<link rel="icon" type="image/png" href="${icon}">
<style>
${css}
</style>
</head>
<body>
${fixLinks(header.replace('href="#main"', 'href="#home"'), 'home')}

<main id="main">
${sections}
</main>

${fixLinks(footer.replace(/<script[^>]*><\/script>/, ''), 'home')}
<script>
${js}
${router}
</script>
</body>
</html>
`.replace(/src="img\/([\w.-]+\.png)"/g, (_, f) => `src="${dataUri(`img/${f}`, 'image/png')}"`)
  // send.php only exists on the web server. A file opened on its own has nowhere to post,
  // so it shows the email / phone / WhatsApp card instead of a form that would fail.
  .replace(/data-endpoint="(?!https?:)[^"]*"/g, 'data-endpoint=""');

fs.writeFileSync(out, doc);
console.log(`Wrote ${out} (${Math.round(doc.length / 1024)} KB)`);
