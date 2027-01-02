// Bốn nơi chơi: gara, khu phố, Bãi Phế Liệu, đường đua Phố Đêm.
import { T, PI, V, M, Kit, MODELS, makeBike, makeHero, pose } from './models.js'
import { col, glow, rng, paint, sign, put, tree, pole, wires, house, crate, tires, wreck, blob, gradient, lights, ground, noise, pool, beacon, dressBike, spin } from './world.js'
import { TOWN, HOUSES, YARD, PHO_DEM, collide } from './maps.js'
import { drive, newBike, tune, Track, Rival, walls, even, RIVAL_SKILL, HALF } from './physics.js'
import { stats, currentBike, ready, forSale, shelf, raceRivals, BIKES, RACES, objective } from '../backend/rules.js'
import { engine, slide, sfx } from './sound.js'
import { Crowd } from './crowd.js'

const angle = a => Math.atan2(Math.sin(a), Math.cos(a)), near = (a, x, z) => Math.hypot(a.x - x, a.z - z)
export const CAST = {
  tu: { name: 'Bác Tư', look: { hair: 'vuot', hairC: 0xe4e4e4, skin: 0xd49a68, outfit: 'tho', top: 0xf2efe6, helmet: 'khong' } },
  lan: { name: 'Cô Lan', look: { hair: 'bob', hairC: 0x2a1b17, skin: 0xffdcc0, outfit: 'thun', top: 0xe77aa0, helmet: 'khong' } },
  tin: { name: 'Tín', look: { hair: 'ngan', hairC: 0x6b3a1e, skin: 0xf0bd8f, outfit: 'khoac', top: 0xf4b52a, helmet: 'khong' } },
  ha: { name: 'Hạ', look: { hair: 'duoi', hairC: 0xc9432f, skin: 0xf0bd8f, outfit: 'giap', top: 0x3a3d48, helmet: 'khong' } },
}
const npc = (sc, id, x, z, h) => { const g = makeHero(CAST[id].look); put(g, x, 0, z, -h); g.userData.base = h; sc.add(g); return g }

// Nhân vật đi bộ, hướng đi tính theo góc nhìn của máy quay.
class Walker {
  constructor(look) { this.hero = makeHero({ ...look, helmet: 'khong' }); this.x = this.z = this.h = this.ph = this.w = 0; this.act = '' }
  update(dt, input, yaw, map, t, speed = 4.7) {
    const f = input.y, r = input.x, l = Math.hypot(f, r), go = l > .1 && !this.act
    if (go) { const a = yaw + Math.atan2(r, f); this.h += angle(a - this.h) * Math.min(1, dt * 12); this.x += Math.cos(a) * speed * dt; this.z += Math.sin(a) * speed * dt }
    if (map) collide(this, .34, map); this.w += ((go ? 1 : 0) - this.w) * Math.min(1, dt * 10); this.ph += dt * 12.5
    this.draw(t)
  }
  draw(t) { const g = this.hero; g.position.set(this.x, 0, this.z); g.rotation.y = -this.h; pose(g, null, t, { walk: this.w, phase: this.ph, act: this.act, pull: this.pull }) }
}
// Người ngồi trên xe.
class Mount {
  constructor(bike, look, color) { this.g = bike; this.hero = makeHero({ ...look, helmet: look.helmet == 'khong' ? 'kin' : look.helmet, shell: color }); this.g.userData.tilt.add(this.hero) }
  draw(b, dt, t) { const g = this.g; g.position.set(b.x, 0, b.z); g.rotation.y = -b.h; g.userData.tilt.rotation.x = b.lean; spin(g, b.v, dt); pose(this.hero, g.userData.ride, t, { foot: Math.abs(b.v) < .6, turn: -b.steer * .25 }) }
}
// Máy quay đi sau lưng, tự lại gần khi bị đống sắt che.
class Chase {
  constructor() { this.yaw = 0; this.p = V(0, 0, 0); this.look = V(0, 0, 0); this.cut = true }
  set(cam, x, z, yaw, dt, { dist = 6, up = 3.4, aim = 1.2, lead = 2, map, k = 9, snap } = {}) {
    if (this.cut || snap) this.yaw = yaw; else this.yaw += angle(yaw - this.yaw) * Math.min(1, dt * k)
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw); let d = dist
    if (map) for (let q = .8; q < dist; q += .25) { const a = x - c * q, b = z - s * q, y = aim + (up - aim) * q / dist; if (map.solid.some(o => Math.abs(a - o[0]) < o[2] / 2 + .25 && Math.abs(b - o[1]) < o[3] / 2 + .25 && y < o[5] + .2)) { d = Math.max(1.4, q - .3); break } }
    this.d = this.cut ? d : Math.min(d, (this.d ?? d) + dt * 6)
    cam.position.set(x - c * this.d, aim + (up - aim) * Math.max(.45, this.d / dist), z - s * this.d); cam.lookAt(x + c * lead, aim, z + s * lead); this.cut = false
  }
}
class Place {
  constructor(G) { this.G = G; this.sc = new T.Scene(); this.sc.autoUpdate = true; this.t = 0; this.mark = beacon(); this.mark.visible = false; this.sc.add(this.mark); this.chase = new Chase() }
  spots() { return [] }
  nearest(p) { let b = null, d = 1e9; for (const s of this.spots()) { const q = near(p, s.x, s.z); if (q < s.r && q < d) { d = q; b = s } } return b }
  target(x, z) { this.mark.visible = x != null; if (x != null) { this.mark.position.set(x, 0, z); this.mark.userData.tick(this.t) } this.aim = x == null ? null : { x, z } }
  exit() { engine(false); slide(0) }
  closeup(cam, g, dt) { const h = g.userData.base, c = Math.cos(h), s = Math.sin(h), want = V(g.position.x + c * 2.3 - s * .75, 1.5, g.position.z + s * 2.3 + c * .75); cam.position.lerp(want, this.shot ? Math.min(1, dt * 6) : 1); this.shot = true; cam.lookAt(g.position.x - s * .15, 1.02, g.position.z + c * .15) }
}

// ---------- Gara ----------
// Ba bục ở giữa phòng: [x, z, cao]. Bục 1 đắt nhất đứng giữa, bục 2 bên trái, bục 3 rẻ nhất bên phải.
const STAND = [[0, -3.1, .62], [-2.35, -2.8, .42], [2.35, -2.8, .24]], BENCH = [-4.3, 2], PC = [13.2, -4.7]
// Phòng làm việc nối dài bên phải gara. Cửa thông nằm ở z từ -1.5 tới 1.3.
// Khu nhận xe cạnh cửa ra phố: ba pallet. Bên trái là bốn bục trưng bày xe của bạn.
const DOCK = [[5.8, 2.4], [5.8, 3.5], [5.8, 4.6]], MINE = [[-6.5, -4.5], [-6.5, -3.1], [-6.5, -1.7], [-6.5, -.3]]
// đồ đạc không đi xuyên qua được: [x, z, rộng x, rộng z]
const DESKS = [[10.4, -5.1, 1.5, .8], [18.2, -3.1, .6, 2.3], [17.7, .9, 1.1, 2.6], [15.9, .9, .9, 1.5], [9.15, 2.35, .5, .5], [18, -1.25, .5, .5], [14.95, -5, .4, .4]]
const OFFICE = { x0: 8.5, x1: 18.5, z0: -5.5, z1: 3, door: [-1.5, 1.3] }, inOffice = p => p.x > OFFICE.x0
export class Garage extends Place {
  constructor(G) {
    super(G); const sc = this.sc; sc.background = new T.Color(0x5b3a1c); this.sun = lights(sc, { dir: [5, 15, 11], span: 11, a: .62, s: .62 }); this.mark.scale.setScalar(.5)
    const tile = paint(256, 256, g => { for (let i = 0; i < 4; i++) { g.fillStyle = i == 0 || i == 3 ? '#b9543c' : '#c4614a'; g.fillRect(i % 2 * 128, (i >> 1) * 128, 128, 128); g.strokeStyle = '#96402d'; g.lineWidth = 4; g.strokeRect(i % 2 * 128, (i >> 1) * 128, 128, 128) } }); tile.wrapS = tile.wrapT = T.RepeatWrapping; tile.repeat.set(9, 7)
    ground(sc, 17, 14, new T.MeshLambertMaterial({ map: tile }), 0, 0, 1)
    const wall = new T.MeshLambertMaterial({ color: 0xffcf5e }), side = new T.MeshLambertMaterial({ color: 0xe9ad38 }), P = (w, h, x, y, z, ry, m) => { const q = put(new T.Mesh(new T.PlaneGeometry(w, h), m), x, y, z, ry); q.receiveShadow = true; sc.add(q); return q }
    P(17, 6, 0, 3, -5.5, 0, wall); P(14, 6, -8.5, 3, 1, PI / 2, side); P(17, .4, 0, .2, -5.48, 0, new T.MeshLambertMaterial({ color: 0xd99a2b }))
    sc.add(put(sign('GARA CHÚ BẢY', 5.2, 1, {}), 0, 5, -5.4)); this.saleSign = put(sign('KHU TRƯNG BÀY', 4.2, .78, { bg: '#1d6b4f' }), 0, 3.85, -5.35); sc.add(this.saleSign)
    sc.add(put(sign('XE TRƯNG BÀY CỦA BẠN', 3.7, .62, { bg: '#7a3fb0' }), -6.1, 3.1, -5.4));
    // tường trước chỉ thấy khi xoay máy quay vào trong
    P(17, 6, 0, 3, 7, PI, wall); P(6.4, 3.9, 0, 1.95, 6.98, PI, new T.MeshLambertMaterial({ map: paint(64, 256, (g, w, h) => { for (let i = 0; i < 12; i++) { g.fillStyle = i % 2 ? '#57a0da' : '#2f7fc2'; g.fillRect(0, i * h / 12, w, h / 12 + 1) } }) })); sc.add(put(sign('RA PHỐ', 3, .8, { bg: '#163f8c' }), 0, 4.5, 6.9, PI))
    const k = new Kit(), tb = col(0xd8352a, .3)
    k.box([BENCH[0], .06, BENCH[1]], [2.9, .12, 1.3], col(0x2456d6)).box([BENCH[0], .13, BENCH[1]], [2.6, .03, 1], M.metal)
    for (let i = 0; i < 3; i++) k.box([0, 1 + i * .85, -5.2], [4.4, .07, .5], M.brown); for (const x of [-2.15, 2.15]) k.box([x, 1.6, -5.2], [.08, 3.2, .5], M.brown)
    const r = rng(5), c = [0x2b7a9b, 0xe8402c, 0xf4b52a, 0x3b9b7a]; for (let i = 0; i < 3; i++) for (let j = 0; j < 7; j++) { const x = -1.85 + j * .6, y = 1.04 + i * .85; r() < .5 ? k.box([x, y + .18, -5.2], [.42, .36, .36], col(c[(i + j) % 4])) : r() < .6 ? k.add(new T.CylinderGeometry(.14, .14, .34, 14), col(c[(i * 2 + j) % 4]), [x, y + .17, -5.15]) : k.add(new T.TorusGeometry(.14, .05, 8, 16), M.steel, [x, y + .2, -5.1]) }
    k.box([-3.4, .5, -4.9], [1.1, 1, .7], tb); for (let i = 0; i < 4; i++) k.box([-3.4, .18 + i * .22, -4.54], [.95, .17, .03], M.metal).box([-3.4, .2 + i * .22, -4.52], [.4, .03, .04], M.black)
    crate(k, -7.7, 4.4, .8); crate(k, -7.6, 3.4, .6, 0, .3)
    k.box([0, .02, -2.9], [7.3, .03, 3.9], col(0xd99a2b)).box([7.2, .02, -.1], [2.5, .03, 2.5], col(0x2f7fc2)); tires(k, 7.6, -4.7, 4); crate(k, 6.5, -4.8, .7, 0, .2)
    this.office(k, P, sc)
    // khu nhận xe: cửa cuốn trên vách phải, vạch sọc vàng đen, ba pallet gỗ, chữ dưới sàn
    { const shut = paint(64, 256, (g, w, h) => { for (let i = 0; i < 14; i++) { g.fillStyle = i % 2 ? '#b9c0ca' : '#98a1ad'; g.fillRect(0, i * h / 14, w, h / 14 + 1) } }), tape = paint(256, 32, (g, w, h) => { g.fillStyle = '#ffd23f'; g.fillRect(0, 0, w, h); g.fillStyle = '#1c2340'; for (let x = -32; x < w; x += 64) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + 32, h); g.lineTo(x + 64, 0); g.lineTo(x + 32, 0); g.fill() } }); tape.wrapS = T.RepeatWrapping
      const gate = this.split[0], fr = new Kit(); gate.add(P(3.3, 2.7, 8.4, 1.35, 3.55, -PI / 2, new T.MeshLambertMaterial({ map: shut }))); for (const z of [1.85, 5.25]) fr.box([8.36, 1.4, z], [.14, 2.8, .16], col(0xffd23f)); fr.box([8.36, 2.8, 3.55], [.16, .18, 3.56], col(0xffd23f)); gate.add(fr.build(), put(sign('KHU NHẬN XE', 2.9, .62, { bg: '#1c2340', ink: '#ffd23f' }), 8.33, 3.35, 3.55, -PI / 2))
      for (const [x, z, w, r] of [[6.15, 1.72, 4.5, 0], [6.15, 5.28, 4.5, 0], [3.9, 3.5, 3.56, PI / 2]]) { const t = tape.clone(); t.needsUpdate = true; t.repeat.set(w / 1.2, 1); const q = new T.Mesh(new T.PlaneGeometry(w, .16), new T.MeshLambertMaterial({ map: t })); q.rotation.set(-PI / 2, 0, r); q.position.set(x, .015, z); q.receiveShadow = true; sc.add(q) }
      const lab = put(sign('KHU NHẬN XE', 2, .5, { bg: '#1c2340', ink: '#ffd23f' }), 2.65, .03, 3.9); lab.rotation.set(-PI / 2, 0, 0); sc.add(lab)
      for (const [x, z] of DOCK) { for (let i = 0; i < 5; i++) k.box([x, .15, z - .4 + i * .2], [2.2, .04, .15], col(0xc08a4e)); for (const a of [-.95, 0, .95]) k.box([x + a, .065, z], [.14, .13, .96], col(0x8d5f31)) } }
    // xe trưng bày của bạn: bốn bục dài, dải cờ ca rô sau lưng
    { const flag = paint(512, 64, (g, w, h) => { for (let x = 0; x < 16; x++) for (let y = 0; y < 2; y++) { g.fillStyle = (x + y) % 2 ? '#1c2340' : '#f6efe0'; g.fillRect(x * 32, y * 32, 32, 32) } }); P(5.9, .7, -8.46, 2.3, -2.4, PI / 2, new T.MeshLambertMaterial({ map: flag })); P(5.9, .1, -8.45, 1.9, -2.4, PI / 2, new T.MeshLambertMaterial({ color: 0x7a3fb0 }))
      for (const [x, z] of MINE) { k.box([x, .1, z], [2.4, .2, 1.06], col(0xf6efe0)).box([x, .21, z], [2.28, .03, .94], col(0x7a3fb0, .3)).box([x + 1.21, .1, z], [.03, .1, .8], glow(0xffe08a)) } }
    // khu trưng bày: ba bục tròn, mỗi bục một đèn rọi
    STAND.forEach(([x, z, y], i) => {
      k.add(new T.CylinderGeometry(.98, 1.06, y - .03, 40), col(0xf6efe0), [x, (y - .03) / 2, z]); k.add(new T.CylinderGeometry(.9, .9, .03, 40), col([0xffc42e, 0xb9c4d4, 0xd08a4e][i], .3), [x, y - .015, z]); k.add(new T.TorusGeometry(.99, .03, 8, 48), glow(0xffe08a), [x, y - .03, z], [PI / 2, 0, 0])
      k.rod([x, 5.8, z + .7], [x, 4.6, z + .7], .02, M.black); k.add(new T.ConeGeometry(.24, .34, 16, 1, true), M.black, [x, 4.5, z + .7]); k.ball([x, 4.38, z + .7], .1, glow(0xfff0b8))
      const n = put(sign(String(i + 1), .5, .5, { bg: ['#ffc42e', '#b9c4d4', '#d08a4e'][i], ink: '#1c2340' }), x, 2.35 + y * .4, z - .6); sc.add(n); k.rod([x, y, z - .66], [x, 2.2 + y * .4, z - .66], .025, M.steel)
    })
    // bàn máy tính
    { const [x, z] = PC; k.box([x, .74, z], [3, .07, .8], M.brown); for (const a of [-1.42, 1.42]) k.box([x + a, .36, z], [.07, .74, .72], M.brown); k.box([x, .5, z - .36], [2.8, .42, .04], M.brown); k.box([x + .42, .3, z + .05], [.2, .44, .46], M.black).box([x + .42, .42, z + .29], [.12, .03, .02], glow(0x39e0a0)).box([x, .8, z - .1], [.34, .03, .2], M.black).box([x, .9, z - .14], [.06, .2, .05], M.black).box([x, 1.24, z - .12], [.92, .58, .06], M.black).box([x - .04, .79, z + .18], [.5, .03, .17], col(0xf6efe0)).box([x + .34, .79, z + .18], [.08, .03, .12], col(0xf6efe0))
      const m = paint(512, 300, g => { g.fillStyle = '#0f2f6e'; g.fillRect(0, 0, 512, 300); g.fillStyle = '#ffd23f'; g.fillRect(0, 0, 512, 62); g.fillStyle = '#0b2455'; g.font = '800 40px sans-serif'; g.textAlign = 'center'; g.fillText('CHỢ XE', 256, 46); for (let i = 0; i < 3; i++) { g.fillStyle = '#f6efe0'; g.fillRect(24 + i * 160, 84, 144, 120); g.fillStyle = ['#ffb400', '#e8402c', '#3b9b7a'][i]; g.fillRect(56 + i * 160, 118, 80, 26); g.fillStyle = '#1c2340'; for (const q of [62, 130]) { g.beginPath(); g.arc(q + i * 160, 160, 19, 0, 7); g.fill() } g.fillStyle = '#39c98a'; g.fillRect(24 + i * 160, 220, 144, 44) } }); sc.add(put(new T.Mesh(new T.PlaneGeometry(.84, .5), new T.MeshBasicMaterial({ map: m })), x, 1.24, z - .085))
      // ghế xoay
      const q = z + 1.05, c = col(0xd8352a), a = -.5; k.box([x - .1, .48, q], [.5, .09, .48], c, [0, a, 0]).box([x - .1 - Math.sin(a) * -.26, .84, q + Math.cos(a) * .26], [.46, .56, .07], c, [0, a, 0]).rod([x - .1, .1, q], [x - .1, .46, q], .035, M.steel); for (let i = 0; i < 5; i++) { const r = i * 1.257; k.rod([x - .1, .1, q], [x - .1 + Math.cos(r) * .27, .05, q + Math.sin(r) * .27], .025, M.black).ball([x - .1 + Math.cos(r) * .27, .04, q + Math.sin(r) * .27], .04, M.black) } }
    for (const x of [-4, 0, 4]) { k.rod([x, 5.8, 0], [x, 4.9, 0], .02, M.black); k.add(new T.ConeGeometry(.42, .36, 18, 1, true), M.blue, [x, 4.8, 0]); k.ball([x, 4.66, 0], .13, glow(0xfff0b8)) }
    sc.add(k.build()); this.door = put(sign('RA PHỐ', 2.4, .66, { bg: '#163f8c' }), 0, .03, 3.9); this.door.rotation.set(-PI / 2, 0, 0); sc.add(this.door)
    this.map = { size: [18.1, 5.1], solid: [[-13.1, 0, 10, 14], [8.5, (OFFICE.z0 + OFFICE.door[0]) / 2, .3, OFFICE.door[0] - OFFICE.z0], [8.5, (OFFICE.door[1] + 7) / 2, .3, 7 - OFFICE.door[1]], [13.7, OFFICE.z1 + 1.8, 10.2, 4], ...DESKS, [...BENCH, 2.7, 1.1], [0, -5, 4.6, 1.2], [-3.4, -4.9, 1.2, .9], [PC[0], PC[1], 3.1, .9], [PC[0] - .1, PC[1] + 1.05, .5, .5], ...DOCK.map(([x, z]) => [x, z, 2.2, 1]), ...MINE.map(([x, z]) => [x, z, 2.4, 1.06]), ...STAND.map(([x, z]) => [x, z, 1.8, 1.8])] }; this.fixed = this.map.solid.length; this.orb = { f: null, a: 0, p: 0, a0: 0, p0: 0 }
    this.bikes = new T.Group(); sc.add(this.bikes); this.lan = npc(sc, 'lan', 3.1, 1.5, PI * .75)
  }
  // Phòng làm việc: bàn máy tính sát tường sau, bảng kế hoạch, cửa sổ, tủ sách, góc tiếp khách.
  office(k, P, sc) {
    const { x0, x1, z0, z1, door: [a, b] } = OFFICE, W = x1 - x0, D = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, lam = c => new T.MeshLambertMaterial({ color: c }), teal = lam(0x8ccac4), teal2 = lam(0x6fb3ae), dark = lam(0x2f6f78), gold = lam(0xe9ad38)
    const wood = paint(256, 256, g => { const r = rng(12); for (let i = 0; i < 4; i++) { g.fillStyle = ['#c98d55', '#c08349', '#d0965e', '#b97c44'][i]; g.fillRect(0, i * 64, 256, 64); g.fillStyle = '#8d5a2c'; g.fillRect(0, i * 64, 256, 3); g.fillRect(40 + r() * 170, i * 64, 3, 64) } }); wood.wrapS = wood.wrapT = T.RepeatWrapping; wood.repeat.set(4, 4)
    ground(sc, W, D, new T.MeshLambertMaterial({ map: wood }), 0, cx, cz)
    P(W, 6, cx, 3, z0, 0, teal); P(W, 1, cx, .5, z0 + .02, 0, dark); P(D, 6, x1, 3, cz, -PI / 2, teal2); P(D, 1, x1 - .02, .5, cz, -PI / 2, dark); P(W, 6, cx, 3, z1, PI, teal); P(W, 1, cx, .5, z1 - .02, PI, dark)
    // vách ngăn có cửa: mỗi bên một mặt, chỉ hiện mặt của phòng đang đứng để máy quay không bị che
    this.split = [-1, 1].map(s => { const g = new T.Group(), ry = s * PI / 2, x = x0 + s * .06, m = s < 0 ? gold : teal2; for (const [p, q] of [[z0, a], [b, s < 0 ? 8 : z1]]) g.add(P(q - p, 6, x, 3, (p + q) / 2, ry, m)); g.add(P(b - a, 3.1, x, 4.45, (a + b) / 2, ry, m)); g.add(put(sign(s < 0 ? 'PHÒNG LÀM VIỆC' : 'GARA', s < 0 ? 3.3 : 1.9, .62, { bg: s < 0 ? '#1f6f78' : '#d8352a' }), x + s * .04, 3.5, (a + b) / 2, ry)); sc.add(g); return g })
    for (const z of [a, b]) k.box([x0, 1.45, z], [.3, 2.9, .14], M.brown); k.box([x0, 2.93, (a + b) / 2], [.32, .14, b - a + .28], M.brown)
    const X = PC[0], back = z0 + .06
    sc.add(put(sign('CHỢ XE ONLINE', 3, .6, { bg: '#c2487a' }), X, 2.75, back))
    // màn hình phụ, đèn bàn, cốc, giấy tờ
    k.box([X - .98, .8, PC[1] - .1], [.3, .03, .2], M.black).box([X - .98, .9, PC[1] - .14], [.06, .2, .05], M.black).box([X - .98, 1.2, PC[1] - .1], [.72, .48, .06], M.black, [0, .22, 0])
    const info = paint(360, 240, g => { g.fillStyle = '#12352f'; g.fillRect(0, 0, 360, 240); g.strokeStyle = '#39e0a0'; g.lineWidth = 7; g.beginPath(); [200, 150, 168, 96, 112, 52].forEach((y, i) => g.lineTo(28 + i * 60, y)); g.stroke(); g.fillStyle = '#ffd23f'; [60, 90, 74, 120, 150].forEach((h, i) => g.fillRect(36 + i * 60, 222 - h * .5, 30, h * .5)) }); sc.add(put(new T.Mesh(new T.PlaneGeometry(.64, .4), new T.MeshBasicMaterial({ map: info })), X - .972, 1.2, PC[1] - .066, .22))
    k.add(new T.CylinderGeometry(.13, .15, .04, 16), M.red, [X + 1.15, .8, PC[1] - .1]).rod([X + 1.15, .8, PC[1] - .1], [X + 1.25, 1.2, PC[1] - .2], .02, M.steel).rod([X + 1.25, 1.2, PC[1] - .2], [X + 1, 1.42, PC[1]], .02, M.steel).add(new T.ConeGeometry(.15, .2, 16, 1, true), M.red, [X + .96, 1.4, PC[1] + .03], [.3, 0, -.5]).ball([X + .94, 1.35, PC[1] + .04], .06, glow(0xfff0b8))
    k.add(new T.CylinderGeometry(.06, .05, .13, 14), col(0xffd23f), [X + .72, .85, PC[1] + .2]); for (let i = 0; i < 4; i++) k.box([X - .85, .79 + i * .018, PC[1] + .2], [.32, .016, .24], col(i % 2 ? 0xffffff : 0xf0e2c0), [0, i * .16, 0])
    // cửa sổ nhìn ra phố
    const view = paint(300, 220, g => { const q = g.createLinearGradient(0, 0, 0, 220); q.addColorStop(0, '#4aa7e8'); q.addColorStop(1, '#fdf0cf'); g.fillStyle = q; g.fillRect(0, 0, 300, 220); ['#f7c04a', '#7fc8c2', '#f2a48a', '#9db8e8', '#e9899b'].forEach((c, i) => { const h = 70 + (i * 37) % 60; g.fillStyle = c; g.fillRect(i * 62 - 4, 220 - h, 60, h); g.fillStyle = '#2f5f8f'; for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) g.fillRect(i * 62 + 8 + x * 24, 232 - h + y * 30, 12, 16) }) })
    sc.add(put(new T.Mesh(new T.PlaneGeometry(2, 1.45), new T.MeshBasicMaterial({ map: view })), 10.3, 2.35, back)); for (const q of [-1, 0, 1]) k.box([10.3 + q * 1.02, 2.35, back], [.08, 1.55, .1], col(0xf6efe0)); for (const q of [-.76, .76]) k.box([10.3, 2.35 + q, back], [2.2, .1, .14], col(0xf6efe0)); k.box([10.3, 1.52, back + .1], [2.3, .07, .3], col(0xf6efe0))
    // bảng kế hoạch độ xe
    const plan = paint(600, 360, (g, w, h) => {
      g.fillStyle = '#fdfbf3'; g.fillRect(0, 0, w, h); g.fillStyle = '#163f8c'; g.font = "800 42px 'Baloo 2', sans-serif"; g.textAlign = 'center'; g.fillText('KẾ HOẠCH ĐỘ XE', w / 2, 50); g.strokeStyle = '#2f7fc2'; g.lineWidth = 7; for (const x of [150, 330]) { g.beginPath(); g.arc(x, 250, 52, 0, 7); g.stroke(); g.beginPath(); g.arc(x, 250, 10, 0, 7); g.stroke() }
      g.fillStyle = '#2f7fc2'; g.beginPath(); g.moveTo(96, 176); g.lineTo(196, 168); g.quadraticCurveTo(250, 120, 296, 160); g.lineTo(286, 196); g.lineTo(262, 262); g.lineTo(196, 262); g.lineTo(186, 200); g.closePath(); g.fill(); g.lineWidth = 11; g.beginPath(); g.moveTo(330, 250); g.lineTo(286, 128); g.lineTo(252, 112); g.moveTo(150, 250); g.lineTo(220, 240); g.stroke(); g.fillStyle = '#ffd23f'; g.beginPath(); g.arc(310, 160, 15, 0, 7); g.fill()
      g.textAlign = 'left'; g.font = "600 27px 'Baloo 2', sans-serif"; ['Động cơ', 'Bộ nồi', 'Lốp nhựa', 'Giảm xóc', 'Phanh'].forEach((t, i) => { g.strokeStyle = g.fillStyle = i < 2 ? '#1d8a5a' : '#8a90a0'; g.lineWidth = 4; g.strokeRect(424, 100 + i * 46, 24, 24); if (i < 2) { g.beginPath(); g.moveTo(428, 112 + i * 46); g.lineTo(435, 121 + i * 46); g.lineTo(450, 98 + i * 46); g.stroke() } g.fillText(t, 462, 122 + i * 46) })
      for (const [x, y, c] of [[30, 90, '#ffd23f'], [34, 290, '#ff9ab8']]) { g.fillStyle = c; g.fillRect(x, y, 52, 48) }
    })
    k.box([16.5, 2.35, back], [2.75, 1.7, .08], M.steel); sc.add(put(new T.Mesh(new T.PlaneGeometry(2.6, 1.56), new T.MeshLambertMaterial({ map: plan })), 16.5, 2.35, back + .05)); k.box([16.5, 1.47, back + .1], [2.4, .05, .16], M.steel)
    // tủ hồ sơ và tủ sách
    for (let j = 0; j < 2; j++) { k.box([10 + j * .75, .6, z0 + .4], [.7, 1.2, .6], col(0x2f7fc2)); for (let i = 0; i < 3; i++) k.box([10 + j * .75, .25 + i * .38, z0 + .71], [.6, .32, .03], col(0x57a0da)).box([10 + j * .75, .28 + i * .38, z0 + .74], [.2, .03, .03], M.steel) }
    const r = rng(8), bx = x1 - .3; for (const z of [-4.2, -2]) k.box([bx, 1.35, z], [.5, 2.7, .07], M.brown); for (let i = 0; i < 4; i++) { k.box([bx, .1 + i * .82, -3.1], [.5, .07, 2.2], M.brown); if (i < 3) for (let z = -4.05; z < -2.2;) { const t = .09 + r() * .08, h = .42 + r() * .2; if (r() < .88) k.box([bx, .14 + i * .82 + h / 2, z + t / 2], [.32, h, t * .9], col([0xe8402c, 0xf4b52a, 0x3b9b7a, 0x2b7a9b, 0x7a5bb5, 0xf6efe0][Math.floor(r() * 6)])); z += t } }
    k.add(new T.CylinderGeometry(.1, .04, .24, 14), M.gold, [bx, 2.82, -3.5]).ball([bx, 3, -3.5], .13, M.gold, [1, .9, 1]).add(new T.CylinderGeometry(.1, .12, .06, 14), M.black, [bx, 2.67, -3.5])
    // góc tiếp khách
    k.box([15.9, .02, .9], [4.2, .03, 3.2], col(0xf2c14e)).box([15.9, .03, .9], [3.8, .03, 2.8], col(0xe9694a))
    const so = col(0x2b7a9b), cu = col(0x3b93b8); k.box([17.6, .3, .9], [.95, .4, 2.4], so).box([18, .72, .9], [.28, .7, 2.4], so); for (const z of [-.38, 2.18]) k.box([17.6, .5, z], [.95, .5, .22], so); for (const z of [.4, 1.4]) k.box([17.5, .56, z], [.78, .16, .94], cu); k.box([17.72, .84, .3], [.16, .42, .42], col(0xffd23f), [0, .2, .25])
    k.box([15.9, .44, .9], [.8, .06, 1.4], M.brown); for (const p of [-.32, .32]) for (const q of [-.6, .6]) k.rod([15.9 + p, 0, .9 + q], [15.9 + p, .42, .9 + q], .035, M.brown); k.box([15.85, .49, .65], [.3, .03, .4], col(0xe8402c), [0, .3, 0]).add(new T.CylinderGeometry(.06, .05, .12, 14), col(0xffffff), [15.95, .53, 1.25])
    // chậu cây
    for (const [x, z, q] of [[9.15, 2.35, 1], [18, -1.25, .8], [14.95, -5, .7]]) { k.add(new T.CylinderGeometry(.27 * q, .2 * q, .46 * q, 16), col(0xd8673a), [x, .23 * q, z]); for (let i = 0; i < 7; i++) { const t = i * .9, l = .34 * q; k.ball([x + Math.cos(t) * l * .8, (.8 + i % 3 * .22) * q, z + Math.sin(t) * l * .8], .24 * q, col(i % 2 ? 0x4f9a4a : 0x6db65a), [1, 1.3, 1]) } }
    for (const x of [11.3, 15.6]) { k.rod([x, 5.9, -.9], [x, 4.7, -.9], .02, M.black); k.add(new T.CylinderGeometry(.5, .5, .1, 24), col(0xf6efe0), [x, 4.65, -.9]); k.add(new T.CylinderGeometry(.44, .44, .03, 24), glow(0xfff0b8), [x, 4.59, -.9]) }
  }
  refresh() {
    const s = this.G.state, B = this.bikes; B.clear(); this.items = []; this.show = []
    const add = (b, x, z, ry, color) => { const g = dressBike(b, color); put(g, x, 0, z, ry); B.add(g); return g }
    if (!s.origin) this.dusty = ['bopho', 'traucon', 'socl'].map((id, i) => { const [x, z, y] = STAND[[1, 0, 2][i]], g = add({ id, slots: {} }, x, z, .25); g.position.y = y; return g })
    else {
      const cur = add(currentBike(s), ...BENCH, 0); cur.position.y = .15
      shelf(s).forEach((id, i) => { // bục có xe thì hiện xe, bục trống thì mời chọn xe
        const [x, z] = MINE[i], b = s.bikes.find(b => b.id == id); if (b) add(b, x, z, 0).position.y = .225; if (b || s.bikes.length > 1) this.items.push({ x: x + 1.65, z, r: 1.1, label: b ? `Xe của bạn: ${BIKES[id].name}` : 'Bục trống: chọn xe trưng bày', run: () => this.G.ui.mine(i) })
      })
      const dock = s.dock ?? [], wait = s.orders ?? []
      dock.slice(0, DOCK.length).forEach((id, i) => {
        const [x, z] = DOCK[i], g = add({ id, slots: {} }, x, z, PI), bow = new Kit(), red = col(0xe8402c, .3); g.position.y = .17; for (const a of [-1, 1]) bow.add(new T.TorusGeometry(.13, .045, 8, 18), red, [0, 1.12, a * .14], [0, PI / 2, a * .5]); bow.ball([0, 1.1, 0], .07, red); const m = bow.build(); m.position.set(x + .12, .1, z); B.add(m)
        this.items.push({ x: x - 1.6, z, r: 1.3, label: `Nhận xe ${BIKES[id].name}`, run: () => this.G.takeBike(id) })
      })
      if (wait.length) B.add(this.soon = put(sign(`ĐANG GIAO ${wait.length} XE`, 2.1, .44, { bg: '#1d6b4f' }), 8.3, 3.95, 3.55, -PI / 2))
      for (const q of forSale(s)) {
        const [x, z, y] = STAND[q.rank - 1], g = add(q, x, z, .35 + q.rank * .4); g.position.y = y; this.show.push(g)
        B.add(put(sign(`${q.price.toLocaleString('vi-VN')} xu`, 1.25, .34, { bg: '#ffd23f', ink: '#1c2340' }), x, Math.max(.2, y * .5), z + 1.09)); this.items.push({ x, z: z + 1.3, r: 1.25, label: `Xem bục ${q.rank}: ${BIKES[q.id].name}`, run: () => this.G.ui.sale(q.rank)})
      }
    }
    this.map.solid.length = this.fixed
    for (const g of B.children) if (g.userData.wheels && g.position.y == 0) this.map.solid.push([g.position.x, g.position.z, 1.7, .6])
  }
  enter() { this.w?.hero && this.sc.remove(this.w.hero); this.w = new Walker(this.G.state.look); Object.assign(this.w, { x: 1.2, z: 2.6, h: -PI / 2 }); this.sc.add(this.w.hero); this.refresh(); this.cam = null }
  spots() {
    return [{ x: 0, z: 3.9, r: 1.5, label: 'Ra phố', run: () => this.G.leaveGarage() }, { x: BENCH[0] + .3, z: BENCH[1] + .9, r: 1.7, label: 'Độ xe và kho đồ', run: () => this.G.ui.tune() }, { x: PC[0] - .7, z: PC[1] + 1.5, r: 1.4, label: 'Mở máy tính mua xe mới', run: () => this.G.ui.store() }, ...this.items]
  }
  update(dt, cam, input) {
    this.t += dt; const G = this.G, s = G.state, w = this.w, f = G.focus, O = this.orb; if (O.f != f) { if (!O.f) { O.a0 = O.a; O.p0 = O.p } O.f = f; O.a = f ? 0 : O.a0; O.p = f ? 0 : O.p0 }
    if (input.drag) { O.a -= input.dx * .006; O.p += input.dy * .005 }
    w.update(dt, f || G.ui.busy ? { x: 0, y: 0 } : input, -PI / 2 - O.a, this.map, this.t)
    const off = inOffice(w); this.split[0].visible = !off; this.split[1].visible = off; if (this.soon) this.soon.visible = !off; this.sun(off ? 13 : 0, 0)
    const greet = f == 'intro' || !s.origin; this.lan.position.set(greet ? 3.1 : 4.3, 0, greet ? 1.5 : -2.2); pose(this.lan, null, this.t, { act: f == 'intro' ? 'vay' : '' }); let want, look, c = null
    if (f == 'choose') { const g = this.dusty[G.pick].position; want = V(g.x * .9 + .5, g.y + 1.25, g.z + 4.6); look = V(g.x + .55, g.y + .5, g.z); c = g }
    else if (f == 'tune') { const [x, z] = BENCH; want = V(x + 1.5, 1.35, z + 4.1); look = V(x + .95, .62, z); c = V(x, 0, z) }
    else if (f == 'sale') { want = V(1.7, 2.7, 5.2); look = V(1.7, 1, -3); c = V(0, 0, -3) }
    else if (f == 'mine') { want = V(-1.4, 3.1, 3.4); look = V(-4.9, .6, -2.3); c = V(-6.5, 0, -2.4) }
    else if (f == 'pc') { want = V(PC[0] + .35, 1.55, PC[1] + 2.5); look = V(PC[0] + .55, 1.12, PC[1] - .15) }
    else if (f == 'look') { const q = w; want = V(q.x + Math.cos(q.h) * 3.1 + .2, 1.25, q.z + Math.sin(q.h) * 3.1); look = V(q.x + .55, .85, q.z); c = V(q.x, 0, q.z) }
    else if (f == 'intro') { want = V(1.6, 1.65, 4.5); look = V(3, 1, 1.5) }
    else if (off) { const x = 13.4 + (w.x - 13.4) * .45; want = V(x, 4.6, 8.3); look = V(x, .9, w.z * .2 - 1.4); c = look.clone() }
    else { want = V(w.x * .5, 5, 10.4); look = V(w.x * .55, .7, w.z * .2 - .1); c = look.clone() }
    if (c) { // kéo ngang thì quay quanh vật đang xem, kéo dọc thì nâng hoặc hạ máy quay
      const v = want.clone().sub(look), r = v.length(), e = Math.asin(v.y / r), E = Math.max(.07, Math.min(1.4, e + O.p)), h = Math.atan2(v.x, v.z); O.p = E - e
      const Y = V(0, 1, 0); look.sub(c).applyAxisAngle(Y, O.a).add(c); want.set(Math.sin(h + O.a) * Math.cos(E) * r, Math.sin(E) * r, Math.cos(h + O.a) * Math.cos(E) * r).add(look)
    }
    const k = this.cam ? Math.min(1, dt * (input.drag ? 16 : 6)) : 1; this.cam ??= { p: want.clone(), l: look.clone() }; this.cam.p.lerp(want, k); this.cam.l.lerp(look, k); cam.position.copy(this.cam.p); cam.lookAt(this.cam.l)
    w.hero.visible = !['tune', 'choose', 'sale', 'pc', 'mine', 'intro'].includes(f); this.show.forEach(g => g.rotation.y += dt * .35); if (s.started && s.origin) { const o = objective(s); f ? this.target() : o.to == 'garage' ? s.dock?.length && /nhận xe/.test(o.text) ? this.target(DOCK[0][0] - 1.6, DOCK[0][1]) : (/mua/.test(o.text) ? this.target(PC[0] - .7, PC[1] + 1.5) : this.target(BENCH[0], BENCH[1] + 1)) : this.target(0, 3.6) } else this.target()
    return w
  }
}

// ---------- Khu phố ----------
const PARK = [18.9, 0, -23]
const LOOKS = { hair: ['ngan', 'duoi', 'vuot', 'bob'], hairC: [0x2a1b17, 0x6b3a1e, 0x2a1b17, 0xd9a441, 0x8d8d92], skin: [0xf0bd8f, 0xd49a68, 0xffdcc0, 0xa66c42, 0x6e4429], outfit: ['thun', 'khoac', 'tho'], top: [0xf4b52a, 0x2b7a9b, 0xe77aa0, 0xf2efe6, 0x3b9b7a, 0xe8402c, 0x7a5bb5] }
const passer = i => Object.fromEntries([['helmet', 'khong'], ...Object.entries(LOOKS).map(([k, l]) => [k, l[i % l.length]])])
export class Town extends Place {
  constructor(G) {
    super(G); const sc = this.sc; sc.background = gradient('#4aa7e8', '#a9dcf5', '#fdf0cf'); sc.fog = new T.Fog(0xcfeaf3, 60, 150); this.sun = lights(sc, { span: 26, a: .5, s: .68, dir: [13, 27, 3] })
    const G1 = new T.MeshLambertMaterial({ map: noise('#8a8f9c', ['#838896', '#9196a3']) }); G1.map.repeat.set(20, 4); const walk = noise('#e3cfa8', ['#dbc59b', '#ead8b5', '#d4bc90']); walk.repeat.set(24, 14)
    ground(sc, 200, 110, new T.MeshLambertMaterial({ map: walk }), -.02); ground(sc, 122, 12, G1, 0); ground(sc, 9, 30, G1, .005, 22, -19)
    const k = new Kit(), w = col(0xfdf6e6); for (let x = -50; x < 58; x += 4) k.box([x, .012, 0], [2, .01, .18], w)
    for (const s of [-1, 1]) for (let x = -52; x < 58; x += 2) if (s > 0 || Math.abs(x - 22) > 5) k.box([x, .06, s * 6.1], [1.96, .16, .28], col(x % 4 ? 0xf6efe0 : 0xe8402c)); for (let i = 0; i < 6; i++) k.box([12.5, .012, -5 + i * 2], [2.6, .01, .9], w)
    for (const h of HOUSES) house(k, h)
    const free = (x, side) => Object.values(TOWN.at).every(a => a[1] * side < 1 || Math.abs(a[0] - x) > 6.5); for (let x = -42; x < 56; x += 6) { if (x % 12 && free(x, 1)) tree(k, x, 8.9, .95, 0x4f9a4a); if (!(x % 12) && free(x, -1) && Math.abs(x - 22) > 7) tree(k, x, -9, .85, 0x58a852) }
    const pl = [-48, -30, -14, 4, 29, 44, 58]; for (const x of pl) pole(k, x, -6.9, 7, 1); wires(k, pl.map(x => [x, 6.5, -6.9]))
    // gara ở đầu phố
    k.box([-58, 3, 0], [8, 6, 18], col(0xf7c04a)).box([-58, 6.1, 0], [8.5, .4, 18.5], w).box([-53.9, 1.9, 0], [.2, 3.8, 6], M.black); for (let i = 0; i < 4; i++) k.box([-53.8, 3.6 - i * .2, 0], [.16, .17, 5.8], col(i % 2 ? 0x57a0da : 0x2f7fc2)); tires(k, -52.8, -5.5, 5); tires(k, -52.6, 5.6, 3)
    sc.add(put(sign('GARA CHÚ BẢY', 9, 1.7), -53.85, 4.95, 0, PI / 2))
    // tiệm cô Lan
    const [lx] = TOWN.at.lan; k.box([lx - 1.8, .45, -8.9], [3, .9, .8], M.brown).box([lx - 1.8, .95, -8.9], [3.2, .1, 1], w); for (let i = 0; i < 4; i++) k.add(new T.TorusGeometry(.2, .07, 8, 18), i % 2 ? M.rubber : M.steel, [lx - 2.9 + i * .72, 1.22, -8.9], [0, .4, 0]); tires(k, lx - 4, -8.8, 4); for (let i = 0; i < 2; i++) crate(k, lx + 2.2, -9 + i * .2, .6, i * .6, i * .4)
    sc.add(put(sign('PHỤ TÙNG CÔ LAN', 6.4, 1.1, { bg: '#c2487a' }), lx, 3.7, -9.2))
    // chỗ bác Tư
    const [tx] = TOWN.at.tu; k.box([tx - 2, .5, -8.3], [1.7, .08, .8], w); for (const a of [-.7, .7]) k.box([tx - 2 + a, .25, -8.3], [.08, .5, .6], M.steel); k.rod([tx - 4, 0, -8.4], [tx - 4, 4.1, -8.4], .07, M.steel).rod([tx + 1.4, 0, -8.4], [tx + 1.4, 4.1, -8.4], .07, M.steel); for (let i = 0; i < 2; i++) k.add(new T.ConeGeometry(.2, .55, 14), M.red, [tx + 1.9 + i * .7, .28, -7])
    sc.add(put(sign('ĐĂNG KÝ GIẢI ĐUA', 5.4, 1.05, { bg: '#163f8c', ink: '#ffd23f' }), tx - 1.3, 3.5, -8.35)); k.add(new T.CylinderGeometry(.09, .03, .2, 12), M.gold, [tx - 2.3, .72, -8.3]).ball([tx - 2.3, .88, -8.3], .12, M.gold, [1, .9, 1])
    // quán cà phê
    const [cx] = TOWN.at.tin; for (let i = 0; i < 3; i++) { const x = cx - 3 + i * 2.6 - (i == 1 ? .4 : 0), z = 9 + (i % 2) * .2; if (i == 1) continue; k.box([x, .5, z], [.7, .07, .7], col(0x2f7fc2)); for (const a of [-.28, .28]) for (const b of [-.28, .28]) k.rod([x + a, 0, z + b], [x + a, .5, z + b], .03, col(0x2f7fc2)); for (const a of [-.75, .75]) k.add(new T.CylinderGeometry(.19, .23, .32, 12), M.red, [x + a, .17, z]); k.add(new T.CylinderGeometry(.05, .04, .14, 10), M.brown, [x, .6, z]) }
    sc.add(put(sign('CÀ PHÊ CÓC', 4.2, .95, { bg: '#6b4326', ink: '#ffe9b8' }), cx, 3.7, 9.3, PI)); put(makeBike('denui', 0xe8402c), 36.6, 0, 8.3, PI * .9); this.haBike = put(makeBike('denui', 0xe8402c), 36.6, 0, 8.3, PI * .9); sc.add(this.haBike)
    // cổng bãi phế liệu
    for (const s of [-1, 1]) { k.box([59, 2.4, s * 5.2], [1, 4.8, 1], col(0x8a5a36)); for (let i = 0; i < 4; i++) k.box([59, 1.3, s * (6.3 + i * 1.1)], [.25, 2.6, 1], col([0x7d8592, 0xb9533f, 0x8a8f98, 0x9c6b3f][i])) } wreck(k, 57.3, 0, 7.6, 0x3b9b7a, .5); tires(k, 57, -7.2, 5); k.box([59, 4.9, 0], [.5, .3, 11.5], col(0x8a5a36))
    sc.add(put(sign('BÃI PHẾ LIỆU', 7.4, 1.5, { bg: '#7a4a2c', ink: '#ffd23f' }), 58.6, 5.7, 0, -PI / 2))
    // cổng Phố Đêm
    for (const s of [-1, 1]) { k.box([22 + s * 4.9, 2.6, -28], [.7, 5.2, .7], col(0x3b2a78)); for (let i = 0; i < 5; i++) k.box([22 + s * 4.9, .6 + i, -27.6], [.74, .18, .1], glow(i % 2 ? 0xff5fc4 : 0x39c6ff)) } k.box([22, 1.3, -33], [14, 2.6, .3], col(0x3b2a78)); for (let i = 0; i < 8; i++) for (let j = 0; j < 2; j++) k.box([18.5 + i, .02, -27.5 + j], [1, .02, 1], (i + j) % 2 ? M.black : w)
    sc.add(put(sign('PHỐ ĐÊM', 9, 1.7, { bg: '#1b1440', ink: '#ff8fd8', lit: true }), 22, 5.4, -27.7)); for (const z of [-20, -24]) for (const x of [16.6, 27.4]) tree(k, x, z, 1)
    for (let i = 0; i < 3; i++) for (let j = 0; j < 13; j++) { const f = j / 12, x = [-36, -2, 40][i]; k.box([x, 6.4 - Math.sin(f * PI) * .9, -6.5 + f * 15], [.03, .34, .42], col([0xe8402c, 0xffd23f, 0x2b7a9b][j % 3])) }
    sc.add(k.build(true, .02))
    this.npc = { tu: npc(sc, 'tu', ...TOWN.at.tu, PI / 2), lan: npc(sc, 'lan', ...TOWN.at.lan, PI / 2), tin: npc(sc, 'tin', ...TOWN.at.tin, -PI / 2), ha: npc(sc, 'ha', ...TOWN.at.ha, -PI / 2) }
    this.crowd = new Crowd(); this.folk = this.crowd.list.map((_, i) => { const g = makeHero(passer(i)); g.scale.setScalar(.93 + i % 4 * .04); sc.add(g); return g })
  }
  enter(from) {
    // Trong phố luôn đi bộ. Xe đậu sẵn ở cổng Phố Đêm, lên xe khi vào đường đua.
    const s = this.G.state, b = currentBike(s); this.bike && this.sc.remove(this.bike); this.w && this.sc.remove(this.w.hero); this.bike = null
    const at = from == 'yard' ? [51, 1.5, PI] : from == 'race' ? [22, -20, PI / 2] : TOWN.start
    if (ready(b)) { this.bike = put(dressBike(b), ...PARK, PI / 2); this.sc.add(this.bike) }
    this.w = new Walker(s.look); Object.assign(this.w, { x: at[0], z: at[1], h: at[2] }); this.sc.add(this.w.hero); this.wy = at[2]
    this.chase.cut = true; this.chase.yaw = at[2]; this.npc.tin.visible = s.races.small.runs > 0
  }
  spots() {
    const A = TOWN.at, G = this.G, o = []; for (const id of ['tu', 'lan', 'tin', 'ha']) if (this.npc[id].visible) o.push({ x: A[id][0], z: A[id][1], r: 4, label: `Nói chuyện với ${CAST[id].name}`, run: () => G.talk(id) })
    o.push({ x: A.garage[0], z: 0, r: 5, label: 'Vào gara', run: () => G.go('garage') }, { x: A.yard[0], z: 0, r: 5.5, label: 'Vào Bãi Phế Liệu tìm đồ', run: () => G.enterYard() }, { x: 22, z: -26, r: 6, label: 'Lên xe vào đường đua Phố Đêm', run: () => G.ui.races() }); return o
  }
  update(dt, cam, input) {
    this.t += dt; const G = this.G, free = G.ui.busy || G.focus, p = this.w, inp = free ? { x: 0, y: 0 } : input, moving = Math.hypot(inp.x, inp.y) > .1
    p.update(dt, inp, this.chase.yaw, TOWN, this.t, inp.run ? 8 : 4.7)
    if (this.bike) { const dx = p.x - PARK[0], dz = p.z - PARK[2], d = Math.hypot(dx, dz) || .01; if (d < 1.1) { p.x += dx / d * (1.1 - d); p.z += dz / d * (1.1 - d) } }
    this.crowd.update(dt, p); this.crowd.list.forEach((q, i) => { const g = this.folk[i]; g.position.set(q.x, 0, q.z); g.rotation.y = -q.h; pose(g, null, this.t + i, { walk: q.w * .6, phase: q.ph, act: q.near && q.w < .2 ? 'vay' : '' }) })
    for (const id in this.npc) { const g = this.npc[id], d = near(p, g.position.x, g.position.z), h = d < 9 ? Math.atan2(p.z - g.position.z, p.x - g.position.x) : g.userData.base, talk = G.focus == id, cur = -g.rotation.y, nh = cur + angle((talk ? g.userData.base : h) - cur) * Math.min(1, dt * 5); g.rotation.y = -nh; pose(g, null, this.t + id.length, { act: d < 9 && d > 4.2 && !talk ? 'vay' : '' }) }
    if (this.npc[G.focus]) this.closeup(cam, this.npc[G.focus], dt)
    else { if (this.shot) { this.shot = false; this.chase.cut = true } this.wy += input.dx * .005 + (moving ? angle(p.h - this.wy) * dt * .9 : 0); this.chase.set(cam, p.x, p.z, this.wy, dt, { dist: 5.4, up: 3.1, lead: 3, map: TOWN, k: 14 }) }
    this.sun(p.x, p.z); p.hero.visible = !this.npc[G.focus]
    const o = objective(G.state), a = TOWN.at[o.to]; this.target(...(a ?? [null])); return p
  }
}

// ---------- Bãi Phế Liệu ----------
export class Yard extends Place {
  constructor(G) {
    super(G); const sc = this.sc; sc.background = gradient('#f08a4b', '#f9c77e', '#ffe9b8'); sc.fog = new T.Fog(0xf8cd8f, 38, 95); this.sun = lights(sc, { amb: 0xffe3c4, sun: 0xffe2b0, a: .46, s: .72, dir: [-16, 20, 12], span: 20 })
    const d = noise('#c99a62', ['#c08f57', '#d3a66e', '#b5854e', '#a97a47'], 420); d.repeat.set(12, 11); ground(sc, 150, 140, new T.MeshLambertMaterial({ map: d }), -.01)
    const k = new Kit(), r = rng(33), C = [0x3f86c6, 0xb9533f, 0x3b9b7a, 0xf4b52a, 0x8a8f98, 0xc2487a], rust = [0x9c5a34, 0x7d4a30, 0x8a8f98, 0xb5713f, 0x6d747f]
    YARD.solid.forEach(([x, z, w, dd, type, h], i) => {
      if (type == 'thung') { const c = col(C[i % 6]); k.box([x, h / 2, z], [w, h, dd], c); const along = w > dd, n = Math.round(Math.max(w, dd) / .55); for (let j = 0; j < n; j++) for (const s of [-1, 1]) { const q = -Math.max(w, dd) / 2 + (j + .5) * Math.max(w, dd) / n; k.box(along ? [x + q, h / 2, z + s * dd / 2] : [x + s * w / 2, h / 2, z + q], along ? [.16, h * .86, .1] : [.1, h * .86, .16], c) } if (i % 2) k.box([x + (along ? 1.5 : 0), h * 1.5, z + (along ? 0 : 1.2)], along ? [w * .7, h, dd] : [w, h, dd * .7], col(C[(i + 2) % 6])) }
      if (type == 'xe') for (let y = 0; y < 3; y++) for (let j = 0; j < Math.max(1, Math.floor(dd / 2.1)); j++) wreck(k, x + (r() - .5) * .5, y * 1.12, z - dd / 2 + 1.1 + j * 2.1, C[Math.floor(r() * 6)], (r() - .5) * .25 + (w < 4 ? PI / 2 : 0))
      if (type == 'dong') { blob(k, [x, 0, z], 1, col(0x8b6a4a), [w / 2, h * .78, dd / 2]); for (let j = 0; j < 46; j++) { const a = r() * 6.28, q = Math.sqrt(r()), px = x + Math.cos(a) * q * w * .46, pz = z + Math.sin(a) * q * dd * .46, y = h * .8 * Math.sqrt(Math.max(0, 1 - q * q)), m = col(rust[j % 5]), e = [r() * 3, r() * 3, r() * 3]; j % 5 == 0 ? k.add(new T.TorusGeometry(.34, .12, 7, 14), M.rubber, [px, y + .1, pz], e) : j % 5 == 1 ? k.add(new T.CylinderGeometry(.09, .09, 1.5, 8), m, [px, y, pz], e) : j % 5 == 2 ? k.add(new T.CylinderGeometry(.32, .32, .8, 12), col(C[j % 6]), [px, y, pz], e) : k.box([px, y, pz], [.5 + r() * .8, .12 + r() * .3, .4 + r() * .6], m, e) } }
      if (type == 'lop') for (let a = -w / 2 + .5; a < w / 2; a += .95) for (let b = -dd / 2 + .5; b < dd / 2; b += .95) tires(k, x + a, z + b, 2 + Math.floor(r() * 3))
    })
    const [X, Z] = YARD.size; for (let x = -X - 1; x <= X + 1; x += 2) for (const z of [-Z - 1, Z + 1]) if (z < 0 || Math.abs(x) > 4) k.box([x, 1.5 + r() * .3, z], [1.96, 3 + r() * .5, .14], col(rust[Math.floor(r() * 5)])); for (let z = -Z; z <= Z; z += 2) for (const x of [-X - 1, X + 1]) k.box([x, 1.5 + r() * .3, z], [.14, 3 + r() * .5, 1.96], col(rust[Math.floor(r() * 5)]))
    for (const s of [-1, 1]) k.box([s * 4.3, 2.4, Z + .8], [.8, 4.8, .8], col(0x8a5a36)); sc.add(put(sign('VỀ PHỐ', 6, 1.2, { bg: '#163f8c' }), 0, 4.4, Z + .4, PI))
    // cần cẩu làm mốc nhìn từ xa
    k.box([-4, 1.2, -25], [3.6, 2.4, 3], col(0xf4b52a)).rod([-4, 2.4, -25], [5, 15, -27], .28, col(0xf4b52a), .18).rod([5, 15, -27], [5, 7.5, -27], .05, M.black); k.add(new T.CylinderGeometry(1, 1.15, .6, 20), M.steel, [5, 7.2, -27])
    // hồ câu
    const [px, pz, R] = YARD.pond; for (let i = 0; i < 26; i++) { const a = i / 26 * 2 * PI; blob(k, [px + Math.cos(a) * (R + .1), .1, pz + Math.sin(a) * (R + .1)], .55 + r() * .3, col(i % 2 ? 0x9a8468 : 0x86725a), [1.2, .7, 1]) }
    const [fx, fz] = YARD.fish; k.box([fx + 1.6, .2, fz - .3], [3.4, .16, 1.8], M.brown); for (let i = 0; i < 6; i++) k.box([fx + .2 + i * .58, .29, fz - .3], [.05, .02, 1.8], M.black); for (let i = 0; i < 9; i++) { const a = r() * 6.28, q = r() * R * .7; i % 3 == 0 ? k.add(new T.TorusGeometry(.5, .18, 8, 16), M.rubber, [px + 2 + Math.cos(a) * q * .6, .1, pz + Math.sin(a) * q], [1.2, 0, a]) : k.box([px + 1.5 + Math.cos(a) * q * .7, .15, pz + Math.sin(a) * q], [1.1, .3, .7], col(rust[i % 5]), [r(), a, .3]) }
    sc.add(put(sign('HỒ CÂU', 2.6, .8, { bg: '#1f5d96', double: true }), fx - .6, 2.3, fz - 2.6, PI * .25)); k.rod([fx - .6, 0, fz - 2.62], [fx - .6, 2, fz - 2.62], .06, M.brown)
    const water = new T.Mesh(new T.CircleGeometry(R + .2, 48), new T.MeshLambertMaterial({ color: 0x3aa0a8 })); water.rotation.x = -PI / 2; water.position.set(px, .06, pz); sc.add(water); sc.add(k.build(true, .018))
    this.ring = new T.Mesh(new T.RingGeometry(.28, .36, 28), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, side: 2 })); this.ring.rotation.x = -PI / 2; this.ring.position.set(px - 4, .1, pz + 1); sc.add(this.ring)
    this.rod = new T.Group(); const rk = new Kit(); rk.rod([.3, .9, 0], [2.3, 2.1, 0], .03, M.brown, .012).add(new T.CylinderGeometry(.08, .08, .08, 14), M.metal, [.5, .98, .06], [PI / 2, 0, 0]); this.rod.add(rk.build(false)); this.line = new T.Line(new T.BufferGeometry().setFromPoints([V(2.3, 2.1, 0), V(4.8, .1, 0)]), new T.LineBasicMaterial({ color: 0x1a1420 })); this.rod.add(this.line); this.rod.visible = false; sc.add(this.rod)
    // chỗ lục đồ
    this.piles = YARD.spots.map(([x, z], i) => { const g = new T.Group(), q = new Kit(); if (i % 3 == 0) { q.add(new T.CylinderGeometry(.42, .42, .95, 16), col(C[i % 6]), [0, .48, 0]); q.add(new T.TorusGeometry(.42, .03, 6, 20), M.steel, [0, .65, 0], [PI / 2, 0, 0]); q.add(new T.TorusGeometry(.3, .1, 8, 16), M.rubber, [.5, .12, .3], [PI / 2, 0, 0]) } else if (i % 3 == 1) { crate(q, 0, 0, .8, 0, .3); q.box([.1, .9, 0], [.5, .14, .3], M.steel, [0, .8, .2]) } else { q.box([0, .35, 0], [1.3, .6, .8], col(C[(i + 1) % 6]), [0, .4, 0]).box([.1, .8, -.25], [1.2, .06, .8], col(C[(i + 1) % 6]), [-.9, .4, 0]); q.ball([0, .66, .05], .22, M.steel) } g.add(q.build()); const s = new T.Group(); for (let j = 0; j < 3; j++) { const m = new T.Mesh(new T.OctahedronGeometry(.1), glow(0xffe36b)); m.scale.set(.6, 1.5, .6); s.add(m) } g.add(s); g.userData.s = s; g.position.set(x, 0, z); sc.add(g); return g })
  }
  enter() { this.w && this.sc.remove(this.w.hero); this.w = new Walker(this.G.state.look); const [x, z, h] = YARD.start; Object.assign(this.w, { x, z, h }); this.sc.add(this.w.hero); this.chase.cut = true; this.wy = h; this.rod.visible = false }
  spots() {
    const G = this.G, t = G.state.trip, o = []; if (!t) return o
    for (const s of t.spots) { const q = YARD.spots[s.at]; if (q && !s.open) o.push({ x: q[0], z: q[1], r: 2, label: 'Giữ để lục đồ', hold: 1.1, run: () => G.search(s.at) }); else if (q && s.item) o.push({ x: q[0], z: q[1], r: 1.8, label: 'Xem lại món để đây', run: () => G.ui.found(s.at, s.item) }) }
    o.push({ x: YARD.fish[0], z: YARD.fish[1], r: 2.2, label: 'Câu bằng nam châm', run: () => G.ui.fishing() }, { x: YARD.gate[0], z: YARD.gate[1], r: 3, label: 'Về phố, kết thúc chuyến', run: () => G.endTrip() }); return o
  }
  update(dt, cam, input) {
    this.t += dt; const G = this.G, w = this.w, t = G.state.trip, fish = G.focus == 'fish'; w.act = fish ? 'cau' : G.holding ? 'luc' : ''; if (fish) { w.x = YARD.fish[0] + .9; w.z = YARD.fish[1] - .3; w.h = 0 }
    const inp = G.ui.busy || G.focus ? { x: 0, y: 0 } : input
    for (const s of t?.spots ?? []) { const q = YARD.spots[s.at]; if (!q) continue; const d = near(w, ...q), o = .78; if (d < o && d > 0) { w.x = q[0] + (w.x - q[0]) / d * o; w.z = q[1] + (w.z - q[1]) / d * o } }
    w.update(dt, inp, this.chase.yaw, fish ? null : YARD, this.t)
    this.piles.forEach((g, i) => { const s = t?.spots.find(s => s.at == i); g.visible = !!s; if (s) { const q = g.userData.s; q.visible = !s.open || !!s.item; q.children.forEach((m, j) => m.position.set(Math.cos(this.t * 1.5 + j * 2.1) * .5, 1.35 + Math.sin(this.t * 2.4 + j * 2) * .18, Math.sin(this.t * 1.5 + j * 2.1) * .5)) } })
    this.rod.visible = fish; if (fish) { const f = G.fish ?? {}; this.rod.position.set(w.x, .25, w.z); w.hero.position.y = .25; w.pull = f.pull || 0; this.rod.rotation.z = (f.pull || 0) * .25 + (f.bite ? Math.sin(this.t * 40) * .03 * f.bite : 0); this.ring.scale.setScalar(1 + (this.t * (f.bite ? 3 : 1)) % 1 * (f.bite ? 2 : 1)); this.ring.position.set(w.x + 4.8, .1, w.z); cam.position.set(w.x - 2.6, 2.7, w.z + 3.6); cam.lookAt(w.x + 2.8, .8, w.z); this.chase.cut = true }
    else { this.wy += input.dx * .005 + (Math.hypot(inp.x, inp.y) > .1 ? angle(w.h - this.wy) * dt * .9 : 0); this.chase.set(cam, w.x, w.z, this.wy, dt, { dist: 6.2, up: 4.2, lead: 1.6, map: YARD, k: 14 }) }
    this.ring.visible = fish; this.sun(w.x, w.z); const o = objective(G.state), back = o.to != 'yard' || (t && t.left < 60); back ? this.target(YARD.gate[0], YARD.gate[1] - .5) : this.target(); return w
  }
}

// ---------- Đường đua Phố Đêm ----------
const RIVALS = [{ name: 'Minh Râu', bike: 'tiachop', look: { ...CAST.tin.look, top: 0x1d6b4f }, c: 0x1d6b4f }, { name: 'Hai Ga', bike: 'socl', look: { ...CAST.ha.look, hair: 'bob', top: 0xff7a1f }, c: 0xff7a1f }, { name: 'Tèo Lốp', bike: 'bopho', look: { ...CAST.tin.look, top: 0xe77aa0 }, c: 0xe77aa0 }]
export class Race extends Place {
  constructor(G) {
    super(G); const sc = this.sc, TK = this.track = new Track(PHO_DEM)
    sc.background = paint(1024, 512, (g, w, h) => { const q = g.createLinearGradient(0, 0, 0, h); ['#0b0c2a', '#251a5c', '#6b2f86'].forEach((c, i) => q.addColorStop(i / 2, c)); g.fillStyle = q; g.fillRect(0, 0, w, h); const r = rng(3); g.fillStyle = '#fff'; for (let i = 0; i < 130; i++) { g.globalAlpha = .3 + r() * .7; g.fillRect(r() * w, r() * h * .5, 2, 2) } g.globalAlpha = 1; g.fillStyle = '#fff1c4'; g.beginPath(); g.arc(w * .78, h * .17, 26, 0, 7); g.fill() })
    sc.fog = new T.Fog(0x2b1c5e, 55, 190); this.sun = lights(sc, { amb: 0x9a92e0, a: .62, sun: 0xcfd6ff, s: .5, dir: [8, 22, -10], span: 26 })
    ground(sc, 420, 420, new T.MeshLambertMaterial({ color: 0x2a2547 }), -.06)
    const N = TK.n, ribbon = (a, b, y0, y1, m, rep, every = 1) => { const p = [], uv = [], ix = [], nm = []; for (let i = 0; i <= N; i++) { const q = TK.p[i % N], sx = -Math.sin(q.h), sz = Math.cos(q.h); p.push(q.x + sx * a, y0, q.z + sz * a, q.x + sx * b, y1, q.z + sz * b); uv.push(0, i * TK.step / rep, 1, i * TK.step / rep); nm.push(0, 1, 0, 0, 1, 0); if (i < N && i % every == 0) { const k = i * 2; ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2) } } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new T.Float32BufferAttribute(nm, 3)); g.setIndex(ix); const o = new T.Mesh(g, m); o.receiveShadow = true; sc.add(o); return o }
    const road = paint(256, 256, (g, w, h) => { g.fillStyle = '#454262'; g.fillRect(0, 0, w, h); const r = rng(8); for (let i = 0; i < 160; i++) { g.fillStyle = i % 2 ? '#4b4869' : '#3f3c5a'; g.fillRect(r() * w, r() * h, 10, 5) } g.fillStyle = '#ffd23f'; g.fillRect(10, 0, 6, h); g.fillRect(w - 16, 0, 6, h); g.fillStyle = '#e9e6ff'; g.fillRect(w / 2 - 4, 0, 8, h / 2) }); road.wrapT = T.RepeatWrapping
    ribbon(-HALF, HALF, 0, 0, new T.MeshLambertMaterial({ map: road, side: 2 }), 8); ribbon(-HALF - 4, HALF + 4, -.03, -.03, new T.MeshLambertMaterial({ color: 0x5d547f, side: 2 }), 8)
    const fence = paint(16, 128, (g, w, h) => { g.fillStyle = '#f6f3ff'; g.fillRect(0, 0, w, h); g.fillStyle = '#e8402c'; g.fillRect(0, 0, w, h / 2) }); fence.wrapT = T.RepeatWrapping; const fm = new T.MeshLambertMaterial({ map: fence, side: 2, emissive: 0x332244 }); for (const s of [-1, 1]) ribbon(s * (HALF + .15), s * (HALF + .15), .08, .8, fm, 4)
    // dãy nhà, đèn, bảng hiệu hai bên
    const k = new Kit(), r = rng(77), names = [['PHỞ ĐÊM', '#ff8fd8'], ['SỬA XE 24H', '#7fe7ff'], ['TRÀ ĐÁ', '#ffe36b'], ['KARAOKE', '#ff8fd8'], ['BÁNH MÌ', '#ffb35c'], ['RỬA XE', '#7fe7ff'], ['LẨU DÊ', '#ff7a6b'], ['CAFE', '#b6ff9e']], busy = []; let n = 0
    const clear = (x, z, d) => TK.p.every(q => (q.x - x) ** 2 + (q.z - z) ** 2 > d * d) && busy.every(b => (b[0] - x) ** 2 + (b[1] - z) ** 2 > 64)
    for (const s of [-1, 1]) for (let q = 0; q < TK.len; q += 4) {
      const p = TK.at(q, s * (HALF + 8.6)); if (!clear(p.x, p.z, HALF + 6.6)) continue; busy.push([p.x, p.z]); const fl = 2 + Math.floor(r() * 4), h = new Kit(); house(h, { x: 0, z: 0, w: 7.4, d: 7.4, floors: fl, col: [0x5a4fa0, 0x7a4a96, 0x3f5fa8, 0x9a4f86, 0x4a7aa0][n % 5], face: 1, n }, true)
      const g = new T.Group(), ry = -p.h + (s > 0 ? PI : 0); for (const [m, l] of h.b) for (const geo of l) { const c = geo.clone(); c.applyMatrix4(new T.Matrix4().makeRotationY(ry)); c.translate(p.x, 0, p.z); k.b.has(m) ? k.b.get(m).push(c) : k.b.set(m, [c]) }
      if (n % 2 == 0) { const [a, c] = names[(n / 2) % names.length], w = sign(a, 4.6, 1.15, { bg: '#1b1440', ink: c, lit: true }), d = V(0, 0, 4.1).applyAxisAngle(V(0, 1, 0), ry); put(w, p.x + d.x, 4, p.z + d.z, ry); sc.add(w) } n++
    }
    for (let q = 6, i = 0; q < TK.len; q += 26, i++) { const s = i % 2 ? 1 : -1, a = TK.at(q, s * (HALF + .9)), b = TK.at(q, s * (HALF - 1.2)), c = TK.at(q, s * 2.4); k.rod([a.x, 0, a.z], [a.x, 6, a.z], .1, M.steel, .07).rod([a.x, 6, a.z], [b.x, 6.3, b.z], .06, M.steel); blob(k, [b.x, 6.2, b.z], .25, glow(0xffe9a8)); const l = pool(0xffc46b, 11, 11, .55); l.position.set(c.x, .03, c.z); sc.add(l) }
    for (let q = 14, i = 0; q < TK.len; q += 62, i++) { for (let j = 0; j <= 10; j++) { const p = TK.at(q, -HALF + j * HALF / 5); blob(k, [p.x, 5.6 - Math.sin(j / 10 * PI) * .8, p.z], .27, glow([0xff5a4a, 0xffd23f, 0xff8fd8][(i + j) % 3]), [1, 1.15, 1]) } }
    const g0 = TK.at(0), ry = -g0.h; for (const s of [-1, 1]) { const p = TK.at(0, s * (HALF + .6)); k.box([p.x, 3, p.z], [.7, 6, .7], col(0x3b2a78), [0, ry, 0]) } for (let i = 0; i < 12; i++) for (let j = 0; j < 2; j++) { const p = TK.at(j, -HALF + .5 + i); k.box([p.x, .02, p.z], [1, .02, 1], (i + j) % 2 ? M.black : col(0xffffff), [0, ry, 0]) }
    for (const d of [0, PI]) sc.add(put(sign('PHỐ ĐÊM', 13, 1.6, { bg: '#e8402c', ink: '#fff6c9', lit: true }), g0.x + (d ? .1 : -.1), 5.9, g0.z, ry - PI / 2 + d)); sc.add(k.build(false, .025))
    // mũi tên báo cua gấp
    for (let i = 0; i < N; i += 1) { const c = TK.p[i].k, sharp = Math.abs(c) > .045 && Math.abs(TK.p[(i + N - 1) % N].k) <= .045; if (!sharp) continue; for (let j = 0; j < 3; j++) { const a = TK.at((i + 2 + j * 3) * TK.step, -Math.sign(c) * (HALF + .7)), w = sign(c > 0 ? '▶ ▶' : '◀ ◀', 2.2, .9, { bg: '#ffd23f', ink: '#1c2340', lit: true }); w.position.set(a.x, 1.5, a.z); w.rotation.y = -TK.at((i - 2) * TK.step).h - PI / 2; sc.add(w) } }
    this.beam = pool(0xfff3c4, 9, 5, .5); this.beam.rotation.set(-PI / 2, 0, 0); this.beamG = new T.Group(); this.beam.position.set(5, .05, 0); this.beamG.add(this.beam); sc.add(this.beamG)
  }
  enter(from, id) {
    const s = this.G.state, b = currentBike(s), R = RACES[id], TK = this.track; for (const o of this.out ?? []) this.sc.remove(o); this.out = []; this.id = id; this.laps = R.laps
    const g = TK.at(-16, 2); this.b = newBike(g.x, g.z, g.h); this.loc = { s: TK.len - 16, lat: 2, h: g.h }; this.s = -16; this.best = -16; this.ride = new Mount(dressBike(b), s.look); this.tune = tune(stats(b)); this.out.push(this.ride.g)
    this.rivals = raceRivals(s, id).map((p, i) => { const c = RIVALS[i], m = new Mount(makeBike(id == 'c150' || id == 'free' && BIKES[b.id].cc >= 150 ? 'tiachop' : c.bike, c.c), c.look, c.c), r = new Rival(TK, even(p), -4 - i * 4, i % 2 ? 2 : -2, RIVAL_SKILL, i * 2.3); r.mount = m; r.name = c.name; this.out.push(m.g); return r })
    this.sc.add(...this.out); this.time = -3.6; this.count = 4; this.done = false; this.wrong = 0; this.chase.cut = true; this.shake = 0; this.hud()
  }
  rank() { return 1 + this.rivals.filter(r => r.end ? !this.done : r.s > this.s).length }
  hud() { this.G.ui.raceHud({ rank: this.rank(), n: 4, lap: Math.max(1, Math.min(this.laps, Math.floor(this.s / this.track.len) + 1)), laps: this.laps, v: Math.abs(this.b.v) * 3.6, time: Math.max(0, this.time), wrong: this.wrong > 1, track: this.track, me: this.b, rivals: this.rivals }) }
  reset() { const q = this.track.at(this.loc.s, 0); Object.assign(this.b, { x: q.x, z: q.z, h: q.h, v: 0 }); this.chase.cut = true }
  update(dt, cam, input) {
    const G = this.G, TK = this.track, b = this.b, pause = G.ui.busy && !this.done; if (pause) { engine(false); slide(0); return b }
    this.t += dt; this.time += dt; const c = Math.ceil(-this.time); if (c != this.count && !this.done && this.time < 1.2) { this.count = c; if (c > 0 && c <= 3) { G.ui.big(String(c)); sfx.beep() } else if (c == 0) { G.ui.big('CHẠY!'); sfx.go() } }
    const go = this.time > 0, end = this.done, n = Math.max(1, Math.ceil(dt * 60 - .01)), h = dt / n; let slip = false
    for (let i = 0; i < n; i++) {
      let ctl = { gas: go ? Math.max(0, input.y) : 0, brake: go ? Math.max(0, -input.y, input.brake) : 0, steer: input.x }
      if (end) { const q = TK.at(this.loc.s + 9, 0), a = angle(Math.atan2(q.z - b.z, q.x - b.x) - b.h); ctl = { gas: b.v < 9 ? .6 : 0, brake: b.v > 11 ? .6 : 0, steer: a * 3 } }
      if (go) drive(b, this.tune, ctl, h); slip ||= b.slip
      const p = this.loc.s; this.loc = TK.locate(b.x, b.z, p); let d = this.loc.s - p; if (d < -TK.len / 2) d += TK.len; if (d > TK.len / 2) d -= TK.len; this.s += d; const hit = walls(b, this.loc); if (hit > 2.5) { sfx.bump(); this.shake = Math.min(.35, hit * .03) }
      const me = { s: this.s, lat: this.loc.lat, v: b.v }
      for (const r of this.rivals) {
        r.update(h, [me, ...this.rivals.filter(o => o != r)], go); const ds = r.s - this.s, dl = r.lat - this.loc.lat
        if (Math.abs(ds) < 1.9 && Math.abs(dl) < .85) { const q = Math.sign(dl || 1), o = .85 - Math.abs(dl); b.x += Math.sin(this.loc.h) * q * o * .5; b.z -= Math.cos(this.loc.h) * q * o * .5; r.push = q * 2.5; if (ds > .6 && b.v > r.v) b.v = r.v * .97 + b.v * .03 }
        if (!r.end && r.s >= TK.len * this.laps) { r.end = true; r.endT = this.time }
      }
    }
    if (go && !end) { this.best = Math.max(this.best, this.s); const back = Math.abs(angle(b.h - this.loc.h)) > 2; this.wrong = back && b.v > 1 ? this.wrong + dt : 0; if (this.s >= TK.len * this.laps) { const rank = 1 + this.rivals.filter(r => r.end).length; this.done = true; rank == 1 ? sfx.win() : sfx.found(); G.finish(rank, this.time) } }
    this.ride.draw(b, dt, this.t); for (const r of this.rivals) { const q = TK.at(r.s, r.lat); r.mount.draw({ x: q.x, z: q.z, h: q.h, v: r.v, lean: r.lean, steer: 0 }, dt, this.t + r.seed) }
    this.beamG.position.set(b.x, 0, b.z); this.beamG.rotation.y = -b.h; engine(true, Math.max(0, b.v) / 32, go ? Math.max(0, input.y) : input.y > 0 ? .8 : 0, this.ride.g.userData.ride === MODELS[3].ride ? .5 : 0); slide(slip ? 1 : 0)
    const f = Math.max(0, b.v) / 30; cam.fov = 58 + f * 14; cam.updateProjectionMatrix(); this.chase.set(cam, b.x, b.z, b.h + (end ? this.t * .25 : 0), dt, { dist: 5.2 + f * .9, up: 2.7, aim: 1.15, lead: 5, k: 7 }); if (this.shake > 0) { this.shake -= dt; cam.position.x += (Math.random() - .5) * this.shake * .6; cam.position.y += (Math.random() - .5) * this.shake * .6 }
    this.sun(b.x, b.z); if (!end) this.hud(); this.target(); return b
  }
}
