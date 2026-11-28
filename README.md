# ZMA website

Static site for ZMA (a trading name of CORPCIO Global LLC): home page plus Terms of Service, Privacy Policy, Refund & Cancellation Policy and Privacy Choices / Opt-Out. Unlike the Corpcio site it is not for Stripe review, so it names no payment processor: payments are described as handled by "a secure payment provider". It is a copy of the Corpcio site (`corpcio-site`) with ZMA branding; legal text changes made in one are not carried to the other automatically.

## Fill in, build, upload

1. Company details live in `site.config.json`. Every empty field shows as a yellow `[placeholder]` on the pages.
2. `node build.mjs` writes the finished site to `dist/`. Run `node build.mjs --strict` for the final build; it refuses to build while any field is empty.
3. Commit **including `dist/`**. `dist/` is committed on purpose: the server only copies it and never needs Node.

Edit pages in `src/`, never in `dist/` (it is wiped on every build). `{{key}}` inserts a config value and `{{> name}}` inserts `src/partials/name.html`.

## Keep in mind

- The site sets no cookies and loads nothing from third parties. If you add analytics or embeds later, update the Privacy Policy's cookies section, and add a consent banner if visitors from the EU or UK are expected.

## Single-file version

`node build-single.mjs` (after `node build.mjs`) writes `zma-single.html`: the whole site in one self-contained file, with fonts, images, CSS and JS inlined. All five pages are inside it, and the address hash picks the page: `#terms`, `#privacy`, `#refunds`, `#privacy-choices` (home is the default). Sections on the legal pages are prefixed with their page, e.g. `#terms-disputes`. It doesn't need the `.htaccess` security headers to work, but it also doesn't get them unless it is served next to one that allows inline styles and scripts.

## Identity

Logo: the Z is drawn as a route from an origin (square) to a destination (yellow dot); `src/partials/mark.html`, favicon in `src/assets/icon.svg`. Colours: white and cool grey, petrol blue, crane yellow. Type: Big Shoulders Display for headlines, Schibsted Grotesk for text, both self-hosted.

## Tools on the home page

All in `src/assets/site.js`, all client-side: landed cost calculator and Incoterms® 2020 explorer (simplified seller/buyer cost split and risk point for all 11 rules). The container codes in the hero use valid ISO 6346 check digits.

## Enquiry form (Google Apps Script)

The contact form posts to a Google Apps Script web app that saves each enquiry to a Google Sheet and emails it to support@zma.app (Reply-To is the visitor). The script is `google-apps-script/Code.gs`.

1. In the Google account that should own the enquiries, create a Google Sheet (e.g. "ZMA enquiries").
2. Extensions → Apps Script. Replace the code with `google-apps-script/Code.gs` and save.
3. Deploy → New deployment → Web app. Execute as: **Me**. Who has access: **Anyone**. Deploy and approve the permissions (Google shows an "unverified app" warning for your own scripts: Advanced → Go to the project).
4. Copy the Web app URL (ends in `/exec`) into `formEndpoint` in `site.config.json`, then rebuild.

While `formEndpoint` is empty the form stays hidden and the email/phone/WhatsApp card shows instead. After changing the script, use Deploy → Manage deployments → Edit → New version so the URL stays the same. Notification emails are sent from the Google account that owns the script; a free Gmail account can send about 100 a day.
