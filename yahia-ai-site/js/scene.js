/* ==========================================================================
   scene.js : كل كود Three.js
   --------------------------------------------------------------------------
   القنينة كلها مبنية بالكود: زجاج، سائل، طوق وغطا ذهب، ملصق محفور، غبار ذهبي.
   هالملف ما بعرف إشي عن السكرول. بيقرأ كل فريم من كائن اسمه pose،
   و scroll.js هو اللي بحرّك قيم pose بالـ GSAP.
   ========================================================================== */

import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

/* --------------------------------------------------------------------------
   ثوابت القنينة (الوحدة = وحدة مشهد، الارتفاع الكلي تقريباً 3)
   -------------------------------------------------------------------------- */
const HALF_W = 0.78;          // نص عرض الزجاج
const HALF_D = 0.40;          // نص سماكته
const CHAMFER = 0.17;         // قطعة الزاوية (الوجه المايل)
const SHOULDER = 1.80;        // بداية الكتف
const GLASS_TOP = 1.98;       // نهاية الزجاج
const WALL = 0.125;           // سماكة جدار الزجاج
const LIQUID_BASE = 0.27;     // قاعدة الزجاج السميكة تحت العطر
const LIQUID_TOP = 1.47;      // مستوى العطر
const CAP_BASE = 2.13;
const CAP_TOP = 2.98;
export const BOTTLE_HEIGHT = CAP_TOP;

const GOLD = new THREE.Color('#E2BF82');   // ذهب المعدن (أفتح من #C9A45C لأن المعدن بيغمق بالانعكاس)
const OFFSET_K = 2 - Math.SQRT2;           // تصحيح الشطفة لما نضيّق المقطع
const FOV = 26;                            // عدسة طويلة زي تصوير المنتجات
const RAD = Math.PI / 180;

/* --------------------------------------------------------------------------
   أدوات بناء الأشكال
   -------------------------------------------------------------------------- */

/* بتدوّر زوايا خط متكسّر، وبترجع نقاط مع اتجاه السطح الدقيق.
   هالتدوير الصغير هو اللي بيخلي حواف الزجاج تلقط الضو. */
function roundCorners(points, closed, segments) {
  const out = [];
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const c = points[i];
    if (!closed && (i === 0 || i === n - 1)) {
      const a = points[i === 0 ? 0 : n - 2];
      const b = points[i === 0 ? 1 : n - 1];
      const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      out.push({ x: c.x, y: c.y, nx: (b.y - a.y) / l, ny: -(b.x - a.x) / l });
      continue;
    }
    const p = points[(i - 1 + n) % n];
    const q = points[(i + 1) % n];
    const l1 = Math.hypot(c.x - p.x, c.y - p.y) || 1;
    const l2 = Math.hypot(q.x - c.x, q.y - c.y) || 1;
    const ax = (c.x - p.x) / l1, ay = (c.y - p.y) / l1;
    const bx = (q.x - c.x) / l2, by = (q.y - c.y) / l2;
    const cross = ax * by - ay * bx;
    const angle = Math.acos(Math.min(1, Math.max(-1, ax * bx + ay * by)));
    const turn = Math.sign(cross) || 1;
    const tan = Math.tan(angle / 2) || 1e-6;
    const t = Math.min((c.r || 0) * tan, l1 * 0.49, l2 * 0.49);
    const r = t / tan;
    const sx = c.x - ax * t, sy = c.y - ay * t;
    const ox = sx - turn * ay * r, oy = sy + turn * ax * r;
    for (let k = 0; k <= segments; k++) {
      const g = (turn * angle * k) / segments;
      const cs = Math.cos(g), sn = Math.sin(g);
      const dx = sx - ox, dy = sy - oy;
      out.push({
        x: ox + dx * cs - dy * sn,
        y: oy + dx * sn + dy * cs,
        nx: ay * cs + ax * sn,
        ny: ay * sn - ax * cs,
      });
    }
  }
  return out;
}

function toGeometry(position, normal, index, uv) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}

/* مقطع مستطيل بزوايا مقصوصة */
function octagon(w, d, c, r) {
  return [
    { x: w, y: -(d - c), r }, { x: w, y: d - c, r },
    { x: w - c, y: d, r }, { x: -(w - c), y: d, r },
    { x: -w, y: d - c, r }, { x: -w, y: -(d - c), r },
    { x: -(w - c), y: -d, r }, { x: w - c, y: -d, r },
  ];
}

/* كتلة زجاج مشطوفة: مقطع ثابت بيمشي على بروفايل عمودي */
function blockGeometry({ w, d, chamfer, edge, profile, segments = 4 }) {
  const levels = roundCorners(profile, false, segments);
  const rings = levels.map((l) =>
    roundCorners(octagon(w + l.x, d + l.x, chamfer + l.x * OFFSET_K, edge), true, segments));
  const n = rings[0].length;
  const pos = [], nor = [], idx = [];
  levels.forEach((l, j) => {
    rings[j].forEach((p) => {
      const nx = p.nx * l.nx, ny = l.ny, nz = p.ny * l.nx;
      const len = Math.hypot(nx, ny, nz) || 1;
      pos.push(p.x, l.y, p.y);
      nor.push(nx / len, ny / len, nz / len);
    });
  });
  for (let j = 0; j < levels.length - 1; j++) {
    for (let i = 0; i < n; i++) {
      const a = j * n + i, b = j * n + ((i + 1) % n);
      const c = b + n, e = a + n;
      idx.push(a, e, b, b, e, c);
    }
  }
  // سكّر القاع والسطح
  [[0, -1], [levels.length - 1, 1]].forEach(([j, up]) => {
    const start = pos.length / 3;
    pos.push(0, levels[j].y, 0);
    nor.push(0, up, 0);
    rings[j].forEach((p) => { pos.push(p.x, levels[j].y, p.y); nor.push(0, up, 0); });
    for (let i = 0; i < n; i++) {
      const a = start + 1 + i, b = start + 1 + ((i + 1) % n);
      if (up > 0) idx.push(start, b, a); else idx.push(start, a, b);
    }
  });
  return toGeometry(pos, nor, idx);
}

/* سطح دوراني (طوق، حلقات، سطح الغطا) */
function latheGeometry(profile, around = 96, segments = 4) {
  const pts = roundCorners(profile, false, segments);
  const pos = [], nor = [], idx = [], uv = [];
  let v = 0;
  pts.forEach((p, j) => {
    if (j) v += Math.hypot(p.x - pts[j - 1].x, p.y - pts[j - 1].y);
    for (let i = 0; i <= around; i++) {
      const a = (i / around) * Math.PI * 2;
      const cs = Math.cos(a), sn = Math.sin(a);
      pos.push(p.x * cs, p.y, p.x * sn);
      nor.push(p.nx * cs, p.ny, p.nx * sn);
      uv.push(i / around, v);
    }
  });
  const row = around + 1;
  for (let j = 0; j < pts.length - 1; j++) {
    for (let i = 0; i < around; i++) {
      const a = j * row + i, b = a + 1, c = b + row, e = a + row;
      idx.push(a, e, b, b, e, c);
    }
  }
  return toGeometry(pos, nor, idx, uv);
}

/* جسم الغطا: أسطوانة بأخاديد عمودية حقيقية (هندسة مش صورة) */
function flutedGeometry({ radius, y0, y1, count, depth, perFlute = 8 }) {
  const cols = count * perFlute;
  const h = y1 - y0;
  const stops = [0, 0.012, 0.025, 0.04, 0.055, 0.5, 0.945, 0.96, 0.975, 0.988, 1];
  const ease = (x) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
  const amp = (t) => depth * ease(t / 0.055) * ease((1 - t) / 0.055);
  const pos = [], nor = [], idx = [], uv = [];
  stops.forEach((t) => {
    const A = amp(t);
    const dA = (amp(Math.min(1, t + 0.002)) - amp(Math.max(0, t - 0.002))) / (0.004 * h);
    for (let i = 0; i <= cols; i++) {
      const a = (i / cols) * Math.PI * 2;
      const k = 0.5 + 0.5 * Math.cos(count * a);
      const r = radius - A * k * k;
      const dr = A * count * Math.sin(count * a) * k;      // ميل السطح حول الأسطوانة
      const cs = Math.cos(a), sn = Math.sin(a);
      let nx = r * cs + dr * sn, nz = r * sn - dr * cs;
      const l = Math.hypot(nx, nz) || 1;
      nx /= l; nz /= l;
      const ny = dA * k * k;                               // ميل نهاية الأخدود
      const m = Math.hypot(1, ny);
      pos.push(r * cs, y0 + t * h, r * sn);
      nor.push(nx / m, ny / m, nz / m);
      uv.push(i / cols, t * h);
    }
  });
  const row = cols + 1;
  for (let j = 0; j < stops.length - 1; j++) {
    for (let i = 0; i < cols; i++) {
      const a = j * row + i, b = a + 1, c = b + row, e = a + row;
      idx.push(a, e, b, b, e, c);
    }
  }
  return toGeometry(pos, nor, idx, uv);
}

/* --------------------------------------------------------------------------
   الملصق: "Yahia AI" على Canvas، بيستعمل نفس الصورة للشكل وللحفر
   -------------------------------------------------------------------------- */
function drawLabel() {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 576;
  const g = c.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = '#fff';
  g.fillStyle = '#fff';

  // إطار بزوايا مقصوصة، نفس لغة القنينة
  const frame = (m, cut, lw) => {
    const x0 = m, y0 = m, x1 = c.width - m, y1 = c.height - m;
    g.lineWidth = lw;
    g.beginPath();
    g.moveTo(x0 + cut, y0); g.lineTo(x1 - cut, y0); g.lineTo(x1, y0 + cut);
    g.lineTo(x1, y1 - cut); g.lineTo(x1 - cut, y1); g.lineTo(x0 + cut, y1);
    g.lineTo(x0, y1 - cut); g.lineTo(x0, y0 + cut); g.closePath();
    g.stroke();
  };
  frame(26, 52, 9);
  frame(50, 46, 3);

  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '600 168px Inter, "Helvetica Neue", Arial, sans-serif';
  if ('letterSpacing' in g) g.letterSpacing = '4px';
  g.fillText('Yahia AI', c.width / 2 + 2, c.height / 2 + 2);

  // خطين رفاع فوق وتحت الاسم
  g.fillRect(c.width / 2 - 70, 134, 140, 4);
  g.fillRect(c.width / 2 - 70, c.height - 138, 140, 4);
  return c;
}

/* --------------------------------------------------------------------------
   ضو شريطي متحرّك (زي السوفت بوكس بالاستوديو)
   بينحقن بالزجاج والذهب، وهو اللي بيعمل اللمعة اللي بتمشي عالقنينة
   -------------------------------------------------------------------------- */
const strip = {
  uStripPos: { value: new THREE.Vector3(0, 1.4, 4) },
  uStripDir: { value: new THREE.Vector3(0, 0, 1) },
  uStripColor: { value: new THREE.Color('#ffe9c4') },
  uStripPower: { value: 0 },
};

function withStrip(material, gain, width = 0.34, ceiling = 3.2, falloff = 0, calm = 0) {
  const uniforms = { uStripGain: { value: gain }, uStripWidth: { value: width }, uCeiling: { value: ceiling }, uFalloff: { value: falloff }, uCalm: { value: calm } };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, strip, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vStripPos;\nvarying float vFlat;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvStripPos = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;\nvFlat = smoothstep( 0.78, 0.96, max( abs( normal.x ), abs( normal.z ) ) );');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vStripPos;
        varying float vFlat;
        uniform vec3 uStripPos, uStripDir, uStripColor;
        uniform float uStripPower, uStripGain, uStripWidth, uCeiling, uFalloff, uCalm;`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        vec3 nW = inverseTransformDirection( normal, viewMatrix );
        vec3 vW = normalize( vStripPos - cameraPosition );
        vec3 rW = reflect( vW, nW );
        // الانعكاس أقوى فوق وبيخفّ لتحت (سوفت بوكس متدرّج)
        float soften = 1.0 - uFalloff * ( 1.0 - smoothstep( 0.55, 1.95, vStripPos.y ) );
        // شرايط الضو الجانبية بتبيّض الوجه الكبير كله مرة وحدة لما يقابلها. منهدّيها عليه ومندفّيها، والحواف بتضل تلمع
        float side = uCalm * vFlat * smoothstep( -0.35, 0.0, rW.z ) * ( 1.0 - smoothstep( 0.62, 0.9, rW.z ) );
        vec3 studio = soften * mix( vec3( 1.0 ), vec3( 0.16, 0.12, 0.07 ), side );
        reflectedLight.indirectSpecular *= studio;
        #ifdef USE_CLEARCOAT
          clearcoatSpecularIndirect *= studio;
        #endif
        {
          float dn = dot( rW, uStripDir );
          if ( dn > 0.02 ) {
            vec3 hit = vStripPos + rW * ( dot( uStripPos - vStripPos, uStripDir ) / dn ) - uStripPos;
            float across = abs( dot( hit, vec3( uStripDir.z, 0.0, - uStripDir.x ) ) );
            float along = abs( hit.y );
            float lit = ( 1.0 - smoothstep( 0.0, uStripWidth, across ) ) * ( 1.0 - smoothstep( 1.2, 3.4, along ) );
            float fr = min( 0.04 + 0.96 * pow( 1.0 - saturate( dot( nW, - vW ) ), 5.0 ), 0.16 );
            vec3 f0 = mix( vec3( fr ), diffuseColor.rgb, metalnessFactor );
            vec3 tint = mix( vec3( 1.00, 0.74, 0.42 ), vec3( 1.0 ), metalnessFactor );      // اللمعة ذهبية عالزجاج، والمعدن لونه منه وفيه
            reflectedLight.directSpecular += uStripColor * tint * f0 * ( lit * uStripPower * uStripGain * mix( 1.0, soften, 0.6 ) );
          }
        }`)
      // سقف للمعة: بيمنع بكسل واحد يصير نجمة كبيرة بعد البلوم
      .replace('#include <opaque_fragment>', 'outgoingLight = min( outgoingLight, vec3( uCeiling ) );\n#include <opaque_fragment>');
  };
  material.customProgramCacheKey = () => 'strip';
  return material;
}

/* --------------------------------------------------------------------------
   الخامات
   -------------------------------------------------------------------------- */
function makeGlass() {
  return withStrip(new THREE.MeshPhysicalMaterial({
    color: '#ffffff',
    metalness: 0,
    roughness: 0.05,
    transmission: 1,
    thickness: 1.2,
    ior: 1.5,
    clearcoat: 1,
    clearcoatRoughness: 0.04,
    attenuationColor: new THREE.Color('#E0A050'),   // كهرماني دافي
    attenuationDistance: 6.5,                       // كل ما قلّ الرقم، صار الزجاج أثقل لوناً
    envMapIntensity: 0.27,
  }), 19, 0.3, 3.2, 0.78, 1);
}

function makeGold(anisotropy) {
  const m = new THREE.MeshPhysicalMaterial({
    color: GOLD,
    metalness: 1,
    roughness: 0.25,
    envMapIntensity: 0.10,
  });
  // خطوط التفريش بتلف حوالين الغطا، فالانعكاس بيتمدد بالطول زي الذهب الحقيقي
  if (anisotropy) { m.anisotropy = 0.65; m.anisotropyRotation = Math.PI / 2; }
  return withStrip(m, 1.1, 0.5, 1.45);
}

/* العطر: الشعاع بيدخل السائل، بينكسر، وبيرتد جوّا الكتلة المشطوفة.
   كل ما طوّل الطريق غمق لونه. هيك بيبيّن السائل حقيقي وإله عمق. */
function makeLiquid() {
  const half = new THREE.Vector3(HALF_W - WALL, (LIQUID_TOP - LIQUID_BASE) / 2, HALF_D - WALL);
  const c = CHAMFER - WALL * OFFSET_K;
  return new THREE.ShaderMaterial({
    uniforms: {
      uHalf: { value: half },
      uCut: { value: (half.x + half.z - c) * Math.SQRT1_2 },
      uCentreY: { value: (LIQUID_TOP + LIQUID_BASE) / 2 },
      uEye: { value: new THREE.Vector3() },
      uSpin: { value: new THREE.Matrix3() },
      uGlow: { value: 1 },
      uKey: { value: 0 },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */`
      varying vec3 vP;
      varying vec3 vN;
      void main() {
        vP = position;
        vN = normal;
        gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vP;
      varying vec3 vN;
      uniform vec3 uHalf, uEye;
      uniform mat3 uSpin;
      uniform float uCut, uCentreY, uGlow, uKey, uTime;

      // استوديو وهمي حوالين القنينة: لوح دافي ورا، شريطين عالجوانب، وأرضية
      vec3 studio( vec3 p, vec3 d ) {
        vec3 c = vec3( 0.115, 0.072, 0.042 ) * uGlow;
        if ( d.z < -0.03 ) {
          vec2 h = p.xy + d.xy * ( ( -2.4 - p.z ) / d.z );
          h = ( h - vec2( uKey * 0.45, - 0.34 ) ) * vec2( 1.5, 1.12 );
          c += vec3( 0.98, 0.70, 0.46 ) * exp( - dot( h, h ) ) * uGlow;
        }
        float az = abs( atan( d.x, - d.z ) );
        float side = ( 1.0 - smoothstep( 0.02, 0.17, abs( az - 1.12 ) ) ) * ( 1.0 - smoothstep( 0.2, 0.75, abs( d.y ) ) );
        c += vec3( 2.6, 2.0, 1.4 ) * side * ( 0.6 + 0.4 * sign( d.x ) * uKey );
        c += vec3( 0.85, 0.52, 0.24 ) * smoothstep( 0.1, 0.95, - d.y ) * uGlow;
        return c;
      }

      float leave( vec3 p, vec3 r, out vec3 n ) {
        vec3 s = vec3( r.x < 0.0 ? -1.0 : 1.0, r.y < 0.0 ? -1.0 : 1.0, r.z < 0.0 ? -1.0 : 1.0 );
        vec3 t3 = ( s * uHalf - p ) / ( r + s * 1e-4 );
        float t = t3.x; n = vec3( - s.x, 0.0, 0.0 );
        if ( t3.y < t ) { t = t3.y; n = vec3( 0.0, - s.y, 0.0 ); }
        if ( t3.z < t ) { t = t3.z; n = vec3( 0.0, 0.0, - s.z ); }
        vec3 m1 = vec3( s.x, 0.0, s.z ) * 0.70710678;
        vec3 m2 = ( abs( r.x ) > abs( r.z ) ? vec3( s.x, 0.0, - s.z ) : vec3( - s.x, 0.0, s.z ) ) * 0.70710678;
        float a = ( uCut - dot( p, m1 ) ) / max( dot( r, m1 ), 1e-4 );
        float b = ( uCut - dot( p, m2 ) ) / max( dot( r, m2 ), 1e-4 );
        if ( a > 0.0 && a < t ) { t = a; n = - m1; }
        if ( b > 0.0 && b < t ) { t = b; n = - m2; }
        return max( t, 0.0 );
      }

      void main() {
        vec3 p = vP; p.y -= uCentreY;
        vec3 ray = normalize( vP - uEye );
        vec3 nrm = normalize( vN );
        vec3 r = refract( ray, nrm, 1.0 / 1.36 );
        vec3 sigma = vec3( 1.0, 2.65, 7.2 );          // العطر بيمتص الأزرق أكثر إشي
        vec3 T = vec3( 1.0 );
        vec3 col = vec3( 0.0 );
        float walked = 0.0;
        for ( int i = 0; i < 4; i ++ ) {
          vec3 n;
          float t = leave( p, r, n );
          T *= exp( - sigma * t / ( 1.0 + 1.35 * ( walked + t ) ) );
          walked += t;
          p += r * t;
          vec3 o = refract( r, n, 1.36 );
          float f = 1.0;
          if ( dot( o, o ) > 0.0 ) {
            f = 0.023 + 0.977 * pow( 1.0 - abs( dot( o, n ) ), 5.0 );
            col += T * ( 1.0 - f ) * studio( uSpin * p, uSpin * o );
          }
          T *= f;
          r = reflect( r, n );
        }
        col += T * vec3( 0.55, 0.34, 0.17 ) * uGlow;   // الضو اللي ضل محبوس جوّا، بيعبّي الأسود بكهرماني غامق
        // خط السطح (meniscus): حافة فاتحة رفيعة وين العطر بيلمس الزجاج
        float top = uHalf.y - ( vP.y - uCentreY );
        col += vec3( 0.95, 0.62, 0.26 ) * ( 1.0 - smoothstep( 0.006, 0.034, top ) ) * 0.55 * uGlow;
        col += vec3( 0.30, 0.15, 0.04 ) * ( 1.0 - smoothstep( 0.0, 0.16, top ) ) * 0.35 * uGlow;
        gl_FragColor = vec4( col, 1.0 );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/* انعكاسات الوجوه الخلفية للزجاج: خامة سودا بتضيف لمعتها بس (إضافة ضوئية).
   transparent لازم تضل false عشان تنرسم مع المعتم، وهيك الزجاج الأمامي بيكسرها. */
function makeInnerShine(side, power) {
  return withStrip(new THREE.MeshStandardMaterial({
    color: '#000000', metalness: 0, roughness: 0.08, side,
    blending: THREE.AdditiveBlending, transparent: false, depthWrite: false,
    envMapIntensity: power,
  }), 10, 0.3, 3.2, 0, 1);
}

/* --------------------------------------------------------------------------
   القنينة كاملة
   -------------------------------------------------------------------------- */
export function buildBottle({ detail = 1, anisotropy = true } = {}) {
  const bottle = new THREE.Group();
  const parts = {};
  const add = (name, geometry, material, order) => {
    const m = new THREE.Mesh(geometry, material);
    m.renderOrder = order;
    bottle.add(m);
    parts[name] = m;
    return m;
  };

  // جسم الزجاج
  const bodyGeo = blockGeometry({
    w: HALF_W, d: HALF_D, chamfer: CHAMFER, edge: 0.03,
    profile: [
      { x: -0.10, y: 0 }, { x: -0.045, y: 0, r: 0.035 },
      { x: 0, y: SHOULDER, r: 0.035 }, { x: -0.13, y: GLASS_TOP, r: 0.03 },
      { x: -0.20, y: GLASS_TOP },
    ],
  });
  add('back', bodyGeo, makeInnerShine(THREE.BackSide, 0.34), 1);

  // حجرة العطر: فراغ فوق السائل
  const inner = {
    w: HALF_W - WALL, d: HALF_D - WALL, chamfer: CHAMFER - WALL * OFFSET_K, edge: 0.03,
  };
  add('chamber', blockGeometry({
    ...inner,
    profile: [
      { x: -0.012, y: LIQUID_TOP }, { x: 0, y: LIQUID_TOP + 0.001, r: 0 },
      { x: 0, y: SHOULDER - 0.13, r: 0.05 }, { x: -0.12, y: GLASS_TOP - 0.16, r: 0.03 }, { x: -0.16, y: GLASS_TOP - 0.16 },
    ],
  }), makeInnerShine(THREE.DoubleSide, 0.17), 2);

  // السائل
  add('liquid', blockGeometry({
    ...inner,
    profile: [
      { x: -0.10, y: LIQUID_BASE }, { x: 0, y: LIQUID_BASE, r: 0.05 },
      { x: 0, y: LIQUID_TOP, r: 0.012 }, { x: -0.14, y: LIQUID_TOP - 0.008 },
    ],
  }), makeLiquid(), 3);

  // القاعدة السميكة: ضو العطر بينزل جوّا الزجاج
  add('base', blockGeometry({
    w: HALF_W - 0.03, d: HALF_D - 0.03, chamfer: CHAMFER - 0.03 * OFFSET_K, edge: 0.03,
    profile: [
      { x: -0.09, y: 0.03 }, { x: -0.04, y: 0.03, r: 0.02 }, { x: -0.03, y: LIQUID_BASE - 0.004 }, { x: -0.06, y: LIQUID_BASE - 0.003 },
    ],
  }), new THREE.ShaderMaterial({
    uniforms: { uGlow: { value: 1 }, uTop: { value: LIQUID_BASE } },
    vertexShader: 'varying float vY; varying vec3 vV; varying vec3 vNn; void main(){ vY = position.y; vec4 mv = modelViewMatrix * vec4( position, 1.0 ); vV = - mv.xyz; vNn = normalMatrix * normal; gl_Position = projectionMatrix * mv; }',
    fragmentShader: /* glsl */`
      varying float vY; varying vec3 vV; varying vec3 vNn;
      uniform float uGlow, uTop;
      void main() {
        float down = uTop - vY;
        float f = 1.0 - abs( dot( normalize( vV ), normalize( vNn ) ) );
        vec3 c = vec3( 0.44, 0.175, 0.034 ) * exp( - down * 21.0 );
        c += vec3( 0.34, 0.145, 0.034 ) * smoothstep( 0.222, 0.239, down );
        c += vec3( 0.10, 0.045, 0.012 ) * f * f;
        gl_FragColor = vec4( c * uGlow, 1.0 );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    blending: THREE.AdditiveBlending, transparent: false, depthWrite: false,
  }), 2);

  // أنبوب البخاخ: خيط رفيع جوّا العطر
  const tube = add('tube', new THREE.CylinderGeometry(0.02, 0.02, 1.62, 12, 1, true), new THREE.ShaderMaterial({
    uniforms: { uGlow: { value: 1 } },
    vertexShader: 'varying float vE; void main(){ vec3 n = normalize( normalMatrix * normal ); vE = abs( n.z ); gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: 'varying float vE; uniform float uGlow; void main(){ gl_FragColor = vec4( vec3( 0.42, 0.25, 0.10 ) * pow( 1.0 - vE, 2.0 ) * uGlow, 1.0 ); \n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n }',
    blending: THREE.AdditiveBlending, transparent: false, depthTest: false, depthWrite: false,
  }), 4);
  tube.position.set(0.015, 1.14, 0);
  tube.rotation.z = 0.018;

  // طوق ذهبي
  const gold = makeGold(anisotropy);
  const around = Math.round(96 * detail);
  add('collar', latheGeometry([
    { x: 0.05, y: GLASS_TOP - 0.02 }, { x: 0.375, y: GLASS_TOP - 0.02, r: 0.012 },
    { x: 0.375, y: GLASS_TOP + 0.05, r: 0.016 }, { x: 0.335, y: GLASS_TOP + 0.065, r: 0.008 },
    { x: 0.335, y: GLASS_TOP + 0.125, r: 0.008 }, { x: 0.36, y: GLASS_TOP + 0.135, r: 0.008 },
    { x: 0.36, y: CAP_BASE + 0.01 },
  ], around), gold, 5);

  // الغطا: حلقة سفلية ناعمة + أخاديد + حلقة علوية وسطح غاطس
  const R = 0.405;
  add('capBase', latheGeometry([
    { x: 0.05, y: CAP_BASE }, { x: R, y: CAP_BASE, r: 0.014 },
    { x: R, y: CAP_BASE + 0.075, r: 0.008 }, { x: R - 0.02, y: CAP_BASE + 0.083 },
  ], around), gold, 5);
  add('capBody', flutedGeometry({
    radius: R - 0.004, y0: CAP_BASE + 0.08, y1: CAP_TOP - 0.085,
    count: detail >= 1 ? 52 : 38, depth: detail >= 1 ? 0.019 : 0.024, perFlute: detail >= 1 ? 8 : 7,
  }), gold, 5);
  add('capTop', latheGeometry([
    { x: R - 0.02, y: CAP_TOP - 0.088 }, { x: R, y: CAP_TOP - 0.08, r: 0.008 },
    { x: R, y: CAP_TOP, r: 0.028 }, { x: R - 0.075, y: CAP_TOP, r: 0.006 },
    { x: R - 0.085, y: CAP_TOP - 0.014, r: 0.006 }, { x: 0, y: CAP_TOP - 0.014 },
  ], around), gold, 5);

  // الزجاج نفسه بينرسم بعد كل المعتم
  add('glass', bodyGeo, makeGlass(), 6);

  // الملصق المحفور: نسخة أمامية، ونسخة بتبيّن من ورا عبر الزجاج
  const tex = new THREE.CanvasTexture(drawLabel());
  tex.anisotropy = 8;
  const labelGeo = new THREE.PlaneGeometry(0.98, 0.98 * 576 / 1024);
  const engraved = {
    color: new THREE.Color('#F1DDB0'), metalness: 1, roughness: 0.28, alphaMap: tex, bumpMap: tex, bumpScale: 1.4,
    emissive: new THREE.Color('#F3DDA8'), emissiveIntensity: 0.62, envMapIntensity: 0.16,
  };
  const label = add('label', labelGeo, withStrip(new THREE.MeshStandardMaterial({
    ...engraved, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  }), 1.6, 0.5), 7);
  const slope = Math.atan(0.045 / SHOULDER);
  const labelY = 0.93;
  label.position.set(0, labelY, HALF_D - 0.045 * (1 - labelY / SHOULDER) + 0.003);
  label.rotation.x = slope;
  const ghost = add('labelBack', labelGeo, new THREE.MeshStandardMaterial({
    ...engraved, alphaTest: 0.5, alphaToCoverage: true, side: THREE.BackSide, emissiveIntensity: 0.05,
  }), 5);
  ghost.position.copy(label.position);
  ghost.rotation.copy(label.rotation);

  parts.labelTexture = tex;
  return { group: bottle, parts };
}

/* --------------------------------------------------------------------------
   البيئة: RoomEnvironment بعد ما نعتّم حيطانه ونزيد شرايط ضو الاستوديو
   -------------------------------------------------------------------------- */
export function buildEnvironment(renderer, { walls = 0.012, lamps = 0.22 } = {}) {
  const room = new RoomEnvironment();
  room.traverse((o) => {
    if (!o.isMesh) return;
    if (o.material.isMeshStandardMaterial) o.material.color.setRGB(walls * 1.15, walls, walls * 0.82);
    else { o.material.emissive.set('#ffe2b8'); o.material.emissiveIntensity *= lamps; }
  });
  // كل لوح ضو إله قلب ساطع وأطراف ناعمة، زي السوفت بوكس الحقيقي
  const fade = document.createElement('canvas');
  fade.width = fade.height = 64;
  const g2 = fade.getContext('2d');
  const px = g2.createImageData(64, 64);
  for (let i = 0; i < 4096; i++) {
    const u = Math.sin(((i % 64) + 0.5) / 64 * Math.PI), v = Math.sin((Math.floor(i / 64) + 0.5) / 64 * Math.PI);
    px.data[i * 4] = px.data[i * 4 + 1] = px.data[i * 4 + 2] = 255 * Math.pow(u, 0.55) * Math.pow(v, 0.7);
    px.data[i * 4 + 3] = 255;
  }
  g2.putImageData(px, 0, 0);
  const softEdge = new THREE.CanvasTexture(fade);

  const box = new THREE.BoxGeometry();
  const panel = (x, y, z, sx, sy, sz, r, g, b) => {
    const m = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), map: softEdge }));
    m.position.set(x, y + 3.5, z);
    m.scale.set(sx, sy, sz);
    room.add(m);
  };
  panel(-9, 2.0, 4.5, 0.1, 14, 1.5, 34, 26, 16);        // شريط شمال: دافي وقوي
  panel(9.5, 2.0, 3.4, 0.1, 14, 0.9, 27, 21, 13.5);     // شريط يمين: أرفع
  panel(-7.5, 3.0, -8, 0.9, 12, 0.1, 9, 12, 18);        // خلفي بارد شمال
  panel(8, 3.0, -7.5, 1.1, 12, 0.1, 14, 13.5, 13);      // خلفي يمين
  panel(0, 11, 4, 8, 0.1, 2.4, 9, 7.2, 4.8);            // سقف ناعم
  panel(-2.35, 3.2, 11.5, 1.5, 8.5, 0.1, 6.5, 5.4, 3.9);   // سوفت بوكس أمامي: هو الانعكاس اللي على وجه الزجاج

  const pmrem = new THREE.PMREMGenerator(renderer);
  const target = pmrem.fromScene(room, 0.02);
  pmrem.dispose();
  room.dispose();
  softEdge.dispose();
  return target;
}

/* --------------------------------------------------------------------------
   الخلفية: أسود الموقع + هالة دافية ورا القنينة + دفا المشهد الثالث
   -------------------------------------------------------------------------- */
function makeBackdrop() {
  const material = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: {
      uCentre: { value: new THREE.Vector2() },
      uAspect: { value: 1 },
      uReach: { value: 1 },
      uGlow: { value: 1 },
      uWarm: { value: 0 },
      uSeed: { value: 0 },
    },
    vertexShader: 'varying vec2 vNdc; void main(){ vNdc = position.xy; gl_Position = vec4( position.xy, 1.0, 1.0 ); }',
    fragmentShader: /* glsl */`
      varying vec2 vNdc;
      uniform vec2 uCentre;
      uniform float uAspect, uReach, uGlow, uWarm, uSeed;
      float hash( vec2 p ) { return fract( sin( dot( p, vec2( 12.9898, 78.233 ) ) + uSeed ) * 43758.5453 ); }
      void main() {
        vec2 p = ( vNdc - uCentre ) * vec2( uAspect, 1.0 ) / uReach;
        float r2 = dot( p * vec2( 1.0, 0.82 ), p * vec2( 1.0, 0.82 ) );
        vec3 col = vec3( 0.0072 );
        col += vec3( 0.0205, 0.0115, 0.0048 ) * exp( - r2 * 2.1 ) * uGlow;
        col += vec3( 0.0062, 0.0036, 0.0016 ) * exp( - sqrt( r2 ) * 1.5 ) * uGlow;
        // دفا بني ذهبي على كل الشاشة، أغمق عند الأطراف
        float v = 1.0 - 0.55 * smoothstep( 0.2, 1.7, length( vNdc * vec2( 0.9, 1.0 ) ) );
        col += vec3( 0.0265, 0.0162, 0.0072 ) * uWarm * v;
        // ديذر خفيف بيمنع خطوط التدرّج بالغامق
        col += ( hash( gl_FragCoord.xy ) - 0.5 ) * 0.0042;
        gl_FragColor = vec4( max( col, 0.0 ), 1.0 );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return mesh;
}

/* الأرضية: بقعة ضو دافية، ضو كهرماني طالع من العطر، وظل تلامس ناعم */
function makeFloor() {
  const material = new THREE.ShaderMaterial({
    blending: THREE.AdditiveBlending, transparent: false, depthWrite: false,
    uniforms: { uGlow: { value: 1 }, uLift: { value: 0 }, uTurn: { value: 0 } },
    vertexShader: 'varying vec2 vXZ; void main(){ vXZ = vec2( position.x, - position.y ); gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: /* glsl */`
      varying vec2 vXZ;
      uniform float uGlow, uLift, uTurn;
      void main() {
        float r = dot( vXZ * vec2( 0.62, 0.9 ), vXZ * vec2( 0.62, 0.9 ) );
        vec3 pool = vec3( 0.060, 0.035, 0.015 ) * exp( - r * 0.85 );
        vec2 q = ( vXZ - vec2( 0.12, 0.95 ) ) * vec2( 0.95, 1.05 );
        vec3 amber = vec3( 0.95, 0.44, 0.10 ) * exp( - dot( q, q ) * 2.3 ) * 0.16;
        // بصمة القنينة بتلف معها
        float cs = cos( uTurn ), sn = sin( uTurn );
        vec2 s = vec2( cs * vXZ.x - sn * vXZ.y, sn * vXZ.x + cs * vXZ.y ) / vec2( 0.80 + uLift * 1.6, 0.44 + uLift * 1.6 );
        float shade = 1.0 - ( 0.94 - uLift * 2.4 ) * ( 1.0 - smoothstep( 0.62, 1.55, length( s ) ) );
        gl_FragColor = vec4( ( pool + amber ) * shade * uGlow, 1.0 );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = -0.085;
  mesh.renderOrder = -5;
  return mesh;
}

/* --------------------------------------------------------------------------
   الغبار الذهبي: كل الحركة بالشيدر، المعالج ما بيلمس ولا حبّة
   uStream = بيجري من القنينة لجهة المحتوى، uOrbit = بيدور حواليها
   -------------------------------------------------------------------------- */
function makeDust(count) {
  let s = 7;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };   // عشوائي ثابت، نفس الشكل كل مرة
  const pos = new Float32Array(count * 3);
  const seed = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (rnd() * 2 - 1) * 5.2;
    pos[i * 3 + 1] = rnd() * 7 - 2;
    pos[i * 3 + 2] = rnd() * 7.4 - 4.2;
    for (let k = 0; k < 4; k++) seed[i * 4 + k] = rnd();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
  const material = new THREE.ShaderMaterial({
    blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
    uniforms: {
      uTime: { value: 0 }, uPx: { value: 1 }, uAlpha: { value: 1 },
      uStream: { value: 0 }, uFlow: { value: 0 }, uOrbit: { value: 0 },
      uFrom: { value: new THREE.Vector3(0, 1.6, 0) },
      uTo: { value: new THREE.Vector3(-3, 1, 0) },
      uStripX: { value: 0 },
      uWide: { value: 1 },
    },
    vertexShader: /* glsl */`
      attribute vec4 aSeed;
      uniform float uTime, uPx, uAlpha, uStream, uFlow, uOrbit, uStripX, uWide;
      uniform vec3 uFrom, uTo;
      varying float vA;
      varying float vSoft;
      void main() {
        // 1) سابح بالجو
        vec3 a = position;
        a.y = mod( position.y + 2.0 + uTime * ( 0.035 + aSeed.x * 0.05 ), 7.0 ) - 2.0;
        a.x += sin( uTime * ( 0.10 + aSeed.y * 0.12 ) + aSeed.z * 6.283 ) * 0.45;
        a.z += cos( uTime * ( 0.08 + aSeed.w * 0.10 ) + aSeed.x * 6.283 ) * 0.35;
        float edge = smoothstep( -2.0, -1.0, a.y ) * ( 1.0 - smoothstep( 3.8, 5.0, a.y ) );

        // 2) جاري من القنينة لجهة المحتوى
        float k = fract( aSeed.x + uTime * ( 0.030 + 0.030 * aSeed.y ) + uFlow * ( 0.55 + 0.5 * aSeed.z ) );
        vec3 mid = mix( uFrom, uTo, 0.42 ) + vec3( 0.0, 0.95, 0.9 );
        vec3 b = mix( mix( uFrom, mid, k ), mix( mid, uTo, k ), k );
        vec3 spread = ( aSeed.yzw - 0.5 ) * vec3( 1.6, 1.7, 1.6 ) * uWide;
        b += spread * mix( 0.45, 1.0, k );
        b.y += sin( k * 9.0 + aSeed.w * 6.283 + uTime * 0.6 ) * 0.10;
        float flowFade = smoothstep( 0.0, 0.12, k ) * ( 1.0 - smoothstep( 0.72, 1.0, k ) );

        // 3) بيدور حوالين القنينة
        float ang = aSeed.x * 6.283 + uTime * ( 0.10 + 0.16 * aSeed.y );
        float rad = mix( 1.15, 3.1, pow( aSeed.z, 0.8 ) );
        vec3 c = vec3( cos( ang ) * rad, mix( -0.1, 3.5, aSeed.w ) + sin( ang * 2.0 + aSeed.y * 6.283 ) * 0.14, sin( ang ) * rad );

        float s1 = smoothstep( aSeed.w * 0.55, aSeed.w * 0.55 + 0.45, uStream );
        float s2 = smoothstep( aSeed.y * 0.55, aSeed.y * 0.55 + 0.45, uOrbit );
        vec3 p = mix( mix( a, b, s1 ), c, s2 );
        float fade = mix( mix( edge, flowFade, s1 ), 1.0, s2 );

        vec4 mv = modelViewMatrix * vec4( p, 1.0 );
        gl_Position = projectionMatrix * mv;

        float big = step( 0.94, aSeed.z );                        // كم حبّة كبيرة خارج الفوكس
        float size = mix( 0.016 + 0.026 * aSeed.y, 0.12, big * ( 1.0 - 0.8 * s1 ) );
        gl_PointSize = clamp( uPx * size / max( - mv.z, 0.1 ), 1.0, 64.0 );
        vSoft = big;

        // بعضها بيلقط الضو: لمعة قصيرة، وأقوى لما الضو الشريطي يمرق من عندها
        float tw = pow( 0.5 + 0.5 * sin( uTime * ( 0.5 + aSeed.y * 1.3 ) + aSeed.w * 40.0 ), 10.0 );
        float near = exp( - pow( ( p.x - uStripX ) * 1.1, 2.0 ) );
        vA = uAlpha * fade * mix( 0.22 + 1.5 * tw * step( 0.45, aSeed.x ) + 0.35 * near + 0.6 * s1, 0.045, big );
      }`,
    fragmentShader: /* glsl */`
      varying float vA;
      varying float vSoft;
      void main() {
        float d = length( gl_PointCoord - 0.5 ) * 2.0;
        float soft = mix( exp( - d * d * 5.5 ), ( 1.0 - smoothstep( 0.25, 1.0, d ) ), vSoft );
        if ( d > 1.0 ) discard;
        gl_FragColor = vec4( vec3( 1.0, 0.74, 0.38 ) * vA * soft, 1.0 );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const points = new THREE.Points(g, material);
  points.frustumCulled = false;
  points.renderOrder = 20;
  return points;
}

/* --------------------------------------------------------------------------
   مستويات الجودة
   high   = كمبيوتر: بلوم، 300 حبّة، بيكسل لحد 2
   medium = موبايل: بدون بلوم، 150 حبّة، بيكسل لحد 1.5
   low    = جهاز ضعيف: بدون بلوم، 90 حبّة، بيكسل 1
   -------------------------------------------------------------------------- */
const TIERS = {
  high:   { dpr: 2,   pixels: 4.6e6, dust: 300, bloom: true,  refraction: 0.7 },
  medium: { dpr: 1.5, pixels: 2.4e6, dust: 150, bloom: false, refraction: 0.75 },
  low:    { dpr: 1,   pixels: 1.6e6, dust: 90,  bloom: false, refraction: 0.5 },
};

/* --------------------------------------------------------------------------
   المسرح: بيجمع كل إشي وبيرجع واجهة بسيطة لباقي الموقع
   -------------------------------------------------------------------------- */
/* نفَس قصير بين كل خطوة ثقيلة والثانية، عشان شاشة التحميل تضل تتحرك بسلاسة */
const breathe = () => new Promise((next) => { setTimeout(next); });

/* بنستنى كرت الشاشة يخلص اللي عنده بدون ما نحجز الصفحة. أول رسمة بتاخد وقت (بيجهّز الخامات)،
   وبهالطريقة الهيرو بيفتح بوقته حتى على جهاز بطيء، والقنينة بتلحقه */
function settled(gl) {
  return new Promise((done) => {
    const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (!fence) { done(); return; }
    const peek = () => {
      if (gl.clientWaitSync(fence, gl.SYNC_FLUSH_COMMANDS_BIT, 0) === gl.TIMEOUT_EXPIRED) { setTimeout(peek, 30); return; }
      gl.deleteSync(fence);
      done();
    };
    setTimeout(peek, 30);
  });
}

export async function createStage({ canvas, pose, tier = 'high' }) {
  // بنفتح WebGL بإيدنا: إذا الجهاز ما بيدعمه بنطلع بهدوء، والموقع بيعرض الصورة الثابتة مكانه
  const context = canvas.getContext('webgl2', {
    alpha: true, antialias: true, depth: true, stencil: false, powerPreference: 'high-performance',
  });
  if (!context) throw new Error('WebGL مش متوفر على هالجهاز');
  const renderer = new THREE.WebGLRenderer({ canvas, context, antialias: true, stencil: false });
  renderer.setClearColor(0x050505, 1);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 90);
  await breathe();
  let environment = buildEnvironment(renderer);
  await breathe();

  const phone = tier !== 'high';
  const { group: bottle, parts } = buildBottle({ detail: phone ? 0.75 : 1, anisotropy: tier !== 'low' });
  // كل خامة بتاخد البيئة لحالها، لأن الذهب والزجاج بدهم قوة انعكاس مختلفة تماماً
  const reflect = () => bottle.traverse((o) => {
    if (o.isMesh && o.material.isMeshStandardMaterial) { o.material.envMap = environment.texture; o.material.needsUpdate = true; }
  });
  reflect();
  const backdrop = makeBackdrop();
  const floor = makeFloor();
  const dust = makeDust(TIERS[phone ? 'medium' : 'high'].dust);
  scene.add(backdrop, floor, bottle, dust);

  // ضو رئيسي دافي بيتحرّك ببطء، ضو حافة بارد من ورا، وتعبئة ناعمة
  const key = new THREE.PointLight('#ffd49a', 2.6, 0, 2);
  const rim = new THREE.PointLight('#a9c2ff', 11, 0, 2);
  const fill = new THREE.HemisphereLight('#ffe8cc', '#1a0f06', 0.35);
  rim.position.set(2.6, 3.1, -3.4);
  scene.add(key, rim, fill);

  /* --- الحالة --- */
  const view = { w: 1, h: 1, stage: 1, dpr: 1 };
  const pointer = { x: 0, y: 0 };
  const look = { x: 0, y: 0 };
  const eye = new THREE.Vector3();
  const focus = new THREE.Vector3();
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const probe = new THREE.Vector3();
  let quality = tier;
  let composer = null;
  let bloom = null;
  let time = 0;
  let spin = 0;
  let last = 0;
  let raf = 0;
  let wanted = false;
  let meter = null;

  /* --- البلوم: بينزل من الشبكة بس للأجهزة القوية --- */
  async function buildComposer() {
    const [{ EffectComposer }, { RenderPass }, { UnrealBloomPass }, { OutputPass }] = await Promise.all([
      import('three/addons/postprocessing/EffectComposer.js'),
      import('three/addons/postprocessing/RenderPass.js'),
      import('three/addons/postprocessing/UnrealBloomPass.js'),
      import('three/addons/postprocessing/OutputPass.js'),
    ]);
    const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: view.dpr > 1.3 ? 2 : 4 });
    composer = new EffectComposer(renderer, target);
    composer.addPass(new RenderPass(scene, camera));
    bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.34, 0.62, 1.05);   // بس ألمع اللمعات
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
  }

  function applyQuality() {
    const q = TIERS[quality];
    view.dpr = Math.min(window.devicePixelRatio || 1, q.dpr, Math.sqrt(q.pixels / (view.w * view.h)));
    renderer.setPixelRatio(view.dpr);
    renderer.setSize(view.w, view.h, false);
    renderer.transmissionResolutionScale = q.refraction;
    dust.geometry.setDrawRange(0, q.dust);
    if (composer) {
      composer.setPixelRatio(view.dpr);
      composer.setSize(view.w, view.h);
    }
  }

  /* الكاميرا: pose.x و pose.y هم مكان القنينة عالشاشة، و pose.size حجمها من طول المشهد.
     الإزاحة بتصير بالعدسة (shift lens) فالقنينة ما بتتشوّه لما تروح عالجنب. */
  function placeCamera() {
    const half = Math.tan((FOV / 2) * RAD);
    const pxPerUnit = (pose.size * (1 - (pose.push || 0)) * view.stage) / BOTTLE_HEIGHT;
    const d = view.h / (2 * half * pxPerUnit);
    const yaw = (pose.yaw + look.x * 6) * RAD;
    const pitch = (pose.pitch - look.y * 3.5) * RAD;
    focus.set(0, pose.focus * BOTTLE_HEIGHT, 0);
    euler.set(-pitch, yaw, 0);
    camera.quaternion.setFromEuler(euler);
    camera.position.set(
      focus.x + Math.sin(yaw) * Math.cos(pitch) * d,
      focus.y + Math.sin(pitch) * d,
      focus.z + Math.cos(yaw) * Math.cos(pitch) * d);
    camera.near = Math.max(0.2, d - 5);
    camera.far = d + 14;
    const ny = 1 - (2 * pose.y * view.stage) / view.h;
    camera.aspect = view.w / view.h;
    camera.setViewOffset(view.w, view.h, -pose.x * view.w * 0.5, ny * view.h * 0.5, view.w, view.h);
    camera.updateMatrixWorld();
    return { d, ny, yaw };
  }

  function update(dt) {
    time += dt;
    const soft = 1 - Math.exp(-dt * 3);
    look.x += (pointer.x - look.x) * soft;
    look.y += (pointer.y - look.y) * soft;

    const { ny, yaw } = placeCamera();

    // حركة هادية: طلوع ونزول 2.5% ولفة بطيئة
    spin = pose.alpha > 0.002 ? spin + pose.spin * dt : 0;
    const lift = (Math.sin(time * 0.72) * 0.5 + 0.5) * 0.05 * BOTTLE_HEIGHT * pose.idle;
    bottle.position.y = lift * 0.5;
    bottle.rotation.set(
      pose.lean * RAD,
      (pose.rot + spin + Math.sin(time * 0.36) * pose.swing) * RAD,
      (pose.tilt + Math.sin(time * 0.5) * 0.5 * pose.idle) * RAD);
    bottle.updateMatrixWorld();

    // الضو الرئيسي بيمشي ببطء
    const ka = (pose.key + Math.sin(time * 0.21) * 14) * RAD;
    key.position.set(Math.sin(ka) * 4.2, 3.3, Math.cos(ka) * 4.2);

    // الضو الشريطي: بيدوّر على زاوية المراية لأقرب وجه، فاللمعة مضمونة
    let sweep = pose.sweep;
    let power = pose.sweepI;
    if (power < 0.02 && pose.idle > 0.9) {
      const c = (time % 7.5) / 3.4;
      if (c < 1) { sweep = -1.1 + 2.2 * (c * c * (3 - 2 * c)); power = 0.6 * Math.sin(c * Math.PI) * pose.idle; }
    }
    const rot = bottle.rotation.y / RAD;
    const face = rot - 45 * Math.round(rot / 45);
    const phi = 2 * face * RAD - yaw + sweep * 40 * RAD;
    strip.uStripPos.value.set(Math.sin(phi) * 4.2, focus.y, Math.cos(phi) * 4.2);
    strip.uStripDir.value.set(Math.sin(phi), 0, Math.cos(phi));
    strip.uStripPower.value = power;

    // السائل
    const lq = parts.liquid.material.uniforms;
    lq.uEye.value.copy(camera.position);
    bottle.worldToLocal(lq.uEye.value);
    lq.uSpin.value.setFromMatrix4(bottle.matrixWorld);
    lq.uKey.value = Math.max(-1, Math.min(1, power > 0.02 ? sweep : Math.sin(time * 0.21) * 0.5));
    lq.uGlow.value = pose.glow;
    parts.tube.material.uniforms.uGlow.value = pose.glow;
    parts.base.material.uniforms.uGlow.value = pose.glow;

    // الخلفية والأرضية
    const b = backdrop.material.uniforms;
    b.uCentre.value.set(pose.x, ny);
    b.uAspect.value = view.w / view.h;
    b.uReach.value = Math.min(1.5, pose.size * (view.stage / view.h) * 1.15) + 0.12;
    b.uGlow.value = pose.glow * pose.halo;
    b.uWarm.value = pose.warm;
    b.uSeed.value = (time * 7) % 10;
    const f = floor.material.uniforms;
    f.uLift.value = lift;
    f.uTurn.value = bottle.rotation.y;
    f.uGlow.value = pose.glow * pose.floor * THREE.MathUtils.smoothstep(camera.position.y, 0.0, 0.5);
    floor.visible = f.uGlow.value > 0.003;

    // الغبار
    const u = dust.material.uniforms;
    u.uTime.value = time;
    const wide = Math.min(2, Math.max(1, 0.62 / pose.size));             // لما القنينة تصغر، الغبار بيضل مبيّن
    u.uWide.value = wide;
    u.uPx.value = (view.h * view.dpr * wide) / (2 * Math.tan((FOV / 2) * RAD));
    u.uAlpha.value = pose.dust;
    u.uStream.value = pose.stream;
    u.uFlow.value = pose.flow;
    u.uOrbit.value = pose.orbit;
    u.uStripX.value = power > 0.02 ? strip.uStripPos.value.x : 99;
    if (pose.stream > 0) {
      // وجهة الجري: نقطة على الشاشة منحوّلها لنقطة بالمشهد
      probe.set(pose.toX, 1 - (2 * pose.toY * view.stage) / view.h, 0.5).unproject(camera).sub(camera.position).normalize();
      const t = -camera.position.z / (probe.z || -1);
      u.uTo.value.copy(camera.position).addScaledVector(probe, t);
      u.uFrom.value.set(0, bottle.position.y + 1.5, 0);
    }
  }

  function draw(dt) {
    update(dt);
    if (composer && TIERS[quality].bloom) composer.render(dt);
    else renderer.render(scene, camera);
  }

  /* --- حلقة الرسم: بتوقف لحالها لما القنينة تختفي أو التاب ينخفي --- */
  function loop(now) {
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    if (meter) meter.tick(now);
    last = now;
    draw(dt);
  }
  function sync() {
    const visible = pose.alpha > 0.002;
    canvas.style.opacity = visible ? pose.alpha.toFixed(3) : '0';
    canvas.style.visibility = visible ? 'visible' : 'hidden';
    const go = wanted && visible && !document.hidden;
    if (go && !raf) { last = performance.now(); raf = requestAnimationFrame(loop); }
    if (!go && raf) { cancelAnimationFrame(raf); raf = 0; }
  }
  document.addEventListener('visibilitychange', () => { if (meter) meter.reset(); sync(); });

  /* --- آيفون ممكن يسحب الـ WebGL من التاب لما ينحط بالخلفية --- */
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
  });
  canvas.addEventListener('webglcontextrestored', () => {
    environment = buildEnvironment(renderer);
    reflect();
    applyQuality();
    sync();
  });

  const stage = {
    renderer, scene, camera, bottle, parts, dust,

    resize(w, h, stageHeight) {
      if (view.w === w && view.h === h && view.stage === stageHeight) return;
      view.w = Math.max(1, w); view.h = Math.max(1, h); view.stage = Math.max(1, stageHeight);
      applyQuality();
      if (!raf && wanted) draw(0);
    },

    /* بيجهّز كل الشيدرات قبل ما نكشف المشهد، عشان ما في تقطيع بأول حركة */
    async compile() {
      if (TIERS[quality].bloom) { await buildComposer(); applyQuality(); }
      update(0);
      const warm = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
      renderer.setRenderTarget(warm);
      await renderer.compileAsync(scene, camera);
      renderer.setRenderTarget(null);
      if (!composer) await renderer.compileAsync(scene, camera);
      warm.dispose();
      draw(0);
      await settled(context);
    },

    start() { wanted = true; sync(); },
    stop() { wanted = false; sync(); },
    sync,
    still() { draw(0); },                          // فريم واحد ثابت (لتقليل الحركة)
    seek(t) { time = t; draw(0); },                // وقت محدد (لتصوير الملفات المؤقتة)
    point(x, y) { pointer.x = x; pointer.y = y; },
    get quality() { return quality; },

    async setQuality(q) {
      if (!TIERS[q] || q === quality) return;
      // بدون البلوم الرسم بيصير مباشر عالشاشة وإله شيدرات ثانية: بنجهّزها أول عشان ما تقطّع الحركة
      if (composer && TIERS[quality].bloom && !TIERS[q].bloom) await renderer.compileAsync(scene, camera);
      quality = q;
      applyQuality();
    },

    /* متوسط الفريمات بالثانية خلال مدة معيّنة */
    measure(ms = 2000) {
      return new Promise((resolve) => {
        let t0 = 0, n = 0;
        meter = {
          reset() { t0 = 0; n = 0; },
          tick(now) {
            if (!t0) { t0 = now; return; }
            n++;
            if (now - t0 >= ms) { meter = null; resolve((n * 1000) / (now - t0)); }
          },
        };
      });
    },
  };
  return stage;
}
