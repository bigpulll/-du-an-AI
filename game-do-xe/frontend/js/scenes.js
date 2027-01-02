// Bốn nơi chơi: gara, khu phố, Bãi Phế Liệu, đường đua Phố Đêm.
import { T, PI, V, M, Kit, makeBike } from './models.js'
import { makeHero, pose } from './hero.js'
import { col, glow, rng, paint, sign, put, tree, pole, wires, house, crate, tires, wreck, blob, gradient, lights, ground, noise, pool, beacon, dressBike, spin } from './world.js'
import { TOWN, HOUSES, YARD, PHO_DEM, collide } from './maps.js'
import { drive, newBike, tune, Track, Rival, walls, even, RIVAL_SKILL, HALF } from './physics.js'
import { stats, currentBike, ready, forSale, shelf, decorOf, DECOR, DECOR_START, WALL, raceRivals, BIKES, RACES, objective } from '../backend/rules.js'
import { engine, slide, sfx } from './sound.js'
import { Crowd } from './crowd.js'
import { makeDecor, footprint, blocks, place, LAN_LOOK } from './decor.js'
import { wall, roof, frame, concrete, fade, loft, hang, ROOM_H } from './xuong.js'

const angle = a => Math.atan2(Math.sin(a), Math.cos(a)), near = (a, x, z) => Math.hypot(a.x - x, a.z - z)
export const CAST = {
  tu: { name: 'Bác Tư', look: { hair: 'vuot', hairC: 0xe4e4e4, skin: 0xd49a68, outfit: 'tho', top: 0xf2efe6, helmet: 'khong', old: 1, mood: 'vui', iris: 0x5b4636 } },
  lan: { name: 'Cô Lan', look: LAN_LOOK },
  tin: { name: 'Tín', look: { hair: 'ngan', hairC: 0x6b3a1e, skin: 0xf0bd8f, outfit: 'khoac', top: 0xf4b52a, helmet: 'khong', mood: 'vui', iris: 0x6a4a2c } },
  ha: { name: 'Hạ', look: { hair: 'duoi', hairC: 0xc9432f, skin: 0xf0bd8f, outfit: 'giap', top: 0x3a3d48, helmet: 'khong', iris: 0x3f8f6a } },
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
  closeup(cam, g, dt) { const h = g.userData.base, c = Math.cos(h), s = Math.sin(h), want = V(g.position.x + c * 2.3 - s * .75, 1.62, g.position.z + s * 2.3 + c * .75); cam.position.lerp(want, this.shot ? Math.min(1, dt * 6) : 1); this.shot = true; cam.lookAt(g.position.x - s * .15, 1.3, g.position.z + c * .15) }
}

// ---------- Gara ----------
// Chỗ chơi là các món trong danh sách trang trí, dời hay xóa được: bục bán buc1 tới buc3, bục xe của bạn mine1 tới mine4, pallet, bàn độ xe, bàn máy tính.
const TOP = { buc1: .62, buc2: .42, buc3: .24, mine: .225, pallet: .17, banxe: .43 }, HOME = Object.fromEntries(DECOR_START.map(o => [o.t, o])), SALE = ['buc1', 'buc2', 'buc3'], MINE = ['mine1', 'mine2', 'mine3', 'mine4'], DOCK = ['pallet1', 'pallet2', 'pallet3']
// Phòng làm việc nối dài bên phải gara. Cửa thông nằm ở z từ -1.5 tới 1.3.
const OFFICE = { x0: 8.5, x1: 18.5, z0: -5.5, z1: 3, door: [-1.5, 1.3] }, inOffice = p => p.x > OFFICE.x0
export class Garage extends Place {
  constructor(G) {
    super(G); const sc = this.sc; sc.background = new T.Color(0x1d2026); this.sun = lights(sc, { amb: 0xf4f6ff, dir: [5, 15, 11], span: 11, a: .56, s: .56 }); this.mark.scale.setScalar(.5)
    const floor = concrete(); floor.repeat.set(17 / 8, 14 / 8); ground(sc, 17, 14, new T.MeshLambertMaterial({ map: floor }), 0, 0, 1)
    const P = (w, h, x, y, z, ry, m) => { const q = put(new T.Mesh(new T.PlaneGeometry(w, h), m), x, y, z, ry); q.receiveShadow = true; sc.add(q); return q }, H = ROOM_H
    sc.add(wall(17, H, 0, H / 2, -5.5, 0), wall(12.5, H, -8.5, H / 2, .75, PI / 2, 0xe4e6ea), frame()); this.roof = roof(); this.loft = loft(OFFICE.x0, OFFICE.x1, OFFICE.z0, OFFICE.z1); sc.add(this.roof, this.loft)
    // tường trước chỉ thấy khi xoay máy quay vào trong
    sc.add(wall(17, H, 0, H / 2, 7, PI)); P(6.4, 3.9, 0, 1.95, 6.98, PI, new T.MeshLambertMaterial({ map: paint(64, 256, (g, w, h) => { for (let i = 0; i < 20; i++) { g.fillStyle = i % 2 ? '#b4bac3' : '#98a0ab'; g.fillRect(0, i * h / 20, w, h / 20 + 1) } }) })); sc.add(put(sign('RA PHỐ', 3, .8, { bg: '#163f8c' }), 0, 4.5, 6.9, PI))
    const k = new Kit(); this.office(k, P, sc)
    sc.add(k.build()); this.door = put(sign('RA PHỐ', 2.4, .66, { bg: '#163f8c' }), 0, .03, 3.9); this.door.rotation.set(-PI / 2, 0, 0); sc.add(this.door)
    this.map = { size: [18.1, 5.1], solid: [[-13.1, 0, 10, 14], [8.5, (OFFICE.z0 + OFFICE.door[0]) / 2, .3, OFFICE.door[0] - OFFICE.z0], [8.5, (OFFICE.door[1] + 7) / 2, .3, 7 - OFFICE.door[1]], [13.7, OFFICE.z1 + 1.8, 10.2, 4]] }; this.fixed = this.map.solid.length; this.orb = { f: null, a: 0, p: 0, a0: 0, p0: 0 }
    this.decor = new T.Group(); sc.add(this.decor); this.room = 0; this.sel = -1; this.box = new T.BoxHelper(new T.Group(), 0x00f0ff); this.box.material.depthTest = false; this.box.visible = false; this.box.renderOrder = 9; sc.add(this.box)
    this.bikes = new T.Group(); sc.add(this.bikes); this.lan = npc(sc, 'lan', 3.1, 1.5, PI * .75)
  }
  // Tìm món theo mã, đổi toạ độ quanh món ra toạ độ trong phòng.
  find(t) { return this.list.find(o => o.t == t) }
  at(o, x, z) { const a = o.r * PI / 4, k = o.s ?? 1, c = Math.cos(a), s = Math.sin(a); return { x: o.x + (x * c + z * s) * k, z: o.z + (z * c - x * s) * k } }
  // Khung nhìn cho một nhóm món: tâm nhóm và hướng của món đầu. Xóa hết thì lấy chỗ lúc đầu.
  view(ts, a, b) { let l = ts.map(t => this.find(t)).filter(Boolean); if (!l.length) l = ts.map(t => HOME[t]); const m = { x: l.reduce((n, o) => n + o.x, 0) / l.length, z: l.reduce((n, o) => n + o.z, 0) / l.length, r: l[0].r }, p = this.at(m, a[0], a[2]), q = this.at(m, b[0], b[2]); return [V(p.x, a[1], p.z), V(q.x, b[1], q.z), V(m.x, 0, m.z)] }
  mark1() { const g = this.decor.children[this.sel]; this.box.visible = !!g; if (g) { g.updateMatrixWorld(true); this.box.setFromObject(g) } }
  // Chỗ trống gần giữa phòng đang xem nhất cho một món mới.
  free(o) {
    const D = DECOR[o.t], k = o.s ?? 1, H = D.one && HOME[o.t]; if (H && !this.list.some(q => { const f = footprint(q); return f && Math.abs(f[0] - H.x) < (f[2] + D.w) / 2 - .05 && Math.abs(f[1] - H.z) < (f[3] + D.d) / 2 - .05 })) return { x: H.x, z: H.z, r: H.r } // chỗ cũ còn trống thì đặt lại chỗ cũ
    const cx = this.room ? 13.5 : 1, X = this.room ? [9.4, 17.6] : [-7.6, 7.6], best = { d: 1e9, x: cx, z: 1.4 }
    if (D.wall) { const y = o.y ?? D.y, on = this.list.filter(q => DECOR[q.t].wall && q.r == 0); let b = { d: 1e9, x: cx, y }; for (const h of this.find('gaclung') && !this.room ? [y < 3 ? 1.9 : 4.7, 1.9, 4.7] : [y, 2.2, 3.1, 4.1, 5]) for (let x = X[0]; x <= X[1]; x += .4) { const d = Math.abs(x - cx) + Math.abs(h - y) * 3; if (d < b.d && !on.some(q => Math.abs(q.x - x) < (Math.max(DECOR[q.t].w * (q.s ?? 1), (q.txt?.length ?? 0) * .27) + Math.max(D.w, 2) * k) / 2 && Math.abs((q.y ?? DECOR[q.t].y) - h) < .95)) b = { d, x, y: h } } return { x: b.x, y: b.y, z: WALL.back, r: 0 } }
    const [, , w, d] = footprint(o) ?? [0, 0, D.w * k, D.d * k], z1 = this.room ? 2.6 : 5
    for (let x = X[0]; x <= X[1]; x += .3) for (let z = -4.6; z <= z1; z += .3) { const q = Math.hypot(x - cx, z - 1); if (q < best.d && Math.hypot(x, z - 3.9) > 1.6 && !this.map.solid.some(s => Math.abs(s[0] - x) < (s[2] + w) / 2 + .1 && Math.abs(s[1] - z) < (s[3] + d) / 2 + .1)) Object.assign(best, { d: q, x, z }) }
    return { x: best.x, z: best.z }
  }
  // Từ chỗ đứng đầu tiên có đi tới được mọi điểm bấm E không?
  reach() {
    const st = .3, seen = new Set(), q = [[[0, 0], [5, 0], [-5, 0], [0, -5], [5, -5], [-5, -5], [0, 5]].find(([i, j]) => !collide({ x: 1.2 + i * st, z: 2.6 + j * st }, .34, this.map)) ?? [0, 0]], must = [...this.spots(), ...[[DOCK, -1.6, 0, 1.3], [MINE, 1.65, 0, 1.1], [SALE, 0, 1.3, 1.25]].flatMap(([ts, x, z, r]) => ts.map(t => this.find(t)).filter(Boolean).map(o => ({ ...this.at(o, x, z), r })))]
    while (q.length && must.length) { const [i, j] = q.pop(), k = i * 1000 + j; if (seen.has(k)) continue; seen.add(k); const p = { x: 1.2 + i * st, z: 2.6 + j * st }, c = { ...p }; if (collide(c, .34, this.map)) continue; for (let n = must.length; n--;) if (near(must[n], p.x, p.z) < must[n].r * .8) must.splice(n, 1); q.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]) }
    return !must.length
  }
  // Chuột trong lúc sửa gara: bấm vào món nào thì chọn món đó, kéo để dời. Trả về true khi đang giữ một món.
  pointer(kind, nx, ny, cam) {
    const R = this.ray ??= new T.Raycaster(); R.setFromCamera({ x: nx, y: ny }, cam); const D = this.drag
    if (kind == 'down') {
      const hits = R.intersectObjects([...this.decor.children, ...this.bikes.children].filter(g => g.visible), true).filter(h => h.object.material.side != T.BackSide); let o = (hits.find(h => !h.object.material.transparent || h.object.material.opacity > .2) ?? hits[0])?.object; // gác đang mờ thì ưu tiên món phía dưới
       while (o && o.parent != this.decor && o.parent != this.bikes) o = o.parent
      if (o?.parent == this.bikes) o = o.userData.t ? this.decor.children[this.list.findIndex(q => q.t == o.userData.t)] : null // bấm vào xe là chọn bục của xe
      this.sel = o ? o.userData.i : -1; this.mark1(); this.drag = null; if (o) { const q = this.list[this.sel], a = this.aimAt(q, R.ray); this.drag = { dx: a ? q.x - a.x : 0, dz: a ? q.z - a.z : 0, dy: a ? (q.y ?? 0) - a.y : 0, moved: false } } return !!o
    }
    if (!D) return false
    if (kind == 'up') { this.drag = null; return D.moved }
    const q = this.list[this.sel], a = q && this.aimAt(q, R.ray); if (!a) return true; D.moved = true
    if (DECOR[q.t].wall) { if (a.r != q.r) D.dx = D.dz = D.dy = 0; q.r = a.r; q.x = a.r % 4 ? a.x : a.x + D.dx; q.z = a.r % 4 ? a.z + D.dz : a.z; q.y = Math.max(.3, Math.min(5.6, a.y + D.dy)) } else { q.x = a.x + D.dx; q.z = a.z + D.dz }
    this.fit(q); place(this.decor.children[this.sel], q); for (const h of this.bikes.children) if (h.userData.t == q.t) { h.position.x = q.x; h.position.z = q.z } this.mark1(); return true
  }
  // Phóng to hoặc thu nhỏ khung nhìn lúc sửa gara, giữ điểm đang chỉ (hoặc món đang chọn) ở gần chỗ cũ.
  zoom(n, at) {
    const P = this.pan ??= { x: 0, z: 0, k: 1 }, k = Math.max(.18, Math.min(1.2, P.k * n)), [x0, x1, z0, z1] = this.bounds(this.room), m = 1 - k / P.k; at ??= this.list[this.sel]
    if (at && m > 0) { P.x += (at.x - (x0 + x1) / 2 - P.x) * m; P.z += (at.z - (z0 + z1) / 2 - P.z) * m } else if (k > P.k) { const b = Math.min(1, (k - P.k) / Math.max(.01, 1 - P.k)); P.x *= 1 - b; P.z *= 1 - b } P.k = k
  }
  bounds(room) { return room ? [8.6, WALL.right, WALL.back, 2.94] : [WALL.left, 8.4, WALL.back, WALL.front] }
  // Giữ món đồ nằm gọn trong phòng, sát được mọi bức tường mà không lún vào tường.
  fit(q) {
    const D = DECOR[q.t], [x0, x1, z0, z1] = this.bounds(q.x > 8.5), k = (q.s ?? 1) / 2, a = q.r * PI / 4, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)), w = D.wall ? 0 : (D.w * c + D.d * s) * k, d = D.wall ? 0 : (D.w * s + D.d * c) * k
    q.x = Math.max(x0 + w, Math.min(x1 - w, q.x)); q.z = Math.max(z0 + d, Math.min(z1 - d, q.z))
  }
  aimAt(q, ray) {
    const hit = (n, c) => ray.intersectPlane(new T.Plane(n, c), V(0, 0, 0)); if (!DECOR[q.t].wall) return hit(V(0, 1, 0), DECOR[q.t].up ? -4.7 : 0)
    // các mặt tường của phòng đang xem, chỉ tính mặt đang quay về phía máy quay
    const [x0, x1, , z1] = this.bounds(this.room), d = ray.direction, L = [[hit(V(0, 0, 1), -WALL.back), 0, d.z < 0], [hit(V(0, 0, 1), -z1), 4, d.z > 0], [hit(V(1, 0, 0), -x0), 2, d.x < 0], [hit(V(1, 0, 0), -x1), 6, d.x > 0]].filter(([p, , on]) => on && p && p.y > -.5 && p.y < 7 && p.z > WALL.back - .1 && p.z < z1 + .1 && p.x > x0 - .1 && p.x < x1 + .1).sort((a, b) => a[0].distanceTo(ray.origin) - b[0].distanceTo(ray.origin))
    return L.length ? Object.assign(L[0][0], { r: L[0][1] }) : null
  }
  // Phòng làm việc: bàn máy tính sát tường sau, bảng kế hoạch, cửa sổ, tủ sách, góc tiếp khách.
  office(k, P, sc) {
    const { x0, x1, z0, z1, door: [a, b] } = OFFICE, W = x1 - x0, D = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, lam = c => new T.MeshLambertMaterial({ color: c }), teal = lam(0x8ccac4), teal2 = lam(0x6fb3ae), dark = lam(0x2f6f78)
    const wood = paint(256, 256, g => { const r = rng(12); for (let i = 0; i < 4; i++) { g.fillStyle = ['#c98d55', '#c08349', '#d0965e', '#b97c44'][i]; g.fillRect(0, i * 64, 256, 64); g.fillStyle = '#8d5a2c'; g.fillRect(0, i * 64, 256, 3); g.fillRect(40 + r() * 170, i * 64, 3, 64) } }); wood.wrapS = wood.wrapT = T.RepeatWrapping; wood.repeat.set(4, 4)
    ground(sc, W, D, new T.MeshLambertMaterial({ map: wood }), 0, cx, cz)
    P(W, 6, cx, 3, z0, 0, teal); P(W, 1, cx, .5, z0 + .02, 0, dark); P(D, 6, x1, 3, cz, -PI / 2, teal2); P(D, 1, x1 - .02, .5, cz, -PI / 2, dark); P(W, 6, cx, 3, z1, PI, teal); P(W, 1, cx, .5, z1 - .02, PI, dark)
    // vách ngăn có cửa: mỗi bên một mặt, chỉ hiện mặt của phòng đang đứng để máy quay không bị che
    this.split = [-1, 1].map(s => { const g = new T.Group(), ry = s * PI / 2, x = x0 + s * .06, R = ROOM_H, put = (w, h, y, z) => g.add(s < 0 ? wall(w, h, x, y, z, ry, 0xe4e6ea) : P(w, h, x, y, z, ry, teal2)); for (const [p, q] of [[z0, a], [b, s < 0 ? 7 : z1]]) put(q - p, R, R / 2, (p + q) / 2); put(b - a, R - 2.9, (R + 2.9) / 2, (a + b) / 2); sc.add(g); return g })
    for (const z of [a, b]) k.box([x0, 1.45, z], [.3, 2.9, .14], M.brown); k.box([x0, 2.93, (a + b) / 2], [.32, .14, b - a + .28], M.brown)
  }
  refresh() { this.key = null; this.layout(decorOf(this.G.state)) }
  // Đặt xe lên các món đang có. Món nào đã xóa thì xe ở đó không hiện ra, vẫn còn trong kho.
  stock() {
    const s = this.G.state, B = this.bikes; B.clear(); this.items = []; this.show = []
    const hold = t => { const o = this.find(t); if (!o) return null; const g = put(new T.Group(), o.x, 0, o.z, o.r * PI / 4); g.userData.t = t; B.add(g); return { o, g, k: o.s ?? 1 } }
    const add = (h, b, y, ry, color) => { const g = dressBike(b, color); put(g, 0, y * h.k, 0, ry); h.g.add(g); return g }, item = (h, x, z, r, label, run) => this.items.push({ ...this.at(h.o, x, z), r, label, run })
    if (!s.origin) { this.dusty = [['bopho', 'buc2'], ['traucon', 'buc1'], ['socl', 'buc3']].map(([id, t]) => { const o = HOME[t], g = put(dressBike({ id, slots: {} }), o.x, TOP[t], o.z, .25); B.add(g); return g }); return }
    const on = hold('banxe'); if (on) add(on, currentBike(s), TOP.banxe, 0); else { const o = HOME.banxe, g = put(dressBike(currentBike(s)), o.x, 0, o.z); g.userData.tune = true; B.add(g) } // không có bàn thì xe chỉ hiện lúc đang độ
    shelf(s).forEach((id, i) => { // bục có xe thì hiện xe, bục trống thì mời chọn xe
      const h = hold(MINE[i]), b = s.bikes.find(b => b.id == id); if (!h) return; if (b) add(h, b, TOP.mine, 0); if (b || s.bikes.length > 1) item(h, 1.65, 0, 1.1, b ? `Xe của bạn: ${BIKES[id].name}` : 'Bục trống: chọn xe trưng bày', () => this.G.ui.mine(i))
    })
    const free = DOCK.filter(t => this.find(t)); (s.dock ?? []).slice(0, free.length).forEach((id, i) => {
      const h = hold(free[i]), bow = new Kit(), red = col(0xe8402c, .3); add(h, { id, slots: {} }, TOP.pallet, PI); for (const a of [-1, 1]) bow.add(new T.TorusGeometry(.13, .045, 8, 18), red, [0, 1.12, a * .14], [0, PI / 2, a * .5]); bow.ball([0, 1.1, 0], .07, red); const m = bow.build(); m.position.set(.12, .1, 0); h.g.add(m)
      item(h, -1.6, 0, 1.3, `Nhận xe ${BIKES[id].name}`, () => this.G.takeBike(id))
    })
    const wait = s.orders ?? []; this.soon = null; if (wait.length) B.add(this.soon = put(sign(`ĐANG GIAO ${wait.length} XE`, 2.1, .44, { bg: '#1d6b4f' }), 8.3, 3.95, 3.55, -PI / 2))
    for (const q of forSale(s)) {
      const t = SALE[q.rank - 1], h = hold(t); if (!h) continue; this.show.push(add(h, q, TOP[t], .35 + q.rank * .4))
      h.g.add(put(sign(`${q.price.toLocaleString('vi-VN')} xu`, 1.25, .34, { bg: '#ffd23f', ink: '#1c2340' }), 0, Math.max(.2, TOP[t] * .5) * h.k, 1.09 * h.k)); item(h, 0, 1.3, 1.25, `Xem bục ${q.rank}: ${BIKES[q.id].name}`, () => this.G.ui.sale(q.rank))
    }
  }
  // Bày đồ theo danh sách rồi tính lại chỗ chắn đường.
  layout(list) {
    this.list = list.map(o => ({ ...o })); this.decor.clear(); this.list.forEach((o, i) => { const g = makeDecor(o); if (DECOR[o.t].up) hang(g, o, g.position.y); g.userData.i = i; this.decor.add(g) }); if (this.sel >= this.list.length) this.sel = -1; this.mark1()
    const key = JSON.stringify(this.list.filter(o => DECOR[o.t].one)); if (key != this.key) { this.key = key; this.stock() }
    this.map.solid.length = this.fixed; this.ghost = false
    for (const o of this.list) this.map.solid.push(...blocks(o))
    if (!this.reach()) { this.ghost = true; this.map.solid.length = this.fixed } // đồ chắn hết lối thì cho đi xuyên qua
  }
  // Cô Lan đi dạo quanh chỗ bạn đặt cô, tránh đồ đạc, gặp bạn thì dừng lại nhìn.
  stroll(dt, me, f) {
    const o = this.find('colan'), g = this.lan; g.visible = !!o && f != 'edit'; if (!o) return; const key = [o.x, o.z, o.r, o.st].join()
    if (this.walk?.key != key) this.walk = { key, x: o.x, z: o.z, h: PI / 2 - o.r * PI / 4, tx: null, wait: 1.5, w: 0, ph: 0 }
    const p = this.walk, gap = near(me, p.x, p.z), close = gap < 1.5 && !f; let go = 0, want = p.tx == null && o.st ? PI / 2 - o.r * PI / 4 : p.h
    if (close) want = Math.atan2(me.z - p.z, me.x - p.x)
    else if (!o.st) {
      if (p.tx == null) { if ((p.wait -= dt) < 0) { p.wait = .5; for (let n = 0; n < 12; n++) { const a = Math.random() * 2 * PI, r = 1 + Math.random() * 2.6, x = o.x + Math.cos(a) * r, z = o.z + Math.sin(a) * r; if (near(p, x, z) > 1 && this.clear(p, x, z)) { p.tx = x; p.tz = z; break } } } }
      else if (near(p, p.tx, p.tz) < .15) { p.tx = null; p.wait = 1.5 + Math.random() * 3.5 } else { go = 1; want = Math.atan2(p.tz - p.z, p.tx - p.x) }
    }
    p.h += angle(want - p.h) * Math.min(1, dt * 6); if (go) { const v = Math.min(1.25 * dt, near(p, p.tx, p.tz)), a = Math.atan2(p.tz - p.z, p.tx - p.x); p.x += Math.cos(a) * v; p.z += Math.sin(a) * v }
    p.w += (go - p.w) * Math.min(1, dt * 8); p.ph += dt * 6; put(g, p.x, 0, p.z, -p.h); g.scale.setScalar(o.s ?? 1); pose(g, null, this.t, { walk: p.w, phase: p.ph })
  }
  clear(p, x, z) { const n = Math.ceil(near(p, x, z) / .2); for (let i = 1; i <= n; i++) if (collide({ x: p.x + (x - p.x) * i / n, z: p.z + (z - p.z) * i / n }, .34, this.map)) return false; return true }
  enter() { this.w?.hero && this.sc.remove(this.w.hero); this.w = new Walker(this.G.state.look); Object.assign(this.w, { x: 1.2, z: 2.6, h: -PI / 2 }); this.sc.add(this.w.hero); this.refresh(); this.cam = null }
  spots() {
    const b = this.find('banxe'), p = this.find('maytinh')
    return [{ x: 0, z: 3.9, r: 1.5, label: 'Ra phố', run: () => this.G.leaveGarage() }, ...(b ? [{ ...this.at(b, .3, .9), r: 1.7, label: 'Độ xe và kho đồ', run: () => this.G.ui.tune() }] : []), ...(p ? [{ ...this.at(p, -.7, 1.5), r: 1.4, label: 'Mở máy tính mua xe mới', run: () => this.G.ui.store() }] : []), ...this.items]
  }
  update(dt, cam, input) {
    this.t += dt; const G = this.G, s = G.state, w = this.w, f = G.focus, O = this.orb; if (O.f != f) { if (!O.f) { O.a0 = O.a; O.p0 = O.p } O.f = f; O.a = f ? 0 : O.a0; O.p = f ? 0 : O.p0 }
    if (input.drag) { O.a -= input.dx * .006; O.p += input.dy * .005 }
    w.update(dt, f || G.ui.busy ? { x: 0, y: 0 } : input, -PI / 2 - O.a, this.map, this.t)
    const off = f == 'edit' ? !!this.room : inOffice(w); this.box.visible = f == 'edit' && this.sel >= 0; for (const g of this.decor.children) { const o = this.list[g.userData.i], x = o.x; g.visible = !(DECOR[o.t].wall && o.r == 4 && cam.position.z > o.z) && (x < 8.2 || x > 8.8 || (x > 8.5) == off) && (f == 'edit' || this.list[g.userData.i].t != 'colan') } for (const g of this.bikes.children) if (g.userData.tune) g.visible = f == 'tune'; this.split[0].visible = !off; this.split[1].visible = off; if (this.soon) this.soon.visible = !off; const high = f != 'edit' && cam.position.y >= 6; this.roof.visible = !off && !high; this.loft.visible = !high; fade(this.roof, f == 'edit', .3); fade(this.loft, f == 'edit', .3); for (const g of this.decor.children) { const o = this.list[g.userData.i]; if (high && DECOR[o.t].up) g.visible = false; if (DECOR[o.t].over) fade(g, f == 'edit' && this.sel != g.userData.i) } this.sun(off ? 13 : 0, 0)
    const greet = f == 'intro' || !s.origin; if (greet) { this.lan.visible = true; put(this.lan, 3.1, 0, 1.5, -PI * .75); this.lan.scale.setScalar(1); this.walk = null; pose(this.lan, null, this.t, { act: f == 'intro' ? 'vay' : '' }) } else this.stroll(dt, w, f); let want, look, c = null
    if (f == 'choose') { const g = this.dusty[G.pick].position; want = V(g.x * .9 + .5, g.y + 1.25, g.z + 4.6); look = V(g.x + .55, g.y + .5, g.z); c = g }
    else if (f == 'tune') [want, look, c] = this.view(['banxe'], [1.5, 1.6, 4.3], [.95, .85, 0])
    else if (f == 'sale') [want, look, c] = this.view(SALE, [1.7, 2.7, 8.1], [1.7, 1, -.1])
    else if (f == 'edit') { // thấy trọn phòng trong phần màn hình không bị bảng che; W A S D dời khung nhìn, lăn chuột để lại gần
      const [x0, x1, z0, z1] = this.bounds(this.room), P = this.pan ??= { x: 0, z: 0, k: 1 }, a = O.a, v = dt * 8 * P.k; P.x += (input.x * Math.cos(a) - input.y * Math.sin(a)) * v; P.z += (-input.x * Math.sin(a) - input.y * Math.cos(a)) * v
      const X = (x0 + x1) / 2, Z = (z0 + z1) / 2, W = innerWidth, H = innerHeight, side = Math.min(470, W * .6); P.x = Math.max(x0 - X, Math.min(x1 - X, P.x)); P.z = Math.max(z0 - Z, Math.min(z1 - Z, P.z)); if (input.zoom) { const R = this.ray ??= new T.Raycaster(), q = V(0, 0, 0); R.setFromCamera({ x: input.mx, y: input.my }, cam); if (R.ray.intersectPlane(new T.Plane(V(0, 1, 0), 0), q)) this.zoom(Math.exp(Math.max(-240, Math.min(240, input.zoom)) * .0012), q) }
      const d = (x1 - x0) * Math.max(1, 1.2 * H / (W - side)) * 1.35 * P.k; c = V(X + P.x, .8, Z + P.z); look = c.clone(); want = V(c.x, c.y + d * .62, c.z + d * .78); cam.setViewOffset(W, H, side / 2, 0, W, H)
    }
    else if (f == 'mine') [want, look, c] = this.view(MINE, [4.9, 2.35, 3.7], [1.5, .55, .1])
    else if (f == 'pc') { [want, look] = this.view(['maytinh'], [.35, 1.55, 2.5], [.55, 1.12, -.15]) }
    else if (f == 'look') { const q = w; want = V(q.x + Math.cos(q.h) * 3.7 + .2, 1.3, q.z + Math.sin(q.h) * 3.7); look = V(q.x + .62, 1.04, q.z); c = V(q.x, 0, q.z) }
    else if (f == 'intro') { want = V(1.6, 1.65, 4.5); look = V(3, 1, 1.5) }
    else if (off) { const x = 13.4 + (w.x - 13.4) * .45; want = V(x, 4.6, 8.3); look = V(x, .9, w.z * .2 - 1.4); c = look.clone() }
    else { want = V(w.x * .5, 4.35, 11.7); look = V(w.x * .55, 1.4, w.z * .2 - .1); c = look.clone() }
    if (c) { // kéo ngang thì quay quanh vật đang xem, kéo dọc thì nâng hoặc hạ máy quay
      const v = want.clone().sub(look), r = v.length(), e = Math.asin(v.y / r), E = Math.max(.07, Math.min(1.4, e + O.p)), h = Math.atan2(v.x, v.z); O.p = E - e
      const Y = V(0, 1, 0); look.sub(c).applyAxisAngle(Y, O.a).add(c); want.set(Math.sin(h + O.a) * Math.cos(E) * r, Math.sin(E) * r, Math.cos(h + O.a) * Math.cos(E) * r).add(look)
    }
    if (f != 'edit' && cam.view?.enabled) { cam.clearViewOffset(); this.cam = null }
    const fov = f ? 42 : 47; if (cam.fov != fov) { cam.fov = fov; cam.updateProjectionMatrix() }
    const k = this.cam ? Math.min(1, dt * (input.drag ? 16 : 6)) : 1; this.cam ??= { p: want.clone(), l: look.clone() }; this.cam.p.lerp(want, k); this.cam.l.lerp(look, k); cam.position.copy(this.cam.p); cam.lookAt(this.cam.l)
    w.hero.visible = !['tune', 'choose', 'sale', 'pc', 'mine', 'edit', 'intro'].includes(f); this.show.forEach(g => g.rotation.y += dt * .35); if (s.started && s.origin) { const o = objective(s), go = (t, x, z) => { const q = t && this.find(t); if (!q) return this.target(); const p = this.at(q, x, z); this.target(p.x, p.z) }; f ? this.target() : o.to == 'garage' ? go(...(s.dock?.length && /nhận xe/.test(o.text) ? [DOCK.find(t => this.find(t)), -1.6, 0] : /mua/.test(o.text) ? ['maytinh', -.7, 1.5] : ['banxe', 0, 1])) : this.target(0, 3.6) } else this.target()
    return w
  }
}

// ---------- Khu phố ----------
const PARK = [18.9, 0, -23]
const LOOKS = { hair: ['ngan', 'duoi', 'nhon', 'bob', 'vuot'], hairC: [0x2a1b17, 0x6b3a1e, 0x2a1b17, 0xd9a441, 0x8d8d92], skin: [0xf0bd8f, 0xd49a68, 0xffdcc0, 0xa66c42, 0x6e4429], outfit: ['thun', 'khoac', 'tho', 'mu'], top: [0xf4b52a, 0x2b7a9b, 0xe77aa0, 0xf2efe6, 0x3b9b7a, 0xe8402c, 0x7a5bb5] }
const passer = i => Object.fromEntries([['helmet', 'khong'], ['gon', 1], ['mood', 'vui'], ['iris', [0x4a3526, 0x3f6f8c, 0x5b4636][i % 3]], ...Object.entries(LOOKS).map(([k, l]) => [k, l[i % l.length]])])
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
    for (const x of [-36, -2, 40]) k.tube(Array.from({ length: 11 }, (_, i) => [x, 6.62 - Math.sin(i / 10 * PI) * .95, -10.05 + i * 2.01]), .022, M.black) // dây cờ bắt vào mặt nhà hai bên
    for (let i = 0; i < 3; i++) for (let j = 0; j < 13; j++) { const f = j / 12, x = [-36, -2, 40][i]; k.box([x, 6.45 - Math.sin((-6.5 + f * 15 + 10.05) / 20.1 * PI) * .95, -6.5 + f * 15], [.03, .34, .42], col([0xe8402c, 0xffd23f, 0x2b7a9b][j % 3])) }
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
    for (let q = 14, i = 0; q < TK.len; q += 62, i++) { const A = [-1, 1].map(s => TK.at(q, s * (HALF + .9))), line = f => [A[0].x + (A[1].x - A[0].x) * f, 5.98 - Math.sin(f * PI) * .85, A[0].z + (A[1].z - A[0].z) * f]; for (const a of A) k.rod([a.x, 0, a.z], [a.x, 6.1, a.z], .09, M.steel, .06).ball([a.x, 6.12, a.z], .09, M.steel); k.tube([0, .1, .2, .3, .4, .5, .6, .7, .8, .9, 1].map(line), .025, M.black); for (let j = 0; j <= 10; j++) { const p = TK.at(q, -HALF + j * HALF / 5), L = line((j * HALF / 5 + .9) / (2 * HALF + 1.8)); k.rod([L[0], L[1], L[2]], [L[0], L[1] - .16, L[2]], .02, M.black); p.x = L[0]; p.z = L[2]; p.y = L[1] - .4; blob(k, [p.x, p.y, p.z], .27, glow([0xff5a4a, 0xffd23f, 0xff8fd8][(i + j) % 3]), [1, 1.15, 1]) } }
    const g0 = TK.at(0), ry = -g0.h; for (const s of [-1, 1]) { const p = TK.at(0, s * (HALF + .6)); k.box([p.x, 3, p.z], [.7, 6, .7], col(0x3b2a78), [0, ry, 0]) } for (let i = 0; i < 12; i++) for (let j = 0; j < 2; j++) { const p = TK.at(j, -HALF + .5 + i); k.box([p.x, .02, p.z], [1, .02, 1], (i + j) % 2 ? M.black : col(0xffffff), [0, ry, 0]) }
    for (const d of [0, PI]) sc.add(put(sign('PHỐ ĐÊM', 13, 1.6, { bg: '#e8402c', ink: '#fff6c9', lit: true }), g0.x + (d ? .1 : -.1), 5.9, g0.z, ry - PI / 2 + d)); sc.add(k.build(false, .025))
    // mũi tên báo cua gấp
    for (let i = 0; i < N; i += 1) { const c = TK.p[i].k, sharp = Math.abs(c) > .045 && Math.abs(TK.p[(i + N - 1) % N].k) <= .045; if (!sharp) continue; for (let j = 0; j < 3; j++) { const a = TK.at((i + 2 + j * 3) * TK.step, -Math.sign(c) * (HALF + .7)), w = sign(c > 0 ? '▶ ▶' : '◀ ◀', 2.2, .9, { bg: '#ffd23f', ink: '#1c2340', lit: true }); w.position.set(a.x, 1.5, a.z); w.rotation.y = -TK.at((i - 2) * TK.step).h - PI / 2; sc.add(w) } }
    this.beam = pool(0xfff3c4, 9, 5, .5); this.beam.rotation.set(-PI / 2, 0, 0); this.beamG = new T.Group(); this.beam.position.set(5, .05, 0); this.beamG.add(this.beam); sc.add(this.beamG)
  }
  enter(from, id) {
    const s = this.G.demo ?? this.G.state, b = currentBike(s), TK = this.track; for (const o of this.out ?? []) this.sc.remove(o); this.out = []; this.id = id; this.free = id == 'thu'; this.laps = this.free ? Infinity : RACES[id].laps; this.who = b.id
    const g = TK.at(-16, 2); this.b = newBike(g.x, g.z, g.h); this.loc = { s: TK.len - 16, lat: 2, h: g.h }; this.s = -16; this.best = -16; this.ride = this.mount(b, s.look); this.tune = tune(stats(b)); this.out.push(this.ride.g); this.lapN = -1; this.lapT = null
    this.rivals = (this.free ? [] : raceRivals(s, id)).map((p, i) => { const c = RIVALS[i], m = new Mount(makeBike((id == 'c150' || id == 'free' && BIKES[b.id].cc >= 125 ? BIKES[b.id].cc > 200 ? ['zarok', 'shinobyx', 'ronaro'] : ['tiachop', 'corvano', 'xavior'] : [])[i] ?? c.bike, c.c), { ...c.look, gon: 1 }, c.c), r = new Rival(TK, even(p), -4 - i * 4, i % 2 ? 2 : -2, RIVAL_SKILL, i * 2.3); r.mount = m; r.name = c.name; this.out.push(m.g); return r })
    this.sc.add(...this.out); this.time = this.free ? .001 : -3.6; this.count = this.free ? 0 : 4; this.done = false; this.wrong = 0; this.chase.cut = true; this.shake = 0; this.hud()
  }
  // ----- lái thử: xe đã dựng thì giữ lại để đổi qua lại cho nhanh -----
  mount(b, look) { if (!this.G.demo) return new Mount(dressBike(b), look); const k = b.id + b.slots.engine.lvl; if (this.kept?.look != look) this.kept = { look }; const m = this.kept[k] ??= new Mount(dressBike(b), look); m.hero.visible = true; return m }
  swap() { const s = this.G.demo, b = currentBike(s); this.sc.remove(this.ride.g); this.out = this.out.filter(o => o != this.ride.g); this.ride = this.mount(b, s.look); this.out.push(this.ride.g); this.sc.add(this.ride.g); this.tune = tune(stats(b)); this.who = b.id; this.lapT = null; this.ride.draw(this.b, 0, this.t) }
  bright(on) { this.lamps ??= this.sc.children.filter(o => o.isLight).map(l => [l, l.intensity, l.color.clone()]); for (const [l, i, c] of this.lamps) { l.intensity = on ? l.isAmbientLight ? .62 : .8 : i; l.color.copy(c); if (on) l.color.set(0xffffff) } }
  show(dt, cam, input) {                                  // xoay quanh xe đang chọn, bảng chọn xe nằm bên phải
    const b = this.b, w = innerWidth, side = Math.min(470, w) / 2; if (!this.shown) { this.shown = true; this.reset(); this.lapT = null; this.sy = b.h + .75; this.sp = .2; this.bright(true); engine(false); slide(0) }
    this.t += dt; this.sy += input.drag ? input.dx * .008 : dt * .22; this.sp = Math.max(.03, Math.min(1, this.sp + input.dy * .005)); b.v = b.steer = b.lean = 0; this.ride.hero.visible = false; this.ride.draw(b, dt, this.t); this.beamG.visible = false
    const d = 4.1, c = Math.cos(this.sp) * d; cam.fov = 40; cam.position.set(b.x + Math.cos(this.sy) * c, .62 + Math.sin(this.sp) * d, b.z + Math.sin(this.sy) * c); cam.lookAt(b.x, .6, b.z); cam.setViewOffset(w, innerHeight, side, 0, w, innerHeight); this.sun(b.x, b.z); this.target(); return b
  }
  unshow(cam) { this.shown = false; this.bright(false); this.ride.hero.visible = true; this.beamG.visible = true; cam.clearViewOffset(); this.chase.cut = true }
  exit() { super.exit(); this.shown && this.unshow({ clearViewOffset() { } }) }
  rank() { return 1 + this.rivals.filter(r => r.end ? !this.done : r.s > this.s).length }
  hud() { this.G.ui.raceHud({ rank: this.rank(), n: 4, lap: Math.max(1, Math.min(this.laps, Math.floor(this.s / this.track.len) + 1)), laps: this.laps, v: Math.abs(this.b.v) * 3.6, time: Math.max(0, this.time), free: this.free && { lap: Math.max(1, this.lapN + 1), time: this.lapT == null ? null : this.time - this.lapT, best: this.G.laps[this.G.demoKey()] }, wrong: this.wrong > 1, track: this.track, me: this.b, rivals: this.rivals }) }
  reset() { const q = this.track.at(this.loc.s, 0); Object.assign(this.b, { x: q.x, z: q.z, h: q.h, v: 0 }); this.chase.cut = true }
  update(dt, cam, input) {
    const G = this.G, TK = this.track, b = this.b, pause = G.ui.busy && !this.done; if (G.focus == 'thu') return this.show(dt, cam, input); if (this.shown) this.unshow(cam); if (pause) { engine(false); slide(0); return b }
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
    if (go && !end) { this.best = Math.max(this.best, this.s); const back = Math.abs(angle(b.h - this.loc.h)) > 2; this.wrong = back && b.v > 1 ? this.wrong + dt : 0; if (this.free) { const L = Math.floor(this.best / TK.len); if (L > this.lapN) { if (this.lapT != null) G.lapDone(this.time - this.lapT); this.lapN = L; this.lapT = this.time } } if (this.s >= TK.len * this.laps) { const rank = 1 + this.rivals.filter(r => r.end).length; this.done = true; rank == 1 ? sfx.win() : sfx.found(); G.finish(rank, this.time) } }
    this.ride.draw(b, dt, this.t); for (const r of this.rivals) { const q = TK.at(r.s, r.lat); r.mount.draw({ x: q.x, z: q.z, h: q.h, v: r.v, lean: r.lean, steer: 0 }, dt, this.t + r.seed) }
    this.beamG.position.set(b.x, 0, b.z); this.beamG.rotation.y = -b.h; engine(true, Math.max(0, b.v) / 32, go ? Math.max(0, input.y) : input.y > 0 ? .8 : 0, this.who); slide(slip ? 1 : 0)
    const f = Math.max(0, b.v) / 30; cam.fov = 58 + f * 14; cam.updateProjectionMatrix(); this.chase.set(cam, b.x, b.z, b.h + (end ? this.t * .25 : 0), dt, { dist: 5.2 + f * .9, up: 2.7, aim: 1.15, lead: 5, k: 7 }); if (this.shake > 0) { this.shake -= dt; cam.position.x += (Math.random() - .5) * this.shake * .6; cam.position.y += (Math.random() - .5) * this.shake * .6 }
    this.sun(b.x, b.z); if (!end) this.hud(); this.target(); return b
  }
}
