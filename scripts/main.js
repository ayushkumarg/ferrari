import { FrameSequence } from './frame-sequence.js';
import { ThreeOverlay } from './three-overlay.js';
import { ThreeLab } from './three-lab.js';

const FRAME_COUNT = 372;
const FRAME_FPS = 12;
const FRAME_OFFSET_SEC = 1.2;

const LIVERY_HEX = { rosso: 0xd4111e, giallo: 0xf4c300, nero: 0xc0c4cc, blu: 0x2a62d8, verde: 0x1b7a4f };
const MODE_SPEED = { wet: 0.45, sport: 0.8, race: 1, qualify: 1.7 };
const MODES = ['wet', 'sport', 'race', 'qualify'];

const { gsap, ScrollTrigger, Lenis } = window;
gsap.registerPlugin(ScrollTrigger);

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
if (reduceMotion) document.documentElement.classList.add('reduced');

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

function timecode(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const cs = Math.floor((sec % 1) * 100);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

/* ------------------------------------------------------------------ */
/* Smooth scroll: Lenis driven by GSAP's ticker so there is one loop   */
/* ------------------------------------------------------------------ */
let lenis = null;
if (!reduceMotion) {
  lenis = new Lenis({
    lerp: 0.085,            // weight of the glide; lower = silkier
    wheelMultiplier: 0.9,
    touchMultiplier: 1.4,
    smoothWheel: true,
    syncTouch: false,        // keep native momentum on phones
  });
  lenis.on('scroll', ScrollTrigger.update);
  lenis.stop();             // locked until the preloader leaves
}
gsap.ticker.lagSmoothing(0);

function scrollToY(y, duration = 1.8) {
  if (lenis) lenis.scrollTo(y, { duration, easing: (t) => 1 - Math.pow(1 - t, 4) });
  else window.scrollTo({ top: y, behavior: reduceMotion ? 'auto' : 'smooth' });
}
function scrollToEl(sel) {
  const el = typeof sel === 'string' ? $(sel) : sel;
  if (!el) return;
  if (lenis) lenis.scrollTo(el, { duration: 1.8, easing: (t) => 1 - Math.pow(1 - t, 4) });
  else el.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth' });
}

/* ------------------------------------------------------------------ */
document.addEventListener('DOMContentLoaded', () => {
  const body = document.body;
  const hero = $('#hero');
  const chapters = $$('.chapter').map((el) => ({
    el,
    start: parseFloat(el.dataset.start),
    end: parseFloat(el.dataset.end),
    o: -1, y: 999, live: false,
  }));
  const indexBtns = $$('.chapter-index button');
  const navLinks = $$('.site-nav a');
  const fill = $('#scrubber-fill');
  const tc = $('#hud-timecode');
  const modeIndicator = $('#mode-indicator');
  const header = $('#site-header');

  /* ---------- 3D ---------- */
  const overlay = new ThreeOverlay($('#webgl-overlay'), { reduced: reduceMotion });
  const lab = new ThreeLab($('#webgl-lab'), {
    onViewChange: ({ tag, title, desc }) => {
      $('#hotspot-tag').textContent = tag;
      $('#hotspot-title').textContent = title;
      $('#hotspot-desc').textContent = desc;
    },
  });

  /* ---------- Preloader + frames ---------- */
  const preloader = $('#preloader');
  const pBar = $('#preloader-bar');
  const pPct = $('#preloader-percent');
  let shown = 0;
  let released = false;

  const release = () => {
    if (released) return;
    released = true;
    pPct.textContent = '100';
    pBar.style.transform = 'scaleX(1)';
    setTimeout(() => {
      preloader.classList.add('is-hidden');
      body.classList.remove('is-loading');
      lenis && lenis.start();
      ScrollTrigger.refresh();
      introAnimation();
    }, 280);
  };

  const sequence = new FrameSequence($('#sequence'), {
    count: FRAME_COUNT,
    src: (i) => `./assets/frames/f_${String(i + 1).padStart(3, '0')}.webp`,
    onProgress: (p) => {
      if (released) return;
      // The first coarse pass (~1/16 of frames) is enough to start
      const v = Math.round(clamp(p * 16) * 100);
      if (v > shown) {
        shown = v;
        pPct.textContent = String(v);
        pBar.style.transform = `scaleX(${v / 100})`;
      }
    },
    onFirstPass: release,
  });
  setTimeout(release, 6000); // never hang on a slow network

  function introAnimation() {
    const first = chapters[0].el;
    if (reduceMotion) return;
    gsap.from(first.querySelectorAll('.line > *'), { yPercent: 110, duration: 1.3, ease: 'expo.out', stagger: 0.09 });
    gsap.from(first.querySelectorAll('.eyebrow, .lede, .scroll-hint'), { opacity: 0, y: 24, duration: 1.1, ease: 'expo.out', delay: 0.25, stagger: 0.08 });
    gsap.from('.site-header > *', { opacity: 0, y: -16, duration: 1, ease: 'expo.out', stagger: 0.06 });
    gsap.from('.hero-hud', { opacity: 0, duration: 1.2, delay: 0.5 });
  }

  /* ---------- Hero scroll progress ---------- */
  let heroProgress = 0;
  let heroVisible = true;
  const heroST = ScrollTrigger.create({
    trigger: hero,
    start: 'top top',
    end: 'bottom bottom',
    onUpdate: (st) => { heroProgress = st.progress; },
  });
  ScrollTrigger.create({
    trigger: hero,
    start: 'top bottom',
    end: 'bottom top',
    onToggle: (st) => {
      heroVisible = st.isActive;
      body.classList.toggle('overlay-off', !st.isActive);
    },
  });

  const heroYFor = (p) => heroST.start + p * (heroST.end - heroST.start);

  $$('[data-chapter-jump]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.preventDefault();
      if (cinema) toggleCinema();
      // Land in the middle of the chapter so its text is fully visible
      scrollToY(heroYFor(parseFloat(el.dataset.chapterJump)));
    });
  });
  $$('[data-scroll-to]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.preventDefault();
      const t = el.dataset.scrollTo;
      t === '#top' ? scrollToY(0) : scrollToEl(t);
    });
  });
  $('#replay-experience').addEventListener('click', () => scrollToY(0, 2.6));

  /* ---------- Cinema (auto-play) mode ---------- */
  let cinema = false;
  let cinemaP = 0;
  const playBtn = $('#toggle-playback');
  function toggleCinema() {
    cinema = !cinema;
    cinemaP = sequence.current;
    playBtn.classList.toggle('is-active', cinema);
    $('#playback-label').textContent = cinema ? 'Cinema' : 'Scroll';
    if (cinema && !heroVisible) scrollToY(heroYFor(0), 1.4);
  }
  playBtn.addEventListener('click', toggleCinema);

  /* ---------- Header: hide on scroll down, show on up ---------- */
  let lastY = 0;
  const onScrollHeader = (y) => {
    const down = y > lastY + 2;
    const up = y < lastY - 2;
    if (y > 160 && down) header.classList.add('is-hidden');
    else if (up || y < 160) header.classList.remove('is-hidden');
    header.classList.toggle('is-solid', y > heroST.end - 40);
    lastY = y;
  };

  /* ---------- Reveals ---------- */
  if (!reduceMotion) {
    ScrollTrigger.batch('.reveal', {
      start: 'top 88%',
      once: true,
      onEnter: (els) => gsap.to(els, { opacity: 1, y: 0, duration: 1.2, ease: 'expo.out', stagger: 0.08, overwrite: true }),
    });
    // Parallax on big section headings
    $$('.section-head .display, .footer .display').forEach((h) => {
      gsap.fromTo(h, { yPercent: 12 }, { yPercent: -6, ease: 'none', scrollTrigger: { trigger: h, start: 'top bottom', end: 'bottom top', scrub: true } });
    });
  } else {
    $$('.reveal').forEach((el) => { el.style.opacity = 1; el.style.transform = 'none'; });
  }

  /* ---------- Marquee (time + scroll velocity) ---------- */
  const marquee = $('#marquee-track');
  let mx = 0;
  let marqueeHalf = marquee.scrollWidth / 2;
  window.addEventListener('resize', () => { marqueeHalf = marquee.scrollWidth / 2; }, { passive: true });
  let marqueeVisible = false;
  ScrollTrigger.create({ trigger: '.marquee', start: 'top bottom', end: 'bottom top', onToggle: (st) => { marqueeVisible = st.isActive; } });

  /* ---------- Lab: only render when on screen ---------- */
  let labVisible = false;
  new IntersectionObserver(([e]) => { labVisible = e.isIntersecting; }, { rootMargin: '100px' }).observe($('#webgl-lab'));

  /* ---------- Velocity ---------- */
  let velocity = 0;
  let scrollY = window.scrollY;
  if (lenis) lenis.on('scroll', (l) => { velocity = l.velocity; scrollY = l.scroll; onScrollHeader(l.scroll); });
  else window.addEventListener('scroll', () => {
    const y = window.scrollY; velocity = y - scrollY; scrollY = y; onScrollHeader(y);
  }, { passive: true });

  /* ---------- Cursor ---------- */
  const cursorDot = $('.cursor-dot');
  const cursorRing = $('.cursor-ring');
  const cursorLabel = $('.cursor-label');
  let mxp = innerWidth / 2, myp = innerHeight / 2, rx = mxp, ry = myp;
  if (finePointer && !reduceMotion) {
    body.classList.add('has-cursor');
    window.addEventListener('pointermove', (e) => { mxp = e.clientX; myp = e.clientY; }, { passive: true });
    document.addEventListener('pointerover', (e) => {
      const t = e.target.closest('a, button, [data-cursor], #webgl-lab');
      cursorRing.classList.toggle('is-hover', !!t);
      cursorLabel.textContent = t ? (t.dataset.cursor || (t.id === 'webgl-lab' ? 'Drag' : '')) : '';
    });
  }

  /* ---------- Chapter rendering ---------- */
  let activeIdx = -1;
  function renderChapters(p) {
    let best = 0, bestO = -1;
    chapters.forEach((c, i) => {
      const t = (p - c.start) / (c.end - c.start);
      const fadeIn = i === 0 ? 1 : smooth(-0.05, 0.22, t);
      const fadeOut = i === chapters.length - 1 ? 1 : 1 - smooth(0.78, 1.05, t);
      const o = Math.round(fadeIn * fadeOut * 1000) / 1000;
      const y = Math.round((0.5 - clamp(t, -0.2, 1.2)) * 70 * (i === 0 ? 0 : 1) - (i === 0 ? smooth(0.4, 1, t) * 60 : 0));
      if (o !== c.o) { c.el.style.opacity = o; c.o = o; c.el.style.visibility = o === 0 ? 'hidden' : 'visible'; }
      if (y !== c.y) { c.el.style.transform = `translate3d(0, ${y}px, 0)`; c.y = y; }
      const live = o > 0.6;
      if (live !== c.live) { c.el.classList.toggle('is-live', live); c.live = live; }
      if (o > bestO) { bestO = o; best = i; }
    });
    if (best !== activeIdx) {
      activeIdx = best;
      indexBtns.forEach((b, i) => b.classList.toggle('is-active', i === best));
      const navIdx = best >= 4 ? 3 : best >= 3 ? 2 : best; // nav has 4 hero links
      navLinks.forEach((a, i) => a.classList.toggle('is-active', i === Math.min(navIdx, 3) && heroVisible));
    }
  }

  /* ---------- One loop for everything ---------- */
  let lastFill = -1;
  gsap.ticker.add((time, deltaMs) => {
    const dt = Math.min(deltaMs, 50) / 1000;
    lenis && lenis.raf(time * 1000);
    if (!lenis) velocity *= 0.9;

    // Sequence
    if (cinema) {
      cinemaP = (cinemaP + dt / 30) % 1;
      sequence.set(cinemaP);
    } else {
      sequence.set(heroProgress);
    }
    const p = heroVisible || cinema ? sequence.update(cinema ? 0.35 : 0.22) : sequence.current;

    if (heroVisible) {
      renderChapters(p);
      const f = Math.round(p * 1000) / 1000;
      if (f !== lastFill) {
        lastFill = f;
        fill.style.transform = `scaleX(${f})`;
        tc.textContent = timecode(FRAME_OFFSET_SEC + p * ((FRAME_COUNT - 1) / FRAME_FPS));
      }
      overlay.setScrollVelocity(velocity);
      overlay.render(dt);
    }

    // Marquee
    if (marqueeVisible && !reduceMotion) {
      mx -= (40 + Math.abs(velocity) * 12) * dt * (velocity < -0.5 ? -1 : 1);
      if (mx <= -marqueeHalf) mx += marqueeHalf;
      if (mx > 0) mx -= marqueeHalf;
      marquee.style.transform = `translate3d(${mx}px,0,0)`;
    }

    if (labVisible) lab.render(time);

    // Cursor
    if (finePointer && !reduceMotion) {
      rx += (mxp - rx) * 0.18;
      ry += (myp - ry) * 0.18;
      cursorDot.style.transform = `translate3d(${mxp}px, ${myp}px, 0)`;
      cursorRing.style.transform = `translate3d(${rx}px, ${ry}px, 0)`;
    }

    if (audio.on) audio.update(p, velocity);
  });

  /* ---------- Manettino ---------- */
  const thumb = $('.manettino-thumb');
  $$('[data-set-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      $$('[data-set-mode]').forEach((b) => { b.classList.remove('is-selected'); b.setAttribute('aria-checked', 'false'); });
      btn.classList.add('is-selected');
      btn.setAttribute('aria-checked', 'true');
      const mode = btn.dataset.setMode;
      body.dataset.mode = mode;
      thumb.style.setProperty('--i', MODES.indexOf(mode));
      modeIndicator.textContent = mode;
      overlay.setSpeed(MODE_SPEED[mode]);
    });
  });

  /* ---------- Livery ---------- */
  $$('.livery').forEach((btn) => {
    btn.addEventListener('click', () => {
      $$('.livery').forEach((b) => b.classList.remove('is-selected'));
      btn.classList.add('is-selected');
      const l = btn.dataset.livery;
      body.dataset.livery = l;
      overlay.setAccentHex(LIVERY_HEX[l]);
      lab.setAccentHex(LIVERY_HEX[l]);
    });
  });

  /* ---------- Lab controls ---------- */
  $$('[data-lab-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      $$('[data-lab-view]').forEach((b) => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      lab.setView(btn.dataset.labView);
    });
  });
  const cfdBtn = $('#toggle-cfd');
  cfdBtn.addEventListener('click', () => {
    const on = lab.toggleCFD();
    cfdBtn.classList.toggle('is-on', on);
    cfdBtn.setAttribute('aria-pressed', String(on));
  });
  const wireBtn = $('#toggle-wireframe');
  wireBtn.addEventListener('click', () => {
    const on = lab.toggleWireframe();
    wireBtn.classList.toggle('is-on', on);
    wireBtn.setAttribute('aria-pressed', String(on));
  });
  // Let the lab canvas zoom with the wheel without scrolling the page
  $('#webgl-lab').setAttribute('data-lenis-prevent', '');

  /* ---------- Engine sound: pitch follows scroll ---------- */
  const audio = {
    ctx: null, gain: null, o1: null, o2: null, filter: null, on: false,
    init() {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      this.o1 = this.ctx.createOscillator();
      this.o2 = this.ctx.createOscillator();
      this.filter = this.ctx.createBiquadFilter();
      this.gain = this.ctx.createGain();
      this.o1.type = 'sawtooth'; this.o1.frequency.value = 55;
      this.o2.type = 'square'; this.o2.frequency.value = 82.5;
      this.filter.type = 'lowpass'; this.filter.frequency.value = 220; this.filter.Q.value = 6;
      this.gain.gain.value = 0;
      const g2 = this.ctx.createGain(); g2.gain.value = 0.25;
      this.o1.connect(this.filter); this.o2.connect(g2).connect(this.filter);
      this.filter.connect(this.gain).connect(this.ctx.destination);
      this.o1.start(); this.o2.start();
    },
    update(p, v) {
      const rev = 50 + p * 40 + Math.min(Math.abs(v), 60) * 2.2;
      const t = this.ctx.currentTime;
      this.o1.frequency.setTargetAtTime(rev, t, 0.08);
      this.o2.frequency.setTargetAtTime(rev * 1.5, t, 0.08);
      this.filter.frequency.setTargetAtTime(200 + Math.min(Math.abs(v), 60) * 18, t, 0.1);
    },
  };
  const audioBtn = $('#toggle-audio');
  audioBtn.addEventListener('click', () => {
    if (!audio.ctx) audio.init();
    if (audio.ctx.state === 'suspended') audio.ctx.resume();
    audio.on = !audio.on;
    audioBtn.classList.toggle('is-active', audio.on);
    audioBtn.setAttribute('aria-pressed', String(audio.on));
    audio.gain.gain.setTargetAtTime(audio.on ? 0.05 : 0, audio.ctx.currentTime, 0.25);
  });

  /* ---------- Spec cards: subtle tilt ---------- */
  if (finePointer && !reduceMotion) {
    $$('[data-tilt]').forEach((card) => {
      const qx = gsap.quickTo(card, 'rotationY', { duration: 0.6, ease: 'power3.out' });
      const qy = gsap.quickTo(card, 'rotationX', { duration: 0.6, ease: 'power3.out' });
      card.addEventListener('pointermove', (e) => {
        const r = card.getBoundingClientRect();
        qx(((e.clientX - r.left) / r.width - 0.5) * 8);
        qy(-((e.clientY - r.top) / r.height - 0.5) * 8);
      });
      card.addEventListener('pointerleave', () => { qx(0); qy(0); });
    });
  }

  /* ---------- Counters ---------- */
  $$('.counter').forEach((el) => {
    const target = parseFloat(el.dataset.target);
    const dec = parseInt(el.dataset.decimals || '0', 10);
    const fmt = (v) => dec ? v.toFixed(dec) : Math.round(v).toLocaleString('en-US');
    if (reduceMotion) { el.textContent = fmt(target); return; }
    const obj = { v: 0 };
    ScrollTrigger.create({
      trigger: el, start: 'top 85%', once: true,
      onEnter: () => gsap.to(obj, { v: target, duration: 1.8, ease: 'expo.out', onUpdate: () => { el.textContent = fmt(obj.v); } }),
    });
  });

  // Fonts change line heights → re-measure pinned section
  document.fonts && document.fonts.ready.then(() => ScrollTrigger.refresh());
});
