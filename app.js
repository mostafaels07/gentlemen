/* Gentlemen Productions & Co. · site script (no dependencies) */
(() => {
  'use strict';
  const D = window.GP;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const FINE = matchMedia('(hover: hover) and (pointer: fine)').matches;
  // The live site gives every page its own address (/studio/, /work/…/) and sets data-root="/" on <html>.
  // The single-file preview has no data-root: its pages switch by #hash inside one document.
  const ROOT = document.documentElement.dataset.root || '';
  const PATHS = !!ROOT;
  const CAT = { ad: 'Commercial', event: 'Live event', film: 'Film', place: 'Location' };
  
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const pad = (n, l = 2) => String(n).padStart(l, '0');
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const caseById = Object.fromEntries(D.cases.map(c => [c.id, c]));
  const body = document.body;
  const toTop = () => { try { window.scrollTo({ top: 0, left: 0, behavior: 'instant' }); } catch (e) { window.scrollTo(0, 0); } };

  /* ================= loader (first visit to the home page only) ================= */
  const loader = $('#loader');
  let seen = false;
  try { seen = sessionStorage.getItem('gp-seen') === '1'; sessionStorage.setItem('gp-seen', '1'); } catch (e) { seen = false; }
  function finishLoading(quick) {
    body.classList.add('ready');
    if (RM || quick) { loader.classList.add('gone'); body.classList.remove('is-loading'); return; }
    loader.classList.add('out');
    setTimeout(() => { loader.classList.add('gone'); body.classList.remove('is-loading'); }, 1150);
  }
  function runLoader(firstImage, skip) { // no loader for someone who arrives on an inner page from a search result
    if (RM || seen || skip) { finishLoading(true); return; }
    const t0 = performance.now(); const MIN = 1300, MAX = 3800;
    const count = $('#loadCount'); let ready = false;
    const fonts = (document.fonts && document.fonts.ready) ? document.fonts.ready : Promise.resolve();
    Promise.all([fonts, firstImage]).then(() => { ready = true; });
    (function tick(now) {
      const t = now - t0;
      const shown = ready ? Math.min(100, Math.round(t / MIN * 100)) : Math.min(92, Math.round(t / 30));
      count.textContent = pad(shown, 3);
      if ((ready && t >= MIN) || t >= MAX) { count.textContent = '100'; finishLoading(false); return; }
      requestAnimationFrame(tick);
    })(t0);
  }

  /* ================= hero showreel ================= */
  // ---- Vimeo's own player, embedded in the hero and in the home project cards (background mode: muted, looping, no controls).
  // It sits over the still and fades in once Vimeo's player API reports the film playing, so a slow or
  // blocked player never shows a black box. Sized like object-fit: cover; v.c trims burnt-in letterbox bars
  // (v.c = the widest picture shape in the film, so one fixed zoom hides every bar). v.end: loop back there.
  // Add ?vmdebug=1 to the address to show the player at once (to see what Vimeo itself displays).
  const VMDEBUG = /[?&]vmdebug/.test(location.search);
  let vmLib = null;
  function vimeoLib() {
    if (window.Vimeo && window.Vimeo.Player) return Promise.resolve(window.Vimeo);
    if (!vmLib) vmLib = new Promise((ok, no) => { const sc = document.createElement('script'); sc.src = 'https://player.vimeo.com/api/player.js'; sc.async = true; sc.onload = () => ok(window.Vimeo); sc.onerror = no; document.head.appendChild(sc); });
    return vmLib;
  }
  function Vim(s, v) {
    let ifr = null, pl = null, want = false, av = 16 / 9, last = -1, stall = 0, nudges = 0, pct = 0, looping = false, resumeAt = 0, wait = 0, tries = 0, kick = 0, loaded = false, buffering = false, failed = false;
    function size() {
      if (!ifr) return; const sw = s.f.clientWidth, sh = s.f.clientHeight; if (!sw || !sh) return;
      const c = v.c && v.c > av ? v.c : av;
      const soft = v.pz && sw / sh < 1;
      const W = Math.max(sw, sh * c * (soft ? v.pz : 1));
      ifr.classList.toggle('fade', !!soft);
      // Vimeo picks its stream by the player's size in device pixels. A zoomed-in film would ask for 4K and stall on
      // phones, so the player keeps a 1080p size (1440p on big screens) and is scaled up to cover the frame instead.
      const cap = (matchMedia('(max-width: 820px), (pointer: coarse)').matches ? 1920 : 2560) / (devicePixelRatio || 1);
      const k = W > cap ? W / cap : 1;
      ifr.style.width = Math.ceil(W / k) + 'px'; ifr.style.height = Math.ceil(W / k / av) + 'px';
      ifr.style.transform = 'translate(-50%,-50%)' + (k > 1 ? ' scale(' + k.toFixed(4) + ')' : '');
    }
    // size again whenever the slide's box changes (e.g. the home page was hidden when the player was made,
    // or the phone restored the tab at another size), so the film never sits at the browser's default 300x150
    if (window.ResizeObserver) new ResizeObserver(() => size()).observe(s.f);
    const show = () => { if (want) { size(); ifr.classList.add('on'); } };
    function make(at) {
      ifr = el('iframe', 'vm'); ifr.title = s.f.getAttribute('aria-label') || ''; ifr.setAttribute('aria-hidden', 'true'); ifr.tabIndex = -1;
      ifr.allow = 'autoplay; fullscreen; picture-in-picture'; ifr.setAttribute('frameborder', '0');
      ifr.src = `https://player.vimeo.com/video/${v.id}?background=1&autoplay=1&loop=1&muted=1&autopause=0&dnt=1` + ((at || resumeAt || v.t) ? `#t=${at || resumeAt || v.t}s` : '');
      s.f.appendChild(ifr); size(); const me = ifr;
      if (VMDEBUG) ifr.classList.add('on');
      vimeoLib().then(V => {
        if (ifr !== me) return; // dropped before Vimeo's script arrived
        pl = new V.Player(ifr); loaded = buffering = failed = false;
        // what Vimeo's player says it is doing, so the watchdog never restarts a film that is only loading
        pl.on('loaded', () => { loaded = true; }); pl.on('error', () => { failed = true; });
        pl.on('bufferstart', () => { buffering = true; }); pl.on('bufferend', () => { buffering = false; });
        pl.on('timeupdate', d => {
          if (!d) return; if (d.seconds !== last) { last = d.seconds; stall = 0; nudges = 0; tries = 0; }
          if (v.end) pct = Math.min(1, d.seconds / v.end); else if (d.percent != null) pct = d.percent;
          if (d.seconds > .05) show();
          // the reel ends on titles: go back to the start at v.end instead of playing them
          if (v.end && d.seconds >= v.end && !looping) { looping = true; pl.setCurrentTime(v.t || 0).then(() => want && pl.play()).catch(() => {}).then(() => { looping = false; }); }
        });
        pl.on('play', show); pl.on('playing', show);
        Promise.all([pl.getVideoWidth(), pl.getVideoHeight()]).then(([w, h]) => { if (w && h) { av = w / h; size(); } }).catch(() => {});
        (want ? pl.play() : pl.pause()).catch(() => {});
      }).catch(() => {});
    }
    function remake(at) { const f = ifr; if (pl) pl.destroy().catch(() => {}); if (f) f.remove(); ifr = null; pl = null; last = -1; nudges = 0; stall = 0; wait = 0; kick = 0; make(at); }
    addEventListener('resize', size); addEventListener('pageshow', size);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) size(); });
    return {
      start() { if (!ifr) make(); size(); if (!want) { want = true; stall = 0; wait = 0; kick = 0; if (pl) pl.play().catch(() => {}); } },
      pause() { if (want) { want = false; if (pl) pl.pause().catch(() => {}); } },
      warm() { if (!ifr) make(); }, live: () => !!(ifr && ifr.classList.contains('on')), progress: () => pct,
      // take the player away (cards far off screen), so a phone never holds more than a few films at once
      drop() { if (!ifr) return; const f = ifr; want = false; if (last > 1 && !(v.end && last >= v.end - 1)) resumeAt = Math.floor(last); if (pl) pl.destroy().catch(() => {}); f.remove(); ifr = null; pl = null; last = -1; pct = 0; looping = false; },
      rewind() {},
      // watchdog for a film on screen that stops moving. Short buffering (under 3 s) is left alone. After 3 s: ask it to
      // play; after 6 s step just past the stuck spot (a stuck stream starts fetching again); after 12 s make a fresh player
      // at that point. Seen on phones: the reel froze for good a few seconds in, with the button still showing pause.
      // Before the first picture: a film that is loading is left alone (restarting it would only start the wait again).
      // If the player has loaded but sits paused, it is asked to play every 3 s; only a player that reported an error,
      // or never loaded at all in 15 s, is replaced (twice at most). Until then the still shows.
      // While Vimeo says it is buffering, it gets 8 s at a time instead of 3, and is never moved forward.
      tick(dt) {
        if (!want || !ifr) return;
        if (last < 0) {
          wait += dt;
          if ((failed || (!loaded && wait > 15000)) && tries < 2) { tries++; remake(resumeAt || v.t || 0); return; }
          if (pl && loaded && !buffering && wait - kick > 3000) { kick = wait; pl.getPaused().then(p => { if (p) return pl.play(); }).catch(() => {}); }
          return;
        }
        if (!pl) return; stall += dt; if (stall < (buffering ? 8000 : 3000)) return; stall = 0; nudges++;
        if (nudges >= (buffering ? 3 : 4)) { remake(Math.floor(last + 1)); return; }
        if (buffering) { pl.play().catch(() => {}); return; }
        pl.getPaused().then(p => {
          if (p || nudges < 2) return pl.play();
          return pl.getCurrentTime().then(t => pl.setCurrentTime(t + .4 * nudges)).then(() => pl.play());
        }).catch(() => {});
      }
    };
  }

  // ---- home project cards: each card plays its own film silently while it is on screen.
  // The player is made when a card comes within a screen of view, plays while at least half the card shows,
  // and is taken away once the card is far off (or its page is hidden), so a phone holds only a few films at once.
  const SAVE = !!(navigator.connection && navigator.connection.saveData);
  function initCardFilms(root) {
    if (RM || SAVE || !window.IntersectionObserver) return;
    const items = $$('.sc-media[data-vm]', root).map(m => ({ m, on: false, film: Vim({ f: m }, { id: m.dataset.vm, c: +m.dataset.vc || 0, t: +m.dataset.vt || 0 }) }));
    if (!items.length) return;
    const by = new Map(items.map(x => [x.m, x]));
    const near = new IntersectionObserver(es => es.forEach(e => { const x = by.get(e.target); if (e.isIntersecting) x.film.warm(); else { x.on = false; x.film.drop(); } }), { rootMargin: '40% 0px' });
    const seen = new IntersectionObserver(es => es.forEach(e => { const x = by.get(e.target); x.on = e.isIntersecting; if (x.on && !document.hidden) x.film.start(); else x.film.pause(); }), { threshold: .5 });
    items.forEach(x => { near.observe(x.m); seen.observe(x.m); });
    document.addEventListener('visibilitychange', () => items.forEach(x => { if (document.hidden || !x.on) x.film.pause(); else x.film.start(); }));
    // the same watchdog as the hero films: a card film that freezes or never starts is set going again
    setInterval(() => { if (!document.hidden) items.forEach(x => { if (x.on) x.film.tick(500); }); }, 500);
  }

  let heroFirst = Promise.resolve();
  function startHero() {
    const PORTRAIT = '(orientation: portrait) and (max-width: 900px)';
    // tall: a vertical phone film, shown only on a phone held upright (on a wide screen it would be cut to a thin strip)
    const H = D.hero.filter(h => !h.tall || matchMedia(PORTRAIT).matches), n = H.length;
    const heroEl = $('#hero'), stage = $('#stage'), slidesEl = $('#slides');
    const SLIDE_MS = 8750, DUR = 1250, C = 131.95;
    const ring = $('#ring'), playBtn = $('#playBtn'), idxList = $('#reelIndex');
    // one film (the showreel) = reel mode: no slides to step through, the ring shows how far the film has played
    const REEL = n === 1; if (REEL) { heroEl.classList.add('hero--reel'); heroEl.removeAttribute('aria-roledescription'); }
    const txt = (id, t) => { const e = document.getElementById(id); if (e) e.textContent = t; };
    txt('cntN', pad(n));

    // ---- motion: sharp film frames shown over the still. A frame is shown only once it has fully
    // loaded and decoded, so quality never drops. Frames load coarse-to-fine (0, n/2, n/4, 3n/4 ...),
    // so on a slow line the motion spans the whole shot, just choppier; offline it loops what it has.
    const MOSET = matchMedia(PORTRAIT).matches ? 'p' : (Math.max(innerWidth, 1) * (devicePixelRatio || 1) > 2000 ? 'w' : 'l');
    function coarse(n) {
      const o = [], seen = new Uint8Array(n);
      for (let st = 1 << Math.ceil(Math.log2(Math.max(2, n))); st >= 1; st >>= 1) for (let i = 0; i < n; i += st) if (!seen[i]) { seen[i] = 1; o.push(i); }
      return o;
    }
    function Motion(s, m) {
      const set = MOSET === 'w' && !m.w ? 'l' : MOSET;
      const url = i => `${ROOT}img/mo/${m.k}/${set}/${String(i).padStart(3, '0')}.webp`;
      const n = m.n, fps = m.fps || 5, got = new Array(n).fill(null), tries = new Uint8Array(n);
      const order = coarse(n).filter(i => !(m.s0 && i === 0)); if (m.s0) got[0] = 'still';
      const A = el('img', 'mo'), B = el('img', 'mo');
      [A, B].forEach(x => { x.alt = ''; x.setAttribute('aria-hidden', 'true'); x.decoding = 'async'; x.draggable = false; s.f.appendChild(x); });
      s.f.classList.add('has-mo');
      let front = A, back = B, shown = -1, swapping = false, q = 0, inflight = 0, on = false, t = 0;
      function pump() {
        while (on && inflight < 2 && q < order.length) {
          const i = order[q++]; inflight++;
          fetch(url(i)).then(r => { if (!r.ok) throw new Error(r.status); return r.blob(); })
            .then(b => { got[i] = URL.createObjectURL(b); })
            .catch(() => { if (++tries[i] < 5) setTimeout(() => { order.push(i); pump(); }, 2000 * tries[i]); })
            .then(() => { inflight--; pump(); });
        }
      }
      function tick(dt) {
        t += dt;
        const f = Math.floor(t * fps / 1000) % n; let g = f;
        while (g >= 0 && !got[g]) g--;
        if (g < 0) { g = n - 1; while (g > f && !got[g]) g--; }
        if (!got[g] || g === shown || swapping) return;
        if (got[g] === 'still') { front.classList.remove('on'); back.classList.remove('on'); shown = g; return; }
        swapping = true; back.src = got[g]; back.dataset.f = g;
        (back.decode ? back.decode() : Promise.resolve()).then(() => {
          back.classList.add('on'); front.classList.remove('on');
          const x = front; front = back; back = x; shown = g;
        }).catch(() => {}).then(() => { swapping = false; });
      }
      return { start() { if (!on) { on = true; pump(); } }, pause() { on = false; }, warm() {}, live: () => shown >= 0, rewind() { t = 0; }, tick };
    }

    const slides = H.map((h, i) => {
      const f = el('div', 'slide');
      f.setAttribute('role', 'group'); f.setAttribute('aria-roledescription', 'slide');
      f.setAttribute('aria-label', (i + 1) + ' of ' + n + ': ' + h.title + ', ' + h.meta);
      if (h.fx) f.style.setProperty('--fx', (h.fx * 100) + '%');
      const pic = el('picture'); const src = el('source'); src.media = PORTRAIT; src.sizes = '100vw';
      const im = el('img'); im.alt = h.alt; im.sizes = '100vw'; im.decoding = 'async'; im.draggable = false;
      pic.append(src, im); f.appendChild(pic); slidesEl.appendChild(f);
      const s = { f, im, src, ready: null, keep: !!h.keep };
      if (h.vm && !RM) s.mo = Vim(s, h.vm); else if (h.mo && !RM) s.mo = Motion(s, h.mo);
      return s;
    });
    function load(i) {
      const s = slides[i]; if (s.ready) return s.ready; const k = H[i].k;
      s.src.srcset = `${ROOT}img/h3/${k}-p720.webp 720w, ${ROOT}img/h3/${k}-p1080.webp 1080w`;
      s.im.srcset = `${ROOT}img/h3/${k}-1280.webp 1280w, ${ROOT}img/h3/${k}-1920.webp 1920w, ${ROOT}img/h3/${k}-2560.webp 2560w`;
      if (i === 0) s.im.fetchPriority = 'high';
      s.im.src = `${ROOT}img/h3/${k}-1920.webp`;
      s.ready = (s.im.decode ? s.im.decode() : new Promise(r => { s.im.onload = r; s.im.onerror = r; })).catch(() => {});
      return s.ready;
    }

    // reel index (labelled thumbnails)
    const items = !idxList ? [] : H.map((h, i) => {
      const li = el('li'); const b = el('button', 'ri'); b.type = 'button';
      b.setAttribute('aria-label', 'Show ' + (i + 1) + ' of ' + n + ': ' + h.title);
      const th = el('img', 'ri-img'); th.src = `${ROOT}img/h3/${h.k}-t.webp`; th.alt = ''; th.loading = 'lazy'; th.decoding = 'async'; th.draggable = false;
      b.append(th, el('span', 'ri-n', pad(i + 1)), el('span', 'ri-t', h.title), el('span', 'ri-m', h.meta));
      b.addEventListener('click', () => go(i, { user: true }));
      li.appendChild(b); idxList.appendChild(li); return b;
    });

    let idx = 0, anim = 0, busy = false, pending = -1;
    let playing = !RM, hoverUI = false, visible = true, dragging = false, elapsed = 0, waitLive = 0;

    function setUI(k) {
      txt('cntI', pad(k + 1));
      const ob = document.getElementById('openBtn'); if (ob) ob.hidden = !H[k].case;
      txt('capN', pad(k + 1) + ' / ' + pad(n)); txt('capT', H[k].title); txt('capM', H[k].meta);
      items.forEach((b, j) => b.setAttribute('aria-current', j === k ? 'true' : 'false'));
      const li = items[k] && items[k].parentElement;
      if (li && idxList.scrollWidth > idxList.clientWidth + 4) {
        const lr = idxList.getBoundingClientRect(), ir = li.getBoundingClientRect();
        const left = idxList.scrollLeft + (ir.left - lr.left) - (lr.width - ir.width) / 2;
        idxList.scrollTo({ left: Math.max(0, left), behavior: RM ? 'auto' : 'smooth' });
      }
      slides.forEach((s, j) => s.f.setAttribute('aria-hidden', j === k ? 'false' : 'true'));
    }
    function kb(s) { if (s.mo) s.mo.rewind(); if (RM) return; s.f.classList.remove('kb'); void s.f.offsetWidth; s.f.classList.add('kb'); }
    function render(from, to, p, dir) {
      const A = slides[from].f, B = slides[to].f;
      B.classList.add('is-in'); B.style.zIndex = 2; A.style.zIndex = 1;
      B.style.opacity = p;
      B.style.transform = `translate3d(${(dir * (1 - p) * 4).toFixed(3)}%,0,0) scale(${(1.05 - .05 * p).toFixed(4)})`;
      A.style.transform = `translate3d(${(-dir * p * 2.5).toFixed(3)}%,0,0) scale(${(1 + .015 * p).toFixed(4)})`;
    }
    function clear(s) { s.f.style.opacity = ''; s.f.style.transform = ''; s.f.style.zIndex = ''; }
    function commit(from, to) {
      const A = slides[from], B = slides[to];
      A.f.classList.remove('is-cur', 'is-in', 'kb'); clear(A);
      B.f.classList.add('is-cur'); B.f.classList.remove('is-in'); clear(B);
      idx = to; busy = false; elapsed = 0; waitLive = 0;
      load((to + 1) % n); load((to - 1 + n) % n);
    }
    function revert(from, to) {
      const A = slides[from], B = slides[to];
      B.f.classList.remove('is-in', 'kb'); clear(B); clear(A); busy = false;
    }
    const eio = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    const eout = t => 1 - Math.pow(1 - t, 3);
    function animate(to, dir, p0, p1, dur, ease, done) {
      cancelAnimationFrame(anim); busy = true; const from = idx; const t0 = performance.now();
      if (RM) { done(from, to); return; }
      (function step(now) {
        const t = clamp((now - t0) / dur, 0, 1); render(from, to, p0 + (p1 - p0) * ease(t), dir);
        if (t < 1) anim = requestAnimationFrame(step); else done(from, to);
      })(t0);
    }
    function go(k, o = {}) {
      k = (k + n) % n;
      if (o.user) stop();
      if (busy || dragging) return;
      if (k === idx) return;
      const dir = o.dir || (k > idx ? 1 : -1);
      pending = k;
      load(k).then(() => {
        if (pending !== k || busy || dragging || k === idx) return;
        setUI(k); kb(slides[k]); animate(k, dir, 0, 1, DUR, eio, commit);
      });
    }
    const next = o => go(idx + 1, Object.assign({ dir: 1 }, o));
    const prev = o => go(idx - 1, Object.assign({ dir: -1 }, o));

    function stop() {
      if (!playing && heroEl.classList.contains('paused')) return;
      playing = false; heroEl.classList.add('paused'); slidesEl.setAttribute('aria-live', 'polite');
      playBtn.setAttribute('aria-label', 'Play the showreel'); playBtn.dataset.cursor = 'Play';
    }
    function play() {
      playing = true; elapsed = 0; heroEl.classList.remove('paused'); slidesEl.setAttribute('aria-live', 'off');
      playBtn.setAttribute('aria-label', 'Pause the showreel'); playBtn.dataset.cursor = 'Pause';
    }
    let held = false;
    playBtn.addEventListener('click', () => { if (playing) { stop(); held = true; } else { play(); held = false; } });
    const on = (id, f) => { const e = document.getElementById(id); if (e) e.addEventListener('click', f); };
    on('prevBtn', () => prev({ user: true }));
    on('nextBtn', () => next({ user: true }));
    on('openBtn', () => openCase(H[idx].case));
    const reel = $('#reel');
    reel.addEventListener('mouseenter', () => { hoverUI = true; }); reel.addEventListener('mouseleave', () => { hoverUI = false; });
    heroEl.addEventListener('focusin', e => { try { if (e.target.matches(':focus-visible')) stop(); } catch (err) { /* old browsers */ } });
    heroEl.addEventListener('keydown', e => {
      if (e.key === 'ArrowRight') { e.preventDefault(); next({ user: true }); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); prev({ user: true }); }
    });
    new IntersectionObserver(es => { visible = es[0].isIntersecting; }, { threshold: .2 }).observe(stage);

    // autoplay clock + ring
    let last = performance.now();
    (function loop(now) {
      const dt = Math.min(100, now - last); last = now;
      if (!REEL && playing && visible && !hoverUI && !busy && !dragging && !document.hidden && !body.classList.contains('is-loading')) {
        const cm = slides[idx].mo;
        if (cm && !held && !cm.live() && waitLive < 20000) waitLive += dt; // its film hasn't appeared yet: keep the slide up (20 s at most)
        else { elapsed += dt; if (elapsed >= (H[idx].ms || SLIDE_MS)) { elapsed = 0; waitLive = 0; next(); } }
      }
      const pr = REEL ? (slides[0].mo ? slides[0].mo.progress() : 0) : elapsed / (H[idx].ms || SLIDE_MS);
      ring.style.strokeDashoffset = (C * (1 - clamp(pr, 0, 1))).toFixed(2);
      const moOK = !held && visible && !document.hidden;
      for (const s of slides) if (s.mo) {
        if (moOK && (s.f.classList.contains('is-cur') || s.f.classList.contains('is-in'))) { s.mo.start(); s.mo.tick(dt); } else s.mo.pause();
      }
      const cur = slides[idx], nx = slides[(idx + 1) % n];
      if (!busy) for (const s of slides) if (s.mo && s.mo.drop && !s.keep && s !== cur && s !== nx && !s.f.classList.contains('is-in')) s.mo.drop();
      if (moOK && nx.mo && (!cur.mo || cur.mo.live())) nx.mo.warm();
      requestAnimationFrame(loop);
    })(last);

    // swipe / drag to scrub between frames
    if (!REEL) (function swipe() {
      let id = null, sx = 0, sy = 0, t0 = 0, dx = 0, decided = false, target = -1, dir = 0, p = 0;
      stage.addEventListener('pointerdown', e => {
        if (busy || (e.pointerType === 'mouse' && e.button !== 0)) return;
        id = e.pointerId; sx = e.clientX; sy = e.clientY; t0 = performance.now(); dx = 0; decided = false; target = -1; p = 0;
      });
      stage.addEventListener('pointermove', e => {
        if (e.pointerId !== id) return;
        dx = e.clientX - sx; const dy = e.clientY - sy;
        if (!decided) {
          if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
          if (Math.abs(dy) > Math.abs(dx)) { id = null; return; } // vertical: let the page scroll
          decided = true; dragging = true; stop(); try { stage.setPointerCapture(id); } catch (err) { /* ignore */ }
        }
        const d = dx < 0 ? 1 : -1; const k = (idx + d + n) % n;
        if (k !== target) { if (target >= 0) revert(idx, target); target = k; dir = d; load(k); kb(slides[k]); }
        p = clamp(Math.abs(dx) / (stage.clientWidth * .65), 0, 1);
        render(idx, target, p, dir);
      });
      function end(e) {
        if (e.pointerId !== id) return; id = null;
        if (!decided) { if (e.type === 'pointerup' && e.pointerType === 'mouse' && Math.abs(dx) < 6) next({ user: true }); return; }
        const v = Math.abs(dx) / Math.max(1, performance.now() - t0);
        const k = target; dragging = false; if (k < 0) return;
        if (p > .22 || v > .45) { setUI(k); animate(k, dir, p, 1, Math.max(380, DUR * (1 - p) * .8), eout, commit); }
        else animate(k, dir, p, 0, 380, eout, revert);
      }
      stage.addEventListener('pointerup', end); stage.addEventListener('pointercancel', end);
    })();

    // first frame
    slides[0].f.classList.add('is-cur'); kb(slides[0]); setUI(0);
    if (RM) stop();
    const first = load(0);
    if (n > 1) first.then(() => { load(1); load(n - 1); });
    heroFirst = first;
    if (FINE && !RM && !REEL) stage.dataset.cursor = 'Drag';
  }

  /* ================= clock ================= */
  const clockEl = $('#clock'); let fmt = null;
  try { fmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }); } catch (e) { fmt = null; }
  function clock() { clockEl.textContent = fmt ? fmt.format(new Date()) : new Date().toTimeString().slice(0, 8); }
  clock(); setInterval(clock, 1000);

  /* ================= case grids (the cards are in the HTML, written by tools/build.mjs) ================= */
  function roleFill(p, role) { p.textContent = ''; (role || '').split(' · ').forEach(t => p.appendChild(el('span', 'rl', t))); return p; }
  function wireGrid(grid) {
    $$('.card', grid).forEach(a => {
      const m = $('.card-media', a), list = (m.dataset.flips || '').split('|').filter(Boolean); if (!list.length) return;
      let timer = null, k = 0, flips = null;
      a.addEventListener('mouseenter', () => {
        if (RM) return;
        if (!flips) flips = list.map(src => { const im = el('img', 'flip'); im.alt = ''; im.src = ROOT + src; m.insertBefore(im, $('.card-tag', m)); return im; });
        timer = setInterval(() => { flips.forEach(x => x.classList.remove('on')); k = (k + 1) % (flips.length + 1); if (k) flips[k - 1].classList.add('on'); }, 700);
      });
      a.addEventListener('mouseleave', () => { clearInterval(timer); k = 0; if (flips) flips.forEach(x => x.classList.remove('on')); });
    });
    const PATTERN = [['w8'], ['tall'], [], [], [], ['w6'], ['w6']];
    return () => $$('.card:not(.hide)', grid).forEach((c, i) => { c.classList.remove('w8', 'w6', 'tall'); PATTERN[i % 7].forEach(k => c.classList.add(k)); });
  }

  /* ================= filters ================= */
  function wireFilters(box, grid, layout) {
    const f = v => {
      $$('.chip', box).forEach(x => { const on = x.dataset.f === v; x.classList.toggle('is-on', on); x.setAttribute('aria-pressed', on); });
      $$('.card', grid).forEach(c => c.classList.toggle('hide', v !== 'all' && c.dataset.cat !== v)); layout();
    };
    $$('.chip', box).forEach(b => b.addEventListener('click', () => f(b.dataset.f)));
    return f;
  }

  /* ================= commercials & films (company work only) ================= */
  let adFilter = null;
  function initCommercials() {
    const grid = $('#adGrid');
    adFilter = wireFilters($('#adFilters'), grid, wireGrid(grid));
  }

  /* ================= big-night scroll panels (Live events, Nour's work) ================= */
  const megas = [];
  function wireMega(sec, view) {
    megas.push({ sec, track: $('.mega-track', sec), view, panels: $$('.panel', sec), on: false });
  }
  function megaLayout() {
    megas.forEach(m => {
      m.on = innerWidth > 820 && !RM && m.panels.length > 1;
      m.sec.style.height = m.on ? (m.panels.length * 100) + 'vh' : '';
      m.sec.classList.toggle('stacked', !m.on);
      if (!m.on) { m.track.style.transform = ''; m.panels.forEach(p => { p.querySelector('img').style.transform = ''; }); }
    });
  }
  function megaScroll() {
    megas.forEach(m => {
      if (!m.on || view !== m.view) return;
      const r = m.sec.getBoundingClientRect(); const span = r.height - innerHeight; if (span <= 0) return;
      const pr = clamp(-r.top / span, 0, 1); const x = pr * (m.panels.length - 1);
      m.track.style.transform = 'translate3d(' + (-x * innerWidth) + 'px,0,0)';
      m.panels.forEach((p, i) => { const loc = clamp(x - i, -1, 1); p.querySelector('img').style.transform = 'translate3d(' + (loc * 7) + '%,0,0) scale(' + (1 + Math.abs(loc) * .06) + ')'; });
      $('.m-idx', m.sec).textContent = pad(Math.round(x) + 1); $('.mega-bar i', m.sec).style.width = (pr * 100) + '%';
    });
  }

  /* ================= Nour's past work ================= */
  function initNour() {
    wireMega($('#nourMega'), 'nour');
    const grid = $('#nourGrid');
    wireFilters($('#nourFilters'), grid, wireGrid(grid));
    initStills();
  }

  /* ================= case overlay ================= */
  const cs = $('#case'), viewer = $('#viewer'); let lastFocus = null, caseOpen = false;
  function openCase(id) {
    const c = caseById[id]; if (!c) return;
    lastFocus = document.activeElement;
    $('#caseKind').textContent = [CAT[c.cat]].concat(c.kind.split(' · ')).filter((t, i, a) => a.findIndex(u => u.toLowerCase() === t.toLowerCase()) === i).join(' · '); $('#caseTitle').textContent = c.title; $('#caseAr').textContent = c.ar || '';
    roleFill($('#caseRole'), c.role);
    $('#caseMeta').textContent = c.meta; $('#caseBlurb').textContent = c.blurb || ''; $('#caseCredit').textContent = c.credit ? 'With ' + c.credit : '';
    const cw = $('#caseWatch'); if (c.vimeo) { cw.href = c.vimeo; cw.hidden = false; } else { cw.hidden = true; cw.removeAttribute('href'); }
    viewer.textContent = '';
    c.imgs.forEach((g, i) => {
      const f = el('figure', g.h > g.w ? 'is-tall' : null); const im = el('img'); im.src = ROOT + g.src; im.alt = g.alt || c.title + ', ' + g.cap; im.loading = i < 2 ? 'eager' : 'lazy'; im.decoding = 'async';
      f.append(im, el('figcaption', null, pad(i + 1) + ' · ' + c.title + ' · ' + g.cap)); viewer.appendChild(f);
    });
    viewer.scrollLeft = 0; vCount();
    cs.hidden = false; cs.scrollTop = 0; void cs.offsetWidth; cs.classList.add('open'); caseOpen = true; body.style.overflow = 'hidden';
    setTimeout(() => $('#caseClose').focus({ preventScroll: true }), 50);
  }
  function closeCase() {
    if (!caseOpen) return; cs.classList.remove('open'); caseOpen = false; body.style.overflow = '';
    setTimeout(() => { if (!caseOpen) cs.hidden = true; }, 900);
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  }
  function vCount() { const n = viewer.children.length; const i = Math.round(viewer.scrollLeft / Math.max(1, viewer.clientWidth + 16)) + 1; $('#vCount').textContent = pad(clamp(i, 1, n)) + ' / ' + pad(n); }
  viewer.addEventListener('scroll', () => requestAnimationFrame(vCount), { passive: true });
  const vStep = d => viewer.scrollBy({ left: d * (viewer.clientWidth + 16), behavior: RM ? 'auto' : 'smooth' });
  $('#vPrev').addEventListener('click', () => vStep(-1)); $('#vNext').addEventListener('click', () => vStep(1));
  $('#caseClose').addEventListener('click', closeCase);
  document.addEventListener('click', e => { const t = e.target.closest('[data-case]'); if (!t || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; e.preventDefault(); openCase(t.dataset.case); });

  /* ================= stills: on set strip ================= */
  const lbClose = () => false;
  function initStills() {
    const strip = $('#stripScroll');
    $$('#strip .arrow').forEach(a => a.addEventListener('click', () => strip.scrollBy({ left: +a.dataset.dir * strip.clientWidth * .7, behavior: RM ? 'auto' : 'smooth' })));
    (function drag() {
      let down = false, sx = 0, sl = 0;
      strip.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') return; down = true; sx = e.clientX; sl = strip.scrollLeft; strip.classList.add('dragging'); });
      addEventListener('pointermove', e => { if (!down) return; strip.scrollLeft = sl - (e.clientX - sx); });
      addEventListener('pointerup', () => { if (!down) return; down = false; strip.classList.remove('dragging'); });
    })();

  }

  /* ================= studio: names ================= */
  let nextSec = null, nextImg = null;
  function initStudio() {
    // each strip of names is in the HTML once; a copy makes the loop seamless
    $$('.names .mq-track').forEach(t => { Array.from(t.children).forEach(x => { const c = x.cloneNode(true); c.setAttribute('aria-hidden', 'true'); t.appendChild(c); }); });
    nextSec = $('#next'); nextImg = $('#next img');
  }

  /* ================= text splitting + reveals ================= */
  function splitWords(node, idx) {
    Array.from(node.childNodes).forEach(ch => {
      if (ch.nodeType === 3) {
        const frag = document.createDocumentFragment();
        ch.textContent.split(/(\s+)/).forEach(w => {
          if (!w) return; if (/^\s+$/.test(w)) { frag.append(' '); return; }
          const o = el('span', 'wd'); const i = el('span', null, w); i.style.transitionDelay = (idx.n++ * 0.045) + 's'; o.appendChild(i); frag.appendChild(o);
        });
        ch.replaceWith(frag);
      } else if (ch.nodeType === 1) splitWords(ch, idx);
    });
  }
  let mani = null, maniWords = [];
  function wireText(root) {
    $$('[data-split]', root).forEach(h => { const lbl = h.textContent; h.setAttribute('aria-label', lbl); splitWords(h, { n: 0 }); $$('.wd', h).forEach(w => w.setAttribute('aria-hidden', 'true')); });
    const m = $('[data-words]', root); if (!m) return; mani = m;
    const words = mani.textContent.trim().split(/\s+/); mani.setAttribute('aria-label', mani.textContent.trim()); mani.textContent = ''; words.forEach((w, i) => { const s = el('span', 'w', w); s.setAttribute('aria-hidden', 'true'); mani.appendChild(s); if (i < words.length - 1) mani.append(' '); });
    maniWords = $$('.w', mani);
  }
  const revealIO = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); revealIO.unobserve(e.target); } }), { threshold: .12, rootMargin: '0px 0px -5% 0px' });
  function watchReveal(e) {
    const sib = $$(':scope > [data-reveal]', e.parentElement); const k = sib.indexOf(e); if (k > 0) e.style.transitionDelay = (Math.min(k, 5) * 0.08) + 's';
    if (RM) e.classList.add('in'); else revealIO.observe(e);
  }
  const countIO = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return; countIO.unobserve(e.target);
    const to = +e.target.dataset.count; const t0 = performance.now(); const d = RM ? 1 : 1700;
    (function step(now) { const f = clamp((now - t0) / d, 0, 1); e.target.textContent = Math.round(to * (1 - Math.pow(1 - f, 3))).toLocaleString('en-US') + (f >= 1 ? (e.target.dataset.suffix || '') : ''); if (f < 1) requestAnimationFrame(step); })(t0);
  }), { threshold: .5 });
  // everything a page needs the first time it is on screen
  function wireView(root) {
    wireText(root); initCardFilms(root);
    $$('[data-reveal]', root).forEach(watchReveal);
    $$('[data-split]', root).forEach(e => RM ? e.classList.add('in') : revealIO.observe(e));
    $$('[data-count]', root).forEach(e => countIO.observe(e));
  }

  /* ================= pages ================= */
  // key = a page's address ("/studio/") on the live site, or its #name in the single-file preview.
  // The live site loads the next page's HTML, moves its content in under the curtain and changes the address,
  // so a page keeps its state (the hero film, the scroll position) when you come back to it.
  const HASHES = { '': 'home', top: 'home', work: 'commercials', stills: 'nour' };
  const PAGE_RE = /^\/(?:(?:commercials|events|nour-amr|services|studio|contact|filming-in-egypt|questions|work\/[a-z0-9-]+)\/)?$/;
  const INIT = { home: startHero, commercials: initCommercials, events: () => wireMega($('#evMega'), 'events'), nour: initNour, studio: initStudio, contact: initContact };
  const mainEl = $('#main'), curtain = $('#curtain'), footEl = $('.foot'), navLinks = $$('.nav a, .foot-nav a, #mnav a');
  const pages = new Map(); const scrolls = {};
  let current = null, view = null, switching = false, pendingFilter = null, toned = [];
  $$('.view', mainEl).forEach(v => pages.set(PATHS ? location.pathname : v.dataset.view, { el: v, name: v.dataset.view, title: v.dataset.title || document.title }));
  function keyOf(href) {
    const u = new URL(href, location.href); if (u.origin !== location.origin) return null;
    if (PATHS) return PAGE_RE.test(u.pathname) ? u.pathname : null;
    if (u.pathname !== location.pathname) return null;
    const h = decodeURIComponent(u.hash.slice(1)); const k = HASHES[h] || h; return pages.has(k) ? k : null;
  }
  const loading = {};
  function fetchPage(key) {
    if (pages.has(key)) return Promise.resolve(pages.get(key));
    if (!loading[key]) loading[key] = fetch(key).then(r => { if (!r.ok) throw new Error(r.status); return r.text(); }).then(t => {
      const doc = new DOMParser().parseFromString(t, 'text/html'); const v = $('#main > .view', doc); if (!v) throw new Error('no page');
      const rec = { el: document.importNode(v, true), name: v.dataset.view, title: doc.title }; rec.el.hidden = true; mainEl.appendChild(rec.el); pages.set(key, rec); return rec;
    }).catch(e => { delete loading[key]; throw e; });
    return loading[key];
  }
  function swap(key, o = {}) {
    const rec = pages.get(key);
    if (current) scrolls[current] = o.from != null ? o.from : scrollY;
    pages.forEach((p, k) => { p.el.hidden = k !== key; });
    current = key; view = rec.name; document.title = rec.title;
    if (o.push && PATHS) history.pushState(null, '', key + (o.hash || ''));
    if (!rec.ready) { rec.ready = true; wireView(rec.el); if (INIT[view]) INIT[view](); }
    if (view === 'commercials' && adFilter) adFilter(pendingFilter || 'all');
    pendingFilter = null;
    navLinks.forEach(a => { const on = keyOf(a.href) === key; a.classList.toggle('is-on', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    toned = $$('[data-tone]', rec.el).concat(footEl);
    megaLayout();
    const at = o.hash && document.getElementById(decodeURIComponent(o.hash.slice(1)));
    if (at) at.scrollIntoView({ behavior: 'instant' }); else if (o.back && scrolls[key]) window.scrollTo({ top: scrolls[key], behavior: 'instant' }); else if (!o.first || !location.hash) toTop();
    onScroll();
    if (o.focus) { const h = $('h1, .h2', rec.el); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); } }
  }
  function show(key, o = {}) {
    if (switching) return;
    if (key === current) { window.scrollTo({ top: 0, behavior: RM ? 'auto' : 'smooth' }); return; }
    const from = scrollY; const got = fetchPage(key); const lost = () => { location.href = key; };
    const opts = Object.assign({ focus: true, from }, o);
    if (RM) { got.then(() => swap(key, opts), lost); return; }
    switching = true; curtain.classList.add('in');
    Promise.all([got, new Promise(r => setTimeout(r, 500))]).then(() => {
      swap(key, opts); curtain.classList.remove('in'); curtain.classList.add('out');
      setTimeout(() => { curtain.classList.remove('out'); switching = false; if (PATHS && keyOf(location.href) !== current) show(keyOf(location.href) || current, { back: true }); }, 640);
    }, lost);
  }
  if (PATHS) {
    try { history.scrollRestoration = 'manual'; } catch (e) { /* old browsers */ }
    addEventListener('popstate', () => {
      const k = keyOf(location.href); if (!k) { location.reload(); return; }
      if (caseOpen) closeCase(); if (k !== current) show(k, { back: true, hash: location.hash });
    });
    // fetch a page as soon as the pointer or finger reaches its link
    ['pointerover', 'touchstart'].forEach(t => document.addEventListener(t, e => {
      const a = e.target.closest && e.target.closest('a[href]'); if (!a || a.dataset.case || a.target === '_blank') return;
      const k = keyOf(a.href); if (k && !pages.has(k)) fetchPage(k).catch(() => {});
    }, { passive: true }));
  } else addEventListener('hashchange', () => { const k = keyOf(location.href); if (!k) return; if (caseOpen) closeCase(); if (k !== current) show(k); });
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href]');
    if (!a || a.dataset.case || a.target === '_blank' || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const k = keyOf(a.href); if (!k) return;
    const hash = PATHS ? new URL(a.href).hash : '';
    if (hash && k === current) return; // a link within the page
    pendingFilter = a.dataset.f || null;
    if (PATHS) { e.preventDefault(); if (!mnav.hidden) toggleMenu(false); show(k, { push: true, hash }); }
    else if (k === current) { e.preventDefault(); if (!mnav.hidden) toggleMenu(false); show(k); }
  });

  /* ================= scroll-driven bits ================= */
  const head = $('#head'); let lastY = scrollY;
  const footWord = $('.foot-word span');
  function onScroll() {
    const y = scrollY;
    if (!caseOpen) head.classList.toggle('hide', y > lastY && y > 200);
    // over the home film the bar starts clear (logo on the picture) and darkens as the page scrolls
    const st = view === 'home' ? $('#stage') : null;
    if (st && st.offsetHeight) { const k = clamp(y / (st.offsetHeight * .55), 0, 1); head.style.setProperty('--hd', k.toFixed(3)); head.classList.toggle('prog', k < 1); head.classList.toggle('solid', k >= 1); }
    else { head.classList.remove('prog'); head.classList.toggle('solid', y > 40); }
    lastY = y;
    let th = 'dark'; for (const s of toned) { const r = s.getBoundingClientRect(); if (r.height && r.top <= 40 && r.bottom > 40) { th = s.dataset.tone; break; } }
    head.classList.toggle('on-light', th === 'light');
    megaScroll();
    if (view === 'home' && mani && !RM) { const r = mani.getBoundingClientRect(); const pr = clamp((innerHeight * .85 - r.top) / (r.height + innerHeight * .35), 0, 1); const lit = Math.round(pr * maniWords.length); maniWords.forEach((w, i) => w.classList.toggle('lit', i < lit)); }
    if (view === 'studio' && nextSec) {
      const r = nextSec.getBoundingClientRect(); const pr = clamp((innerHeight - r.top) / (innerHeight + r.height), 0, 1);
      nextSec.style.setProperty('--bar', RM ? '12vh' : (50 - 38 * clamp(pr * 2, 0, 1)) + 'vh');
      if (!RM) nextImg.style.transform = 'translate3d(0,' + ((pr - .5) * -12) + '%,0)';
    }
    { const r = footWord.getBoundingClientRect(); const pr = clamp((innerHeight - r.top) / (innerHeight * .6), 0, 1); footWord.style.setProperty('--fs', RM ? 1 : (.82 + .18 * pr)); }
  }
  let ticking = false;
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(() => { ticking = false; onScroll(); }); } }, { passive: true });
  addEventListener('resize', () => { megaLayout(); onScroll(); });

  /* ================= keys ================= */
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') { if (lbClose()) return; if (caseOpen) closeCase(); else if (!$('#mnav').hidden) toggleMenu(false); }
    if (caseOpen && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { e.preventDefault(); vStep(e.key === 'ArrowRight' ? 1 : -1); }
    if (caseOpen && e.key === 'Tab') {
      const f = $$('button, [tabindex="0"]', cs).filter(x => x.offsetParent); if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });

  /* ================= cursor ================= */
  if (FINE && !RM) {
    body.classList.add('has-cursor');
    const cur = $('.cursor'), dot = $('.cursor-dot'), ring = $('.cursor-ring'), lab = $('.cursor-label');
    let mx = innerWidth / 2, my = innerHeight / 2, rx = mx, ry = my;
    addEventListener('mousemove', e => { mx = e.clientX; my = e.clientY; dot.style.transform = 'translate3d(' + mx + 'px,' + my + 'px,0)'; }, { passive: true });
    (function loop() { rx += (mx - rx) * .3; ry += (my - ry) * .3; ring.style.transform = 'translate3d(' + rx + 'px,' + ry + 'px,0)'; requestAnimationFrame(loop); })();
    document.addEventListener('mouseover', e => { const t = e.target.closest('[data-cursor]'); cur.classList.toggle('big', !!t); if (t) lab.textContent = t.dataset.cursor; cur.classList.toggle('off', !!e.target.closest('input:not([type=radio]), textarea, select, iframe')); });
    document.addEventListener('mouseleave', () => cur.style.opacity = '0'); document.addEventListener('mouseenter', () => cur.style.opacity = '1');
  }

  /* ================= mobile menu ================= */
  const mnav = $('#mnav'), mbtn = $('#menuBtn');
  function toggleMenu(open) { mnav.hidden = !open; mbtn.setAttribute('aria-expanded', open); body.style.overflow = open ? 'hidden' : ''; }
  mbtn.addEventListener('click', () => toggleMenu(mnav.hidden));
  $$('a', mnav).forEach(a => a.addEventListener('click', () => toggleMenu(false)));

  /* ================= contact ================= */
  const MAIL = 'info@gentlemenproductions.co';
  function initContact() {
  $('#copyMail').addEventListener('click', async e => {
    const b = e.currentTarget; let ok = false;
    try { await navigator.clipboard.writeText(MAIL); ok = true; } catch (err) {
      try { const r = document.createRange(); r.selectNodeContents($('#mailLink')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); ok = document.execCommand && document.execCommand('copy'); } catch (e2) { ok = false; }
    }
    b.textContent = ok ? 'Copied' : 'Selected'; setTimeout(() => { b.textContent = 'Copy'; }, 1800);
  });
  $('#brief').addEventListener('submit', e => {
    e.preventDefault(); const f = e.currentTarget; const note = $('#briefNote');
    const name = f.name.value.trim(), email = f.email.value.trim();
    if (!name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { note.textContent = 'Please add your name and a working email.'; return; }
    const type = (f.querySelector('input[name=type]:checked') || {}).value || ''; const need = (f.querySelector('input[name=need]:checked') || {}).value || '';
    const subject = 'Brief: ' + type + (f.company.value.trim() ? ' for ' + f.company.value.trim() : '');
    const bodyTxt = 'Name: ' + name + '\nCompany: ' + f.company.value.trim() + '\nEmail: ' + email + '\nType: ' + type + '\nNeed: ' + need + '\n\n' + f.msg.value.trim();
    try { const a = el('a'); a.href = 'mailto:' + MAIL + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(bodyTxt); a.target = '_blank'; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove(); } catch (err) { /* sandboxed */ }
    note.textContent = 'Thank you, ' + name + '. Your email app should open with the brief. If it does not, write to ' + MAIL + '.';
  });
  }

  /* ================= go ================= */
  swap(PATHS ? location.pathname : keyOf(location.href) || 'home', { first: true });
  runLoader(heroFirst, view !== 'home');
})();
