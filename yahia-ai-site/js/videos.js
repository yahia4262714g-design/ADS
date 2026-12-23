/* ==========================================================================
   videos.js : الفيديوهات
   --------------------------------------------------------------------------
   1) معاينات الكروت والخدمات: بتشتغل لحالها بدون صوت لما يبيّن نصها على الأقل،
      وأكثر إشي فيديوهين مع بعض بكل الصفحة.
   2) المشغّل بملء الشاشة: صوت، سحب، أسهم، Escape.
   3) ميلان الكروت باتجاه الماوس (كمبيوتر بس).
   ما في ولا مكتبة هون، فلو الـ CDN وقع الفيديوهات بتضل شغالة.
   ========================================================================== */

const MAX_PLAYING = 2;
const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/* --------------------------------------------------------------------------
   1) المعاينات
   -------------------------------------------------------------------------- */
function createPreviews() {
  const items = [...document.querySelectorAll('.card__video, video[data-mini]')].map((video) => ({
    video,
    box: video.closest('.card__btn, .service'),
    ratio: 0,
    hover: false,
    broken: false,
  }));
  let allowed = true;       // بيصير false مع تقليل الحركة أو توفير البيانات
  let suspended = false;    // لما المشغّل مفتوح
  let blocked = false;      // وضع توفير الطاقة بالآيفون بيمنع التشغيل التلقائي
  let timer = 0;

  /* مين يشتغل؟ اللي عليه الماوس أول، بعدين الأقرب لنص الشاشة.
     اللي شغّال أصلاً إله أفضلية بسيطة عشان ما يصير تبديل سريع */
  function choose() {
    const cx = innerWidth / 2, cy = innerHeight / 2;
    return items
      .filter((it) => it.ratio >= 0.5 && !it.broken)
      .map((it) => {
        const r = it.box.getBoundingClientRect();
        const far = Math.hypot(r.left + r.width / 2 - cx, r.top + r.height / 2 - cy);
        return { it, score: far - (it.hover ? 1e5 : 0) - (it.video.paused ? 0 : 90) };
      })
      .sort((a, b) => a.score - b.score)
      .slice(0, MAX_PLAYING)
      .map((s) => s.it);
  }

  function apply() {
    const on = allowed && !suspended && !blocked && !document.hidden ? choose() : [];
    // وقّف أول، بعدين شغّل: هيك ولا لحظة بيكونوا أكثر من اثنين
    items.forEach((it) => { if (!on.includes(it) && !it.video.paused) it.video.pause(); });
    on.forEach((it) => {
      const v = it.video;
      if (!v.paused) return;
      if (!v.getAttribute('src')) v.src = v.dataset.src;   // الملف ما بينزل إلا هون
      v.muted = true;
      const p = v.play();
      if (p) p.catch((e) => { if (e.name === 'NotAllowedError') { blocked = true; apply(); } });
    });
  }
  const update = () => { clearTimeout(timer); timer = setTimeout(apply, 90); };

  const seen = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      const it = items.find((x) => x.box === e.target);
      it.ratio = e.isIntersecting ? e.intersectionRatio : 0;
      if (it.ratio < 0.5 && !it.video.paused) it.video.pause();   // التوقيف فوري بدون انتظار
    });
    update();
  }, { threshold: [0, 0.25, 0.5, 0.65, 0.8, 1] });

  items.forEach((it) => {
    seen.observe(it.box);
    // الصورة بتضل ظاهرة لحد ما الفيديو يبلّش فعلاً، فما بيبيّن أسود ولا زر تشغيل
    it.video.addEventListener('playing', () => it.video.classList.add('is-live'));
    it.video.addEventListener('error', () => {
      if (!it.video.getAttribute('src')) return;
      it.broken = true;
      it.video.classList.remove('is-live');
      console.warn('فيديو ناقص أو ما اشتغل:', it.video.dataset.src);
      update();
    });
    it.box.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') { it.hover = true; update(); } });
    it.box.addEventListener('pointerleave', () => { it.hover = false; update(); });
  });
  document.addEventListener('visibilitychange', apply);

  return {
    suspend(v) { suspended = v; apply(); },
    allow(v) { allowed = v; apply(); },
    unblock() { if (blocked) { blocked = false; apply(); } },
  };
}

/* --------------------------------------------------------------------------
   2) المشغّل
   عنصر فيديو واحد بينعاد استعماله: الآيفون بيسمح بالصوت للعنصر اللي انلمس مرة
   -------------------------------------------------------------------------- */
function createPlayer(ads, { onOpen, onClose }) {
  const dialog = $('player'), sheet = $('player-sheet'), stage = $('player-stage');
  const video = $('player-video'), poster = $('player-poster'), bar = $('player-bar');
  const soundBtn = $('player-sound');
  let index = 0, raf = 0, drag = null, swallowClick = false, closing = false;
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  function setSound(on) {
    video.muted = !on;
    soundBtn.setAttribute('aria-label', on ? 'اكتم الصوت' : 'شغّل الصوت');
    soundBtn.querySelector('use').setAttribute('href', on ? '#i-sound' : '#i-mute');
  }

  function play() {
    const p = video.play();
    if (!p) return;
    p.catch((e) => {
      // المتصفح رفض الصوت؟ شغّله مكتوم أحسن من ما يضل واقف
      if (e.name === 'NotAllowedError' && !video.muted) { setSound(false); video.play().catch(() => {}); }
    });
  }

  function show(i) {
    index = (i + ads.length) % ads.length;
    const ad = ads[index];
    $('player-tag').textContent = ad.tag;
    $('player-shop').textContent = ad.shop;
    $('player-type').textContent = ad.type;
    $('player-count').textContent = (index + 1) + ' / ' + ads.length;
    video.setAttribute('aria-label', ad.label);
    poster.src = ad.poster;
    bar.style.transform = 'scaleX(0)';
    video.style.opacity = '0';
    video.src = ad.video;
    play();
  }

  function tick() {
    raf = requestAnimationFrame(tick);
    if (video.duration) bar.style.transform = 'scaleX(' + video.currentTime / video.duration + ')';
  }

  function open(i) {
    if (!dialog.showModal) { window.open(ads[i].video, '_blank'); return; }     // متصفح قديم جداً
    closing = false;
    sheet.style.cssText = '';
    dialog.showModal();
    setSound(true);
    show(i);                    // لازم يكون بنفس لحظة الكبسة عشان الصوت يشتغل بالآيفون
    $('player-close').focus({ preventScroll: true });
    if (!raf) tick();
    onOpen();
  }

  /* انتقال جانبي هادي بين الإعلانات. dir = 1 التالي (بيجي من الشمال)، -1 السابق */
  function go(dir) {
    if (calm()) { show(index + dir); return; }
    const from = stage.style.transform || 'none';
    stage.style.transform = '';
    stage.animate([{ transform: from, opacity: 1 }, { transform: `translateX(${dir * 90}px)`, opacity: 0 }], { duration: 170, easing: 'ease-in' });
    show(index + dir);
    stage.animate([{ transform: `translateX(${-dir * 90}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }],
      { duration: 620, delay: 170, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'backwards' });
  }

  function close() {
    if (closing || !dialog.open) return;
    closing = true;
    dialog.classList.add('is-closing');       // الخلفية السودا بتختفي مع المشغّل
    const from = sheet.style.transform || 'none';
    const a = dialog.animate([{ opacity: 1 }, { opacity: 0 }], { duration: calm() ? 1 : 260, easing: 'ease-out', fill: 'forwards' });
    sheet.animate([{ transform: from }, { transform: 'translateY(' + (from === 'none' ? 24 : innerHeight * 0.6) + 'px)' }], { duration: calm() ? 1 : 260, easing: 'ease-out', fill: 'forwards' });
    const end = () => { if (dialog.open) dialog.close(); };
    a.onfinish = end;
    setTimeout(end, 400);       // احتياط لو التاب كان مخفي
  }

  /* هون بيوصل كل إغلاق مهما كانت طريقته */
  dialog.addEventListener('close', () => {
    video.pause();
    video.removeAttribute('src');
    video.load();
    cancelAnimationFrame(raf); raf = 0;
    [dialog, sheet, stage].forEach((el) => { el.getAnimations().forEach((a) => a.cancel()); });
    dialog.classList.remove('is-closing');
    sheet.style.cssText = '';
    stage.style.cssText = '';
    onClose();
  });
  dialog.addEventListener('cancel', (e) => { e.preventDefault(); close(); });   // Escape

  video.addEventListener('playing', () => { video.style.opacity = '1'; dialog.classList.remove('is-paused'); });
  video.addEventListener('pause', () => { if (dialog.open && !closing && !video.seeking && video.readyState > 1) dialog.classList.add('is-paused'); });

  $('player-close').addEventListener('click', close);
  $('player-next').addEventListener('click', () => go(1));
  $('player-prev').addEventListener('click', () => go(-1));
  soundBtn.addEventListener('click', () => { setSound(video.muted); if (video.paused) play(); });
  $('player-tap').addEventListener('click', () => {
    if (swallowClick) { swallowClick = false; return; }
    if (video.paused) play(); else video.pause();
  });
  const keys = { ArrowLeft: 1, ArrowDown: 1, ArrowRight: -1, ArrowUp: -1 };      // RTL: التالي عالشمال
  dialog.addEventListener('keydown', (e) => {
    if (keys[e.key]) { e.preventDefault(); go(keys[e.key]); }
    else if (['PageDown', 'PageUp', 'Home', 'End'].includes(e.key)) e.preventDefault();   // الصفحة ما بتتحرّك ورا المشغّل
  });
  dialog.addEventListener('wheel', (e) => e.preventDefault(), { passive: false });

  /* السحب: لتحت = سكّر، يمين/شمال = تنقّل، لفوق = التالي زي الريلز */
  sheet.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button > 0 || e.target.closest('a')) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), axis: '' };
    swallowClick = false;
  });
  dialog.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.axis) {
      if (Math.hypot(dx, dy) < 10) return;
      drag.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      try { sheet.setPointerCapture(drag.id); } catch (_) { /* الإصبع انرفع */ }
    }
    swallowClick = true;
    if (drag.axis === 'x') stage.style.transform = `translateX(${dx * 0.55}px)`;
    else {
      const d = dy > 0 ? dy : dy * 0.35;
      sheet.style.transform = `translateY(${d}px) scale(${1 - clamp(dy, 0, 400) / 2600})`;
      sheet.style.opacity = String(1 - clamp(dy, 0, 500) / 900);
    }
  });
  const release = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    const speed = 1 / Math.max(1, performance.now() - drag.t);
    const { axis } = drag;
    drag = null;
    if (!axis) return;
    const cancelled = e.type === 'pointercancel';
    if (axis === 'x') {
      if (!cancelled && (Math.abs(dx) > 70 || Math.abs(dx) * speed > 0.45)) go(dx > 0 ? 1 : -1);
      else settle(stage);
    } else if (!cancelled && (dy > 120 || (dy > 30 && dy * speed > 0.55))) close();
    else {
      if (!cancelled && (dy < -90 || (dy < -30 && -dy * speed > 0.55))) go(1);
      settle(sheet);
    }
    setTimeout(() => { swallowClick = false; }, 60);
  };
  dialog.addEventListener('pointerup', release);
  dialog.addEventListener('pointercancel', release);

  function settle(el) {
    const from = { transform: el.style.transform || 'none', opacity: el.style.opacity || 1 };
    el.style.transform = ''; el.style.opacity = '';
    el.animate([from, { transform: 'none', opacity: 1 }], { duration: 480, easing: 'cubic-bezier(.16,1,.3,1)' });
  }

  return { open };
}

/* --------------------------------------------------------------------------
   3) ميلان الكروت: 8 درجات بالكثير
   -------------------------------------------------------------------------- */
function tiltCards() {
  document.querySelectorAll('.card').forEach((card) => {
    const btn = card.querySelector('.card__btn');
    card.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const r = card.getBoundingClientRect();
      const x = clamp((e.clientX - r.left) / r.width, 0, 1), y = clamp((e.clientY - r.top) / r.height, 0, 1);
      btn.style.setProperty('--ry', ((x - 0.5) * 16).toFixed(2) + 'deg');
      btn.style.setProperty('--rx', ((0.5 - y) * 16).toFixed(2) + 'deg');
      btn.style.setProperty('--mx', (x * 100).toFixed(1) + '%');
      btn.style.setProperty('--my', (y * 100).toFixed(1) + '%');
      card.classList.add('is-tilt');
    });
    card.addEventListener('pointerleave', () => {
      btn.style.setProperty('--ry', '0deg');
      btn.style.setProperty('--rx', '0deg');
      card.classList.remove('is-tilt');
    });
  });
}

/* --------------------------------------------------------------------------
   خط صغير تحت السلايدر على الموبايل بيبيّن وين وصلت
   -------------------------------------------------------------------------- */
function reelProgress() {
  const reel = $('reel'), bar = $('reel-bar'), n = reel.children.length;
  const update = () => {
    const max = reel.scrollWidth - reel.clientWidth;
    const p = max > 4 ? clamp(Math.abs(reel.scrollLeft) / max, 0, 1) : 0;     // بالـ RTL القيمة سالبة
    bar.style.transform = 'scaleX(' + (1 / n + (1 - 1 / n) * p) + ')';
  };
  reel.addEventListener('scroll', update, { passive: true });
  update();
}

export function initVideos({ onOpen = () => {}, onClose = () => {} } = {}) {
  const { ads } = window.YAHIA;
  const previews = createPreviews();
  const player = createPlayer(ads, {
    onOpen() { previews.suspend(true); onOpen(); },
    onClose() { previews.suspend(false); previews.unblock(); onClose(); },
  });
  $('reel').addEventListener('click', (e) => {
    const btn = e.target.closest('.card__btn');
    if (btn) player.open(+btn.dataset.index);
  });
  if (matchMedia('(hover: hover) and (pointer: fine)').matches) tiltCards();
  reelProgress();
  return previews;
}
