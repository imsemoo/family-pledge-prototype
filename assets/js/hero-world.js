/* The home hero: the world of families, held between the logo's two hands.
   Every light is drawn as a point: the land of the globe, one gold light for each country that has
   families, a thread from each to Palestine, and the two hands, sampled from the logo's own art.
   Plain WebGL, no library. Without WebGL the page shows the logo and still works. */
(() => {
  'use strict';
  const root = document.querySelector('[data-hero-world]');
  const store = document.getElementById('hero-world-data');
  if (!root || !store) return;

  const $ = (sel, el = root) => el.querySelector(sel);
  const data = JSON.parse(store.textContent);
  // the site sends its words in the page's language; a page translated in the browser (the static prototype) translates them here
  const say = (line) => (window.FPI18N?.t ? window.FPI18N.t(line) : line);
  const text = new Proxy(data.text, { get: (lines, key) => say(lines[key]) });   // read when shown: the dictionary may arrive after this script
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const small = matchMedia('(max-width: 860px)').matches;
  const canvas = $('.hl__canvas'), orb = $('.hl__orb');
  const fill = (line, value) => line.replace('{0}', value);

  const RAD = Math.PI / 180;
  const HANDS = 1.62;     // half the side of the logo's square, in globe radii
  const CAMERA = 6;       // how far the eye is from the globe's centre
  const STRIDE = 14;      // floats for each point
  const HOLD = 1100;      // how long the seal is pressed, ms

  const unit = (lat, lng) => { const c = Math.cos(lat * RAD); return [c * Math.sin(lng * RAD), Math.sin(lat * RAD), c * Math.cos(lng * RAD)]; };
  const angle = (a, b) => Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])));
  const heart = unit(data.heart.lat, data.heart.lng);

  /* the countries that have families, lit in the order the light reaches them from Palestine */
  const lit = data.lit.map((place) => ({ ...place, at: unit(place.lat, place.lng) })).sort((a, b) => angle(a.at, heart) - angle(b.at, heart));
  const LIT = lit.length + 1;   // the heart is the first light

  /* what the scene is doing; the picture is drawn from these numbers alone */
  const S = { stars: 0, form: 0, lit: 0, hands: 0, charge: 0, drop: 0, wave: -1, glow: 0, turn: 0, zoom: 1, aim: 0, burst: -1, ping: 0, pingAt: [0, 0, 1], hit: [0, 0, 1], to: { lat: 0, lng: 0 } };
  const drag = { on: false, x: 0, y: 0, vx: 0, vy: 0, lng: 0, lat: 0, rest: 0 };   // the visitor turning the globe by hand
  const pointer = { x: 0, y: 0, tx: 0, ty: 0, at: null };

  /* ---------- the words and the numbers ---------- */
  const counts = [...root.querySelectorAll('[data-hl-count]')].map((li) => ({ el: li.firstElementChild, key: li.dataset.hlCount, value: +li.firstElementChild.textContent.replace(/\D/g, '') || 0 }));
  const format = new Intl.NumberFormat('en-US');
  const showCounts = (share, extra = {}) => counts.forEach((c) => { c.el.textContent = format.format(Math.round(c.value * share) + (extra[c.key] || 0)); });

  /* ---------- small tweens ---------- */
  const ease = { out: (t) => 1 - Math.pow(1 - t, 3), inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2), in: (t) => t * t, line: (t) => t };
  let tweens = [];
  const tween = (key, to, ms, delay = 0, curve = ease.out, done) => {
    tweens = tweens.filter((t) => t.key !== key);
    if (reduced || !alive) { S[key] = to; done?.(); wake(); return; }   // no motion, or no scene to move: straight to the end
    tweens.push({ key, to, ms, curve, done, start: performance.now() + delay, from: null });
    wake();
  };
  const stepTweens = (now) => {
    const ended = [];
    tweens = tweens.filter((t) => {
      if (now < t.start) return true;
      if (t.from === null) t.from = S[t.key];
      const k = Math.min(1, (now - t.start) / t.ms);
      S[t.key] = t.from + (t.to - t.from) * t.curve(k);
      if (k === 1 && t.done) ended.push(t.done);
      return k < 1;
    });
    ended.forEach((done) => done());   // after the list is settled: what they start must not be lost with it
  };

  /* ---------- WebGL ---------- */
  const gl = (() => {
    try { return canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' }); } catch { return null; }
  })();

  const POINT_VS = `
    attribute vec3 aA; attribute vec3 aB; attribute vec3 aColor; attribute vec4 aMeta; attribute float aT;
    uniform mat3 uRot; uniform vec2 uCenter, uView, uPar; uniform vec3 uHit;
    uniform float uTime, uStars, uForm, uLit, uHands, uCharge, uDrop, uWave, uGlow, uBurst, uPing, uScale, uDpr; uniform vec3 uPingAt;
    varying vec3 vColor; varying float vAlpha;
    const vec3 GOLD = vec3(0.96, 0.72, 0.25);
    float outCubic(float t) { t = clamp(t, 0.0, 1.0); return 1.0 - pow(1.0 - t, 3.0); }
    void main() {
      float kind = aMeta.x, size = aMeta.y, seed = aMeta.z, order = aMeta.w;
      vec3 pos; vec3 color = aColor; float alpha = 0.0;
      if (kind < 0.5) {                       // the land of the globe
        vec3 home = uRot * aB;
        float f = outCubic(uForm * 1.7 - seed * 0.7);
        pos = mix(aA, home, f);
        pos += home * 0.012 * uCharge * sin(uTime * 34.0 + seed * 90.0);
        alpha = f * mix(0.07, 0.62, smoothstep(-0.35, 0.45, home.z)) * (0.65 + 0.35 * fract(seed * 7.13));
        float away = acos(clamp(dot(aB, uHit), -1.0, 1.0));
        float gap = (away - uWave) * 6.0;
        float wave = step(0.0, uWave) * exp(-gap * gap) * (1.0 - smoothstep(2.2, 3.3, uWave));
        float warm = uGlow * exp(-away * away * 9.0);
        color = mix(color, GOLD, clamp(wave + warm * 0.7, 0.0, 1.0));
        alpha += (wave * 0.8 + warm * 0.25) * smoothstep(-0.5, 0.2, home.z);
        size *= 1.0 + wave * 1.3;
      } else if (kind < 1.5 || kind > 4.5) {  // a country's light; kind 5 is the one that has just signed
        vec3 home = uRot * aB;
        float on = smoothstep(0.0, 0.3, uLit - order);
        float fresh = exp(-max(uLit - order, 0.0) * 3.0) * on;
        float lift = 1.012;
        if (kind > 4.5) { on = step(0.001, uDrop); lift += pow(1.0 - uDrop, 2.0) * 1.9; fresh = 1.0 - uDrop * 0.6; }
        pos = home * lift;
        alpha = on * (0.8 + 0.2 * sin(uTime * 2.0 + seed * 60.0)) * mix(0.1, 1.0, smoothstep(-0.2, 0.3, home.z));
        vec3 off = aB - uPingAt;
        size *= 1.0 + fresh * 1.6 + exp(-dot(off, off) * 300.0) * sin(3.1416 * uPing) * 1.2;   // a country answering in its turn
      } else if (kind < 2.5) {                // the two hands
        float f = outCubic(uHands * 1.5 - seed * 0.5);
        pos = mix(aA, aB, f);
        pos.xy *= 1.0 + 0.008 * sin(uTime * 0.8) - 0.03 * uCharge;
        pos.xy += 0.004 * vec2(sin(uTime * 0.7 + seed * 40.0), cos(uTime * 0.6 + seed * 31.0)) + uPar * 0.05;
        alpha = f * (0.86 + 0.14 * sin(uTime * 1.3 + seed * 50.0)) + f * uCharge * 0.3 + f * uGlow * 0.12;
      } else if (kind < 3.5) {                // far dust
        pos = aA; pos.xy += uPar * 0.16 * seed;
        alpha = uStars * (0.3 + 0.24 * sin(uTime * (0.5 + seed) + seed * 90.0));
      } else {                                // a thread to Palestine
        vec3 home = uRot * aB;
        pos = home;
        float drawn = step(aT, clamp((uLit - order) * 1.6, 0.0, 1.0));
        float lead = fract(uTime * 0.16 + seed) - aT;
        float comet = lead > 0.0 ? exp(-lead * 16.0) : exp(-lead * lead * 2500.0);
        float rush = uBurst - aT;   // after a seal, light runs down every thread at once
        float run = step(0.0, uBurst) * exp(-rush * rush * 70.0) * (1.0 - smoothstep(0.8, 1.2, uBurst));
        alpha = drawn * (0.13 + 0.75 * comet + 0.9 * run) * mix(0.12, 1.0, smoothstep(-0.3, 0.3, home.z));
        size *= 1.0 + comet * 0.9 + run * 1.2;
      }
      float near = CAMERA_DISTANCE / (CAMERA_DISTANCE - pos.z);
      gl_Position = vec4(uCenter + pos.xy * uScale * near * 2.0 / uView, 0.0, 1.0);
      gl_PointSize = max(1.0, size * uDpr * near * clamp(uScale / 140.0, 0.55, 1.4));
      vColor = color; vAlpha = alpha;
    }`.replace(/CAMERA_DISTANCE/g, CAMERA.toFixed(1));
  const POINT_FS = `
    precision mediump float; varying vec3 vColor; varying float vAlpha;
    void main() { float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d); gl_FragColor = vec4(vColor * vAlpha * a * a, 1.0); }`;
  const SKY_VS = 'attribute vec2 aP; void main() { gl_Position = vec4(aP, 0.0, 1.0); }';
  const SKY_FS = `
    #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
    #else
    precision mediump float;
    #endif
    uniform vec2 uC; uniform float uR, uForm, uCharge, uGlow, uTime, uTop;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    float noise(vec2 x) { vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
    float cloud(vec2 x) { return 0.55 * noise(x) + 0.3 * noise(x * 2.1 + 3.7) + 0.15 * noise(x * 4.3 - 1.3); }
    void main() {
      vec2 p = gl_FragCoord.xy - uC; float d = length(p) / uR;
      vec3 c = mix(vec3(0.052, 0.172, 0.220), vec3(0.024, 0.094, 0.125), smoothstep(0.0, 3.6, d * 1.9));
      // the sky around the world: two slow clouds in the logo's colours and a faint band of light, never brighter than the globe
      vec2 q = p / uR; float drift = uTime * 0.025;
      float soft = cloud(q * 0.8 + vec2(drift, -drift * 0.7));
      vec2 toTeal = q - vec2(-1.9, 1.35), toRose = q - vec2(1.85, -1.45);
      c += vec3(0.13, 0.42, 0.53) * 0.17 * exp(-dot(toTeal, toTeal) * 0.32) * (0.45 + soft) * uForm;
      c += vec3(0.69, 0.23, 0.38) * 0.12 * exp(-dot(toRose, toRose) * 0.38) * (0.35 + soft) * uForm;
      float band = q.y * 0.85 + q.x * 0.4 - 0.15;
      c += vec3(0.55, 0.7, 0.78) * 0.045 * exp(-band * band * 0.5) * smoothstep(0.25, 0.85, cloud(q * 1.6 - drift)) * uForm;
      c *= 1.0 - 0.45 * uForm * smoothstep(1.03, 0.97, d);                                    // the globe's own night
      float rim = (d - 1.0) * 9.0;
      c += vec3(0.25, 0.62, 0.72) * 0.11 * uForm * exp(-rim * rim);                           // its thin air
      c += vec3(0.96, 0.72, 0.25) * (0.04 + 0.14 * uCharge + 0.03 * uGlow) * uForm * exp(-d * d * 0.55);
      c = mix(vec3(0.024, 0.094, 0.125), c, smoothstep(0.0, uR * 0.45, uTop - gl_FragCoord.y));   // the top edge meets the header's night
      c += (hash(gl_FragCoord.xy) - 0.5) / 160.0;
      gl_FragColor = vec4(c, 1.0);
    }`;

  const program = (vs, fs) => {
    const make = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    const p = gl.createProgram();
    gl.attachShader(p, make(gl.VERTEX_SHADER, vs)); gl.attachShader(p, make(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {};
    for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const name = gl.getActiveUniform(p, i).name; u[name] = gl.getUniformLocation(p, name); }
    return { p, u };
  };

  /* ---------- the points ---------- */
  const rand = (() => { let s = 20261201; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); })();   // the same sky on every visit
  const points = [];
  const add = (a, b, color, kind, size, seed, order = 0, t = 0) => points.push(a[0], a[1], a[2], b[0], b[1], b[2], color[0], color[1], color[2], kind, size, seed, order, t);
  const GOLD = [0.96, 0.72, 0.25];

  const land = () => {
    const mask = Uint8Array.from(atob(window.HERO_WORLD_LAND || ''), (c) => c.charCodeAt(0));
    if (!mask.length) return;
    const tries = small ? 24000 : 46000, turn = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < tries; i++) {
      const y = 1 - (2 * (i + 0.5)) / tries, r = Math.sqrt(1 - y * y), x = r * Math.cos(i * turn), z = r * Math.sin(i * turn);
      const row = Math.min(179, Math.floor(90 - Math.asin(y) / RAD)), col = (Math.floor(Math.atan2(x, z) / RAD + 180) + 360) % 360, bit = row * 360 + col;
      if (!(mask[bit >> 3] & (1 << (bit & 7)))) continue;
      const far = 2.6 + rand() * 4, a = rand() * 6.283, b = Math.acos(2 * rand() - 1);
      const shade = 0.75 + rand() * 0.5;
      add([far * Math.sin(b) * Math.cos(a), far * Math.sin(b) * Math.sin(a), far * Math.cos(b) - 1], [x, y, z], [0.17 * shade, 0.52 * shade, 0.64 * shade], 0, small ? 2.4 : 2.1, rand());
    }
  };

  const lights = () => {
    add(heart, heart, [1, 0.86, 0.55], 1, 15, rand(), 0);
    add(heart, heart, [0.16, 0.115, 0.04], 1, 62, 0.37, 0);   // its halo
    lit.forEach((place, i) => {
      const size = Math.min(13, 5 + 2.2 * Math.log2(1 + place.families)), seed = rand();
      add(place.at, place.at, GOLD, 1, size, seed, i + 1);
      add(place.at, place.at, [0.12, 0.09, 0.03], 1, size * 3.4, seed, i + 1);
    });
  };

  const ARC = small ? 80 : 130;
  const arc = (from, order, seed, out) => {
    const span = angle(from, heart);
    if (span < 0.02) return false;
    const rise = 0.08 + 0.34 * (span / Math.PI), sin = Math.sin(span);
    for (let i = 0; i < ARC; i++) {
      const t = (i + 0.5) / ARC, a = Math.sin((1 - t) * span) / sin, b = Math.sin(t * span) / sin, lift = 1.012 + rise * Math.sin(Math.PI * t);
      const p = [(from[0] * a + heart[0] * b) * lift, (from[1] * a + heart[1] * b) * lift, (from[2] * a + heart[2] * b) * lift];
      out(p, [1, 0.8, 0.42], 4, 1.7, seed, order, t);
    }
    return true;
  };
  const threads = () => lit.forEach((place, i) => arc(place.at, i + 1, rand(), (p, ...rest) => add(p, p, ...rest)));

  const stars = () => {
    for (let i = 0, n = small ? 650 : 1500; i < n; i++) {
      const p = [(rand() - 0.5) * 22, (rand() - 0.5) * 16, -2 - rand() * 5];
      const bright = rand() < 0.05;   // a few nearer stars, warmer and larger
      add(p, p, bright ? [0.95, 0.88, 0.72] : [0.62, 0.78, 0.84], 3, bright ? 2.4 + rand() * 1.4 : 0.9 + rand() * 1.3, rand());
    }
  };

  /* the hands are read from the logo's own pictures, so their shape and colours are the logo's */
  const tint = (r, g, b) => [r * r * 1.5, g * g * 1.5, b * b * 1.5];   // light on a dark sky reads paler than paint: deepen it to keep the logo's hue
  const picture = (src) => new Promise((done) => { const img = new Image(); img.onload = () => done(img); img.onerror = () => done(null); img.src = src; });
  const hands = async () => {
    const pictures = await Promise.race([Promise.all(data.hands.map(picture)), new Promise((done) => setTimeout(() => done([]), 4000))]);
    const side = small ? 120 : 150;   // one light for each cell of this grid: even rows of dots, like the globe's own
    const pad = document.createElement('canvas'); pad.width = pad.height = side;
    const pen = pad.getContext('2d', { willReadFrequently: true });
    const c = Math.cos(-0.75), s = Math.sin(-0.75);
    pictures.filter(Boolean).forEach((img) => {
      pen.clearRect(0, 0, side, side); pen.drawImage(img, 0, 0, side, side);
      let px; try { px = pen.getImageData(0, 0, side, side).data; } catch { return; }
      for (let i = 0; i < side * side; i++) {
        if (px[i * 4 + 3] < 140) continue;
        const x = ((i % side + 0.5) / side - 0.5) * 2 * HANDS, y = (0.5 - (Math.floor(i / side) + 0.5) / side) * 2 * HANDS, wide = 1.7 + rand() * 0.5;
        // they turn in from outside, as the logo's hands do on the home page
        const from = [(x * c - y * s) * wide, (x * s + y * c) * wide, (rand() - 0.5) * 1.5], hue = tint(px[i * 4] / 255, px[i * 4 + 1] / 255, px[i * 4 + 2] / 255), seed = rand();
        add(from, [x, y, 0], hue, 2, small ? 3.7 : 3.3, seed);
        if (i % 3 === 0) add(from, [x, y, 0], hue.map((v) => v * 0.1), 2, small ? 12 : 16, seed);   // a soft glow around every third light
      }
    });
  };

  /* ---------- drawing ---------- */
  let sky, dots, buffer, quad, count = 0, spare = 0, view = { w: 1, h: 1, dpr: 1, cx: 0, cy: 0, scale: 100, ox: 0, oy: 0, os: 1 };
  const rot = new Float32Array(9);
  const idle = { lat: 20, lng: 31 }, eye = { lat: 0, lng: 0 };

  const turnTo = (time) => {
    const sway = reduced ? 0 : Math.sin(time * 0.1) * 20;
    // where the globe is asked to look: followed, not jumped to, once it has already turned away from its own drift
    if (reduced || S.turn < 0.02) { eye.lat = S.to.lat; eye.lng = S.to.lng; }
    else { let gap = S.to.lng - eye.lng; while (gap > 180) gap -= 360; while (gap < -180) gap += 360; eye.lng += gap * 0.09; eye.lat += (S.to.lat - eye.lat) * 0.09; }
    let lng = eye.lng; while (lng - idle.lng > 180) lng -= 360; while (lng - idle.lng < -180) lng += 360;
    // the entrance looks straight at Palestine (aim), then eases out to the wider view
    const homeLat = idle.lat + (data.heart.lat - idle.lat) * S.aim, homeLng = idle.lng + (data.heart.lng - idle.lng) * S.aim;
    const lat = Math.max(-60, Math.min(60, (homeLat + (eye.lat - homeLat) * S.turn) * 0.6 + pointer.y * 4 + drag.lat));
    const lon = homeLng + sway * (1 - S.turn) * (1 - S.aim) + (lng - idle.lng) * S.turn - pointer.x * 7 - drag.lng;
    const a = lat * RAD, b = -lon * RAD, sa = Math.sin(a), ca = Math.cos(a), sb = Math.sin(b), cb = Math.cos(b);
    rot.set([cb, sa * sb, -ca * sb, 0, ca, sa, sb, -sa * cb, ca * cb]);   // column by column
  };
  /* where a place on the globe falls on the page, inside the orb's own box */
  const place = (at, lift = 1.012) => {
    const x = (rot[0] * at[0] + rot[3] * at[1] + rot[6] * at[2]) * lift, y = (rot[1] * at[0] + rot[4] * at[1] + rot[7] * at[2]) * lift, z = (rot[2] * at[0] + rot[5] * at[1] + rot[8] * at[2]) * lift;
    const near = CAMERA / (CAMERA - z);
    return { x: view.os / 2 + x * view.scale * S.zoom * near, y: view.os / 2 - y * view.scale * S.zoom * near, z };
  };

  const measure = () => {
    const box = canvas.getBoundingClientRect(), o = orb.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, small ? 1.75 : 2);
    const w = Math.max(1, Math.round(box.width * dpr)), h = Math.max(1, Math.round(box.height * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    view = { w: box.width, h: box.height, dpr, cx: o.left - box.left + o.width / 2, cy: o.top - box.top + o.height / 2, scale: o.width / 2 / (HANDS * 1.03), os: o.width };
    gl.viewport(0, 0, w, h);
  };

  const draw = (time) => {
    turnTo(time);
    gl.disable(gl.BLEND);
    gl.useProgram(sky.p);
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    for (let i = 1; i < 5; i++) gl.disableVertexAttribArray(i);
    gl.uniform2f(sky.u.uC, view.cx * view.dpr, (view.h - view.cy) * view.dpr);
    gl.uniform1f(sky.u.uR, view.scale * S.zoom * view.dpr);
    gl.uniform1f(sky.u.uForm, S.form); gl.uniform1f(sky.u.uCharge, S.charge); gl.uniform1f(sky.u.uGlow, S.glow); gl.uniform1f(sky.u.uTime, time); gl.uniform1f(sky.u.uTop, canvas.height);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    if (!count) return;
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    gl.useProgram(dots.p);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    [[3, 0], [3, 3], [3, 6], [4, 9], [1, 13]].forEach(([size, at], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, size, gl.FLOAT, false, STRIDE * 4, at * 4); });
    const u = dots.u;
    gl.uniformMatrix3fv(u.uRot, false, rot);
    gl.uniform2f(u.uCenter, (view.cx / view.w) * 2 - 1, 1 - (view.cy / view.h) * 2);
    gl.uniform2f(u.uView, view.w, view.h);
    gl.uniform2f(u.uPar, pointer.x, -pointer.y);
    gl.uniform3fv(u.uHit, S.hit);
    gl.uniform1f(u.uTime, time); gl.uniform1f(u.uStars, S.stars); gl.uniform1f(u.uForm, S.form); gl.uniform1f(u.uLit, S.lit); gl.uniform1f(u.uHands, S.hands);
    gl.uniform1f(u.uCharge, S.charge); gl.uniform1f(u.uDrop, S.drop); gl.uniform1f(u.uWave, S.wave); gl.uniform1f(u.uGlow, S.glow);
    gl.uniform1f(u.uScale, view.scale * S.zoom); gl.uniform1f(u.uDpr, view.dpr);
    gl.uniform1f(u.uBurst, S.burst); gl.uniform1f(u.uPing, S.ping); gl.uniform3fv(u.uPingAt, S.pingAt);
    gl.drawArrays(gl.POINTS, 0, count);
  };

  /* ---------- the labels on the globe ---------- */
  const heartLabel = $('[data-heart]'), tip = $('[data-tip]');
  let called = null;   // the country whose turn it is to answer, named on the globe for a moment
  const labels = () => {
    const h = place(heart);
    const m = signed && S.drop >= 1 ? place(S.hit) : null;
    const crowded = m && m.z > 0.1 && Math.hypot(m.x - h.x, m.y - h.y) < 90;   // the family's own name comes first
    const shown = S.lit > 0.5 && h.z > 0.2 && S.zoom < 1.5 && !crowded;
    heartLabel.classList.toggle('is-on', shown);
    if (shown) heartLabel.style.transform = `translate(${h.x.toFixed(1)}px, ${h.y.toFixed(1)}px)`;

    let best = null;
    if (pointer.at && S.lit >= LIT - 0.01) {
      const box = orb.getBoundingClientRect(), mx = pointer.at.x - box.left, my = pointer.at.y - box.top;
      let reach = small ? 30 : 22;
      lit.forEach((country) => { const p = place(country.at); const d = Math.hypot(p.x - mx, p.y - my); if (p.z > 0.1 && d < reach) { reach = d; best = { country, p }; } });
    }
    const named = shown_ || called;   // a country picked from the list beside the globe comes before the one whose turn it is
    if (!best && named && !signed) { const p = place(named.at); if (p.z > 0.15) best = { country: named, p }; }
    mine?.classList.toggle('is-on', !!m && m.z > 0.1);
    if (mine && m && m.z > 0.1) mine.style.transform = `translate(${m.x.toFixed(1)}px, ${m.y.toFixed(1)}px)`;
    tip.classList.toggle('is-on', !!best);
    if (best) {
      const words = best.country.label ? `${say(best.country.name)} · ${best.country.label}` : say(best.country.name);
      if (tip.textContent !== words) tip.textContent = words;
      // beside the light, or on its other side when it would run off the page
      const room = Math.min(view.os, innerWidth - orb.getBoundingClientRect().left) - 8, wide = tip.offsetWidth + 15;
      const x = best.p.x + wide > room ? Math.max(-orb.getBoundingClientRect().left + 8, best.p.x - wide - 15) : best.p.x;
      tip.style.transform = `translate(${x.toFixed(1)}px, ${best.p.y.toFixed(1)}px)`;
    }
  };

  /* ---------- the loop: it rests when the hero is out of sight or the tab is hidden ---------- */
  let frame = 0, inView = true, alive = false;
  const wake = () => { if (alive && !frame && inView && !document.hidden) frame = requestAnimationFrame(tick); };
  const tick = (now) => {
    frame = 0;
    stepTweens(now);
    pointer.x += (pointer.tx - pointer.x) * 0.05; pointer.y += (pointer.ty - pointer.y) * 0.05;
    if (!drag.on) {   // the globe coasts after a push, then drifts back to its own turning
      drag.lng += drag.vx; drag.lat = Math.max(-45, Math.min(45, drag.lat + drag.vy)); drag.vx *= 0.94; drag.vy *= 0.9;
      if (now > drag.rest) { drag.lng *= 0.985; drag.lat *= 0.97; }
    }
    if (!reduced && !signed && !drag.on && !shown_ && now > nextCall && S.lit >= LIT) call(now);
    draw(now / 1000);
    labels();
    if (!reduced || tweens.length) wake();
  };

  /* every few seconds one country answers: its light swells and the globe names it, with its real count */
  let nextCall = 0;
  const call = (now) => {
    nextCall = now + 3400;
    const facing = lit.filter((country) => place(country.at).z > 0.35);
    if (!facing.length) return;
    called = facing[Math.floor(Math.random() * facing.length)];
    S.pingAt = called.at; S.ping = 0;
    tween('ping', 1, 2400, 0, ease.line, () => { S.ping = 0; called = null; });
  };

  /* a list of countries beside the globe (the participants page): pointing at a name turns the world to it, a click keeps it there */
  const board = root.closest('[data-wmap]');
  const kept = () => board?.dataset.kept || null;   // the list's own script (pages.js) records the name that was clicked
  let shown_ = null;
  const showCountry = (iso) => {
    const country = iso ? lit.find((c) => c.iso === iso) : null;
    if (country === shown_) return;
    shown_ = country; called = null;
    if (!country) { tween('turn', 0, 1200, 0, ease.inOut); return; }
    S.to = { lat: Math.max(-50, Math.min(58, country.lat)), lng: country.lng };
    Object.assign(drag, { lng: 0, lat: 0, vx: 0, vy: 0 });
    S.pingAt = country.at; S.ping = 0;
    tween('turn', 1, 900, 0, ease.inOut);
    tween('ping', 1, 1800, 200, ease.line, () => { S.ping = 0; });
  };
  board?.querySelectorAll('.wm__list [data-wm]').forEach((name) => {
    const iso = name.dataset.wm;
    name.addEventListener('mouseenter', () => showCountry(iso));
    name.addEventListener('focus', () => showCountry(iso));
    name.addEventListener('mouseleave', () => showCountry(kept()));
    name.addEventListener('blur', () => showCountry(kept()));
    name.addEventListener('click', () => showCountry(iso));
  });
  /* arriving from a sealed pledge ("#light-eg"): the globe turns to the family's country once it has gathered, and keeps it */
  const arriving = (location.hash.match(/^#light-([a-z]{2})$/) || [])[1];
  let met = false;
  const greet = () => {
    const name = arriving && board?.querySelector(`.wm__list [data-wm="${arriving}"]`);
    if (!name || met || kept()) return;   // once, and never over a country the visitor has already picked
    met = true;
    name.click();   // the list's own script marks and keeps it; ours turns the globe
  };

  /* a hand on the globe lets go of the country picked from the list, here and in the list */
  const letGo = () => {
    if (!shown_) return;
    shown_ = null;
    if (board) { delete board.dataset.kept; board.querySelectorAll('.wm__list .is-on, .wm__pin.is-on').forEach((el) => el.classList.remove('is-on')); }
  };

  /* ---------- the entrance ---------- */
  let opening = 0;
  const show = () => root.classList.add('is-on');
  const open = () => {
    clearTimeout(opening);
    if (signed) { Object.assign(S, { stars: 1, form: 1, hands: 1 }); show(); wake(); return; }   // sealed before the scene was ready: keep that light
    Object.assign(S, { stars: 0, form: 0, lit: 0, hands: 0, drop: 0, wave: -1, glow: 0, turn: 0, charge: 0, zoom: 1, aim: 0, burst: -1, ping: 0 });
    Object.assign(drag, { lng: 0, lat: 0, vx: 0, vy: 0 }); called = null; shown_ = null;
    tweens = [];
    root.classList.remove('is-on');
    if (reduced) { Object.assign(S, { stars: 1, form: 1, lit: LIT, hands: 1 }); show(); showCounts(1); wake(); greet(); return; }
    showCounts(0);
    // one light in the dark, close up: Palestine. Then the eye pulls back, the world gathers around it and answers.
    Object.assign(S, { zoom: 2.7, aim: 1 });
    tween('stars', 1, 1600);
    tween('lit', 0.45, 900, 150);
    tween('form', 1, 2800, 500, ease.inOut);
    tween('zoom', 1, 3600, 700, ease.inOut);
    tween('aim', 0, 3600, 700, ease.inOut, () => tween('lit', LIT, 2600, 0, ease.inOut, greet));
    tween('hands', 1, 2600, 3300, ease.line);
    nextCall = performance.now() + 9500;
    opening = setTimeout(show, 3000);
    const started = performance.now();
    const counting = () => { const k = Math.min(1, Math.max(0, (performance.now() - started - 4300) / 2600)); showCounts(ease.out(k)); if (k < 1 && !signed) requestAnimationFrame(counting); };
    requestAnimationFrame(counting);
  };

  /* ---------- signing ---------- */
  let signed = false;
  const mine = $('[data-mine]');
  // only the home page signs: elsewhere the world is there to be looked at
  if ($('.hl__sign')) {
    const form = $('.hl__sign'), nameInput = $('[data-hl-family]', form), countrySelect = $('[data-hl-country]', form), seal = $('.hl__seal', form), msg = $('.hl__msg', form);
    const done = $('.hl__done');
    let pressing = 0, pressed = 0, handHeld = false;

    /* ---------- the country picker: flags and a search in any language, laid over the plain select ---------- */
    // Folds what people do not type: case, Latin accents (Türkiye), Arabic vowel marks and letter variants.
    const fold = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f\u064b-\u065f\u0670\u0640]/g, '')
      .replace(/[\u0623\u0625\u0622\u0671]/g, '\u0627').replace(/\u0629/g, '\u0647').replace(/\u0649/g, '\u064a').replace(/\u0624/g, '\u0648').replace(/\u0626/g, '\u064a')
      .replace(/\u0131/g, 'i').replace(/\s+/g, ' ').trim();
    const pick = (() => {
      const box = countrySelect.closest('.hl-pick');
      const btn = box && $('.hl-pick__btn', box);
      if (!btn) return { focus: () => countrySelect.focus(), sync: () => {} };
      const pop = $('.hl-pick__pop', box), q = $('.hl-pick__q', box), list = $('.hl-pick__list', box), none = $('.hl-pick__none', box);
      const flagImg = $('.hl-pick__flag', box), val = $('.hl-pick__val', box), base = box.dataset.flags;
      const flag = (iso) => `${base}/${iso}.svg`;
      let open = false, active = 0, results = [];
      // read when opened: a page translated in the browser renames the options after this script runs
      const countries = () => [...countrySelect.options].filter((o) => o.value).map((o) => {
        const name = o.textContent.trim();
        return { iso: o.value, name, first: fold(name), key: fold(name + ' ' + (data.names?.[o.value] || '')) };
      });
      const find = () => {
        const all = countries(), term = fold(q.value);
        if (!term) return all;
        const rank = (c) => (c.first.startsWith(term) ? 0 : (' ' + c.first).includes(' ' + term) ? 1 : 2);
        return all.filter((c) => c.key.includes(term)).sort((a, b) => rank(a) - rank(b));
      };
      const paint = () => {
        results = find();
        active = Math.min(active, Math.max(0, results.length - 1));
        const chosen = countrySelect.value;
        list.replaceChildren(...results.map((c, i) => {
          const li = document.createElement('li');
          li.id = 'hl-country-' + c.iso; li.setAttribute('role', 'option');
          li.setAttribute('aria-selected', c.iso === chosen ? 'true' : 'false');
          li.className = i === active ? 'is-active' : '';
          const img = new Image(22, 22); img.src = flag(c.iso); img.alt = ''; img.loading = i < 12 ? 'eager' : 'lazy'; img.decoding = 'async'; img.className = 'hl-pick__flag';
          const name = document.createElement('span'); name.textContent = c.name;
          li.append(img, name);
          li.addEventListener('mousemove', () => { if (active !== i) { active = i; mark(); } });
          li.addEventListener('click', () => choose(c));
          return li;
        }));
        none.hidden = results.length > 0;
        mark();
      };
      const mark = () => {
        [...list.children].forEach((li, i) => li.classList.toggle('is-active', i === active));
        const li = list.children[active];
        if (li) { q.setAttribute('aria-activedescendant', li.id); li.scrollIntoView({ block: 'nearest' }); } else q.removeAttribute('aria-activedescendant');
      };
      // opens upwards when the hero has more room above the field than below it
      const place = () => {
        const b = btn.getBoundingClientRect(), hero = root.getBoundingClientRect();
        const below = Math.min(innerHeight, hero.bottom) - b.bottom, above = b.top - Math.max(0, hero.top);
        box.classList.toggle('is-up', below < 340 && above > below);
      };
      const show = (typed = '') => {
        if (open) return;
        open = true; place(); q.value = typed;
        const at = countries().findIndex((c) => c.iso === countrySelect.value);
        active = typed ? 0 : Math.max(0, at);
        pop.hidden = false; btn.setAttribute('aria-expanded', 'true');
        paint();
        requestAnimationFrame(() => { if (open) { q.focus({ preventScroll: true }); mark(); } });
      };
      const hide = (refocus) => {
        if (!open) return;
        open = false; pop.hidden = true; btn.setAttribute('aria-expanded', 'false');
        if (refocus) btn.focus({ preventScroll: true });
      };
      const sync = () => {
        const o = countrySelect.selectedOptions[0];
        const chosen = o && o.value;
        val.textContent = o ? o.textContent.trim() : '';
        val.classList.toggle('is-empty', !chosen);
        flagImg.hidden = !chosen;
        if (chosen) flagImg.src = flag(o.value);
        if (countrySelect.getAttribute('aria-invalid') === 'true') btn.setAttribute('aria-invalid', 'true'); else btn.removeAttribute('aria-invalid');
      };
      const choose = (c) => {
        if (!c) return;
        countrySelect.value = c.iso;
        countrySelect.dispatchEvent(new Event('input', { bubbles: true }));
        sync(); hide(true);
      };
      $('#hl-country-l', box)?.addEventListener('click', () => btn.focus());   // the field's name leads to it, as a label would
    btn.addEventListener('click', () => (open ? hide(true) : show()));
      btn.addEventListener('keydown', (e) => {
        if (e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); show(e.key); }
        else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); show(); }
      });
      q.addEventListener('input', () => { active = 0; list.scrollTop = 0; paint(); });
      q.addEventListener('keydown', (e) => {
        const n = results.length;
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (n) { active = (active + (e.key === 'ArrowDown' ? 1 : -1) + n) % n; mark(); } }
        else if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); choose(results[active]); }
        else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); hide(true); }
        else if (e.key === 'Tab') hide(false);
      });
      document.addEventListener('pointerdown', (e) => { if (open && !box.contains(e.target)) hide(false); });
      addEventListener('resize', () => open && place());
      countrySelect.addEventListener('input', sync);
      new MutationObserver(sync).observe(countrySelect, { attributes: true, attributeFilter: ['aria-invalid'] });
      // the select stays in the form for anything that reads it, out of sight and out of the tab order
      countrySelect.tabIndex = -1; countrySelect.setAttribute('aria-hidden', 'true');
      btn.hidden = false; box.classList.add('is-on');
      // the page's own dictionary may rename the placeholder after this runs: follow it
      new MutationObserver(() => { if (!countrySelect.value) sync(); }).observe(countrySelect, { childList: true, subtree: true, characterData: true });
      sync();
      return { focus: () => btn.focus(), sync };
    })();

    const ready = () => {
      const name = nameInput.value.trim();
      nameInput.removeAttribute('aria-invalid'); countrySelect.removeAttribute('aria-invalid'); msg.textContent = '';
      if (name.length < 2) { nameInput.setAttribute('aria-invalid', 'true'); msg.textContent = text.nameFirst; nameInput.focus(); return null; }
      if (!data.places[countrySelect.value]) { countrySelect.setAttribute('aria-invalid', 'true'); msg.textContent = text.countryFirst; pick.focus(); return null; }
      return { name, iso: countrySelect.value, country: countrySelect.selectedOptions[0].textContent.trim() };
    };

    const sign = ({ name, iso, country }) => {
      signed = true;
      // The name goes on in this tab's storage, as it does from the home page, so the pledge page can write it for the family.
      try { sessionStorage.setItem('fp-family-name', name); } catch { /* private mode: the family types it again */ }
      const [lat, lng] = data.places[iso], at = unit(lat, lng);
      const known = lit.some((place) => place.iso === iso);

      if (gl && count) {
        const fresh = [];
        const put = (a, b, color, kind, size, seed, order, t = 0) => fresh.push(a[0], a[1], a[2], b[0], b[1], b[2], color[0], color[1], color[2], kind, size, seed, order, t);
        put(at, at, [1, 0.9, 0.62], 5, 11, 0.5, LIT);
        if (!arc(at, LIT, 0.31, (p, ...rest) => put(p, p, ...rest))) for (let i = 0; i < ARC; i++) put(at, at, [0, 0, 0], 4, 0, 0, 9999, 2);
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferSubData(gl.ARRAY_BUFFER, spare * STRIDE * 4, new Float32Array(fresh));
      }
      S.hit = at; S.to = { lat: Math.max(-50, Math.min(58, lat)), lng };
      clearTimeout(opening);
      tweens = tweens.filter((t) => !['stars', 'form', 'lit', 'hands', 'zoom', 'aim', 'ping'].includes(t.key));   // signed before the entrance ended: finish it
      Object.assign(S, { stars: 1, form: 1, hands: 1, lit: LIT, drop: 0, wave: -1, zoom: 1, aim: 0, burst: -1, ping: 0 });
      Object.assign(drag, { lng: 0, lat: 0, vx: 0, vy: 0 }); called = null;
      mine.textContent = fill(text.family, name);
      tween('turn', 1, 1100, 0, ease.inOut);
      tween('drop', 1, 900, 550, ease.in, () => {
        tween('wave', 3.3, 2400, 0, ease.out);
        tween('lit', LIT + 1, 1700, 0, ease.out);
        S.glow = 1; tween('glow', 0.35, 2600, 300, ease.inOut);
        S.burst = 0; tween('burst', 1.25, 2200, 500, ease.line);
        showCounts(1, { families: 1, signatures: 1, countries: known ? 0 : 1 });
      });
      tween('charge', 0, 900, 0, ease.out);

      $('[data-done-name]', done).textContent = fill(text.family, name);
      $('[data-done-text]', done).textContent = fill(text.joined, country);
      root.classList.add('is-signed'); show();
      done.hidden = false;
      $('[data-done-name]', done).focus({ preventScroll: true });
      watchIt();
    };

    /* on a phone the globe is above the form: go up to see the light land, then come back to what follows */
    const watchIt = () => {
      const box = orb.getBoundingClientRect();
      if (reduced || !gl || (box.top >= -box.height * 0.3 && box.bottom <= innerHeight + box.height * 0.3)) return;
      let moved = false;
      const own = () => { moved = true; };
      ['wheel', 'touchmove', 'keydown'].forEach((type) => addEventListener(type, own, { once: true, passive: true }));
      scrollTo({ top: scrollY + box.top - 12, behavior: 'smooth' });
      setTimeout(() => { if (!moved && signed) scrollTo({ top: scrollY + done.getBoundingClientRect().bottom - innerHeight + 24, behavior: 'smooth' }); }, 3600);
    };

    const again = () => {
      signed = false; done.hidden = true; root.classList.remove('is-signed');
      tweens = tweens.filter((t) => !['lit', 'wave', 'drop', 'burst'].includes(t.key)); S.burst = -1; nextCall = performance.now() + 4000;
      S.drop = 0; S.wave = -1; S.lit = LIT; S.charge = 0; seal.style.setProperty('--p', 0);
      tween('turn', 0, 1400, 0, ease.inOut); tween('glow', 0, 800);
      showCounts(1);
      nameInput.focus({ preventScroll: true });
      pick.sync();
    };

    /* pressing the seal: held with a finger or a mouse; from the keyboard one press fills it by itself */
    const release = (finished) => {
      cancelAnimationFrame(pressing); pressing = 0;
      seal.classList.remove('is-held');
      if (!finished) { seal.style.setProperty('--p', 0); tween('charge', 0, 500); }
    };
    const press = (byHand) => {
      if (signed || pressing) return;
      const who = ready();
      if (!who) return;
      if (reduced) { sign(who); return; }
      pressed = performance.now(); handHeld = byHand;
      seal.classList.add('is-held');
      tweens = tweens.filter((t) => t.key !== 'charge');
      const fillUp = (now) => {
        const p = Math.min(1, (now - pressed) / HOLD);
        seal.style.setProperty('--p', p.toFixed(3)); S.charge = ease.out(p); wake();
        if (p < 1) { pressing = requestAnimationFrame(fillUp); return; }
        release(true); sign(who);
      };
      pressing = requestAnimationFrame(fillUp);
      if (byHand) msg.textContent = '';
    };
    seal.addEventListener('pointerdown', (e) => { if (e.button) return; e.preventDefault(); seal.focus({ preventScroll: true }); press(true); });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach((type) => seal.addEventListener(type, () => { if (pressing && handHeld) { release(false); if (!signed) msg.textContent = text.hold; } }));
    seal.addEventListener('click', (e) => { if (e.detail === 0) press(false); });   // the keyboard, or a screen reader
    seal.addEventListener('contextmenu', (e) => e.preventDefault());
    form.addEventListener('submit', (e) => { e.preventDefault(); press(false); });
    [nameInput, countrySelect].forEach((field) => field.addEventListener('input', () => { field.removeAttribute('aria-invalid'); msg.textContent = ''; }));
    $('[data-again]', done).addEventListener('click', again);
  }

  /* ---------- start ---------- */
  const still = () => { root.classList.add('no-gl'); root.classList.remove('is-ready'); show(); alive = false; tweens = []; cancelAnimationFrame(frame); frame = 0; };
  /* no scene to turn: the flat map and the list still show the family's country */
  const flat = () => { still(); if (arriving && board) { board.scrollIntoView({ block: 'center' }); greet(); } };
  if (!gl) { flat(); return; }

  root.classList.add('is-ready');
  const failsafe = setTimeout(show, 6000);   // the words never wait on the scene for long

  (async () => {
    try {
      sky = program(SKY_VS, SKY_FS);
      gl.bindAttribLocation(sky.p, 0, 'aP'); gl.linkProgram(sky.p);
      dots = program(POINT_VS, POINT_FS);
      ['aA', 'aB', 'aColor', 'aMeta', 'aT'].forEach((name, i) => gl.bindAttribLocation(dots.p, i, name));
      gl.linkProgram(dots.p);
      [sky, dots].forEach((prog) => { for (const name in prog.u) prog.u[name] = gl.getUniformLocation(prog.p, name); });
      quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      measure(); alive = true; wake();   // the sky first; the points follow
      if (arriving && board) root.scrollIntoView({ block: 'center' });   // the scene only plays in view: bring the visitor to it

      stars(); land(); threads(); lights();
      await hands();
      spare = points.length / STRIDE;
      for (let i = 0; i <= ARC; i++) add([0, 0, 0], [0, 0, 1], [0, 0, 0], 4, 0, 0, 9999, 2);   // room for the family that signs here
      buffer = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points), gl.DYNAMIC_DRAW);
      count = points.length / STRIDE; points.length = 0;
      clearTimeout(failsafe);
      const cover = document.querySelector('.loader');
      const lifted = () => !cover || !cover.isConnected || cover.classList.contains('done') || getComputedStyle(cover).display === 'none';
      if (lifted()) open();
      else {   // a first visit: the site's opening cover lifts, then the scene begins
        const watch = new MutationObserver(() => { if (lifted()) { watch.disconnect(); clearTimeout(late); open(); } });
        const late = setTimeout(() => { watch.disconnect(); open(); }, 5000);
        watch.observe(cover, { attributes: true, attributeFilter: ['class'] });
      }
    } catch (error) {
      console.warn('The hero scene could not start.', error);
      flat();
    }
  })();

  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); still(); });
  new ResizeObserver(() => { if (alive) { measure(); wake(); } }).observe(root);
  new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; wake(); }, { rootMargin: '25%' }).observe(orb);   // the scene rests once the globe is scrolled away
  document.addEventListener('visibilitychange', wake);
  root.addEventListener('pointermove', (e) => {
    pointer.at = { x: e.clientX, y: e.clientY };
    if (e.pointerType === 'mouse' && !reduced) { pointer.tx = (e.clientX / innerWidth) * 2 - 1; pointer.ty = (e.clientY / innerHeight) * 2 - 1; }
    wake();
  });
  root.addEventListener('pointerdown', (e) => { pointer.at = { x: e.clientX, y: e.clientY }; wake(); });

  /* turning the globe by hand: a drag across it, with a little coasting after */
  orb.addEventListener('pointerdown', (e) => {
    if (e.button || reduced || !alive || S.aim > 0.05) return;
    letGo();
    Object.assign(drag, { on: true, x: e.clientX, y: e.clientY, vx: 0, vy: 0 });
    try { orb.setPointerCapture(e.pointerId); } catch { /* the pointer is gone already */ }
    orb.classList.add('is-turning');
  });
  orb.addEventListener('pointermove', (e) => {
    if (!drag.on) return;
    const k = 60 / (view.scale || 100);   // degrees for each pixel: the surface follows the finger
    drag.vx = (e.clientX - drag.x) * k; drag.vy = (e.clientY - drag.y) * k * 0.7;
    drag.lng += drag.vx; drag.lat = Math.max(-45, Math.min(45, drag.lat + drag.vy));
    drag.x = e.clientX; drag.y = e.clientY;
  });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((type) => orb.addEventListener(type, () => {
    if (!drag.on) return;
    drag.on = false; drag.rest = performance.now() + 2600; orb.classList.remove('is-turning');
    if (!signed && !shown_ && S.turn > 0) tween('turn', 0, 1600, 2600, ease.inOut);   // then back to its own drift
  }));
  root.addEventListener('pointerleave', () => { pointer.at = null; pointer.tx = pointer.ty = 0; wake(); });
})();
