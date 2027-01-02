// Gara kiểu xưởng độ: khung nhà (tường, mái dàn thép, cửa sổ cao) và các món máy móc, bảng hiệu đi kèm.
// Tên hãng trên bảng hiệu do game tự đặt, không dùng tên hay logo có thật.
import { T, PI, V, M, Kit } from './models.js'
import { col, glow, rng, paint, tires, crate } from './world.js'

const FONT = "'Baloo 2', sans-serif", DARK = 0x4a4e56, GREY = 0x8b929c, BLUE = 0x2368c4, ORANGE = 0xf2591f, RED = 0xc42a22
export const ROOM_H = 7
const css = n => '#' + n.toString(16).padStart(6, '0')
const pic = (w, h, W, H, draw, x = 0, y = 0, z = 0) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshLambertMaterial({ map: paint(W, H, draw) })); m.position.set(x, y, z); return m }
const cyl = (k, r1, r2, h, c, p, n = 20, r) => k.add(new T.CylinderGeometry(r1, r2, h, n), typeof c == 'number' ? col(c) : c, p, r)
const ring = (k, r, t, c, p, rot = [PI / 2, 0, 0], n = 24) => k.add(new T.TorusGeometry(r, t, 8, n), typeof c == 'number' ? col(c) : c, p, rot)
const wheel = (k, x, y, z, r = .06) => { k.disc([x, y, z], r, .05, M.black, 14).disc([x, y, z], r * .45, .06, M.steel, 10) }
const text = (x, t, a, b, s, max, c, { it = 0, al = 'center' } = {}) => { do x.font = `${it ? 'italic ' : ''}800 ${s}px ${FONT}`; while (x.measureText(t).width > max && (s -= 2) > 10); x.textAlign = al; x.textBaseline = 'middle'; x.fillStyle = c; x.fillText(t, a, b + s * .07) }
const poly = (x, c, ...p) => { x.fillStyle = c; x.beginPath(); p.forEach(q => x.lineTo(...q)); x.fill() }, dot = (x, a, b, r, c) => { x.fillStyle = c; x.beginPath(); x.arc(a, b, r, 0, 7); x.fill() }
const fill = (x, w, h, c) => { x.fillStyle = c; x.fillRect(0, 0, w, h) }

/* ---------- bảng hiệu ---------- */
const STRIP = {                                            // dải bảng trên mép gác lửng, 690 x 96
  xe: (x, w, h) => { fill(x, w, h, '#1b1e26'); text(x, 'XE CỦA BẠN', w / 2, h / 2, 62, w - 60, '#ffd23f') },
  grippax: (x, w, h) => { fill(x, w, h, '#14161b'); poly(x, '#d8352a', [40, h - 18], [78, 18], [112, 18], [74, h - 18]); text(x, 'GRIPPAX', w / 2 + 40, h / 2, 74, w - 190, '#fff', { it: 1 }) },
  maxelon: (x, w, h) => { fill(x, w, h, '#ffd21f'); text(x, 'MAXELON', w / 2, h / 2, 78, w - 70, '#153f9c', { it: 1 }) },
  ban: (x, w, h) => { fill(x, w, h, '#c42a22'); text(x, 'KHU TRƯNG BÀY', w / 2, h / 2, 66, w - 50, '#fff') },
  kyotara: (x, w, h) => { fill(x, w, h, '#14161b'); poly(x, '#d8352a', [34, 16], [66, 16], [84, 44], [102, 16], [134, 16], [98, 62], [98, h - 14], [70, h - 14], [70, 62]); text(x, 'KYOTARA', w / 2 + 62, h / 2, 68, w - 210, '#fff') },
  torvano: (x, w, h) => { fill(x, w, h, '#153f9c'); for (let i = 0; i < 3; i++) poly(x, '#ffd21f', [30 + i * 12, 24 + i * 18], [130, 24 + i * 18], [122, 36 + i * 18], [38 + i * 12, 36 + i * 18]); text(x, 'TORVANO', w / 2 + 60, h / 2, 72, w - 210, '#fff') },
}
const star = (x, a, b, r, c) => { x.fillStyle = c; x.beginPath(); for (let i = 0; i < 10; i++) { const t = -PI / 2 + i * PI / 5, q = i % 2 ? r * .42 : r; x.lineTo(a + Math.cos(t) * q, b + Math.sin(t) * q) } x.fill() }
const SIGN = {                                             // [rộng, cao, hình]
  h_tuning: [2.3, .72, (x, w, h) => { fill(x, w, h, '#14161b'); for (let i = 0; i < 4; i++) poly(x, '#fff', [18, 48 + i * 22], [w * .3 - i * 18, 48 + i * 22], [w * .3 - 8 - i * 18, 56 + i * 22], [18, 56 + i * 22]); text(x, 'TUNING', w * .58, h / 2, 108, w * .72, '#fff', { it: 1 }) }],
  h_solaro: [1.3, 1.9, (x, w, h) => { fill(x, w, h, '#fdfbf4'); const a = w / 2, b = h * .42; for (let i = 0; i < 9; i++) { const t = PI + i * PI / 8; poly(x, i % 2 ? '#f2a71b' : '#e23a24', [a, b + 40], [a + Math.cos(t - .17) * 150, b + 40 + Math.sin(t - .17) * 165], [a + Math.cos(t + .17) * 150, b + 40 + Math.sin(t + .17) * 165]) } x.fillStyle = '#ffd21f'; x.beginPath(); x.arc(a, b + 40, 74, PI, 0); x.fill(); x.fillStyle = '#e23a24'; x.fillRect(a - 140, b + 46, 280, 20); text(x, 'SOLARO', a, h * .8, 84, w - 50, '#e23a24'); text(x, 'DẦU NHỚT', a, h * .91, 32, w - 60, '#5a5d63') }],
  h_stellaro: [1.15, 1.25, (x, w, h) => { fill(x, w, h, '#14161b'); dot(x, w / 2, h * .41, 112, '#fff'); dot(x, w / 2, h * .41, 102, '#d8352a'); star(x, w / 2, h * .42, 80, '#fff'); text(x, 'STELLARO', w / 2, h * .87, 58, w - 30, '#fff') }],
  h_voltaro: [2.1, .95, (x, w, h) => { fill(x, w, h, '#14161b'); text(x, 'voltaro', w * .38, h / 2, 118, w * .6, '#fff'); poly(x, '#2f7fe0', [w * .74, 40], [w - 34, 24], [w - 46, h - 60], [w * .72, h - 36]); poly(x, '#e23a24', [w * .74, 40], [w * .87, 104], [w * .72, h - 36]); poly(x, '#fff', [w * .87, 62], [w * .81, 118], [w * .855, 118], [w * .83, 160], [w * .91, 100], [w * .865, 100]) }],
  h_fyrostar: [1.9, .5, (x, w, h) => { fill(x, w, h, '#d8352a'); x.strokeStyle = '#fff'; x.lineWidth = 5; x.strokeRect(9, 9, w - 18, h - 18); text(x, 'Fyrostar', w / 2, h / 2, 88, w - 60, '#fff', { it: 1 }) }],
  h_mirano: [1.3, 1, (x, w, h) => { fill(x, w, h, '#14161b'); for (const y of [34, h - 46]) poly(x, '#ffd21f', [30, y], [w - 62, y], [w - 30, y + 6], [w - 62, y + 12], [30, y + 12]); text(x, 'mirano', w / 2, h * .47, 92, w - 50, '#fff'); text(x, 'VÔ LĂNG, TAY LÁI', w / 2, h * .7, 30, w - 60, '#ffd21f') }],
  h_torvano: [1.05, 2.5, (x, w, h) => { fill(x, w, h, '#153f9c'); x.fillStyle = '#ffd21f'; x.fillRect(0, h - 120, w, 120); x.save(); x.translate(w / 2, h * .41); x.rotate(-PI / 2); text(x, 'TORVANO', 0, 0, 132, h * .68, '#fff', { it: 1 }); x.restore(); text(x, 'LỐP XE', w / 2, h - 60, 68, w - 30, '#153f9c') }],
  h_piston: [1.25, 1.65, (x, w, h) => {                    // linh vật của gara: chú pít-tông cười
    fill(x, w, h, '#fdfbf4'); const a = w / 2, k = '#1c2340'; x.lineWidth = 7; x.strokeStyle = k; x.lineCap = x.lineJoin = 'round'; const rr = (X, Y, W, H, c) => { x.fillStyle = c; x.fillRect(X, Y, W, H); x.strokeRect(X, Y, W, H) }
    x.lineWidth = 22; x.beginPath(); x.moveTo(a - 70, 190); x.quadraticCurveTo(a - 150, 200, a - 128, 110); x.moveTo(a + 70, 200); x.quadraticCurveTo(a + 140, 230, a + 96, 282); x.stroke(); x.lineWidth = 7; dot(x, a - 128, 98, 21, '#fff'); x.stroke(); x.beginPath(); x.arc(a - 128, 98, 21, 0, 7); x.stroke(); dot(x, a + 90, 288, 21, '#fff'); x.beginPath(); x.arc(a + 90, 288, 21, 0, 7); x.stroke()
    rr(a - 24, 250, 48, 84, '#aeb6c2'); x.fillStyle = '#aeb6c2'; x.beginPath(); x.arc(a, 348, 40, 0, 7); x.fill(); x.stroke(); dot(x, a, 348, 17, '#fdfbf4'); x.beginPath(); x.arc(a, 348, 17, 0, 7); x.stroke(); rr(a - 78, 92, 156, 164, '#d5dbe3'); for (const y of [108, 126, 144]) { x.fillStyle = k; x.fillRect(a - 78, y, 156, 7) } for (const s of [-1, 1]) { x.fillStyle = '#fff'; x.beginPath(); x.ellipse(a + s * 28, 184, 18, 23, 0, 0, 7); x.fill(); x.stroke(); dot(x, a + s * 24, 188, 9, k) } x.beginPath(); x.arc(a, 208, 34, .25, PI - .25); x.stroke()
    text(x, 'CHÚ PÍT-TÔNG', a, h - 42, 50, w - 36, '#d8352a') }],
  camlua: [.72, 1, (x, w, h) => { fill(x, w, h, '#fdfbf4'); x.strokeStyle = '#d8352a'; x.lineWidth = 8; x.strokeRect(6, 6, w - 12, h - 12); const a = w / 2, b = h * .38; x.fillStyle = '#1c2340'; x.fillRect(a - 52, b - 2, 74, 15); x.fillStyle = '#f2591f'; x.fillRect(a + 26, b - 2, 15, 15); x.lineWidth = 5; x.strokeStyle = '#1c2340'; x.beginPath(); x.moveTo(a + 34, b - 10); x.quadraticCurveTo(a + 20, b - 26, a + 36, b - 40); x.stroke(); x.strokeStyle = '#d8352a'; x.lineWidth = 15; x.beginPath(); x.arc(a, b, 74, 0, 7); x.moveTo(a - 52, b - 52); x.lineTo(a + 52, b + 52); x.stroke(); x.fillStyle = '#d8352a'; x.fillRect(6, h - 84, w - 12, 78); text(x, 'CẤM LỬA', a, h - 46, 50, w - 30, '#fff') }],
}
const sign = ([w, h, f]) => (k, g) => { k.box([0, 0, .02], [w + .05, h + .05, .04], M.steel); g.add(pic(w, h, Math.round(w * 260), Math.round(h * 260), f, 0, 0, .046)) }

/* ---------- máy móc ---------- */
// Tủ đồ nghề nhiều ngăn kéo, đặt tại gốc [x, y, z].
function chest(k, x, y, z, w, h, d, c, n, wheels = true) {
  const b = wheels ? .12 : 0; if (wheels) for (const a of [-1, 1]) for (const e of [-1, 1]) wheel(k, x + a * (w / 2 - .09), y + .06, z + e * (d / 2 - .08)); k.box([x, y + b + h / 2, z], [w, h, d], col(c, .3)); const q = (h - .08) / n
  for (let i = 0; i < n; i++) { const Y = y + b + .04 + q * (i + .5); k.box([x, Y, z + d / 2 + .008], [w - .08, q - .025, .018], col(c, .5)).box([x, Y + q * .24, z + d / 2 + .03], [w - .2, .022, .026], M.metal) }
}
const box = (k, x, y, z, w, h, d, c) => { k.box([x, y + h / 2, z], [w, h, d], col(c)).box([x, y + h - .02, z], [w + .02, .04, d + .02], col(new T.Color(c).multiplyScalar(.8).getHex())) }
const drum = (k, x, y, z, c, r = .29, h = .86) => { cyl(k, r, r, h, c, [x, y + h / 2, z], 24); for (const q of [.02, .33, .64, .98]) ring(k, r + .004, .016, c, [x, y + h * q, z]); cyl(k, .045, .045, .03, M.steel, [x + .13, y + h + .01, z + .05], 10) }
// Động cơ rời hai xi lanh, cao khoảng .6.
function engine(k, x, y, z) {
  k.box([x, y + .17, z], [.52, .3, .36], M.metal).disc([x + .1, y + .18, z + .2], .13, .06, M.steel).disc([x - .15, y + .16, z + .2], .09, .05, M.black); for (const s of [-1, 1]) { for (let i = 0; i < 6; i++) k.box([x + s * (.08 + i * .028), y + .36 + i * .036, z], [.2, .016, .26], M.steel, [0, 0, -s * .6]); k.box([x + s * .3, y + .58, z], [.2, .08, .27], M.black, [0, 0, -s * .6]) } k.tube([[x - .32, y + .5, z + .14], [x - .42, y + .3, z + .2], [x - .2, y + .06, z + .24], [x + .3, y + .05, z + .24]], .028, M.steel)
}
const extinguisher = (k, x, y, z) => { cyl(k, .085, .085, .4, RED, [x, y, z], 18); k.ball([x, y + .2, z], .085, col(RED), [1, .6, 1]); cyl(k, .03, .03, .08, M.black, [x, y + .27, z], 10); k.box([x + .04, y + .32, z], [.14, .025, .04], M.black, [0, 0, .25]).tube([[x - .02, y + .29, z], [x - .13, y + .2, z + .03], [x - .12, y - .08, z + .04]], .014, M.black).box([x, y, z + .083], [.09, .14, .01], col(0xfdfbf4)) }

export const XUONG = {
  ...Object.fromEntries(Object.keys(SIGN).map(t => [t, sign(SIGN[t])])),
  // Cầu nâng hai trụ: xe máy nằm trên bàn sắt giữa hai trụ xanh, dưới sàn kẻ ô vàng.
  banxe(k, g, c) {
    const m = col(c, .3), d = col(new T.Color(c).multiplyScalar(.72).getHex(), .3), y = col(0xf2c230)
    for (const [x, z, w, e] of [[0, -1.05, 4.1, .09], [0, 1.25, 4.1, .09], [-2.005, .1, .09, 2.3], [2.005, .1, .09, 2.3]]) k.box([x, .008, z], [w, .012, e], y)
    k.box([0, .012, .86], [.9, .014, .34], col(0x33363c)); for (let i = 0; i < 9; i++) k.box([-.4 + i * .1, .02, .86], [.022, .012, .32], col(GREY)) // nắp cống
    for (const s of [-1, 1]) {
      const X = s * 1.68; k.box([X, .03, -.1], [.52, .06, .8], d).box([X + s * .1, 1.55, -.1], [.07, 3, .42], m).box([X, 1.55, -.3], [.27, 3, .06], m).box([X, 1.55, .1], [.27, 3, .06], m).box([X - s * .02, 1.5, -.1], [.1, 2.8, .2], col(0x2b2f37)).box([X, 3.07, -.1], [.36, .1, .5], d)
      k.box([X - s * .06, .46, -.1], [.3, .5, .34], d).box([X - s * .15, .3, .06], [.1, .07, .5], m); for (const e of [-1, 1]) { k.rod([X - s * .1, .33, -.1 + e * .12], [s * .98, .33, e * .3], .05, m).rod([s * .98, .26, e * .3], [s * .98, .39, e * .3], .06, M.black) } for (let i = 0; i < 4; i++) k.disc([X + [-.18, .18, -.18, .18][i], .07, -.1 + [-.33, -.33, .33, .33][i]], .001, .001, M.steel).ball([X + [-.18, .18, -.18, .18][i], .07, -.1 + [-.33, -.33, .33, .33][i]], .03, M.steel, [1, .6, 1])
      for (let i = 0; i < 4; i++) k.box([X, 1.1 + i * .09, .136], [.25, .045, .012], i % 2 ? M.black : y)
    }
    k.box([1.68, 1.75, .17], [.24, .34, .12], col(0xdfe3e8)).ball([1.63, 1.83, .235], .032, glow(0x39e06a)).ball([1.73, 1.83, .235], .032, glow(0xff4a3a)).box([1.68, 1.67, .235], [.13, .03, .02], M.black).tube([[1.68, 1.6, .18], [1.9, 1.2, .2], [1.92, .4, .2], [1.7, .05, .2]], .018, M.black).tube([[-1.68, 3.1, -.1], [-1.2, 3.02, -.1], [0, 2.98, -.1], [1.2, 3.02, -.1], [1.68, 3.1, -.1]], .02, M.black)
    k.box([0, .38, 0], [2.36, .07, .66], col(0x6b727d)).box([0, .42, 0], [2.3, .012, .6], M.metal); for (let i = 0; i < 11; i++) k.box([-1.05 + i * .21, .427, 0], [.03, .008, .56], col(0x7d848f)); for (const z of [-.33, .33]) k.box([0, .4, z], [2.36, .09, .03], m); k.box([1.2, .47, 0], [.05, .16, .3], m)
  },
  gaclung(k, g) {
    const W = 16.8, st = col(GREY), dk = col(DARK), R = rng(41)
    k.box([0, 3.04, 0], [W, .12, 2.1], col(0x6b7078)).box([0, 2.92, 1.02], [W, .44, .08], col(0x24272d)).box([0, 3.15, 1.02], [W, .05, .14], st); for (const z of [-.5, .4]) k.box([0, 2.9, z], [W, .16, .1], dk); for (let i = 0; i < 7; i++) k.box([-7.2 + i * 2.4, 2.86, 0], [.1, .2, 2], dk)
    for (const x of [-4.2, 1.2, 5.6]) k.box([x, 2.79, .72], [2.6, .07, .16], col(0xdfe3e8)).box([x, 2.75, .72], [2.5, .03, .11], glow(0xfffbe8))
    Object.values(STRIP).forEach((f, i) => g.add(pic(2.72, .37, 690, 96, f, -6.95 + i * 2.78, 2.92, 1.064)))
    // lan can, chừa chỗ cầu thang bên trái
    for (let x = -7.2; x < 8.4; x += 1.3) k.rod([x, 3.1, .98], [x, 4.06, .98], .026, st); for (const y of [3.42, 3.74, 4.06]) k.rod([-7.2, y, .98], [8.38, y, .98], y > 4 ? .034 : .02, st)
    // trên gác: kệ sắt, tủ, bàn, động cơ, phuy, tủ sắt
    const y = 3.1; for (let i = 0; i < 4; i++) k.box([-5.6, y + .14 + i * .5, -.68], [2.2, .05, .5], dk); for (const x of [-6.68, -4.52]) for (const z of [-.9, -.46]) k.rod([x, y, z], [x, y + 1.7, z], .03, dk)
    for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) { const x = -6.4 + j * .53, Y = y + .17 + i * .5; i == 2 && j < 2 ? ring(k, .17, .05, j ? RED : GREY, [x, Y + .22, -.66], [0, 0, 0]) : R() < .6 ? box(k, x, Y, -.68, .36, .24 + R() * .1, .34, [0xe3b72e, 0x2f7fc2, 0x3b9b7a, 0x9a5b33][Math.floor(R() * 4)]) : cyl(k, .1, .1, .28, [0xd8352a, 0xf2c230, 0x24272d][Math.floor(R() * 3)], [x, Y + .14, -.66], 16) } for (const [x, c] of [[-6.2, 0xb9c0ca], [-5.3, 0xd8352a]]) ring(k, .2, .055, c, [x, y + 1.72, -.68]); cyl(k, .11, .11, .3, 0xd8352a, [-4.8, y + 1.82, -.68])
    box(k, -3.75, y, -.66, .75, 1.15, .5, 0xe3b72e); k.box([-3.75, y + .55, -.4], [.02, .9, .02], M.black).box([-3.66, y + .62, -.4], [.04, .16, .03], M.steel)
    k.box([-1.2, y + .78, -.5], [3.2, .07, .75], col(0x9aa1ab)); for (const x of [-2.7, .3]) for (const z of [-.8, -.2]) k.box([x, y + .38, z], [.07, .76, .07], dk); k.box([-1.2, y + .2, -.5], [3, .04, .65], dk); engine(k, -.35, y + .82, -.5); box(k, -2.35, y + .82, -.55, .4, .2, .3, 0xd8352a); cyl(k, .07, .07, .3, 0xfdfbf4, [-1.75, y + .97, -.5], 14); cyl(k, .06, .06, .24, 0xd8352a, [-1.58, y + .94, -.42], 14); k.rod([-1.35, y + .84, -.3], [-1, y + .84, -.55], .016, M.metal); for (const x of [-2.1, -1.5, -.8]) box(k, x, y + .22, -.5, .45, .26, .4, [0x2f7fc2, 0x9a5b33, 0x3b9b7a][Math.round(x * 2 + 4) % 3])
    for (let i = 0; i < 4; i++) for (let j = 0; j < (i < 3 ? 2 : 1); j++) ring(k, .24, .105, 0x22252b, [1.15 + j * .68, y + .11 + i * .2, -.55]); drum(k, 2.75, y, -.6, 0x24272d, .27, .8); chest(k, 3.75, y, -.6, .95, .74, .48, RED, 4); chest(k, 3.75, y + .86, -.6, .86, .34, .42, RED, 2, false)
    for (let i = 0; i < 4; i++) { const x = 5 + i * .56; k.box([x, y + .9, -.72], [.54, 1.8, .46], col(0xaab1bb)); k.box([x, y + .9, -.485], [.47, 1.7, .02], col(0xbfc6cf)).box([x + .17, y + .95, -.465], [.03, .14, .02], M.black); for (const q of [1.38, 1.46, 1.54]) k.box([x, y + q, -.472], [.26, .025, .015], col(0x6b727d)) } box(k, 5.3, y + 1.8, -.7, .5, .26, .36, 0x9a5b33); box(k, 6.3, y + 1.8, -.7, .4, .2, .32, 0x2f7fc2); drum(k, 7.55, y, -.62, 0x2368c4, .27, .8)
  },
  cauthang(k, g) {
    const n = 13, L = 4.4, H = 3.1, st = col(GREY), dk = col(DARK), a = Math.atan2(H, L), len = Math.hypot(L, H), up = z => (L / 2 - z) / L * H; for (const x of [-.5, .5]) k.box([x, H / 2 - .02, 0], [.06, .24, len + .05], dk, [a, 0, 0])
    for (let i = 0; i < n; i++) { const z = L / 2 - (i + .5) * L / n, y = (i + 1) * H / n - .03; k.box([0, y, z], [.96, .05, .32], col(0x858c97)).box([0, y + .004, z + .152], [.96, .05, .022], col(0xb9c0ca)) }
    for (const x of [-.5, .5]) { for (let i = 0; i < 5; i++) { const z = L / 2 - .12 - i * (L - .24) / 4, y = up(z); k.rod([x, y, z], [x, y + .95, z], .026, st) } for (const h of [.5, .95]) k.rod([x, up(L / 2 - .12) + h, L / 2 - .12], [x, up(-L / 2 + .12) + h, -L / 2 + .12], h > .9 ? .034 : .02, st) }
  },
  maynen(k, g, c) {                                         // máy nén khí
    k.add(new T.CylinderGeometry(.21, .21, .8, 24), col(c, .3), [0, .34, 0], [0, 0, PI / 2]).ball([-.4, .34, 0], .21, col(c, .3), [.4, 1, 1]).ball([.4, .34, 0], .21, col(c, .3), [.4, 1, 1]); for (const z of [-.22, .22]) wheel(k, -.28, .11, z, .11); k.box([.32, .07, 0], [.06, .14, .3], M.black).box([0, .57, 0], [.72, .04, .32], M.black)
    k.box([-.16, .7, 0], [.28, .22, .24], col(BLUE)); for (let i = 0; i < 5; i++) k.box([-.16, .83 + i * .03, 0], [.24, .014, .2], M.steel); k.add(new T.CylinderGeometry(.11, .11, .3, 18), col(0x2f7fc2), [.2, .7, 0], [0, 0, PI / 2]).disc([-.16, .72, .16], .13, .03, M.black).disc([.2, .72, .15], .06, .03, M.black); k.rod([-.16, .85, .16], [.2, .78, .16], .01, M.black).rod([-.16, .59, .16], [.2, .66, .16], .01, M.black)
    k.tube([[.42, .5, 0], [.56, .72, 0], [.56, .86, 0], [.44, .92, 0]], .024, M.black).disc([.1, .5, .2], .045, .03, col(0xfdfbf4), 16).tube([[.3, .2, .2], [.5, .04, .34], [.2, .03, .46], [-.2, .03, .42], [-.36, .03, .3]], .018, col(RED))
  },
  hungdau(k, g, c) {                                        // bình hứng dầu nhớt
    for (const x of [-.2, .2]) for (const z of [-.2, .2]) wheel(k, x, .06, z); k.box([0, .14, 0], [.5, .05, .5], M.black); drum(k, 0, .16, 0, c, .25, .62); k.rod([0, .78, 0], [0, 1.35, 0], .035, M.metal).rod([0, .9, 0], [0, 1.1, 0], .05, col(c)); cyl(k, .32, .09, .2, c, [0, 1.42, 0], 24); ring(k, .32, .018, c, [0, 1.52, 0]); cyl(k, .29, .29, .01, 0x24272d, [0, 1.47, 0], 24); k.tube([[.24, .3, .05], [.42, .4, .05], [.44, .9, .05], [.3, 1, .05]], .016, M.black).box([0, .48, .252], [.22, .16, .01], col(0xfdfbf4)).tube([[-.26, .7, 0], [-.36, .95, 0], [-.3, 1.12, 0]], .02, M.steel)
  },
  kich(k, g, c) {                                           // kích cá sấu
    for (const z of [-.13, .13]) k.box([0, .13, z], [.72, .12, .03], col(c)).box([.28, .12, z], [.2, .16, .04], col(c)); for (const z of [-.19, .19]) { wheel(k, .32, .07, z, .07); wheel(k, -.32, .05, z, .05) } k.rod([.3, .07, -.18], [.3, .07, .18], .02, M.steel).box([.02, .25, 0], [.62, .07, .12], col(c), [0, 0, .32]).disc([-.14, .16, 0], .05, .2, M.steel); cyl(k, .09, .07, .05, M.black, [.3, .38, 0], 18); k.rod([-.3, .16, 0], [-.85, .78, 0], .022, M.steel).rod([-.68, .59, 0], [-.88, .82, 0], .034, M.black).box([-.3, .18, 0], [.14, .1, .2], col(c))
  },
  binhhoi(k, g, c) {                                        // hai bình khí hàn trên xe đẩy
    for (const [x, q] of [[-.15, c], [.15, 0xfdfbf4]]) { cyl(k, .125, .125, 1.15, q, [x, .68, 0], 22); k.ball([x, 1.255, 0], .125, col(q), [1, .8, 1]); cyl(k, .035, .035, .12, M.gold, [x, 1.39, 0], 12); k.disc([x, 1.43, .05], .035, .03, M.black, 14); cyl(k, .127, .127, .12, x < 0 ? 0xfdfbf4 : RED, [x, 1, 0], 22) } k.box([0, .07, 0], [.62, .05, .34], M.black); for (const x of [-.34, .34]) { k.disc([x, .1, -.14], .1, .05, M.black, 16); k.rod([x * .84, .1, -.17], [x * .84, 1.25, -.19], .02, col(GREY)) } k.rod([-.29, 1.25, -.19], [.29, 1.25, -.19], .022, M.black); for (const y of [.5, .9]) k.box([0, y, .125], [.6, .035, .012], M.steel); k.tube([[-.15, 1.42, .08], [-.1, 1.1, .2], [.1, .6, .2], [.05, .3, .2], [.2, .5, .2], [.15, 1.42, .08]], .014, col(RED))
  },
  binhcc: (k) => { k.box([0, .02, .015], [.2, .5, .03], col(GREY)); extinguisher(k, 0, 0, .12) },
  maylop(k, g, c) {                                         // máy ra vào lốp
    k.box([0, .36, 0], [.82, .68, .72], col(c, .3)).box([0, .04, 0], [.9, .08, .8], M.black).box([0, .71, 0], [.84, .04, .74], M.black); cyl(k, .26, .26, .08, M.steel, [-.05, .78, .05], 28); for (let i = 0; i < 4; i++) { const a = i * PI / 2 + .4; k.box([-.05 + Math.cos(a) * .2, .84, .05 + Math.sin(a) * .2], [.1, .06, .06], M.black, [0, -a, 0]) } ring(k, .25, .1, 0x22252b, [-.05, .95, .05]); ring(k, .15, .025, GREY, [-.05, .95, .05])
    k.box([.3, 1.1, -.3], [.13, 1.5, .13], col(c, .3)).box([.12, 1.82, -.2], [.55, .11, .11], col(c, .3), [0, .5, 0]).rod([-.05, 1.95, -.08], [-.05, 1.08, -.08], .035, M.metal).box([-.05, 1.08, -.04], [.06, .06, .14], M.black).ball([-.05, 1.98, -.08], .05, M.black); for (let i = 0; i < 3; i++) k.box([-.25 + i * .22, .09, .46], [.1, .03, .16], M.steel); k.box([-.43, .5, .1], [.03, .34, .34], M.black).box([0, .42, .365], [.4, .14, .01], col(0xfdfbf4))
  },
  tudungcu(k, g, c) {                                       // dãy tủ đồ nghề lớn, có bảng treo đồ
    for (const x of [-.76, .76]) chest(k, x, 0, 0, 1.46, .84, .62, c, 5); k.box([0, .99, 0], [3, .05, .68], M.metal).box([0, 1.55, -.3], [3, 1.08, .05], col(0x3a3e46)).box([0, 2.11, -.24], [3, .05, .16], col(c))
    for (let i = 0; i < 9; i++) { const x = -1.32 + i * .17, l = .28 + (i % 4) * .07; k.box([x, 1.9 - l / 2, -.265], [.03, l, .015], M.metal).disc([x, 1.9, -.265], .032, .016, M.metal, 10).disc([x, 1.9 - l, -.265], .036, .016, M.metal, 10) } for (let i = 0; i < 5; i++) k.rod([.4 + i * .15, 1.92, -.25], [.4 + i * .15, 1.74, -.25], .024, col([0xd8352a, 0xf2c230, 0x2f7fc2, 0x3b9b7a, 0xf2591f][i])).rod([.4 + i * .15, 1.74, -.25], [.4 + i * .15, 1.5, -.25], .01, M.metal); k.add(new T.TorusGeometry(.13, .03, 8, 22), M.black, [1.3, 1.74, -.24])
    box(k, -1.1, 1.02, 0, .42, .18, .28, 0xf2c230); cyl(k, .06, .06, .22, 0x2f7fc2, [-.6, 1.13, .1], 14); cyl(k, .06, .06, .22, 0xfdfbf4, [-.44, 1.13, .02], 14); k.box([.4, 1.1, .05], [.24, .17, .2], col(0x2b2f37)).box([.4, 1.13, .2], [.3, .1, .09], M.steel).rod([.24, 1.11, .27], [.56, 1.11, .27], .014, M.metal)
  },
  tusat(k, g, c) { for (let i = 0; i < 3; i++) { const x = -.58 + i * .58; k.box([x, .95, 0], [.56, 1.9, .5], col(c)).box([x, .95, .255], [.49, 1.8, .02], col(new T.Color(c).multiplyScalar(1.14).getHex())).box([x + .18, 1, .275], [.03, .14, .02], M.black); for (const q of [1.5, 1.58, 1.66, .3, .38]) k.box([x, q, .268], [.28, .025, .015], col(0x6b727d)) } },
  kesat(k, g, c) { const R = rng(17); for (let i = 0; i < 4; i++) k.box([0, .15 + i * .58, 0], [2, .05, .55], col(c)); for (const x of [-.98, .98]) for (const z of [-.25, .25]) k.rod([x, 0, z], [x, 2, z], .03, col(c)); for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) { const x = -.72 + j * .48, y = .18 + i * .58; R() < .55 ? box(k, x, y, 0, .38, .22 + R() * .16, .38, [0xe3b72e, 0x2f7fc2, 0xd8352a, 0x9a5b33][Math.floor(R() * 4)]) : R() < .5 ? ring(k, .17, .06, 0x22252b, [x, y + .24, 0], [0, .3, 0]) : cyl(k, .11, .11, .32, [0xd8352a, 0x24272d, 0xfdfbf4][Math.floor(R() * 3)], [x, y + .16, 0], 16) } for (const x of [-.5, .3]) ring(k, .22, .09, 0x22252b, [x, 1.99, 0]) },
  dongco(k, g, c) { const m = col(c); for (const z of [-.24, .24]) k.box([0, .09, z], [.9, .05, .05], m); k.box([-.36, .09, 0], [.05, .05, .5], m).box([-.36, .4, 0], [.06, .62, .06], m).box([-.3, .66, 0], [.14, .22, .3], m); for (const x of [-.4, .4]) for (const z of [-.24, .24]) wheel(k, x, .045, z, .045); engine(k, .08, .46, 0) },
  cau(k, g, c) {                                            // cẩu móc động cơ
    const m = col(c, .3); for (const z of [-.42, .42]) { k.rod([-.6, .12, z * .5], [.75, .1, z], .045, m); wheel(k, .75, .06, z); wheel(k, -.6, .06, z * .55) } k.box([-.6, .12, 0], [.09, .09, .5], m).box([-.55, .85, 0], [.11, 1.5, .11], m).box([.12, 1.72, 0], [1.5, .1, .1], m, [0, 0, .16]).rod([-.5, .55, 0], [.02, 1.6, 0], .045, M.black).rod([-.24, 1.08, 0], [.05, 1.66, 0], .03, M.metal); k.rod([.84, 1.82, 0], [.84, 1.35, 0], .014, M.steel); ring(k, .05, .016, GREY, [.84, 1.3, 0], [0, 0, 0], 14); k.tube([[-.62, .5, .02], [-.85, .6, .02], [-.98, .9, .02]], .02, M.steel)
  },
  dentuyp(k) { for (const x of [-1, 1]) k.rod([x, 0, 0], [x, -.25, 0], .018, M.black); k.box([0, -.28, 0], [3, .07, .26], col(0xdfe3e8)); for (const z of [-.07, .07]) k.rod([-1.42, -.335, z], [1.42, -.335, z], .03, glow(0xfffdf0)) },
  lamgio(k) { k.box([0, 0, .02], [1.1, 1.1, .05], col(0x3a3e46)); for (let i = 0; i < 8; i++) k.box([0, -.42 + i * .12, .06], [.96, .09, .03], col(GREY), [-.5, 0, 0]); for (const s of [-1, 1]) k.box([s * .52, 0, .05], [.07, 1.1, .08], col(DARK)).box([0, s * .52, .05], [1.1, .07, .08], col(DARK)) },
}

/* ---------- khung nhà ---------- */
// Hoa văn tường theo chiều cao thật: chân xám, sọc đỏ, trắng, dầm xám ngang mức gác, trắng.
const wallMap = () => { const H = 1024, W = 1024, t = paint(W, H, (x, w, h) => {
  const Y = m => h - m / ROOM_H * h, band = (a, b, c) => { x.fillStyle = c; x.fillRect(0, Y(b), w, Y(a) - Y(b)) }, r = rng(23); band(0, 7, '#f1f0eb'); band(0, 1.1, '#b9bcc0'); band(1.1, 1.42, '#b8362b'); band(2.72, 3.14, '#565a62'); band(0, .16, '#43464d'); band(6.72, 7, '#565a62')
  for (let i = 0; i < 90; i++) { x.fillStyle = i % 3 ? '#8a8a8410' : '#ffffff22'; x.beginPath(); x.ellipse(r() * w, r() * h, 20 + r() * 90, 8 + r() * 40, r() * 3, 0, 7); x.fill() } for (let i = 0; i < 46; i++) { const m = [.2, 1.1, 2.72, 6.72][i % 4]; x.fillStyle = '#5a564e18'; x.fillRect(r() * w, Y(m), 2 + r() * 7, 14 + r() * 74) } for (let i = 0; i < 40; i++) { x.fillStyle = '#f1f0eb55'; x.fillRect(r() * w, Y(1.1 + r() * .32), 4 + r() * 20, 2) } for (const m of [1.1, 1.42, 2.72, 3.14]) { x.fillStyle = '#2b2d3233'; x.fillRect(0, Y(m) - 1, w, 3) }
}); t.wrapS = T.RepeatWrapping; return t }
let wallM = null
// Một mảng tường. Hoa văn khớp theo độ cao nên ghép mấy mảng quanh cửa vẫn liền.
export function wall(w, h, x, y, z, ry, tint = 0xffffff) {
  wallM ??= wallMap(); const g = new T.PlaneGeometry(w, h), uv = g.attributes.uv, m = new T.Mesh(g, new T.MeshLambertMaterial({ map: wallM, color: tint, emissive: 0x303032, emissiveMap: wallM })); for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / 7 + x * .13 + z * .07, (y - h / 2 + uv.getY(i) * h) / ROOM_H); m.position.set(x, y, z); m.rotation.y = ry; m.receiveShadow = true; return m
}
export const concrete = () => { const t = paint(1024, 1024, (x, w, h) => { const r = rng(61); x.fillStyle = '#767a82'; x.fillRect(0, 0, w, h); for (let i = 0; i < 260; i++) { x.fillStyle = ['#6c707810', '#8a8e9622', '#5a5e6618'][i % 3]; x.beginPath(); x.ellipse(r() * w, r() * h, 20 + r() * 110, 14 + r() * 60, r() * 3, 0, 7); x.fill() } x.strokeStyle = '#4f535b'; x.lineWidth = 5; for (let i = 0; i < 4; i++) { x.strokeRect(i * 256, -9, 256, h + 18); x.strokeRect(-9, i * 256, w + 18, 256) } for (let i = 0; i < 9; i++) { x.fillStyle = '#3a3d4426'; const a = r() * w, b = r() * h; for (let j = 0; j < 5; j++) { x.beginPath(); x.ellipse(a + r() * 40, b + r() * 30, 8 + r() * 30, 6 + r() * 18, r() * 3, 0, 7); x.fill() } } x.lineWidth = 2; x.strokeStyle = '#565a6266'; for (let i = 0; i < 5; i++) { let a = r() * w, b = r() * h; x.beginPath(); x.moveTo(a, b); for (let j = 0; j < 6; j++) x.lineTo(a += (r() - .5) * 70, b += r() * 50); x.stroke() } }); t.wrapS = t.wrapT = T.RepeatWrapping; return t }
// Mái: trần tối, dàn thép tam giác, xà dọc. Ẩn đi khi máy quay ở cao nhìn xuống.
export const TRUSS = [-4.7, -1.5, 1.7, 4.9], OFFICE_H = 6, BEAM = -.9
export function roof() {
  const k = new Kit(), m = col(0xaab0b9), d = col(0x6b727d); for (const z of TRUSS) { k.box([0, 6.72, z], [17, .1, .1], m).box([0, 6.12, z], [17, .1, .1], m); for (let i = 0; i < 17; i++) { const x = -8 + i; k.rod([x - .5, i % 2 ? 6.7 : 6.14, z], [x + .5, i % 2 ? 6.14 : 6.7, z], .024, m) } } for (const x of [-6.4, -3.2, 0, 3.2, 6.4]) k.box([x, 6.84, .75], [.1, .12, 12.5], d)
  const g = k.build(false), c = new T.Mesh(new T.PlaneGeometry(17, 12.5), new T.MeshLambertMaterial({ color: 0x8d929b })); c.rotation.x = PI / 2; c.position.set(0, ROOM_H, .75); g.add(c); return g
}
// Trần phòng làm việc, có một xà gỗ dọc phòng để treo đèn.
export function loft(x0, x1, z0, z1) { const k = new Kit(), c = new T.Mesh(new T.PlaneGeometry(x1 - x0, z1 - z0), new T.MeshLambertMaterial({ color: 0xdff0ec })); k.box([(x0 + x1) / 2, OFFICE_H - .07, BEAM], [x1 - x0, .14, .24], M.brown); const g = k.build(false); c.rotation.x = PI / 2; c.position.set((x0 + x1) / 2, OFFICE_H, (z0 + z1) / 2); g.add(c); return g }
// Dây treo đèn: nối từ đỉnh đèn lên dàn thép ngay phía trên, không có thì lên tới trần, trên cùng có đế bắt.
export function hang(g, o, y) {
  const s = o.s ?? 1, a = o.r * PI / 4, k = new Kit()
  for (const x of o.t == 'dentuyp' ? [-1, 1] : [0]) { const z = o.z - Math.sin(a) * x * s, top = o.x > 8.5 ? Math.abs(z - BEAM) < .12 ? OFFICE_H - .14 : OFFICE_H : TRUSS.some(t => Math.abs(t - z) < .1) ? 6.08 : ROOM_H, h = (top - y) / s; k.rod([x, -.02, 0], [x, Math.max(h, 0), 0], .018 / s, M.black); cyl(k, .075 / s, .095 / s, .06 / s, M.steel, [x, Math.max(h, 0) - .03 / s, 0], 16) }
  g.add(k.build(false)); return g
}
// Cột góc và hàng cửa sổ cao, gắn liền với tường. Mặt tường trái phải có máy quay nhìn từ ngoài vào nên để trong một nhóm riêng.
export function frame() {
  const k = new Kit(), dk = col(DARK), win = (x, z, ry, w) => { const c = Math.cos(ry), s = Math.sin(ry), at = (a, b, d) => [x + a * c + d * s, b, z - a * s + d * c], R = [0, ry, 0]; k.box(at(0, 5.95, .02), [w, .5, .04], glow(0xa9cfe2), R); for (const q of [-.28, .28]) k.box(at(0, 5.95 + q, .05), [w + .12, .07, .12], dk, R); for (const q of [-.5, -.17, .17, .5]) k.box(at(w * q, 5.95, .05), [.06, .56, .1], dk, R) }
  for (const x of [-8.42, 8.42]) k.box([x, 3.5, -5.42], [.3, 7, .3], dk); for (const x of [-5.4, 0, 5.4]) win(x, -5.5, 0, 2.5); for (const z of [-3, .5, 4]) win(-8.5, z, PI / 2, 1.9); return k.build(false)
}
// Đồ che tầm nhìn (gác lửng) làm mờ đi trong lúc sửa gara để thấy món ở dưới.
const ghosts = {}
export function fade(g, on, op = .13) {
  if (!!g.userData.fade == on) return; g.userData.fade = on
  g.traverse(o => { if (!o.isMesh) return; if (o.material.side == T.BackSide) return void (o.visible = !on); if (on) { o.userData.raw = o.material; const G = ghosts[op] ??= new Map(); if (!G.has(o.material)) { const m = o.material.clone(); m.transparent = true; m.opacity = op; m.depthWrite = false; G.set(o.material, m) } o.material = G.get(o.material); o.userData.cast = o.castShadow; o.castShadow = false } else if (o.userData.raw) { o.material = o.userData.raw; o.castShadow = o.userData.cast } })
}
