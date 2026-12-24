(() => {
  'use strict';
  document.documentElement.classList.add('js');

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Sticky header ---------- */
  const header = $('.site-header');
  const onScroll = () => header.classList.toggle('scrolled', window.scrollY > 24);
  onScroll();
  addEventListener('scroll', onScroll, { passive: true });

  /* ---------- Mobile nav ---------- */
  const toggle = $('.nav-toggle');
  const nav = $('#primary-nav');
  const setNav = (open) => {
    nav.classList.toggle('open', open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    document.body.style.overflow = open ? 'hidden' : '';
  };
  toggle.addEventListener('click', () => setNav(!nav.classList.contains('open')));
  nav.addEventListener('click', (e) => { if (e.target.closest('a, button')) setNav(false); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') setNav(false); });
  matchMedia('(min-width: 901px)').addEventListener('change', (e) => { if (e.matches) setNav(false); });

  /* ---------- Active nav link on scroll ---------- */
  const sections = { top: $('.hero'), agenda: $('#agenda'), portfolio: $('#portfolio'), about: $('#about') };
  const links = $$('[data-nav]');
  const spy = new IntersectionObserver((entries) => {
    entries.forEach((en) => {
      if (!en.isIntersecting) return;
      const key = Object.keys(sections).find((k) => sections[k] === en.target);
      links.forEach((a) => a.classList.toggle('active', a.dataset.nav === key));
    });
  }, { rootMargin: '-45% 0px -50% 0px' });
  Object.values(sections).forEach((s) => s && spy.observe(s));

  /* ---------- Agenda tabs ---------- */
  const tabs = $$('.tab');
  const panels = $$('.panel');
  const selectStop = (stop, focus = false) => {
    tabs.forEach((t) => {
      const on = t.dataset.stop === stop;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      if (on && focus) t.focus();
    });
    panels.forEach((p) => { p.hidden = p.id !== `panel-${stop}`; });
    const ag = $('#agenda'); if (ag) ag.dataset.stop = stop; // the outlined landmark behind the events follows the city
  };
  { const ag = $('#agenda'); if (ag) ag.dataset.stop = 'dallas'; }
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => selectStop(t.dataset.stop));
    t.addEventListener('keydown', (e) => {
      const map = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
      if (e.key in map) {
        e.preventDefault();
        selectStop(tabs[(i + map[e.key] + tabs.length) % tabs.length].dataset.stop, true);
      } else if (e.key === 'Home') { e.preventDefault(); selectStop(tabs[0].dataset.stop, true); }
      else if (e.key === 'End') { e.preventDefault(); selectStop(tabs.at(-1).dataset.stop, true); }
    });
  });
  // Where a screen comes to rest: its content centred in the space below the header
  const restY = (sec) => {
    const box = $('.container', sec);
    const lift = new DOMMatrixReadOnly(getComputedStyle(sec).transform).m42; // the section may still be mid "rise in" (a few px down)
    const r = box.getBoundingClientRect();
    const headH = header ? header.offsetHeight : 80;
    const room = innerHeight - headH;
    return Math.max(0, Math.round(r.top - lift + scrollY - headH - Math.max(0, (room - r.height) / 2)));
  };
  // Going to the Agenda scrolls so its content (title, cities, events) is centred
  const centerAgenda = () => {
    const sec = $('#agenda');
    if (sec) scrollTo({ top: restY(sec), behavior: reduceMotion ? 'auto' : 'smooth' });
  };
  $$('a[href="#agenda"]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); centerAgenda(); }));
  // Hero "Texas" / "New York" buttons jump to the matching stop
  $$('[data-goto-stop]').forEach((b) => b.addEventListener('click', () => {
    selectStop(b.dataset.gotoStop);
    centerAgenda();
  }));

  /* ---------- "About the tour": skyline that draws itself ----------
     Scrolling down from the hero, the page glides until the skyline picture ends exactly at the bottom of the screen
     and STOPS there, however hard or fast you scroll. The line starts as a short stub on the left; each scroll from
     then on draws it further to the right (the page itself stays put). Only once the whole skyline is drawn does the
     page carry on scrolling as normal. Only on the way down, once per visit, with a mouse or trackpad; scrolling up
     always works straight away. Touch screens and "reduce motion" just show the finished drawing. */
  (() => {
    const about = $('.about-tour'), sky = $('.tour-skyline', about || document);
    if (!about || !sky || reduceMotion || !matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    const STUB = 0.012;        // the line starts as a short stub at the left
    const WHEEL_PX = 430;      // wheel distance that draws the whole skyline
    const SPEED = 0.55;        // fastest the line may be drawn (share of the skyline per second): slow enough for the text to read as typing
    let armed = true, holding = false, ready = false, lastInput = 0, lastY = scrollY, mouseDown = false;
    let draw = STUB, want = STUB, raf = 0, lastT = 0, doneTimer = 0;

    /* The text types itself in step with the line. The letters not yet typed are painted transparent (CSS Custom Highlight),
       so the page's text is never split up and nothing moves. Browsers without that feature simply show all the text. */
    const copy = $('.about-copy-tour', about);
    let type = () => {};
    if (copy && window.Highlight && CSS.highlights) {
      const nodes = [], walker = document.createTreeWalker(copy, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) if (walker.currentNode.data.trim()) nodes.push(walker.currentNode);
      const total = nodes.reduce((n, node) => n + node.length, 0);
      const caret = document.createElement('span');
      caret.className = 'type-caret'; caret.setAttribute('aria-hidden', 'true'); copy.append(caret);
      const range = (node, from, to) => { const r = document.createRange(); r.setStart(node, from); r.setEnd(node, to); return r; };
      type = () => {
        const typed = Math.round(total * Math.max(0, draw - STUB) / (1 - STUB));
        const hidden = [];
        let left = typed, last = null;
        nodes.forEach((node) => {
          const n = Math.min(node.length, left); left -= n;
          if (n < node.length) hidden.push(range(node, n, node.length));
          const shown = node.data.slice(0, n).trimEnd().length;
          if (shown) last = { node, at: shown - 1 };
        });
        CSS.highlights.set('untyped', new Highlight(...hidden));
        caret.hidden = typed >= total;
        if (caret.hidden) return;
        // the cursor sits after the last typed letter (or before the first one)
        const r = (last ? range(last.node, last.at, last.at + 1) : range(nodes[0], 0, 1)).getBoundingClientRect();
        const box = copy.getBoundingClientRect();
        caret.style.transform = `translate(${(last ? r.right : r.left) - box.left}px, ${r.top - box.top}px)`;
        caret.style.height = r.height + 'px';
      };
      addEventListener('resize', () => type());
      if (document.fonts) document.fonts.ready.then(() => type());
    }
    const setDraw = (v) => { draw = Math.min(1, Math.max(STUB, v)); about.style.setProperty('--draw', draw.toFixed(4)); type(); };
    const targetY = () => {
      const lift = new DOMMatrixReadOnly(getComputedStyle(about).transform).m42;
      const b = sky.getBoundingClientRect();
      return Math.round(b.bottom + scrollY - lift - innerHeight); // the bottom edge of the skyline lands on the bottom edge of the screen
    };
    const blocked = () => document.documentElement.classList.contains('intro-on') || !!document.querySelector('dialog[open]');
    const release = () => { holding = false; ready = false; cancelAnimationFrame(raf); raf = 0; clearTimeout(doneTimer); };
    const loop = (now) => {
      raf = 0;
      if (!holding || !ready) return;
      const dt = Math.min(0.05, (now - (lastT || now)) / 1000); lastT = now;
      if (draw < want) setDraw(Math.min(want, draw + SPEED * dt));
      if (draw >= 1) { doneTimer = setTimeout(release, 700); return; }   // drawn: a short stop to read, then carry on scrolling
      raf = requestAnimationFrame(loop);
    };
    const feed = (amount) => {                // scrolling while stopped draws the line instead of moving the page
      if (!holding || !ready) return;
      want = Math.min(1, want + amount);
      if (!raf && draw < 1) { lastT = 0; raf = requestAnimationFrame(loop); }
    };
    const startHold = (y) => {
      holding = true; ready = false; armed = false; want = draw;
      scrollTo({ top: y, behavior: 'smooth' });
      const t0 = performance.now();
      const wait = () => {
        if (!holding) return;
        if (Math.abs(scrollY - y) < 2 || performance.now() - t0 > 1300) { ready = true; return; }
        requestAnimationFrame(wait);
      };
      requestAnimationFrame(wait);
    };
    let jumping = false;       // true while a menu link or button is carrying the page somewhere else: no pause then
    const noteInput = () => { lastInput = performance.now(); jumping = false; };
    addEventListener('click', (e) => {
      const link = e.target.closest && e.target.closest('a[href^="#"], [data-goto-stop]');
      if (!link || link.getAttribute('href') === '#hero') return;
      jumping = true; armed = false; release(); setDraw(1);
    }, true);
    addEventListener('wheel', (e) => {
      noteInput();
      const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1);
      if (!holding) {
        // this wheel step would carry the page past the stopping position: stop there instead
        if (armed && dy > 0 && !blocked()) {
          const t = targetY(), y = scrollY;
          if (y + dy >= t - 40 && y < t + 120) { e.preventDefault(); startHold(t); }
        }
        return;
      }
      if (dy < -6) { armed = true; release(); return; }   // scrolling back up always works straight away (tiny jitters are ignored)
      e.preventDefault();
      if (dy > 0) feed(dy / WHEEL_PX);
    }, { passive: false });
    addEventListener('keydown', (e) => {
      noteInput();
      if (!holding) return;
      if (/^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(e.target.tagName)) return;
      if (['ArrowDown', 'PageDown', ' ', 'End'].includes(e.key)) { e.preventDefault(); feed(e.key === 'ArrowDown' ? 0.08 : 0.4); }
      else if (['ArrowUp', 'PageUp', 'Home'].includes(e.key)) { armed = true; release(); }
    });
    addEventListener('mousedown', () => { mouseDown = true; noteInput(); });
    addEventListener('mouseup', () => { mouseDown = false; });
    addEventListener('scroll', () => {
      const y = scrollY, prev = lastY, down = y > prev; lastY = y;
      if (jumping || blocked()) return;
      const t = targetY();
      if (holding) {
        if (mouseDown && Math.abs(y - t) > 40) { setDraw(1); release(); return; }          // dragged away with the scroll bar: show it finished
        if (y > t + 3) scrollTo({ top: t, behavior: 'instant' });                          // a fast flick carried it too far: pull it straight back
        else if (ready && y < t - 160) { armed = true; release(); }                        // it was scrolled up and away
        return;
      }
      if (y < t - innerHeight * 0.9) { armed = true; if (draw < 1 || y < 50) setDraw(STUB); } // back near the hero: start over
      // crossing the stopping position on the way down (however far the scroll went past it): stop there
      if (armed && down && prev < t - 40 && y >= t - 40 && y < t + innerHeight * 1.5 && performance.now() - lastInput < 800) { startHold(t); return; }
      if (y > t + 3 && draw < 1 && !armed) setDraw(1);                                      // arrived below it some other way: show it finished
    }, { passive: true });
    // arriving part-way down the page (reload, link): nothing to draw before the picture
    if (scrollY > targetY() + 120) { armed = false; setDraw(1); } else setDraw(STUB);
  })();

  /* ---------- A short stop on the Agenda and Portfolio screens ----------
     Scrolling down with a mouse or trackpad, the page rests on each of these screens for a moment before going on.
     Scrolling up, menu links and touch screens are not held. ("About the tour" has its own, longer stop above.) */
  (() => {
    if (reduceMotion || !matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    const screens = [$('#agenda'), $('#portfolio')].filter(Boolean);
    const MIN = 600, MAX = 1100;   // the stop lasts at least MIN ms; a scroll that never pauses is let go after MAX ms
    let stop = null, lastWheel = 0, lastY = scrollY, skipUntil = 0;
    const blocked = () => document.documentElement.classList.contains('intro-on') || !!document.querySelector('dialog[open]');
    const begin = (y, behavior) => {
      const now = performance.now();
      stop = { y, start: now, last: now };
      scrollTo({ top: y, behavior });
    };
    const over = () => {
      const now = performance.now(), age = now - stop.start;
      return age >= MAX || (age >= MIN && now - stop.last > 180); // 180ms without scrolling: the flick has ended
    };
    addEventListener('wheel', (e) => {
      if (e.ctrlKey || blocked() || performance.now() < skipUntil) return;
      const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1);
      lastWheel = performance.now();
      if (e.defaultPrevented) return;                  // "About the tour" is holding the page
      if (stop) {
        if (dy < -6) { stop = null; return; }
        const done = over(); stop.last = lastWheel;
        if (!done) { e.preventDefault(); return; }
        stop = null;
      }
      if (dy <= 0) return;
      const t = screens.map(restY).find((s) => scrollY < s - 8 && scrollY + dy >= s - 40);
      if (t !== undefined) { e.preventDefault(); begin(t, 'smooth'); }
    }, { passive: false });
    addEventListener('click', (e) => { // a link or button moves the page freely
      stop = null; lastWheel = 0;
      if (e.target.closest && e.target.closest('a[href^="#"], [data-goto-stop]')) skipUntil = performance.now() + 1200; // nor may leftover trackpad momentum stop it on the way
    }, true);
    addEventListener('scroll', () => {
      const y = scrollY, prev = lastY; lastY = y;
      if (blocked()) return;
      if (stop) {
        if (over()) stop = null;
        else if (y > stop.y + 3) scrollTo({ top: stop.y, behavior: 'instant' }); // momentum carried it too far
        return;
      }
      if (y <= prev || performance.now() - lastWheel > 800) return;
      const t = screens.map(restY).find((s) => prev < s - 8 && y >= s - 8);
      if (t !== undefined) begin(t, 'instant');
    }, { passive: true });
  })();

  /* ---------- "Add to calendar": first pick a destination, then Google / Outlook ---------- */
  const calDialog = $('#cal-dialog');
  const addCal = $('#add-cal');
  if (calDialog && addCal) {
    const showStep = (name) => $$('[data-cal-step]', calDialog).forEach((s) => { s.hidden = s.dataset.calStep !== name; });
    addCal.addEventListener('click', () => {
      showStep('choose');
      if (typeof calDialog.showModal === 'function') calDialog.showModal(); else calDialog.setAttribute('open', '');
    });
    $$('[data-cal-pick]', calDialog).forEach((b) => b.addEventListener('click', () => showStep(b.dataset.calPick)));
    $$('[data-cal-back]', calDialog).forEach((b) => b.addEventListener('click', () => showStep('choose')));
    $$('[data-close-cal]', calDialog).forEach((b) => b.addEventListener('click', () => calDialog.close()));
    calDialog.addEventListener('click', (e) => { if (e.target === calDialog) calDialog.close(); }); // click backdrop
  }

  /* ---------- Team carousel ---------- */
  const track = $('#team-track');
  const prev = $('#team-prev');
  const next = $('#team-next');
  if (track) { // the team section is hidden for now, so everything below only runs when it is on the page
  const step = () => {
    const card = track.firstElementChild;
    const gap = parseFloat(getComputedStyle(track).columnGap) || 0;
    return card.getBoundingClientRect().width + gap;
  };
  const syncArrows = () => {
    prev.disabled = track.scrollLeft <= 2;
    next.disabled = track.scrollLeft + track.clientWidth >= track.scrollWidth - 2;
  };
  prev.addEventListener('click', () => track.scrollBy({ left: -step(), behavior: 'smooth' }));
  next.addEventListener('click', () => track.scrollBy({ left: step(), behavior: 'smooth' }));
  track.addEventListener('scroll', syncArrows, { passive: true });
  track.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); next.click(); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); prev.click(); }
  });
  addEventListener('resize', syncArrows);
  syncArrows();
  // Click-and-drag on desktop
  let drag = null;
  track.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse') return;
    drag = { x: e.clientX, left: track.scrollLeft, moved: false };
  });
  addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    if (Math.abs(dx) > 5) { drag.moved = true; track.style.scrollSnapType = 'none'; track.style.scrollBehavior = 'auto'; }
    if (drag.moved) track.scrollLeft = drag.left - dx;
  });
  addEventListener('pointerup', () => {
    if (!drag) return;
    if (drag.moved) { track.style.scrollSnapType = ''; track.style.scrollBehavior = ''; }
    drag = null;
  });
  }

  /* ---------- Reveal on scroll ---------- */
  const revealEls = $$('.reveal');
  if ('IntersectionObserver' in window && !reduceMotion) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } });
    }, { threshold: .12 });
    revealEls.forEach((el) => io.observe(el));
  } else {
    revealEls.forEach((el) => el.classList.add('in'));
  }

  /* ---------- Count-up stats ---------- */
  const fmt = (el, v) => {
    const d = +el.dataset.decimals;
    el.textContent = `${el.dataset.prefix}${v.toFixed(d)}${el.dataset.suffix}`;
  };
  const statEls = $$('.stat-num');
  if ('IntersectionObserver' in window && !reduceMotion) {
    statEls.forEach((el) => fmt(el, 0));
    const so = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        so.unobserve(en.target);
        const el = en.target, end = +el.dataset.count, dur = 1400, t0 = performance.now();
        const tick = (t) => {
          if (el.dataset.done) return; // a menu link was used: the final number is already shown
          const p = Math.min((t - t0) / dur, 1);
          fmt(el, end * (1 - Math.pow(1 - p, 3)));
          if (p < 1) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
    }, { threshold: .6 });
    statEls.forEach((el) => so.observe(el));
  }

  /* A menu link (or the Texas / New York button) goes straight to finished screens: no fade-ins, rising cards or
     counting numbers. The scroll stops and the typing are skipped where each of those is handled. */
  addEventListener('click', (e) => {
    if (!e.target.closest || !e.target.closest('.primary-nav a:not([href="#hero"]), [data-goto-stop]')) return;
    revealEls.forEach((el) => el.classList.add('instant', 'in'));
    statEls.forEach((el) => { el.dataset.done = '1'; fmt(el, +el.dataset.count); });
  }, true);

  /* ---------- Interactive hero background ---------- */
  // Pointer (or touch) position eases toward the target each frame, driving the
  // gradient angle, blob parallax and the soft light that follows the cursor.
  const hero = $('.hero');
  if (hero && !reduceMotion) {
    const cur = { x: .7, y: .25 }, tgt = { x: .7, y: .25 };
    let raf = 0, visible = true;
    const frame = () => {
      cur.x += (tgt.x - cur.x) * .07;
      cur.y += (tgt.y - cur.y) * .07;
      hero.style.setProperty('--mx', (cur.x * 100).toFixed(2) + '%');
      hero.style.setProperty('--my', (cur.y * 100).toFixed(2) + '%');
      hero.style.setProperty('--px', ((cur.x - .5) * 2).toFixed(3));
      hero.style.setProperty('--py', ((cur.y - .5) * 2).toFixed(3));
      const settled = Math.abs(tgt.x - cur.x) < .0005 && Math.abs(tgt.y - cur.y) < .0005;
      raf = settled || !visible ? 0 : requestAnimationFrame(frame);
    };
    const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };
    frame(); // write the resting state once so the first pointer move eases from it, no jump
    const aim = (e) => {
      const r = hero.getBoundingClientRect();
      tgt.x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
      tgt.y = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
      kick();
    };
    hero.addEventListener('pointermove', aim, { passive: true });
    hero.addEventListener('pointerdown', aim, { passive: true });
    hero.addEventListener('pointerleave', () => { tgt.x = .7; tgt.y = .25; kick(); });
    new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); }).observe(hero);
  }

  /* ---------- Hero animation: sized, centred and placed from the text block ---------- */
  // The figure is centred on the middle of the heading + paragraph + buttons, about 1.45x as tall as that block,
  // and sits in the free space between the end of the text and the right margin. It is capped so it never
  // touches the header, the logo row or the text. (Its artwork fills the middle 88% of a square canvas.)
  const heroCopy = $('.hero-copy');
  const syncStatue = () => {
    if (!hero || !heroCopy) return;
    const h = hero.getBoundingClientRect(), c = heroCopy.getBoundingClientRect();
    let textRight = c.left;
    heroCopy.querySelectorAll('h1, p, .hero-actions').forEach((el) => {
      const r = document.createRange(); r.selectNodeContents(el);
      textRight = Math.max(textRight, r.getBoundingClientRect().right);
    });
    const padR = parseFloat(getComputedStyle(hero).paddingRight) || 0;
    const freeL = textRight - h.left + 16;
    const freeR = h.width - Math.min(padR, 24); // may reach into the right margin
    const cy = c.top - h.top + c.height / 2;
    const header = $('.site-header');
    const logos = $('.trust');
    const topLimit = (header ? header.offsetHeight : 80) + 8;
    const bottomLimit = logos ? logos.getBoundingClientRect().top - h.top - 12 : h.height - 48; /* no logo stripe any more: keep clear of the bottom edge */
    const byText = c.height * 1.8;
    const byWidth = freeR - freeL;
    const byHeight = 2 * Math.min(cy - topLimit, bottomLimit - cy);
    const SCALE = 0.78;                                           // overall size of the animation (1 = the original size)
    const F = Math.max(70, Math.min(byText, byWidth, byHeight) * SCALE); // visible figure box (square)
    const S = F / .88;                                            // canvas
    hero.style.setProperty('--st-s', S.toFixed(1) + 'px');
    hero.style.setProperty('--st-x', ((freeL + freeR) / 2 - S / 2).toFixed(1) + 'px');
    hero.style.setProperty('--st-y', (cy - S / 2).toFixed(1) + 'px');
  };
  if (hero && heroCopy) {
    syncStatue();
    if ('ResizeObserver' in window) { const ro = new ResizeObserver(syncStatue); ro.observe(hero); ro.observe(heroCopy); }
    addEventListener('resize', syncStatue);
    addEventListener('load', syncStatue);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(syncStatue);
  }

  /* ---------- Agenda: outlined landmark per city ---------- */
  // Dallas = longhorn, Austin = sheriff star, Houston = cowboy hat, New York = Statue of Liberty. Longhorn, star and
  // statue are traced from the resting frames of the hero animation (36, 72 and 0); the hat is drawn below. No extra
  // image files are needed. Browsers without ImageDecoder simply don't show the outlines.
  if ($('.agenda-art') && 'ImageDecoder' in window && 'OffscreenCanvas' in window) {
    (async () => {
      try {
        const buf = await (await fetch('assets/landmarks-morph-order.webp')).arrayBuffer();
        const dec = new ImageDecoder({ data: buf, type: 'image/webp' });
        await dec.tracks.ready;
        const S = 640, R = 1; // R = outline thickness in pixels (1 = hairline)
        const erode = (src, r) => { // shrink the shape by r pixels (square window, two passes)
          const h = new Uint8Array(S * S), out = new Uint8Array(S * S);
          for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
            let m = 1; for (let k = -r; k <= r; k++) { const xx = x + k; if (xx < 0 || xx >= S || !src[y * S + xx]) { m = 0; break; } } h[y * S + x] = m;
          }
          for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
            let m = 1; for (let k = -r; k <= r; k++) { const yy = y + k; if (yy < 0 || yy >= S || !h[yy * S + x]) { m = 0; break; } } out[y * S + x] = m;
          }
          return out;
        };
        // Cowboy hat with a chin strap, drawn on a 100 × 100 grid. `px` is one final pixel, so the strap stays a hairline.
        const paintHat = (g, px) => {
          g.fillStyle = g.strokeStyle = '#000';
          g.fill(new Path2D('M4 33C6 28 12 29 16 34C19 38 24 40 29 40C30 30 31 16 35 10C39 4 45 10 50 11C55 10 61 4 65 10C69 16 70 30 71 40C76 40 81 38 84 34C88 29 94 28 96 33C96 44 78 54 50 54C22 54 4 44 4 33Z'));
          g.globalCompositeOperation = 'destination-out'; // the band around the crown is a gap, so it is outlined too
          g.fill(new Path2D('M30.6 32C40 37 60 37 69.4 32L70.2 38C60 43.5 40 43.5 29.8 38Z'));
          g.globalCompositeOperation = 'source-over';
          g.lineWidth = 2 * px; g.lineCap = 'round';
          g.stroke(new Path2D('M31 51C32 62 40 71 47 75M69 51C68 62 60 71 53 75M48 79C46 85 43 90 39 95M52 79C54 85 57 90 61 95'));
          g.beginPath(); g.ellipse(50, 77, 4.5, 3.2, 0, 0, Math.PI * 2); g.fill();
        };
        for (const [key, idx] of [['dallas', 36], ['austin', 72], ['houston', null], ['new-york', 0]]) {
          const image = idx === null ? null : (await dec.decode({ frameIndex: idx })).image;
          const c = new OffscreenCanvas(S, S), cx = c.getContext('2d', { willReadFrequently: true });
          const paint = (scale) => {
            if (image) { cx.drawImage(image, 0, 0, S, S); return; }
            cx.save(); cx.scale(S / 100, S / 100); paintHat(cx, 100 / (S * scale)); cx.restore();
          };
          paint(1);
          // Make the three icons look about the same size: measure the shape's bounding box, then scale it so the
          // square root of that box's area is the same for every city, and centre it. (The longhorn is wide and low,
          // the statue tall and narrow, the star big and round, so equal height or width would look uneven.)
          let d = cx.getImageData(0, 0, S, S).data;
          let x0 = S, y0 = S, x1 = -1, y1 = -1;
          for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if (d[(y * S + x) * 4 + 3] > 128) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
          const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
          const k = Math.min(.56 * S / Math.sqrt(bw * bh), .94 * S / Math.max(bw, bh));
          cx.clearRect(0, 0, S, S);
          cx.setTransform(k, 0, 0, k, S / 2 - k * (x0 + bw / 2), S / 2 - k * (y0 + bh / 2));
          paint(k); if (image) image.close();
          cx.setTransform(1, 0, 0, 1, 0, 0);
          d = cx.getImageData(0, 0, S, S).data;
          const shape = new Uint8Array(S * S);
          for (let i = 0; i < S * S; i++) shape[i] = d[i * 4 + 3] > 128 ? 1 : 0;
          const inner = erode(shape, R);
          const o = new ImageData(S, S);
          for (let i = 0; i < S * S; i++) if (shape[i] && !inner[i]) o.data[i * 4 + 3] = 255; // keep only the outline
          const c2 = new OffscreenCanvas(S, S); c2.getContext('2d').putImageData(o, 0, 0);
          const url = URL.createObjectURL(await c2.convertToBlob({ type: 'image/png' }));
          const el = $(`.agenda-art [data-art="${key}"]`);
          if (el) { el.style.setProperty('--art', `url(${url})`); el.classList.add('ready'); }
          await new Promise((r) => setTimeout(r, 0)); // let the page breathe between shapes
        }
      } catch (e) { /* no outlines, the agenda still works */ }
    })();
  }

  /* ---------- Page background colour follows the section in view ---------- */
  // The colour is blended continuously from scroll position: each screen has a tint at its
  // centre and the page fades smoothly between neighbours, so there are no sudden jumps.
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const tints = [
    ['.hero', '#f9a29f'],
    ['.about-tour', '#f8d2cf'],
    ['#agenda', '#f9dcd9'],
    ['#portfolio', '#f3b9b5'],
    ['.team', '#f8d4d1'],
    ['.last-screen', '#fae1de'],
  ].map(([sel, c]) => ({ el: $(sel), rgb: hex(c) })).filter((s) => s.el);

  let centers = [];
  const measure = () => {
    centers = tints.map((s) => {
      const r = s.el.getBoundingClientRect();
      return r.top + scrollY + r.height / 2;
    });
  };
  const smooth = (t) => t * t * (3 - 2 * t);
  const paintBg = () => {
    if (!centers.length) return;
    const y = scrollY + innerHeight / 2;
    let i = 0;
    while (i < centers.length - 2 && y > centers[i + 1]) i++;
    const span = centers[i + 1] - centers[i];
    const t = smooth(Math.min(1, Math.max(0, (y - centers[i]) / (span || 1))));
    const a = tints[i].rgb, b = tints[i + 1].rgb;
    const color = `rgb(${a.map((v, k) => Math.round(v + (b[k] - v) * t)).join(',')})`;
    document.body.style.backgroundColor = color;
    document.documentElement.style.setProperty('--page-bg', color); // the hero's bottom fade ends in exactly this colour
  };
  let bgTick = false;
  const queuePaint = () => { if (!bgTick) { bgTick = true; requestAnimationFrame(() => { bgTick = false; paintBg(); }); } };
  const remeasure = () => { measure(); paintBg(); };
  addEventListener('scroll', queuePaint, { passive: true });
  addEventListener('resize', remeasure);
  addEventListener('load', remeasure);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(remeasure);
  remeasure();

  /* ---------- Contact dialog ---------- */
  const dialog = $('#contact-dialog');
  const form = $('#contact-form');
  const thanks = $('#contact-thanks');
  const errorEl = $('#form-error');
  const openContact = (topic) => {
    form.hidden = false; thanks.hidden = true; errorEl.hidden = true;
    $$('input', form).forEach((i) => i.classList.remove('invalid'));
    if (topic) {
      const sel = form.elements.topic;
      const opt = Array.from(sel.options).find((o) => o.text === topic);
      if (opt) sel.value = opt.value;
    }
    if (typeof dialog.showModal === 'function') dialog.showModal(); else dialog.setAttribute('open', '');
    form.elements.name.focus();
  };
  $$('[data-open-contact]').forEach((el) => el.addEventListener('click', (e) => {
    e.preventDefault();
    openContact(el.dataset.topic);
  }));
  $$('[data-close-contact]').forEach((el) => el.addEventListener('click', () => dialog.close()));
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); }); // click backdrop
  // The site has no server, so "sending" opens the visitor's own email app with the message already filled in.
  const CONTACT_EMAIL = 'meravm@viola-group.com';
  const mailLink = $('#contact-mail-link');
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const { name, email, topic, message } = form.elements;
    const bad = [];
    if (!name.value.trim()) bad.push(name);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.value.trim())) bad.push(email);
    [name, email].forEach((i) => i.classList.toggle('invalid', bad.includes(i)));
    if (bad.length) {
      errorEl.textContent = 'Please add your name and a valid email address.';
      errorEl.hidden = false;
      bad[0].focus();
      return;
    }
    const subject = `Cyber Tour: ${topic.value} (${name.value.trim()})`;
    const body = [
      `Name: ${name.value.trim()}`,
      `Work email: ${email.value.trim()}`,
      `Interested in: ${topic.value}`,
      '',
      message.value.trim().replace(/\r?\n/g, '\r\n'),
    ].join('\r\n');
    mailLink.href = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    errorEl.hidden = true;
    form.hidden = true; thanks.hidden = false;
    mailLink.click(); // the link stays on screen in case the email app didn't open
    form.reset();
  });

  /* ---------- Portfolio cards: tilt toward the pointer + a light that follows it ---------- */
  if (matchMedia('(hover: hover) and (pointer: fine)').matches && !reduceMotion) {
    $$('.logo-card').forEach((card) => {
      card.addEventListener('pointermove', (e) => {
        const r = card.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
        card.style.setProperty('--mx', (x * 100).toFixed(1) + '%');
        card.style.setProperty('--my', (y * 100).toFixed(1) + '%');
        card.style.setProperty('--rx', ((.5 - y) * 9).toFixed(2) + 'deg');
        card.style.setProperty('--ry', ((x - .5) * 11).toFixed(2) + 'deg');
      });
      card.addEventListener('pointerleave', () => {
        card.style.setProperty('--rx', '0deg'); card.style.setProperty('--ry', '0deg');
      });
    });
  }

  /* ---------- Portfolio company dialog ---------- */
  // Edit the `url` values below to point each "Visit website" button at the company's site.
  // Leave a url empty ('') and that button is hidden.
  const COMPANIES = {
    predict: {
      name: 'Predict',
      topic: 'Predict',
      logo: 'assets/logo-predict.png',
      url: 'https://predict.security/',
      text: [
        'Predict is an AI-native Insider Risk platform that protects how people use AI, data, and tools from the endpoint. We read live activity, model behavior and intent, and flag and mitigate risks: sensitive data leaving, misuse of AI and agents, unsanctioned tools, risky agent delegation and general security hygiene.',
        'Predict started a year ago by co-founders Ben Diamant, CEO, and Yael Fraiman, CTO. Secured approximately $20 million in funding and are collaborating with organizations across various sectors, including highly regulated industries.',
      ],
    },
    aryon: {
      name: 'Aryon',
      topic: 'Aryon',
      logo: 'assets/logo-aryon.png',
      url: 'https://www.aryon.security/',
      text: [
        'Aryon enforces your cloud security policies at deployment, stopping risky resources before they reach production, without touching or disrupting existing production environments.',
        'Unlike CSPM tools that detect issues only after they are already live, Aryon prevents misconfigurations at the moment infrastructure is created, whether through IaC or ClickOps, humans or AI agents, in-house or third-party vendors. Enforcement is gradual, granular, and production-safe, allowing you to raise your security baseline without slowing engineering down or turning every deployment into a fight. The result is a dramatic drop in CSPM alerts, lower MTTR, and a backlog that shrinks instead of grows, because your team is securing and hardening the environment rather than remediating the same issues on repeat.',
      ],
    },
    gin: {
      name: 'Gin',
      topic: 'Gin',
      logo: 'assets/logo-gin.png',
      url: '',
      text: [
        'Gin is the autonomous infrastructure security platform - defending against zero-days and AI-driven attackers.',
        'Attackers weaponize new findings within the hour; remediation still takes days to months. Gin closes that gap - leveraging remediations, configuration changes and network controls via the tools you already own. Gin mitigates exposures in minutes, and remediates when a window opens.',
        'The result: many more findings closed, much faster - dramatically reducing the organization’s friction and risk - and hours given back to the security team and to the IT and R&D teams who do the fixing today.',
        'What makes this possible is Gin’s proprietary safety engine, GOOSE. It validates the operational safety of every action Gin recommends against your live environment, and returns the best one with the evidence behind it and a rollback plan. Start read-only; as trust is built, move to click-to-fix or fully autonomous - per policy. Led by Talpiot and Matzov alumni, awarded the Israel Defense Prize for data-driven defense.',
      ],
    },
  };

  const cDialog = $('#company-dialog');
  const cLogo = $('#company-logo');
  const cName = $('#company-name');
  const cBody = $('#company-body');
  const cLink = $('#company-link');
  const cMeet = $('#company-meet');
  let cCurrent = null;
  let cOpener = null;

  const openCompany = (key, opener) => {
    const c = COMPANIES[key];
    if (!c) return;
    cCurrent = c; cOpener = opener || null;
    cDialog.dataset.company = key;
    cLogo.src = c.logo; cLogo.alt = '';
    cName.textContent = c.name;
    cBody.replaceChildren(...c.text.map((t) => { const p = document.createElement('p'); p.textContent = t; return p; }));
    cLink.hidden = !c.url;
    if (c.url) { cLink.href = c.url; cLink.setAttribute('aria-label', `Visit ${c.name} website (opens in a new tab)`); }
    cDialog.querySelector('.company-inner').scrollTop = 0;
    if (typeof cDialog.showModal === 'function') cDialog.showModal(); else cDialog.setAttribute('open', '');
  };

  $$('[data-company]').forEach((btn) => btn.addEventListener('click', () => openCompany(btn.dataset.company, btn)));
  $$('[data-close-company]').forEach((b) => b.addEventListener('click', () => cDialog.close()));
  cDialog.addEventListener('click', (e) => { if (e.target === cDialog) cDialog.close(); });
  cDialog.addEventListener('close', () => { if (cOpener && !dialog.open) cOpener.focus(); });
  cMeet.addEventListener('click', () => {
    const topic = cCurrent && cCurrent.topic;
    cOpener = null;
    cDialog.close();
    openContact(topic);
  });
})();

/* (the hero countdown was removed; the "Add to calendar" button is wired up above, in the destination picker dialog) */
