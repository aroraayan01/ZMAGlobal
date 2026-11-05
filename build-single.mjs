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
    const [file, hash] = href.split('#');
    const target = file ? pageId[file] : currentId;
    if (!target) return m;
    if (!hash) return `href="#${target}"`;
    return `href="#${prefix(target)}${hash}"`;
  });
}

const index = read('index.html');
const header = index.match(/<a class="skip"[\s\S]*?<\/header>/)[0];
const footer = index.match(/<footer>[\s\S]*?<\/footer>/)[0];

let css = read('assets/site.css')
  .replace(/url\("fonts\/([\w-]+\.woff2)"\)/g, (_, f) => `url("${dataUri(`assets/fonts/${f}`, 'font/woff2')}")`)
  // One copy of the photo is enough for both the hero and the fees band.
  .replace(/url\("\.\.\/img\/globe(-900)?\.jpg"\)/g, () => 'url("__GLOBE__")');
css = css.split('__GLOBE__').join(dataUri('img/globe.jpg', 'image/jpeg'));
css += '\n.page[hidden] { display: none !important; }\n';

const logo = dataUri('img/zma-logo.png', 'image/png');
const icon = dataUri('assets/icon.svg', 'image/svg+xml');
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
    // Changing page jumps straight there. Within the same page the browser has already
    // scrolled to the section itself; a link to the page as a whole goes back to its top.
    if (target && target !== page) { if (switching) target.scrollIntoView({ behavior: 'instant' }); }
    else window.scrollTo({ top: 0, behavior: switching ? 'instant' : 'auto' });
  }
  // A link to the hash already in the address bar fires no hashchange, so route it by hand.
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
<link rel="icon" type="image/svg+xml" href="${icon}">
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
`.split('src="img/zma-logo.png"').join(`src="${logo}"`);

fs.writeFileSync(out, doc);
console.log(`Wrote ${out} (${Math.round(doc.length / 1024)} KB)`);
