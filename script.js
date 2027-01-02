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

  /* ---------- Red / green design switch ---------- */
  const root = document.documentElement;
  const isGreen = () => root.classList.contains('theme-green');
  const themeSwitch = $('.theme-switch');
  const labelSwitch = () => {
    const label = `Switch to the ${isGreen() ? 'red' : 'green'} design`;
    themeSwitch.setAttribute('aria-label', label); themeSwitch.title = label;
    const meta = $('meta[name="theme-color"]');
    if (meta) meta.content = isGreen() ? '#9bdcc6' : '#fc9694';
  };
  labelSwitch();
  themeSwitch.addEventListener('click', () => {
    root.classList.toggle('theme-green');
    try { localStorage.setItem('theme', isGreen() ? 'green' : 'red'); } catch (e) { /* private window: just not remembered */ }
    labelSwitch();
    dispatchEvent(new Event('themechange')); // the globe and the page colour are drawn from here, not from CSS
  });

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

  /* ---------- Agenda: one card per city; the open card is wider and lists its events ---------- */
  const stops = $$('.stop');
  const selectStop = (stop) => {
    stops.forEach((card) => {
      const on = card.dataset.stop === stop;
      card.classList.toggle('is-open', on);
      $('.stop-name', card).setAttribute('aria-expanded', String(on));
    });
    const ag = $('#agenda'); if (ag) ag.dataset.stop = stop;
  };
  selectStop(''); // all four cards start the same size
  const canHover = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const row = $('.stops');
  if (row) { // back to equal cards when the mouse or the keyboard focus leaves the row
    if (canHover) row.addEventListener('pointerleave', () => selectStop(''));
    row.addEventListener('focusout', (e) => { if (!row.contains(e.relatedTarget) && !(canHover && row.matches(':hover'))) selectStop(''); });
  }
  stops.forEach((card) => { // a card opens on hover (mouse), tap or keyboard focus
    const open = () => selectStop(card.dataset.stop);
    card.addEventListener('click', open);
    card.addEventListener('focusin', open);
    // only a real mouse movement counts: a card scrolling under a resting pointer must not take over from a chosen city
    if (canHover) card.addEventListener('pointermove', () => { if (!card.classList.contains('is-open')) open(); });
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

  /* ---------- "About the tour": the text types itself ----------
     It plays on its own as soon as the screen is in view, and starts over after a return to the top of the page.
     Menu links show it already finished; so does "reduce motion". */
  (() => {
    const about = $('.about-tour');
    if (!about || reduceMotion) return;
    const STUB = 0.012;        // nothing is typed up to here
    const DURATION = 3200;     // milliseconds to type all the text
    let draw = STUB, raf = 0;

    /* The letters not yet typed are painted transparent (CSS Custom Highlight), so the page's text is never split up
       and nothing moves. Browsers without that feature simply show all the text. */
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

    const setDraw = (v) => { draw = Math.min(1, Math.max(STUB, v)); type(); };
    const halt = () => { cancelAnimationFrame(raf); raf = 0; };
    const play = () => {
      if (raf || draw >= 1) return;
      let last = 0;
      const step = (now) => {
        const passed = last ? Math.min(50, now - last) : 0; last = now;
        setDraw(draw + passed / DURATION);
        raf = draw < 1 ? requestAnimationFrame(step) : 0;
      };
      raf = requestAnimationFrame(step);
    };
    const check = () => {
      const top = about.getBoundingClientRect().top;
      if (top < innerHeight * 0.8) play(); // start early, so the text is already appearing as the screen arrives
      else if (top >= innerHeight && draw > STUB) { halt(); setDraw(STUB); } // back at the top: play again next time
    };
    addEventListener('scroll', check, { passive: true });
    addEventListener('click', (e) => { // a menu link or button: show it finished
      const link = e.target.closest && e.target.closest('a[href^="#"], [data-goto-stop]');
      if (link && link.getAttribute('href') !== '#hero') { halt(); setDraw(1); }
    }, true);
    setDraw(STUB);
  })();

  /* ---------- Agenda: the skyline draws itself when the screen comes into view ---------- */
  (() => {
    const sec = $('#agenda'), sky = $('.tour-skyline', sec || document);
    if (!sec || !sky) return;
    const check = () => {
      const top = sec.getBoundingClientRect().top;
      if (top < innerHeight * 0.45) sky.classList.add('drawn');
      else if (top >= innerHeight) sky.classList.remove('drawn', 'instant'); // back at the top: draw again next time
    };
    addEventListener('scroll', check, { passive: true });
    addEventListener('click', (e) => { // a menu link or button: show it finished
      const link = e.target.closest && e.target.closest('a[href^="#"], [data-goto-stop]');
      if (link && link.getAttribute('href') !== '#hero') sky.classList.add('instant', 'drawn');
    }, true);
    check();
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

  /* ---------- Dotted globe turned to the US ---------- */
  // Rough outlines as [longitude, latitude]. The land is sampled once as dots on the sphere, then drawn on the globe.
  (() => {
    const canvas = $('.globe');
    const ctx = canvas && canvas.getContext('2d');
    if (!ctx) return;
    const pts = (s) => s.split(' ').map((p) => p.split(',').map(Number));
    const usa = pts('-124.7,48.4 -122.8,49 -95.15,49 -94.6,48.7 -91.5,48.1 -89.6,48 -84.9,46.9 -83.5,45.8 -82.5,45.3 -82.1,43.6 -83.1,42.1 -82.7,41.7 -80.5,42.3 -79,42.9 -79.1,43.3 -76.8,43.6 -75,44.9 -71.5,45 -70.3,45.9 -69.2,47.45 -67.8,47.1 -67.8,45.7 -67,44.8 -69.8,43.8 -70.7,43.1 -70.6,41.9 -70,41.8 -71.4,41.5 -74,40.55 -74.1,39.75 -74.9,38.95 -75.05,38.45 -75.95,37.15 -75.7,37.9 -76.3,39.2 -76.5,38.2 -76,36.6 -75.5,35.2 -77.9,33.9 -80.9,32 -81.4,30.7 -80.6,28.4 -80.05,26.8 -80.4,25.2 -81.1,25.1 -82.7,27.5 -82.6,28.9 -84.3,30.1 -85.4,29.7 -86.5,30.4 -89.6,30.2 -89,29.2 -91.3,29.5 -93.8,29.7 -94.7,29.4 -97.2,27.6 -97.4,26 -99.1,26.4 -101.4,29.8 -103.15,28.98 -104.7,30.2 -106.5,31.78 -111.07,31.33 -114.8,32.5 -117.12,32.53 -118.5,34.03 -120.65,35.15 -122.5,37.5 -123.8,39.8 -124.4,40.4 -124.55,42.85 -123.95,46.2');
    const lakeMichigan = pts('-87.8,41.65 -86.6,41.75 -86.2,42.4 -86.5,43.7 -85.5,45.3 -84.8,45.8 -86.2,45.95 -87.9,44.9 -87.7,43.8 -87.9,43 -87.7,42');
    const texas = pts('-106.62,32 -103.06,32 -103.04,36.5 -100,36.5 -100,34.56 -96.9,33.9 -94.04,33.55 -94.04,31.99 -93.8,29.7 -94.7,29.4 -97.2,27.6 -97.4,26 -99.1,26.4 -101.4,29.8 -103.15,28.98 -104.7,30.2 -106.5,31.78');
    const newYork = pts('-79.76,42 -79.76,42.27 -79,42.9 -79.1,43.3 -76.8,43.6 -75,44.9 -73.35,45 -73.4,43.6 -73.5,42.05 -73.7,41.1 -72,41.1 -73.9,40.55 -74.15,40.65 -73.9,40.99 -74.7,41.36 -75.35,42');
    const otherLand = [
      // North and Central America
      '-168,65.5 -166,68.5 -156,71.3 -141,69.6 -128,70 -108,68 -96,68.5 -87,68 -82,69 -82,66 -87,64.5 -94,61 -94,58.5 -88,56.5 -82,55 -80,51.5 -79,55 -77,58 -78,62 -72,61.5 -65,60 -62,57 -56,53.5 -56,51.5 -60,50 -66,50 -65,47.5 -60,46 -66,43.8 -70,42 -74,40 -76,35.5 -81,31 -80,25.5 -82,27 -84,30 -90,29.5 -94,29.5 -97,27 -97.8,22 -96,19 -92,18.5 -90,21 -87,21.5 -88,16 -83,15 -83.5,11 -80,9 -78,8.5 -81,7.5 -85,10 -87.5,13 -92,14.5 -96,15.7 -105,19.5 -106,23 -110,27 -115,31.5 -110,23 -112,24.5 -115,28 -117,32.5 -121,35 -124,40 -124,47 -128,51 -133,56 -140,60 -152,59 -158,56.5 -165,54.5 -158,58.5 -165,61',
      // South America, Greenland, Baffin Island, Cuba
      '-80,8.5 -75,11 -62,10.5 -52,5 -50,0 -35,-5.5 -39,-13 -41,-22 -48,-25 -58,-38 -65,-41 -68,-52 -72,-54 -75,-48 -71,-18 -76,-14 -81,-6 -77,4',
      '-45,60 -52,65 -54,70 -68,76 -62,82 -35,83.5 -20,81 -19,74 -23,70 -40,65',
      '-80,73 -68,70 -62,66 -68,62.5 -74,64.5 -78,69 -90,72',
      '-85,22 -82,23.2 -75,20.3 -77,20 -81,22',
    ].map(pts);

    const inside = (lon, lat, poly) => poly.reduce((hit, [ax, ay], i) => {
      const [bx, by] = poly[(i + poly.length - 1) % poly.length];
      return (ay > lat) !== (by > lat) && lon < (bx - ax) * (lat - ay) / (by - ay) + ax ? !hit : hit;
    }, false);
    const rad = Math.PI / 180;
    const dot = (lon, lat) => [lon * rad, Math.sin(lat * rad), Math.cos(lat * rad)];
    // each dot keeps its position on the sphere and its group: 0 other land, 1 the US, 2 Texas and New York
    const groups = [[], [], []];
    const STEP = 1.05;
    for (let row = 0, lat = -56; lat < 82; row++, lat += STEP) {
      const step = STEP / Math.cos(lat * rad);
      for (let lon = -180 + (row % 2) * step / 2; lon < 180; lon += step) {
        const tour = inside(lon, lat, texas) || inside(lon, lat, newYork);
        const us = tour || (inside(lon, lat, usa) && !inside(lon, lat, lakeMichigan));
        if (!us && (inside(lon, lat, lakeMichigan) || !otherLand.some((p) => inside(lon, lat, p)))) continue;
        groups[tour ? 2 : us ? 1 : 0].push(dot(lon, lat));
      }
    }
    // other land, the United States, the highlighted places; then the ball from its light centre to its edge
    const PALETTE = {
      red: { dots: ['#efd0d0', '#e8949c', '#d9264f'], ball: ['#fffdfd', '#fdf3f3', '#fbe3e3'] },
      green: { dots: ['#cde8e0', '#6dbcaa', '#11705c'], ball: ['#fdffff', '#f1faf8', '#dff3f2'] },
    };
    // name, longitude, latitude, label offset and side (the offsets keep the three Texas names apart)
    const cities = [['Dallas', -96.8, 32.78, 0, -12, 'center'], ['Austin', -97.74, 30.27, -10, 5, 'right'], ['Houston', -95.37, 29.76, 10, 14, 'left'], ['New York', -74.01, 40.71, 0, 24, 'center']];

    const ZOOM = 2.25; // the map is drawn this much larger than the ball and trimmed to it: a closer look
    // each city name is drawn once as a small picture: moving a picture is smooth, while live text jumps from pixel to pixel
    const names = new Map();
    const nameImage = (name) => {
      if (!names.has(name)) {
        const img = document.createElement('canvas'), g = img.getContext('2d');
        const font = '700 13px Inter, system-ui, sans-serif';
        g.font = font;
        const width = Math.ceil(g.measureText(name).width) + 8, dpr = Math.min(2, devicePixelRatio || 1);
        img.width = width * dpr; img.height = 22 * dpr;
        g.scale(dpr, dpr); g.font = font; g.lineJoin = 'round'; g.strokeStyle = '#fff'; g.lineWidth = 4; g.fillStyle = '#141414';
        g.strokeText(name, 4, 16); g.fillText(name, 4, 16);
        names.set(name, { img, width });
      }
      return names.get(name);
    };
    const HOME = -96 * rad, TILT = 35 * rad, sinT = Math.sin(TILT), cosT = Math.cos(TILT); // over the US
    let w = 0, h = 0, R = 0, cx = 0, cy = 0, lon0 = HOME;
    const size = () => {
      w = canvas.clientWidth; h = canvas.clientHeight;
      const dpr = Math.min(2, devicePixelRatio || 1);
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      R = w / 2 - 1; cx = w / 2; cy = h / 2; // the whole ball, inside its box
      draw();
    };
    // [x, y, depth] on screen; depth below 0 is the far side
    const project = (lon, sin, cos) => {
      const d = lon - lon0, z = sinT * sin + cosT * cos * Math.cos(d), m = R * ZOOM;
      return [cx + m * cos * Math.sin(d), cy - m * (cosT * sin - sinT * cos * Math.cos(d)), z];
    };
    const draw = () => {
      ctx.clearRect(0, 0, w, h);
      const ball = ctx.createRadialGradient(cx, cy - R * .25, R * .1, cx, cy, R);
      const palette = PALETTE[isGreen() ? 'green' : 'red'];
      ball.addColorStop(0, palette.ball[0]); ball.addColorStop(.75, palette.ball[1]); ball.addColorStop(1, palette.ball[2]);
      ctx.fillStyle = ball; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 2 * Math.PI); ctx.fill();
      const m = R * ZOOM, r = Math.max(1, m * .0062);
      ctx.save(); ctx.clip(); // the ball's outline, still the current path
      groups.forEach((dots, g) => {
        ctx.fillStyle = palette.dots[g];
        ctx.beginPath();
        for (const [lon, sin, cos] of dots) {
          const [x, y, z] = project(lon, sin, cos);
          if (z <= .04 || y > h + 4 || x < -4 || x > w + 4) continue;
          const s = r * (.35 + .65 * z); // smaller towards the edge of the ball
          ctx.moveTo(x + s, y); ctx.arc(x, y, s, 0, 2 * Math.PI);
        }
        ctx.fill();
      });
      ctx.restore();
      // on a small globe the three Texas cities are too close to name one by one
      const small = m < 220;
      // only places on the near side and inside the ball are marked
      const spot = (lon, lat) => {
        const [x, y, z] = project(lon * rad, Math.sin(lat * rad), Math.cos(lat * rad));
        return z > .1 && Math.hypot(x - cx, y - cy) < R - 8 ? [x, y] : null;
      };
      const label = (name, x, y, align) => {
        const { img, width } = nameImage(name);
        const left = align === 'center' ? x - width / 2 : align === 'right' ? x - width + 4 : x - 4;
        ctx.drawImage(img, left, y - 16, width, 22);
      };
      for (const [name, lon, lat, dx, dy, align] of cities) {
        const at = spot(lon, lat);
        if (!at) continue;
        const [x, y] = at;
        ctx.fillStyle = '#123a4f'; ctx.strokeStyle = '#fff'; ctx.lineWidth = small ? 1.5 : 2;
        ctx.beginPath(); ctx.arc(x, y, small ? 3 : 4.5, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
        if (!small || name === 'New York') label(name, x + dx, y + dy, align);
      }
      const texasAt = small && spot(-97, 30);
      if (texasAt) label('Texas', texasAt[0], texasAt[1] + 22, 'center');
    };

    new ResizeObserver(size).observe(canvas);
    addEventListener('themechange', draw);
    if (document.fonts) document.fonts.ready.then(() => { names.clear(); draw(); });
    // the globe stands still: it is only redrawn when its size, colours or font change
  })();

  /* ---------- The four points arrive one by one as you scroll: they hold still on screen meanwhile, and leave again as you scroll back ---------- */
  (() => {
    const sec = $('.tour-map'), grid = sec && $('.map-grid', sec);
    const points = $$('.tour-map .places li');
    if (!grid || !points.length) return;
    if (reduceMotion) { points.forEach((li) => li.classList.add('flow-in')); return; }
    const SCROLL_PER_POINT = .45; // share of the screen height to scroll for the next point: higher = slower
    let pinned = false, top = 0, pad = 0, step = 0;
    const phone = matchMedia('(max-width: 600px)'); // phones: no holding still, each one just fades in and stays

    const draw = () => {
      if (phone.matches) {
        points.forEach((li) => { if (li.getBoundingClientRect().top <= innerHeight * .88) li.classList.add('flow-in'); });
        return;
      }
      if (!pinned) { // no room to hold them on screen: each one arrives as it comes up
        points.forEach((li) => li.classList.toggle('flow-in', li.getBoundingClientRect().top <= innerHeight * .75));
        return;
      }
      const y = sec.getBoundingClientRect().top + pad; // where the points would be without holding still
      const past = top - y;
      points.forEach((li, n) => li.classList.toggle('flow-in', n ? past >= step * (n - 1) - 1 : y <= innerHeight * .7));
    };

    const layout = () => {
      const headH = header.offsetHeight, room = innerHeight - headH, h = grid.offsetHeight;
      pinned = !phone.matches && h + 24 <= room;
      sec.classList.toggle('pinned', pinned);
      if (pinned) {
        const cs = getComputedStyle(sec);
        pad = parseFloat(cs.paddingTop);
        top = Math.round(headH + (room - h) / 2);
        step = innerHeight * SCROLL_PER_POINT;
        grid.style.top = `${top}px`;
        sec.style.height = `${Math.round(pad + h + step * (points.length - 1) + parseFloat(cs.paddingBottom))}px`;
      } else {
        sec.style.height = grid.style.top = '';
      }
      draw();
    };

    addEventListener('scroll', draw, { passive: true });
    addEventListener('resize', layout);
    addEventListener('load', layout);
    if (document.fonts) document.fonts.ready.then(layout);
    layout();
  })();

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

  /* ---------- Meet the portfolio: the screen stays put while scrolling hands over from company to company ---------- */
  (() => {
    const sec = $('#portfolio');
    const track = sec && $('.pf-track', sec), stage = sec && $('.pf-stage', sec);
    if (!track || !stage) return;
    const pair = $('.pf-pair', stage);
    const companies = $$('.pf-co', sec), names = $$('.pf-names button', sec);
    const parts = companies.map((c) => [$('.pf-face', c), $('.pf-mark', c), $('.pf-text', c)]);
    const clamp = (v) => Math.min(1, Math.max(0, v));
    const steps = companies.length - 1;
    let pinned = false, top = 0, travel = 0, at = 0;

    const draw = () => {
      if (!pinned) return;
      const pos = clamp((top - track.getBoundingClientRect().top) / travel) * steps; // 0 = first company
      const i = Math.min(steps - 1, Math.floor(pos));
      const t = clamp((pos - i - .25) / .5); // each company rests for a while, then hands over to the next
      at = i + t * t * (3 - 2 * t);
      parts.forEach(([face, mark, text], n) => {
        const d = n - at, show = clamp(1 - Math.abs(d) * 1.8), current = Math.round(at) === n;
        face.style.opacity = clamp(at - n + 1); // each colour fades in over the one before
        [[mark, 90], [text, 55]].forEach(([el, far]) => {
          el.style.opacity = show;
          el.style.transform = reduceMotion ? '' : `translateY(${d * far}px)`;
        });
        companies[n].classList.toggle('on', current);
        names[n].setAttribute('aria-current', String(current));
      });
    };

    const layout = () => {
      sec.classList.add('pinned');
      const headH = header.offsetHeight, room = innerHeight - headH, h = stage.offsetHeight;
      // the cards and the names under them must fit below the header; the title above them may scroll away
      pinned = h - pair.offsetTop + 8 <= room;
      sec.classList.toggle('pinned', pinned);
      if (!pinned) {
        track.style.height = stage.style.top = '';
        parts.flat().forEach((el) => { el.style.opacity = el.style.transform = ''; });
        return;
      }
      top = h <= room ? headH + (room - h) / 2 : innerHeight - h - 8;
      travel = Math.round(innerHeight * 1.4) * steps; // scrolling needed to hand over: higher = each company stays longer
      stage.style.top = `${Math.round(top)}px`;
      track.style.height = `${h + travel}px`;
      draw();
    };

    const goTo = (n) => scrollTo({ top: track.getBoundingClientRect().top + scrollY - top + travel * n / steps, behavior: reduceMotion ? 'auto' : 'smooth' });
    names.forEach((b, n) => b.addEventListener('click', () => goTo(n)));
    // the keyboard reaching a company that is faded out brings it into view
    companies.forEach((c, n) => c.addEventListener('focusin', () => { if (pinned && Math.round(at) !== n) goTo(n); }));
    addEventListener('scroll', draw, { passive: true });
    addEventListener('resize', layout);
    addEventListener('load', layout);
    if (document.fonts) document.fonts.ready.then(layout);
    layout();
  })();

  /* ---------- Interactive hero background ---------- */
  // Pointer (or touch) position eases toward the target each frame, driving the
  // gradient angle and the coloured blobs; the middle one follows the cursor.
  const hero = $('.hero');
  if (hero && !reduceMotion) {
    const cur = { x: .5, y: .5 }, tgt = { x: .5, y: .5 };
    let raf = 0, visible = true;
    const frame = () => {
      cur.x += (tgt.x - cur.x) * .09;
      cur.y += (tgt.y - cur.y) * .09;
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
    hero.addEventListener('pointerleave', () => { tgt.x = .5; tgt.y = .5; kick(); });
    new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); }).observe(hero);
  }

  /* ---------- Page background colour follows the section in view ---------- */
  // The colour is blended continuously from scroll position: each screen has a tint at its
  // centre and the page fades smoothly between neighbours, so there are no sudden jumps.
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const tints = [ // section, red design, green design
    ['.hero', '#f9a29f', '#9bdcc6'],
    ['.about-tour', '#f8d2cf', '#dff3f2'],
    ['.tour-map', '#ffffff', '#ffffff'],
    ['#agenda', '#ffffff', '#ffffff'], // from the second screen to the end the page stays white
    ['#portfolio', '#ffffff', '#ffffff'],
    ['.team', '#ffffff', '#ffffff'],
    ['.last-screen', '#ffffff', '#ffffff'],
  ].map(([sel, red, green]) => ({ el: $(sel), red: hex(red), green: hex(green) })).filter((s) => s.el);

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
    const key = isGreen() ? 'green' : 'red';
    const a = tints[i][key], b = tints[i + 1][key];
    const color = `rgb(${a.map((v, k) => Math.round(v + (b[k] - v) * t)).join(',')})`;
    document.body.style.backgroundColor = color;
    document.documentElement.style.setProperty('--page-bg', color); // the hero's bottom fade ends in exactly this colour
  };
  let bgTick = false;
  const queuePaint = () => { if (!bgTick) { bgTick = true; requestAnimationFrame(() => { bgTick = false; paintBg(); }); } };
  const remeasure = () => { measure(); paintBg(); };
  addEventListener('scroll', queuePaint, { passive: true });
  addEventListener('resize', remeasure);
  addEventListener('themechange', paintBg);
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
      logo: 'assets/logo-gin.svg?v=2',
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
    // the small label and headline are the ones on the company's card, so they are written only once
    const card = $(`.pf-co[data-co="${key}"]`);
    $('#company-tag').textContent = card ? $('.pf-tag', card).textContent : '';
    $('#company-line').textContent = card ? $('.pf-line', card).textContent : '';
    if (typeof cDialog.showModal === 'function') cDialog.showModal(); else cDialog.setAttribute('open', '');
    $$('.company-inner, .co-story', cDialog).forEach((el) => { el.scrollTop = 0; });
  };

  $$('[data-company]').forEach((btn) => btn.addEventListener('click', () => openCompany(btn.dataset.company, btn)));
  // a click anywhere on a company's text card does the same as its "Read more"
  $$('.pf-text').forEach((card) => card.addEventListener('click', (e) => { if (!e.target.closest('button')) $('.pf-more', card).click(); }));

  /* ---------- Text can be selected and copied anywhere: dragging across words is not a click ---------- */
  let pressAt = null;
  addEventListener('pointerdown', (e) => { pressAt = [e.clientX, e.clientY]; }, true);
  addEventListener('click', (e) => {
    if (!pressAt || !e.detail) return; // the keyboard's clicks are left alone
    const dragged = Math.hypot(e.clientX - pressAt[0], e.clientY - pressAt[1]) > 5;
    if (dragged && String(getSelection()).trim()) { e.stopImmediatePropagation(); e.preventDefault(); }
  }, true);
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
