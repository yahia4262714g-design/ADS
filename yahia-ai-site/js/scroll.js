/* ==========================================================================
   scroll.js : كل كود GSAP و ScrollTrigger و Lenis
   --------------------------------------------------------------------------
   الفكرة: تايم لاين رئيسي واحد وقته "رقم المشهد" مش ثواني:

     0 → 1   الهيرو       الكلام بيطلع، والقنينة بتبلّش تلف وتقرّب
     1 → 2   اللفّة        180 درجة، 3 جمل، ومع كل جملة لمعة بتمرق على الزجاج
     2 → 3   التحوّل       القنينة عالجنب، الجو بيدفا، الغبار بيجري، وقبل بيصير بعد
     3 → 4   التسليم       القنينة بتصغر عالزاوية والشغل بيطلع
     4 → 4.4 بتختفي، والرسم بيوقف كلياً
     5 → 6   الختام        القنينة بترجع كبيرة وبتلف والغبار بيدور حواليها

   السكرول بيمشّي هالوقت عن طريق scrub (1 كمبيوتر، 0.6 موبايل). التثبيت بـ CSS sticky
   مش بالجافاسكربت، لأنه أنعم بكثير على الآيفون.
   ========================================================================== */

import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';

gsap.registerPlugin(ScrollTrigger);

const one = (s, el = document) => el.querySelector(s);
const all = (s, el = document) => [...el.querySelectorAll(s)];
const clamp = gsap.utils.clamp;
const two = (n) => String(n).padStart(2, '0');
const END = 6;

export function createScroll({ root, pose, finePointer, onPose, onMode, onLayout }) {
  ScrollTrigger.config({ ignoreMobileResize: true });      // شريط سفاري لما يطلع وينزل ما بيعيد الحساب
  const rest = { ...pose };
  const hero = one('#hero'), heroInner = one('#hero-inner'), heroTitle = one('#hero-title');
  const story = one('#story'), stageBox = one('.story__stage'), veil = one('.story__veil');
  const turn = one('#turn'), lines = all('.turn__line'), rail = one('.turn__rail');
  const morph = one('#morph'), frame = one('.morph__frame'), after = one('.morph__after');
  const afterImg = one('.morph__after img'), beam = one('.morph__beam'), tags = all('.morph__labels span');
  const work = one('#work'), finale = one('#contact'), finaleTitle = one('#finale-title');

  /* ------------------------------------------------------------------------
     Lenis: للكمبيوتر بس. على اللمس بنترك السكرول الأصلي للآيفون زي ما هو
     ------------------------------------------------------------------------ */
  let lenis = null;
  const raf = (time) => lenis.raf(time * 1000);
  function smooth(on) {
    if (on && finePointer && !lenis) {
      lenis = new Lenis({ lerp: 0.1, wheelMultiplier: 1 });
      lenis.on('scroll', ScrollTrigger.update);
      gsap.ticker.add(raf);
      gsap.ticker.lagSmoothing(0);
    }
    if (!on && lenis) {
      gsap.ticker.remove(raf);
      lenis.destroy();
      lenis = null;
    }
  }

  /* ------------------------------------------------------------------------
     القياسات: وين كل قسم بالصفحة، ووين لازم توقف القنينة بالنسبة للكلام
     ------------------------------------------------------------------------ */
  const topOf = (el) => el.getBoundingClientRect().top + window.scrollY;
  let stops = [[0, 0], [1, END]];
  let max = 1;

  function sceneAt(y) {
    for (let i = 1; i < stops.length; i++) {
      const [y0, t0] = stops[i - 1], [y1, t1] = stops[i];
      if (y <= y1) return t0 + (t1 - t0) * clamp(0, 1, (y - y0) / Math.max(1, y1 - y0));
    }
    return END;
  }

  function measure(wide) {
    const W = root.clientWidth, H = hero.offsetHeight;
    const s = topOf(story), travel = story.offsetHeight - stageBox.offsetHeight;
    const w = topOf(work), f = topOf(finale);
    max = ScrollTrigger.maxScroll(window);
    stops = [
      [0, 0], [s, 1], [s + travel / 2, 2], [s + travel, 3], [w, 4], [w + H * 0.5, 4.4],
      [f - H * 0.3, 5],                                    // القنينة ما بترجع إلا بعد ما خطوات الشغل تطلع
      [Math.max(f, max - (finePointer ? 60 : 140)), END],  // عاللمس بنخلّص أبكر، لأن شريط سفاري بيقصّر آخر السكرول
    ];

    // القنينة بتاخد المساحة اللي فوق العنوان بالزبط. بالموبايل ممنوع تلمسه، وبالكمبيوتر قاعدتها بتنزل وراه شوي
    const seat = (textTop, gap, most) => {
      const from = H * (wide ? 0.05 : 0.055), to = textTop + H * gap;
      const size = clamp(0.24, Math.min(most, (W * (wide ? 0.4 : 0.6)) / (H * 0.523)), (to - from) / H);
      return { size, y: (to - size * H / 2) / H };
    };
    const heroSeat = seat(offsetIn(heroTitle, hero), wide ? 0.05 : -0.035, wide ? 0.68 : 0.52);
    const titleAtEnd = topOf(finaleTitle) - max;
    const endSeat = seat(titleAtEnd, wide ? 0.05 : -0.03, wide ? 0.68 : 0.56);

    // الممر الفاضي عاليمين جنب شبكة الشغل: القنينة الصغيرة بتقعد فيه
    const lane = Math.max(W * 0.05, (W - 1240) / 2);
    const box = frame.getBoundingClientRect();
    return {
      W, H, heroSeat, endSeat,
      fit: Math.min(1, W / H / 1.6),
      corner: { x: 1 - lane / W, y: 0.84, size: clamp(0.1, 0.19, (lane * 0.6) / (H * 0.523)) },
      frameW: frame.offsetWidth,
      target: { toX: ((box.left + box.width / 2) / W) * 2 - 1, toY: wide ? 0.5 : 0.7 },
    };
  }
  function offsetIn(el, parent) {
    let y = 0;
    for (let n = el; n && n !== parent; n = n.offsetParent) y += n.offsetTop;
    return y;
  }

  /* ------------------------------------------------------------------------
     التايم لاين الرئيسي
     ------------------------------------------------------------------------ */
  function compose(wide, m) {
    Object.assign(pose, rest, { x: 0, y: m.heroSeat.y, size: m.heroSeat.size, rot: -8, swing: wide ? 14 : 11 }, m.target);
    const tl = gsap.timeline({ paused: true, defaults: { ease: 'none' } });
    const move = (at, duration, vars, ease = 'power2.inOut') => tl.to(pose, { ...vars, duration, ease }, at);

    /* المشهد 1 ← 2 : العنوان بيطلع وبيتلاشى */
    tl.fromTo(heroInner, { y: 0, opacity: 1 }, { y: -m.H * 0.12, opacity: 0, duration: 0.4, ease: 'sine.inOut' }, 0.06);

    /* المشهد 2 : لفّة 180 والكاميرا بتقرّب لحد ما الزجاج والذهب يعبّوا الكادر */
    move(0.12, 0.8, { swing: 0, idle: 0.35 }, 'sine.inOut');
    move(0.12, 1.8, { rot: 180 }, 'sine.inOut');
    move(0.16, 1.4, wide ? { size: 1.55 * m.fit, focus: 0.7 } : { size: 0.98, focus: 0.79 });
    move(0.16, 1.05, wide ? { x: -0.5, y: 0.5 } : { y: 0.3 });
    move(0.16, 1.7, { pitch: wide ? 1.5 : 0 }, 'sine.inOut');
    move(0.95, 1.0, { key: 64 }, 'sine.inOut');            // الضو الرئيسي بيقطع من جهة لجهة

    const beats = [1.02, 1.32, 1.62];
    lines.forEach((line, i) => {
      const at = beats[i];
      tl.fromTo(line, { opacity: 0, y: wide ? 54 : 30 }, { opacity: 1, y: 0, duration: 0.2, ease: 'power3.out' }, at);
      if (i) tl.to(lines.slice(0, i), { opacity: 0.3, duration: 0.16 }, at);
      // اللمعة بتمرق على الزجاج بنفس لحظة تبديل الجملة
      tl.fromTo(pose, { sweep: -1.15 }, { sweep: 1.15, duration: 0.28, ease: 'sine.inOut', immediateRender: false }, at - 0.06);
      tl.to(pose, { sweepI: 0.95, duration: 0.09, ease: 'sine.out' }, at - 0.06);
      tl.to(pose, { sweepI: 0, duration: 0.12, ease: 'sine.in' }, at + 0.1);
    });
    tl.to(lines, { opacity: 1, duration: 0.08 }, 1.88);     // وبالآخر الجملة كاملة
    if (wide) {
      tl.fromTo(rail, { opacity: 0 }, { opacity: 1, duration: 0.1 }, 0.98);
      tl.fromTo(rail.firstElementChild, { scaleY: 0 }, { scaleY: 1, duration: 0.84 }, 1.02);
    } else {
      tl.fromTo(veil, { opacity: 0 }, { opacity: 1, duration: 0.3 }, 0.62);
      tl.to(veil, { opacity: 0, duration: 0.16 }, 2.1);
    }
    tl.fromTo(turn, { opacity: 1, y: 0 }, { opacity: 0, y: -50, duration: 0.16, ease: 'power2.in' }, 2.0);

    /* المشهد 3 : القنينة عالجنب، الجو بيدفا، والغبار بيجري لجهة المحتوى */
    move(2.0, wide ? 0.52 : 0.4, wide
      ? { x: 0.46, y: 0.52, size: Math.min(0.74, 0.74 * m.fit * 1.1), focus: 0.5, pitch: -3.5 }
      : { y: 0.19, size: 0.31, focus: 0.5, pitch: -3.5, floor: 0 });
    move(2.0, 0.62, { rot: 360, key: -28 }, 'power2.inOut');
    move(2.0, 0.5, { warm: 1 }, 'sine.inOut');
    move(2.14, 0.4, { stream: 1 }, 'sine.inOut');
    move(2.14, 1.6, { flow: 1.2 }, 'none');

    if (wide) tl.fromTo(morph, { opacity: 0, y: 110, scale: 0.95 }, { opacity: 1, y: 0, scale: 1, duration: 0.3, ease: 'power3.out' }, 2.16);
    else {
      // الموبايل: الإطار بيطلع من تحت الشاشة بعد ما القنينة تفضّيله المكان
      tl.fromTo(morph, { y: m.H * 0.7 }, { y: 0, duration: 0.36, ease: 'power3.out' }, 2.14);
      tl.fromTo(morph, { opacity: 0 }, { opacity: 1, duration: 0.08 }, 2.14);
    }
    // المسح: خط ضو عمودي بيمشي من اليمين للشمال، والصورة بتتحوّل وراه
    const wipe = { duration: 0.34, ease: 'sine.inOut' };
    tl.fromTo(after, { xPercent: 100, x: 0 }, { xPercent: 0, ...wipe }, 2.52);
    tl.fromTo(afterImg, { xPercent: -100, x: 0 }, { xPercent: 0, ...wipe }, 2.52);
    tl.fromTo(beam, { x: m.frameW / 2 }, { x: -m.frameW / 2, ...wipe }, 2.52);
    tl.fromTo(beam, { opacity: 0 }, { opacity: 1, duration: 0.06 }, 2.5);
    tl.to(beam, { opacity: 0, duration: 0.06 }, 2.82);
    tl.fromTo(tags[0], { opacity: 1 }, { opacity: 0.35, duration: 0.2 }, 2.62);
    tl.fromTo(tags[1], { opacity: 0.25 }, { opacity: 1, duration: 0.2 }, 2.62);

    /* المشهد 4 : بتصغر وبتسلّم المسرح للفيديوهات، والغبار بينزل لتحت يدلّ على الشغل */
    move(2.95, 0.6, { toY: 1.35 }, 'power1.in');
    move(3.1, 0.7, { warm: 0 }, 'sine.inOut');
    move(3.55, 0.35, { stream: 0, dust: 0.5 }, 'sine.inOut');
    if (wide) {
      move(3.02, 0.72, { ...m.corner, glow: 1.35, floor: 0 });
      move(4.02, 0.34, { alpha: 0 }, 'sine.in');
    } else {
      move(3.0, 0.55, { y: -0.02 }, 'power1.in');
      move(3.05, 0.45, { alpha: 0 }, 'sine.in');
    }

    /* المشهد 8 : الختام */
    tl.set(pose, {
      x: 0, y: wide ? 0.5 : 0.4, size: wide ? 0.5 : 0.36, focus: 0.5, pitch: -3.5, rot: 0, swing: 0, key: -28,
      stream: 0, orbit: 1, dust: 1, warm: 0, glow: 1, floor: wide ? 1 : 0.35, idle: 1, spin: 22,
    }, 4.7);
    move(5.0, 0.22, { alpha: 1 }, 'sine.out');
    move(5.0, 0.55, { size: Math.min(wide ? 0.9 : 0.62, wide ? 0.9 * m.fit * 1.15 : 0.62) }, 'power2.out');
    move(5.56, 0.42, m.endSeat, 'power2.inOut');

    // تمريرة تجهيز: كل حركة بتاخد قيمة بدايتها الصح حتى لو الزائر فتح الصفحة من نصها
    tl.progress(1, true).progress(0, true);
    return tl;
  }

  function film(ctx, wide) {
    const at = { p: clamp(0, 1, window.scrollY / Math.max(1, ScrollTrigger.maxScroll(window))) };   // نسبة السكرول بعد التنعيم
    let master = null, scrub = null;
    const render = () => { master.time(sceneAt(at.p * max)); onPose(); };                           // من مكان السكرول لرقم مشهد
    // كل ما الصفحة تنقاس من جديد: القديم بيرجّع العناصر لأصلها أول، والجديد بينبني على نظيف
    const build = () => {
      if (master) master.revert();
      onLayout();
      master = compose(wide, measure(wide));
      render();
    };
    // برّا سياق GSAP عن قصد، وبنفكّهم بإيدنا تحت: السياق بيشغّل onUpdate وهو بيفكّك،
    // فممكن يرسم التايم لاين القديم مرة أخيرة ويترك أثر على العناصر
    ctx.ignore(() => {
      build();
      scrub = gsap.fromTo(at, { p: 0 }, {
        p: 1, duration: 1, ease: 'none', immediateRender: false,
        scrollTrigger: { start: 0, end: 'max', scrub: wide ? 1 : 0.6 },
        onUpdate: render,
      });
    });
    ScrollTrigger.addEventListener('refresh', build);
    return () => {
      ScrollTrigger.removeEventListener('refresh', build);
      scrub.scrollTrigger.kill();
      scrub.kill();
      master.revert();
    };
  }

  /* ------------------------------------------------------------------------
     حركات الأقسام
     ------------------------------------------------------------------------ */

  /* تايم لاين بيشتغل مرة وحدة لما العنصر يبيّن. المشغّل منفصل عن التايم لاين عن قصد:
     ربطهم مع once بيوقّع ScrollTrigger إذا الصفحة فتحت (أو الجوال انلف) والزائر نازل لتحت */
  const onceAt = (trigger, start, timeline) => ScrollTrigger.create({ trigger, start, once: true, onEnter: () => timeline.play() });

  function headings(wide) {
    all('#work-title, #compare-title, #services-title, #how-title').forEach((el) => {
      gsap.from(el, { y: wide ? 80 : 44, opacity: 0, duration: 1.5, ease: 'expo.out', scrollTrigger: { trigger: el, start: 'top 88%', once: true } });
    });
    gsap.from('.work .lead', { y: 30, opacity: 0, duration: 1.3, delay: 0.12, ease: 'expo.out', scrollTrigger: { trigger: '.work .lead', start: 'top 92%', once: true } });
    if (wide) {
      gsap.fromTo('#count', { yPercent: 26 }, { yPercent: -14, ease: 'none', scrollTrigger: { trigger: '.work__head', start: 'top bottom', end: 'bottom top', scrub: 1 } });
    } else {
      gsap.from('#count', { opacity: 0, y: 40, duration: 1.6, ease: 'expo.out', scrollTrigger: { trigger: '#count', start: 'top 88%', once: true } });
    }
  }

  /* الكروت: كشف من تحت لفوق مع تكبير خفيف من 1.1 لـ 1 */
  function cards(big) {
    const list = all('.card');
    const mask = (c) => one('.card__mask', c), media = (c) => one('.card__media', c);
    if (big) {
      gsap.set(list.map(mask), { clipPath: 'inset(100% 0% 0% 0% round 18px)' });
      gsap.set(list.map(media), { scale: 1.1 });
      ScrollTrigger.batch(list, {
        start: 'top 86%', once: true,
        onEnter(els) {
          gsap.to(els.map(mask), { clipPath: 'inset(0% 0% 0% 0% round 18px)', duration: 1.5, ease: 'expo.inOut', stagger: 0.13, clearProps: 'clipPath' });
          gsap.to(els.map(media), { scale: 1, duration: 1.9, ease: 'expo.out', stagger: 0.13, delay: 0.35 });
        },
      });
      return;
    }
    // الموبايل: نفس الشكل بالزبط بس transform (الكرت بيطلع والصورة جوّاه بتتحرّك عكسه)
    gsap.set('.card__btn', { overflow: 'hidden' });
    gsap.set(list.map(mask), { yPercent: 100 });
    gsap.set(list.map(media), { yPercent: -100, scale: 1.1 });
    ScrollTrigger.create({
      trigger: '#reel', start: 'top 82%', once: true,
      onEnter() {
        gsap.to(list.map(mask), { yPercent: 0, duration: 1.2, ease: 'expo.out', stagger: 0.12 });
        gsap.to(list.map(media), { yPercent: 0, scale: 1, duration: 1.2, ease: 'expo.out', stagger: 0.12 });
      },
    });
  }

  function compareSection() {
    gsap.from('#slider', { y: 90, opacity: 0, duration: 1.5, ease: 'expo.out', clearProps: 'transform,opacity', scrollTrigger: { trigger: '#slider', start: 'top 86%', once: true } });
  }

  function services(ctx, wide) {
    const section = one('#services'), track = one('#services-track'), list = all('.service');
    // أيقونة كل كرت بترسم حالها لما الكرت يبيّن
    const io = new IntersectionObserver((entries) => entries.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add('is-drawn'); io.unobserve(e.target); }
    }), { threshold: 0.35 });
    list.forEach((el) => io.observe(el));

    if (!wide) {
      list.forEach((el) => gsap.from(el, { y: 80, opacity: 0, duration: 1.3, ease: 'expo.out', scrollTrigger: { trigger: el, start: 'top 88%', once: true } }));
      return () => io.disconnect();
    }
    // بالعربي الكروت بتبلّش من اليمين، فالشريط بيمشي لليمين (x موجب) لحد ما يبيّن آخر كرت
    let travel = 0;
    const size = () => {
      travel = Math.max(0, track.scrollWidth - root.clientWidth);
      section.style.setProperty('--travel', Math.round(travel * 1.05) + 'px');
    };
    size();
    ScrollTrigger.addEventListener('refreshInit', size);
    const slide = gsap.to(track, {
      x: () => travel, ease: 'none',
      scrollTrigger: { trigger: section, start: 'top top', end: () => '+=' + Math.round(travel * 1.05), scrub: 0.5, invalidateOnRefresh: true },
    });
    list.forEach((el) => {
      const media = one('.service__media', el);
      gsap.fromTo(media, { xPercent: -7, scale: 1.16 }, {
        xPercent: 7, scale: 1.16, ease: 'none',
        scrollTrigger: { trigger: el, containerAnimation: slide, start: 'right left', end: 'left right', scrub: true, horizontal: true },
      });
    });
    return () => { io.disconnect(); ScrollTrigger.removeEventListener('refreshInit', size); section.style.removeProperty('--travel'); };
  }

  function steps(wide) {
    const box = one('#steps'), svg = one('#steps-svg'), nums = all('.step__num'), texts = all('.step__text');
    const base = one('.steps__base'), gold = one('.steps__gold');
    let length = 1;
    if (wide) {
      // الخط بيمرق من نص كل رقم، محسوب من أماكنهم الحقيقية
      const draw = () => {
        const p = nums.map((n) => {
          const li = n.parentElement;
          return [li.offsetLeft + n.offsetLeft + n.offsetWidth / 2, li.offsetTop + n.offsetTop + n.offsetHeight / 2];
        });
        let d = `M${p[0][0]} ${p[0][1]}`;
        for (let i = 1; i < p.length; i++) {
          const half = (p[i][0] - p[i - 1][0]) / 2;
          d += ` C${p[i - 1][0] + half} ${p[i - 1][1]} ${p[i][0] - half} ${p[i][1]} ${p[i][0]} ${p[i][1]}`;
        }
        svg.setAttribute('viewBox', `0 0 ${box.clientWidth} ${box.clientHeight}`);
        base.setAttribute('d', d);
        gold.setAttribute('d', d);
        length = gold.getTotalLength();
        gold.style.strokeDasharray = length;
      };
      draw();
      ScrollTrigger.addEventListener('refreshInit', draw);
      gsap.fromTo(gold, { strokeDashoffset: () => length }, {
        strokeDashoffset: 0, ease: 'none',
        scrollTrigger: { trigger: box, start: 'top 76%', end: 'top 36%', scrub: 1, invalidateOnRefresh: true },
      });
      nums.forEach((n, i) => enter(n, texts[i], box, `top ${78 - i * 13}%`));
      return () => { ScrollTrigger.removeEventListener('refreshInit', draw); restore(); };
    }
    gsap.fromTo('.steps__rail b', { scaleY: 0 }, { scaleY: 1, ease: 'none', scrollTrigger: { trigger: box, start: 'top 72%', end: 'bottom 62%', scrub: 0.6 } });
    nums.forEach((n, i) => enter(n, texts[i], n, 'top 80%'));
    return restore;

    function restore() { nums.forEach((n) => { n.textContent = two(n.dataset.n); }); }
    function enter(num, text, trigger, start) {
      const n = +num.dataset.n, count = { v: 0 };
      num.textContent = '00';
      const tl = gsap.timeline({ paused: true })
        .from(num, { scale: 0.6, opacity: 0, duration: 1.1, ease: 'expo.out' }, 0)
        .to(count, { v: n, duration: 0.5 + n * 0.16, ease: 'power1.out', onUpdate() { num.textContent = two(Math.round(count.v)); } }, 0.15)
        .from(text, { y: 26, opacity: 0, duration: 1.1, ease: 'expo.out' }, 0.18);
      onceAt(trigger, start, tl);
    }
  }

  function ending(wide) {
    const words = all('.fw', finaleTitle);
    const hidden = { y: '0.5em', opacity: 0 }, shown = { y: 0, opacity: 1, duration: 1.4, ease: 'expo.out', stagger: 0.1 };
    if (wide) { hidden.filter = 'blur(16px)'; shown.filter = 'blur(0px)'; shown.clearProps = 'filter'; }
    const tl = gsap.timeline({ paused: true })
      .fromTo(words, hidden, shown, 0)
      .from('.finale__cta', { y: 40, opacity: 0, duration: 1.3, ease: 'expo.out' }, 0.35)
      .from('.finale__ig', { opacity: 0, duration: 1.2 }, 0.6);
    onceAt(finaleTitle, 'top 84%', tl);
  }

  /* تقليل الحركة: بدون تثبيت ولا بارالاكس. تلاشي بسيط، والقنينة ثابتة */
  function quiet() {
    Object.assign(pose, rest, { idle: 0, swing: 0, spin: 0, rot: -10, alpha: 1 });
    const settle = () => {
      const wide = root.clientWidth >= 768 && root.clientWidth >= hero.offsetHeight;
      Object.assign(pose, measure(wide).heroSeat);
      onLayout();
      onPose();
    };
    settle();
    ScrollTrigger.addEventListener('refresh', settle);
    all('.title, .turn__line, .morph, .card, #slider, .service, .step, .finale__inner').forEach((el) => {
      gsap.from(el, { opacity: 0, duration: 0.6, ease: 'none', scrollTrigger: { trigger: el, start: 'top 92%', once: true } });
    });
    return () => ScrollTrigger.removeEventListener('refresh', settle);
  }

  /* ------------------------------------------------------------------------
     نسختين منفصلتين: موبايل وكمبيوتر. لما المقاس يتغيّر، القديمة بتنمسح والجديدة بتنبني
     ------------------------------------------------------------------------ */
  finaleTitle.innerHTML = finaleTitle.textContent.trim().split(/\s+/).map((w) => `<span class="fw">${w}</span>`).join(' ');

  gsap.matchMedia().add({
    wide: '(min-width: 768px) and (min-aspect-ratio: 1/1)',
    big: '(min-width: 768px)',
    small: '(max-width: 767.98px)',
    calm: '(prefers-reduced-motion: reduce)',
  }, (ctx) => {
    const { wide, big, calm } = ctx.conditions;
    root.classList.toggle('motion', !calm);
    onMode(calm);
    smooth(!calm);
    const undo = calm ? [quiet()] : [film(ctx, wide), services(ctx, wide), steps(wide)];
    if (!calm) { headings(wide); cards(big); compareSection(); ending(wide); }
    requestAnimationFrame(() => ScrollTrigger.refresh());
    return () => undo.forEach((f) => f && f());
  });

  addEventListener('load', () => ScrollTrigger.refresh());

  return {
    refresh: () => ScrollTrigger.refresh(),
    lock(on) { if (lenis) { if (on) lenis.stop(); else lenis.start(); } },
    to(y) {
      if (!root.classList.contains('motion')) { window.scrollTo(0, y); return; }
      const far = Math.abs(y - window.scrollY) / window.innerHeight;
      if (lenis) lenis.scrollTo(y, { duration: clamp(1.1, 3.2, 0.9 + far * 0.42), easing: gsap.parseEase('power3.inOut') });
      else window.scrollTo({ top: y, behavior: 'smooth' });
    },
    /* أول ما شاشة التحميل تفتح: ضو أفقي بيقطع القنينة والكاميرا بتقرّب شعرة */
    intro() {
      if (!root.classList.contains('motion') || window.scrollY > window.innerHeight * 0.4) { pose.push = 0; onPose(); return; }
      gsap.timeline()
        .fromTo(pose, { push: 0.16 }, { push: 0, duration: 2.6, ease: 'expo.out' }, 0)
        .fromTo(pose, { sweep: -1.2 }, { sweep: 1.2, duration: 1.5, ease: 'sine.inOut' }, 0.1)
        .to(pose, { sweepI: 1, duration: 0.5, ease: 'sine.out' }, 0.1)
        .to(pose, { sweepI: 0, duration: 0.7, ease: 'sine.in' }, 0.9);
    },
  };
}
