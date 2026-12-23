/* ==========================================================================
   main.js : نقطة البداية
   --------------------------------------------------------------------------
   هالملف ما بيعتمد على أي مكتبة. بيشغّل الهيدر والقائمة والمؤشر وسلايدر المقارنة
   والفيديوهات، وبعدين بينزّل الـ 3D والسكرول. لو وحدة منهم فشلت، باقي الموقع بيكمل عادي.
   ========================================================================== */

import { initVideos } from './videos.js';

const root = document.documentElement;
const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const query = new URLSearchParams(location.search);

const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;
const calmQuery = matchMedia('(prefers-reduced-motion: reduce)');
const saveData = !!(navigator.connection && navigator.connection.saveData);

/* pose = كل إشي بيتحرّك بالمشهد الـ 3D. الـ GSAP بيغيّر هالأرقام، و scene.js بيقراهم كل فريم.
   x: مكان القنينة بالعرض (-1 شمال، 1 يمين) | y: مكانها بالطول (0 فوق، 1 تحت)
   size: طول القنينة من طول الشاشة | rot: اللفة بالدرجات | focus: أي ارتفاع من القنينة بيكون بالنقطة y */
const pose = {
  x: 0, y: 0.4, size: 0.5, rot: 0, lean: 0, tilt: 0, yaw: 0, pitch: -3.5, focus: 0.5,
  sweep: 0, sweepI: 0, key: -28,
  warm: 0, glow: 1, halo: 1, floor: 1,
  stream: 0, flow: 0, orbit: 0, dust: 1, toX: -0.5, toY: 0.5,
  spin: 0, swing: 12, idle: 1, push: 0, alpha: 1,
};

let stage = null;      // المشهد 3D (أو بديل الصورة)
let scroller = null;   // GSAP + Lenis
let previews = null;
let calm = calmQuery.matches;
if (!calm) root.classList.add('motion');

/* --------------------------------------------------------------------------
   حبيبات الفيلم: بلاطة 180×180 بتنرسم مرة وحدة
   -------------------------------------------------------------------------- */
function grain() {
  const c = document.createElement('canvas');
  c.width = c.height = 180;
  const g = c.getContext('2d');
  const d = g.createImageData(180, 180);
  for (let i = 0; i < d.data.length; i += 4) {
    const v = Math.random() * 255;
    d.data[i] = d.data[i + 1] = d.data[i + 2] = v;
    d.data[i + 3] = 255;
  }
  g.putImageData(d, 0, 0);
  $('grain').style.setProperty('--grain', `url(${c.toDataURL()})`);
}

/* --------------------------------------------------------------------------
   الهيدر، خط التقدّم، زر واتساب الثابت
   -------------------------------------------------------------------------- */
function chrome() {
  const header = $('header'), bar = $('progress'), fab = $('fab'), hero = $('hero');
  let last = window.scrollY, max = 1, heroH = 1, ctaOnScreen = false, queued = false;

  const measure = () => {
    max = Math.max(1, root.scrollHeight - window.innerHeight);
    heroH = hero.offsetHeight;
    update();
  };
  const update = () => {
    queued = false;
    const y = clamp(window.scrollY, 0, max);
    bar.style.transform = `scaleX(${y / max})`;
    header.classList.toggle('is-solid', y > heroH * 0.82);
    fab.classList.toggle('is-on', y > heroH * 0.82 && !ctaOnScreen);
    if (Math.abs(y - last) > 6) {
      header.classList.toggle('is-hidden', y > last && y > 120);
      last = y;
    }
  };
  addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(update); } }, { passive: true });
  addEventListener('resize', measure);
  new ResizeObserver(measure).observe(document.body);
  // لما زر واتساب الكبير يطلع عالشاشة، الزر الصغير بيختفي
  new IntersectionObserver(([e]) => { ctaOnScreen = e.isIntersecting; update(); }).observe($('cta'));
  header.addEventListener('focusin', () => header.classList.remove('is-hidden'));
  measure();
}

/* --------------------------------------------------------------------------
   قائمة الموبايل
   -------------------------------------------------------------------------- */
function menu() {
  const burger = $('burger'), panel = $('menu');
  const rest = [document.querySelector('main'), document.querySelector('.footer'), $('fab')];
  const set = (open) => {
    root.classList.toggle('menu-open', open);
    root.classList.toggle('is-locked', open);
    panel.inert = !open;
    panel.setAttribute('aria-hidden', String(!open));
    rest.forEach((el) => { el.inert = open; });
    burger.setAttribute('aria-expanded', String(open));
    burger.setAttribute('aria-label', open ? 'سكّر القائمة' : 'افتح القائمة');
  };
  const isOpen = () => root.classList.contains('menu-open');
  burger.addEventListener('click', () => set(!isOpen()));
  // الآيفون بيخلّي الصفحة تتحرّك ورا القائمة، فبنمنعها (إلا إذا القائمة نفسها أطول من الشاشة)
  panel.addEventListener('touchmove', (e) => { if (panel.scrollHeight <= panel.clientHeight) e.preventDefault(); }, { passive: false });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && isOpen()) { set(false); burger.focus(); } });
  matchMedia('(min-width: 768px)').addEventListener('change', () => set(false));
  return { close: () => set(false) };
}

/* روابط الصفحة الداخلية: نزول ناعم */
function anchors(closeMenu) {
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a) return;
    const target = document.querySelector(a.getAttribute('href'));
    if (!target) return;
    e.preventDefault();
    closeMenu();
    let y = target.getBoundingClientRect().top + window.scrollY;
    if (target.id === 'top') y = 0;
    if (target.id === 'contact') y += target.offsetHeight - window.innerHeight;       // الزر الكبير بآخر المشهد
    if (target.id === 'story') y += window.innerHeight * (calm ? 0 : 0.35);           // أول جملة بالقصة
    y = clamp(y, 0, root.scrollHeight - window.innerHeight);
    target.tabIndex = -1;                                   // الكيبورد وقارئ الشاشة بيكمّلوا من القسم الجديد
    target.focus({ preventScroll: true });
    if (scroller) scroller.to(y);
    else window.scrollTo({ top: y, behavior: calm ? 'auto' : 'smooth' });
  });
}

/* --------------------------------------------------------------------------
   المؤشر الذهبي والأزرار المغناطيسية (كمبيوتر بس)
   -------------------------------------------------------------------------- */
function cursor() {
  const el = $('cursor'), dot = el.querySelector('.cursor__dot'), ring = el.querySelector('.cursor__ring');
  const word = ring.querySelector('b');
  const to = { x: 0, y: 0 }, at = { x: 0, y: 0 };
  let raf = 0;
  const step = () => {
    at.x += (to.x - at.x) * 0.17;
    at.y += (to.y - at.y) * 0.17;
    ring.style.transform = `translate3d(${at.x}px, ${at.y}px, 0)`;
    raf = Math.hypot(to.x - at.x, to.y - at.y) > 0.1 ? requestAnimationFrame(step) : 0;
  };
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || calm) { root.classList.remove('has-cursor'); return; }
    to.x = e.clientX; to.y = e.clientY;
    if (!root.classList.contains('has-cursor')) { at.x = to.x; at.y = to.y; root.classList.add('has-cursor'); }
    dot.style.transform = `translate3d(${to.x}px, ${to.y}px, 0)`;
    if (!raf) raf = requestAnimationFrame(step);
    const hit = e.target.closest ? e.target.closest('a, button, [role="slider"]') : null;
    const text = hit && hit.dataset.cursor;
    if (text) word.textContent = text;
    el.classList.toggle('is-word', !!text);
    el.classList.toggle('is-hover', !!hit && !text);
  }, { passive: true });
  root.addEventListener('mouseleave', () => root.classList.remove('has-cursor'));
}

function magnetic() {
  document.querySelectorAll('[data-magnetic]').forEach((btn) => {
    const reach = btn.classList.contains('btn--xl') ? 0.32 : 0.22;
    btn.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse' || calm) return;
      const r = btn.getBoundingClientRect(), t = btn._pull || { x: 0, y: 0 };
      const x = (e.clientX - (r.left - t.x + r.width / 2)) * reach, y = (e.clientY - (r.top - t.y + r.height / 2)) * reach;
      btn._pull = { x, y };
      btn.style.transform = `translate(${x}px, ${y}px)`;
    });
    btn.addEventListener('pointerleave', () => { btn._pull = null; btn.style.transform = ''; });
  });
}

/* --------------------------------------------------------------------------
   المشهد 5: سلايدر قبل وبعد
   بيرجع للنص بنابض خفيف (elastic) لما تتركه
   -------------------------------------------------------------------------- */
function compare() {
  const box = $('slider'), handle = $('slider-handle');
  const after = box.querySelector('.slider__after'), photo = after.querySelector('img');
  let p = 0.5, v = 0, goal = 0.5, w = 1, raf = 0, last = 0, drag = null, touched = false;

  const paint = () => {
    // كله transform: الحد بيتحرّك والصورة جوّاه بتتحرّك عكسه
    after.style.transform = `translate3d(${(p - 1) * 100}%, 0, 0)`;
    photo.style.transform = `translate3d(${(1 - p) * 100}%, 0, 0)`;
    handle.style.transform = `translate3d(${(p - 0.5) * w}px, 0, 0)`;
    handle.setAttribute('aria-valuenow', Math.round(p * 100));
  };
  const step = (now) => {
    const dt = Math.min(0.032, (now - last) / 1000 || 0.016);
    last = now;
    v += ((goal - p) * 150 - v * 11.5) * dt;       // نابض: بيتجاوز النص شوي وبيهدا
    p = clamp(p + v * dt, 0.02, 0.98);
    if (Math.abs(goal - p) < 0.0005 && Math.abs(v) < 0.002) { p = goal; v = 0; raf = 0; paint(); return; }
    paint();
    raf = requestAnimationFrame(step);
  };
  const spring = (to) => {
    goal = to;
    if (calm) { p = to; v = 0; paint(); return; }
    if (!raf) { last = performance.now(); raf = requestAnimationFrame(step); }
  };
  const measure = () => { w = box.clientWidth || 1; paint(); };
  const at = (e) => { const r = box.getBoundingClientRect(); return clamp((e.clientX - r.left) / r.width, 0.02, 0.98); };

  box.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return;
    touched = true;
    cancelAnimationFrame(raf); raf = 0; v = 0;
    // الماوس أو مسك المقبض: الحد بيجي تحت المؤشر. إصبع بأي مكان ثاني: بيسحب الحد من مكانه بدون نطّة
    const direct = e.pointerType === 'mouse' || !!e.target.closest('.slider__handle');
    drag = { x: e.clientX, from: direct ? null : p };
    box.classList.add('is-drag');
    try { box.setPointerCapture(e.pointerId); } catch (_) { /* الإصبع انرفع */ }
    if (direct) { p = at(e); paint(); }
  });
  box.addEventListener('pointermove', (e) => {
    if (!drag) return;
    p = drag.from === null ? at(e) : clamp(drag.from + (e.clientX - drag.x) / w, 0.02, 0.98);
    paint();
  });
  const drop = () => { if (!drag) return; drag = null; box.classList.remove('is-drag'); spring(0.5); };
  box.addEventListener('pointerup', drop);
  box.addEventListener('pointercancel', drop);      // المتصفح أخد الحركة للسكرول العمودي

  handle.addEventListener('keydown', (e) => {
    const to = { ArrowLeft: p - 0.06, ArrowRight: p + 0.06, Home: 0.02, End: 0.98 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    touched = true;
    cancelAnimationFrame(raf); raf = 0; v = 0;
    p = goal = clamp(to, 0.02, 0.98); paint();
  });
  handle.addEventListener('blur', () => { if (!drag) spring(0.5); });

  // أول ما يبيّن بيتحرّك لحاله حركة صغيرة، عشان الزائر يفهم إنه بينسحب
  const hint = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return;
    hint.disconnect();
    if (calm) return;
    setTimeout(() => { if (!touched) spring(0.32); }, 500);
    setTimeout(() => { if (!touched) spring(0.66); }, 1150);
    setTimeout(() => { if (!touched) spring(0.5); }, 1800);
  }, { threshold: 0.6 });
  hint.observe(box);
  new ResizeObserver(measure).observe(box);
  measure();
}

/* --------------------------------------------------------------------------
   حركة الماوس أو ميلان الجوال بتحرّك الكاميرا حوالين القنينة (لحد 6 درجات)
   -------------------------------------------------------------------------- */
function parallax() {
  if (finePointer) {
    addEventListener('pointermove', (e) => {
      if (stage && e.pointerType === 'mouse') stage.point((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1);
    }, { passive: true });
    return;
  }
  if (!('DeviceOrientationEvent' in window)) return;
  const chip = $('tilt');
  let g0 = null, b0 = 0;
  const listen = () => addEventListener('deviceorientation', (e) => {
    if (e.gamma === null || !stage) return;
    const angle = (screen.orientation && screen.orientation.angle) || 0;
    const g = angle === 90 ? e.beta : angle === 270 || angle === -90 ? -e.beta : e.gamma;
    const b = angle % 180 === 0 ? e.beta : Math.abs(e.gamma);
    if (g0 === null) { g0 = g; b0 = b; }
    g0 += (g - g0) * 0.012;               // وضعية المسكة العادية بتصير هي الصفر
    b0 += (b - b0) * 0.012;
    stage.point(clamp((g - g0) / 20, -1, 1), clamp((b - b0) / 20, -1, 1));
  });
  // الآيفون بدو موافقة بلمسة وحدة. الأندرويد بيشتغل لحاله
  const apple = navigator.vendor.startsWith('Apple') && typeof DeviceOrientationEvent.requestPermission === 'function';
  if (!apple) { listen(); return; }
  if (calm) return;
  chip.hidden = false;
  chip.addEventListener('click', () => {
    DeviceOrientationEvent.requestPermission()
      .then((answer) => { if (answer === 'granted') listen(); })
      .catch(() => {})
      .finally(() => { chip.hidden = true; });
  });
}

/* --------------------------------------------------------------------------
   جودة الـ 3D حسب الجهاز. للتجربة: زيد ?q=high أو ?q=medium أو ?q=low آخر الرابط
   -------------------------------------------------------------------------- */
const forced = ['high', 'medium', 'low'].includes(query.get('q')) ? query.get('q') : '';
function pickTier() {
  if (forced) return forced;
  const cores = navigator.hardwareConcurrency || 4, memory = navigator.deviceMemory || 4;
  if (!finePointer || innerWidth < 768) return saveData || (cores <= 4 && memory <= 2) ? 'low' : 'medium';
  return cores <= 2 || memory <= 2 ? 'medium' : 'high';
}

/* بديل الـ 3D: صورة القنينة بتتحرّك بنفس قيم pose.
   REPLACE: assets/hero-fallback.jpg (1200×1500، القنينة بالنص وطولها 60% من الصورة، وخلفيتها #050505) */
function createFallback() {
  const box = $('fallback'), el = box.firstElementChild;
  root.classList.add('no-3d');
  const photo = new Image();
  photo.onload = () => {                                              // بتطلع بنعومة بس تكتمل
    el.style.backgroundImage = `url("${photo.src}")`;
    if (root.classList.contains('is-open')) arrive();
  };
  photo.src = 'assets/hero-fallback.jpg';
  const view = { w: 1, h: 1, stage: 1 };
  const sync = () => {
    const natural = Math.min(view.h, view.w * 1.25) * 0.6;           // طول القنينة بالصورة قبل التكبير
    const size = pose.size * view.stage;
    const scale = Math.min(2.6, size / natural);
    const x = pose.x * view.w * 0.5;
    const y = pose.y * view.stage + (pose.focus - 0.5) * scale * natural - view.h / 2;
    el.style.opacity = pose.alpha.toFixed(3);
    el.style.visibility = pose.alpha > 0.002 ? 'visible' : 'hidden';
    el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${scale.toFixed(4)})`;
  };
  return {
    sync, still: sync, start: sync, stop() {}, point() {}, setQuality() {}, quality: 'image',
    resize(w, h, s) { view.w = w; view.h = h; view.stage = s; sync(); },
    dispose() {},
  };
}

/* مقاس الكانفاس: 100lvh بالطول، والتكوين محسوب على 100svh. فلما شريط سفاري يختفي ما بيتغيّر إشي */
function fitStage() {
  if (!stage) return;
  const el = root.classList.contains('no-3d') ? $('fallback') : $('stage3d');
  stage.resize(el.clientWidth, el.clientHeight, $('hero').offsetHeight);
}

/* تكبير وتصغير النافذة: الكانفاس بيلحق فوراً. على اللمس بس لما العرض يتغيّر (لف الجوال) */
let lastW = innerWidth;
addEventListener('resize', () => {
  if (!finePointer && innerWidth === lastW) return;
  lastW = innerWidth;
  requestAnimationFrame(fitStage);
});

/* --------------------------------------------------------------------------
   الإقلاع
   -------------------------------------------------------------------------- */
const loader = $('loader');      // مرجع ثابت: على شبكة بطيئة الـ 3D بيخلص بعد ما شاشة التحميل تنمسح
let load = 0;
const progress = (v) => { load = Math.max(load, v); loader.style.setProperty('--load', load); };

async function bootScene(brandFonts) {
  if (!window.WebGL2RenderingContext || query.get('q') === 'none') return createFallback();
  try {
    const { createStage } = await import('./scene.js');
    progress(0.6);
    await Promise.race([brandFonts, wait(1500)]);   // اسم القنينة بينرسم مرة وحدة، فلازم خطه يكون وصل
    const s = await createStage({ canvas: $('stage3d'), pose, tier: pickTier() });
    s.resize($('stage3d').clientWidth, $('stage3d').clientHeight, $('hero').offsetHeight);
    await s.compile();                        // كل الشيدرات بتتجهّز قبل ما نكشف المشهد
    return s;
  } catch (err) {
    console.warn('الـ 3D ما اشتغل، رح تظهر الصورة بداله.', err);
    return createFallback();
  }
}

function useFallback() {
  if (stage) stage.stop();
  stage = createFallback();
  applyMode();
}

/* القنينة وصلت والصفحة مفتوحة أصلاً (شبكة بطيئة)؟ بتطلع بهدوء بدل ما تنطّ فجأة */
function arrive() {
  const el = $(root.classList.contains('no-3d') ? 'fallback' : 'stage3d');
  if (!el.animate) return;
  el.animate([{ opacity: 0 }, { opacity: el.id === 'fallback' ? 1 : pose.alpha }], { duration: 1600, easing: 'cubic-bezier(.33,0,.2,1)' });
}

/* الآيفون ممكن يسحب الـ WebGL من التاب إذا الذاكرة انضغطت. عادةً بيرجع لحاله، وإذا ما رجع بتطلع الصورة */
function guardContext() {
  let timer = 0;
  $('stage3d').addEventListener('webglcontextlost', () => { clearTimeout(timer); timer = setTimeout(check, 4000); });
  $('stage3d').addEventListener('webglcontextrestored', () => clearTimeout(timer));
  function check() {
    if (document.hidden) { timer = setTimeout(check, 4000); return; }
    if (stage && stage.renderer && stage.renderer.getContext().isContextLost()) useFallback();
  }
}

async function bootScroll() {
  try {
    const { createScroll } = await import('./scroll.js');
    return createScroll({
      root, pose, finePointer,
      onPose() { if (stage) stage.sync(); },
      onMode(isCalm) { calm = isCalm; applyMode(); },
      onLayout() { fitStage(); },
    });
  } catch (err) {
    console.warn('مكتبات الحركة ما وصلت، الموقع بيكمل بدونها.', err);
    root.classList.remove('motion');
    return null;
  }
}

function applyMode() {
  if (previews) previews.allow(!calm && !saveData);
  if (!stage) return;
  fitStage();
  if (calm || !root.classList.contains('motion')) { stage.stop(); stage.still(); stage.sync(); }
  else stage.start();
}

/* أول ثانيتين بنقيس السرعة. تحت 45 فريم = جودة خفيفة. ولو ضلت مش ماشية = الصورة */
async function watchSpeed() {
  if (forced || calm || !stage.measure) return;
  if (await stage.measure(2000) >= 45 || stage.quality === 'low') return;
  await stage.setQuality('low');
  await wait(400);
  if (await stage.measure(2000) >= 14) return;
  useFallback();
}

async function boot() {
  grain();
  document.querySelectorAll('.w').forEach((w) => { w.dataset.t = w.textContent; });
  chrome();
  anchors(menu().close);
  compare();
  parallax();
  guardContext();
  if (finePointer) { cursor(); magnetic(); } else $('cta').classList.add('pulse');
  previews = initVideos({
    onOpen() { if (scroller) scroller.lock(true); if (stage) stage.stop(); },
    onClose() { if (scroller) scroller.lock(false); applyMode(); },
  });
  previews.allow(!calm && !saveData);
  progress(0.2);

  // ملف الـ CSS تبع الخطوط بينزل على مهله، فبنستناه أول وبعدين بنطلب الخطوط نفسها
  const sheet = $('fonts');
  const sheetReady = new Promise((done) => {
    if (sheet.sheet) { done(); return; }
    sheet.addEventListener('load', done);
    sheet.addEventListener('error', done);
  });
  const brandFonts = sheetReady.then(() => Promise.all([
    document.fonts.load('900 60px Cairo', 'إعلانات'), document.fonts.load('600 60px Inter', 'Yahia AI'),
    document.fonts.load('800 60px Inter', 'Yahia AI'),
  ])).catch(() => {});
  const fonts = Promise.race([brandFonts, wait(1600)]).then(() => progress(0.4));

  const scroll = fonts.then(bootScroll).then((s) => { scroller = s; progress(0.75); });
  const scene = fonts.then(() => bootScene(brandFonts)).then((s) => {
    stage = s; progress(1); applyMode();
    if (s.renderer && root.classList.contains('is-open')) arrive();
  });

  // بنستنى الكل، بس ما بنتأخر: الهيرو لازم يبيّن قبل 2.5 ثانية حتى لو الـ 3D لسا بيحمّل
  const born = performance.now();
  await Promise.race([Promise.all([scroll, scene]), wait(Math.max(500, 2050 - born))]);
  await wait(Math.max(0, 1350 - performance.now()));       // وقت كافي ليكتمل رسم الاسم
  root.classList.add('is-open');
  clearTimeout(window.__failsafe);                          // فتحنا، ما عاد لازم مؤقّت الأمان اللي بـ index.html
  setTimeout(() => loader.remove(), 1500);

  await scene;
  if (scroller) scroller.intro();                           // ضو أفقي بيمرق على القنينة مع فتح الشاشة
  await wait(500);
  watchSpeed();
}

// شبكة أمان: أي خطأ مش متوقع ما لازم يترك الزائر على شاشة سودا
boot().catch((err) => {
  console.warn('صار عطل بالإقلاع، الصفحة فتحت بدونه.', err);
  root.classList.add('is-open');
});
