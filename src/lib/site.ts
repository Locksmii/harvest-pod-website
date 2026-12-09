/**
 * Page-wide motion: smooth scrolling, the 3D scene's scroll wiring, the
 * "How it works" stages, reveals, counters, marquee, nav, cursor and
 * magnetic / tilt effects.
 *
 * React renders the markup; this runs once after it is on the page
 * (see App.tsx) and returns a cleanup that undoes everything. The elements
 * it animates are static, so React never re-renders over these changes.
 */
import Lenis from 'lenis';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { createScene, type SceneHandle } from './scene';
import { quality } from './quality';
import { isDark, watchTheme } from './theme';

gsap.registerPlugin(ScrollTrigger);

const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector<T>(s);
const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll<T>(s)];

export function initSite(): () => void {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = window.matchMedia('(pointer: fine)').matches;
  // Every listener added here is removed by aborting this one controller.
  const listeners = new AbortController();
  const signal = listeners.signal;
  const tickers: gsap.TickerCallback[] = [];
  const addTicker = (fn: gsap.TickerCallback) => { gsap.ticker.add(fn); tickers.push(fn); };

  /* ---------- smooth scrolling (Lenis) wired into GSAP ---------- */
  const lenis = new Lenis({ lerp: reduceMotion ? 1 : 0.09, smoothWheel: !reduceMotion });
  lenis.on('scroll', ScrollTrigger.update);
  addTicker((time) => lenis.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);

  const nav = $('.nav')!;
  const menuBtn = $('.nav-toggle');
  function closeMenu() {
    nav.classList.remove('is-open');
    menuBtn?.setAttribute('aria-expanded', 'false');
  }

  // In-page links scroll smoothly (one listener covers every link on the page).
  document.addEventListener('click', (e) => {
    const a = (e.target as Element).closest<HTMLAnchorElement>('a[href^="#"]');
    if (!a) return;
    const id = a.getAttribute('href')!;
    const target = id.length > 1 && document.querySelector<HTMLElement>(id);
    if (!target) return;
    e.preventDefault();
    closeMenu();
    lenis.scrollTo(target, { duration: 1.6 });
  }, { signal });

  /* ---------- 3D scene ---------- */
  let scene3d: SceneHandle | null = null;
  let stopQualitySync = () => {};
  let stopThemeSync = () => {};
  try {
    const s3 = createScene($<HTMLCanvasElement>('#webgl')!, {
      quality: quality.getPreference(),
      dark: isDark(),
      onTierChange: (tier) => quality.setActiveTier(tier),
    });
    scene3d = s3;
    // The footer's quality control writes to the shared setting; pass changes to the scene.
    stopQualitySync = quality.subscribe(() => s3.setQuality(quality.getPreference()));
    // Follow the system light/dark setting live.
    stopThemeSync = watchTheme((dark) => s3.setTheme(dark));
    document.documentElement.classList.remove('no-webgl');
  } catch (err) {
    console.warn('WebGL unavailable, showing the static fallback.', err);
    document.documentElement.classList.add('no-webgl');
  }

  const ctx = gsap.context(() => {
    if (scene3d) {
      const s3 = scene3d;
      ScrollTrigger.create({
        trigger: '#top', start: 'top top', end: 'bottom top',
        onUpdate: (self) => { s3.state.hero = self.progress; },
      });
      if (finePointer) {
        window.addEventListener('pointermove', (e) => {
          s3.state.pointerX = (e.clientX / window.innerWidth) * 2 - 1;
          s3.state.pointerY = -((e.clientY / window.innerHeight) * 2 - 1);
        }, { signal });
      }
      // Stop rendering when page content fully covers the canvas.
      const about = $('#about')!;
      const checkCovered = () => { s3.state.paused = about.getBoundingClientRect().top <= 0; };
      lenis.on('scroll', checkCovered);
      window.addEventListener('resize', checkCovered, { signal });
      checkCovered();
    }

    /* ---------- "How it works" story: 5 stages ---------- */
    const steps = $$('.step');
    const railItems = $$('.rail-btn');
    const storyNum = $('.story-num')!;
    const railFill = $('.rail-fill')!;
    let currentStep = -1;
    function setStep(i: number) {
      if (i === currentStep) return;
      currentStep = i;
      steps.forEach((s, k) => s.classList.toggle('is-active', k === i));
      railItems.forEach((b, k) => {
        b.classList.toggle('is-active', k === i);
        b.classList.toggle('is-done', k < i);
        b.setAttribute('aria-current', k === i ? 'step' : 'false');
      });
      storyNum.textContent = String(i + 1).padStart(2, '0');
    }
    setStep(0);

    ScrollTrigger.create({
      trigger: '#system', start: 'top top', end: 'bottom bottom',
      onUpdate: (self) => {
        if (scene3d) scene3d.state.story = self.progress;
        setStep(Math.min(4, Math.floor(self.progress * 5)));
        railFill.style.setProperty('--p', self.progress.toFixed(4));
      },
    });

    railItems.forEach((b, i) => b.addEventListener('click', () => {
      const story = $('#system')!;
      const top = story.getBoundingClientRect().top + window.scrollY;
      const travel = story.offsetHeight - window.innerHeight;
      lenis.scrollTo(top + travel * ((i + 0.55) / 5), { duration: 1.4 });
    }, { signal }));

    /* ---------- intro ---------- */
    function intro() {
      const tl = gsap.timeline();
      const loader = document.getElementById('loader');
      if (loader) tl.to(loader, { opacity: 0, duration: 0.7, ease: 'power2.out', onComplete: () => loader.remove() });
      tl.from('.hero .word > span', { yPercent: 115, duration: 1.1, stagger: 0.07, ease: 'power4.out' }, loader ? '-=0.3' : 0)
        .from('.hero [data-hero]', { y: 24, opacity: 0, duration: 0.9, stagger: 0.1, ease: 'power3.out' }, '-=0.8')
        // Fade the nav in and slide its contents, not the nav itself: the nav's own CSS transform
        // (hide on scroll) must stay free, and a leftover inline transform once left it stuck too high.
        .from('.nav', { opacity: 0, duration: 0.8, ease: 'power2.out', clearProps: 'opacity' }, '<')
        .from('.nav > .brand, .nav-links > a, .nav > .nav-cta, .nav > .nav-toggle', {
          y: -24, opacity: 0, duration: 0.8, stagger: 0.04, ease: 'power3.out', clearProps: 'transform,opacity',
        }, '<');
    }
    const bar = $('.loader-bar span');
    if (bar) gsap.to(bar, { scaleX: 1, duration: 0.9, ease: 'power2.inOut', onComplete: intro });
    else intro();

    /* ---------- reveal on scroll ---------- */
    if (!reduceMotion) {
      ScrollTrigger.batch('[data-reveal]', {
        start: 'top 88%',
        once: true,
        onEnter: (batch) => gsap.to(batch, { opacity: 1, y: 0, duration: 1, stagger: 0.1, ease: 'power3.out', overwrite: true }),
      });
    } else {
      $$('[data-reveal]').forEach((el) => { el.style.opacity = '1'; el.style.transform = 'none'; });
    }

    // Big statement text lights up word by word as you scroll (<ScrubWords> splits it into words).
    $$('[data-scrub-words]').forEach((el) => {
      gsap.fromTo(el.children, { opacity: 0.15 }, {
        opacity: 1, stagger: 0.08, ease: 'none',
        scrollTrigger: { trigger: el, start: 'top 80%', end: 'bottom 45%', scrub: true },
      });
    });

    /* ---------- counters ---------- */
    $$('[data-count]').forEach((el) => {
      const to = parseFloat(el.dataset.count!);
      const dec = parseInt(el.dataset.decimals || '0', 10);
      const obj = { v: 0 };
      const render = () => { el.textContent = obj.v.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec }); };
      render();
      ScrollTrigger.create({
        trigger: el, start: 'top 85%', once: true,
        onEnter: () => { gsap.to(obj, { v: to, duration: reduceMotion ? 0 : 2.2, ease: 'power2.out', onUpdate: render }); },
      });
    });

    /* ---------- impact bars ---------- */
    $$('.impact-bar span').forEach((s) => {
      gsap.fromTo(s, { scaleX: 0 }, { scaleX: 1, duration: 1.6, ease: 'power3.out', scrollTrigger: { trigger: s, start: 'top 90%', once: true } });
    });

    /* ---------- marquee reacts to scroll speed & direction ---------- */
    const track = $('.marquee-track');
    if (track) {
      let x = 0, dir = -1;
      lenis.on('scroll', (e) => { if (e.direction) dir = e.direction === 1 ? -1 : 1; });
      addTicker((_, delta) => {
        const half = track.scrollWidth / 2;
        if (!half) return;
        const speed = 40 + Math.min(Math.abs(lenis.velocity) * 25, 900);
        x += dir * speed * (delta / 1000);
        if (x <= -half) x += half;
        if (x > 0) x -= half;
        track.style.transform = `translate3d(${x}px,0,0)`;
      });
    }

    /* ---------- parallax decorations ---------- */
    $$('[data-speed]').forEach((el) => {
      gsap.to(el, {
        yPercent: parseFloat(el.dataset.speed!) * -100, ease: 'none',
        scrollTrigger: { trigger: el.parentElement, start: 'top bottom', end: 'bottom top', scrub: true },
      });
    });

    /* ---------- nav: hide on scroll down, show on up, active link ---------- */
    const progressBar = $('.progress span')!;
    lenis.on('scroll', (e) => {
      nav.classList.toggle('is-scrolled', e.scroll > 40);
      nav.classList.toggle('is-hidden', e.direction === 1 && e.scroll > 400 && !nav.classList.contains('is-open'));
      progressBar.style.transform = `scaleX(${e.progress || 0})`;
    });
    $$<HTMLAnchorElement>('.nav-links a').forEach((a) => {
      const sec = document.querySelector(a.getAttribute('href')!);
      if (!sec) return;
      ScrollTrigger.create({
        trigger: sec, start: 'top 50%', end: 'bottom 50%',
        onToggle: (self) => a.classList.toggle('is-active', self.isActive),
      });
    });
    menuBtn?.addEventListener('click', () => {
      const open = !nav.classList.contains('is-open');
      nav.classList.toggle('is-open', open);
      menuBtn.setAttribute('aria-expanded', String(open));
    }, { signal });

    /* ---------- cursor, magnetic buttons, tilt cards (mouse only) ---------- */
    if (finePointer && !reduceMotion) {
      const cursor = $('.cursor')!;
      const cx = gsap.quickTo(cursor, 'x', { duration: 0.35, ease: 'power3' });
      const cy = gsap.quickTo(cursor, 'y', { duration: 0.35, ease: 'power3' });
      window.addEventListener('pointermove', (e) => { cx(e.clientX); cy(e.clientY); cursor.classList.add('is-on'); }, { signal });
      document.addEventListener('pointerleave', () => cursor.classList.remove('is-on'), { signal });
      document.addEventListener('pointerover', (e) => {
        cursor.classList.toggle('is-hover', !!(e.target as Element).closest('a, button, [role="switch"], input, select, textarea, .tilt'));
      }, { signal });

      $$('.magnetic').forEach((el) => {
        el.addEventListener('pointermove', (e) => {
          const r = el.getBoundingClientRect();
          gsap.to(el, { x: (e.clientX - r.left - r.width / 2) * 0.3, y: (e.clientY - r.top - r.height / 2) * 0.4, duration: 0.4, ease: 'power3.out' });
        }, { signal });
        el.addEventListener('pointerleave', () => gsap.to(el, { x: 0, y: 0, duration: 0.7, ease: 'elastic.out(1, 0.4)' }), { signal });
      });

      $$('.tilt').forEach((card) => {
        card.addEventListener('pointermove', (e) => {
          const r = card.getBoundingClientRect();
          const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
          card.style.setProperty('--mx', `${px * 100}%`);
          card.style.setProperty('--my', `${py * 100}%`);
          gsap.to(card, { rotateY: (px - 0.5) * 10, rotateX: (0.5 - py) * 10, duration: 0.5, ease: 'power3.out', transformPerspective: 900 });
        }, { signal });
        card.addEventListener('pointerleave', () => gsap.to(card, { rotateX: 0, rotateY: 0, duration: 0.8, ease: 'power3.out' }), { signal });
      });
    }
  });

  // Recalculate scroll positions once images and fonts have loaded.
  if (document.readyState === 'complete') ScrollTrigger.refresh();
  else window.addEventListener('load', () => ScrollTrigger.refresh(), { signal });

  return () => {
    listeners.abort();
    tickers.forEach((fn) => gsap.ticker.remove(fn));
    ctx.revert();
    lenis.destroy();
    stopQualitySync();
    stopThemeSync();
    scene3d?.dispose();
    quality.setActiveTier(null);
  };
}
