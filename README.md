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

In `src/`, link to pages as `#studio`, `#contact`, `#work/barns`, and to a place on a page as `#studio#nour-amr`. The build turns those into real addresses (`/studio/#nour-amr`).

A new project of ours needs three things: its entry in `data.js` with `"ours":true`, `"grp":"co"` and a `slug`; an entry in `src/work.mjs`; and a 1200x630 share picture at `img/og/<slug>.jpg`.

## Home page films

The films at the top of the home page are `hero` in `data.js`, in the order they play. Each has `k` (its pictures are
`img/h3/<k>-{1280,1920,2560,p720,p1080,t}.webp`; `-t` is the picture in the strip), `vm.id` (the Vimeo film), and may have:
`vm.c` (zoom so burnt-in black bars never show), `vm.end` (go back to the start at this second), `ms` (time on screen,
default 8.75 s), `tall` (a vertical film, shown only on phones held upright), `keep` (keep its player while other films
are up) and `case` (the project that "View the work" opens). A slide's time only starts once its film is playing.
Change a picture under a new name: Pages caches pictures for 10 minutes.
