// Cách xe chạy và đường đua. Không vẽ gì ở đây, nên máy tính tự chạy thử được để cân bằng độ khó.
export const WIDTH = 12, HALF = WIDTH / 2

// Chỉ số xe thành khả năng chạy thật.
export function tune(st, rider = 1) {
  const f = (v, p) => Math.pow(v / 36, p)
  return { vmax: 25 * f(st.speed, .5) * rider, accel: 7 * f(st.accel, .75) * rider, lat: 10.5 * f(st.grip, .85) * rider * rider, brake: 12 * f(st.brake, .9) * rider }
}
// Xe: x, z, h (hướng, 0 là +x), v, steer. ctl: gas, brake, steer từ -1 đến 1 (dương là rẽ phải).
export function drive(b, t, ctl, dt) {
  const gas = Math.max(0, Math.min(1, ctl.gas)), br = Math.max(0, Math.min(1, ctl.brake))
  b.steer += (Math.max(-1, Math.min(1, ctl.steer)) - b.steer) * Math.min(1, dt * 9)
  if (gas && b.v >= 0) b.v += t.accel * gas * Math.max(0, 1 - (b.v / t.vmax) ** 2) * dt
  if (br) b.v = b.v > .3 ? Math.max(0, b.v - t.brake * br * dt) : Math.max(-3, b.v - 5 * dt)
  if (!br && b.v < 0) b.v = Math.min(0, b.v + 8 * dt)
  if (!gas && !br && b.v > 0) b.v = Math.max(0, b.v - (1.6 + b.v * .06) * dt)
  const v = Math.abs(b.v), most = 2.3 * Math.min(1, v / 3), grip = t.lat / Math.max(v, 1), w = b.steer * Math.min(most, grip)
  // Đánh lái quá sức bám thì bánh trượt và mất tốc.
  if (v > 6 && Math.abs(b.steer) > .8 && grip < 1) b.v -= Math.sign(b.v) * 2.2 * (1 - grip) * dt
  b.slip = v > 6 && Math.abs(b.steer) > .8 && grip < .85
  b.h += w * Math.sign(b.v || 1) * dt
  b.lean += (Math.max(-.72, Math.min(.72, Math.atan(w * v / 11))) - b.lean) * Math.min(1, dt * 8)
  b.x += Math.cos(b.h) * b.v * dt; b.z += Math.sin(b.h) * b.v * dt
}
export const newBike = (x, z, h) => ({ x, z, h, v: 0, steer: 0, lean: 0, slip: false })

export class Track {
  constructor(pts, step = 2) {
    const n = pts.length, raw = [], K = 40
    for (let i = 0; i < n; i++) for (let k = 0; k < K; k++) {
      const [a, b, c, d] = [-1, 0, 1, 2].map(j => pts[(i + j + n) % n]), t = k / K
      raw.push([0, 1].map(q => .5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t ** 3)))
    }
    const L = [0]; for (let i = 0; i < raw.length; i++) { const a = raw[i], b = raw[(i + 1) % raw.length]; L.push(L[i] + Math.hypot(b[0] - a[0], b[1] - a[1])) }
    this.n = Math.round(L.at(-1) / step); this.len = L.at(-1); this.step = this.len / this.n; this.p = []
    for (let i = 0, j = 0; i < this.n; i++) { const s = i * this.step; while (L[j + 1] < s) j++; const a = raw[j], b = raw[(j + 1) % raw.length], f = (s - L[j]) / (L[j + 1] - L[j]); this.p.push({ x: a[0] + (b[0] - a[0]) * f, z: a[1] + (b[1] - a[1]) * f }) }
    const at = i => this.p[(i + this.n) % this.n]
    this.p.forEach((q, i) => { const a = at(i - 1), b = at(i + 1); q.h = Math.atan2(b.z - a.z, b.x - a.x) })
    this.p.forEach((q, i) => { let d = at(i + 2).h - at(i - 2).h; d = Math.atan2(Math.sin(d), Math.cos(d)); q.k = d / (4 * this.step) })
  }
  at(s, lat = 0) {                                        // điểm trên đường ở quãng s, lệch phải lat
    s = ((s % this.len) + this.len) % this.len; const f = s / this.step, i = Math.floor(f) % this.n, a = this.p[i], b = this.p[(i + 1) % this.n], t = f - Math.floor(f)
    const dh = Math.atan2(Math.sin(b.h - a.h), Math.cos(b.h - a.h)), h = a.h + dh * t
    return { x: a.x + (b.x - a.x) * t - Math.sin(h) * lat, z: a.z + (b.z - a.z) * t + Math.cos(h) * lat, h, k: a.k + (b.k - a.k) * t }
  }
  locate(x, z, hint = -1) {                               // tìm quãng đường gần nhất; có hint thì chỉ tìm quanh đó
    let best = 1e9, bi = 0; const go = i => { const q = this.p[(i + this.n) % this.n], d = (q.x - x) ** 2 + (q.z - z) ** 2; if (d < best) { best = d; bi = (i + this.n) % this.n } }
    if (hint < 0) for (let i = 0; i < this.n; i++) go(i); else { const c = Math.round(hint / this.step); for (let i = -12; i <= 12; i++) go(c + i) }
    const q = this.p[bi], dx = x - q.x, dz = z - q.z
    return { s: bi * this.step + dx * Math.cos(q.h) + dz * Math.sin(q.h), lat: -dx * Math.sin(q.h) + dz * Math.cos(q.h), h: q.h }
  }
  profile(t) {                                            // tốc độ hợp lý ở từng điểm với khả năng xe này
    const v = this.p.map(q => Math.min(t.vmax * .985, Math.sqrt(t.lat / Math.max(1e-4, Math.abs(q.k)))))
    for (let r = 0; r < 2; r++) for (let i = this.n - 1; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[(i + 1) % this.n] ** 2 + 2 * t.brake * .8 * this.step))
    return v
  }
}
// Giữ xe trong lòng đường, chạm rào thì mất tốc. Trả về lực va.
export function walls(b, loc) {
  const m = HALF - .5; if (Math.abs(loc.lat) <= m) return 0
  const over = loc.lat - Math.sign(loc.lat) * m; b.x += Math.sin(loc.h) * over; b.z -= Math.cos(loc.h) * over
  let d = b.h - loc.h; d = Math.atan2(Math.sin(d), Math.cos(d)); const into = Math.sin(d) * Math.sign(loc.lat)
  if (into <= 0) return 0
  const hit = into * Math.abs(b.v); b.v *= 1 - Math.min(.55, into * .9); b.h -= d * .5
  return hit
}
// Đối thủ máy: bám theo đường đua, tốc độ do đúng chỉ số xe quyết định.
export class Rival {
  constructor(track, st, s, lat, skill, seed) { Object.assign(this, { track, t: tune(st, skill), s, lat, lane: lat, v: 0, lean: 0, seed, time: 0, push: 0 }); this.prof = track.profile(this.t) }
  update(dt, others, go) {
    this.time += dt; if (!go) return
    const T = this.track, i = Math.floor(((this.s % T.len) + T.len) % T.len / T.step) % T.n, want = this.prof[i] * (1 + .012 * Math.sin(this.time * .5 + this.seed))
    if (this.v < want) this.v = Math.min(want, this.v + this.t.accel * Math.max(0, 1 - (this.v / this.t.vmax) ** 2) * dt); else this.v = Math.max(want, this.v - this.t.brake * dt)
    const k = T.p[(i + 6) % T.n].k; let aim = Math.max(-3.6, Math.min(3.6, k * 90)) * .6 + this.lane * .5   // ôm phía trong cua
    for (const o of others) { const ds = o.s - this.s, dl = o.lat - this.lat; if (ds > 0 && ds < 7 && Math.abs(dl) < 1.5) { aim = o.lat + (o.lat > 0 ? -2.2 : 2.2); if (ds < 2.4 && Math.abs(dl) < .9) this.v = Math.min(this.v, o.v * .97) } }
    this.lat += Math.max(-2.4, Math.min(2.4, (aim - this.lat) * 1.4)) * dt + this.push * dt; this.push *= Math.exp(-4 * dt)
    this.lat = Math.max(-HALF + .8, Math.min(HALF - .8, this.lat)); this.s += this.v * dt
    this.lean += (Math.max(-.7, Math.min(.7, Math.atan(this.v * this.v * T.p[i].k / 11))) - this.lean) * Math.min(1, dt * 6)
  }
}
export const even = total => ({ speed: total * .25, accel: total * .255, grip: total * .265, brake: total * .23 })
export const RIVAL_SKILL = .95

// Người lái mẫu, chỉ dùng để máy tự chạy thử cân bằng.
export function robotRider(track, prof, b, loc, skill = 1) {
  const look = 5 + Math.abs(b.v) * .42, q = track.at(loc.s + look), a = Math.atan2(q.z - b.z, q.x - b.x); let d = a - b.h; d = Math.atan2(Math.sin(d), Math.cos(d))
  const i = Math.floor((((loc.s + b.v * .12) % track.len) + track.len) % track.len / track.step) % track.n, want = prof[i] * skill
  return { steer: d * 3.2, gas: b.v < want ? 1 : 0, brake: b.v > want * 1.04 ? 1 : 0 }
}
