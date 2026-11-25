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

The brand is "ZMA" spelt in the International Code of Signals: Z (Zulu: yellow top, blue fly, red bottom, black hoist), M (Mike: blue with a white saltire) and A (Alfa: white and blue swallowtail). The logo is `src/partials/mark.html` (inline SVG, so no image files); the favicon is the Zulu flag. The palette comes from the flags (see the `:root` colours in `site.css`). Type is Archivo (variable, wide "expanded" cuts for display) with IBM Plex Mono for labels, both self-hosted.
