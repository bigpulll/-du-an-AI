// Đồ dựng cảnh dùng chung: màu, bảng hiệu, nhà, cây, bầu trời, ánh sáng, dấu nâng cấp trên xe.
import { T, PI, V, mat, M, Kit, makeBike } from './models.js'
const cache = new Map()
export const col = (c, gloss = 0) => { const k = c + '_' + gloss; if (!cache.has(k)) cache.set(k, mat(c, gloss)); return cache.get(k) }
const glowC = new Map()
export const glow = c => { if (!glowC.has(c)) glowC.set(c, new T.MeshBasicMaterial({ color: c })); return glowC.get(c) }
export const rng = seed => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
export function paint(w, h, f) { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.anisotropy = 4; return t }
export const FONT = '"Baloo 2","Trebuchet MS",sans-serif'

export function sign(text, w, h, { bg = '#d8352a', ink = '#fff', lit = false, double = false } = {}) {
  const t = paint(Math.round(Math.min(1024, 200 * w / h)), 200, (g, W, H) => {
    g.fillStyle = bg; g.fillRect(0, 0, W, H); g.strokeStyle = ink; g.lineWidth = 7; g.strokeRect(13, 13, W - 26, H - 26); g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle'
    let s = 116; do { g.font = `800 ${s}px ${FONT}`; s -= 4 } while (g.measureText(text).width > W - 60 && s > 20); if (lit) { g.shadowColor = ink; g.shadowBlur = 26 } g.fillText(text, W / 2, H / 2 + 9)
  })
  return new T.Mesh(new T.PlaneGeometry(w, h), lit ? new T.MeshBasicMaterial({ map: t, side: double ? 2 : 0 }) : new T.MeshLambertMaterial({ map: t, side: double ? 2 : 0 }))
}
export const put = (o, x, y, z, ry = 0) => { o.position.set(x, y, z); o.rotation.y = ry; return o }

// Khối ít mặt cho cây cối, sắt vụn.
const blob = (k, p, r, m, s = [1, 1, 1], rot = [0, 0, 0]) => k.add(new T.IcosahedronGeometry(r, 1), m, p, rot, s)
export function tree(k, x, z, s = 1, c = 0x4f9a4a) { k.rod([x, 0, z], [x + .1 * s, 1.9 * s, z], .13 * s, col(0x7a4a2c), .09 * s); blob(k, [x, 2.7 * s, z], .95 * s, col(c)); blob(k, [x + .7 * s, 2.3 * s, z + .3 * s], .65 * s, col(c)); blob(k, [x - .6 * s, 2.35 * s, z - .25 * s], .7 * s, col(c)); blob(k, [x + .05 * s, 3.4 * s, z + .1 * s], .6 * s, col(0x6db65a)) }
export function pole(k, x, z, h = 6.4, arm = 1) { k.rod([x, 0, z], [x, h, z], .13, col(0xa9a79f), .1); k.box([x, h - .5, z], [.1, .1, 1.9], col(0x6b5b4a)); if (arm) k.rod([x, h - 1.4, z], [x, h - 1.1, z + arm * 1.5], .05, M.steel).box([x, h - 1.12, z + arm * 1.7], [.3, .12, .6], M.steel) }
export function wires(k, pts) { for (let i = 0; i + 1 < pts.length; i++) for (const o of [-.8, 0, .8]) { const a = pts[i], b = pts[i + 1]; k.add(new T.TubeGeometry(new T.CatmullRomCurve3([V(a[0], a[1], a[2] + o), V((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - .7, (a[2] + b[2]) / 2 + o), V(b[0], b[1], b[2] + o)]), 8, .025, 3), M.black) } }

// Nhà ống. Mặt tiền quay theo hướng face (1 là +z, -1 là -z).
export function house(k, o, night = false) {
  const { x, z, w, d, floors: f, col: c, face, n } = o, H = 3.1, h = f * H + .5, zf = z + face * d / 2, wall = col(c), trim = col(0xfdf6e6), glass = night ? glow(n % 3 ? 0xffd77a : 0x8fe0ff) : col(0x3f6f96, .4), dark = col(0x4b3a35)
  k.box([x, h / 2, z], [w - .1, h, d], wall).box([x, h + .12, z], [w + .15, .3, d + .3], trim)
  const shut = [0x3f86c6, 0x3b9b7a, 0xb9533f, 0x8a8f98][n % 4]; k.box([x, 1.35, zf], [w * .72, 2.7, .16], col(shut)); for (let i = 0; i < 5; i++) k.box([x, .35 + i * .52, zf + face * .09], [w * .7, .05, .04], dark)
  const aw = [0xe8402c, 0x2b7a9b, 0xf4b52a, 0x3b9b7a][(n * 7) % 4]; for (let i = 0; i < 6; i++) k.box([x - w * .42 + (i + .5) * w * .14, 2.95, zf + face * .7], [w * .14, .1, 1.5], i % 2 ? trim : col(aw), [face * .28, 0, 0])
  for (let fl = 1; fl < f; fl++) {
    const y = fl * H, m = w > 7 ? 3 : 2
    for (let i = 0; i < m; i++) { const wx = x + (i - (m - 1) / 2) * w / m * .9, lit = !night || (n * 5 + fl * 3 + i) % 4; k.box([wx, y + 1.6, zf], [1.25, 1.5, .14], trim).box([wx, y + 1.6, zf + face * .05], [1.02, 1.26, .12], lit ? glass : dark); if (!night) k.box([wx, y + 1.6, zf + face * .1], [.07, 1.26, .08], trim) }
    if ((n + fl) % 2) { k.box([x, y + .5, zf + face * .5], [w * .86, .14, 1], trim); for (let i = 0; i < 9; i++) k.rod([x - w * .41 + i * w * .1025, y + .55, zf + face * .95], [x - w * .41 + i * w * .1025, y + 1.25, zf + face * .95], .025, dark); k.box([x, y + 1.28, zf + face * .95], [w * .84, .07, .07], dark); if (n % 2) blob(k, [x + w * .3, y + .95, zf + face * .6], .34, col(0x4f9a4a)) }
  }
  if (n % 3 == 0) { k.add(new T.CylinderGeometry(.75, .75, 1.3, 14), M.metal, [x + w * .2, h + 1.3, z], [0, 0, PI / 2]); for (const s of [-.5, .5]) k.box([x + w * .2 + s, h + .6, z], [.1, 1, .9], M.steel) }
}
export function crate(k, x, z, s = .7, y = 0, r = 0, c = 0xc08a4e) { k.box([x, y + s / 2, z], [s, s, s], col(c), [0, r, 0]); for (const q of [.08, .92]) k.box([x, y + s * q, z], [s * 1.06, s * .13, s * 1.06], col(0x8d5f31), [0, r, 0]) }
export function tires(k, x, z, n = 4) { for (let i = 0; i < n; i++) k.add(new T.TorusGeometry(.4, .16, 8, 18), M.rubber, [x + (i % 2) * .07, .16 + i * .3, z], [PI / 2, 0, 0]) }
export function wreck(k, x, y, z, c, r = 0) {                        // xác ô tô bẹp
  const q = new T.Matrix4().makeRotationY(r), at = (a, b, e) => { const v = V(a, b, e).applyMatrix4(q); return [x + v.x, y + v.y, z + v.z] }
  k.box(at(0, .5, 0), [3.7, .62, 1.6], col(c, .15), [0, r, 0]).box(at(-.15, 1, 0), [1.9, .5, 1.4], col(c, .15), [0, r, 0]).box(at(-.15, 1, 0), [1.95, .34, 1.2], col(0x3a4654), [0, r, 0]).box(at(-.15, 1, 0), [1.6, .34, 1.45], col(0x3a4654), [0, r, 0])
  k.box(at(1.86, .5, 0), [.06, .2, 1.3], M.steel, [0, r, 0]); for (const a of [-1.15, 1.15]) for (const s of [-.8, .8]) k.add(new T.CylinderGeometry(.3, .3, .16, 12), M.rubber, at(a, .22, s), [PI / 2, 0, r])
}
export { blob }

export const gradient = (...c) => paint(4, 256, (g, w, h) => { const q = g.createLinearGradient(0, 0, 0, h); c.forEach((x, i) => q.addColorStop(i / (c.length - 1), x)); g.fillStyle = q; g.fillRect(0, 0, w, h) })
export function lights(sc, { amb = 0xfff0e0, a = .42, sun = 0xffffff, s = .72, dir = [12, 24, 14], span = 22 } = {}) {
  sc.add(new T.AmbientLight(amb, a)); const L = new T.DirectionalLight(sun, s); L.castShadow = true; L.shadow.mapSize.set(2048, 2048); Object.assign(L.shadow.camera, { left: -span, right: span, top: span, bottom: -span, near: 1, far: 90 }); L.shadow.bias = -.0008; L.shadow.normalBias = .03
  sc.add(L, L.target); const q = V(...dir).normalize().multiplyScalar(40)
  const go = (x, z) => { const g = 1; x = Math.round(x / g) * g; z = Math.round(z / g) * g; L.target.position.set(x, 0, z); L.position.set(x + q.x, q.y, z + q.z) }; go(0, 0); return go
}
export const ground = (sc, w, d, m, y = 0, x = 0, z = 0) => { const g = new T.Mesh(new T.PlaneGeometry(w, d), m); g.rotation.x = -PI / 2; g.position.set(x, y, z); g.receiveShadow = true; sc.add(g); return g }
export const noise = (base, spots, n = 260, size = 256) => { const r = rng(91), t = paint(size, size, (g, w, h) => { g.fillStyle = base; g.fillRect(0, 0, w, h); for (let i = 0; i < n; i++) { g.fillStyle = spots[i % spots.length]; const s = 2 + r() * 9; g.beginPath(); g.ellipse(r() * w, r() * h, s, s * .6, r() * 3, 0, 7); g.fill() } }); t.wrapS = t.wrapT = T.RepeatWrapping; return t }
// Vệt sáng đèn trên mặt đường.
const spotTex = paint(64, 64, (g, w) => { const q = g.createRadialGradient(w / 2, w / 2, 1, w / 2, w / 2, w / 2); q.addColorStop(0, 'rgba(255,255,255,.9)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, w, w) })
export const pool = (c, w, d = w, o = .5) => { const m = new T.Mesh(new T.PlaneGeometry(w, d), new T.MeshBasicMaterial({ map: spotTex, color: c, transparent: true, opacity: o, blending: T.AdditiveBlending, depthWrite: false })); m.rotation.x = -PI / 2; return m }

// Mũi tên chỉ việc cần làm.
export function beacon() { const g = new T.Group(), m = glow(0xffd23f), a = new T.Mesh(new T.ConeGeometry(.42, .8, 4), m), b = new T.Mesh(new T.ConeGeometry(.52, .98, 4), new T.MeshBasicMaterial({ color: 0x1a1420, side: T.BackSide })); a.rotation.x = b.rotation.x = PI; const r = new T.Mesh(new T.RingGeometry(.9, 1.15, 32), new T.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: .8, side: 2 })); r.rotation.x = -PI / 2; r.position.y = .06; const t = new T.Group(); t.add(a, b); g.add(t, r); g.userData.tick = time => { t.position.y = 3.1 + Math.sin(time * 3) * .2; t.rotation.y = time * 1.6; r.scale.setScalar(1 + .1 * Math.sin(time * 3)) }; return g }

// Xe của người chơi: linh kiện càng xịn càng thấy rõ trên xe.
export const LEVEL = [0, 0xb9c0ca, 0x39c6ff, 0xffc21f, 0xff5fc4], tier = p => p ? p.rare ? 4 : p.lvl : 0
export function dressBike(bike, paintColor) {
  const g = makeBike(bike.id, paintColor ?? bike.paint), { wheels, tilt, eng, sus } = g.userData, s = bike.slots, k = new Kit(), m = t => col(LEVEL[t], .5)
  const te = tier(s.engine), tc = tier(s.clutch), tb = tier(s.brake), tt = tier(s.tire), ts = tier(s.susp), F = wheels[1], R = wheels[0]
  if (tt > 1) for (const w of wheels) for (const z of [-1, 1]) w.g.add(new T.Mesh(new T.TorusGeometry(w.r * .87, .011, 6, 40), m(tt))).children.at(-1).position.z = z * .045
  if (tb > 1) for (const z of [-.075, .075]) { const d = new T.Mesh(new T.RingGeometry(F.r * .28, F.r * .56, 28), col(LEVEL[tb], .5).clone()); d.material.side = 2; d.position.z = z; F.g.add(d) }
  if (te > 1) { k.add(new T.TorusGeometry(.078, .015, 8, 24), m(te), eng); k.ball(eng, .032, m(te), [1, 1, .6]) }
  if (tc > 1) for (const z of [-.07, .07]) k.add(new T.TorusGeometry(.075, .014, 8, 24), m(tc), [R.g.position.x, R.r, z])
  if (ts > 1) { const [[ax, ay], [bx, by], z] = sus, a = -Math.atan2(bx - ax, by - ay); for (const q of z ? [-z, z] : [0]) for (let i = 0; i < 5; i++) k.add(new T.TorusGeometry(.037, .01, 6, 16), m(ts), [ax + (bx - ax) * i / 4, ay + (by - ay) * i / 4, q], [PI / 2, a, 0]) }
  tilt.add(k.build(false)); return g
}
export function spin(g, v, dt) { for (const w of g.userData.wheels) w.g.rotation.z -= v * dt / w.r }
