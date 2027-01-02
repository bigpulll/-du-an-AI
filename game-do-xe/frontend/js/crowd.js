// Người dân đi lại trong khu phố. Chỉ tính vị trí, không vẽ, nên kiểm tra được bằng Node.
export const CROWD = 12 // số người trên phố, đổi ở đây
const LANES = [-5.3, -4, -2.4, 2.4, 4, 5.3], X0 = -45, X1 = 52, PERSONAL = .95
const turn = a => Math.atan2(Math.sin(a), Math.cos(a))

export class Crowd {
  constructor(n = CROWD, rand = Math.random) {
    this.rand = rand
    this.list = Array.from({ length: n }, (_, i) => { const p = { x: X0 + (X1 - X0) * (i + .5) / n, z: LANES[i % LANES.length], h: 0, w: 0, ph: rand() * 6, wait: 0, speed: 1.3 + rand() * .8, near: false }; this.next(p); p.h = Math.atan2(p.tz - p.z, p.tx - p.x); return p })
  }
  // Phần lớn đi dọc phố một đoạn dài, thỉnh thoảng băng qua bên kia đường.
  next(p) {
    const d = (12 + this.rand() * 30) * (this.rand() < .5 ? -1 : 1); p.tx = p.x + d; if (p.tx < X0 || p.tx > X1) p.tx = p.x - d
    p.tx = Math.max(X0, Math.min(X1, p.tx)); const side = this.rand() < .2 ? -Math.sign(p.z) : Math.sign(p.z), l = LANES.filter(z => z * side > 0); p.tz = l[Math.floor(this.rand() * l.length)]
  }
  update(dt, me) {
    for (const p of this.list) {
      const gap = Math.hypot(me.x - p.x, me.z - p.z); p.near = gap < 3.2; let go = 0, want = p.h
      if (p.wait > 0) { p.wait -= dt; if (p.near) want = Math.atan2(me.z - p.z, me.x - p.x) }
      else if (Math.hypot(p.tx - p.x, p.tz - p.z) < .4) { p.wait = 1 + this.rand() * 4; this.next(p) }
      else { go = 1; want = Math.atan2(p.tz - p.z, p.tx - p.x) }
      p.h += turn(want - p.h) * Math.min(1, dt * 5); if (go) { p.x += Math.cos(p.h) * p.speed * dt; p.z += Math.sin(p.h) * p.speed * dt }
      // nhường đường cho người chơi và cho nhau, luôn lách sang một bên để không kẹt đầu đối đầu
      for (const o of [me, ...this.list]) { if (o == p) continue; const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz) || .01; if (d < PERSONAL) { const k = Math.min(PERSONAL - d, dt * 6); p.x += (dx / d - dz / d * .8) * k; p.z += (dz / d + dx / d * .8) * k } }
      p.x = Math.max(X0 - 1, Math.min(X1 + 1, p.x)); p.z = Math.max(-5.6, Math.min(5.6, p.z))
      p.w += (go - p.w) * Math.min(1, dt * 8); p.ph += dt * p.speed * 4.2
    }
  }
}
