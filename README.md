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

## Free demo account (demo/)

`zmaglobal.app/demo/` is a working copy of the ZMA search platform with real data: one month for a few countries (each country/operation can cover a different month, e.g. US exports are December 2025). Everything else is shown as locked ("Global Plan"), and every Global Plan link goes to the enquiry form.

- **Sign-up first.** Visitors fill in name, company, email (phone and country optional) and type a 5-digit code shown as a picture (light protection against casual bots, not a real CAPTCHA). We then email them a 6-digit code (valid 10 minutes, 5 tries, up to 3 new codes); typing it in confirms the address and opens the demo. Each confirmed sign-up is saved in `zma_demo_leads` and emailed to support@zma.app (Reply-To the visitor). If that email has signed up before, the subject starts "REPEAT demo sign-up (2nd time, not a new lead)" and the email gives the first and previous dates. Both emails go through `mailer.php`, which `send.php` uses too, with the settings in `zma-mail.php`.
- **1 hour.** A demo session lasts 1 hour from sign-up (`DEMO_MINUTES` in `lib.php`). There is no visible countdown; afterwards the server refuses searches and the page says the session has ended. Filling in the form again starts a new one.
- **Limits.** Visitors see summaries and rankings for a whole search but can page through only the first 1,000 rows (`MAX_ROWS` in `api.php`), at most 100 at a time; each IP gets 150 requests per 5 minutes and 10 sign-up attempts an hour. Downloads and exports are disabled.
- **Files.** `src/demo/index.php` is the page and the sign-up form, `api.php` does the searching, `lib.php` is shared, `demo.js` / `demo.css` are the front end. PHP 8 with `pdo_mysql`.
- **Database.** MySQL. Connection details go in `zma-demo-db.php` **outside the website folder**, next to `zma-mail.php` (template: `zma-demo-db.sample.php`). The demo keeps a small cache in a `zma-demo-cache` folder next to it, which the web server must be able to write to. All tables start with `zma_demo_`.
- The free countries, operations and months come from the database itself, so new data unlocks itself. The data table shows only the platform's columns that a country's files actually have. Data without values (US exports) is ranked by number of records.

### Loading or updating the data

1. Put the spreadsheets in one folder and build the data file:
   `php tools/import.php <folder of .xlsx files> zma-demo.sqlite`
   Files are recognised by name: the country (SRI LANKA, BANGLADESH, PHILIPPINES, MEXICO, USA), IMP or EXP, and the month (e.g. `ALL EXP USA DEC 2025-1.xlsx`). Several files for one country and operation are combined. Each country's columns are mapped to the platform's in `$MAPPERS` in `tools/import.php`; a new country needs a mapper there. Contact details (emails, phone numbers, street addresses) are never imported. Sri Lankan values are converted to USD at approximate rates (`FX`).
2. Turn it into MySQL import files: `php tools/export-mysql.php zma-demo.sqlite <output folder>`. This writes `zma-demo-01.sql.gz`, `zma-demo-02.sql.gz`, ... (about 15 MB each).
3. In phpMyAdmin, select the database and import the parts **in order** (Import tab, one file at a time). Part 01 replaces the old demo tables (not the sign-ups); the last part adds the indexes and takes the longest.
4. Optional: `php demo/api.php warm` from the website folder pre-computes each country's default search.
