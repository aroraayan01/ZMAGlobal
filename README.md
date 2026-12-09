# ZMA website

Static site for ZMA (a trading name of CORPCIO Global LLC): home page plus Terms of Service, Privacy Policy, Refund & Cancellation Policy and Privacy Choices / Opt-Out. Unlike the Corpcio site it is not for Stripe review, so it names no payment processor: payments are described as handled by "a secure payment provider". It is a copy of the Corpcio site (`corpcio-site`) with ZMA branding; legal text changes made in one are not carried to the other automatically.

## Fill in, build, upload

1. Company details live in `site.config.json`. Every empty field shows as a yellow `[placeholder]` on the pages.
2. `node build.mjs` writes the finished site to `dist/`. Run `node build.mjs --strict` for the final build; it refuses to build while any field is empty.
3. Commit **including `dist/`**. `dist/` is committed on purpose: the server only copies it and never needs Node.

Edit pages in `src/`, never in `dist/` (it is wiped on every build). `{{key}}` inserts a config value and `{{> name}}` inserts `src/partials/name.html`.

## SEO

The searchable brand is **zmaconsulting**, set once as `seoBrand` in
`site.config.json`. It is what every `<title>` leads with, because the title
is the heading a search result shows. The pages themselves still say ZMA;
the Organization JSON-LD on the home page carries `alternateName:
"zmaconsulting"` so a search engine reads those as one company with two
names rather than a mismatch.

What is in place:

- A unique `<title>` and meta description per page.
- `rel="canonical"` and `og:url` on every page, written in that page's own
  `<head>` next to its title so the two cannot drift apart. The shared
  `partials/head.html` carries only the tags that are identical everywhere.
- JSON-LD on the home page: `Organization` + `WebSite`, joined by `@id`.
  There is deliberately no `Product`/`Offer` node — the plan price is quoted
  in the page copy, and markup that goes stale is worse than none.
- `sitemap.xml` with `<lastmod>`, filled in by `build.mjs` at build time.
- `login.html` is `noindex` and is **not** listed in `robots.txt`. Blocking it
  there would stop crawlers fetching it, so they would never see the noindex
  and the bare URL could still be indexed.

**Still missing: a share image.** There is no `og:image`, because the only
artwork in the repo is a 137x50 logo and both Facebook (1200x630) and X
(144x144 minimum) would reject it. `twitter:card` is therefore `summary`, not
`summary_large_image`. Add a 1200x630 PNG, point `og:image` at it and switch
the card type in the same change. The same 137x50 file is what the JSON-LD
`logo` points at; Google asks for at least 112px on the shorter side, so a
bigger logo export would help there too.

## Keep in mind

- The site sets no cookies and loads nothing from third parties. If you add analytics or embeds later, update the Privacy Policy's cookies section, and add a consent banner if visitors from the EU or UK are expected.

## Single-file version

`node build-single.mjs` (after `node build.mjs`) writes `zma-single.html`: the whole site in one self-contained file, with fonts, images, CSS and JS inlined. All five pages are inside it, and the address hash picks the page: `#terms`, `#privacy`, `#refunds`, `#privacy-choices` (home is the default). Sections on the legal pages are prefixed with their page, e.g. `#terms-disputes`. It doesn't need the `.htaccess` security headers to work, but it also doesn't get them unless it is served next to one that allows inline styles and scripts.

## Identity

Logo: the Z is drawn as a route from an origin (square) to a destination (yellow dot); `src/partials/mark.html`, favicon in `src/assets/icon.svg`. Colours: white and cool grey, petrol blue, crane yellow. Type: Big Shoulders Display for headlines, Schibsted Grotesk for text, both self-hosted.

## Tools on the home page

All in `src/assets/site.js`, all client-side: landed cost calculator and Incoterms® 2020 explorer (simplified seller/buyer cost split and risk point for all 11 rules). The container codes in the hero use valid ISO 6346 check digits.

## Enquiry form (send.php)

The contact form posts to `send.php` on the same website. It emails each enquiry **from support@zma.app to support@zma.app** through the zma.app mail server (`server198.web-hosting.com`, port 465, SSL), with Reply-To set to the visitor, and appends it to `enquiries.csv`. No Google or other outside service is involved.

Setting it up on the server (needs PHP 8):

1. Upload `dist/` as usual; `send.php` is part of it.
2. Copy `zma-mail.sample.php` to `zma-mail.php` **one folder above the website folder** (for a site in `/home/USER/public_html`, that is `/home/USER/zma-mail.php`) and put the support@zma.app mailbox password in it. It is never inside the website folder and is not in git.
3. Open `https://YOUR-SITE/send.php` in a browser: `{"ok":true,...}` means it found the settings; `not_configured` means it did not.
4. Send one test enquiry from the site and check it arrives in support@zma.app.

Enquiries and the rate-limit file are kept in `zma-form-data/` next to `zma-mail.php` (change with `data_dir`). Spam protection: a hidden honeypot field, a 3-second minimum fill time, 3 per email address and 60 in total per hour, and posts from other websites are refused. If the email cannot be sent the visitor is told to call, WhatsApp or email instead, and the enquiry is still in `enquiries.csv`; the reason is in the PHP error log.

The single-file version (`zma-single.html`) has no server to post to, so it shows the email/phone/WhatsApp card instead of the form. If `formEndpoint` is left empty, the website does the same.
