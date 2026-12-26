#!/usr/bin/env node
// Builds every page of gentlemenproductions.co from src/ and data.js. No dependencies.
//   node tools/build.mjs                   write the site into the repository
//   node tools/build.mjs --check           fail if the built pages are out of date
//   node tools/build.mjs --single <dir>    one self-contained index.html (pages switch by #hash), for a private preview
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { SITE, NAME, INDEXNOW_KEY, GA, PAGES, STANDALONE, SERVICES, org, people } from '../src/seo.mjs';
import WORK from '../src/work.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const CHECK = args.includes('--check');
const SINGLE = args.includes('--single') ? args[args.indexOf('--single') + 1] : null;
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const sandbox = { window: {} }; vm.runInNewContext(read('data.js'), sandbox);
const D = sandbox.window.GP;
const byId = Object.fromEntries(D.cases.map(c => [c.id, c]));
const V = crypto.createHash('sha1').update(read('styles.css') + read('app.js') + read('data.js')).digest('hex').slice(0, 8);

/* ---------- small helpers ---------- */
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const pad = n => String(n).padStart(2, '0');
const CAT = { ad: 'Commercial', event: 'Live event', film: 'Film', place: 'Location' };
const alt = (c, g) => g.alt || c.title + ', ' + g.cap;
const roleSpans = r => (r || '').split(' · ').map(t => `<span class="rl">${esc(t)}</span>`).join('');
const parentOf = c => (c.cat === 'event' ? 'events' : 'commercials');
const workPath = c => '/work/' + c.slug + '/';
const caseHref = (c, view) => (c.slug ? '#work/' + c.slug : '#' + view); // "#…" links become real addresses in finish()

/* ---------- lists (order used on the pages) ---------- */
const AD_ORDER = ['finish-bosch', 'district-5', 'barns', 'il-monte-galala', 'nadec', 'gl-vodafone', 'asar', 'majhool', 'finish-hygiene', 'strepsils', 'ghaba', 'mazloum'];
const NOUR_ORDER = ['el-abd', 'hdb', 'helw-el-sham', 'halwani', 'mena-house', 'badr', 'contact', 'tmg-privado', 'toyota', 'valu', 'didi', 'sprite', 'we-akram', 'iwd', 'skydive', 'khufu', 'bos-ya-kbeer', 'nmec', 'mcit'];
const ordered = (order, ok) => { const l = order.map(i => byId[i]).filter(c => c && ok(c)); D.cases.forEach(c => { if (ok(c) && !l.includes(c)) l.push(c); }); return l; };
const ADS = ordered(AD_ORDER, c => c.grp === 'co' && c.cat !== 'event');
const EVENTS = D.cases.filter(c => c.grp === 'co' && c.cat === 'event');
const NOUR_MEGA = D.cases.filter(c => c.grp !== 'co' && c.mega);
const NOUR = ordered(NOUR_ORDER, c => c.grp !== 'co' && !c.mega);
const OURS = [...ADS, ...EVENTS];

/* ---------- pieces ---------- */
function featured() {
  return D.featured.filter(f => byId[f.case]).map((f, i, all) => {
    const c = byId[f.case];
    return `
      <a class="sel-card" href="${caseHref(c, 'commercials')}" data-case="${c.id}" data-cursor="Open" data-reveal aria-label="${esc(c.title)}. ${esc(f.role)}. Open the case"><div class="sc-media"${f.vm ? ` data-vm="${f.vm.id}"${f.vm.c ? ` data-vc="${f.vm.c}"` : ''}${f.vm.t ? ` data-vt="${f.vm.t}"` : ''}` : ''}><img src="img/c2/${f.img}-800.webp" srcset="img/c2/${f.img}-800.webp 800w, img/c2/${f.img}-1600.webp 1600w" sizes="(max-width: 820px) 100vw, 50vw" width="1600" height="900" alt="${esc(f.alt || c.title + ', film still')}" loading="lazy" decoding="async"><span class="sc-kind mono">${CAT[c.cat]}</span><span class="sc-n mono">${pad(i + 1)} / ${pad(all.length)}</span></div><div class="sc-body"><h3>${esc(c.title)}</h3><p class="sc-role"><b>${esc(f.role)}</b><span class="mono">${esc(f.w)}</span></p></div></a>`;
  }).join('') + '\n    ';
}
const PATTERN = [' w8', ' tall', '', '', '', ' w6', ' w6'];
function card(c, i, view, { overlay = true, cls = PATTERN[i % 7] } = {}) {
  const g = c.imgs[0]; const flips = overlay ? c.imgs.slice(1, 4).map(x => x.src).join('|') : '';
  const meta = [...new Set((c.kind + (c.meta && !/^Commercial$/.test(c.meta) ? ' · ' + c.meta : '')).split(' · '))].join(' · ');
  return `
      <a class="card${cls}" href="${caseHref(c, view)}"${overlay ? ` data-case="${c.id}"` : ''} data-cat="${c.cat}" data-cursor="Open" aria-label="${esc(c.title)}, ${CAT[c.cat]}${c.role ? '. ' + esc(c.role) : ''}. Open the case"><div class="card-media"${flips ? ` data-flips="${flips}"` : ''}><img src="${g.src}" width="${g.w}" height="${g.h}" alt="${esc(alt(c, g))}" loading="lazy" decoding="async"><span class="card-tag mono">${CAT[c.cat]}</span><span class="card-rec mono">● ${c.imgs.length} ${c.imgs.length === 1 ? 'frame' : 'frames'}</span></div><div class="card-body"><div><h3>${esc(c.title)}</h3><p class="c-kind mono">${esc(meta)}</p>${c.role ? `<p class="c-kind mono c-role${c.ours ? ' is-ours' : ''}">${roleSpans(c.role)}</p>` : ''}${c.credit && !c.ours ? `<p class="c-kind mono c-with">With ${esc(c.credit)}</p>` : ''}</div><span class="c-n mono">${pad(i + 1)}</span></div></a>`;
}
const cards = (list, view) => list.map((c, i) => card(c, i, view)).join('') + '\n      ';
function panels(list, view) {
  return list.map((c, i) => {
    const g = c.imgs[0]; const n = c.imgs.length;
    const src = c.cover ? `src="${c.cover}-1920.webp" srcset="${c.cover}-1280.webp 1280w, ${c.cover}-1920.webp 1920w, ${c.cover}-2560.webp 2560w" sizes="100vw"` : `src="${g.src}"`;
    const open = `Open the case (${n} ${n === 1 ? 'frame' : 'frames'})<span class="arr" aria-hidden="true">→</span>`;
    return `
        <article class="panel"><figure><picture>${c.coverP ? `<source media="(orientation: portrait) and (max-width: 900px)" srcset="${c.coverP}">` : ''}<img ${src} alt="${esc(alt(c, g))}" loading="${i < 1 && !SINGLE ? 'eager' : 'lazy'}" decoding="async"></picture></figure><div class="panel-copy"><div><p class="panel-n">${pad(i + 1)} / ${pad(list.length)} · ${esc(c.kind)}</p><h3>${esc(c.title)}</h3>${c.ar ? `<p class="p-ar" lang="ar" dir="rtl">${esc(c.ar)}</p>` : ''}</div><div><p class="p-meta mono">${esc(c.meta)}</p>${c.blurb ? `<p class="p-blurb">${esc(c.blurb)}</p>` : ''}${c.role ? `<p class="p-credit mono c-role">${roleSpans(c.role)}</p>` : ''}${c.credit ? `<p class="p-credit mono">With ${esc(c.credit)}</p>` : ''}${c.slug
      ? `<a class="open-btn" href="${caseHref(c, view)}" data-case="${c.id}" data-cursor="Open">${open}</a>`
      : `<button class="open-btn" type="button" data-case="${c.id}" data-cursor="Open">${open}</button>`}</div></div></article>`;
  }).join('') + '\n      ';
}
const onset = () => D.bts.map(b => `<figure class="frame"><img src="${b.src}" alt="${esc(b.title + ', ' + b.cap.toLowerCase())}" width="${b.w}" height="${b.h}" loading="lazy" decoding="async" draggable="false"><figcaption class="mono"><b>${esc(b.title)}</b>${esc(b.cap)}</figcaption></figure>`).join('');
const marquee = (kicker, names) => `<div class="mq-track"><span class="mq-kicker">${kicker}</span>${names.map((n, i) => (i % 3 === 1 ? `<em>${esc(n)}</em>` : `<span>${esc(n)}</span>`) + '<i></i>').join('')}</div>`;
const FILL = {
  featured, commercials: () => cards(ADS, 'commercials'), eventPanels: () => panels(EVENTS, 'events'), eventCount: () => pad(EVENTS.length),
  nourPanels: () => panels(NOUR_MEGA, 'nour'), nourCount: () => pad(NOUR_MEGA.length), nourCards: () => cards(NOUR, 'nour'), onset,
  clients: () => marquee('Brands', D.clients), agencies: () => marquee('Agencies', D.agencies), houses: () => marquee('Production houses', D.houses)
};
const viewHtml = k => read(`src/views/${PAGES[k].file || k}.html`).replace(/\{\{(\w+)\}\}/g, (m, n) => FILL[n]());

/* ---------- a page for each project ---------- */
const secs = n => (n >= 120 ? Math.round(n / 60) + ' minutes' : n + ' seconds');
const vid = c => c.vimeo && c.vimeo.replace(/\D+/g, '');
function workView(c) {
  const w = WORK[c.id]; const up = parentOf(c);
  const facts = [...w.facts, ['Production', c.role]];
  if (w.film && !w.facts.some(f => f[0] === 'Length')) facts.push(['Film', secs(w.film.secs)]);
  const same = (up === 'events' ? EVENTS : ADS); const at = same.indexOf(c);
  // a stand-in title card (ph) waits for real stills: the project page shows the film alone until they come
  const shots = c.imgs.filter(g => !g.ph);
  const more = [1, 2, 3].map(k => same[(at + k) % same.length]);
  const film = vid(c) ? `
  <section class="wp-film" data-tone="dark" aria-label="The film">
    <div class="wrap"><div class="wp-player${w.film.tall ? ' is-tall' : ''}"><iframe src="https://player.vimeo.com/video/${vid(c)}?dnt=1&amp;title=0&amp;byline=0&amp;portrait=0" title="${esc(w.name)}, the film" loading="lazy" allow="fullscreen; picture-in-picture" allowfullscreen></iframe></div></div>
  </section>` : '';
  return `<div class="view" data-view="work">
  <header class="page-head" data-tone="light">
    <div class="wrap">
      <p class="label mono"><a class="wp-up" href="#${up}">${PAGES[up].name}</a></p>
      <h1 class="h1 wp-h1" data-split>${esc(c.title)}</h1>
      ${c.ar ? `<p class="wp-ar" lang="ar" dir="rtl">${esc(c.ar)}</p>` : ''}
    </div>
  </header>${film}
  <section class="wp-body" data-tone="light">
    <div class="wrap wp-cols">
      <div class="wp-text">${w.text.map(p => `<p>${esc(p)}</p>`).join('')}</div>
      <dl class="wp-facts">${facts.map(([k, v]) => `<div><dt class="mono">${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
    </div>
    ${shots.length ? `<div class="wrap wp-shots${shots[0].h > shots[0].w ? ' is-tall' : ''}">${shots.map((g, i) => `
      <figure><img src="${g.src}" width="${g.w}" height="${g.h}" alt="${esc(alt(c, g))}" loading="${i || film ? 'lazy' : 'eager'}" decoding="async"><figcaption class="mono">${esc(g.cap)}</figcaption></figure>`).join('')}
    </div>` : ''}
  </section>
  <section class="work wp-more" data-tone="light" aria-labelledby="more-${c.slug}">
    <div class="wrap">
      <div class="sec-head"><h2 class="h2" id="more-${c.slug}" data-split>More <em>work.</em></h2><a class="more mono" href="#${up}" data-cursor="Go">${PAGES[up].name} <span aria-hidden="true">→</span></a></div>
      <div class="grid">${more.map((m, i) => card(m, i, up, { overlay: false, cls: '' })).join('')}
      </div>
    </div>
  </section>
  <section class="cta" data-tone="light">
    <div class="wrap cta-in">
      <h2 class="h2" data-split>Got a brief? <em>Let’s make it.</em></h2>
      <a class="send" href="#contact" data-cursor="Go"><span>Start a project</span><span class="arr" aria-hidden="true">→</span></a>
    </div>
  </section>
</div>
`;
}

/* ---------- structured data ---------- */
const iso = n => 'PT' + (n >= 60 ? Math.floor(n / 60) + 'M' : '') + (n % 60 ? (n % 60) + 'S' : '');
const ORG = { '@id': SITE + '/#organization' };
const crumbs = list => ({ '@type': 'BreadcrumbList', itemListElement: [['Home', '/'], ...list].map(([name, p], i) => ({ '@type': 'ListItem', position: i + 1, name, item: SITE + p })) });
const webPage = (p, extra = {}) => ({ '@type': p.type, '@id': SITE + p.path + '#page', url: SITE + p.path, name: p.title, description: p.desc, inLanguage: 'en', isPartOf: { '@id': SITE + '/#website' }, about: ORG, ...extra });
const itemList = list => ({ '@type': 'ItemList', numberOfItems: list.length, itemListElement: list.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: WORK[c.id].name, url: SITE + workPath(c) })) });
const qaFrom = html => [...html.matchAll(/<article class="qa">\s*<h2>([\s\S]*?)<\/h2>\s*<p>([\s\S]*?)<\/p>/g)].map(m => m.slice(1).map(t => t.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').trim()));
function graph(k, html) {
  const p = PAGES[k]; const g = [org()];
  if (k === 'home' || k === 'studio') g.push(...people());
  if (k === 'home') g.push({ '@type': 'WebSite', '@id': SITE + '/#website', url: SITE + '/', name: NAME, inLanguage: 'en', publisher: ORG }, webPage(p));
  else g.push(crumbs([[p.name, p.path]]));
  if (k === 'commercials') g.push(webPage(p, { mainEntity: itemList(ADS) }));
  if (k === 'events') g.push(webPage(p, { mainEntity: itemList(EVENTS) }));
  if (k === 'nour') g.push(...people().slice(0, 1), webPage(p, { about: { '@id': SITE + '/studio/#nour-amr' } }));
  if (k === 'services') g.push(webPage(p), ...SERVICES.map(s => ({ '@type': 'Service', name: s, provider: ORG, areaServed: { '@type': 'Country', name: 'Egypt' }, url: SITE + p.path })));
  if (k === 'studio' || k === 'contact') g.push(webPage(p));
  if (k === 'guide' || k === 'questions') g.push(webPage(p, { '@type': k === 'questions' ? 'FAQPage' : 'WebPage', ...(k === 'questions' ? { mainEntity: qaFrom(html).map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) } : { author: ORG, publisher: ORG, lastReviewed: (html.match(/<time datetime="([\d-]+)"/) || [])[1] }) }));
  return g;
}
const codown = c => ((c.role || '').match(/Co-produced with (.+)$/) || [])[1];
const DIRECTOR = w => (w.facts.find(f => f[0] === 'Director') || [])[1];
function workGraph(c) {
  const w = WORK[c.id]; const url = SITE + workPath(c); const up = parentOf(c); const co = codown(c);
  const prod = co ? [ORG, { '@type': 'Organization', name: co }] : ORG;
  const real = c.imgs.filter(g => !g.ph);
  const base = { name: w.name, description: w.desc, url, ...(real.length ? { image: real.map(g => SITE + '/' + g.src) } : {}), ...(w.place ? { contentLocation: { '@type': 'Place', name: w.place } } : {}) };
  const main = vid(c)
    ? { '@type': 'VideoObject', '@id': url + '#film', ...base, thumbnailUrl: [`${SITE}/img/og/${c.slug}.jpg`], uploadDate: w.film.date + 'T00:00:00+02:00', duration: iso(w.film.secs), embedUrl: 'https://player.vimeo.com/video/' + vid(c), productionCompany: prod, ...(DIRECTOR(w) ? { director: { '@type': 'Person', name: DIRECTOR(w) } } : {}), publisher: ORG }
    : { '@type': 'CreativeWork', '@id': url + '#work', ...base, creator: prod };
  return [org(), crumbs([[PAGES[up].name, PAGES[up].path], [c.title, workPath(c)]]), { '@type': 'WebPage', '@id': url + '#page', url, name: w.title, description: w.desc, inLanguage: 'en', isPartOf: { '@id': SITE + '/#website' }, mainEntity: { '@id': main['@id'] } }, main];
}

/* ---------- the head of each page ---------- */
const FONTS = 'https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;1,400;1,500&family=Jost:ital,wght@0,300;0,400;0,500;0,600;1,400&family=Alexandria:wght@300;400;500&display=swap';
const gaTag = `<!-- Google Analytics | Gentlemen Productions & Co. -->
<script>
  window.dataLayer = window.dataLayer || [];
  function gtag(){dataLayer.push(arguments);}
  gtag('consent', 'default', {
    analytics_storage: 'denied', ad_storage: 'denied',
    ad_user_data: 'denied', ad_personalization: 'denied'
  });
  gtag('js', new Date());
  gtag('config', '${GA}', {
    allow_google_signals: false,
    allow_ad_personalization_signals: false
  });
</script>
<script async src="https://www.googletagmanager.com/gtag/js?id=${GA}"></script>`;
const OLD_LINKS = `<script>/* old #page links go to the page's own address */
(function(r){if(r)location.replace('/'+r+'/')})({commercials:'commercials',work:'commercials',events:'events',nour:'nour-amr',stills:'nour-amr',services:'services',studio:'studio',contact:'contact'}[location.hash.slice(1)])</script>`;
function head({ title, desc, url, og, ogAlt, ogType = 'website', ld, home, film, robots = 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1' }) {
  const h0 = D.hero[0].k;
  return `<!-- Built by tools/build.mjs. Do not edit this file: change src/ or data.js, then run "node tools/build.mjs". -->
<meta charset="utf-8">${home ? '\n' + OLD_LINKS : ''}
${gaTag}
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="theme-color" content="#111111">
<meta name="robots" content="${robots}">${url ? `
<link rel="canonical" href="${url}">${home ? `
<link rel="alternate" hreflang="en" href="${SITE}/">
<link rel="alternate" hreflang="ar" href="${SITE}/ar/">
<link rel="alternate" hreflang="x-default" href="${SITE}/">` : ''}
<meta property="og:type" content="${ogType}">
<meta property="og:site_name" content="${esc(NAME)}">
<meta property="og:locale" content="en_US">
<meta property="og:url" content="${url}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${SITE}/img/og/${og}.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(ogAlt)}">
<meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">
${JSON.stringify({ '@context': 'https://schema.org', '@graph': ld }, null, 1).replace(/</g, '\\u003c')}
</script>` : ''}${home || film ? `
<link rel="preconnect" href="https://player.vimeo.com">` : ''}${home ? `
<link rel="preload" href="https://player.vimeo.com/api/player.js" as="script">
<link rel="preconnect" href="https://f.vimeocdn.com">
<link rel="preconnect" href="https://i.vimeocdn.com">
<link rel="preconnect" href="https://vod-adaptive-ak.vimeocdn.com" crossorigin>
<link rel="preload" as="image" media="(orientation: portrait) and (max-width: 900px)" imagesrcset="img/h3/${h0}-p720.webp 720w, img/h3/${h0}-p1080.webp 1080w" imagesizes="100vw" fetchpriority="high">
<link rel="preload" as="image" media="not all and (orientation: portrait) and (max-width: 900px)" imagesrcset="img/h3/${h0}-1280.webp 1280w, img/h3/${h0}-1920.webp 1920w, img/h3/${h0}-2560.webp 2560w" imagesizes="100vw" fetchpriority="high">` : ''}
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="${FONTS}" rel="stylesheet">
<link rel="icon" href="assets/icon.svg" type="image/svg+xml">
<link rel="icon" href="assets/icon-32.png" sizes="32x32" type="image/png">
<link rel="apple-touch-icon" href="assets/icon-180.png">
<link rel="stylesheet" href="styles.css?v=${V}">
<noscript><style>.loader{display:none}body.is-loading{overflow:auto}[data-reveal]{opacity:1;transform:none}</style></noscript>`;
}

/* ---------- links: "#studio" in src/ becomes "/studio/" on the site ("#studio#nour-amr" becomes "/studio/#nour-amr");
   files get addresses from the root ---------- */
const ROUTE = { ...Object.fromEntries(Object.entries(PAGES).map(([k, p]) => [k, p.path])), 'filming-in-egypt': '/filming-in-egypt/', ...Object.fromEntries(OURS.map(c => ['work/' + c.slug, workPath(c)])) };
function finish(html) {
  return html
    .replace(/href="#([a-z0-9/-]+)(#[a-z0-9-]+)?"/g, (m, k, f) => (ROUTE[k] ? `href="${ROUTE[k]}${f || ''}"` : m))
    .replace(/\b(src|href)="(img|assets|ar)\//g, '$1="/$2/')
    .replace(/\b(src|href)="((?:styles\.css|app\.js|data\.js)\?|[a-z-]+\.html")/g, '$1="/$2')
    .replace(/\b((?:image)?srcset)="([^"]+)"/g, (m, a, v) => `${a}="${v.replace(/(^|,\s*)img\//g, '$1/img/')}"`)
    .replace(/url\(img\//g, 'url(/img/');
}
const shell = read('src/shell.html');
const page = (headHtml, views, attrs) => shell.replace('{{htmlAttrs}}', () => attrs).replace('{{head}}', () => headHtml).replace('{{views}}', () => views).replace(/\{\{v\}\}/g, V);

/* ---------- single-file preview ---------- */
if (SINGLE) {
  const keys = ['home', 'commercials', 'events', 'nour', 'services', 'studio', 'contact'];
  const views = keys.map(k => viewHtml(k).replace(/^<div class="view" data-view="(\w+)">/, (m, n) => `<div class="view" data-view="${n}" data-title="${esc(PAGES[k].title)}"${k === 'home' ? '' : ' hidden'}>`)).join('\n');
  let html = page(head({ title: PAGES.home.title, desc: PAGES.home.desc, robots: 'noindex, nofollow' }).replace(gaTag + '\n', '').replace('<meta name="viewport"', `<meta name="claude:search" content="${esc(NAME)} website: Cairo production house for commercials, live events and film, with services, selected work, case studies, Nour Amr's past work and the founders' bios">\n<meta name="viewport"`), views, '');
  html = html.replace(/href="#([a-z]+)#[a-z0-9-]+"/g, 'href="#$1"') // the preview switches pages by #hash, so a link to a place on a page opens the page
    .replace(/href="#(work\/[a-z0-9-]+)"( data-case)/g, 'href="#$1"$2')
    .replace(/href="#(filming-in-egypt|questions|work\/[a-z0-9-]+)"(?! data-case)/g, (m, k) => `href="${SITE}${ROUTE[k]}" target="_blank" rel="noopener"`)
    .replace(/href="([a-z-]+\.html|ar\/)"/g, `href="${SITE}/$1" target="_blank" rel="noopener"`);
  fs.mkdirSync(SINGLE, { recursive: true });
  fs.writeFileSync(path.join(SINGLE, 'index.html'), html);
  for (const f of ['app.js', 'data.js', 'styles.css']) fs.copyFileSync(path.join(ROOT, f), path.join(SINGLE, f));
  console.log('Preview written to ' + SINGLE); process.exit(0);
}

/* ---------- the site ---------- */
const out = {};
const ATTR = ' data-root="/"';
for (const [k, p] of Object.entries(PAGES)) {
  const html = viewHtml(k);
  out[(p.path === '/' ? '' : p.path.slice(1)) + 'index.html'] = finish(page(head({ title: p.title, desc: p.desc, url: SITE + p.path, og: 'home', ogAlt: NAME, ld: graph(k, html), home: k === 'home' }), html, ATTR));
}
for (const c of OURS) {
  const w = WORK[c.id]; if (!w) throw new Error('src/work.mjs has no entry for ' + c.id);
  out[workPath(c).slice(1) + 'index.html'] = finish(page(head({ title: w.title + (w.title.length > 38 ? ' | Gentlemen Productions' : ' | ' + NAME), desc: w.desc, url: SITE + workPath(c), og: c.slug, ogAlt: alt(c, c.imgs[0]), ogType: vid(c) ? 'video.other' : 'article', ld: workGraph(c), film: !!vid(c) }), workView(c), ATTR));
}
const lost = `<div class="view" data-view="lost">
  <header class="page-head" data-tone="light"><div class="wrap"><p class="label mono">404</p><h1 class="h1" data-split>Nothing <em>here.</em></h1><p class="page-lede">This page does not exist, or it has moved. Try the <a href="#home">home page</a>, our <a href="#commercials">commercials</a> or the <a href="#events">live events</a>.</p></div></header>
</div>
`;
out['404.html'] = finish(page(head({ title: 'Page not found | ' + NAME, desc: 'This page does not exist.', robots: 'noindex, follow' }), lost, ATTR));

/* ---------- robots, sitemap, llms.txt, IndexNow key ---------- */
const BOTS = ['Googlebot', 'Google-Extended', 'Bingbot', 'OAI-SearchBot', 'ChatGPT-User', 'GPTBot', 'Claude-SearchBot', 'Claude-User', 'ClaudeBot', 'PerplexityBot', 'Perplexity-User', 'Applebot', 'Applebot-Extended', 'DuckAssistBot', 'meta-externalagent', 'CCBot'];
const PRIVATE = 'Disallow: /src/\nDisallow: /tools/';
out['robots.txt'] = `# Search engines and AI assistants are welcome here.\n${BOTS.map(b => 'User-agent: ' + b).join('\n')}\nAllow: /\n${PRIVATE}\n\nUser-agent: *\nAllow: /\n${PRIVATE}\n\nSitemap: ${SITE}/sitemap.xml\n`;
out[INDEXNOW_KEY + '.txt'] = INDEXNOW_KEY;
const plain = s => s.replace(/\s+/g, ' ').trim();
out['llms.txt'] = `# ${NAME}

> ${PAGES.home.desc} Founded by producer Nour Amr. Contact: info@gentlemenproductions.co

${NAME} (Arabic: چنتلمِن للإنتاج) is a production house in Cairo, Egypt. It makes commercials, brand films, short films and music videos, and produces concerts, launch nights and brand events. It works in Egypt and abroad, including Saudi Arabia. Clients can hire it for a whole job or for one part of it.

## Pages

${Object.values(PAGES).map(p => `- [${p.name || 'Home'}](${SITE}${p.path}): ${plain(p.desc)}`).join('\n')}
- [Production services in Egypt](${SITE}/production-services-egypt.html): for visiting crews
- [Commercial production in Cairo](${SITE}/commercial-production-cairo.html): TV commercials, brand films and digital campaigns
- [Live event production in Egypt](${SITE}/event-production-egypt.html): concerts, launches and brand events
- [العربية](${SITE}/ar/): the company in Arabic

## Work

${OURS.map(c => `- [${WORK[c.id].name}](${SITE}${workPath(c)}): ${plain(WORK[c.id].desc)}`).join('\n')}

## People

${people().map(p => `- ${p.name}, ${p.jobTitle}: ${p.url}`).join('\n')}
`;

const today = new Date().toISOString().slice(0, 10);
const oldMap = fs.existsSync(path.join(ROOT, 'sitemap.xml')) ? read('sitemap.xml') : '';
const oldMod = u => (oldMap.match(new RegExp('<loc>' + u.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '</loc><lastmod>([\\d-]+)')) || [])[1];
const noV = s => s.replace(/\?v=[\w]+/g, '');
const same = f => fs.existsSync(path.join(ROOT, f)) && noV(read(f)) === noV(out[f]);
const entry = (u, f, extra = '') => `  <url><loc>${u}</loc><lastmod>${(out[f] ? same(f) : true) && oldMod(u) || today}</lastmod>${extra}</url>`;
const imgTags = c => c.imgs.filter(g => !g.ph).map(g => `<image:image><image:loc>${SITE}/${g.src}</image:loc></image:image>`).join('');
const vidTag = c => { const w = WORK[c.id]; return vid(c) ? `<video:video><video:thumbnail_loc>${SITE}/img/og/${c.slug}.jpg</video:thumbnail_loc><video:title>${esc(w.name)}</video:title><video:description>${esc(w.desc)}</video:description><video:player_loc>https://player.vimeo.com/video/${vid(c)}</video:player_loc><video:duration>${w.film.secs}</video:duration><video:publication_date>${w.film.date}</video:publication_date></video:video>` : ''; };
out['sitemap.xml'] = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1" xmlns:video="http://www.google.com/schemas/sitemap-video/1.1">
${[...Object.values(PAGES).map(p => entry(SITE + p.path, (p.path === '/' ? '' : p.path.slice(1)) + 'index.html')),
    ...OURS.map(c => entry(SITE + workPath(c), workPath(c).slice(1) + 'index.html', imgTags(c) + vidTag(c))),
    entry(SITE + '/ar/', 'ar/index.html'), ...STANDALONE.map(f => entry(SITE + '/' + f, f))].join('\n')}
</urlset>
`;

/* ---------- write or check ---------- */
const bad = [];
for (const [f, html] of Object.entries(out)) {
  const left = html.match(/\{\{\w+\}\}/); if (left) throw new Error(f + ' still has ' + left[0]);
  const file = path.join(ROOT, f);
  if (CHECK) { const strip = s => s.replace(/<lastmod>[\d-]+<\/lastmod>/g, ''); if (!fs.existsSync(file) || strip(read(f)) !== strip(html)) bad.push(f); continue; }
  fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, html);
}
if (CHECK && bad.length) { console.error('Out of date, run "node tools/build.mjs":\n  ' + bad.join('\n  ')); process.exit(1); }
console.log(CHECK ? 'All pages are up to date.' : `Built ${Object.keys(out).length} files, version ${V}.`);
