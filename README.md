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

## Enquiry form (Google Apps Script)

The contact form posts to a Google Apps Script web app that saves each enquiry to a Google Sheet and emails it to support@zma.app (Reply-To is the visitor). The script is `google-apps-script/Code.gs`.

1. In the Google account that should own the enquiries, create a Google Sheet (e.g. "ZMA enquiries").
2. Extensions → Apps Script. Replace the code with `google-apps-script/Code.gs` and save.
3. Deploy → New deployment → Web app. Execute as: **Me**. Who has access: **Anyone**. Deploy and approve the permissions (Google shows an "unverified app" warning for your own scripts: Advanced → Go to the project).
4. Copy the Web app URL (ends in `/exec`) into `formEndpoint` in `site.config.json`, then rebuild.

While `formEndpoint` is empty the form stays hidden and the email/phone/WhatsApp card shows instead. After changing the script, use Deploy → Manage deployments → Edit → New version so the URL stays the same. A free Gmail account can send about 100 notification emails a day.

### Sending from support@zma.app

The notification is addressed **from** support@zma.app as well as to it, so it
files itself correctly in that inbox. Google will not let a script send as any
address it likes, so this only takes effect once support@zma.app is a verified
alias on the account the script runs as:

> Gmail → Settings → **Accounts and Import** → **Send mail as** → *Add another
> email address* → enter support@zma.app → confirm the code Google emails to it.

support@zma.app is a Namecheap hosting mailbox, so Gmail will ask for its SMTP
server: use the mail server from cPanel → Email Accounts → Connect Devices
(port 465, SSL), username support@zma.app and that mailbox's password.

Sending as the alias goes through `GmailApp` (`MailApp` has no `from` option),
which needs Gmail permission. After pasting the new Code.gs, run any function in
the Apps Script editor and approve the permissions, THEN deploy a new version.
Deploying first leaves the form refusing every visitor until someone approves.

Until the alias exists the script falls back to the account's own address and
logs a warning — the enquiry still arrives, it just shows the wrong sender.
Reply-To stays the visitor either way, so hitting Reply answers the person who
filled in the form.
