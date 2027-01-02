// Các mẫu xe làm thêm. Mỗi xe dựng từ một bộ khung chung (phuộc, càng sau, máy, ghi đông) nên mọi bộ phận luôn nối liền nhau.
export default ({ T, PI, M, mat, wheel, mirrors, blink }) => {
  const lime = mat(0x7bdc2c, .4), dark = mat(0x3a3f4a, .25), cream = mat(0xf3e6c4, .3), tan = mat(0x8a5430, .2), led = mat(0xffffff, .6), carbon = mat(0x30343d, .3), crimson = mat(0xc4202c, .5)
  /* ---------- khung dùng chung ---------- */
  // Phuộc trước: trục bánh, hai ống, hai chảng ba và cổ lái. Trả về hàm lấy điểm trên phuộc (t từ 0 ở trục tới 1 ở đỉnh, b lùi ra sau).
  function fork(k, [ax, ay], [tx, ty], { z = .085, low = M.metal, up = M.gold, r = .023, neck = .1, lo = .68 } = {}) {
    const dx = tx - ax, dy = ty - ay, L = Math.hypot(dx, dy), a = Math.atan2(dy, dx) - PI / 2, at = (t, b = 0) => [ax + dx * t - dy / L * b, ay + dy * t + dx / L * b]
    k.both(s => { k.rod([ax, ay, s * z], [...at(.52), s * z], r * .82, low); k.rod([...at(.42), s * z], [tx, ty, s * z], r * 1.22, up); k.rod([...at(.4), s * z], [...at(.44), s * z], r * 1.4, M.black); k.ball([ax, ay, s * z], r * 1.35, low) })
    k.rod([ax, ay, -z - .025], [ax, ay, z + .025], .015, M.steel)
    for (const t of [lo, .95]) k.box([...at(t, .012), 0], [.085, .03, z * 2 + .075], M.black, [0, 0, a])
    k.rod([...at(lo - .02, .035), 0], [...at(.97, .035), 0], .034, M.steel)
    return at
  }
  function rear(k, [ax, ay], [px, py], { z = .085, m = M.black, r = .02, w = .05 } = {}) {
    k.both(s => { k.panel([[ax - .035, ay - .022], [ax - .035, ay + .022], [px + .02, py + w * .7], [px + .02, py - w * .7]], r * 1.7, m, { smooth: 0, z: s * z, bevel: .01 }); k.disc([ax, ay, s * (z + .018)], .024, .016, M.metal) })
    k.rod([ax, ay, -z - .03], [ax, ay, z + .03], .015, M.steel).rod([px, py, -z - .02], [px, py, z + .02], .026, M.steel)
    k.box([px - (px - ax) * .2, py - (py - ay) * .2, 0], [.05, .04, z * 2], m)
    const lx = ax + .0, c = -z + .03; k.rod([lx, ay + .055, c], [px + .08, py + .05, c], .007, M.steel).rod([lx, ay - .055, c], [px + .08, py - .04, c], .007, M.steel).disc([lx, ay, c], .062, .012, M.steel)
  }
  function shock(k, a, b, m = M.red, z = 0, r = .03) { const A = new T.Vector3(a[0], a[1], z), B = new T.Vector3(b[0], b[1], z), d = B.clone().sub(A), p = t => A.clone().addScaledVector(d, t).toArray(); k.rod(p(0), p(1), r * .5, M.metal).rod(p(.5), p(.95), r * .8, M.black); const g = -Math.atan2(d.x, d.y); for (let i = 0; i < 7; i++)k.add(new T.TorusGeometry(r, r * .28, 7, 16), m, p(.16 + i * .1), [PI / 2, g, 0]) }
  // Máy một xi lanh, trả về điểm dọc theo xi lanh.
  function single(k, cx, cy, th, { fins = 6, r = .082, h = .27, head = M.black, w = .21 } = {}) {
    const u = [Math.sin(th), Math.cos(th)], at = (t, f = 0) => [cx + u[0] * t + u[1] * f, cy + u[1] * t - u[0] * f]
    k.panel([[cx + .16, cy + .04], [cx + .13, cy - .08], [cx - .12, cy - .1], [cx - .2, cy - .04], [cx - .18, cy + .08], [cx - .04, cy + .13], [cx + .1, cy + .11]], w, M.steel, { bevel: .035 })
    k.disc([cx + .03, cy, w / 2 + .006], .088, .03, M.metal, 32).disc([cx + .03, cy, w / 2 + .024], .058, .012, dark, 28).disc([cx - .11, cy + .02, w / 2], .045, .025, M.metal).disc([cx + .02, cy, -w / 2 - .006], .08, .03, dark, 28).disc([cx + .02, cy, -w / 2 - .024], .045, .01, M.metal)
    k.rod([...at(.06), 0], [...at(h), 0], .06, M.steel); for (let i = 0; i < fins; i++)k.add(new T.CylinderGeometry(r, r, .011, 22), M.metal, [...at(.12 + i * (h - .13) / (fins - 1)), 0], [0, 0, -th])
    k.box([...at(h + .025), 0], [.15, .07, .155], head, [0, 0, -th]).box([...at(h + .065), 0], [.11, .03, .12], M.metal, [0, 0, -th])
    for (let i = 0; i < 7; i++) { const q = i / 7 * 2 * PI; k.disc([cx + .03 + .073 * Math.cos(q), cy + .073 * Math.sin(q), w / 2 + .022], .008, .01, M.black, 8); k.disc([cx + .02 + .066 * Math.cos(q), cy + .066 * Math.sin(q), -w / 2 - .022], .008, .01, M.metal, 8) }
    k.disc([cx + .03, cy, w / 2 + .032], .02, .01, M.metal, 14).rod([cx + .1, cy + .07, w / 2 - .03], [cx + .115, cy + .1, w / 2 - .03], .016, M.gold)
    for (const z of [-.05, .05]) for (const f of [-.045, .045]) k.rod([...at(h + .05, f), z], [...at(h + .085, f), z], .009, M.steel)
    k.rod([...at(h + .02, .02), -.07], [...at(h + .02, .02), -.11], .013, M.white).tube([[...at(h + .02, .02), -.11], [...at(h + .05, -.04), -.12], [...at(h + .04, -.12), -.06]], .006, M.black, 12) // bugi và dây
    k.rod([...at(.19, -.05), 0], [...at(.17, -.12), 0], .024, M.black).rod([...at(.17, -.1), 0], [...at(.16, -.165), 0], .034, M.metal).rod([...at(.165, -.13), 0], [...at(.1, -.135), 0], .024, M.metal).rod([...at(.16, -.16), 0], [...at(.155, -.19), 0], .04, M.black) // bình xăng con
    return at
  }
  // Máy bốn xi lanh ngang, kèm bốn cổ pô chạy xuống gầm.
  function four(k, cx, cy, th, { pipe = M.metal, w = .3, down = .17, n = 4 } = {}) {
    const u = [Math.sin(th), Math.cos(th)], at = (t, f = 0) => [cx + u[0] * t + u[1] * f, cy + u[1] * t - u[0] * f]
    k.panel([[cx + .16, cy + .04], [cx + .12, cy - .1], [cx - .14, cy - .12], [cx - .24, cy - .03], [cx - .22, cy + .1], [cx - .04, cy + .13], [cx + .1, cy + .12]], w, M.steel, { bevel: .035 })
    k.both(s => k.disc([cx + .02, cy, s * (w / 2 + .004)], .09, .035, M.metal, 32).disc([cx + .02, cy, s * (w / 2 + .024)], .06, .012, dark, 28)).disc([cx - .13, cy + .02, w / 2], .05, .03, dark)
    k.box([...at(.17), 0], [.16, .2, w * .96], M.steel, [0, 0, -th]); for (let i = 0; i < 5; i++)k.box([...at(.11 + i * .033), 0], [.185, .012, w * 1.03], M.metal, [0, 0, -th])
    k.box([...at(.3), 0], [.19, .09, w * 1.02], M.black, [0, 0, -th]).box([...at(.35), 0], [.13, .03, w * .9], dark, [0, 0, -th])
    const a = at(.27, .09), f = at(.2, .17); for (let i = 0; i < n; i++) { const z = (i - (n - 1) / 2) * w * .8 / (n - 1); k.tube([[a[0] - .02, a[1], z], [f[0], f[1], z], [f[0] - .0, cy, z * .95], [cx + .1, cy - down + .01, z * .7], [cx - .06, cy - down, z * .35 + .03]], .019, pipe, 22) }
    k.rod([cx + .0, cy - down, .03], [cx - .18, cy - down, .05], .045, pipe, .04); 
    k.both(s => { for (let i = 0; i < 8; i++) { const q = i / 8 * 2 * PI; k.disc([cx + .02 + .078 * Math.cos(q), cy + .078 * Math.sin(q), s * (w / 2 + .024)], .0085, .01, M.black, 8) } k.disc([cx + .02, cy, s * (w / 2 + .032)], .022, .01, M.metal, 14) })
    for (let i = 0; i < n; i++) { const z = (i - (n - 1) / 2) * w * .8 / (n - 1); k.rod([...at(.35), z], [...at(.385), z], .016, M.black).rod([...at(.27, -.08), z], [...at(.29, -.16), z], .024, dark).rod([...at(.29, -.15), z], [...at(.295, -.18), z], .03, M.black) }
    for (const f of [-.05, .05]) for (const z of [-.42, .42]) k.rod([...at(.34, f), z * w], [...at(.375, f), z * w], .01, M.metal)
    k.rod([...at(.03, .13), .0], [...at(.03, .2), .0], .035, M.steel); k.tube([[...at(.1, .07), w * .3], [...at(.16, .15), w * .42], [...at(.3, .1), w * .4]], .013, M.black, 12); return at
  }
  // Ghi đông: pát nối với chảng ba trên, tay nắm, tay thắng.
  function bars(k, [cx, cy], [gx, gy, gz], { m = M.black, y = cy + .05, grip = M.rubber } = {}) {
    k.both(s => { k.rod([cx, cy - .02, s * .035], [cx - .005, y, s * .035], .017, M.black); k.rod([gx - .005, gy, s * (gz + .07)], [gx + .035, gy + .004, s * (gz - .06)], .023, grip); k.ball([gx - .005, gy, s * (gz + .075)], .024, M.steel, [1, 1, .6]); k.box([gx + .045, gy + .004, s * (gz - .085)], [.045, .04, .045], M.black); k.tube([[gx + .05, gy + .005, s * (gz - .09)], [gx + .085, gy, s * (gz - .03)], [gx + .065, gy - .012, s * (gz + .06)]], .007, M.metal, 10) })
    k.tube([[gx, gy, -gz - .05], [gx + .03, gy + .004, -gz + .07], [cx - .005, y, -.07], [cx - .005, y, .07], [gx + .03, gy + .004, gz - .07], [gx, gy, gz + .05]], .0135, m, 40)
  }
  // Nối hai trục bánh vào phuộc, và nối hai ống phuộc trước vào cổ lái.
  function axles(k, xr, xf, rf, z, rr = rf) { k.rod([xr, rr, -z], [xr, rr, z], .014, M.steel).rod([xf, rf, -z], [xf, rf, z], .014, M.steel); k.both(s => k.ball([xf, rf, s * z], .027, M.metal)) }
  function stem(k, a, b, z) { const t = Math.atan2(b[1] - a[1], b[0] - a[0]) - PI / 2; for (const p of [a, b]) k.box([p[0] - .012, p[1], 0], [.075, .028, z * 2 + .06], M.black, [0, 0, t]); k.rod([a[0] - .03, a[1], 0], [b[0] - .03, b[1], 0], .032, M.steel) }
  const pegs = (k, x, y, m = M.metal, z = .11) => { k.both(s => { k.rod([x, y, s * z * .5], [x, y, s * (z + .15)], .0125, m); k.rod([x, y, s * (z + .07)], [x, y, s * (z + .155)], .02, M.rubber) }) }
  const stand = (k, x, y, l = .13) => k.rod([x, y, -.07], [x - .09, .012, -.07 - l], .012, M.steel).ball([x - .09, .016, -.07 - l], .02, M.steel, [1.4, .5, 1])
  function round(k, [x, y], r, shell, { ring = M.metal, drl } = {}) { // đèn tròn
    k.ball([x - r * .3, y, 0], r * 1.02, shell, [.5, 1, 1]).rod([x - r * .5, y, 0], [x - r * 1.25, y - r * .1, 0], r * .8, shell, r * .45).add(new T.TorusGeometry(r * .95, r * .13, 10, 32), ring, [x + .012, y, 0], [0, PI / 2, 0]).ball([x + .008, y, 0], r * .93, M.lens, [.34, 1, 1])
    if (drl) { k.add(new T.TorusGeometry(r * .62, r * .09, 8, 28), led, [x + r * .27, y, 0], [0, PI / 2, 0]); k.box([x + r * .33, y, 0], [.012, r * .16, r * 1.1], dark) }
  }
  const plate = (k, a, b) => { const A = [[a[0] + .03, a[1]], [a[0] - .03, a[1] + .01], [b[0] - .03, b[1]], [b[0], b[1] - .01]]; k.panel(A, .055, M.black, { smooth: 0, bevel: .008 }); const t = -Math.atan2(a[0] - b[0], a[1] - b[1]); k.box([b[0] - .01, b[1] + .05, 0], [.014, .11, .16], M.white, [0, 0, t]); const c = [a[0] + (b[0] - a[0]) * .42, a[1] + (b[1] - a[1]) * .42]; k.rod([...c, -.11], [...c, .11], .007, M.black); blink(k, c[0], c[1], .115) }
  const signal = (k, x, y, z, from = .05) => { k.rod([x, y, -z], [x, y, z], .007, M.black); blink(k, x, y, z) }
  const can = (k, a, b, r, m, tip = M.black, r2 = r * 1.08) => { const d = b.map((v, i) => v - a[i]), p = t => a.map((v, i) => v + d[i] * t); k.rod(a, b, r, m, r2).rod(p(-.06), p(.05), r * .82, M.metal, r * 1.04).rod(p(.9), p(1.03), r2 * 1.05, tip, r2 * .9).rod(p(1.0), p(1.05), r2 * .55, M.ink) }
  const Q = (a, z) => [...a, z]
  // Phần dưới yên của xe lớn: khung phụ, hộp gió, bình dầu phụ của phuộc, chắn bùn ôm bánh, nhông sên, gác chân và dây dầu phanh.
  function under(k, { a: [ax, ay, r], p: [px, py], s: [sx, sy], t: [tx, ty], z = .11, c = M.red, tube = M.black, plate = M.metal, arm = M.steel, w = .14, no = '' }) {
    const mx = (sx + tx) / 2, my = (sy + ty) / 2, L = (u, v, n) => [u[0] + (v[0] - u[0]) * n, u[1] + (v[1] - u[1]) * n], lo = [px - .01, py + .1], hi = [sx, sy], end = [tx, ty]
    const skip = t => no.includes(t); if (!skip('sub')) k.both(s => {
      k.rod([...lo, s * z * .8], [...end, s * .055], .0145, tube).rod([...hi, s * z * .7], [...end, s * .055], .0145, tube)
      for (const [n, m] of [[.28, .22], [.5, .42], [.28, .46]]) k.rod([...L(lo, end, n), s * (z * .8 + (.055 - z * .8) * n)], [...L(hi, end, m), s * (z * .7 + (.055 - z * .7) * m)], .0095, tube)
      k.ball([...lo, s * z * .8], .024, plate, [1, 1, .7])
    })
    // hộp gió, nắp có gân và ốc
    if (!skip('box')) {
    const A = [hi, [sx + .02, sy - .1], [px + .0, py + .17], [px - .1, py + .2], [mx + .02, my - .05], [mx, my]]; k.panel(A, .13, M.black, { smooth: 0, bevel: .02 })
    k.both(s => { const q = L(hi, [px - .05, py + .18], .55); for (let i = 0; i < 4; i++) k.rod([q[0] - .055 + i * .026, q[1] + .035, s * .068], [q[0] - .075 + i * .026, q[1] - .035, s * .068], .005, dark) })
    }
    // bình dầu phụ và ống dầu của phuộc sau
    if (!skip('res')) k.rod([px - .07, py + .2, z * .75], [px - .16, py + .25, z * .7], .024, c).rod([px - .155, py + .247, z * .7], [px - .175, py + .258, z * .7], .026, M.metal).rod([px - .065, py + .197, z * .75], [px - .05, py + .189, z * .75], .026, M.metal).tube([[px - .06, py + .2, z * .75], [px - .07, py + .12, z * .6], [px - .09, py + .06, .02]], .007, M.metal, 12)
    // chắn bùn ôm bánh, hai thanh giữ
    if (!skip('hug')) k.arc([ax, ay], r + .012, r + .03, .28, 1.75, w, M.black).both(s => { k.rod([ax + (r + .02) * Math.cos(.4), ay + (r + .02) * Math.sin(.4), s * w * .45], [ax + r * .8, ay + (py - ay) * .55, s * z], .009, M.black); k.rod([ax + (r + .02) * Math.cos(1.5), ay + (r + .02) * Math.sin(1.5), s * w * .45], [ax + .05, ay + .03, s * z], .007, M.black) })
    // gân tăng cứng của gắp, tăng đưa sên
    k.both(s => { k.panel([[ax + .08, ay + .03], [px - .03, py + .05], [px - .1, py + .085], [ax + .17, ay + .075]], .022, arm, { smooth: 0, z: s * z, bevel: .006 }); k.box([ax - .045, ay, s * z], [.05, .035, .05], plate); k.disc([ax, ay, s * (z + .032)], .022, .018, M.black) })
    // nhông sau có lỗ và hộp che sên bên trái
    const cz = -z + .03; k.disc([ax, ay, cz], .088, .008, M.gold, 30); for (let i = 0; i < 20; i++) { const q = i / 20 * 2 * PI; k.box([ax + .09 * Math.cos(q), ay + .09 * Math.sin(q), cz], [.012, .012, .008], M.gold, [0, 0, q]) }
    for (const d of [.083, -.083]) k.rod([ax, ay + d, cz], [px + .07, py + d * .55, cz], .009, M.steel); k.panel([[ax + .0, ay + .1], [ax + .12, ay + .12], [px + .03, py + .075], [px + .03, py + .05], [ax + .12, ay + .09]], .03, M.black, { smooth: 0, z: cz, bevel: .008 })
    // tấm gác chân khoét lỗ, chỗ để chân trước và sau
    if (!skip('heel')) k.both(s => {
      const Z = s * (z + .035), f = [px - .04, py - .02]; k.panel([[px + .05, py + .09], [px + .05, py + .0], [px - .03, py - .06], [px - .09, py - .03], [px - .05, py + .06], [px - .2, py + .17], [px - .2, py + .2], [px - .03, py + .14]], .018, plate, { smooth: 0, z: Z, bevel: .005 }); for (const q of [[px + .02, py + .05], [px - .01, py + .0]]) k.disc([...q, Z], .016, .024, M.black, 14)
      k.rod([px + .02, py + .05, s * z * .5], [px + .02, py + .05, Z], .015, M.black); k.rod([px - .19, py + .185, Z], [px - .19, py + .185, s * (z + .15)], .012, M.metal).rod([px - .19, py + .185, s * (z + .08)], [px - .19, py + .185, s * (z + .15)], .018, M.rubber); k.rod([...f, Z], [...f, s * (z + .06)], .014, M.metal); k.rod([px - .03, py - .05, s * (z + .05)], [px + .09, py - .035, s * (z + .05)], .007, M.metal).rod([px + .085, py - .035, s * (z + .05)], [px + .085, py - .035, s * (z + .09)], .012, M.rubber); k.rod([px - .03, py - .05, Z], [px - .03, py - .05, s * (z + .05)], .01, M.metal)
    })
    k.tube([[ax + .11, ay + .09, z - .01], [ax + .2, ay + .1, z + .015], [px - .08, py + .1, z + .015], [px - .02, py + .06, z + .025]], .0055, c, 16)
  }

  const fyrax = {
      id: 'rong', name: 'Fyrax R', cc: '1.000 cc, thể thao', color: 0xe8402c, about: 'Áo gió kín có khe thoát gió, mâm vàng, gắp đơn to bản, hai đĩa phanh trước.',
      eng: [.02, .36, .2], sus: [[-.31, .5], [-.24, .72], 0],
      ride: { hip: [-.25, .99], lean: .62, grip: [.33, .91, .28], peg: [-.24, .43, .2] },
      make(k, P) {
        wheel(k, -.68, .315, .078, 'duc', { wide: 1.4, rim: M.gold, disc: [1], cal: -1, calm: crimson }); wheel(k, .73, .305, .057, 'duc', { wide: 1.22, rim: M.gold, disc: [1, -1], calm: crimson })
        for (const w of k.wheels) for (const s of [-1, 1]) { w.k.add(new T.TorusGeometry(w.r - w.t * 1.62, .006, 6, 44), P, [0, 0, s * w.t * w.z * .8]); for (let i = 0; i < 8; i++) { const a = i / 8 * 2 * PI; w.k.disc([.062 * Math.cos(a), .062 * Math.sin(a), s * .078], .008, .012, M.gold, 8) } }
        const at = fork(k, [.73, .305], [.455, .97], { z: .118, up: M.gold, low: M.steel, r: .027 })
        // chắn bùn trước hai tầng, ống dầu phanh
        k.panel([[1.0, .49], [.93, .605], [.78, .665], [.6, .62], [.5, .51], [.53, .48], [.63, .57], [.78, .615], [.89, .555], [.96, .47]], .15, P, { smooth: 0, bevel: .018 }); k.both(s => { k.panel([[.77, .63], [.67, .61], [.69, .42], [.77, .4]], .025, P, { smooth: 0, z: s * .09, bevel: .01 }); k.panel([[.755, .58], [.7, .57], [.71, .45], [.755, .44]], .012, M.black, { smooth: 0, z: s * .106, bevel: .004 }); k.tube([[.64, .45, s * .12], [.57, .52, s * .15], [.56, .68, s * .14], [.5, .84, s * .1]], .006, M.black, 18) })
        // đầu xe: hai đèn xếch, hốc gió giữa, kính
        k.panel([[.99, .8], [.92, .92], [.75, 1.035], [.52, 1.04], [.48, .88], [.62, .75], [.83, .71], [.95, .74]], .26, P, { smooth: 0, bevel: .078 })
        k.both(s => { k.panel([[.985, .82], [.9, .915], [.73, .945], [.72, .905], [.86, .835]], .055, M.black, { smooth: 0, z: s * .094, bevel: .016 }); k.panel([[.98, .83], [.895, .898], [.79, .918], [.88, .85]], .062, led, { smooth: 0, z: s * .095, bevel: .018 }); k.panel([[.88, .94], [.74, 1.02], [.62, 1.03], [.74, .96]], .02, M.white, { smooth: 0, z: s * .122, bevel: .006 }); k.panel([[.9, .79], [.8, .745], [.72, .765], [.82, .805]], .03, M.black, { smooth: 0, z: s * .118, bevel: .008 }) })
        k.panel([[.995, .79], [.94, .725], [.83, .715], [.87, .79]], .12, M.black, { smooth: 0, bevel: .03 }); for (const y of [.745, .765]) k.rod([.955, y, -.05], [.955, y, .05], .005, M.steel)
        k.panel([[.86, .96], [.73, 1.12], [.57, 1.21], [.54, 1.19], [.6, 1.03]], .2, M.glass, { smooth: 0, bevel: .06 }); k.both(s => k.tube([[.85, .965, s * .1], [.72, 1.125, s * .1], [.56, 1.21, s * .085]], .006, M.black))
        // lòng áo gió, két nước
        k.panel([[.47, .9], [.48, .55], [.38, .32], [.28, .25], [.08, .23], [.1, .5], [.14, .8]], .27, M.black, { smooth: 0, bevel: .03 }); k.box([.5, .55, 0], [.035, .26, .24], M.black, [0, 0, .25]); for (let i = 0; i < 8; i++) k.box([.535 - i * .007, .45 + i * .028, 0], [.01, .008, .21], M.metal, [0, 0, .25])
        // áo gió nhiều lớp, khe thoát gió, tem và ốc
        k.both(s => {
          k.panel([[.82, .87], [.77, .71], [.6, .6], [.52, .47], [.42, .42], [.3, .52], [.2, .56], [.1, .68], [.2, .78], [.42, .92], [.62, .99]], .075, P, { smooth: 0, z: s * .18, bevel: .03 })
          k.panel([[.5, .45], [.4, .25], [.2, .195], [-.14, .19], [-.18, .22], [-.02, .3], [.12, .42], [.22, .5], [.34, .48], [.44, .43]], .07, P, { smooth: 0, z: s * .165, bevel: .026 })
          k.panel([[.54, .72], [.46, .57], [.34, .56], [.24, .62], [.34, .71]], .02, M.black, { smooth: 0, z: s * .219, bevel: .006 }); for (let i = 0; i < 4; i++) k.panel([[.5 - i * .055, .7 - i * .004], [.475 - i * .055, .7 - i * .004], [.415 - i * .04, .585 + i * .006], [.44 - i * .04, .585 + i * .006]], .012, P, { smooth: 0, z: s * .23, bevel: .004 })
          k.panel([[.73, .89], [.56, .81], [.26, .745], [.22, .76], [.46, .88], [.62, .93]], .016, M.white, { smooth: 0, z: s * .219, bevel: .005 }); k.panel([[.56, .82], [.3, .765], [.33, .785], [.56, .85]], .012, M.black, { smooth: 0, z: s * .226, bevel: .004 })
          k.panel([[.38, .36], [.22, .235], [-.1, .215], [.06, .31], [.2, .39], [.32, .42]], .016, M.white, { smooth: 0, z: s * .202, bevel: .005 }); k.panel([[.3, .335], [.19, .255], [.02, .245], [.1, .305], [.2, .36]], .012, M.black, { smooth: 0, z: s * .209, bevel: .004 })
          k.panel([[.16, .68], [.14, .62], [.06, .62], [.04, .66], [.1, .72]], .04, M.black, { smooth: 0, z: s * .165, bevel: .01 })
          for (const q of [[.68, .76], [.3, .86], [.16, .71], [.53, .53]]) k.disc([...q, s * .218], .011, .012, M.metal, 10); for (const q of [[.4, .33], [-.08, .225], [.24, .46]]) k.disc([...q, s * .2], .01, .012, M.metal, 10)
        }); blink(k, .7, .81, .22)
        // bình xăng hai tầng, khung nhôm
        k.panel([[.44, .96], [.39, .81], [.1, .75], [-.07, .81], [-.09, .89], [.03, 1.0], [.22, 1.075], [.38, 1.05]], .26, P, { smooth: 0, bevel: .088 }); k.both(s => { k.panel([[.34, .97], [.18, .9], [-.02, .865], [.02, .93], [.18, 1.0]], .016, M.white, { smooth: 0, z: s * .128, bevel: .005 }); k.panel([[.28, .95], [.17, .905], [.03, .885], [.05, .92], [.18, .965]], .012, M.black, { smooth: 0, z: s * .135, bevel: .004 }); k.panel([[.46, .9], [.42, .78], [.12, .64], [-.1, .5], [-.22, .4], [-.27, .44], [-.24, .6], [-.06, .76], [.2, .87]], .05, M.metal, { smooth: 0, z: s * .125, bevel: .016 }); k.panel([[.06, .75], [.03, .68], [-.12, .56], [-.19, .56], [-.18, .62], [-.04, .73]], .016, M.steel, { smooth: 0, z: s * .152, bevel: .005 }); for (const q of [[-.21, .45], [-.06, .7], [.12, .77]]) k.disc([...q, s * .155], .016, .014, M.black, 12) })
        k.rod([.2, 1.04, 0], [.195, 1.085, 0], .042, M.metal); for (let i = 0; i < 6; i++) { const a = i / 6 * 2 * PI; k.ball([.195 + .028 * Math.cos(a), 1.086, .028 * Math.sin(a)], .005, M.black) }
        // máy lộ sau áo gió
        four(k, -.0, .37, .35, { w: .27, pipe: M.steel, down: .165 }); k.both(s => k.rod([-.08, .42, s * .1], [-.14, .54, s * .11], .026, M.black))
        // yên hai khoang, chỉ may; đuôi có khe gió
        k.panel([[-.01, .885], [-.1, .835], [-.3, .86], [-.44, .92], [-.45, .99], [-.38, .975], [-.28, .945], [-.08, .945]], .24, M.black, { bevel: .035 }); k.both(s => k.tube([[-.06, .94, s * .1], [-.28, .94, s * .1], [-.4, .975, s * .085]], .004, M.red, 14))
        k.panel([[.0, .85], [-.12, .75], [-.3, .78], [-.54, .92], [-.96, 1.08], [-.95, 1.13], [-.72, 1.125], [-.45, 1.0], [-.3, .9]], .17, P, { smooth: 0, bevel: .045 }); k.both(s => { k.panel([[-.4, .97], [-.36, .87], [-.62, .97], [-.99, 1.11], [-.97, 1.15], [-.7, 1.13]], .05, P, { smooth: 0, z: s * .085, bevel: .018 }); k.panel([[-.48, .965], [-.5, .935], [-.66, .995], [-.76, 1.04], [-.64, 1.02]], .014, M.black, { smooth: 0, z: s * .112, bevel: .004 }); k.panel([[-.6, 1.055], [-.78, 1.09], [-.9, 1.11], [-.74, 1.11]], .012, M.white, { smooth: 0, z: s * .111, bevel: .004 }); k.disc([-.2, .835, s * .087], .012, .012, M.metal, 10) })
        k.panel([[-.44, .99], [-.56, 1.07], [-.72, 1.13], [-.8, 1.12], [-.6, 1.02]], .12, M.black, { smooth: 0, bevel: .03 }); k.box([-.965, 1.11, 0], [.03, .04, .15], M.red, [0, 0, .3]); plate(k, [-.78, 1.01], [-1.0, .74])
        // gắp sau, phuộc và toàn bộ phần dưới yên
        rear(k, [-.68, .315], [-.21, .44], { z: .125, m: M.metal, w: .08 }); shock(k, [-.33, .43], [-.22, .8], M.gold, 0, .037); k.rod([-.33, .42, -.12], [-.33, .42, .12], .022, M.steel).rod([-.19, .45, -.14], [-.19, .45, .14], .03, M.steel).rod([-.22, .79, -.09], [-.22, .79, .09], .018, M.black)
        under(k, { a: [-.68, .315, .315], p: [-.21, .44], s: [-.16, .8], t: [-.66, .97], z: .125, c: crimson, arm: M.metal, w: .18 })
        // cổ pô và ống pô
        k.tube([[-.08, .205, .04], [-.2, .215, .13], [-.3, .29, .2]], .034, M.steel); can(k, [-.29, .28, .2], [-.63, .53, .24], .054, M.steel, M.black, .066); k.panel([[-.36, .385], [-.33, .34], [-.52, .47], [-.55, .52]], .014, carbon, { smooth: 0, z: .295, bevel: .004 }); k.rod([-.44, .4, .22], [-.44, .4, .295], .01, M.metal); k.rod([-.43, .39, .22], [-.38, .6, .16], .01, M.black)
        // ghi đông rời, gương, chân chống
        k.both(s => { k.rod(Q(at(.92), s * .12), [.41, .93, s * .17], .018, M.black); k.rod([.42, .93, s * .15], [.32, .905, s * .35], .014, M.black); k.rod([.37, .917, s * .25], [.315, .904, s * .36], .023, M.rubber); k.ball([.312, .903, s * .365], .024, M.gold, [1, 1, .6]); k.tube([[.39, .92, s * .21], [.44, .915, s * .27], [.38, .9, s * .36]], .007, M.metal, 10); k.tube([[.68, 1.02, s * .1], [.64, 1.08, s * .18], [.61, 1.11, s * .25]], .01, M.black, 10); k.panel([[.66, 1.15], [.64, 1.09], [.59, 1.08], [.59, 1.15]], .14, P, { z: s * .3, bevel: .015 }); k.panel([[.6, 1.14], [.6, 1.09], [.588, 1.09], [.588, 1.14]], .12, M.white, { z: s * .3, bevel: .003 }) })
        k.rod([.41, .96, .12], [.41, 1.01, .12], .022, M.black).rod([.41, .9, .12], [.41, .97, .12], .01, M.black); stand(k, -.1, .24, .17)
      }
    }
  const list = [
    {
      id: 'drimora', name: 'Drimora', cc: '50 cc, xe số', color: 0x7a1626, about: 'Xe số dáng hiền, yếm kem, viền mạ sáng, baga sau.',
      eng: [.03, .33, .13], sus: [[-.6, .34], [-.49, .61], .105],
      ride: { hip: [-.22, .88], lean: .05, grip: [.27, 1.045, .3], peg: [.06, .31, .2] },
      make(k, P) {
        wheel(k, -.62, .29, .04, 'nan'); wheel(k, .64, .29, .037, 'nan')
        const at = fork(k, [.64, .29], [.41, .96], { z: .078, up: P, r: .02, neck: .1, lo: .75 })
        k.arc([.64, .29], .305, .333, .3, 2.75, .13, P); k.arc([.64, .29], .33, .338, .3, 2.75, .05, M.metal); k.both(s => k.rod([.64, .29, s * .075], [.47, .55, s * .066], .007, M.metal))
        k.panel([[.46, .9], [.44, .7], [.37, .5], [.27, .36], [.14, .285], [.09, .32], [.19, .43], [.28, .58], [.34, .75], [.37, .91]], .4, cream, { bevel: .025 })
        k.both(s => k.tube([[.42, .9, s * .2], [.4, .72, s * .203], [.33, .5, s * .203], [.24, .36, s * .203], [.12, .3, s * .2]], .009, M.metal))
        k.panel([[.4, .86], [.32, .62], [.18, .47], [.0, .41], [-.14, .44], [-.24, .58], [-.28, .77], [-.1, .73], [.02, .6], [.14, .6], [.25, .73], [.34, .9]], .16, P, { bevel: .045 })
        k.panel([[-.08, .77], [-.12, .56], [-.24, .47], [-.37, .55], [-.48, .635], [-.64, .66], [-.8, .62], [-.92, .5], [-.98, .52], [-.96, .68], [-.86, .785], [-.5, .8]], .21, P, { bevel: .05 })
        k.panel([[-.15, .68], [-.18, .53], [-.27, .5], [-.38, .6], [-.34, .69]], .235, cream, { bevel: .025 }); k.both(s => k.rod([-.34, .715, s * .103], [-.84, .74, s * .1], .007, M.metal)); k.box([-.25, .6, 0], [.1, .022, .245], M.gold, [0, 0, .15])
        k.panel([[.02, .77], [-.03, .84], [-.3, .85], [-.52, .87], [-.68, .86], [-.7, .8], [-.4, .77]], .26, M.seat, { bevel: .045 }); k.both(s => k.tube([[.0, .785, s * .125], [-.35, .785, s * .13], [-.68, .81, s * .12]], .008, M.metal))
        k.both(s => { k.tube([[-.62, .83, s * .1], [-.94, .83, s * .1], [-1.0, .83, 0]], .012, M.metal); k.rod([-.9, .83, s * .09], [-.86, .7, s * .08], .01, M.metal) }); for (const x of [-.74, -.82, -.9]) k.rod([x, .83, -.1], [x, .83, .1], .009, M.metal)
        k.box([-.965, .63, 0], [.045, .08, .13], M.red, [0, 0, .1]); blink(k, -.91, .64, .115); k.box([-.985, .53, 0], [.014, .09, .15], M.white, [0, 0, -.1])
        k.both(s => shock(k, [-.62, .29], [-.47, .66], M.metal, s * .105, .028)); rear(k, [-.62, .29], [-.1, .33], { z: .085, m: P, w: .04 })
        k.panel([[-.02, .41], [-.08, .28], [-.6, .225], [-.69, .29], [-.6, .355]], .035, P, { z: -.075, bevel: .012 })
        single(k, 0, .33, 1.38, { h: .22, fins: 5, r: .07, w: .2 }); k.rod([-.08, .38, 0], [-.1, .5, 0], .05, M.steel).rod([.1, .36, 0], [.1, .5, 0], .03, M.steel)
        k.tube([[.22, .36, .04], [.24, .27, .07], [.1, .21, .11], [-.15, .215, .14], [-.34, .24, .15]], .018, M.metal); can(k, [-.32, .24, .15], [-.93, .31, .165], .034, M.metal, M.metal, .042); k.rod([-.6, .28, .155], [-.6, .29, .08], .012, M.steel)
        k.panel([[.58, 1.03], [.59, .94], [.5, .87], [.37, .9], [.29, 1.0], [.34, 1.07], [.48, 1.075]], .19, P, { bevel: .05 }); k.box([.575, .985, 0], [.04, .1, .15], M.metal, [0, 0, -.05]).box([.59, .985, 0], [.03, .078, .125], M.lens, [0, 0, -.05]); k.both(s => k.box([.53, .96, s * .096], [.05, .035, .03], M.amber)); k.box([.36, 1.065, 0], [.1, .025, .12], dark, [0, 0, -.25])
        bars(k, [.36, 1.02], [.25, 1.045, .32], { m: M.metal, y: 1.04 }); mirrors(k, .31, 1.045, .2, .16, 1); pegs(k, .06, .245); k.rod([.06, .25, 0], [.02, .28, 0], .03, M.steel); stand(k, -.06, .25)
      }
    },
    {
      id: 'mokko', name: 'Mokko', cc: '50 cc, xe nhỏ', color: 0xffc21f, about: 'Xe bé xíu, lốp béo, tay lái cao, nhìn là muốn chạy thử.',
      eng: [.05, .33, .125], sus: [[-.43, .3], [-.37, .59], .115],
      ride: { hip: [-.2, .83], lean: .0, grip: [.17, 1.03, .3], peg: [.04, .32, .2] },
      make(k, P) {
        wheel(k, -.44, .23, .075, 'duc', { rim: M.metal }); wheel(k, .47, .23, .07, 'duc', { rim: M.metal, disc: [1] })
        const at = fork(k, [.47, .23], [.28, .86], { z: .1, up: M.metal, low: M.metal, r: .023, lo: .74 })
        k.arc([.47, .23], .25, .275, .7, 2.45, .17, M.metal); k.both(s => k.rod([.47, .23, s * .1], [.43, .5, s * .085], .009, M.metal)); k.arc([-.44, .23], .25, .275, .5, 2.45, .18, M.metal)
        k.panel([[.3, .76], [.26, .62], [.1, .5], [-.1, .46], [-.24, .5], [-.5, .56], [-.52, .62], [-.3, .63], [-.05, .6], [.12, .66], [.24, .8]], .11, P, { bevel: .035 })
        k.panel([[.25, .83], [.24, .7], [.08, .65], [-.05, .69], [-.07, .76], [.04, .85], [.17, .88]], .23, P, { bevel: .085 }); k.both(s => { k.disc([.1, .755, s * .112], .045, .014, M.white, 28); k.disc([.1, .755, s * .118], .028, .012, crimson, 24) }); k.rod([.1, .85, 0], [.1, .885, 0], .035, M.metal)
        k.panel([[-.03, .72], [-.06, .8], [-.25, .81], [-.45, .83], [-.56, .81], [-.55, .74], [-.3, .7]], .25, tan, { bevel: .05 }); k.panel([[-.07, .71], [-.5, .74], [-.52, .6], [-.1, .58]], .1, M.black, { smooth: 0 }); for (const x of [-.14, -.22, -.3, -.38, -.46]) k.box([x, .808, 0], [.012, .02, .2], dark)
        k.both(s => { shock(k, [-.44, .23], [-.36, .66], M.metal, s * .115, .03); k.rod([-.36, .655, 0], [-.36, .655, s * .125], .013, M.steel); k.panel([[-.07, .67], [-.1, .54], [-.24, .52], [-.27, .68]], .035, P, { z: s * .085, bevel: .014 }); k.rod([-.17, .6, 0], [-.17, .6, s * .085], .02, M.black) })
        rear(k, [-.44, .23], [-.1, .32], { z: .1, m: M.metal }); single(k, .02, .33, 1.3, { h: .2, fins: 5, r: .068, w: .19 }); k.rod([-.06, .4, 0], [-.06, .53, 0], .045, M.steel).rod([.1, .38, 0], [.1, .55, 0], .03, M.steel)
        k.tube([[.22, .37, .03], [.27, .43, .08], [.14, .5, .12], [-.06, .48, .135], [-.2, .47, .14]], .02, M.metal); can(k, [-.18, .47, .14], [-.6, .55, .15], .036, M.metal); k.rod([-.3, .49, .145], [-.28, .6, .05], .012, M.steel); k.panel([[-.2, .505], [-.24, .47], [-.48, .515], [-.45, .56]], .02, M.black, { z: .187, bevel: .006 }); k.rod([-.33, .51, .15], [-.33, .512, .187], .012, M.black)
        round(k, [.4, .84], .09, M.black, { ring: M.metal, drl: 1 }); k.both(s => k.rod([.36, .84, s * .09], Q(at(.95), s * .1), .012, M.black)); signal(k, .35, .8, .15)
        k.box([-.58, .7, 0], [.05, .055, .1], M.red); k.box([-.55, .7, 0], [.06, .035, .05], M.black); plate(k, [-.56, .68], [-.64, .52])
        bars(k, at(.97), [.16, 1.03, .32], { m: M.metal, y: .93 }); k.add(new T.CylinderGeometry(.05, .05, .045, 24), M.metal, [at(.97)[0] + .03, .93, 0], [0, 0, -.9]); k.add(new T.CylinderGeometry(.042, .042, .05, 24), M.white, [at(.97)[0] + .028, .932, 0], [0, 0, -.9]); mirrors(k, .2, 1.03, .22, .13, 1)
        pegs(k, .04, .24); k.rod([.04, .24, 0], [.0, .27, 0], .035, M.steel); stand(k, -.05, .24, .1)
      }
    },
    {
      id: 'corvano', name: 'Corvano R', cc: '150 cc, côn tay', color: 0xb81f2c, about: 'Naked lai cổ điển: đèn tròn viền sáng, bình xăng cơ bắp, đuôi ngắn.',
      eng: [.07, .37, .13], sus: [[-.28, .43], [-.22, .63], 0],
      ride: { hip: [-.24, .92], lean: .28, grip: [.3, 1.02, .31], peg: [-.1, .38, .2] },
      make(k, P) {
        wheel(k, -.65, .295, .062, 'duc', { wide: 1.15, disc: [1], cal: -1, calm: M.red }); wheel(k, .69, .295, .05, 'duc', { wide: 1.1, disc: [1, -1], calm: M.red })
        const at = fork(k, [.69, .295], [.43, .96], { z: .1, up: M.gold, r: .024 })
        k.arc([.69, .295], .31, .335, .7, 2.5, .13, M.black); k.both(s => k.rod([.69, .295, s * .09], [.6, .61, s * .055], .01, M.black))
        round(k, [.6, .87], .098, M.black, { ring: M.black, drl: 1 }); k.both(s => k.rod([.55, .87, s * .095], Q(at(.8), s * .1), .013, M.black)); signal(k, .53, .79, .16); k.rod([.53, .79, 0], [...at(.72), 0], .015, M.black)
        k.panel([[.42, .93], [.4, .78], [.28, .7], [.06, .68], [-.06, .75], [-.02, .84], [.1, .94], [.26, 1.0], [.38, .99]], .25, P, { bevel: .08 }); k.both(s => k.panel([[.47, .9], [.47, .72], [.34, .62], [.24, .66], [.2, .78], [.3, .88]], .05, M.metal, { smooth: 0, z: s * .14, bevel: .018 })); k.both(s => k.panel([[.43, .87], [.43, .75], [.34, .68], [.28, .7], [.26, .78], [.32, .85]], .02, M.black, { smooth: 0, z: s * .168, bevel: .006 }))
        k.rod([.2, .97, 0], [.195, 1.005, 0], .035, M.metal)
        k.panel([[-.02, .82], [-.1, .87], [-.3, .87], [-.48, .92], [-.66, .925], [-.68, .87], [-.45, .83], [-.2, .79]], .23, M.brown, { bevel: .04 }); k.panel([[-.06, .8], [-.1, .69], [-.3, .7], [-.52, .8], [-.74, .875], [-.72, .91], [-.5, .87]], .16, P, { smooth: 0, bevel: .035 }); k.box([-.735, .885, 0], [.03, .05, .12], M.red, [0, 0, .2]); plate(k, [-.68, .87], [-.86, .6])
        k.both(s => { k.tube([[.42, .88, s * .045], [.3, .68, s * .1], [.06, .6, s * .115], [-.12, .5, s * .11], [-.14, .36, s * .1]], .022, M.black); k.tube([[.4, .8, s * .045], [.3, .5, s * .08], [.22, .32, s * .08], [.0, .24, s * .08], [-.14, .34, s * .09]], .017, M.black); k.rod([-.08, .55, s * .1], [-.5, .82, s * .07], .015, M.black); k.panel([[-.08, .72], [-.1, .54], [-.24, .56], [-.3, .72]], .03, M.metal, { smooth: 0, z: s * .1, bevel: .012 }) })
        single(k, .04, .37, .35, { h: .25, r: .086, fins: 5, w: .2 }); k.rod([.12, .6, 0], [.14, .72, 0], .04, M.black); k.box([.31, .53, 0], [.035, .2, .21], M.black, [0, 0, .2]); for (let i = 0; i < 6; i++) k.box([.329 - i * .006, .46 + i * .028, 0], [.01, .008, .19], M.metal, [0, 0, .2])
        rear(k, [-.65, .295], [-.13, .38], { m: M.steel, z: .095 }); shock(k, [-.3, .37], [-.2, .7], M.red); k.rod([-.3, .36, -.09], [-.3, .36, .09], .02, M.black).rod([-.2, .7, -.08], [-.2, .7, .08], .018, M.black)
        k.tube([[.2, .6, .03], [.27, .5, .06], [.24, .3, .09], [.05, .22, .11], [-.15, .25, .13]], .022, M.metal); can(k, [-.13, .25, .13], [-.5, .36, .175], .05, M.steel); k.rod([-.28, .3, .14], [-.14, .36, .08], .014, M.black)
        bars(k, at(.97), [.28, 1.02, .33], { y: 1.0 }); k.box([at(.97)[0] + .035, 1.015, 0], [.03, .07, .11], M.black, [0, 0, .7]); mirrors(k, .33, 1.02, .22, .14, 1); pegs(k, -.1, .31); stand(k, -.1, .3)
        k.panel([[.2, .27], [.1, .2], [-.12, .22], [-.1, .28], [.1, .29]], .16, P, { smooth: 0, bevel: .03 })
      }
    },
    {
      id: 'xavior', name: 'Xavior', cc: '155 cc, cổ điển', color: 0x2f6f73, about: 'Dáng cổ điển đời mới: đèn tròn, yên nâu may sọc, phuộc vàng, ống pô ngắn.',
      eng: [.07, .38, .13], sus: [[-.56, .4], [-.47, .7], .112],
      ride: { hip: [-.24, .92], lean: .16, grip: [.26, 1.08, .33], peg: [-.06, .38, .2] },
      make(k, P) {
        wheel(k, -.66, .305, .062, 'duc', { rim: M.gold, wide: 1.1, disc: [1], cal: -1, calm: M.black }); wheel(k, .71, .305, .052, 'duc', { rim: M.gold, wide: 1.1, disc: [1], calm: M.black })
        const at = fork(k, [.71, .305], [.44, .98], { z: .1, up: M.gold, low: M.metal, r: .025 })
        k.arc([.71, .305], .32, .344, .75, 2.5, .13, P); k.both(s => k.rod([.71, .305, s * .09], [.63, .635, s * .055], .01, M.metal)); for (let i = 0; i < 4; i++) k.both(s => k.add(new T.TorusGeometry(.03, .009, 7, 16), M.rubber, Q(at(.44 + i * .045), s * .1), [PI / 2, -.38, 0]))
        round(k, [.6, .9], .105, M.black, { drl: 1 }); k.both(s => k.panel([[.58, .93], [.58, .87], [.44, .82], [.42, .88]], .016, M.metal, { smooth: 0, z: s * .1, bevel: .005 })); signal(k, .52, .8, .17); k.rod([.52, .8, 0], [...at(.72), 0], .015, M.black)
        k.panel([[.41, .95], [.4, .82], [.24, .74], [.0, .735], [-.1, .8], [-.02, .88], [.12, .97], [.28, 1.02], [.37, 1.01]], .24, P, { bevel: .09 }); k.both(s => { k.panel([[.36, .9], [.33, .83], [.1, .785], [.0, .81], [.1, .88], [.26, .93]], .014, cream, { z: s * .12, bevel: .005 }); k.disc([.22, .865, s * .128], .03, .01, M.gold, 24) }); k.rod([.18, .985, 0], [.175, 1.02, 0], .04, M.metal)
        k.panel([[-.06, .84], [-.1, .9], [-.4, .9], [-.7, .92], [-.76, .9], [-.75, .84], [-.4, .815]], .25, tan, { bevel: .042 }); for (let i = 0; i < 9; i++) k.add(new T.CylinderGeometry(.008, .008, .2, 8), M.brown, [-.18 - i * .06, .902 + Math.max(0, i - 4) * .004, 0], [PI / 2, 0, 0]); k.both(s => k.tube([[-.08, .838, s * .122], [-.4, .83, s * .124], [-.74, .855, s * .118]], .007, M.metal))
        k.both(s => { k.tube([[.42, .9, s * .035], [.3, .7, s * .07], [.05, .7, s * .085], [-.1, .76, s * .085], [-.5, .79, s * .085], [-.8, .84, s * .08]], .019, M.black); k.tube([[.4, .84, s * .035], [.3, .5, s * .075], [.22, .29, s * .08], [-.05, .26, s * .08], [-.14, .38, s * .085], [-.16, .74, s * .08]], .018, M.black); k.panel([[-.05, .76], [-.08, .58], [-.22, .54], [-.34, .64], [-.38, .78]], .04, P, { z: s * .1, bevel: .016 }); k.disc([-.2, .67, s * .122], .055, .01, cream, 28) }); k.rod([-.8, .84, -.08], [-.8, .84, .08], .019, M.black)
        k.arc([-.66, .305], .325, .347, .9, 2.3, .15, M.black); k.rod([-.62, .65, 0], [-.6, .84, 0], .02, M.black); k.add(new T.CylinderGeometry(.05, .05, .05, 24), M.black, [-.83, .85, 0], [0, 0, PI / 2]); k.add(new T.CylinderGeometry(.042, .042, .05, 24), M.red, [-.845, .85, 0], [0, 0, PI / 2]); plate(k, [-.78, .83], [-.92, .6])
        const e = single(k, .04, .38, .3, { h: .27, r: .09, fins: 6, w: .2 }); k.rod([.12, .64, 0], [.14, .76, 0], .04, M.black); k.box([.325, .56, 0], [.035, .17, .19], M.black, [0, 0, .2]); for (let i = 0; i < 5; i++) k.box([.342 - i * .006, .5 + i * .028, 0], [.01, .008, .17], M.metal, [0, 0, .2])
        rear(k, [-.66, .305], [-.13, .39], { z: .095 }); k.both(s => shock(k, [-.58, .33], [-.45, .79], M.gold, s * .112, .03)); k.rod([-.45, .785, -.12], [-.45, .785, .12], .013, M.steel)
        k.tube([[.19, .65, .03], [.28, .58, .06], [.27, .34, .1], [.1, .23, .12], [-.15, .25, .14]], .022, M.metal); can(k, [-.13, .25, .14], [-.58, .36, .18], .046, M.black, M.metal); k.rod([-.3, .295, .15], [-.15, .38, .09], .014, M.black)
        bars(k, at(.97), [.24, 1.08, .35], { m: M.black, y: 1.045, grip: M.brown }); k.add(new T.CylinderGeometry(.055, .055, .05, 26), M.black, [at(.97)[0] + .04, 1.03, 0], [0, 0, -.9]); k.add(new T.CylinderGeometry(.044, .044, .055, 26), M.white, [at(.97)[0] + .038, 1.032, 0], [0, 0, -.9]); mirrors(k, .29, 1.08, .24, .14, 1); pegs(k, -.06, .31); k.rod([-.06, .31, 0], [-.05, .36, 0], .03, M.steel); stand(k, -.08, .29)
        k.panel([[.24, .3], [.12, .22], [-.08, .23], [-.06, .29], [.12, .3]], .16, M.metal, { smooth: 0, bevel: .02 })
      }
    },
    {
      id: 'nomado', name: 'Nomado', cc: '250 cc, đường dài', color: 0x23324f, about: 'Dáng thấp và dài, lốp béo, yên trũng, tiếng máy trầm.',
      eng: [.13, .35, .145], sus: [[-.65, .36], [-.53, .57], .125],
      ride: { hip: [-.27, .78], lean: -.08, grip: [.16, 1.0, .36], peg: [.2, .33, .2] },
      make(k, P) {
        wheel(k, -.68, .3, .088, 'duc', { wide: 1.15, rim: M.black, disc: [1], cal: -1, calm: M.steel }); wheel(k, .86, .305, .07, 'duc', { wide: 1.1, rim: M.black, disc: [-1], calm: M.steel })
        const at = fork(k, [.86, .305], [.44, .96], { z: .115, up: M.black, low: M.metal, r: .027, lo: .7 })
        k.arc([.86, .305], .325, .35, .95, 2.45, .17, P); k.both(s => k.rod([.86, .305, s * .1], [.76, .635, s * .075], .011, M.black))
        round(k, [.68, .87], .1, M.black, { drl: 1 }); k.both(s => k.rod([.63, .87, s * .095], Q(at(.82), s * .115), .013, M.black)); signal(k, .6, .76, .18); k.rod([.6, .76, 0], [...at(.72), 0], .016, M.black)
        k.panel([[.42, .9], [.38, .8], [.2, .7], [-.05, .63], [-.12, .66], [.0, .78], [.16, .89], [.32, .94]], .23, P, { bevel: .09 }); k.both(s => k.panel([[.36, .87], [.3, .8], [.1, .715], [.0, .7], [.08, .78], [.22, .86]], .014, tan, { z: s * .115, bevel: .005 })); k.rod([.2, .885, 0], [.19, .925, 0], .035, M.metal)
        k.panel([[-.06, .68], [-.14, .71], [-.3, .67], [-.44, .71], [-.5, .76], [-.54, .73], [-.48, .65], [-.3, .6], [-.1, .62]], .27, tan, { bevel: .045 }); for (const x of [-.2, -.27, -.34, -.41]) k.rod([x, .672 + Math.max(0, -.28 - x) * .3 + Math.max(0, x + .26) * .3, -.11], [x, .672 + Math.max(0, -.28 - x) * .3 + Math.max(0, x + .26) * .3, .11], .009, M.brown)
        k.both(s => { k.tube([[.47, .88, s * .03], [.3, .74, s * .05], [.0, .63, s * .08], [-.2, .6, s * .09], [-.48, .62, s * .1], [-.72, .67, s * .1]], .02, M.black); k.tube([[.49, .82, s * .03], [.42, .5, s * .08], [.34, .27, s * .09], [.0, .23, s * .09], [-.16, .32, s * .09], [-.2, .6, s * .085]], .02, M.black); k.panel([[-.06, .6], [-.08, .46], [-.18, .43], [-.3, .52], [-.32, .61]], .04, P, { z: s * .105, bevel: .016 }); shock(k, [-.68, .3], [-.5, .63], M.black, s * .125, .033); k.rod([-.5, .625, s * .09], [-.5, .625, s * .13], .014, M.steel) })
        k.arc([-.68, .3], .325, .352, .75, 2.55, .2, P); k.rod([-.72, .655, -.11], [-.72, .655, .11], .017, M.black); k.both(s => k.tube([[-.5, .62, s * .11], [-.8, .645, s * .115], [-.98, .55, s * .08]], .013, M.black)); k.ball([-.96, .56, 0], .05, M.red, [.7, .9, 1.3]); k.box([-.995, .44, 0], [.014, .11, .17], M.white, [0, 0, -.35]); k.rod([-.96, .55, 0], [-.99, .44, 0], .014, M.black); signal(k, -.94, .54, .15)
        rear(k, [-.68, .3], [-.14, .34], { z: .1 }); const e = single(k, .1, .35, .12, { h: .25, r: .1, fins: 7, w: .23 }); k.rod([.14, .62, 0], [.14, .74, 0], .04, M.black); k.disc([.0, .5, .11], .07, .07, M.black, 28).disc([.0, .5, .148], .05, .01, M.metal, 28).rod([.0, .5, 0], [.0, .5, .1], .03, M.steel).rod([.0, .5, 0], [.1, .5, 0], .04, M.steel)
        k.tube([[.22, .6, .03], [.32, .53, .07], [.3, .32, .12], [.1, .24, .15], [-.15, .24, .155]], .024, M.metal); can(k, [-.13, .24, .155], [-.88, .25, .18], .046, M.black, M.metal); k.rod([-.3, .24, .16], [-.16, .32, .09], .014, M.black).rod([-.68, .245, .172], [-.68, .3, .12], .014, M.black)
        bars(k, at(.97), [.14, 1.0, .38], { y: 1.01 }); k.add(new T.CylinderGeometry(.05, .05, .05, 26), M.black, [at(.97)[0] + .04, 1.01, 0], [0, 0, -.7]); k.add(new T.CylinderGeometry(.04, .04, .055, 26), M.white, [at(.97)[0] + .04, 1.012, 0], [0, 0, -.7]); mirrors(k, .2, 1.0, .27, .13, 1); pegs(k, .2, .26); k.rod([.2, .26, 0], [.15, .3, 0], .03, M.steel); stand(k, -.02, .24, .15)
      }
    },
    {
      id: 'shinobyx', name: 'Shinobyx', cc: '400 cc, thể thao', color: 0x35c22e, about: 'Áo gió kín sắc cạnh, hai đèn xếch, đuôi vểnh, lao như mũi tên.',
      eng: [.0, .3, .21], sus: [[-.28, .47], [-.22, .67], 0],
      ride: { hip: [-.25, .97], lean: .55, grip: [.33, .92, .27], peg: [-.2, .44, .2] },
      make(k, P) {
        wheel(k, -.67, .305, .068, 'duc', { wide: 1.25, disc: [1], cal: -1, calm: M.black }); wheel(k, .72, .3, .053, 'duc', { wide: 1.15, disc: [1, -1], calm: M.red })
        const at = fork(k, [.72, .3], [.45, .96], { z: .11, up: M.black, low: M.metal, r: .025 })
        k.panel([[.99, .47], [.92, .58], [.76, .655], [.58, .62], [.47, .5], [.5, .47], [.6, .56], [.75, .6], [.88, .54], [.95, .46]], .14, P, { smooth: 0, bevel: .018 }); k.both(s => k.panel([[.74, .62], [.66, .6], [.67, .42], [.74, .4]], .025, P, { smooth: 0, z: s * .085, bevel: .01 }))
        // thân áo gió
        k.panel([[.47, .9], [.46, .5], [.3, .27], [-.1, .235], [-.24, .46], [-.16, .72], [.1, .84]], .26, M.black, { smooth: 0, bevel: .05 })
        k.both(s => {
          k.panel([[.8, .86], [.74, .7], [.56, .6], [.47, .44], [.34, .36], [.18, .5], [.08, .52], [.02, .64], [.16, .74], [.4, .9], [.62, .98]], .075, P, { smooth: 0, z: s * .175, bevel: .03 })
          k.panel([[.42, .38], [.26, .225], [-.16, .195], [-.24, .24], [-.06, .36], [.08, .46], [.2, .46], [.33, .33]], .07, carbon, { smooth: 0, z: s * .165, bevel: .025 })
          k.panel([[.46, .72], [.36, .58], [.2, .58], [.16, .64], [.3, .7]], .02, M.black, { smooth: 0, z: s * .214, bevel: .006 })
          k.panel([[.72, .87], [.56, .79], [.3, .76], [.5, .87]], .02, M.black, { smooth: 0, z: s * .214, bevel: .006 })
          k.panel([[.3, .31], [.2, .245], [-.1, .215], [-.14, .235], [.04, .3], [.2, .36]], .02, P, { smooth: 0, z: s * .202, bevel: .006 })
        })
        // đầu xe
        k.panel([[.99, .79], [.9, .91], [.72, 1.02], [.5, 1.02], [.48, .86], [.64, .74], [.84, .72], [.95, .74]], .25, P, { smooth: 0, bevel: .075 })
        k.both(s => { k.panel([[.98, .81], [.88, .9], [.74, .93], [.7, .9], [.84, .83]], .055, M.black, { smooth: 0, z: s * .088, bevel: .016 }); k.panel([[.975, .818], [.88, .885], [.77, .91], [.86, .845]], .06, led, { smooth: 0, z: s * .09, bevel: .018 }) }); k.panel([[1.0, .775], [.9, .73], [.8, .735], [.88, .79]], .11, M.black, { smooth: 0, bevel: .03 })
        k.panel([[.86, .94], [.72, 1.1], [.55, 1.19], [.52, 1.17], [.6, 1.01]], .2, M.glass, { smooth: 0, bevel: .06 })
        k.panel([[.43, .95], [.38, .8], [.08, .74], [-.06, .8], [-.08, .88], [.04, .98], [.22, 1.05], [.37, 1.03]], .25, P, { smooth: 0, bevel: .085 }); k.both(s => k.panel([[.3, .96], [.16, .86], [.02, .86], [.08, .94], [.2, 1.0]], .018, M.black, { smooth: 0, z: s * .124, bevel: .006 })); k.rod([.2, 1.02, 0], [.195, 1.06, 0], .04, M.metal)
        // yên và đuôi
        k.panel([[-.02, .86], [-.1, .8], [-.3, .82], [-.44, .88], [-.45, .96], [-.38, .95], [-.28, .91], [-.1, .91]], .23, M.black, { bevel: .035 }); k.panel([[-.02, .82], [-.14, .68], [-.34, .7], [-.62, .88], [-1.0, 1.05], [-.98, 1.1], [-.74, 1.08], [-.44, .96], [-.3, .86]], .18, P, { smooth: 0, bevel: .05 }); k.panel([[-.42, .96], [-.56, 1.04], [-.76, 1.1], [-.84, 1.09], [-.62, 1.0]], .15, M.black, { smooth: 0, bevel: .03 }); k.both(s => k.panel([[-.4, .84], [-.62, .93], [-.9, 1.04], [-.6, .98]], .016, M.black, { smooth: 0, z: s * .09, bevel: .005 })); k.box([-.985, 1.065, 0], [.035, .04, .13], M.red, [0, 0, .3]); plate(k, [-.82, .98], [-1.0, .72])
        four(k, .06, .37, .35, { w: .24, n: 2, down: .165 }); rear(k, [-.67, .305], [-.16, .42], { z: .105, m: M.black, w: .06 }); shock(k, [-.3, .4], [-.2, .74], lime); k.rod([-.3, .39, -.1], [-.3, .39, .1], .02, M.black)
        under(k, { a: [-.67, .305, .305], p: [-.16, .42], s: [-.12, .74], t: [-.66, .9], z: .105, c: lime, plate: M.steel, arm: M.black, w: .15 }); can(k, [-.13, .215, .08], [-.62, .46, .225], .052, carbon, M.metal, .062); k.rod([-.34, .33, .15], [-.22, .44, .12], .014, M.black)
        k.both(s => { k.rod(Q(at(.9), s * .11), [.4, .925, s * .17], .018, M.black); k.rod([.41, .925, s * .15], [.32, .905, s * .34], .014, M.black); k.rod([.37, .917, s * .24], [.315, .904, s * .35], .023, M.rubber); k.tube([[.39, .92, s * .2], [.44, .915, s * .26], [.38, .9, s * .35]], .007, M.metal, 10); k.tube([[.66, 1.0, s * .1], [.63, 1.06, s * .17], [.6, 1.09, s * .24]], .01, M.black, 10); k.panel([[.64, 1.13], [.62, 1.07], [.58, 1.07], [.59, 1.14]], .13, M.black, { z: s * .28, bevel: .015 }) })
        blink(k, .7, .8, .215); pegs(k, -.2, .38, M.metal, .1); stand(k, -.1, .25, .16)
      }
    },
    {
      id: 'zarok', name: 'Zarok Z', cc: '900 cc, naked', color: 0x2b2f38, about: 'Naked cơ bắp: khung lưới xanh, mặt nạ thấp dữ tợn, bốn cổ pô lộ thiên.',
      eng: [.12, .39, .18], sus: [[-.28, .49], [-.22, .69], 0],
      ride: { hip: [-.24, .95], lean: .34, grip: [.31, 1.02, .34], peg: [-.16, .42, .2] },
      make(k, P) {
        wheel(k, -.68, .31, .076, 'duc', { wide: 1.35, rim: M.black, disc: [1], cal: -1, calm: lime }); wheel(k, .74, .3, .056, 'duc', { wide: 1.2, rim: M.black, disc: [1, -1], calm: lime })
        const at = fork(k, [.74, .3], [.46, .97], { z: .115, up: M.gold, low: M.metal, r: .027 })
        k.panel([[.99, .5], [.92, .6], [.77, .655], [.6, .61], [.5, .5], [.53, .47], [.63, .56], [.77, .605], [.88, .55], [.95, .48]], .14, P, { smooth: 0, bevel: .018 }); k.both(s => k.panel([[.76, .62], [.68, .6], [.69, .42], [.76, .4]], .025, P, { smooth: 0, z: s * .088, bevel: .01 }))
        // mặt nạ
        k.panel([[.83, .78], [.79, .93], [.64, 1.06], [.5, 1.03], [.5, .86], [.64, .74], [.78, .71]], .19, P, { smooth: 0, bevel: .06 }); k.both(s => { k.panel([[.83, .79], [.79, .87], [.66, .93], [.64, .88], [.74, .8]], .05, led, { smooth: 0, z: s * .07, bevel: .016 }); k.panel([[.78, .95], [.66, 1.05], [.6, 1.03], [.68, .95]], .02, lime, { smooth: 0, z: s * .088, bevel: .006 }) }); k.panel([[.835, .775], [.78, .705], [.66, .73], [.74, .79]], .11, M.black, { smooth: 0, bevel: .025 }); k.panel([[.7, 1.03], [.58, 1.15], [.55, 1.14], [.56, 1.03]], .15, M.glass, { smooth: 0, bevel: .03 })
        k.both(s => k.rod([.56, .88, s * .08], Q(at(.82), s * .11), .016, M.black)); signal(k, .6, .8, .18)
        // bình xăng và cánh gió
        k.panel([[.43, .95], [.4, .8], [.1, .72], [-.06, .78], [-.08, .86], [.04, .97], [.22, 1.06], [.38, 1.05]], .26, P, { smooth: 0, bevel: .09 }); k.rod([.2, 1.03, 0], [.195, 1.075, 0], .04, M.metal)
        k.both(s => { k.panel([[.66, .82], [.58, .7], [.42, .58], [.32, .6], [.3, .74], [.2, .86], [.36, .98], [.5, .94]], .06, P, { smooth: 0, z: s * .15, bevel: .025 }); k.panel([[.58, .79], [.46, .65], [.38, .65], [.38, .76], [.48, .84]], .02, M.black, { smooth: 0, z: s * .18, bevel: .006 }); k.panel([[.5, .93], [.36, .96], [.22, .87], [.3, .86]], .018, lime, { smooth: 0, z: s * .181, bevel: .006 }) })
        k.panel([[.02, .88], [-.08, .82], [-.28, .84], [-.42, .9], [-.43, .97], [-.36, .955], [-.26, .92], [-.06, .93]], .24, M.black, { bevel: .035 }); k.panel([[.0, .82], [-.14, .71], [-.32, .74], [-.6, .9], [-.9, 1.03], [-.88, 1.08], [-.66, 1.06], [-.42, .96], [-.28, .88]], .17, P, { smooth: 0, bevel: .045 }); k.panel([[-.4, .96], [-.52, 1.03], [-.7, 1.08], [-.78, 1.07], [-.58, .99]], .15, M.black, { smooth: 0, bevel: .03 }); k.both(s => k.panel([[-.36, .82], [-.56, .92], [-.84, 1.03], [-.56, .97]], .016, lime, { smooth: 0, z: s * .085, bevel: .005 })); k.box([-.89, 1.05, 0], [.03, .04, .13], M.red, [0, 0, .3]); plate(k, [-.72, .97], [-.93, .72])
        // khung lưới
        k.both(s => { const z = s * .155, t = [[.44, .84], [.2, .74], [-.06, .66], [-.18, .46]], b = [[.42, .74], [.22, .6], [.02, .54], [-.18, .42]]; k.tube(t.map((p, i) => Q(p, i ? z : s * .05)), .019, lime); k.tube(b.map((p, i) => Q(p, i ? z : s * .05)), .019, lime); for (const [a, c] of [[[.32, .79], [.22, .6]], [[.22, .6], [.08, .705]], [[.08, .705], [.02, .54]], [[.02, .54], [-.09, .63]]]) k.rod(Q(a, z * .96), Q(c, z), .014, lime); k.rod([-.08, .66, s * .14], [-.5, .88, s * .06], .016, lime); k.rod([.1, .66, s * .1], [.1, .7, z], .016, lime) })
        four(k, .1, .39, .3, { w: .3 }); k.box([.4, .62, 0], [.04, .2, .25], M.black, [0, 0, .2]); for (let i = 0; i < 6; i++) k.box([.432 - i * .006, .55 + i * .028, 0], [.01, .008, .22], M.metal, [0, 0, .2])
        k.panel([[.34, .33], [.2, .2], [-.14, .19], [-.16, .24], [.12, .25], [.27, .37]], .24, P, { smooth: 0, bevel: .02 })
        rear(k, [-.68, .31], [-.18, .43], { z: .115, m: M.steel, w: .065 }); shock(k, [-.3, .42], [-.2, .76], lime, 0, .033); k.rod([-.3, .41, -.1], [-.3, .41, .1], .02, M.black); k.rod([-.16, .42, -.15], [-.16, .42, .15], .03, M.black)
        under(k, { a: [-.68, .31, .31], p: [-.18, .43], s: [-.12, .77], t: [-.62, .92], z: .115, c: lime, tube: lime, plate: M.black, w: .18 }); k.tube([[-.06, .22, .05], [-.2, .22, .12], [-.3, .27, .18]], .035, M.metal); can(k, [-.28, .26, .175], [-.6, .46, .22], .058, M.metal, M.black, .066); k.rod([-.36, .32, .18], [-.19, .42, .14], .014, M.black)
        bars(k, at(.97), [.29, 1.02, .36], { y: 1.02 }); k.box([at(.97)[0] + .06, 1.05, 0], [.03, .08, .13], M.black, [0, 0, .8]); k.both(s => { k.tube([[.35, 1.02, s * .25], [.37, 1.09, s * .28], [.35, 1.14, s * .32]], .008, M.black, 10); k.panel([[.38, 1.18], [.37, 1.12], [.33, 1.12], [.33, 1.18]], .14, M.black, { z: s * .35, bevel: .014 }) })
        pegs(k, -.16, .36, M.metal, .13); k.rod([-.16, .36, -.1], [-.16, .43, -.1], .018, M.black).rod([-.16, .36, .1], [-.16, .43, .1], .018, M.black); stand(k, -.1, .22, .17)
      }
    },
    /* ---------- bốn xe dựng theo ảnh mẫu ---------- */
    {
      id: 'rexaro', name: 'Rexaro', cc: '135 cc, hai thì', color: 0x8c1422, about: 'Dáng xe hai thì huyền thoại: đỏ đô, mâm vàng, ốp đèn đen, tiếng nổ giòn.',
      eng: [.05, .36, .13], sus: [[-.59, .36], [-.49, .66], .115],
      ride: { hip: [-.24, .92], lean: .16, grip: [.27, 1.07, .32], peg: [-.06, .38, .2] },
      make(k, P) {
        wheel(k, -.66, .3, .052, 'duc', { rim: M.gold }); wheel(k, .7, .3, .046, 'duc', { rim: M.gold, disc: [1], calm: M.black })
        const at = fork(k, [.7, .3], [.45, .97], { z: .095, up: M.metal, low: M.metal, r: .023 }), gold = (a, w, z) => k.both(s => k.panel(a, .012, M.gold, { smooth: 0, z: s * z, bevel: .004 }))
        k.panel([[1.03, .42], [.97, .54], [.83, .625], [.66, .64], [.5, .56], [.43, .47], [.46, .45], [.54, .525], [.67, .6], [.82, .585], [.93, .51], [.99, .41]], .14, P, { bevel: .018 }); k.both(s => k.panel([[.76, .61], [.6, .6], [.62, .5], [.7, .48]], .03, P, { smooth: 0, z: s * .085, bevel: .01 }))
        // đèn và ốp đồng hồ
        k.panel([[.66, .95], [.66, .8], [.56, .78], [.48, .84], [.5, .97]], .2, M.black, { smooth: 0, bevel: .03 }); k.add(new T.TorusGeometry(.086, .014, 10, 32), M.metal, [.668, .875, 0], [0, PI / 2, 0]).ball([.664, .875, 0], .084, M.lens, [.3, 1, 1]); k.panel([[.7, .95], [.64, 1.05], [.52, 1.13], [.49, 1.12], [.5, .97], [.58, .93]], .23, M.black, { smooth: 0, bevel: .045 }); k.both(s => k.rod([.53, .88, s * .08], Q(at(.84), s * .095), .014, M.black)); signal(k, .58, .84, .17)
        k.box([.45, 1.03, 0], [.07, .05, .2], M.black, [0, 0, -.5])
        // bình xăng vuông dài, sọc vàng
        k.panel([[.42, .95], [.4, .79], [.2, .73], [-.06, .74], [-.09, .84], [.06, .93], [.24, .99], [.38, .99]], .24, P, { smooth: 0, bevel: .07 }); k.rod([.2, .96, 0], [.195, 1.0, 0], .035, M.metal)
        gold([[.37, .93], [.36, .9], [.02, .84], [-.06, .83], [.02, .87]], 0, .121); gold([[.36, .87], [.35, .8], [.16, .77], [.1, .81], [.2, .855]], 0, .121); k.both(s => k.panel([[.335, .855], [.33, .815], [.18, .788], [.145, .81], [.21, .838]], .01, P, { smooth: 0, z: s * .127, bevel: .003 }))
        // ốp hông và đuôi
        k.both(s => k.panel([[-.06, .78], [-.08, .6], [-.2, .58], [-.34, .68], [-.6, .8], [-.86, .9], [-.84, .95], [-.56, .9], [-.3, .84]], .045, P, { smooth: 0, z: s * .1, bevel: .016 })); gold([[-.1, .74], [-.3, .76], [-.82, .925], [-.8, .9], [-.32, .73], [-.12, .71]], 0, .123); k.panel([[-.04, .8], [-.1, .66], [-.3, .68], [-.84, .9], [-.82, .94]], .17, M.black, { smooth: 0, bevel: .02 })
        k.panel([[-.03, .85], [-.1, .9], [-.3, .89], [-.42, .9], [-.5, .955], [-.74, .97], [-.8, .94], [-.76, .88], [-.4, .82], [-.1, .8]], .24, M.black, { bevel: .04 }); k.both(s => k.tube([[-.5, .87, s * .125], [-.74, .98, s * .13], [-.9, 1.03, s * .09], [-.93, 1.03, 0]], .014, M.metal)); k.rod([-.88, .92, 0], [-.92, 1.03, 0], .014, M.metal)
        k.box([-.87, .92, 0], [.05, .06, .15], M.red, [0, 0, .2]); plate(k, [-.84, .9], [-.95, .66])
        // khung, máy hai thì, ống pô bầu
        k.both(s => { k.tube([[.42, .88, s * .03], [.32, .55, s * .07], [.22, .28, s * .08], [-.05, .25, s * .08], [-.15, .38, s * .085], [-.18, .72, s * .075]], .018, M.black); k.rod([.4, .84, s * .03], [-.1, .74, s * .07], .018, M.black) })
        single(k, .02, .36, .22, { h: .27, fins: 7, r: .095, w: .2 }); k.rod([.09, .62, 0], [.1, .75, 0], .035, M.black); k.rod([-.08, .5, 0], [.06, .52, 0], .035, M.black).rod([-.12, .42, 0], [-.12, .7, 0], .045, M.black)
        rear(k, [-.66, .3], [-.14, .38], { z: .095 }); k.both(s => shock(k, [-.62, .31], [-.47, .74], M.metal, s * .115, .03)); k.rod([-.47, .735, -.12], [-.47, .735, .12], .013, M.steel)
        k.tube([[.1, .55, .05], [.24, .54, .08], [.28, .4, .11], [.16, .26, .13], [-.05, .27, .145]], .024, M.black); k.rod([-.04, .27, .145], [-.24, .32, .155], .03, M.black, .056).rod([-.24, .32, .155], [-.62, .43, .17], .056, M.black, .06).rod([-.62, .43, .17], [-.8, .485, .175], .06, M.black, .03).rod([-.78, .48, .175], [-.85, .5, .177], .017, M.metal).rod([-.22, .31, .155], [-.15, .38, .09], .014, M.black).rod([-.5, .4, .165], [-.47, .72, .12], .01, M.black)
        bars(k, at(.97), [.25, 1.07, .34], { m: M.metal, y: 1.05 }); mirrors(k, .3, 1.07, .23, .15); k.both(s => k.ball([.3, 1.24, s * .33], .062, M.black, [.35, .9, 1.1])); pegs(k, -.06, .31); k.rod([-.06, .31, -.09], [-.05, .27, -.08], .018, M.black).rod([-.06, .31, .09], [-.05, .27, .08], .018, M.black); stand(k, -.08, .27)
      }
    },
    {
      id: 'ronaro', name: 'Ronaro GP', cc: '900 cc, thể thao cổ', color: 0xd81f2a, about: 'Huyền thoại đường đua thập niên 80: áo gió đỏ đen, đèn chữ nhật, kính khói lớn.',
      eng: [.08, .39, .18], sus: [[-.28, .47], [-.22, .68], 0],
      ride: { hip: [-.25, .93], lean: .4, grip: [.31, .98, .29], peg: [-.16, .41, .2] },
      make(k, P) {
        wheel(k, -.68, .305, .062, 'duc', { wide: 1.2, disc: [1, -1], cal: -1, calm: M.black }); wheel(k, .73, .295, .056, 'duc', { wide: 1.15, disc: [1, -1], calm: M.black })
        const at = fork(k, [.73, .295], [.45, .96], { z: .11, up: M.metal, low: M.steel, r: .025 })
        k.panel([[1.0, .48], [.93, .57], [.78, .64], [.6, .62], [.46, .52], [.49, .48], [.6, .56], [.77, .59], [.9, .53], [.97, .46]], .15, P, { smooth: 0, bevel: .018 }); k.both(s => k.panel([[.78, .62], [.64, .61], [.67, .44], [.76, .42]], .03, P, { smooth: 0, z: s * .088, bevel: .01 }))
        // áo gió vuông thập niên 80
        k.panel([[.86, .78], [.85, .93], [.76, 1.0], [.56, 1.03], [.48, .98], [.47, .8], [.6, .7], [.8, .7]], .34, P, { smooth: 0, bevel: .06 }); k.panel([[.93, .8], [.91, .9], [.84, .91], [.84, .78]], .24, M.black, { smooth: 0, bevel: .02 }); k.box([.915, .85, 0], [.035, .085, .2], M.lens, [0, 0, .18]); k.both(s => k.box([.87, .76, s * .11], [.05, .035, .07], M.amber))
        k.panel([[.82, .98], [.7, 1.13], [.55, 1.2], [.51, 1.18], [.54, 1.02]], .3, M.glass, { smooth: 0, bevel: .07 }); k.both(s => k.tube([[.8, .985, s * .14], [.69, 1.13, s * .135], [.53, 1.2, s * .12]], .009, M.black))
        k.both(s => { k.panel([[.66, .94], [.68, .74], [.58, .6], [.46, .48], [.36, .46], [.3, .62], [.2, .74], [.36, .84], [.5, .94]], .06, P, { smooth: 0, z: s * .17, bevel: .025 }); k.panel([[.6, .72], [.52, .6], [.42, .55], [.36, .64], [.44, .72]], .02, M.black, { smooth: 0, z: s * .2, bevel: .006 }); for (let i = 0; i < 3; i++) k.rod([.42 + i * .045, .585 + i * .025, s * .212], [.43 + i * .045, .69 + i * .01, s * .212], .007, P); k.panel([[.66, .92], [.5, .92], [.3, .82], [.34, .8], [.52, .87], [.67, .87]], .018, M.black, { smooth: 0, z: s * .2, bevel: .005 }); k.panel([[.44, .46], [.3, .28], [-.1, .2], [-.12, .25], [.06, .31], [.24, .36], [.34, .5]], .06, P, { smooth: 0, z: s * .15, bevel: .022 }); k.rod([.36, .48, s * .165], [.32, .42, s * .155], .03, P) })
        k.panel([[.38, .36], [.24, .21], [-.1, .19], [-.1, .23], [.2, .26], [.34, .4]], .28, M.black, { smooth: 0, bevel: .02 }); k.box([.44, .6, 0], [.04, .22, .3], M.black, [0, 0, .2])
        // bình xăng hai màu
        k.panel([[.43, .94], [.4, .8], [.14, .73], [-.08, .76], [-.1, .84], [.04, .95], [.22, 1.03], [.38, 1.02]], .27, M.black, { smooth: 0, bevel: .08 }); k.both(s => { k.panel([[.38, .98], [.33, .95], [.02, .86], [-.02, .88], [.06, .94], [.22, 1.0]], .02, P, { smooth: 0, z: s * .13, bevel: .006 }); k.panel([[.28, .88], [.25, .86], [.04, .8], [.0, .81], [.14, .855]], .012, P, { smooth: 0, z: s * .135, bevel: .004 }) }); k.rod([.2, 1.0, 0], [.195, 1.04, 0], .04, M.metal)
        k.both(s => { k.panel([[-.08, .79], [-.1, .6], [-.28, .56], [-.36, .68], [-.3, .82]], .05, M.black, { smooth: 0, z: s * .125, bevel: .018 }); k.panel([[-.28, .82], [-.34, .7], [-.6, .82], [-.96, .96], [-.94, 1.0], [-.6, .95]], .05, P, { smooth: 0, z: s * .1, bevel: .018 }); k.panel([[-.12, .7], [-.26, .7], [-.28, .67], [-.13, .665]], .012, P, { smooth: 0, z: s * .152, bevel: .004 }) }); k.panel([[-.06, .78], [-.3, .74], [-.92, .95], [-.9, .99], [-.3, .84]], .19, M.black, { smooth: 0, bevel: .025 })
        k.panel([[-.05, .86], [-.12, .91], [-.32, .9], [-.44, .92], [-.54, .98], [-.8, 1.02], [-.84, .99], [-.6, .91], [-.3, .82], [-.1, .8]], .25, M.black, { bevel: .04 }); k.box([-.945, .975, 0], [.035, .05, .18], M.red, [0, 0, .2]); plate(k, [-.9, .95], [-1.02, .7])
        four(k, .06, .39, .25, { w: .3, pipe: M.black }); k.both(s => { k.tube([[.44, .84, s * .05], [.1, .74, s * .1], [-.14, .66, s * .1], [-.18, .44, s * .1]], .022, M.black); k.rod([-.14, .68, s * .09], [-.6, .86, s * .07], .015, M.black); k.rod([.1, .68, s * .08], [.08, .76, s * .1], .02, M.black) })
        rear(k, [-.68, .305], [-.18, .42], { z: .105, m: M.steel, w: .06 }); shock(k, [-.3, .4], [-.2, .76], M.red); k.rod([-.3, .4, -.1], [-.3, .4, .1], .02, M.black).rod([-.16, .41, -.15], [-.16, .41, .15], .028, M.black)
        under(k, { a: [-.68, .305, .305], p: [-.18, .42], s: [-.12, .74], t: [-.64, .86], z: .105, c: M.red, plate: M.black, w: .15 }); k.both(s => { k.tube([[-.02, .22, s * .04], [-.14, .22, s * .12], [-.24, .24, s * .17]], .03, M.black); can(k, [-.22, .235, s * .17], [-.84, .33, s * .2], .046, M.black, M.metal, .058); k.rod([-.4, .28, s * .18], [-.2, .42, s * .11], .014, M.black) })
        k.both(s => k.rod(Q(at(.98), s * .1), [.42, .97, s * .17], .02, M.black)); bars(k, at(.97), [.29, .98, .31], { y: .99 }); k.both(s => { k.rod([.6, 1.0, s * .15], [.58, 1.06, s * .25], .012, M.black); k.panel([[.6, 1.1], [.59, 1.03], [.55, 1.03], [.55, 1.1]], .14, M.black, { z: s * .29, bevel: .015 }) }); pegs(k, -.16, .35, M.metal, .12); k.both(s => k.rod([-.16, .35, s * .11], [-.16, .42, s * .11], .018, M.black)); stand(k, -.08, .21, .17)
      }
    },
    {
      id: 'noxaris', name: 'Noxaris R', cc: '1.000 cc, thể thao', color: 0x1d2027, about: 'Chiến binh bóng đêm: đen mờ viền đỏ, phuộc đồng, đĩa phanh lớn, cổ pô lộ thiên.',
      eng: [.02, .4, .19], sus: [[-.3, .51], [-.23, .74], 0],
      ride: { hip: [-.25, 1.0], lean: .6, grip: [.33, .93, .28], peg: [-.22, .46, .2] },
      make(k, P) {
        const copper = mat(0xb5602f, .5), smoke = mat(0x4b5160, .5)
        wheel(k, -.69, .315, .08, 'duc', { wide: 1.45, rim: M.black, disc: [1], cal: -1, calm: crimson }); wheel(k, .74, .305, .058, 'duc', { wide: 1.25, rim: M.black, disc: [1, -1], calm: crimson })
        for (const w of k.wheels) for (const s of [-1, 1]) w.k.add(new T.TorusGeometry(w.r - w.t * 1.62, .009, 6, 44), crimson, [0, 0, s * w.t * w.z * .8])
        const at = fork(k, [.74, .305], [.46, .99], { z: .12, up: copper, low: M.black, r: .027 })
        k.panel([[1.0, .5], [.93, .61], [.78, .665], [.6, .62], [.5, .51], [.53, .48], [.63, .57], [.78, .615], [.89, .56], [.96, .47]], .15, P, { smooth: 0, bevel: .018 }); k.both(s => k.panel([[.77, .63], [.68, .61], [.69, .44], [.77, .42]], .025, P, { smooth: 0, z: s * .092, bevel: .01 }))
        // đầu xe và kính cao
        k.panel([[1.0, .8], [.95, .92], [.78, 1.05], [.54, 1.08], [.5, .9], [.62, .76], [.84, .7], [.96, .73]], .27, P, { smooth: 0, bevel: .08 }); k.both(s => { k.panel([[.99, .82], [.9, .91], [.76, .93], [.84, .84]], .055, M.black, { smooth: 0, z: s * .1, bevel: .016 }); k.panel([[.985, .835], [.9, .895], [.8, .91], [.9, .855]], .062, led, { smooth: 0, z: s * .1, bevel: .018 }); k.rod([.94, .765, s * .1], [.72, .74, s * .135], .008, crimson) }); k.panel([[1.0, .8], [.96, .72], [.84, .7], [.88, .8]], .11, smoke, { smooth: 0, bevel: .03 })
        k.panel([[.88, .98], [.75, 1.15], [.59, 1.25], [.56, 1.23], [.62, 1.06]], .21, M.glass, { smooth: 0, bevel: .06 })
        // áo gió: cánh trên lớn, hở máy phía sau
        k.both(s => {
          k.panel([[.84, .86], [.8, .7], [.62, .58], [.54, .4], [.42, .22], [.2, .2], [.32, .4], [.34, .58], [.18, .74], [.34, .88], [.62, 1.0]], .075, P, { smooth: 0, z: s * .185, bevel: .03 })
          k.panel([[.56, .76], [.48, .62], [.44, .44], [.39, .44], [.41, .62], [.38, .7]], .02, M.black, { smooth: 0, z: s * .224, bevel: .006 }); k.tube([[.76, .88, s * .222], [.56, .87, s * .226], [.34, .8, s * .226], [.22, .745, s * .222]], .008, crimson); k.tube([[.43, .24, s * .222], [.53, .42, s * .226], [.6, .58, s * .224]], .006, crimson)
          k.panel([[.66, .92], [.52, .9], [.38, .84], [.56, .86]], .016, smoke, { smooth: 0, z: s * .224, bevel: .005 })
        })
        k.panel([[.5, .9], [.5, .62], [.44, .4], [.34, .24], [.24, .22], [.3, .44], [.3, .62], [.16, .78]], .3, M.black, { smooth: 0, bevel: .03 })
        // bình xăng và khung nhôm viền đỏ
        k.panel([[.45, .97], [.4, .82], [.12, .76], [-.08, .82], [-.1, .9], [.02, 1.02], [.22, 1.1], [.4, 1.08]], .27, P, { smooth: 0, bevel: .09 }); k.both(s => { k.tube([[.4, 1.02, s * .115], [.2, 1.0, s * .137], [.0, .92, s * .137], [-.08, .87, s * .11]], .008, crimson); k.panel([[.46, .88], [.42, .76], [.1, .62], [-.12, .5], [-.24, .5], [-.22, .62], [-.04, .76], [.2, .86]], .05, M.black, { smooth: 0, z: s * .13, bevel: .018 }); k.tube([[.3, .84, s * .158], [.08, .76, s * .158], [-.12, .64, s * .158]], .009, crimson) }); k.rod([.2, 1.06, 0], [.195, 1.11, 0], .04, M.metal)
        // yên và đuôi tách
        k.panel([[.0, .9], [-.1, .85], [-.3, .88], [-.44, .94], [-.45, 1.0], [-.38, .99], [-.28, .96], [-.08, .96]], .24, M.black, { bevel: .035 }); k.panel([[-.02, .86], [-.14, .74], [-.3, .78], [-.56, .94], [-.96, 1.12], [-.94, 1.17], [-.72, 1.15], [-.46, 1.02], [-.3, .92]], .15, P, { smooth: 0, bevel: .04 }); k.both(s => k.panel([[-.44, 1.02], [-.5, .96], [-.9, 1.12], [-.98, 1.18], [-.72, 1.17]], .05, P, { smooth: 0, z: s * .075, bevel: .018 })); k.panel([[-.44, 1.0], [-.56, 1.08], [-.74, 1.15], [-.8, 1.13], [-.6, 1.03]], .1, M.black, { smooth: 0, bevel: .03 }); k.both(s => k.tube([[-.34, .9, s * .079], [-.62, 1.0, s * .08], [-.9, 1.115, s * .1]], .006, crimson)); k.box([-.945, 1.135, 0], [.03, .035, .14], M.red, [0, 0, .3]); plate(k, [-.74, 1.03], [-1.0, .74])
        // máy lộ và chùm cổ pô
        four(k, .0, .4, .35, { w: .28, pipe: smoke, down: .19 }); k.both(s => k.rod([-.02, .44, s * .1], [-.08, .6, s * .13], .03, M.black)); rear(k, [-.69, .315], [-.2, .45], { z: .125, m: M.black, w: .075 }); shock(k, [-.32, .44], [-.21, .82], crimson, 0, .035); k.rod([-.32, .43, -.12], [-.32, .43, .12], .022, M.black).rod([-.18, .46, -.15], [-.18, .46, .15], .03, M.black)
        under(k, { a: [-.69, .315, .315], p: [-.2, .45], s: [-.14, .82], t: [-.66, 1.0], z: .125, c: crimson, plate: smoke, arm: smoke, w: .2 }); k.tube([[-.1, .21, .04], [-.24, .24, .13], [-.36, .34, .19]], .038, smoke); k.tube([[.14, .3, .12], [-.02, .24, .15], [-.2, .25, .15], [-.34, .33, .19]], .022, smoke); can(k, [-.34, .325, .19], [-.64, .55, .235], .058, smoke, M.black, .064); k.rod([-.42, .39, .2], [-.23, .47, .14], .014, M.black)
        k.both(s => { k.rod(Q(at(.94), s * .12), [.42, .94, s * .17], .018, M.black); k.rod([.43, .94, s * .14], [.32, .915, s * .35], .014, M.black); k.rod([.37, .926, s * .25], [.315, .913, s * .36], .023, M.rubber); k.tube([[.39, .93, s * .21], [.44, .925, s * .27], [.38, .91, s * .36]], .007, crimson, 10); k.tube([[.7, 1.04, s * .11], [.66, 1.1, s * .18], [.62, 1.13, s * .25]], .01, M.black, 10); k.panel([[.68, 1.17], [.66, 1.11], [.6, 1.1], [.6, 1.17]], .14, M.black, { z: s * .3, bevel: .015 }) })
        pegs(k, -.22, .4, M.metal, .13); k.both(s => k.rod([-.22, .4, s * .12], [-.2, .47, s * .12], .018, M.black)); stand(k, -.1, .29, .18)
      }
    },
    {
      id: 'baronik', name: 'Baronik', cc: '1.450 cc, đường trường', color: 0x17171b, about: 'Ông hoàng đường trường: máy chữ V mạ sáng, hai thùng da, sọc cam đồng, tiếng nổ trầm.',
      eng: [.06, .36, .17], sus: [[-.66, .4], [-.55, .62], .135],
      ride: { hip: [-.25, .8], lean: -.1, grip: [.14, 1.1, .4], peg: [.24, .32, .24] },
      make(k, P) {
        const flame = mat(0xd9772a, .5), leather = mat(0x1f1c1e, .25), chrome = M.metal
        wheel(k, -.72, .31, .09, 'nan', { wide: 1.25, rim: chrome, disc: [-1], cal: -1, calm: chrome }); wheel(k, .9, .315, .075, 'nan', { wide: 1.15, rim: chrome, disc: [1], calm: chrome })
        for (const w of k.wheels) for (const s of [-1, 1]) w.k.add(new T.TorusGeometry(w.r - w.t * 1.38, .017, 8, 44), cream, [0, 0, s * w.t * w.z * .9], [0, 0, 0], [1, 1, .5])
        const at = fork(k, [.9, .315], [.47, 1.0], { z: .125, up: chrome, low: chrome, r: .032, lo: .74 })
        // chắn bùn trước ôm sâu, sọc cam
        k.arc([.9, .315], .335, .362, .12, 2.85, .19, P); k.arc([.9, .315], .36, .368, .12, 2.85, .07, flame); k.both(s => { k.rod([.9, .315, s * .12], [.8, .655, s * .09], .01, chrome); k.rod([.9, .315, s * .12], [1.1, .6, s * .088], .01, chrome) })
        // đèn lớn và hai đèn phụ
        round(k, [.71, .9], .11, chrome); k.both(s => { k.rod([.62, .88, s * .06], Q(at(.84), s * .12), .02, chrome); k.rod([.64, .8, 0], [.64, .8, s * .19], .012, chrome); k.ball([.64, .8, s * .2], .055, chrome, [.7, 1, 1]); k.ball([.668, .8, s * .2], .048, M.lens, [.5, 1, 1]); blink(k, .6, .72, .17) }); k.rod([.64, .8, 0], [...at(.74), 0], .018, chrome).rod([.6, .72, -.17], [.6, .72, .17], .009, chrome)
        // bình xăng giọt nước, sọc cam đồng
        k.panel([[.46, .94], [.42, .82], [.22, .73], [-.04, .68], [-.13, .7], [-.02, .83], [.16, .94], [.34, .99]], .27, P, { bevel: .11 }); k.both(s => { k.panel([[.41, .9], [.36, .84], [.14, .77], [-.04, .735], [.06, .82], [.24, .895]], .016, flame, { z: s * .134, bevel: .005 }); k.panel([[.37, .88], [.32, .84], [.14, .79], [.03, .775], [.1, .82], [.24, .87]], .012, P, { z: s * .143, bevel: .004 }) }); k.rod([.16, .92, 0], [.14, .97, 0], .05, chrome); k.ball([.05, .865, 0], .06, chrome, [1.3, .45, 1])
        // yên hai tầng
        k.panel([[-.08, .71], [-.16, .74], [-.3, .7], [-.42, .73], [-.48, .8], [-.56, .84], [-.78, .84], [-.84, .8], [-.78, .74], [-.5, .68], [-.3, .62], [-.1, .63]], .3, leather, { bevel: .05 }); k.both(s => { for (let i = 0; i < 5; i++) k.ball([-.52 - i * .065, .775 + Math.min(i, 2) * .004, s * .147], .012, chrome) })
        // chắn bùn sau và thùng da đinh tán
        k.arc([-.72, .31], .34, .37, .5, 2.75, .23, P); k.arc([-.72, .31], .368, .376, 1.75, 2.75, .08, flame)
        k.both(s => {
          k.panel([[-.52, .62], [-.5, .42], [-.56, .36], [-.96, .36], [-1.02, .42], [-1.03, .6], [-.98, .64]], .15, leather, { z: s * .215, bevel: .035 }); k.panel([[-.5, .66], [-.5, .55], [-1.04, .54], [-1.05, .63], [-.98, .67]], .17, leather, { z: s * .215, bevel: .03 }); k.panel([[-.52, .55], [-.53, .535], [-1.02, .525], [-1.02, .54]], .175, flame, { smooth: 0, z: s * .215, bevel: .004 })
          for (const x of [-.64, -.88]) { k.box([x, .52, s * .297], [.035, .2, .012], M.black); k.box([x, .48, s * .305], [.045, .035, .012], chrome) } for (let i = 0; i < 9; i++) k.ball([-.55 - i * .055, .59, s * .302], .01, chrome)
          k.rod([-.6, .6, s * .09], [-.6, .6, s * .2], .018, chrome); k.rod([-.9, .6, s * .09], [-.9, .6, s * .2], .018, chrome); k.tube([[-.48, .36, s * .3], [-.5, .3, s * .3], [-1.04, .3, s * .3], [-1.08, .4, s * .28], [-1.06, .5, s * .24]], .011, chrome)
          k.rod([-.5, .31, s * .3], [-.56, .38, s * .24], .011, chrome)
        })
        k.ball([-1.08, .47, 0], .055, M.red, [.7, .9, 1.4]); k.rod([-1.04, .5, 0], [-1.08, .47, 0], .03, chrome); k.both(s => { k.rod([-1.06, .5, 0], [-1.07, .5, s * .13], .009, chrome); k.ball([-1.07, .5, s * .13], .028, M.amber) }); k.box([-1.1, .36, 0], [.014, .11, .17], M.white, [0, 0, -.2]); k.rod([-1.07, .47, 0], [-1.09, .38, 0], .014, chrome)
        // khung
        k.both(s => { k.tube([[.49, .9, s * .03], [.34, .78, s * .05], [.02, .67, s * .08], [-.2, .62, s * .1], [-.5, .64, s * .115], [-.72, .68, s * .115]], .022, M.black); k.tube([[.51, .84, s * .03], [.46, .5, s * .08], [.38, .25, s * .1], [.0, .21, s * .1], [-.18, .3, s * .1], [-.22, .62, s * .095]], .022, M.black); shock(k, [-.72, .33], [-.54, .64], chrome, s * .135, .032) }); k.rod([-.54, .635, -.14], [-.54, .635, .14], .014, M.steel)
        // máy chữ V
        k.panel([[.26, .38], [.2, .26], [-.06, .24], [-.22, .28], [-.24, .4], [-.06, .48], [.16, .48]], .26, M.steel, { bevel: .05 }); k.both(s => { k.disc([.06, .36, s * .135], .1, .035, chrome, 32); k.disc([.06, .36, s * .155], .06, .012, M.black, 28) }); k.disc([-.14, .34, .135], .06, .035, chrome, 28)
        for (const a of [-.42, .36]) { const u = [Math.sin(a), Math.cos(a)], o = [.03, .4], q = t => [o[0] + u[0] * t, o[1] + u[1] * t, 0]; k.rod(q(.03), q(.24), .065, M.black); for (let i = 0; i < 6; i++) k.add(new T.CylinderGeometry(.088, .088, .012, 24), chrome, q(.07 + i * .026), [0, 0, -a]); k.box(q(.245), [.17, .07, .17], chrome, [0, 0, -a]).box(q(.285), [.13, .03, .13], M.black, [0, 0, -a]); k.rod([.1, .47, .13], [q(.2)[0] + .03, q(.2)[1], .1], .01, chrome) }
        k.rod([.03, .56, 0], [.03, .56, .14], .04, chrome).disc([.03, .56, .16], .085, .055, chrome, 32).disc([.03, .56, .19], .06, .012, P, 28).disc([.03, .56, .197], .035, .01, flame, 24)
        rear(k, [-.72, .31], [-.16, .32], { z: .115 })
        // hai ống pô dài mạ sáng
        k.tube([[.18, .62, .06], [.32, .56, .12], [.34, .34, .17], [.18, .235, .19], [-.1, .225, .2]], .024, chrome); k.tube([[-.08, .6, .06], [-.15, .55, .13], [-.14, .36, .18], [-.2, .24, .2]], .024, chrome); can(k, [-.08, .225, .2], [-1.0, .225, .22], .046, chrome, M.black, .05); k.rod([-.3, .23, .2], [-.17, .31, .1], .014, M.black).rod([-.72, .23, .21], [-.72, .31, .12], .014, M.black)
        k.both(s => { k.rod([.2, .25, s * .08], [.2, .25, s * .22], .016, chrome); k.box([.22, .262, s * .24], [.26, .02, .1], M.black, [0, 0, .06]) }); stand(k, -.02, .22, .17)
        // ghi đông cao
        bars(k, at(.97), [.12, 1.1, .42], { m: chrome, y: 1.13 }); k.both(s => k.rod([...at(.97).map((v, i) => i ? v - .01 : v), s * .035], [at(.97)[0] - .005, 1.13, s * .035], .018, chrome)); mirrors(k, .18, 1.1, .3, .13, 1)
        k.both(s => k.tube([[-.62, .84, s * .1], [-.84, .86, s * .1], [-.9, 1.0, s * .07], [-.9, 1.0, 0]], .013, chrome)); k.panel([[-.86, .9], [-.88, 1.0], [-.91, 1.0], [-.9, .9]], .14, leather, { bevel: .02 }); k.rod([-.87, .9, -.1], [-.87, .9, .1], .01, chrome)
      }
    },
  ]
  return { list, fyrax, under, axles, stem, fork, rear, shock, single, four, bars, round, signal, plate, can, pegs, stand }
}
