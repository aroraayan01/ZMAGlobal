# ZMA website

Static site for ZMA (a trading name of CORPCIO Global LLC): home page plus Terms of Service, Privacy Policy, Refund & Cancellation Policy and Privacy Choices / Opt-Out, built for Stripe account review. It is a copy of the Corpcio site (`corpcio-site`) with ZMA branding; legal text changes made in one are not carried to the other automatically.

## Fill in, build, upload

1. Company details live in `site.config.json`. Every empty field shows as a yellow `[placeholder]` on the pages.
2. `node build.mjs` writes the finished site to `dist/`. Run `node build.mjs --strict` for the final build; it refuses to build while any field is empty.
3. Commit **including `dist/`**. `dist/` is committed on purpose: the server only copies it and never needs Node.

Edit pages in `src/`, never in `dist/` (it is wiped on every build). `{{key}}` inserts a config value and `{{> name}}` inserts `src/partials/name.html`.

## Keep the site and Stripe consistent

- The legal name, address and support email must match what is entered in the Stripe account.
- Set the Stripe statement descriptor to the `statementDescriptor` value (`ZMA CONSULTING`); the site tells customers that is what their statement will show. Stripe needs 5–22 characters, so plain "ZMA" is too short.
- The site sets no cookies and loads nothing from third parties. If you add analytics or embeds later, update the Privacy Policy's cookies section, and add a consent banner if visitors from the EU or UK are expected.
