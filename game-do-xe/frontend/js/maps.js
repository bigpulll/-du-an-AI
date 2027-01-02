// Hình dạng các khu: đường đua, chỗ chắn, chỗ lục đồ. Chỉ có số liệu, không vẽ.
// Khối chắn: [x, z, rộng theo x, rộng theo z, loại].
export const PHO_DEM = [[-70, 62], [-10, 64], [45, 62], [84, 48], [92, 12], [72, -12], [40, -8], [14, 12], [-14, 16], [-30, -6], [-14, -34], [22, -42], [52, -60], [30, -88], [-20, -86], [-62, -70], [-92, -34], [-98, 14], [-94, 48]]

// Khu phố: đường chính chạy theo trục x, ngõ lên cổng Phố Đêm ở x = 22.
export const TOWN = {
  size: [61, 33], start: [-45, 1.5, 0],
  solid: [[-23, -22, 78, 24, 'khu', 9], [45, -22, 34, 24, 'khu', 9], [0, 22, 124, 24, 'khu', 9], [-58, 0, 9, 20, 'gara', 6], [22, -33, 12, 1, 'chan', 2]],
  at: { garage: [-51.5, 0], lan: [-24, -8.3], tu: [13.5, -7.9], tin: [-7, 8.2], ha: [34, 8.2], yard: [56.5, 0], race: [22, -26] },
}
const cols = [0xf7c04a, 0x7fc8c2, 0xf2a48a, 0xf6efe0, 0x9db8e8, 0xb9d48a, 0xe9899b, 0xf0d9a8]
export const HOUSES = (() => {
  const out = []; let i = 0
  const row = (x0, x1, side) => { let x = x0; while (x < x1 - 3) { const w = Math.min(x1 - x, [6, 7.5, 6.5, 8][i % 4]), rest = x1 - x - w; const W = rest < 4 ? x1 - x : w; out.push({ x: x + W / 2, z: side * 14, w: W, d: 8, floors: [2, 3, 2, 4, 3][i % 5], col: cols[(i * 3 + (side > 0 ? 2 : 0)) % cols.length], face: -side, n: i++ }); x += W } }
  row(-53, 16, -1); row(28, 60, -1); row(-53, 60, 1); return out
})()

// Bãi Phế Liệu: [x, z, rộng x, rộng z, loại, cao].
export const YARD = {
  size: [34, 30], start: [0, 26, -Math.PI / 2], gate: [0, 28.5], pond: [23, -18, 8.5], fish: [14.2, -15],
  solid: [
    [-13, 20, 12, 2.6, 'thung', 2.7], [9.5, 19, 7, 5, 'dong', 3], [25, 19, 5, 8, 'xe', 3.2], [-28, 13, 2.6, 12, 'thung', 2.7], [-17, 9, 8, 6, 'dong', 3.4],
    [-2, 9.5, 6, 4.6, 'xe', 3.2], [12, 7.5, 12, 2.6, 'thung', 2.7], [28, 4, 6, 6, 'dong', 3], [-29.5, -5, 6, 7, 'dong', 3.2], [-14, -5, 2.6, 12, 'thung', 2.7], [-4, -4.5, 7, 6, 'dong', 3.6],
    [7, -5, 5, 5, 'xe', 3.2], [-25, -15, 12, 2.6, 'thung', 2.7], [-8, -17, 7, 6, 'dong', 3.2], [4, -20, 5, 7, 'xe', 3.2], [-20, -25, 2.6, 7, 'thung', 2.7], [17, -2, 5, 3, 'lop', 1.6], [-22, 2, 4, 3, 'lop', 1.6], [-5, 21, 2.6, 2.6, 'lop', 1.6],
  ],
  spots: [[-13, 17.6], [14.5, 20], [30, 22], [-31, 23], [-24, 9], [3.5, 9.5], [-31, 1], [-10.5, 4], [21, 7], [-18, -2], [2, -9], [12, -6], [-31, -12], [-13, -19], [-28, -27], [8, -27]],
}
// Đẩy một vòng tròn ra khỏi khối chắn và mép bản đồ. Trả về true nếu có va.
export function collide(p, r, map) {
  let hit = false
  for (const [x, z, w, d] of map.solid) {
    const dx = p.x - x, dz = p.z - z, ox = w / 2 + r - Math.abs(dx), oz = d / 2 + r - Math.abs(dz)
    if (ox > 0 && oz > 0) { hit = true; if (ox < oz) p.x += Math.sign(dx || 1) * ox; else p.z += Math.sign(dz || 1) * oz }
  }
  if (map.pond) { const [x, z, R] = map.pond, dx = p.x - x, dz = p.z - z, l = Math.hypot(dx, dz) || 1, o = R + r - l; if (o > 0) { p.x += dx / l * o; p.z += dz / l * o; hit = true } }
  const [X, Z] = map.size; if (Math.abs(p.x) > X - r) { p.x = Math.sign(p.x) * (X - r); hit = true } if (Math.abs(p.z) > Z - r) { p.z = Math.sign(p.z) * (Z - r); hit = true }
  return hit
}
