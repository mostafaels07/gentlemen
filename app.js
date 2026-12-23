/* Gentlemen Productions & Co. · site script (no dependencies) */
(() => {
  'use strict';
  const D = window.GP;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const FINE = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const CAT = { ad: 'Commercial', event: 'Live event', film: 'Film', place: 'Location' };
  
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const pad = (n, l = 2) => String(n).padStart(l, '0');
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const caseById = Object.fromEntries(D.cases.map(c => [c.id, c]));
  const body = document.body;
  const toTop = () => { try { window.scrollTo({ top: 0, left: 0, behavior: 'instant' }); } catch (e) { window.scrollTo(0, 0); } };

  /* ================= loader (first visit only) ================= */
  const loader = $('#loader');
  let seen = false;
  try { seen = sessionStorage.getItem('gp-seen') === '1'; sessionStorage.setItem('gp-seen', '1'); } catch (e) { seen = false; }
  function finishLoading(quick) {
    body.classList.add('ready');
    if (RM || quick) { loader.classList.add('gone'); body.classList.remove('is-loading'); return; }
    loader.classList.add('out');
    setTimeout(() => { loader.classList.add('gone'); body.classList.remove('is-loading'); }, 1150);
  }
  function runLoader(firstImage) {
    if (RM || seen) { finishLoading(true); return; }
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
  const heroAPI = (() => {
    const H = D.hero, n = H.length;
    const heroEl = $('#hero'), stage = $('#stage'), slidesEl = $('#slides');
    const PORTRAIT = '(orientation: portrait) and (max-width: 900px)';
    const SLIDE_MS = 8750, DUR = 1250, C = 131.95;
    const ring = $('#ring'), playBtn = $('#playBtn'), idxList = $('#reelIndex');
    $('#cntN').textContent = pad(n);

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
      const url = i => `img/mo/${m.k}/${set}/${String(i).padStart(3, '0')}.webp`;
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

    // ---- Vimeo's own player, embedded in a hero slide (background mode: muted, looping, no controls).
    // It sits over the still and fades in once Vimeo's player API reports the film playing, so a slow or
    // blocked player never shows a black box. Sized like object-fit: cover; v.c trims burnt-in letterbox bars.
    // Add ?vmdebug=1 to the address to show the player at once (to see what Vimeo itself displays).
    const VMDEBUG = /[?&]vmdebug/.test(location.search);
    let vmLib = null;
    function vimeoLib() {
      if (window.Vimeo && window.Vimeo.Player) return Promise.resolve(window.Vimeo);
      if (!vmLib) vmLib = new Promise((ok, no) => { const sc = document.createElement('script'); sc.src = 'https://player.vimeo.com/api/player.js'; sc.async = true; sc.onload = () => ok(window.Vimeo); sc.onerror = no; document.head.appendChild(sc); });
      return vmLib;
    }
    function Vim(s, v) {
      let ifr = null, pl = null, want = false, av = 16 / 9, last = -1, stall = 0, nudges = 0;
      function size() {
        if (!ifr) return; const sw = s.f.clientWidth, sh = s.f.clientHeight; if (!sw || !sh) return;
        const c = v.c && Math.abs(av - 16 / 9) < .03 ? v.c : av;
        const soft = v.pz && sw / sh < 1;
        const W = Math.max(sw, sh * c * (soft ? v.pz : 1));
        ifr.classList.toggle('fade', !!soft);
        ifr.style.width = Math.ceil(W) + 'px'; ifr.style.height = Math.ceil(W / av) + 'px';
      }
      const show = () => { if (want) ifr.classList.add('on'); };
      function make() {
        ifr = el('iframe', 'vm'); ifr.title = s.f.getAttribute('aria-label') || ''; ifr.setAttribute('aria-hidden', 'true'); ifr.tabIndex = -1;
        ifr.allow = 'autoplay; fullscreen; picture-in-picture'; ifr.setAttribute('frameborder', '0');
        ifr.src = `https://player.vimeo.com/video/${v.id}?background=1&autoplay=1&loop=1&muted=1&autopause=0&dnt=1` + (v.t ? `#t=${v.t}s` : '');
        s.f.appendChild(ifr); size();
        if (VMDEBUG) ifr.classList.add('on');
        vimeoLib().then(V => {
          pl = new V.Player(ifr);
          pl.on('timeupdate', d => { if (!d) return; if (d.seconds !== last) { last = d.seconds; stall = 0; nudges = 0; } if (d.seconds > .05) show(); });
          pl.on('play', show); pl.on('playing', show);
          Promise.all([pl.getVideoWidth(), pl.getVideoHeight()]).then(([w, h]) => { if (w && h) { av = w / h; size(); } }).catch(() => {});
          (want ? pl.play() : pl.pause()).catch(() => {});
        }).catch(() => {});
      }
      addEventListener('resize', size);
      return {
        start() { if (!ifr) make(); if (!want) { want = true; stall = 0; if (pl) pl.play().catch(() => {}); } },
        pause() { if (want) { want = false; if (pl) pl.pause().catch(() => {}); } },
        warm() { if (!ifr) make(); }, live: () => !!(ifr && ifr.classList.contains('on')),
        rewind() {},
        // watchdog: if the film on screen stops moving for 1.5 s, ask it to play again; if that
        // doesn't help, step it forward a fraction of a second (gets a stuck stream going again)
        tick(dt) {
          if (!want || !pl || last < 0) return; stall += dt; if (stall < 1500) return; stall = 0; nudges++;
          pl.getPaused().then(p => {
            if (p || nudges < 2) return pl.play();
            return pl.getCurrentTime().then(t => pl.setCurrentTime(t + .25)).then(() => pl.play());
          }).catch(() => {});
        }
      };
    }

    const slides = H.map((h, i) => {
      const f = el('div', 'slide');
      f.setAttribute('role', 'group'); f.setAttribute('aria-roledescription', 'slide');
      f.setAttribute('aria-label', (i + 1) + ' of ' + n + ': ' + h.title + ', ' + h.meta);
      if (h.fx) f.style.setProperty('--fx', (h.fx * 100) + '%');
      const pic = el('picture'); const src = el('source'); src.media = PORTRAIT; src.sizes = '100vw';
      const im = el('img'); im.alt = h.alt; im.sizes = '100vw'; im.decoding = 'async'; im.draggable = false;
      pic.append(src, im); f.appendChild(pic); slidesEl.appendChild(f);
      const s = { f, im, src, ready: null };
      if (h.vm && !RM) s.mo = Vim(s, h.vm); else if (h.mo && !RM) s.mo = Motion(s, h.mo);
      return s;
    });
    function load(i) {
      const s = slides[i]; if (s.ready) return s.ready; const k = H[i].k;
      s.src.srcset = `img/h3/${k}-p720.webp 720w, img/h3/${k}-p1080.webp 1080w`;
      s.im.srcset = `img/h3/${k}-1280.webp 1280w, img/h3/${k}-1920.webp 1920w, img/h3/${k}-2560.webp 2560w`;
      if (i === 0) s.im.fetchPriority = 'high';
      s.im.src = `img/h3/${k}-1920.webp`;
      s.ready = (s.im.decode ? s.im.decode() : new Promise(r => { s.im.onload = r; s.im.onerror = r; })).catch(() => {});
      return s.ready;
    }

    // reel index (labelled thumbnails)
    const items = H.map((h, i) => {
      const li = el('li'); const b = el('button', 'ri'); b.type = 'button';
      b.setAttribute('aria-label', 'Show ' + (i + 1) + ' of ' + n + ': ' + h.title);
      const th = el('img', 'ri-img'); th.src = `img/h3/${h.k}-t.webp`; th.alt = ''; th.loading = 'lazy'; th.decoding = 'async'; th.draggable = false;
      b.append(th, el('span', 'ri-n', pad(i + 1)), el('span', 'ri-t', h.title), el('span', 'ri-m', h.meta));
      b.addEventListener('click', () => go(i, { user: true }));
      li.appendChild(b); idxList.appendChild(li); return b;
    });

    let idx = 0, anim = 0, busy = false, pending = -1;
    let playing = !RM, hoverUI = false, visible = true, dragging = false, elapsed = 0;

    function setUI(k) {
      $('#cntI').textContent = pad(k + 1);
      $('#capN').textContent = pad(k + 1) + ' / ' + pad(n); $('#capT').textContent = H[k].title; $('#capM').textContent = H[k].meta;
      items.forEach((b, j) => b.setAttribute('aria-current', j === k ? 'true' : 'false'));
      const li = items[k].parentElement;
      if (idxList.scrollWidth > idxList.clientWidth + 4) {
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
      idx = to; busy = false; elapsed = 0;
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
    $('#prevBtn').addEventListener('click', () => prev({ user: true }));
    $('#nextBtn').addEventListener('click', () => next({ user: true }));
    $('#openBtn').addEventListener('click', () => openCase(H[idx].case));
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
      if (playing && visible && !hoverUI && !busy && !dragging && !document.hidden && !body.classList.contains('is-loading')) {
        elapsed += dt; if (elapsed >= SLIDE_MS) { elapsed = 0; next(); }
      }
      ring.style.strokeDashoffset = (C * (1 - clamp(elapsed / SLIDE_MS, 0, 1))).toFixed(2);
      const moOK = !held && visible && !document.hidden;
      for (const s of slides) if (s.mo) {
        if (moOK && (s.f.classList.contains('is-cur') || s.f.classList.contains('is-in'))) { s.mo.start(); s.mo.tick(dt); } else s.mo.pause();
      }
      const cur = slides[idx], nx = slides[(idx + 1) % n];
      if (moOK && nx.mo && (!cur.mo || cur.mo.live())) nx.mo.warm();
      requestAnimationFrame(loop);
    })(last);

    // swipe / drag to scrub between frames
    (function swipe() {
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
    first.then(() => { load(1); load(n - 1); });
    return { first };
  })();

  /* ================= clock ================= */
  const clockEl = $('#clock'); let fmt = null;
  try { fmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }); } catch (e) { fmt = null; }
  function clock() { clockEl.textContent = fmt ? fmt.format(new Date()) : new Date().toTimeString().slice(0, 8); }
  clock(); setInterval(clock, 1000);

  /* ================= home: selected work ================= */
  function initHome() {
    const g = $('#selGrid');
    D.featured.forEach((f, i) => {
      const c = caseById[f.case]; if (!c) return;
      const a = el('a', 'sel-card'); a.href = '#commercials'; a.dataset.case = c.id; a.dataset.cursor = 'Open'; a.setAttribute('data-reveal', '');
      a.setAttribute('aria-label', c.title + '. ' + f.role + '. Open the case');
      const m = el('div', 'sc-media'); const im = el('img');
      im.srcset = `img/c2/${f.img}-800.webp 800w, img/c2/${f.img}-1600.webp 1600w`; im.sizes = '(max-width: 820px) 100vw, 50vw'; im.width = 1600; im.height = 900;
      im.src = `img/c2/${f.img}-800.webp`; im.alt = f.alt || (c.title + ', film still'); im.loading = 'lazy'; im.decoding = 'async';
      m.append(im, el('span', 'sc-kind mono', CAT[c.cat]), el('span', 'sc-n mono', pad(i + 1) + ' / ' + pad(D.featured.length)));
      const bd = el('div', 'sc-body'); bd.appendChild(el('h3', null, c.title));
      const r = el('p', 'sc-role'); r.append(el('b', null, f.role), el('span', 'mono', f.w)); bd.appendChild(r);
      a.append(m, bd); g.appendChild(a); watchReveal(a);
    });
  }

  /* ================= shared case grid ================= */
  function roleFill(p, role) { p.textContent = ''; (role || '').split(' · ').forEach(t => p.appendChild(el('span', 'rl', t))); return p; }
  function buildGrid(grid, list, hrefView) {
    list.forEach((c, i) => {
      const a = el('a', 'card'); a.href = '#' + hrefView; a.dataset.case = c.id; a.dataset.cat = c.cat; a.dataset.cursor = 'Open';
      a.setAttribute('aria-label', c.title + ', ' + CAT[c.cat] + (c.role ? '. ' + c.role : '') + '. Open the case');
      const m = el('div', 'card-media');
      c.imgs.slice(0, 4).forEach((g, k) => { const im = el('img', k ? 'flip' : ''); im.alt = k ? '' : c.title + ', ' + g.cap; if (k) im.dataset.src = g.src; else { im.src = g.src; im.loading = 'lazy'; im.decoding = 'async'; } m.appendChild(im); });
      m.appendChild(el('span', 'card-tag mono', CAT[c.cat])); m.appendChild(el('span', 'card-rec mono', '● ' + c.imgs.length + (c.imgs.length === 1 ? ' frame' : ' frames')));
      const bd = el('div', 'card-body'); const tx = el('div'); tx.appendChild(el('h3', null, c.title));
      tx.appendChild(el('p', 'c-kind mono', c.kind + (c.meta && c.meta !== c.kind && !/^Commercial$/.test(c.meta) ? ' · ' + c.meta : '')));
      if (c.role) tx.appendChild(roleFill(el('p', 'c-kind mono c-role' + (c.ours ? ' is-ours' : '')), c.role));
      if (c.credit && !c.ours) tx.appendChild(el('p', 'c-kind mono c-with', 'With ' + c.credit));
      bd.append(tx, el('span', 'c-n mono', pad(i + 1))); a.append(m, bd); grid.appendChild(a);
      let timer = null, k = 0; const flips = () => $$('img.flip', m);
      a.addEventListener('mouseenter', () => {
        if (RM) return; flips().forEach(im => { if (!im.src && im.dataset.src) im.src = im.dataset.src; });
        timer = setInterval(() => { const f = flips(); if (!f.length) return; f.forEach(x => x.classList.remove('on')); k = (k + 1) % (f.length + 1); if (k) f[k - 1].classList.add('on'); }, 700);
      });
      a.addEventListener('mouseleave', () => { clearInterval(timer); k = 0; flips().forEach(x => x.classList.remove('on')); });
    });
    const PATTERN = [['w8'], ['tall'], [], [], [], ['w6'], ['w6']];
    const layoutGrid = () => $$('.card:not(.hide)', grid).forEach((c, i) => { c.classList.remove('w8', 'w6', 'tall'); PATTERN[i % 7].forEach(k => c.classList.add(k)); });
    layoutGrid();
    return layoutGrid;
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
    const order = ['finish-bosch', 'district-5', 'barns', 'il-monte-galala', 'nadec', 'asar', 'majhool', 'finish-hygiene', 'strepsils', 'midar', 'diesel-pablo', 'ghaba', 'mazloum'];
    const list = order.map(id => caseById[id]).filter(c => c && c.grp === 'co' && c.cat !== 'event');
    D.cases.forEach(c => { if (c.grp === 'co' && c.cat !== 'event' && !list.includes(c)) list.push(c); });
    adFilter = wireFilters($('#adFilters'), grid, buildGrid(grid, list, 'commercials'));
  }

  /* ================= big-night scroll panels (Live events, Nour's work) ================= */
  const megas = [];
  const PORTRAIT_MQ = '(orientation: portrait) and (max-width: 900px)';
  function buildMega(sec, list, view) {
    const track = $('.mega-track', sec); $('.m-tot', sec).textContent = pad(list.length);
    list.forEach((c, i) => {
      const a = el('article', 'panel');
      const fig = el('figure'); const pic = el('picture'); const im = el('img');
      if (c.coverP) { const so = el('source'); so.media = PORTRAIT_MQ; so.srcset = c.coverP; pic.appendChild(so); }
      if (c.cover) { im.srcset = c.cover + '-1280.webp 1280w, ' + c.cover + '-1920.webp 1920w, ' + c.cover + '-2560.webp 2560w'; im.sizes = '100vw'; im.src = c.cover + '-1920.webp'; }
      else im.src = c.imgs[0].src;
      im.alt = c.title + ', ' + c.imgs[0].cap;
      im.loading = i < 2 ? 'eager' : 'lazy'; im.decoding = 'async'; pic.appendChild(im); fig.appendChild(pic); a.appendChild(fig);
      const copy = el('div', 'panel-copy');
      const l = el('div'); l.appendChild(el('p', 'panel-n', pad(i + 1) + ' / ' + pad(list.length) + ' · ' + c.kind)); l.appendChild(el('h3', null, c.title));
      if (c.ar) { const ar = el('p', 'p-ar', c.ar); ar.lang = 'ar'; ar.dir = 'rtl'; l.appendChild(ar); }
      const r = el('div'); r.appendChild(el('p', 'p-meta mono', c.meta)); if (c.blurb) r.appendChild(el('p', 'p-blurb', c.blurb));
      if (c.role) r.appendChild(roleFill(el('p', 'p-credit mono c-role'), c.role));
      if (c.credit) r.appendChild(el('p', 'p-credit mono', 'With ' + c.credit));
      const b = el('button', 'open-btn'); b.type = 'button'; b.dataset.case = c.id; b.dataset.cursor = 'Open'; b.append('Open the case (' + c.imgs.length + (c.imgs.length === 1 ? ' frame)' : ' frames)')); const w = el('span', 'arr', '→'); w.setAttribute('aria-hidden', 'true'); b.appendChild(w); r.appendChild(b);
      copy.append(l, r); a.appendChild(copy); track.appendChild(a);
    });
    megas.push({ sec, track, list, view, panels: $$('.panel', track), on: false });
    megaLayout();
  }
  function megaLayout() {
    megas.forEach(m => {
      m.on = innerWidth > 820 && !RM && m.list.length > 1;
      m.sec.style.height = m.on ? (m.list.length * 100) + 'vh' : '';
      m.sec.classList.toggle('stacked', !m.on);
      if (!m.on) { m.track.style.transform = ''; m.panels.forEach(p => { p.querySelector('img').style.transform = ''; }); }
    });
  }
  function megaScroll() {
    megas.forEach(m => {
      if (!m.on || current !== m.view) return;
      const r = m.sec.getBoundingClientRect(); const span = r.height - innerHeight; if (span <= 0) return;
      const pr = clamp(-r.top / span, 0, 1); const x = pr * (m.list.length - 1);
      m.track.style.transform = 'translate3d(' + (-x * innerWidth) + 'px,0,0)';
      m.panels.forEach((p, i) => { const loc = clamp(x - i, -1, 1); p.querySelector('img').style.transform = 'translate3d(' + (loc * 7) + '%,0,0) scale(' + (1 + Math.abs(loc) * .06) + ')'; });
      $('.m-idx', m.sec).textContent = pad(Math.round(x) + 1); $('.mega-bar i', m.sec).style.width = (pr * 100) + '%';
    });
  }

  /* ================= live events (company work only) ================= */
  function initEvents() {
    buildMega($('#evMega'), D.cases.filter(c => c.grp === 'co' && c.cat === 'event'), 'events');
  }

  /* ================= Nour's past work ================= */
  let nourFilter = null;
  function initNour() {
    buildMega($('#nourMega'), D.cases.filter(c => c.grp !== 'co' && c.mega), 'nour');
    const grid = $('#nourGrid');
    const order = ['el-abd', 'hdb', 'helw-el-sham', 'halwani', 'mena-house', 'badr', 'contact', 'tmg-privado', 'toyota', 'valu', 'didi', 'sprite', 'we-akram',
      'iwd', 'skydive', 'khufu', 'experience-egypt', 'bos-ya-kbeer', 'nmec', 'mcit'];
    const list = order.map(id => caseById[id]).filter(c => c && c.grp !== 'co' && !c.mega);
    D.cases.forEach(c => { if (c.grp !== 'co' && !c.mega && !list.includes(c)) list.push(c); });
    nourFilter = wireFilters($('#nourFilters'), grid, buildGrid(grid, list, 'nour'));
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
      const f = el('figure', g.h > g.w ? 'is-tall' : null); const im = el('img'); im.src = g.src; im.alt = c.title + ', ' + g.cap; im.loading = i < 2 ? 'eager' : 'lazy'; im.decoding = 'async';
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
  document.addEventListener('click', e => { const t = e.target.closest('[data-case]'); if (!t) return; e.preventDefault(); openCase(t.dataset.case); });

  /* ================= stills: on set strip + archive ================= */
  let lbClose = () => {};
  function initStills() {
    const strip = $('#stripScroll');
    D.bts.forEach(b => {
      const f = el('figure', 'frame'); const im = el('img'); im.src = b.src; im.alt = b.title + ', ' + b.cap.toLowerCase(); im.loading = 'lazy'; im.decoding = 'async'; im.width = b.w; im.height = b.h; im.draggable = false;
      const cap = el('figcaption', 'mono'); cap.appendChild(el('b', null, b.title)); cap.append(b.cap); f.append(im, cap); strip.appendChild(f);
    });
    $$('#strip .arrow').forEach(a => a.addEventListener('click', () => strip.scrollBy({ left: +a.dataset.dir * strip.clientWidth * .7, behavior: RM ? 'auto' : 'smooth' })));
    (function drag() {
      let down = false, sx = 0, sl = 0;
      strip.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') return; down = true; sx = e.clientX; sl = strip.scrollLeft; strip.classList.add('dragging'); });
      addEventListener('pointermove', e => { if (!down) return; strip.scrollLeft = sl - (e.clientX - sx); });
      addEventListener('pointerup', () => { if (!down) return; down = false; strip.classList.remove('dragging'); });
    })();

    const list = $('#archList'), peek = $('#archPeek'), peekImg = peek.querySelector('img'), peekTxt = peek.querySelector('span');
    D.archive.forEach((a, i) => {
      const li = el('li', 'arow'); li.tabIndex = 0; li.setAttribute('role', 'button'); li.dataset.i = i; li.dataset.cat = a.c;
      li.dataset.q = ' ' + (a.t + ' ' + CAT[a.c] + ' ' + a.s).toLowerCase().replace(/[^a-z0-9\u0600-\u06ff]+/g, ' ');
      li.setAttribute('aria-label', a.t + ', ' + CAT[a.c] + ', ' + a.s + '. View frame');
      const t = el('span', 'a-t'); const th = el('img'); th.dataset.src = a.src; th.alt = ''; t.appendChild(th); t.append(a.t);
      if (a.case) { const s = el('span', 'star', '◆'); s.title = 'Featured case'; t.appendChild(s); }
      li.append(el('span', 'a-n', pad(i + 1, 3)), t, el('span', 'a-c', CAT[a.c]), el('span', 'a-s', a.s));
      list.appendChild(li);
    });
    const rows = $$('.arow', list);
    const thumbIO = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { const im = e.target.querySelector('.a-t img'); if (im && !im.src && getComputedStyle(im).display !== 'none') im.src = im.dataset.src; } }), { rootMargin: '300px' });
    rows.forEach(r => thumbIO.observe(r));
    let archF = 'all', archQ = '';
    function archFilter() {
      const terms = archQ.replace(/[^a-z0-9\u0600-\u06ff]+/g, ' ').trim().split(' ').filter(Boolean);
      let n = 0; rows.forEach(r => { const ok = (archF === 'all' || r.dataset.cat === archF) && terms.every(t => r.dataset.q.includes(' ' + t)); r.classList.toggle('hide', !ok); if (ok) n++; });
      $('#archCount').textContent = 'Showing ' + n + ' of ' + rows.length + ' shoots · ◆ marks a featured case';
    }
    archFilter();
    $('#archSearch').addEventListener('input', e => { archQ = e.target.value.trim().toLowerCase(); archFilter(); });
    $$('#archFilters .chip').forEach(b => b.addEventListener('click', () => { $$('#archFilters .chip').forEach(x => { x.classList.toggle('is-on', x === b); x.setAttribute('aria-pressed', x === b); }); archF = b.dataset.f; archFilter(); }));
    let px = 0, py = 0, cx = 0, cy = 0, peekOn = false;
    if (FINE) {
      list.addEventListener('mouseover', e => { const r = e.target.closest('.arow'); if (!r) return; const a = D.archive[+r.dataset.i]; peekImg.src = a.src; peekTxt.textContent = a.s; peek.classList.add('on'); peekOn = true; });
      list.addEventListener('mouseleave', () => { peek.classList.remove('on'); peekOn = false; });
      addEventListener('mousemove', e => { px = e.clientX; py = e.clientY; }, { passive: true });
      (function loop() { cx += (px - cx) * .14; cy += (py - cy) * .14; if (peekOn) peek.style.transform = 'translate3d(' + (cx + 28) + 'px,' + (cy - 110) + 'px,0)'; requestAnimationFrame(loop); })();
    }
    const lb = $('#lb'); let lbCase = null, lbFocus = null;
    function openLB(i) {
      const a = D.archive[i]; lbFocus = document.activeElement;
      $('#lbImg').src = a.src; $('#lbImg').alt = a.t + ', ' + a.s.toLowerCase();
      $('#lbCap').textContent = pad(i + 1, 3) + ' · ' + a.t + ' · ' + CAT[a.c] + ' · ' + a.s;
      lbCase = a.case || null; $('#lbCase').hidden = !lbCase; lb.hidden = false; body.style.overflow = 'hidden'; $('#lbClose').focus();
    }
    lbClose = () => { if (lb.hidden) return false; lb.hidden = true; if (!caseOpen) body.style.overflow = ''; if (lbFocus) lbFocus.focus({ preventScroll: true }); return true; };
    list.addEventListener('click', e => { const r = e.target.closest('.arow'); if (r) openLB(+r.dataset.i); });
    list.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.classList.contains('arow')) { e.preventDefault(); openLB(+e.target.dataset.i); } });
    $('#lbClose').addEventListener('click', lbClose);
    lb.addEventListener('click', e => { if (e.target === lb) lbClose(); });
    $('#lbCase').addEventListener('click', () => { const c = lbCase; lbClose(); if (c) openCase(c); });
  }

  /* ================= studio: names ================= */
  function initStudio() {
    function marquee(box, kicker, names) {
      const t = el('div', 'mq-track');
      for (let r = 0; r < 2; r++) {
        t.appendChild(el('span', 'mq-kicker', kicker));
        names.forEach((nm, i) => { t.appendChild(i % 3 === 1 ? el('em', null, nm) : el('span', null, nm)); t.appendChild(el('i')); });
      }
      box.appendChild(t);
    }
    marquee($('#mqClients'), 'Brands', D.clients);
    marquee($('#mqAgencies'), 'Agencies', D.agencies);
    marquee($('#mqHouses'), 'Production houses', D.houses);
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
  $$('[data-split]').forEach(h => { const lbl = h.textContent; h.setAttribute('aria-label', lbl); splitWords(h, { n: 0 }); $$('.wd', h).forEach(w => w.setAttribute('aria-hidden', 'true')); });
  const mani = $('[data-words]');
  (function () { const words = mani.textContent.trim().split(/\s+/); mani.setAttribute('aria-label', mani.textContent.trim()); mani.textContent = ''; words.forEach((w, i) => { const s = el('span', 'w', w); s.setAttribute('aria-hidden', 'true'); mani.appendChild(s); if (i < words.length - 1) mani.append(' '); }); })();
  const maniWords = $$('.w', mani);
  const revealIO = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); revealIO.unobserve(e.target); } }), { threshold: .12, rootMargin: '0px 0px -5% 0px' });
  function watchReveal(e) {
    const sib = $$(':scope > [data-reveal]', e.parentElement); const k = sib.indexOf(e); if (k > 0) e.style.transitionDelay = (Math.min(k, 5) * 0.08) + 's';
    if (RM) e.classList.add('in'); else revealIO.observe(e);
  }
  $$('[data-reveal]').forEach(watchReveal);
  $$('[data-split]').forEach(e => RM ? e.classList.add('in') : revealIO.observe(e));
  const countIO = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return; countIO.unobserve(e.target);
    const to = +e.target.dataset.count; const t0 = performance.now(); const d = RM ? 1 : 1700;
    (function step(now) { const f = clamp((now - t0) / d, 0, 1); e.target.textContent = Math.round(to * (1 - Math.pow(1 - f, 3))).toLocaleString('en-US') + (f >= 1 ? (e.target.dataset.suffix || '') : ''); if (f < 1) requestAnimationFrame(step); })(t0);
  }), { threshold: .5 });
  $$('[data-count]').forEach(e => countIO.observe(e));

  /* ================= pages (hash views) ================= */
  const VIEWS = ['home', 'commercials', 'events', 'nour', 'services', 'studio', 'contact'];
  const TITLES = { home: 'Gentlemen Productions & Co.', commercials: 'Commercials & films · Gentlemen Productions & Co.', events: 'Live events · Gentlemen Productions & Co.', nour: 'Nour Amr’s past work · Gentlemen Productions & Co.', services: 'Services · Gentlemen Productions & Co.', studio: 'Studio · Gentlemen Productions & Co.', contact: 'Contact · Gentlemen Productions & Co.' };
  const viewEls = Object.fromEntries($$('.view').map(v => [v.dataset.view, v]));
  const INIT = { home: initHome, commercials: initCommercials, events: initEvents, nour: initNour, studio: initStudio };
  const inited = {}; const curtain = $('#curtain'); const navLinks = $$('.nav a, .foot-nav a, #mnav a');
  let current = null, switching = false, pendingFilter = null;
  function viewFromHash() { const h = decodeURIComponent(location.hash.replace(/^#/, '')); if (!h || h === 'home' || h === 'top') return 'home'; if (h === 'work') return 'commercials'; if (h === 'stills') return 'nour'; return VIEWS.includes(h) ? h : null; }
  function swap(name, focus) {
    Object.entries(viewEls).forEach(([k, v]) => { v.hidden = k !== name; });
    current = name; document.title = TITLES[name];
    if (!inited[name] && INIT[name]) { inited[name] = true; INIT[name](); }
    if (pendingFilter && pendingFilter.view === name) { if (pendingFilter.f && adFilter) adFilter(pendingFilter.f); if (pendingFilter.arch) { const b = $('#archFilters .chip[data-f="' + pendingFilter.arch + '"]'); if (b) b.click(); } } else if (name === 'commercials' && adFilter) adFilter('all');
    pendingFilter = null;
    navLinks.forEach(a => { const on = a.getAttribute('href') === '#' + name; a.classList.toggle('is-on', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    toTop(); megaLayout(); onScroll();
    if (focus) { const h = $('h1, .h2', viewEls[name]); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); } }
  }
  function show(name, animate) {
    if (switching) return;
    if (name === current) { window.scrollTo({ top: 0, behavior: RM ? 'auto' : 'smooth' }); return; }
    if (!animate || RM) { swap(name, animate); return; }
    switching = true; curtain.classList.add('in');
    setTimeout(() => {
      swap(name, true); curtain.classList.remove('in'); curtain.classList.add('out');
      setTimeout(() => { curtain.classList.remove('out'); switching = false; }, 640);
    }, 500);
  }
  addEventListener('hashchange', () => { const v = viewFromHash(); if (!v) return; if (caseOpen) closeCase(); lbClose(); show(v, true); });
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href^="#"]'); if (!a || a.dataset.case) return;
    const v = a.getAttribute('href').slice(1) || 'home';
    if (a.dataset.f) pendingFilter = { view: v, f: a.dataset.f }; if (a.dataset.arch) pendingFilter = { view: v, arch: a.dataset.arch };
    if ((v === current || (v === 'home' && current === 'home')) && VIEWS.includes(v)) { e.preventDefault(); if (!$('#mnav').hidden) toggleMenu(false); show(v, true); }
  });

  /* ================= scroll-driven bits ================= */
  const head = $('#head'); let lastY = scrollY;
  const toned = $$('[data-tone]');
  const nextSec = $('#next'), nextImg = $('#next img'), footWord = $('.foot-word span');
  function onScroll() {
    const y = scrollY;
    if (!caseOpen) head.classList.toggle('hide', y > lastY && y > 200);
    head.classList.toggle('solid', y > 40); lastY = y;
    let th = 'dark'; for (const s of toned) { const r = s.getBoundingClientRect(); if (r.height && r.top <= 40 && r.bottom > 40) { th = s.dataset.tone; break; } }
    head.classList.toggle('on-light', th === 'light');
    megaScroll();
    if (current === 'home' && !RM) { const r = mani.getBoundingClientRect(); const pr = clamp((innerHeight * .85 - r.top) / (r.height + innerHeight * .35), 0, 1); const lit = Math.round(pr * maniWords.length); maniWords.forEach((w, i) => w.classList.toggle('lit', i < lit)); }
    if (current === 'studio') {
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
    $('#stage').dataset.cursor = 'Drag';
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

  /* ================= go ================= */
  swap(viewFromHash() || 'home', false);
  runLoader(heroAPI.first);
})();
