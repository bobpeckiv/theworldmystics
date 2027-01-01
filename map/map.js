/* The map at /map/ and the 360° viewer. Places come from content/_places.yml through build.py, which writes places.js. */
{
const $ = id => document.getElementById(id);
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; };
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* ---------- map: Mercator, 10 units per degree of longitude, same as land.js ---------- */
const map = $('map'), land = $('land');
const mx = lon => (lon + 180) * 10;
const my = lat => 1800 - Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)) * 1800 / Math.PI;
land.innerHTML = `<path class="l" d="${LAND}"/>`;
const view = { x: mx(20), y: my(28), s: 1 };   // centre in map units, s = pixels per unit

let lead = -1, hot = -1, tapOpen = true;   // hot: the place being pointed at; its picture shows even where there's no room for all
const marks = PLACES.map((p, i) => {
  const m = el('div', '', 'mark'), b = el('button'), im = el('img');
  im.src = `scenes/${p.id}-mark.jpg`; im.alt = ''; im.draggable = false; b.append(im, el('span', p.place));
  const warm = () => { if (hot !== i) { hot = i; drawMap(); } };
  m.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') warm(); });
  m.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && hot === i) { hot = -1; drawMap(); } });
  m.addEventListener('pointerdown', e => tapOpen = e.pointerType === 'mouse' || !m.classList.contains('dot'));
  b.addEventListener('focus', warm);
  m.onclick = () => {
    if (moved) return;
    if (tapOpen) return location.hash = p.id;
    tapOpen = true; hot = lead = i;      // a tap on a bare dot moves closer, so its neighbors spread out
    view.x = mx(p.lon); view.y = my(p.lat); view.s = Math.max(view.s * 2.4, 1); drawMap();
  };
  m.append(el('i'), b); $('marks').append(m);
  return m;
});
const least = () => Math.max(map.clientWidth / 3600, map.clientHeight / 1900);
function drawMap() {
  const w = map.clientWidth, h = map.clientHeight;
  if (!w) return;
  view.s = clamp(view.s, least(), 24);
  const hw = w / 2 / view.s, hh = h / 2 / view.s;
  view.x = clamp(view.x, hw, 3600 - hw); view.y = clamp(view.y, 420 + hh, 2540 - hh);
  land.setAttribute('viewBox', `${view.x - hw} ${view.y - hh} ${2 * hw} ${2 * hh}`);
  const at = PLACES.map(p => [w / 2 + (mx(p.lon) - view.x) * view.s, h / 2 + (my(p.lat) - view.y) * view.s]);
  // A picture shows where it covers no other dot and no other picture. The rest wait as dots until you point at them or zoom in.
  const d = w < 600 ? 54 : 76, W = w < 600 ? 50 : 62, H = 24 + d + 42, put = [];
  const room = (i, up) => {
    const [x, y] = at[i], b = [x - W, up ? y - H : y + 8, x + W, up ? y - 8 : y + H];
    const hit = at.some(([a, c], j) => j !== i && a > b[0] && a < b[2] && c > b[1] - 6 && c < b[3] + 6) || put.some(q => q[0] < b[2] && q[2] > b[0] && q[1] < b[3] && q[3] > b[1]);
    if (!hit) put.push(b);
    return !hit;
  };
  PLACES.map((p, i) => i).sort((a, b) => (b === lead) - (a === lead)).forEach(i => {
    const p = PLACES[i], m = marks[i], first = room(i, p.up), other = !first && room(i, !p.up), fits = first || other;
    let up = other ? !p.up : p.up;
    if (!fits) up = at[i][1] > H + 10;      // where it opens when pointed at
    m.classList.toggle('dot', !fits && hot !== i); m.classList.toggle('hot', hot === i);
    m.classList.toggle('up', up); m.classList.toggle('down', !up);
    m.style.transform = `translate(${at[i][0]}px,${at[i][1]}px)`;
  });
}
function fitMap() {
  const w = map.clientWidth, h = map.clientHeight;
  if (w < 700) { view.s = .62; view.x = mx(38); view.y = my(34); }
  else { view.s = w / (mx(152) - mx(-122)); view.x = (mx(152) + mx(-122)) / 2; view.y = my(30); }
  drawMap();
}
function zoomMap(f, cx = map.clientWidth / 2, cy = map.clientHeight / 2) {
  const dx = cx - map.clientWidth / 2, dy = cy - map.clientHeight / 2, old = view.s;
  view.s = clamp(old * f, least(), 24);
  view.x += dx / old - dx / view.s; view.y += dy / old - dy / view.s;
  drawMap();
}
$('zin').onclick = () => {      // closer, and toward the nearest place, so it never ends in empty ocean
  const far = p => Math.hypot(mx(p.lon) - view.x, my(p.lat) - view.y), p = PLACES.reduce((a, b) => far(b) < far(a) ? b : a);
  view.x += (mx(p.lon) - view.x) * .6; view.y += (my(p.lat) - view.y) * .6; zoomMap(1.7);
}; $('zout').onclick = () => zoomMap(1 / 1.7);

/* One finger or the mouse drags, two fingers pinch. Used by the map and by the scene. */
let moved = false;
function gestures(node, onDrag, onZoom) {
  const pts = new Map(); let travel = 0;
  node.addEventListener('pointerdown', e => { if (e.button) return; if (!pts.size) { travel = 0; moved = false; } pts.set(e.pointerId, [e.clientX, e.clientY]); });
  addEventListener('pointermove', e => {
    const was = pts.get(e.pointerId); if (!was) return;
    const now = [e.clientX, e.clientY];
    if (pts.size === 1) {
      travel += Math.hypot(now[0] - was[0], now[1] - was[1]);
      if (travel > 5) { moved = true; node.classList.add('drag'); }
      onDrag(now[0] - was[0], now[1] - was[1]);
    } else {
      const other = [...pts].find(([id]) => id !== e.pointerId)[1];
      const a = Math.hypot(was[0] - other[0], was[1] - other[1]), b = Math.hypot(now[0] - other[0], now[1] - other[1]);
      moved = true; if (a > 10) onZoom(b / a, (now[0] + other[0]) / 2, (now[1] + other[1]) / 2);
    }
    pts.set(e.pointerId, now);
  });
  const end = e => { if (pts.delete(e.pointerId) && !pts.size) { node.classList.remove('drag'); setTimeout(() => moved = false); } };
  addEventListener('pointerup', end); addEventListener('pointercancel', end);
}
gestures(map, (dx, dy) => { view.x -= dx / view.s; view.y -= dy / view.s; drawMap(); },
  (f, x, y) => { const r = map.getBoundingClientRect(); zoomMap(f, x - r.left, y - r.top); });
map.addEventListener('wheel', e => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); const r = map.getBoundingClientRect(); zoomMap(Math.exp(-e.deltaY / 200), e.clientX - r.left, e.clientY - r.top); }, { passive: false });

/* ---------- scene: one rectangle, every pixel looks up its direction in the picture ---------- */
const cv = $('view'), gl = cv.getContext('webgl2', { antialias: false });
const cam = { yaw: 0, pitch: 0, fov: 70 };
let here = null, pinEls = [], tex = null, drift = false, dirty = false, last = 0, U = {};
if (gl) {
  const prog = gl.createProgram();
  const add = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(prog, s); };
  add(gl.VERTEX_SHADER, `#version 300 es
  out vec2 p; void main(){ p = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1.; gl_Position = vec4(p, 0, 1); }`);
  add(gl.FRAGMENT_SHADER, `#version 300 es
  precision highp float; in vec2 p; out vec4 c; uniform sampler2D t; uniform vec2 f, r;
  void main(){
    vec3 d = normalize(vec3(p * f, -1.));
    float a = cos(r.y), b = sin(r.y); d = vec3(d.x, a * d.y - b * d.z, b * d.y + a * d.z);
    float lon = atan(d.x, -d.z) + r.x;
    c = texture(t, vec2(lon / 6.2831853 + .5, .5 - asin(clamp(d.y, -1., 1.)) / 3.14159265));
  }`);
  gl.linkProgram(prog); gl.useProgram(prog);
  for (const n of ['f', 'r']) U[n] = gl.getUniformLocation(prog, n);
}
const rad = d => d * Math.PI / 180;
function lens() { const t = Math.tan(rad(cam.fov) / 2); return [t * cv.clientWidth / cv.clientHeight, t]; }
function draw() {
  const [fx, fy] = lens(), w = cv.clientWidth, h = cv.clientHeight, dpr = Math.min(devicePixelRatio || 1, 2);
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  if (gl && tex) {
    gl.viewport(0, 0, cv.width, cv.height);
    gl.uniform2f(U.f, fx, fy); gl.uniform2f(U.r, cam.yaw, cam.pitch);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  here.pins.forEach((p, i) => {
    const lon = (p.x - .5) * 2 * Math.PI - cam.yaw, lat = (.5 - p.y) * Math.PI;
    const X = Math.cos(lat) * Math.sin(lon), Y = Math.sin(lat), Z = -Math.cos(lat) * Math.cos(lon);
    const a = Math.cos(cam.pitch), b = Math.sin(cam.pitch), y = a * Y + b * Z, z = -b * Y + a * Z;
    const sx = (X / -z / fx + 1) * w / 2, sy = (1 - y / -z / fy) * h / 2;
    const on = tex && z < -.05 && sx > -20 && sx < w + 20 && sy > -20 && sy < h + 20;
    pinEls[i].hidden = !on;
    if (!on) return;
    const wide = pinEls[i].offsetWidth, flip = sx - 16 + wide > w && sx + 16 > wide;   // keep the label on screen
    pinEls[i].classList.toggle('flip', flip);
    pinEls[i].style.transform = `translate(${flip ? sx + 16 - wide : sx - 16}px,${sy - 22}px)`;
  });
}
function tick(t) {
  if (!here) return;
  if (drift && tex && $('panel').hidden) { cam.yaw += Math.min(t - last, 50) * .000012; dirty = true; }
  last = t;
  if (dirty) { dirty = false; draw(); }
  requestAnimationFrame(tick);
}
$('pins').addEventListener('pointerover', () => drift = false);
function look(dyaw, dpitch) { drift = false; cam.yaw += dyaw; cam.pitch = clamp(cam.pitch + dpitch, -.85, .85); dirty = true; }
function zoom(f) { drift = false; cam.fov = clamp(cam.fov / f, 35, 105); dirty = true; }
gestures(cv, (dx, dy) => { const k = 2 * lens()[1] / cv.clientHeight; look(-dx * k, dy * k); }, zoom);
cv.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(-e.deltaY / 500)); }, { passive: false });

function panel(title, parts, opener) {
  pinEls.forEach(b => b.setAttribute('aria-expanded', b === opener));
  $('body').replaceChildren(el('h3', title), ...parts); $('panel').hidden = false; $('panel').scrollTop = 0;
}
function shut() { $('panel').hidden = true; pinEls.forEach(b => b.setAttribute('aria-expanded', false)); }
function more(label, path) { const p = el('p'), a = el('a', label); a.href = '..' + path; p.append('Keep reading: ', a); return p; }
function openPin(p, b) {
  const parts = [el('p', p.b)];
  if (p.q) { const q = el('blockquote'); p.q.split(' / ').forEach((l, i) => q.append(...(i ? [el('br'), l] : [l]))); q.append(el('cite', p.c)); parts.push(q); }
  parts.push(more(p.who || here.who, p.link || here.link));
  b.classList.add('seen'); drift = false; panel(p.t, parts, b);
}
let loadNo = 0; const homeTitle = document.title;
function open(p) {
  const first = !here; here = p; const n = ++loadNo, i = PLACES.indexOf(p), N = PLACES.length;
  $('home').inert = true; document.title = p.place + ' in 360° · The World Mystics'; $('scene').hidden = false; document.body.style.overflow = 'hidden';
  $('s-place').textContent = p.place; $('s-when').textContent = `${p.where}. ${p.when}`;
  $('prev').textContent = '‹ ' + PLACES[(i + N - 1) % N].place; $('next').textContent = PLACES[(i + 1) % N].place + ' ›';
  pinEls = p.pins.map(q => { const b = el('button', q.t, 'pin'); b.hidden = true; b.setAttribute('aria-expanded', false); b.onclick = () => openPin(q, b); return b; });
  $('pins').replaceChildren(...pinEls); shut();
  cam.yaw = (p.start - .5) * 2 * Math.PI; cam.pitch = p.tilt || 0; cam.fov = innerWidth < innerHeight ? 98 : 78;
  drift = !calm; if (tex) gl.deleteTexture(tex); tex = null;
  if (gl) { gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); }
  $('wait').textContent = gl ? 'Opening the scene…' : 'This browser can’t show 360° scenes. The notes below still work.';
  // fetched as data rather than through <img>, so WebGL may read it inside a sandboxed frame
  if (gl) fetch(`scenes/${p.id}.jpg`).then(r => { if (!r.ok) throw r.status; return r.blob(); }).then(createImageBitmap).then(im => {
    if (n !== loadNo || !here) return;
    tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, im);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    $('wait').textContent = ''; dirty = true;
  }).catch(() => { if (n === loadNo) $('wait').textContent = 'The picture didn’t load. Go back to the map and try again.'; });
  if (first) { $('back').focus({ preventScroll: true }); requestAnimationFrame(t => { last = t; tick(t); }); }
}
function close() {
  const was = here; here = null; loadNo++;
  $('scene').hidden = true; $('home').inert = false; document.title = homeTitle; document.body.style.overflow = ''; drawMap();
  if (was) marks[PLACES.indexOf(was)].querySelector('button').focus({ preventScroll: true });
}
const step = d => location.hash = PLACES[(PLACES.indexOf(here) + d + PLACES.length) % PLACES.length].id;
$('prev').onclick = () => step(-1); $('next').onclick = () => step(1); $('shut').onclick = shut;
$('back').onclick = () => location.hash = 'map';
$('note').onclick = () => {
  const k = el('p'), m = el('p'); k.append(el('strong', 'Known. '), here.known); m.append(el('strong', 'Imagined. '), here.imagined);
  drift = false; panel('What’s known here', [k, m, more(here.who, here.link)]);
};
addEventListener('keydown', e => {
  if (!here) return;
  if (e.key === 'Escape') return $('panel').hidden ? $('back').click() : shut();
  const k = { ArrowLeft: [-.12, 0], ArrowRight: [.12, 0], ArrowUp: [0, .1], ArrowDown: [0, -.1] }[e.key];
  if (k) { e.preventDefault(); look(...k); } else if (e.key === '+' || e.key === '=') zoom(1.15); else if (e.key === '-') zoom(1 / 1.15);
});
function route() { const p = PLACES.find(p => '#' + p.id === location.hash); if (p) open(p); else if (here) close(); }
addEventListener('hashchange', route);
let wide = 0;
const size = new ResizeObserver(() => { if (here) dirty = true; else if (map.clientWidth !== wide) { wide = map.clientWidth; fitMap(); } else drawMap(); }); size.observe(map); size.observe($('scene'));
fitMap(); route();
}
