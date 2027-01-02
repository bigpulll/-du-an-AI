// Nhân vật kiểu anime, tỉ lệ người thật (cao khoảng 1,75 m), làm theo ảnh mẫu của chủ dự án.
// x là phía trước mặt, y lên trên, +z là bên phải nhân vật. Mỗi bộ phận dựng một lần rồi dùng lại, chỉ đổi màu.
import { T, PI, V, mat, M, Kit } from './models.js'

const C = { tee: mat(0xc6c8cc, .05), under: mat(0x4a4d55), red: mat(0xa91f29, .1), denim: mat(0x31363f), belt: mat(0x4b3325, .2), ink: mat(0x1e2026, .1), stitch: mat(0x565c68), shoe: mat(0x2c2f36, .12), sole: mat(0xe8e6e0), strap: mat(0x9b9fa7, .2), jeans: mat(0x3b5f99), cargo: mat(0x2f6a9e), boot: mat(0x5a3b26, .2), chain: mat(0xc9ced6, .6) }
const PH = { hair: mat(0x111111, .22), hair2: mat(0x222222, .22), skin: mat(0xffeedd), top: mat(0x333333, .06), shell: mat(0xffffff, .5) } // giữ chỗ, đổi màu theo từng người
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), val = (f, t) => typeof f == 'function' ? f(t) : f
let full = true // bản gọn dành cho người đi đường

/* ---------- mặt cong theo vòng: mỗi vòng là [y, tâm x, sâu trước, sâu sau, nửa bề ngang] ---------- */
class Surf {
  constructor(r, { p = 2.25, fold } = {}) { this.r = r; this.p = p; this.fold = fold; this.y0 = r[0][0]; this.y1 = r.at(-1)[0] }
  ring(y) {
    const r = this.r; let i = 0; while (i < r.length - 2 && y > r[i + 1][0]) i++
    const a = r[i], b = r[i + 1], h = b[0] - a[0], t = clamp((y - a[0]) / h, 0, 1), A = r[i - 1] ?? a, B = r[i + 2] ?? b, t2 = t * t, t3 = t2 * t
    return [1, 2, 3, 4].map(k => { const ma = (b[k] - A[k]) / (b[0] - A[0]) * h, mb = (B[k] - a[k]) / (B[0] - a[0]) * h; return (2 * t3 - 3 * t2 + 1) * a[k] + (t3 - 2 * t2 + t) * ma + (3 * t2 - 2 * t3) * b[k] + (t3 - t2) * mb })
  }
  at(y, a, off = 0) {
    const [cx, f, b, w] = this.ring(y), c = Math.cos(a), s = Math.sin(a), e = 2 / this.p, d = c > 0 ? f : b, F = this.fold; let nx = c / d, nz = s / w; const n = Math.hypot(nx, nz) || 1
    if (F) off += F[0] * (Math.sin(F[1] * y + 2 * Math.sin(a + F[2]) + F[2]) + .7 * Math.sin(F[1] * .53 * y - 2.6 * Math.cos(a * 1 + F[2]) + 2)) * .62 * clamp((y - F[3]) * 12, 0, 1)
    return [cx + d * Math.sign(c) * Math.abs(c) ** e + nx / n * off, y, w * Math.sign(s) * Math.abs(s) ** e + nz / n * off]
  }
}
const geo = P => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(P), 3)); return g }
const quad = (P, a, b, c, d) => P.push(...a, ...b, ...c, ...a, ...c, ...d)
const num = n => full ? n : Math.max(3, Math.round(n * .5))
// khối đặc quanh trục
function solid(k, m, S, { ny = 14, na = 22, off = 0, y0 = S.y0, y1 = S.y1 } = {}) {
  ny = num(ny); na = num(na); const P = [], q = (i, j) => S.at(y0 + (y1 - y0) * i / ny, j % na / na * 2 * PI, off)
  for (let i = 0; i < ny; i++) for (let j = 0; j < na; j++) quad(P, q(i, j), q(i + 1, j), q(i + 1, j + 1), q(i, j + 1))
  const a = [S.ring(y0)[0], y0, 0], b = [S.ring(y1)[0], y1, 0]; for (let j = 0; j < na; j++) P.push(...a, ...q(0, j), ...q(0, j + 1), ...b, ...q(ny, j + 1), ...q(ny, j))
  return k.add(geo(P), m)
}
// miếng ốp theo mặt cong, có độ dày. y và a có thể là hàm của vị trí trên miếng
function sheet(k, m, S, { y, a, o = [-.003, .004], ny = 6, na = 10 }) {
  ny = num(ny); na = num(na); const P = [], q = (i, j, f) => { const v = i / ny, u = j / na, Y0 = val(y[0], u), Y1 = val(y[1], u), A0 = val(a[0], v), A1 = val(a[1], v); return S.at(Y0 + (Y1 - Y0) * v, A0 + (A1 - A0) * u, val(o[f], v)) }
  for (let i = 0; i < ny; i++) for (let j = 0; j < na; j++) { quad(P, q(i, j, 1), q(i + 1, j, 1), q(i + 1, j + 1, 1), q(i, j + 1, 1)); quad(P, q(i, j, 0), q(i, j + 1, 0), q(i + 1, j + 1, 0), q(i + 1, j, 0)) }
  for (let i = 0; i < ny; i++) { quad(P, q(i, 0, 0), q(i + 1, 0, 0), q(i + 1, 0, 1), q(i, 0, 1)); quad(P, q(i, na, 0), q(i, na, 1), q(i + 1, na, 1), q(i + 1, na, 0)) }
  for (let j = 0; j < na; j++) { quad(P, q(0, j, 0), q(0, j, 1), q(0, j + 1, 1), q(0, j + 1, 0)); quad(P, q(ny, j, 0), q(ny, j + 1, 0), q(ny, j + 1, 1), q(ny, j, 1)) }
  return k.add(geo(P), m)
}
const line = (k, m, S, pts, off, r, seg = 14) => (k.d ?? k).tube(pts.map(([y, a]) => S.at(y, a, off)), r, m, num(seg))

/* ---------- tóc: từng lọn nhọn, cong theo đường p0 p1 p2 ---------- */
function lock(k, m, p0, p1, p2, w, th = w * .5, tip = 0) {
  const n = full ? 7 : 4, e = full ? 7 : 5, P = [], A = V(...p0), B = V(...p1), D = V(...p2), O = V(-.01, .17, 0), R = []
  for (let i = 0; i <= n; i++) {
    const t = i / n, c = A.clone().multiplyScalar((1 - t) ** 2).addScaledVector(B, 2 * t * (1 - t)).addScaledVector(D, t * t), d = B.clone().sub(A).multiplyScalar(1 - t).addScaledVector(D.clone().sub(B), t).normalize()
    const out = c.clone().sub(O).normalize(), s = d.clone().cross(out); s.lengthSq() < 1e-6 && s.set(0, 0, 1); s.normalize(); const u = s.clone().cross(d), g = Math.max(t < .3 ? .72 + .93 * t : 1 - ((t - .3) / .7) ** 1.7, i == n ? tip : 0)
    R.push(Array.from({ length: e }, (_, j) => { const q = j / e * 2 * PI; return c.clone().addScaledVector(s, Math.cos(q) * w * g / 2).addScaledVector(u, Math.sin(q) * th * g / 2).toArray() }))
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < e; j++) { const J = (j + 1) % e; quad(P, R[i][j], R[i + 1][j], R[i + 1][J], R[i][J]) }
  for (let j = 1; j < e - 1; j++) P.push(...R[0][0], ...R[0][j], ...R[0][j + 1], ...R[n][0], ...R[n][j + 1], ...R[n][j])
  return k.add(geo(P), m)
}
const scalp = (az, el, k = 1) => [-.008 + .106 * k * Math.cos(el) * Math.cos(az), .182 + .121 * k * Math.sin(el), .09 * k * Math.cos(el) * Math.sin(az)]
const plus = (p, d, l) => p.map((x, i) => x + d[i] * l), unit = d => { const l = Math.hypot(...d); return d.map(x => x / l) }
function hair(k, style, hel, nu) {
  let sd = 7; const rnd = () => (sd = sd * 16807 % 2147483647) / 2147483647, H = () => rnd() < .3 ? PH.hair2 : PH.hair
  const cap = (s, tilt, e) => k.add(new T.SphereGeometry(1, num(26), num(16), 0, 2 * PI, 0, e), PH.hair, [-.01, .186, 0], [0, 0, tilt], [.11 * s, .122 * s, .0935 * s])
  // mọc ra từ da đầu: pháp tuyến n, kéo theo hướng thêm, cong dần về hướng rủ
  const grow = (az, el, len, w, pull, drop, j = .18) => { const p = scalp(az, el, .95), n = unit([Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)]), d = unit(n.map((x, i) => x * .75 + pull[i] + (rnd() - .5) * j)), q = plus(p, d, len * .55); lock(k, H(), p, q, plus(q, unit(d.map((x, i) => x + drop[i])), len * .55), w, w * .55) }
  const fringe = (list, w = .034, y = .252) => list.forEach(([z0, z1, yt], i) => { const x = .096 - Math.abs(z0) * .42; lock(k, i % 3 == 1 ? PH.hair2 : PH.hair, [x - .035, y + .032 - Math.abs(z0) * .25, z0 * .8], [x + .03, y - .004, (z0 + z1) / 2], [.1 - Math.abs(z1) ** 1.5 * 1.9, yt, z1], w, w * .42) })
  const nape = (l, w = .036) => { for (let i = -3; i <= 3; i++) { const a = PI + i * .33, p = scalp(a, -.38, .98); lock(k, H(), p, plus(p, [Math.cos(a) * .024, -l * .5, Math.sin(a) * .018], 1), plus(p, [Math.cos(a) * .014, -l, Math.sin(a) * .01], 1), w, w * .5) } }
  const side = (l, w = .03) => k.both(s => { for (const [a, e, q] of [[1.12, .12, 1], [1.34, .2, .8]]) { const p = scalp(s * a, e, 1); lock(k, H(), p, plus(p, [.006, -l * q * .5, s * .008], 1), plus(p, [.008, -l * q, -s * .002], 1), w, w * .45) } })
  if (hel) { cap(1, .42, 1.62); if (style == 'duoi' || style == 'bob') { nape(.13, .044); side(.13) } else { nape(.05); side(.05) } return }
  if (style == 'nhon' || style == 'ngan') {
    const L = style == 'nhon' ? 1 : .62; cap(1.02, .3, 1.72)
    const R = [[-.12, 15, -.5], [.12, 15, .05], [.36, 14, .42], [.6, 14, .7], [.84, 12, .9], [1.08, 9, 1], [1.34, 5, 1]]
    R.forEach(([el, n, lim], r) => { for (let i = 0; i < n; i++) { const a = (i + (r % 2) / 2 + (rnd() - .5) * .5) / n * 2 * PI, f = Math.cos(a), q = r / 6; if (f > lim) continue; grow(a, el + (rnd() - .5) * .1, (.064 + rnd() * .03) * L * [.8, 1, 1, 1, .92, .84, .78][r], .036 + rnd() * .014, [-.45 + .25 * q + Math.max(0, f) * .25, -.55 + 1.05 * q, 0], [-.2 + Math.max(0, f) * .35, -1 + .62 * q, 0], .34) } })
    nape(.058 * (L + .2)); side(.085 * (L + .15))
    if (L == 1) { fringe([[-.07, -.084, .158], [-.05, -.066, .15], [-.03, -.044, .172], [-.01, -.018, .148], [.012, .014, .176], [.03, .04, .16], [.05, .062, .15], [.068, .083, .163]], .036); for (const [z, l] of [[-.06, .05], [-.035, .075], [-.008, .07], [.016, .09], [.042, .065], [.06, .05]]) { lock(k, H(), [.018, .29, z * .9], [.075, .345 - Math.abs(z) * .3, z * 1.15], [.118 - Math.abs(z) * .3, .262 + l * .2, z * 1.45 + .01], .046, .024); lock(k, H(), [-.02, .295, z * .9 + .008], [.02, .345, z * 1.2], [.03 + l * .3, .345 + l * .22, z * 1.7 + .012], .042, .024) } }
    else fringe([[-.055, -.064, .205], [-.03, -.036, .212], [-.006, -.008, .2], [.018, .024, .213], [.045, .056, .204]], .034)
  }
  if (style == 'vuot') {
    cap(1, .5, 1.62); for (let r = 0; r < 3; r++) for (let i = -4; i <= 4; i++) { const a = i * .24 * (1 + r * .35), p = scalp(a, .62 + r * .33, .97); lock(k, H(), p, plus(p, [-.012 - r * .01, .05 - r * .008, Math.sin(a) * .012], 1), plus(p, [-.125 - r * .012, .026 - r * .034, Math.sin(a) * .024], 1), .038, .024) }
    k.both(s => { for (let i = 0; i < 5; i++) { const p = scalp(s * (1.15 + i * .26), .36 - i * .07, .98); lock(k, H(), p, plus(p, [-.04, .01, s * .014], 1), plus(p, [-.085, -.022, s * .002], 1), .036, .018) } }); for (let i = 0; i < 7; i++) grow(2.1 + i * .35, .15, .07, .042, [-.2, -.3, 0], [0, -.9, 0]); nape(.05); side(.045)
  }
  if (style == 'duoi' || style == 'bob') {
    cap(1.02, .36, style == 'duoi' ? 1.92 : 1.7); fringe([[-.066, -.082, .135], [-.05, -.066, .158], [-.03, -.045, .17], [-.008, -.016, .163], [.014, .016, .175], [.034, .048, .165], [.054, .07, .155], [.068, .084, .132]], .038)
    k.both(s => { for (const [a, l] of [[1.02, .13], [1.22, style == 'bob' ? .17 : .1]]) { const p = scalp(s * a, .3, 1.02); lock(k, H(), p, plus(p, [.012, -l * .5, s * .018], 1), plus(p, [.006, -l, s * .002], 1), .034, .018) } })
    if (style == 'bob') for (let i = 0; i < 15; i++) { const a = 1.42 + i / 14 * 3.44, p = scalp(a, .5, 1), c = Math.cos(a), s = Math.sin(a); lock(k, H(), p, [p[0] * 1.35 + c * .03, .12, p[2] * 1.3 + s * .022], [-.008 + c * .088, .022 + i % 2 * .012, s * .084], .058, .03, .25) }
    else {
      for (let i = 0; i < 13; i++) { const a = 1.3 + i / 12 * 3.68, p = scalp(a, .25, 1); lock(k, H(), p, [(p[0] - .1) / 2 - .012, (p[1] + .25) / 2 + .012, p[2] * .72], [-.11, .25, p[2] * .12], .044, .02) } for (let i = -3; i <= 3; i++) { const p = scalp(i * .26, .95, 1); lock(k, H(), p, [-.05, .318, p[2] * .8], [-.11, .262, p[2] * .2], .042, .022) }
      k.add(new T.TorusGeometry(.021, .009, 7, 14), PH.top, [-.122, .256, 0], [0, PI / 2, .4]); for (let i = 0; i < 9; i++) { const q = i / 9 * 2 * PI, z = Math.sin(q) * .026, x = Math.cos(q) * .02; lock(k, H(), [-.12, .256, z * .4], [-.215 + x, .24 + x * .5, z * 1.4], [-.17 + x * 1.5, .0 + (i % 3) * .024, z * 1.1], .038, .026) }
    }
  }
}

/* ---------- đầu và mặt ---------- */
const HEAD = new Surf([[.046, .052, .012, .014, .008], [.053, .046, .032, .03, .024], [.068, .03, .056, .045, .041], [.09, .012, .078, .062, .056], [.115, .002, .09, .08, .068], [.145, -.002, .092, .094, .077], [.18, -.004, .096, .1, .0815], [.215, -.005, .098, .1, .083], [.25, -.006, .088, .092, .076], [.278, -.008, .064, .07, .056], [.294, -.009, .034, .038, .03], [.3, -.01, .008, .008, .007]], { p: 2.2 })
const faces = new Map(), hex = c => '#' + (c & 0xffffff).toString(16).padStart(6, '0'), tone = (c, k) => '#' + new T.Color(c).multiplyScalar(k).getHexString()
// Vẽ mắt, mày, mũi, miệng lên một tấm trong suốt áp vào mặt. Đơn vị là mm, gốc ở giữa hai mắt, x sang phải người nhìn.
function face({ hairC, skin, nu, mood, old, iris = 0x3f6f8c }) {
  const key = [hairC, skin, nu, mood, old, iris].join(); if (faces.has(key)) return faces.get(key)
  const c = document.createElement('canvas'); c.width = 680; c.height = 840; const g = c.getContext('2d'); g.setTransform(4, 0, 0, 4, 340, 380); g.lineCap = g.lineJoin = 'round'
  const path = (f, fill) => { g.beginPath(); f(); g.fillStyle = fill; g.fill() }, dark = '#171420', brow = new T.Color(hairC).getHSL({}).l > .5 ? tone(hairC, .8) : tone(hairC, .75), kind = mood != 'nghiem'
  for (const s of [-1, 1]) {
    g.save(); g.scale(s * 1.07, 1.12); const h = nu ? 1.16 : 1
    const eye = () => { g.moveTo(16.5, 4); g.bezierCurveTo(20, -8 * h, 40, -14 * h, 51, -3); g.bezierCurveTo(48, 8 * h, 29, 11 * h, 16.5, 4) }
    if (nu) { g.fillStyle = 'rgba(236,110,100,.2)'; g.beginPath(); g.ellipse(44, 24, 13, 6, 0, 0, 7); g.fill() }
    path(eye, '#fbfbfd'); g.save(); g.beginPath(); eye(); g.clip()
    const ix = 33.5 - s * .6, G = g.createLinearGradient(0, -12, 0, 11); G.addColorStop(0, tone(iris, .28)); G.addColorStop(.55, tone(iris, .8)); G.addColorStop(1, tone(iris, 1.7)); g.fillStyle = G; g.beginPath(); g.ellipse(ix, -.8, 9.6, 11.4 * h, 0, 0, 7); g.fill(); g.strokeStyle = dark; g.lineWidth = 1.3; g.stroke()
    g.fillStyle = '#0c0d16'; g.beginPath(); g.ellipse(ix, -1, 4, 5.4 * h, 0, 0, 7); g.fill(); g.fillStyle = 'rgba(40,36,70,.34)'; g.fillRect(10, -18, 48, 11.5)
    g.fillStyle = '#fff'; g.beginPath(); g.ellipse(ix - s * 3.6, -5, 2.9, 3.5, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(ix + s * 3.8, 5, 1.5, 1.7, 0, 0, 7); g.fill(); g.restore()
    path(() => { g.moveTo(14.5, 5); g.bezierCurveTo(19, -9 * h, 40, -16.5 * h, 52, -4); g.lineTo(57, nu ? -8 : -4.5); g.bezierCurveTo(54, 0, 51, 1, 50, .5); g.bezierCurveTo(41, -10.5 * h, 24, -8.5 * h, 14.5, 5) }, dark)
    if (nu) for (const [x, y, d, e] of [[48, -6, 55, -13], [43, -9, 48, -16]]) path(() => { g.moveTo(x - 2, y - 1); g.lineTo(d, e); g.lineTo(x + 2, y + 1) }, dark)
    g.strokeStyle = 'rgba(70,40,45,.85)'; g.lineWidth = 1.1; g.beginPath(); g.moveTo(27, 9.4 * h); g.quadraticCurveTo(42, 10 * h, 49, 2); g.stroke(); g.lineWidth = 1; g.strokeStyle = 'rgba(120,66,54,.6)'; g.beginPath(); g.moveTo(19, -7 * h); g.quadraticCurveTo(35, -18.5 * h, 52, -9); g.stroke()
    const a = kind ? -21 : -13.5, b = kind ? -26 : -25, t = nu ? 2.2 : 3.9; path(() => { g.moveTo(11.5, a); g.quadraticCurveTo(34, b - t, 57, -18.5); g.quadraticCurveTo(36, b + t * .75, 13, a + t) }, brow)
    if (old) { g.strokeStyle = 'rgba(110,60,45,.55)'; g.lineWidth = 1.2; for (const [x0, y0, x1, y1, x2, y2] of [[20, 13, 34, 18, 48, 11], [55, 0, 60, 2, 63, 6], [55, -5, 60, -6, 64, -5], [15, 46, 24, 56, 25, 68]]) { g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(x1, y1, x2, y2); g.stroke() } }
    g.restore()
  }
  g.strokeStyle = 'rgba(130,70,55,.75)'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(-3.5, 44.5); g.quadraticCurveTo(0, 47, 4, 44); g.stroke()
  if (old) path(() => { g.moveTo(0, 54); g.bezierCurveTo(12, 50, 20, 57, 25, 65); g.bezierCurveTo(14, 62, 6, 62, 0, 60); g.bezierCurveTo(-6, 62, -14, 62, -25, 65); g.bezierCurveTo(-20, 57, -12, 50, 0, 54) }, hex(hairC))
  g.strokeStyle = '#6d3029'; g.lineWidth = 1.9; g.beginPath(); kind ? (g.moveTo(-12, 65), g.quadraticCurveTo(0, 73, 12, 64.5)) : (g.moveTo(-10.5, 68.5), g.quadraticCurveTo(0, 66.6, 11, 67.4)); g.stroke(); g.strokeStyle = 'rgba(130,70,55,.45)'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(-5, 76); g.quadraticCurveTo(0, 78, 5, 76); g.stroke()
  const tx = new T.CanvasTexture(c); tx.anisotropy = 4; const m = new T.MeshLambertMaterial({ map: tx, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, emissive: 0xffffff, emissiveMap: tx, emissiveIntensity: .28 }); faces.set(key, m); return m
}
let faceGeo
function faceMesh(o) {
  if (!faceGeo) { const P = [], U = [], I = [], n = 24, r = 26; for (let i = 0; i <= r; i++) for (let j = 0; j <= n; j++) { const q = HEAD.at(.056 + .194 * i / r, (j / n - .5) * 2.5, .0012); P.push(...q); U.push(.5 - q[2] / .17, 1 - (380 / 4 - (q[1] - .16) * 1000) / 210) } for (let i = 0; i < r; i++) for (let j = 0; j < n; j++) { const a = i * (n + 1) + j, b = a + n + 1; I.push(a, b, b + 1, a, b + 1, a + 1) } faceGeo = new T.BufferGeometry(); faceGeo.setAttribute('position', new T.Float32BufferAttribute(P, 3)); faceGeo.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); faceGeo.setIndex(I); faceGeo.computeVertexNormals() }
  const q = new T.Mesh(faceGeo, face(o)); q.renderOrder = 1; return q
}
function headKit(k, hairStyle, helmet, nu) {
  const hel = helmet != 'khong'; solid(k, PH.skin, HEAD, { ny: 30, na: 34 })
  k.d.add(new T.ConeGeometry(.0085, .034, 10), PH.skin, [.0925, .1275, 0], [0, 0, -.2], [1, 1, .8]).ball([.0955, .114, 0], .0062, PH.skin, [1, .8, 1.05])
  if (!hel || helmet == 'nua') k.both(s => { k.ball([-.008, .148, s * .083], .027, PH.skin, [.62, 1.05, .4], [0, s * .35, .12]); if (full) k.tube([[.002, .168, s * .093], [-.014, .171, s * .096], [-.018, .15, s * .096], [-.006, .132, s * .092]], .0035, PH.skin, 10) })
  hair(k, hairStyle, hel, nu)
}
// mũ bảo hiểm, dựng theo cỡ cũ rồi thu nhỏ vừa đầu
const HS = .53, sph = (r, ps, pl, ts, tl) => new T.SphereGeometry(r, 30, 20, ps, pl, ts, tl)
function helmetKit(k, kind) {
  const H = PH.shell, y = .225
  if (kind == 'nua') { k.add(sph(.262, 0, 2 * PI, 0, 1.5), H, [-.008, y + .03, 0], [0, 0, .16]); k.add(new T.TorusGeometry(.261, .012, 8, 36), M.black, [-.014, y + .048, 0], [PI / 2, .16, 0]); k.panel([[.235, y + .1], [.33, y + .075], [.335, y + .085], [.24, y + .125]], .24, M.black, { smooth: 0, bevel: .008 }); k.both(s => k.tube([[0, y + .04, s * .245], [.03, y - .09, s * .17], [.1, y - .25, s * .06], [.11, y - .262, 0]], .009, M.black, 12)); k.panel([[.1, y + .25], [0, y + .285], [-.14, y + .25], [-.14, y + .2], [.08, y + .22]], .07, M.white, { bevel: .01 }); return }
  const R = .272, c = [-.006, y + .012, 0]; k.add(sph(R, 0, 2 * PI, 0, 1.17), H, c).add(sph(R, -2.02, 4.04, 1.15, 1.15), H, c); k.add(new T.TorusGeometry(R * Math.sin(2.3), .016, 8, 40, 4.04), M.black, [c[0], y + .012 + R * Math.cos(2.3), 0], [PI / 2, 0, PI - 2.02]); k.both(s => k.disc([.03, y + .035, s * .268], .032, .02, M.black))
  if (kind == 'kin') { k.add(sph(R + .006, 1.98, 2 * PI - 3.96, 1.93, .44), H, c); k.add(sph(R - .004, 1.98, 2 * PI - 3.96, 1.1, .86), M.visor, c); k.panel([[.28, y - .11], [.3, y - .13], [.25, y - .2], [.23, y - .17]], .1, M.black, { smooth: 0, bevel: .01 }); k.panel([[.1, y + .265], [-.05, y + .295], [-.24, y + .22], [-.25, y + .14], [-.1, y + .245]], .06, M.white, { smooth: 0, bevel: .012 }) }
  else { k.add(sph(R + .008, 1.99, 2 * PI - 3.98, .72, .5), M.visor, c); k.add(new T.TorusGeometry(.264, .01, 8, 40), M.white, [c[0], y + .1, 0], [PI / 2, 0, 0]) }
}

/* ---------- thân, quần áo ---------- */
const slim = (r, nu, f = .87) => nu ? r.map(q => [q[0], q[1], q[2] * .93, q[3] * .9, q[4] * f]) : r
const TEE = [[.06, 0, .094, .09, .136], [.14, 0, .096, .088, .134], [.24, 0, .108, .095, .15], [.34, 0, .113, .1, .162], [.41, -.005, .096, .092, .156], [.447, -.012, .072, .078, .128], [.474, -.015, .053, .061, .08], [.492, -.015, .047, .053, .056]]
const HIPS = [[-.14, -.005, .05, .06, .07], [-.1, 0, .09, .1, .14], [-.03, 0, .102, .114, .164], [.04, 0, .1, .102, .152], [.095, 0, .097, .094, .14], [.11, 0, .09, .088, .132]]
const JACK = [[.03, 0, .108, .106, .152], [.075, 0, .118, .114, .162], [.14, 0, .125, .119, .168], [.24, 0, .13, .121, .176], [.34, 0, .131, .121, .184], [.4, -.005, .116, .11, .178], [.442, -.012, .09, .094, .148], [.485, -.015, .068, .078, .088]]
function torsoKit(k, fit, nu) {
  const tee = new Surf(slim(TEE, nu)), hip = new Surf(slim(HIPS, nu, .95)), jk = new Surf(slim(JACK, nu, .9), { p: 2.4, fold: [.0035, 42, .6, .08] }), B = { mu: C.denim, khoac: C.ink, thun: C.jeans, tho: C.cargo, giap: PH.top }[fit]
  solid(k, B, hip, { ny: 12, na: 28 }); k.add(new T.CylinderGeometry(.041, .05, .12, 18), PH.skin, [-.01, .505, 0], [0, 0, -.1])
  solid(k, fit == 'mu' || fit == 'khoac' ? C.tee : PH.top, tee, { ny: 16, na: 28, y1: fit == 'mu' ? .462 : tee.y1 })
  // cổ áo
  if (fit != 'giap') {
    const top = .489, low = fit == 'mu' ? .335 : .44, vee = v => .62 * (1 - (1 - v) ** (fit == 'mu' ? 1 : 2)) + .015
    if (fit == 'mu') { sheet(k.d, C.under, tee, { y: [.42, top + .003], a: [0, 2 * PI], o: [-.002, .002], ny: 5, na: 26 }); sheet(k.d, C.under, tee, { y: [low - .03, top + .004], a: [v => -vee(v) - .13, v => vee(v) + .13], o: [-.002, .0025], ny: 12, na: 10 }); sheet(k.d, PH.skin, tee, { y: [low + .035, top + .006], a: [v => -vee(v) * .92, v => vee(v) * .92], o: [-.002, .0045], ny: 12, na: 10 }) }
    else { sheet(k.d, PH.skin, tee, { y: [low, top + .004], a: [v => -vee(v), v => vee(v)], o: [-.002, .003], ny: 8, na: 10 }); k.tube(Array.from({ length: 17 }, (_, i) => { const a = -PI + i / 16 * 2 * PI; return tee.at(Math.abs(a) < .66 ? low + (top - low) * (Math.abs(a) / .66) ** .7 : top, a, .003) }), .0055, fit == 'thun' ? M.white : C.tee, 40) }
  }
  // dây nịt, khuy quần, xích
  if (fit == 'mu' || fit == 'thun' || fit == 'khoac') {
    sheet(k, C.belt, hip, { y: [.052, .09], a: [0, 2 * PI], o: [0, .008], ny: 2, na: 30 }); if (full) for (const a of [.62, -.62, 1.7, -1.7, 2.7, -2.7]) sheet(k, B, hip, { y: [.044, .098], a: [a - .05, a + .05], o: [0, .012], ny: 2, na: 2 })
    const x = hip.at(.07, 0, .012)[0]; for (const [y, z, h, w] of [[.0925, 0, .006, .058], [.0485, 0, .006, .058], [.0705, .027, .05, .006], [.0705, -.027, .05, .006]]) k.box([x, y, z], [.008, h, w], M.metal); k.box([x + .002, .0705, .008], [.006, .006, .038], M.metal)
    k.box([x - .006, .02, 0], [.006, .085, .016], B); k.both(s => line(k, C.stitch, hip, [[.045, s * .5], [.015, s * .78], [.005, s * 1.15]], .003, .0025))
  }
  if (fit == 'mu' && full) { const n = 24; for (let i = 0; i <= n; i++) { const t = i / n, p = hip.at(.045 - Math.sin(t * PI) * .1 - t * .012, -.62 - t * 1.35, .016 + Math.sin(t * PI) * .012); k.d.add(new T.TorusGeometry(.0085, .0024, 4, 8), C.chain, p, [i % 2 ? PI / 2 : 0, .62 + t * 1.35 + PI / 2, .5 - t], [1.25, 1, 1]) } }
  if (fit == 'mu' || fit == 'khoac') {
    const open = y => y < .36 ? .3 + (.36 - y) * .16 : .3 + (y - .36) * 3.6, J = { y0: .05, y1: .487 }, at = v => open(J.y0 + (J.y1 - J.y0) * v)
    sheet(k, PH.top, jk, { y: [J.y0, J.y1], a: [v => at(v), v => 2 * PI - at(v)], o: [-.012, 0], ny: 22, na: 40 })
    sheet(k, PH.top, jk, { y: [.022, .066], a: [open(.03), 2 * PI - open(.03)], o: [-.01, .006], ny: 3, na: 36 }) // bo gấu
    if (full) for (let i = 1; i < 30; i++) { const a = open(.03) + (2 * PI - 2 * open(.03)) * i / 30; line(k, C.ink, jk, [[.026, a], [.062, a]], .006, .002, 1) }
    k.both(s => {
      const E = Array.from({ length: 9 }, (_, i) => { const y = .03 + i * .048; return [y, s * (open(y) + .01)] }); line(k, M.steel, jk, E, .0015, .0038, 24)
      if (full) { line(k, C.stitch, jk, E.slice(0, 8).map(([y, a]) => [y, a + s * .09]), .001, .0016, 20); line(k, C.stitch, jk, [[.37, s * .42], [.365, s * .9], [.35, s * 1.35]], .001, .0018) }
      // túi ngực có khoá kéo, túi xéo bên dưới
      line(k, C.ink, jk, [[.315, s * .5], [.318, s * .78]], .001, .0065, 4); line(k, M.metal, jk, [[.315, s * .51], [.318, s * .77]], .005, .0026, 4); const p = jk.at(.3, s * .53, .006); k.box(p, [.004, .024, .007], M.metal)
      line(k, C.ink, jk, [[.19, s * .72], [.115, s * .95]], .0015, .0085, 4); line(k, C.stitch, jk, [[.19, s * .8], [.115, s * 1.03]], .001, .0018, 4)
    })
    if (fit == 'mu') {
      // mũ trùm: vòng cổ ngoài, lót đỏ bên trong, phần mũ rủ sau lưng
      const N = s => [[.085, .385, s * .066], [.066, .45, s * .1], [.005, .497, s * .112], [-.06, .517, s * .078]], ring = [...N(1), [-.088, .522, 0], ...N(-1).reverse()]
      k.tube(ring, .021, PH.top, 40); k.tube(ring.map(([x, y, z]) => [x * .86 + .004, y + .012, z * .86]), .0165, C.red, 40)
      const hd = new Surf([[.3, -.075, .04, .045, .05], [.34, -.075, .05, .078, .1], [.4, -.065, .07, .098, .132], [.45, -.055, .08, .096, .13], [.495, -.045, .07, .078, .108], [.525, -.04, .05, .05, .078]], { p: 2.3 }); sheet(k, PH.top, hd, { y: [.3, .525], a: [1.15, 2 * PI - 1.15], o: [-.02, 0], ny: 14, na: 24 }); line(k, C.stitch, hd, [[.32, PI], [.4, PI], [.47, PI], [.52, PI]], .0008, .002)
      k.both(s => { sheet(k, C.red, jk, { y: [.372, .474], a: [v => s * (.34 + v * .36), v => s * (.52 + v * .46)].sort((a, b) => a(0) - b(0)), o: [-.004, .0075], ny: 8, na: 4 }); const p = jk.at(.385, s * .5, .012), q = jk.at(.225 - (s > 0 ? .02 : 0), s * .47, .007); k.tube([p, jk.at(.31, s * .46, .011), q], .0038, C.strap, 12); k.rod(q, [q[0], q[1] - .022, q[2]], .005, M.metal) })
      // dây chuyền, mặt tròn và chìa khoá
      const c = [[.045, .482, .05], [.083, .43, .034], [.1, .395, .006], [.1, .395, -.006], [.083, .43, -.034], [.045, .482, -.05]].map(([x, y, z]) => [x + .012, y, z]); k.tube(c, .0026, C.chain, 30); k.disc([.117, .385, 0], .0001, .0001, C.chain, 4); k.add(new T.CylinderGeometry(.0125, .0125, .006, 16), C.chain, [.119, .381, 0], [0, 0, PI / 2]).add(new T.CylinderGeometry(.006, .006, .008, 12), C.ink, [.12, .381, 0], [0, 0, PI / 2]); k.box([.121, .345, 0], [.004, .036, .005], C.chain).box([.121, .331, .005], [.004, .006, .009], C.chain)
    } else { const S = new Surf([[.452, -.014, .084, .09, .104], [.482, -.015, .07, .08, .082], [.522, -.018, .072, .084, .082]]); sheet(k, PH.top, S, { y: [.455, .522], a: [.55, 2 * PI - .55], o: [-.012, .002], ny: 5, na: 26 }); sheet(k, M.white, jk, { y: [.262, .288], a: [.36, 2 * PI - .36], o: [-.002, .0025], ny: 2, na: 36 }) }
  }
  if (fit == 'thun') { sheet(k, M.white, tee, { y: [.23, .345], a: [-.42, .42], o: [-.002, .0015], ny: 6, na: 10 }); sheet(k, C.ink, tee, { y: [.27, .305], a: [-.3, .3], o: [-.001, .0032], ny: 3, na: 8 }); k.both(s => line(k, C.stitch, tee, [[.07, s * .5], [.105, s * 1], [.08, s * 1.5]], .0005, .0018)) }
  if (fit == 'tho') {
    sheet(k, C.cargo, tee, { y: [.06, .345], a: [v => -.95 + v * .42, v => .95 - v * .42], o: [-.002, .009], ny: 10, na: 16 }); sheet(k, C.cargo, hip, { y: [.03, .108], a: [0, 2 * PI], o: [0, .007], ny: 3, na: 30 }); sheet(k, C.cargo, tee, { y: [.215, .31], a: [-.34, .34], o: [0, .015], ny: 4, na: 8 }); line(k, M.white, tee, [[.285, -.32], [.285, 0], [.285, .32]], .015, .002); k.rod([.126, .27, .02], [.122, .36, .024], .006, M.metal).ball([.122, .365, .024], .012, M.metal)
    k.both(s => { k.tube([[...tee.at(.335, s * .46, .012)], [.088, .43, s * .088], [.01, .478, s * .098], [-.085, .42, s * .07], [-.105, .3, s * .03], [-.1, .1, s * .05]], .0115, C.cargo, 26); k.ball(tee.at(.33, s * .45, .016), .011, M.gold); line(k, M.white, hip, [[.02, s * .6], [-.02, s * .8], [-.03, s * 1.1]], .003, .002) })
  }
  if (fit == 'giap') {
    sheet(k, PH.top, jk, { y: [.03, .487], a: [0, 2 * PI], o: [-.012, 0], ny: 20, na: 36 }); const S = new Surf([[.452, -.014, .08, .088, .1], [.482, -.015, .066, .076, .078], [.515, -.016, .064, .074, .074]]); sheet(k, C.ink, S, { y: [.455, .515], a: [.16, 2 * PI - .16], o: [-.01, .002], ny: 4, na: 26 }); line(k, M.metal, jk, [[.035, 0], [.15, 0], [.3, 0], [.4, 0], [.47, 0]], .002, .0036, 22); sheet(k, C.ink, jk, { y: [.03, .075], a: [0, 2 * PI], o: [-.004, .005], ny: 2, na: 34 })
    k.both(s => { const o = (a, b) => s > 0 ? [a, b] : [v => -b(v), v => -a(v)]; sheet(k, M.white, jk, { y: [.16, .41], a: o(v => .2 + v * .2, v => .5 + v * .25), o: [-.001, .005], ny: 9, na: 5 }); sheet(k, C.ink, jk, { y: [.09, .36], a: o(v => 1.05 + v * .12, v => 1.75), o: [-.001, .004], ny: 9, na: 6 }); line(k, M.white, jk, [[.1, s * .98], [.25, s * 1.02], [.36, s * 1.12]], .004, .003) })
    const H = new Surf([[.2, -.09, .03, .045, .045], [.28, -.09, .04, .075, .07], [.38, -.08, .05, .085, .075], [.45, -.06, .05, .05, .05]]); solid(k, C.ink, H, { ny: 10, na: 18 })
  }
}
/* ---------- tay, chân. Trục y chạy dọc xuống, x là mặt trước, phía ngoài là z âm với bên phải (s = 1) ---------- */
const LEN = { ua: .272, fa: .245, th: .412, sh: .412 }, tubeR = (l, k = 1) => l.map(([y, f, b = f, w = f, x = 0]) => [y, x, f * k, b * k, w * k])
const PARTS = {
  ua(k, fit, s, nu) {
    const g = nu ? .86 : 1, out = -s * PI / 2, bare = fit == 'thun' || fit == 'tho'
    if (bare) { solid(k, PH.skin, new Surf(tubeR([[-.03, .03], [0, .05], [.08, .049], [.15, .044], [.24, .04], [.29, .036], [.31, .015]], g)), { ny: 12, na: 16 }); const q = new Surf(tubeR([[-.05, .012], [-.041, .034], [-.012, .056], [.05, .064], [.11, .064], [.135, .063]], g)); solid(k, PH.top, q, { ny: 10, na: 18 }); line(k, C.stitch, q, Array.from({ length: 13 }, (_, i) => [.122, i / 12 * 2 * PI]), .0005, .0016, 24); return }
    const q = new Surf(tubeR([[-.054, .012], [-.043, .038], [-.012, .061], [.05, .067], [.13, .063], [.22, .06], [.275, .056], [.305, .03]], g), { fold: [.0042, 62, s, .03] }); solid(k, PH.top, q, { ny: 26, na: 20 })
    if (fit == 'mu') { sheet(k, C.red, q, { y: [.075, .1], a: [out - .2, out + .95], o: [-.002, .004], ny: 2, na: 7 }); }
    if (fit == 'khoac') sheet(k, M.white, q, { y: [.1, .128], a: [0, 2 * PI], o: [-.002, .003], ny: 2, na: 20 })
    if (fit == 'giap') { sheet(k, C.ink, q, { y: [-.045, .06], a: [out - 1.05, out + 1.05], o: [-.002, .012], ny: 7, na: 9 }); sheet(k, M.white, q, { y: [.09, .2], a: [out - .35, out + .35], o: [-.002, .004], ny: 5, na: 4 }) }
  },
  fa(k, fit, s, nu) {
    const g = nu ? .86 : 1, out = -s * PI / 2, skin = new Surf(tubeR([[-.035, .012], [-.02, .034], [.01, .042], [.06, .042], [.14, .035], [.21, .027, .027, .023], [.25, .025, .025, .02], [.262, .01]], g))
    if (fit != 'giap') solid(k, PH.skin, skin, { ny: 14, na: 16 })
    if (fit == 'mu') { const q = new Surf(tubeR([[-.04, .02], [-.025, .05], [.01, .059], [.06, .058], [.1, .055], [.125, .05]], g), { fold: [.005, 85, s, 0] }); solid(k, PH.top, q, { ny: 16, na: 20 }); const c = new Surf(tubeR([[.11, .047], [.15, .0455]], g)); solid(k, PH.top, c, { ny: 2, na: 20 }); if (full) for (let i = 0; i < 16; i++) { const a = i / 16 * 2 * PI; line(k, C.ink, c, [[.114, a], [.147, a]], .0004, .0018, 1) }
      sheet(k, C.ink, skin, { y: [.196, .228], a: [0, 2 * PI], o: [-.001, .0055], ny: 2, na: 18 }); sheet(k, M.steel, skin, { y: [.205, .219], a: [out - .35, out + .35], o: [0, .009], ny: 2, na: 4 }) }
    if (fit == 'khoac' || fit == 'giap') { const q = new Surf(tubeR([[-.04, .02], [-.025, .05], [.01, .058], [.08, .055], [.16, .047], [.215, .042]], g), { fold: [.0035, 70, s, 0] }); solid(k, PH.top, q, { ny: 18, na: 20 }); const c = new Surf(tubeR([[.2, .038], [.24, .036]], g)); solid(k, fit == 'giap' ? C.ink : PH.top, c, { ny: 2, na: 18 }); if (fit == 'giap') { sheet(k, C.ink, q, { y: [-.02, .075], a: [PI - .8, PI + .8], o: [-.002, .012], ny: 6, na: 7 }); sheet(k, M.white, q, { y: [.1, .18], a: [out - .35, out + .35], o: [-.002, .004], ny: 4, na: 4 }) } }
    if (fit == 'tho' && s < 0) sheet(k, C.ink, skin, { y: [.205, .23], a: [0, 2 * PI], o: [-.001, .005], ny: 2, na: 16 }) // đồng hồ
  },
  hand(k, fit, s, nu, fist) {
    const g = nu ? .88 : 1, m = fit == 'giap' ? C.ink : PH.skin, j = s, P = new Surf([[-.012, 0, .018, .018, .014], [0, 0, .024, .024, .018], [.03, 0, .035, .031, .0165], [.07, 0, .037, .036, .0145], [.088, 0, .032, .033, .011], [.092, 0, .02, .02, .006]].map(q => q.map((x, i) => i > 1 ? x * g : x)), { p: 2.6 }); solid(k, m, P, { ny: 8, na: 16 })
    const X = [.0275, .0095, -.0085, -.0255].map(x => x * g), L = [.068, .078, .073, .057].map(x => x * g)
    X.forEach((x, i) => { const l = L[i], b = [x, .08, 0], r = (i == 3 ? .0076 : .0086) * g; fist ? k.tube([b, [x, .105, j * .012], [x * .96, .1, j * .038], [x * .94, .07, j * .046], [x * .94, .052, j * .034]], r, m, num(14)) : k.tube([b, [x * 1.04, .08 + l * .5, j * .004], [x * 1.05, .08 + l, j * .014]], r, m, num(8)) })
    fist ? k.tube([[.026, .02, j * .006], [.044, .052, j * .026], [.028, .07, j * .05], [.008, .072, j * .056]], .0098 * g, m, num(12)) : k.tube([[.024, .018, j * .004], [.045, .046, j * .012], [.05, .08, j * .02]], .0096 * g, m, num(10))
    if (fit == 'giap') { k.box([.0, .05, -j * .016], [.05, .04, .012], M.white); solid(k, m, new Surf([[-.03, 0, .032, .032, .028], [.0, 0, .03, .03, .024], [.012, 0, .026, .026, .018]]), { ny: 4, na: 14 }) }
  },
  th(k, fit, s, nu) {
    const g = nu ? .93 : 1, out = -s * PI / 2, B = { mu: C.denim, khoac: C.ink, thun: C.jeans, tho: C.cargo, giap: PH.top }[fit], q = new Surf(tubeR([[-.07, .03, .04, .03], [-.03, .08, .09, .07], [.03, .093, .101, .083], [.13, .089, .093, .084], [.27, .077, .077, .074], [.39, .068, .066, .065], [.44, .055, .055, .055], [.465, .02]], g), { fold: [.0035, 48, s, .1] }); solid(k, B, q, { ny: 26, na: 22 })
    if (!full) return; const S = fit == 'khoac' || fit == 'giap' ? M.steel : C.stitch; line(k, S, q, [[.0, out], [.15, out], [.3, out], [.42, out]], .0006, .0017, 20)
    if (fit == 'mu' || fit == 'tho') { const a = out + s * .08, w = .5; sheet(k, B, q, { y: [.16, .31], a: [a - w, a + w], o: [-.002, .017], ny: 5, na: 8 }); sheet(k, B, q, { y: [.152, .2], a: [a - w - .05, a + w + .05], o: [0, .023], ny: 3, na: 8 }); line(k, C.stitch, q, [[.204, a - w], [.304, a - w + .05], [.304, a + w - .05], [.204, a + w]], .0175, .0017, 24); line(k, C.stitch, q, [[.194, a - w], [.194, a], [.194, a + w]], .0235, .0016); k.ball(q.at(.185, a, .0235), .0062, M.metal, [1, 1, .6]) }
    if (fit == 'giap') { sheet(k, C.ink, q, { y: [.02, .36], a: [out - .35, out + .35], o: [-.002, .0045], ny: 10, na: 4 }); sheet(k, M.white, q, { y: [.08, .3], a: [out - .09, out + .09], o: [0, .007], ny: 8, na: 2 }) }
  },
  sh(k, fit, s, nu) {
    const g = nu ? .93 : 1, out = -s * PI / 2, B = { mu: C.denim, khoac: C.ink, thun: C.jeans, tho: C.cargo, giap: PH.top }[fit], q = new Surf(tubeR(fit == 'giap' ? [[-.05, .03], [-.03, .057], [.01, .066, .063], [.1, .062, .07], [.2, .056, .062], [.24, .054, .057], [.26, .04]] : [[-.05, .03], [-.03, .057], [.01, .068, .066, .064], [.1, .066, .07, .065], [.22, .065, .067, .063], [.3, .067, .067, .065], [.338, .071, .07, .067], [.36, .062, .062, .06], [.366, .045]], g), { fold: fit == 'giap' ? undefined : [.0052, 66, s, .2] }); solid(k, B, q, { ny: 30, na: 22 })
    if (fit == 'giap') { solid(k, C.ink, new Surf(tubeR([[.19, .066, .068], [.21, .068, .07], [.33, .056, .058], [.41, .052, .054]])), { ny: 8, na: 20 }); sheet(k, C.ink, q, { y: [-.035, .075], a: [-.75, .75], o: [-.002, .014], ny: 7, na: 7 }); sheet(k, M.white, q, { y: [-.01, .04], a: [-.3, .3], o: [0, .018], ny: 3, na: 4 }); return }
    if (!full) return; line(k, C.stitch, q, [[0, out], [.12, out], [.25, out], [.35, out]], .0006, .0017, 20); line(k, C.stitch, q, [[.0, -.9], [.02, 0], [.0, .9]], .001, .0017); line(k, C.stitch, q, [[.075, -.9], [.06, 0], [.075, .9]], .001, .0017)
  },
  // cổ chân là gốc, đế giày ở -0,088
  foot(k, fit, s, nu) {
    const g = nu ? .9 : 1, boot = fit == 'tho' || fit == 'khoac' || fit == 'giap', U = { mu: C.shoe, thun: PH.top, tho: C.boot, khoac: C.ink, giap: C.ink }[fit], so = boot ? C.ink : C.sole
    // dựng mũi giày theo các lát cắt dọc x: [x, nửa ngang, đáy, đỉnh]
    const loft = (L, m, p = 2.8) => { const na = num(18), P = [], R = L.map(([x, w, y0, y1]) => Array.from({ length: na }, (_, j) => { const a = j / na * 2 * PI, c = Math.cos(a), q = Math.sin(a), e = 2 / p; return [x * g, (y0 + y1) / 2 + (y1 - y0) / 2 * Math.sign(q) * Math.abs(q) ** e, w * g * Math.sign(c) * Math.abs(c) ** e] })); for (let i = 0; i < R.length - 1; i++) for (let j = 0; j < na; j++) { const J = (j + 1) % na; quad(P, R[i][j], R[i + 1][j], R[i + 1][J], R[i][J]) } for (let j = 1; j < na - 1; j++) P.push(...R[0][0], ...R[0][j], ...R[0][j + 1], ...R.at(-1)[0], ...R.at(-1)[j + 1], ...R.at(-1)[j]); k.add(geo(P), m) }
    loft([[-.088, .018, -.084, -.062], [-.082, .034, -.088, -.054], [-.05, .043, -.088, -.053], [0, .043, -.088, -.055], [.05, .047, -.088, -.056], [.1, .053, -.088, -.056], [.145, .049, -.088, -.053], [.172, .034, -.086, -.052], [.184, .014, -.08, -.056]], so, 4)
    loft([[-.078, .02, -.065, .0], [-.07, .034, -.066, .03], [-.04, .041, -.066, .04], [0, .042, -.066, .036], [.03, .043, -.066, .018], [.06, .046, -.066, -.004], [.1, .048, -.066, -.022], [.14, .043, -.064, -.032], [.165, .03, -.062, -.04], [.176, .012, -.058, -.05]], U, 2.5)
    const A = new Surf([[-.02, -.022, .05, .05, .04], [.03, -.022, .052, .05, .043], [.075, -.018, .055, .052, .046], [.084, -.018, .048, .046, .04]].map(q => q.map((x, i) => i > 1 ? x * g : x))); solid(k, U, A, { ny: 6, na: 20 })
    if (!full) return
    if (!boot) {
      loft([[.005, .012, .01, .085], [.02, .024, .01, .1], [.034, .024, -.01, .096], [.05, .022, -.03, .045], [.075, .02, -.04, .006]], C.strap, 2.6); sheet(k, C.strap, A, { y: [.045, .07], a: [0, 2 * PI], o: [0, .0055], ny: 2, na: 22 }); k.box([-.015, .057, -s * .052 * g], [.022, .028, .008], M.metal)
      for (let i = 0; i < 4; i++) { const x = .04 + i * .019, y = .034 - i * .0165; k.both(z => k.tube([[x * g, y - .008, z * .03 * g], [(x + .006) * g, y + .004, 0], [(x + .014) * g, y - .018, -z * .03 * g]], .0034, C.ink, 8)) }
      k.both(z => { k.panel([[-.02, -.05], [.015, -.05], [.045, .0], [.028, .006]], .006, C.strap, { smooth: 0, z: z * .0435 * g, bevel: .002 }) }); loft([[.118, .047, -.064, -.024], [.142, .044, -.063, -.029], [.166, .031, -.061, -.037], [.179, .012, -.057, -.048]], U == C.shoe ? C.ink : C.sole, 2.5)
    } else { for (let i = 0; i < 3; i++) k.both(z => k.tube([[(.04 + i * .019) * g, .024 - i * .016, z * .028 * g], [(.048 + i * .019) * g, .034 - i * .016, 0], [(.054 + i * .019) * g, .014 - i * .016, -z * .028 * g]], .0035, fit == 'giap' ? M.metal : C.belt, 8)); if (fit == 'giap') k.box([.11, -.03, -s * .044], [.05, .02, .012], M.white) }
  },
}

/* ---------- ráp người ---------- */
const parts = new Map()
function part(key, make, ol) { key = (full ? '' : 'gon ') + key; if (!parts.has(key)) { const k = new Kit(), g = new T.Group(); k.d = new Kit(); make(k); g.add(k.build(true, ol), k.d.build(false, 0)); parts.set(key, g) } return parts.get(key) }
// Xoá bộ nhớ dùng chung là không cần: số kiểu có hạn.
export function makeHero(o) {
  const keep = full; full = !o.gon; const fit = PARTS && ['mu', 'thun', 'tho', 'khoac', 'giap'].includes(o.outfit) ? o.outfit : 'mu', nu = (o.dang ?? (o.hair == 'duoi' || o.hair == 'bob' ? 'nu' : 'nam')) == 'nu', hel = o.helmet ?? 'khong'
  const hc = new T.Color(o.hairC), own = new Map([[PH.hair, mat(o.hairC, .2)], [PH.hair2, mat(hc.clone().lerp(new T.Color(0x8fa4d8), .16).getHex(), .24)], [PH.skin, mat(o.skin)], [PH.top, mat(o.top, .06)], [PH.shell, mat(o.shell ?? 0xffd23f, .5)]])
  const use = g => { const c = g.clone(); c.traverse(q => { if (own.has(q.material)) q.material = own.get(q.material) }); return c }
  const root = new T.Group(), torso = new T.Group(), head = new T.Group(); root.add(torso); torso.add(head); head.position.set(.01, .487, 0)
  torso.add(use(part(`than ${fit} ${nu}`, k => torsoKit(k, fit, nu), .0036))); const hk = hel == 'khong' ? 'khong' : hel == 'nua' ? 'nua' : 'kin'
  head.add(use(part(`dau ${o.hair} ${hk} ${nu}`, k => headKit(k, o.hair, hk, nu), .0026)), faceMesh({ hairC: o.hairC, skin: o.skin, nu, mood: o.mood ?? 'nghiem', old: !!o.old, iris: o.iris }))
  if (hel != 'khong') { const h = use(part(`mu ${hel}`, k => helmetKit(k, hel), .0036 / HS)); h.scale.setScalar(HS); h.position.set(-.006, .182 - .225 * HS, 0); head.add(h) }
  const limbs = [1, -1].map(s => { const L = { s }; for (const n of ['ua', 'fa', 'th', 'sh', 'foot']) { L[n] = use(part(`${n} ${fit} ${s} ${nu}`, k => PARTS[n](k, fit, s, nu), .0036)); root.add(L[n]) } L.hand = new T.Group(); for (const f of [0, 1]) L.hand.add(use(part(`tay ${fit == 'giap'} ${s} ${nu} ${f}`, k => PARTS.hand(k, fit, s, nu, f), .0026))); root.add(L.hand); return L })
  full = keep; root.userData = { torso, head, limbs, nu }; return root
}

/* ---------- dáng ---------- */
const X = V(), Y = V(), K = V(), E = V(), P = V(), Zx = V(), Mx = new T.Matrix4()
// đặt một khúc: gốc ở a, trục y về phía dir, mặt trước quay về fwd
function aim(g, a, dir, fwd) { Y.copy(dir).normalize(); X.copy(fwd).addScaledVector(Y, -fwd.dot(Y)); X.lengthSq() < 1e-8 && X.set(1, 0, 0); X.normalize(); Zx.crossVectors(X, Y); Mx.makeBasis(X, Y, Zx); g.position.copy(a); g.quaternion.setFromRotationMatrix(Mx) }
const D1 = V(), D2 = V(), F = V()
function ik(a, t, pole, l1, l2, m1, m2, flip) {
  const d = D1.copy(t).sub(a), len = Math.min(d.length(), (l1 + l2) * .9985); d.normalize(); const m = (l1 * l1 - l2 * l2 + len * len) / (2 * len), h = Math.sqrt(Math.max(0, l1 * l1 - m * m)); P.copy(pole).addScaledVector(d, -pole.dot(d)).normalize()
  K.copy(a).addScaledVector(d, m).addScaledVector(P, h); E.copy(a).addScaledVector(d, len); F.copy(P).multiplyScalar(flip ? -1 : 1); aim(m1, a, D2.copy(K).sub(a), F); F.copy(P).multiplyScalar(flip ? -1 : 1); aim(m2, K, D2.copy(E).sub(K), F); return E.clone()
}
const AX = V(0, 0, 1), SH = .402, GX = .88, GY = -.47
// r: dáng ngồi của xe (null là đứng). m: {walk: 0..1, phase, act: 'luc' | 'cau' | 'vay' | 'chuT' | '', turn}
export function pose(h, r, t, m = {}) {
  const { torso, head, limbs, nu } = h.userData, br = Math.sin(t * 2) * .004, w = r ? 0 : m.walk || 0, ph = m.phase || 0, act = r ? '' : m.act || '', run = w * w, zs = nu ? .147 : .165
  const low = act == 'luc' ? .4 : 0, hip = r ? V(r.hip[0], r.hip[1] + br * .4, 0) : V(-low * .35, .914 - low - .05 * run + Math.abs(Math.cos(ph)) * .055 * w, 0); let lean = r ? r.lean : act == 'luc' ? .78 : act == 'cau' ? .06 : .17 * run
  const wrist = r && V(r.grip[0] - .085 * GX, r.grip[1] - .085 * GY + .03, 0)
  if (r) for (let i = 0; i < 40; i++) { const c = Math.cos(lean), s = Math.sin(lean); if (Math.hypot(hip.x + SH * s - wrist.x, hip.y + SH * c - wrist.y, r.grip[2] - zs) < (LEN.ua + LEN.fa) * .965) break; lean += .025 }
  torso.position.copy(hip); torso.rotation.set(0, Math.sin(ph) * .16 * w, -lean); head.rotation.set(Math.sin(t * .7) * .03 * (1 - w), (act == 'chuT' ? 0 : Math.sin(t * .5) * .16 * (r ? .15 : 1 - w)) + (m.turn || 0), lean * .86 + Math.sin(t * 1.1) * .015)
  for (const l of limbs) {
    const s = l.s, sw = Math.sin(ph + (s > 0 ? 0 : PI)), sh = V(0, SH + br, s * zs).applyAxisAngle(AX, -lean).add(hip), hp = V(0, -.012, s * .083).add(hip), wave = act == 'vay' && s > 0, grip = !!r || act == 'cau', fist = grip || w > .85 && !wave
    const gt = r ? V(wrist.x, wrist.y, s * r.grip[2]) : wave ? V(.1, 1.6, .4 + Math.sin(t * 9) * .06) : act == 'luc' ? V(.4 + Math.sin(t * 14 + s) * .07, .42 + Math.cos(t * 11 + s * 2) * .07, s * .13) : act == 'cau' ? V(s > 0 ? .3 : .46, (s > 0 ? .95 : 1.05) + br * 2 + (m.pull || 0) * .14, s * .03 + .03) : act == 'chuT' ? V(0, hip.y + SH, s * .8)
      : V(.03 - sw * (.16 + .16 * run) * w + .14 * run, hip.y - .078 + br + .2 * run - sw * .07 * run, s * (.232 - .03 * run))
    const e = ik(sh, gt, r ? V(-.35, -.8, s * .55) : wave ? V(-.2, -1, .9) : act == 'cau' ? V(-.3, -1, s * .8) : act == 'chuT' ? V(-1, -.15, 0) : V(-1, -.15, s * .35), LEN.ua, LEN.fa, l.ua, l.fa, true)
    const H = l.hand; H.children[0].visible = !fist; H.children[1].visible = fist
    if (grip) aim(H, e, V(GX, r ? GY : .5, 0), V(0, 0, -s)); else if (wave) aim(H, e, V(0, 1, .25 * Math.sin(t * 9)), V(0, 0, -s)); else if (act == 'chuT') aim(H, e, V(0, 0, s), V(1, 0, 0)); else if (act == 'luc') aim(H, e, V(.6, -.8, 0), V(0, 0, -s)); else aim(H, e, D2.set(0, 1, 0).applyQuaternion(l.fa.quaternion).clone(), V(1, .2, 0))
    const ft = r ? (m.foot && s < 0 ? V(r.peg[0] + .02, .088, -.31) : V(r.peg[0] - .05, r.peg[1] + .1, s * r.peg[2])) : act == 'luc' ? V(s > 0 ? .2 : -.16, .088 + (s > 0 ? 0 : .03), s * .13) : V(sw * (.2 + .2 * run) * w, .088 + Math.max(0, Math.cos(ph + (s > 0 ? 0 : PI))) * (.09 + .15 * run) * w + Math.max(0, -sw) * .07 * run, s * (act == 'chuT' ? .13 : .1))
    const f = ik(hp, ft, V(1, r ? .3 : 0, s * (r ? .22 : .1)), LEN.th, LEN.sh, l.th, l.sh); l.foot.position.copy(f); l.foot.rotation.set(0, -s * (r ? .08 : .2) * (1 - w), r ? 0 : act == 'luc' && s < 0 ? -.5 : Math.min(0, sw) * .7 * w + Math.max(0, sw) * .2 * w)
  }
}
