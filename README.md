# gentlemenproductions.co

The website of Gentlemen Productions & Co. GitHub Pages serves the `gh-pages` branch.

## Changing the site

The pages in the root, `commercials/`, `events/`, `nour-amr/`, `services/`, `studio/`, `contact/`, `filming-in-egypt/`, `questions/` and `work/` are **built**. Do not edit them by hand: the next build replaces them.

| To change | Edit |
| --- | --- |
| Words on a page | `src/views/<page>.html` |
| Menu, footer | `src/shell.html` |
| A project (title, stills, Vimeo link) | `data.js` |
| A project's own page (text, credits, search title) | `src/work.mjs` |
| Search titles, descriptions, company facts, founders | `src/seo.mjs` |
| Look and behaviour | `styles.css`, `app.js` |
| `*-egypt.html`, `*-cairo.html`, `ar/index.html` | directly, they are not built |

Then run (Node 18 or later, nothing to install):

    node tools/build.mjs            # writes every page, sitemap.xml, robots.txt and llms.txt
    node tools/build.mjs --check    # fails if a built page is out of date
    node tools/build.mjs --single out   # one-file preview in out/ (also copy img/ and assets/)

In `src/`, link to pages as `#studio`, `#contact`, `#work/barns`. The build turns those into real addresses.

A new project of ours needs three things: its entry in `data.js` with `"ours":true`, `"grp":"co"` and a `slug`; an entry in `src/work.mjs`; and a 1200x630 share picture at `img/og/<slug>.jpg`.
