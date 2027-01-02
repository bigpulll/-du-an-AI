// Luật của game: tiền, kho, lắp ráp, mua bán, nhiệm vụ, chuyến tìm đồ, câu, thưởng giải.
// File này không đụng tới màn hình hay ổ đĩa, nên chạy được cả trong máy chủ lẫn trong trình duyệt.
// Mọi thay đổi đi qua apply(state, action). Sai luật thì ném RuleError kèm câu giải thích cho người chơi.

export class RuleError extends Error {}
const fail = m => { throw new RuleError(m) }
const need = (ok, m) => ok || fail(m)

export const SLOTS = ['engine', 'clutch', 'tire', 'susp', 'brake']
export const STATS = ['speed', 'accel', 'grip', 'brake']
export const SIZE = ['Nhỏ', 'Vừa', 'Lớn']
export const PARTS = {
  engine: { name: 'Động cơ', stat: 'speed', bag: 3, sized: true, pts: [[10, 15, 20], [20, 25, 30], [30, 35, 40]], price: [300, 900, 2700] },
  clutch: { name: 'Bộ nồi', stat: 'accel', bag: 2, sized: true, pts: [5, 10, 15], price: [200, 600, 1800] },
  tire: { name: 'Lốp nhựa', stat: 'grip', bag: 1, pts: [10, 15, 20], price: [100, 300, 900] },
  susp: { name: 'Giảm xóc', stat: 'grip', bag: 1, pts: [5, 10, 15], price: [100, 300, 900] },
  brake: { name: 'Phanh', stat: 'brake', bag: 1, pts: [10, 15, 20], price: [100, 300, 900] },
}
export const BIKES = {
  bopho: { name: 'Cubello', cc: 50, kind: 'Xe số', frame: 0, base: [30, 35, 35, 30], price: 1000, about: 'Cân bằng, dễ làm quen.' },
  socl: { name: 'Wavero', cc: 110, kind: 'Xe số', frame: 0, base: [35, 45, 25, 25], price: 1000, about: 'Vọt nhanh, nhưng vào cua phải giảm ga sớm.' },
  traucon: { name: 'Winzor', cc: 100, kind: 'Côn tay', frame: 0, base: [25, 25, 45, 35], price: 1000, about: 'Chắc tay lái, vào cua giỏi, chạy thẳng hơi chậm.' },
  tiachop: { name: 'Excalibro', cc: 150, kind: 'Côn tay', frame: 1, base: [45, 45, 30, 35], price: 1000, about: 'Khung Vừa, lắp được động cơ Vừa. Có giải riêng cho xe 150 đến 200 cc.' },
  denui: { name: 'Krossor', cc: 150, kind: 'Địa hình', frame: 1, base: [38, 40, 47, 37], price: 2200, about: 'Khung Vừa, gầm cao, lốp gai. Bám đường rất tốt, chạy thẳng vừa phải.' },
  rong: { name: 'Fyrax R', cc: 1000, kind: 'Thể thao', frame: 2, base: [70, 62, 62, 52], price: 10000, about: 'Khung Lớn, áo gió kín. Vọt rất dữ, nhớ phanh sớm trước khi vào cua.' },
  drimora: { name: 'Drimora', cc: 50, kind: 'Xe số', frame: 0, base: [32, 34, 38, 31], price: 1100, about: 'Xe số 50 cc dáng hiền, êm và chắc, hợp người mới.' },
  mokko: { name: 'Mokko', cc: 50, kind: 'Xe mini', frame: 0, base: [28, 42, 42, 28], price: 1200, about: 'Bé xíu, lốp béo, xoay trở rất nhanh.' },
  rexaro: { name: 'Rexaro', cc: 135, kind: 'Côn tay hai thì', frame: 1, base: [47, 50, 32, 31], price: 2000, about: 'Máy hai thì tiếng nổ giòn, vọt dữ, phanh phải sớm.' },
  corvano: { name: 'Corvano R', cc: 150, kind: 'Naked', frame: 1, base: [45, 44, 42, 41], price: 2600, about: 'Naked đèn tròn, cân bằng, hợp giải 150 đến 200 cc.' },
  xavior: { name: 'Xavior', cc: 155, kind: 'Cổ điển', frame: 1, base: [47, 43, 46, 38], price: 2800, about: 'Dáng cổ điển đời mới, bám đường tốt, ống pô trầm ấm.' },
  nomado: { name: 'Nomado', cc: 250, kind: 'Đường dài', frame: 1, base: [54, 46, 44, 44], price: 3600, about: 'Thấp và dài, chạy thẳng rất êm.' },
  shinobyx: { name: 'Shinobyx', cc: 400, kind: 'Thể thao', frame: 2, base: [60, 55, 57, 48], price: 6000, about: 'Áo gió kín, nhẹ và sắc, tiếng máy rít cao.' },
  ronaro: { name: 'Ronaro GP', cc: 900, kind: 'Thể thao cổ', frame: 2, base: [67, 56, 54, 51], price: 7500, about: 'Huyền thoại thập niên 80, chạy thẳng rất nhanh.' },
  zarok: { name: 'Zarok Z', cc: 900, kind: 'Naked', frame: 2, base: [64, 64, 57, 53], price: 8500, about: 'Naked bốn máy, khung lưới xanh, vọt cực mạnh.' },
  baronik: { name: 'Baronik', cc: 1450, kind: 'Đường trường', frame: 2, base: [64, 58, 50, 56], price: 9000, about: 'Máy chữ V to đùng, hai thùng da, nổ trầm như sấm.' },
  noxaris: { name: 'Noxaris R', cc: 1000, kind: 'Thể thao', frame: 2, base: [72, 64, 64, 56], price: 12000, about: 'Chiến binh bóng đêm, xe nhanh nhất gara.' },
}
export const STARTERS = ['bopho', 'traucon', 'socl']
export const RACES = {
  trial: { name: 'Chạy thử', laps: 1, rivals: [168, 158, 150] },
  small: { name: 'Giải nhỏ Phố Đêm', laps: 2, rivals: [168, 158, 148], hint: [170, 160, 150], prize: [400, 200, 100] },
  free: { name: 'Đua tự do', laps: 2, rivals: [2, -10, -20] },
  c150: { name: 'Hạng 150 đến 200 cc', laps: 2, rivals: [214, 204, 192], hint: [216, 206, 194], prize: [400, 0, 0] },
}
export const RODS = [null,
  { price: 0, junk: 50, good: 5 },
  { price: 300, junk: 40, good: 10, parts: ['brake', 'susp'] },
  { price: 900, junk: 35, good: 15, parts: ['brake', 'susp', 'clutch', 'engine'] },
]
export const KIT_PRICE = 400, BAG = 6, TRIP_SECONDS = 300, SPOTS = 10, CANDIDATES = 16, SALE_EVERY = 3
// Đồ cũ gắn sẵn trên xe gốc chỉ sửa được tới mức này (%). Đặt 100 là sửa được như mới.
export const OLD_REPAIR_MAX = 60
// Đồ trang trí gara: n tên, w d kích thước sàn, flat là đi qua được, wall là treo tường (y cao mặc định), c màu, txt là có chữ tự gõ.
export const DECOR = {
  cottron: { n: 'Cột tròn', g: 'Cột và cổng', w: .9, d: .9, c: 0xd8352a }, cotvuong: { n: 'Cột vuông', g: 'Cột và cổng', w: .86, d: .86, c: 0xf6efe0 }, cotden: { n: 'Cột đèn', g: 'Cột và cổng', w: .5, d: .5, c: 0x2b7a9b }, cong: { n: 'Cổng vòm', g: 'Cột và cổng', w: 3.4, d: .6, flat: 1, c: 0x7a3fb0 }, 
  raochan: { n: 'Barrier sọc', g: 'Barrier', w: 1.8, d: .5, c: 0xffd23f }, betong: { n: 'Barrier bê tông', g: 'Barrier', w: 2, d: .6, c: 0xb4bac4 }, nhua: { n: 'Barrier nhựa', g: 'Barrier', w: 1.6, d: .55, c: 0xd8352a }, raosat: { n: 'Hàng rào sắt', g: 'Barrier', w: 2.2, d: .5, c: 0xb4bac4 }, tonluon: { n: 'Hộ lan đường đua', g: 'Barrier', w: 2.4, d: .35, c: 0xd8352a }, tuonglop: { n: 'Tường lốp', g: 'Barrier', w: 2.4, d: .6, c: 0xd8352a },
  cangat: { n: 'Cần chắn xe', g: 'Barrier', w: 3.1, d: .5, c: 0xd8352a }, cotday: { n: 'Cột dây', g: 'Barrier', w: 2.1, d: .4, c: 0xa3263a }, tru: { n: 'Trụ chắn', g: 'Barrier', w: .3, d: .3, c: 0xffd23f }, muiten: { n: 'Bảng mũi tên', g: 'Barrier', w: 1.5, d: .5, c: 0xd8352a }, coc: { n: 'Cọc tiêu', g: 'Barrier', w: .46, d: .46, c: 0xff6a1f },
  gaclung: { n: 'Gác lửng', g: 'Gác và máy móc', w: 16.8, d: 2.1, flat: 1, over: 1 }, cauthang: { n: 'Cầu thang', g: 'Gác và máy móc', w: 1.1, d: 4.4 }, tudungcu: { n: 'Dãy tủ đồ nghề', g: 'Gác và máy móc', w: 3, d: .7, c: 0xc42a22 }, kesat: { n: 'Kệ sắt', g: 'Gác và máy móc', w: 2.05, d: .6, c: 0x4a4e56 }, tusat: { n: 'Tủ sắt', g: 'Gác và máy móc', w: 1.75, d: .55, c: 0xaab1bb }, maylop: { n: 'Máy ra vào lốp', g: 'Gác và máy móc', w: .95, d: 1, c: 0xc42a22 }, maynen: { n: 'Máy nén khí', g: 'Gác và máy móc', w: 1.1, d: .7, c: 0xf2591f },
  hungdau: { n: 'Bình hứng dầu', g: 'Gác và máy móc', w: .6, d: .6, c: 0xf2591f }, kich: { n: 'Kích cá sấu', g: 'Gác và máy móc', w: 1.1, d: .45, c: 0xf2591f }, cau: { n: 'Cẩu động cơ', g: 'Gác và máy móc', w: 1.6, d: 1, c: 0xf2591f }, dongco: { n: 'Động cơ trên giá', g: 'Gác và máy móc', w: 1, d: .6, c: 0xc42a22 }, binhhoi: { n: 'Bình khí hàn', g: 'Gác và máy móc', w: .75, d: .45, c: 0x8fd0e6 }, binhcc: { n: 'Bình chữa cháy', g: 'Gác và máy móc', w: .3, d: .2, wall: 1, y: 1.3 }, lamgio: { n: 'Lam gió', g: 'Gác và máy móc', w: 1.1, d: .1, wall: 1, y: 4.5 }, 
  h_tuning: { n: 'Tuning', g: 'Bảng hiệu', w: 2.35, d: .1, wall: 1, y: 2.1 }, h_solaro: { n: 'Dầu nhớt Solaro', g: 'Bảng hiệu', w: 1.35, d: .1, wall: 1, y: 4.6 }, h_stellaro: { n: 'Stellaro', g: 'Bảng hiệu', w: 1.2, d: .1, wall: 1, y: 2.05 }, h_voltaro: { n: 'Voltaro', g: 'Bảng hiệu', w: 2.15, d: .1, wall: 1, y: 2.05 }, h_fyrostar: { n: 'Fyrostar', g: 'Bảng hiệu', w: 1.95, d: .1, wall: 1, y: 2.2 }, h_mirano: { n: 'Mirano', g: 'Bảng hiệu', w: 1.35, d: .1, wall: 1, y: 2.05 }, h_torvano: { n: 'Lốp Torvano', g: 'Bảng hiệu', w: 1.1, d: .1, wall: 1, y: 4.6 }, h_piston: { n: 'Chú Pít-tông', g: 'Bảng hiệu', w: 1.3, d: .1, wall: 1, y: 4.5 }, camlua: { n: 'Cấm lửa', g: 'Bảng hiệu', w: .75, d: .1, wall: 1, y: 2.05 },
  // one: món có việc trong game, chỉ có một cái. Xóa đi thì mở chức năng đó từ nút Tạm dừng.
  banxe: { n: 'Cầu nâng độ xe', g: 'Chỗ chơi', w: 3.9, d: 1, one: 1, c: 0x2368c4 }, maytinh: { n: 'Bàn máy tính', g: 'Chỗ chơi', w: 3.1, d: .9, one: 1 },
  buc1: { n: 'Bục bán số 1', g: 'Chỗ chơi', w: 1.8, d: 1.8, one: 1 }, buc2: { n: 'Bục bán số 2', g: 'Chỗ chơi', w: 1.8, d: 1.8, one: 1 }, buc3: { n: 'Bục bán số 3', g: 'Chỗ chơi', w: 1.8, d: 1.8, one: 1 },
  mine1: { n: 'Bục xe bạn 1', g: 'Chỗ chơi', w: 2.4, d: 1.06, one: 1, c: 0x7a3fb0 }, mine2: { n: 'Bục xe bạn 2', g: 'Chỗ chơi', w: 2.4, d: 1.06, one: 1, c: 0x7a3fb0 }, mine3: { n: 'Bục xe bạn 3', g: 'Chỗ chơi', w: 2.4, d: 1.06, one: 1, c: 0x7a3fb0 }, mine4: { n: 'Bục xe bạn 4', g: 'Chỗ chơi', w: 2.4, d: 1.06, one: 1, c: 0x7a3fb0 },
  pallet1: { n: 'Chỗ nhận xe 1', g: 'Chỗ chơi', w: 2.2, d: 1, one: 1 }, pallet2: { n: 'Chỗ nhận xe 2', g: 'Chỗ chơi', w: 2.2, d: 1, one: 1 }, pallet3: { n: 'Chỗ nhận xe 3', g: 'Chỗ chơi', w: 2.2, d: 1, one: 1 }, vachnhan: { n: 'Vạch nhận xe', g: 'Chỗ chơi', w: 4.6, d: 3.7, flat: 1 },
  colan: { n: 'Cô Lan', g: 'Chỗ chơi', w: .6, d: .6, one: 1, flat: 1, walk: 1 },
  dentuyp: { n: 'Đèn tuýp', g: 'Đèn', w: 3, d: .3, y: 5.9, up: 1 }, dentran: { n: 'Đèn chụp', g: 'Đèn', w: .9, d: .9, y: 5.9, up: 1, c: 0x2456d6 }, denroi: { n: 'Đèn rọi', g: 'Đèn', w: .5, d: .5, y: 5.9, up: 1, c: 0x2f3542 }, dentron: { n: 'Đèn tròn', g: 'Đèn', w: 1, d: 1, y: 5.9, up: 1, c: 0xf6efe0 },
  ke: { n: 'Kệ phụ tùng', g: 'Đồ gara', w: 4.5, d: .6 }, tudo: { n: 'Tủ đồ nghề', g: 'Đồ gara', w: 1.15, d: .8, c: 0xd8352a }, banthosua: { n: 'Bàn thợ', g: 'Đồ gara', w: 2.05, d: .85, c: 0x2b7a9b }, lop: { n: 'Chồng lốp', g: 'Đồ gara', w: 1.1, d: 1.1 }, thung: { n: 'Thùng gỗ', g: 'Đồ gara', w: .85, d: .85 }, phuy: { n: 'Thùng phuy', g: 'Đồ gara', w: .7, d: .7, c: 0x2456d6 }, cup: { n: 'Cúp vàng', g: 'Đồ gara', w: .65, d: .65, c: 0x7a3fb0 }, loa: { n: 'Loa', g: 'Đồ gara', w: .6, d: .55, c: 0xe8402c },
  sofa: { n: 'Ghế sofa', g: 'Nội thất', w: 2.8, d: 1.05, c: 0x2b7a9b }, bantra: { n: 'Bàn trà', g: 'Nội thất', w: 1.45, d: .85 }, ghe: { n: 'Ghế xoay', g: 'Nội thất', w: .5, d: .5, c: 0xd8352a }, tivi: { n: 'Tivi', g: 'Nội thất', w: 1.85, d: .5 }, tusach: { n: 'Tủ sách', g: 'Nội thất', w: 2.3, d: .6 }, tuhoso: { n: 'Tủ hồ sơ', g: 'Nội thất', w: 1.5, d: .7, c: 0x2f7fc2 }, maynuoc: { n: 'Máy bán nước', g: 'Nội thất', w: 1, d: .8, c: 0xe8402c }, tulanh: { n: 'Tủ lạnh', g: 'Nội thất', w: .8, d: .7, c: 0x8ccac4 },
  cay: { n: 'Chậu cây', g: 'Cây và thảm', w: .6, d: .6, c: 0xd8673a }, caycau: { n: 'Cây cau', g: 'Cây và thảm', w: .6, d: .6, c: 0xf6efe0 }, xuongrong: { n: 'Xương rồng', g: 'Cây và thảm', w: .5, d: .5, c: 0xf4b52a }, tham: { n: 'Thảm vuông', g: 'Cây và thảm', w: 2.5, d: 2.5, flat: 1, c: 0x2f7fc2 }, thamtron: { n: 'Thảm tròn', g: 'Cây và thảm', w: 3, d: 3, flat: 1, c: 0xe8402c }, thamlon: { n: 'Thảm lớn', g: 'Cây và thảm', w: 7.3, d: 3.9, flat: 1, c: 0xd99a2b }, thamcaro: { n: 'Thảm ca rô', g: 'Cây và thảm', w: 3, d: 3, flat: 1 },
  p_bopho: { n: 'Poster Cubello', g: 'Poster', w: 1.35, d: .1, wall: 1, y: 2.4, c: 0x2aa6b8 }, p_traucon: { n: 'Poster Winzor', g: 'Poster', w: 1.35, d: .1, wall: 1, y: 2.4, c: 0xc98a2b }, p_socl: { n: 'Poster Wavero', g: 'Poster', w: 1.35, d: .1, wall: 1, y: 2.4, c: 0xff6a1f }, p_tiachop: { n: 'Poster Excalibro', g: 'Poster', w: 1.35, d: .1, wall: 1, y: 2.4, c: 0x2456d6 }, p_denui: { n: 'Poster Krossor', g: 'Poster', w: 1.35, d: .1, wall: 1, y: 2.4, c: 0x3b9b7a }, p_rong: { n: 'Poster Fyrax R', g: 'Poster', w: 1.35, d: .1, wall: 1, y: 2.4, c: 0xd8352a },
  p_bosuutap: { n: 'Bộ sưu tập xe', g: 'Poster', w: 3.2, d: .1, wall: 1, y: 2.6, c: 0x163f8c }, p_phodem: { n: 'Giải Phố Đêm', g: 'Poster', w: 1.35, d: .1, wall: 1, y: 2.4, c: 0x7a3fb0 }, poster: { n: 'Đam mê tốc độ', g: 'Poster', w: 1.3, d: .1, wall: 1, y: 2.2, c: 0xd8352a },
  t_bien: { n: 'Hoàng hôn trên biển', g: 'Tranh ảnh', w: 1.95, d: .1, wall: 1, y: 2.4, c: 0x8a5a36 }, t_ruong: { n: 'Ruộng bậc thang', g: 'Tranh ảnh', w: 1.95, d: .1, wall: 1, y: 2.4, c: 0xf6efe0 }, t_phoco: { n: 'Phố cổ đèn lồng', g: 'Tranh ảnh', w: 1.95, d: .1, wall: 1, y: 2.4, c: 0x2f3542 }, t_dem: { n: 'Thành phố về đêm', g: 'Tranh ảnh', w: 1.95, d: .1, wall: 1, y: 2.4, c: 0x2f3542 }, t_deo: { n: 'Đường đèo', g: 'Tranh ảnh', w: 1.95, d: .1, wall: 1, y: 2.4, c: 0x8a5a36 }, t_sen: { n: 'Hoa sen', g: 'Tranh ảnh', w: 1.35, d: .1, wall: 1, y: 2.4, c: 0xf6efe0 }, t_meo: { n: 'Mèo gara', g: 'Tranh ảnh', w: 1.35, d: .1, wall: 1, y: 2.4, c: 0xffd23f }, t_khoi: { n: 'Tranh khối màu', g: 'Tranh ảnh', w: 1.35, d: .1, wall: 1, y: 2.4, c: 0x2f3542 },
  t_dayanh: { n: 'Dây ảnh xe', g: 'Tranh ảnh', w: 3.6, d: .1, wall: 1, y: 3.2, c: 0xffffff }, t_lan: { n: 'Ảnh kỷ niệm', g: 'Tranh ảnh', w: 1.95, d: .1, wall: 1, y: 2.4, c: 0xffd23f },
  bang: { n: 'Bảng chữ', g: 'Treo tường', w: 2, d: .1, wall: 1, y: 3, c: 0xd8352a, txt: 1 }, neon: { n: 'Chữ đèn neon', g: 'Treo tường', w: 2, d: .1, wall: 1, y: 3, c: 0x39c6ff, txt: 1 }, cuacuon: { n: 'Cửa cuốn', g: 'Treo tường', w: 3.6, d: .2, wall: 1, y: 1.4, c: 0xffd23f }, dongho: { n: 'Đồng hồ', g: 'Treo tường', w: .9, d: .1, wall: 1, y: 3, c: 0xd8352a }, lopxe: { n: 'Bánh xe treo', g: 'Treo tường', w: 1.1, d: .3, wall: 1, y: 2.4, c: 0xffd23f }, co: { n: 'Cờ ca rô', g: 'Treo tường', w: 5.9, d: .1, wall: 1, y: 2.3, c: 0x7a3fb0 }, dayco: { n: 'Dây cờ', g: 'Treo tường', w: 4.2, d: .1, wall: 1, y: 4, c: 0xffffff }, cuaso: { n: 'Cửa sổ', g: 'Treo tường', w: 2.3, d: .2, wall: 1, y: 2.35 }, bangkh: { n: 'Bảng kế hoạch', g: 'Treo tường', w: 2.8, d: .2, wall: 1, y: 2.35 },
}
export const DECOR_MAX = 160, WALL = { back: -5.44, left: -8.44, right: 18.44, front: 6.94 }
const B = WALL.back
// Chỗ chơi, đèn và biển có sẵn. Bản lưu cũ chưa có các món này trong danh sách nên được nối thêm vào.
const LAN = { t: 'colan', x: 4.3, z: -2.2, r: 7 }
const FIXED = [LAN,
  { t: 'banxe', x: -4.1, z: 2, r: 0 }, { t: 'maytinh', x: 13.2, z: -4.7, r: 0 }, { t: 'ghe', x: 13.1, z: -3.65, r: 7 }, { t: 'buc1', x: .7, z: -2.5, r: 0 }, { t: 'buc2', x: -1.65, z: -2.2, r: 0 }, { t: 'buc3', x: 3.05, z: -2.2, r: 0 },
  ...[-4.7, -3.4, -2.1, -.8].map((z, i) => ({ t: 'mine' + (i + 1), x: -5.7, z, r: 0 })), ...[2.4, 3.5, 4.6].map((z, i) => ({ t: 'pallet' + (i + 1), x: 5.8, z, r: 0 })), { t: 'vachnhan', x: 6.15, z: 3.5, r: 0 },
  { t: 'cuacuon', x: 8.4, y: 1.4, z: 3.55, r: 6, c: 0x4a4e56 }, { t: 'bang', x: 8.4, y: 3.4, z: 3.55, r: 6, s: .9, c: 0x1c2340, txt: 'KHU NHẬN XE' }, { t: 'bang', x: 8.4, y: 3.5, z: -.1, r: 6, s: .9, c: 0x1f6f78, txt: 'PHÒNG LÀM VIỆC' }, { t: 'bang', x: 8.6, y: 3.5, z: -.1, r: 2, s: .9, txt: 'GARA' },
  { t: 'dentron', x: 11.3, z: -.9, r: 0 }, { t: 'dentron', x: 15.6, z: -.9, r: 0 },
]
// Gara lúc đầu, kiểu xưởng độ có gác lửng. r là hướng, mỗi nấc 45 độ: 0 quay ra trước, 2 quay sang phải, 6 quay sang trái.
const L = WALL.left, Q = WALL.right - 10
export const DECOR_START = [...FIXED,
  { t: 'gaclung', x: 0, z: -4.39, r: 0 }, { t: 'cauthang', x: -7.88, z: -1.12, r: 0 }, ...[-5.2, 0, 5.2].map(x => ({ t: 'dentuyp', x, z: -1.5, r: 0 })), ...[-2.6, 2.6].map(x => ({ t: 'dentuyp', x, z: 1.7, r: 0 })),
  { t: 'tudungcu', x: -2.5, z: -5, r: 0 }, { t: 'maylop', x: -.2, z: -4.95, r: 0 }, { t: 'phuy', x: .85, z: -5, r: 0, c: 0x24272d }, { t: 'phuy', x: 1.58, z: -5, r: 0, c: 0x24272d }, { t: 'banthosua', x: 3.2, z: -4.95, r: 0 }, { t: 'tudo', x: 4.95, z: -4.95, r: 0 }, { t: 'phuy', x: 6, z: -5, r: 0, c: 0xe3b72e }, { t: 'kesat', x: 7.35, z: -5.1, r: 0 },
  { t: 'thung', x: -7.8, z: -2.7, r: 0 }, { t: 'thung', x: -7.85, z: -1.9, r: 1, s: .75 }, { t: 'maynen', x: -7.6, z: 2, r: 1 }, { t: 'binhhoi', x: -8.05, z: 3.1, r: 2 }, { t: 'lop', x: -7.75, z: 4.5, r: 0 }, { t: 'hungdau', x: -1.5, z: 2.6, r: 0 }, { t: 'kich', x: -1.45, z: 1.5, r: 7 }, { t: 'dongco', x: 7.7, z: -3, r: 6 },
  { t: 'bang', x: 0, y: 5.25, z: B, r: 0, s: 1.15, c: 0xc42a22, txt: 'GARA CHÚ BẢY' }, { t: 'h_tuning', x: -3.1, y: 4.8, z: B, r: 0 }, { t: 'h_piston', x: 3.1, y: 5, z: B, r: 0, s: .9 }, { t: 'lamgio', x: 7.6, y: 4.6, z: B, r: 0, s: .8 },
  { t: 'h_voltaro', x: -5.6, y: 2.05, z: B, r: 0 }, { t: 'h_fyrostar', x: -.5, y: 2.35, z: B, r: 0 }, { t: 'h_stellaro', x: 1.9, y: 2.02, z: B, r: 0 }, { t: 'h_mirano', x: 4.4, y: 2.05, z: B, r: 0 }, { t: 'camlua', x: 5.75, y: 2.05, z: B, r: 0 },
  { t: 'h_torvano', x: L, y: 4.35, z: 3.7, r: 2 }, { t: 'lamgio', x: L, y: 4.5, z: 1.5, r: 2 }, { t: 'camlua', x: L, y: 2.05, z: 3.2, r: 2 }, { t: 'binhcc', x: L, y: 1.75, z: 2.3, r: 2 }, { t: 'co', x: L, y: 4.6, z: -1.6, r: 2, s: .7, c: 0x24272d },
  { t: 'h_solaro', x: Q, y: 4.9, z: 2.3, r: 6 }, { t: 'camlua', x: Q, y: 2.1, z: 5.9, r: 6 }, { t: 'binhcc', x: Q, y: 1.2, z: 5.9, r: 6 }, { t: 'h_torvano', x: Q, y: 4.9, z: -3, r: 6, s: .7 },
  { t: 'cuaso', x: 10.3, y: 2.35, z: B, r: 0 }, { t: 'bang', x: 13.2, y: 2.75, z: B, r: 0, s: .85, c: 0xc2487a, txt: 'CHỢ XE ONLINE' }, { t: 'bangkh', x: 16.5, y: 2.35, z: B, r: 0 }, { t: 'tuhoso', x: 10.4, z: -5.1, r: 0 }, { t: 'tusach', x: 18.2, z: -3.1, r: 6 }, { t: 'thamlon', x: 15.9, z: .9, r: 2, s: .5, c: 0xe9694a }, { t: 'sofa', x: 17.75, z: .9, r: 6 }, { t: 'bantra', x: 15.9, z: .9, r: 2 }, { t: 'cay', x: 9.15, z: 2.35, r: 0 }, { t: 'cay', x: 18, z: -1.25, r: 0, s: .8 }, { t: 'cay', x: 15.1, z: -5, r: 0, s: .7 },
]
// Các món bày sẵn của gara kiểu cũ: món, chỗ đặt.
const OLD = new Set('colan,4.3,-2.2|banxe,-4.3,2|maytinh,13.2,-4.7|ghe,13.1,-3.65|buc1,0,-3.1|buc2,-2.35,-2.8|buc3,2.35,-2.8|mine1,-6.5,-4.5|mine2,-6.5,-3.1|mine3,-6.5,-1.7|mine4,-6.5,-0.3|pallet1,5.8,2.4|pallet2,5.8,3.5|pallet3,5.8,4.6|vachnhan,6.15,3.5|cuacuon,8.4,3.55|bang,8.4,3.55|bang,8.4,-0.1|bang,8.6,-0.1|dentran,-4,0|dentran,0,0|dentran,4,0|denroi,0,-2.4|denroi,-2.35,-2.1|denroi,2.35,-2.1|dentron,11.3,-0.9|dentron,15.6,-0.9|ke,0,-5.2|tudo,-3.4,-4.9|lop,7.6,-4.7|thung,6.5,-4.8|thung,-7.7,4.4|thung,-7.6,3.4|thamlon,0,-2.9|tham,7.2,-0.1|bang,0,-5.44|bang,-5.9,-5.44|co,-8.44,-2.4|cuaso,10.3,-5.44|bang,13.2,-5.44|bangkh,16.5,-5.44|tuhoso,10.4,-5.1|tusach,18.2,-3.1|thamlon,15.9,0.9|sofa,17.75,0.9|bantra,15.9,0.9|cay,9.15,2.35|cay,18,-1.25|cay,15.1,-5'.split('|'))
const size = o => { const D = DECOR[o.t], k = o.s ?? 1, t = o.r % 4 == 2; return [(t ? D.d : D.w) * k, (t ? D.w : D.d) * k] }
const touch = (a, b) => { const [w, d] = size(a), [e, f] = size(b); return Math.abs(a.x - b.x) < (w + e) / 2 - .05 && Math.abs(a.z - b.z) < (d + f) / 2 - .05 }
// Bản lưu từ trước khi gara đổi kiểu: bày theo kiểu mới, giữ các món người chơi tự thêm nếu chỗ đó còn trống.
function renew(old) {
  const own = old.filter(o => !DECOR[o.t].one && !OLD.has(`${o.t},${o.x},${o.z}`)).map(o => DECOR[o.t].wall && o.r == 0 && o.x < 8.5 && Math.abs((o.y ?? DECOR[o.t].y) - 3) < 1.5 ? { ...o, y: (o.y ?? DECOR[o.t].y) < 3 && Math.abs(o.x + 2.5) > 2 ? 1.9 : 4.7 } : o), floor = o => !DECOR[o.t].wall && !DECOR[o.t].up && !DECOR[o.t].flat
  const wall = (a, b) => DECOR[a.t].wall && DECOR[b.t].wall && a.r == b.r && Math.hypot(a.x - b.x, a.z - b.z) < (DECOR[a.t].w * (a.s ?? 1) + DECOR[b.t].w * (b.s ?? 1)) / 2 && Math.abs((a.y ?? DECOR[a.t].y) - (b.y ?? DECOR[b.t].y)) < 1, must = DECOR_START.filter(o => DECOR[o.t].one || o.t == 'cauthang')
  const keep = own.filter(o => !floor(o) || !must.some(m => floor(m) && touch(o, m))); return [...DECOR_START.filter(o => must.includes(o) || !keep.some(q => floor(o) && floor(q) && touch(o, q) || wall(o, q))), ...keep].slice(0, DECOR_MAX)
}
export const decorOf = s => !s.decor ? DECOR_START : s.decorV > 3 ? s.decor : renew(s.decor)
const num = (v, a, b) => { need(Number.isFinite(v), 'Vị trí không hợp lệ'); return Math.round(Math.max(a, Math.min(b, v)) * 100) / 100 }
const cleanDecor = o => {
  const D = o && typeof o.t == 'string' && Object.hasOwn(DECOR, o.t) ? DECOR[o.t] : fail('Không có món này'); need(Number.isInteger(o.r) && o.r >= 0 && o.r < 8, 'Hướng không hợp lệ')
  const q = { t: o.t, x: num(o.x, WALL.left, WALL.right), z: num(o.z, B, WALL.front), r: o.r, s: num(o.s ?? 1, .5, 2) }; if (D.wall) q.y = num(o.y ?? D.y, .3, 5.6)
  if (D.c != null && Number.isInteger(o.c) && o.c >= 0 && o.c <= 0xffffff) q.c = o.c; if (D.walk && o.st) q.st = 1; if (D.txt) q.txt = String(o.txt ?? '').replace(/\s+/g, ' ').trim().slice(0, 24); return q
}
const JUNK = ['Vỏ lon bẹp', 'Chiếc giày rách', 'Cục sắt gỉ nát', 'Cái nồi thủng']
const SMALL = ['Nắm đinh ốc', 'Sợi xích cũ', 'Lò xo']

// ---------- phép tính không đổi trạng thái ----------
export const partPoints = p => { const d = PARTS[p.type], t = d.sized && p.type == 'engine' ? d.pts[p.size] : d.pts; return (t[p.lvl - 1] + (p.rare ? 3 : 0)) * p.cond / 100 }
export const partPrice = p => PARTS[p.type].price[p.lvl - 1]
export const partName = p => `${PARTS[p.type].name}${PARTS[p.type].sized ? ' ' + SIZE[p.size] : ''} cấp ${p.lvl}${p.rare ? ' Hiếm' : ''}`
export const sellPrice = p => Math.round(partPrice(p) * .5 * p.cond / 100)
export const tinPrice = p => Math.round(partPrice(p) * .8 * p.cond / 100)
export const repairMax = p => p.old ? OLD_REPAIR_MAX : 100
export const repairCost = (p, to = repairMax(p)) => Math.round(partPrice(p) * .04 * (to - p.cond) / 10)
export const bagUsed = bag => bag.reduce((n, p) => n + PARTS[p.type].bag, 0)
export function stats(bike) {
  const v = [...BIKES[bike.id].base]
  for (const k of SLOTS) { const p = bike.slots[k]; if (p) v[STATS.indexOf(PARTS[k].stat)] += partPoints(p) }
  return { speed: v[0], accel: v[1], grip: v[2], brake: v[3], total: v[0] + v[1] + v[2] + v[3] }
}
export const score = bike => Math.round(stats(bike).total)
// Xe trong chế độ lái thử: đủ năm món cùng một cấp, mới nguyên.
export const demoBike = (id, lvl = 1) => ({ id, slots: Object.fromEntries(SLOTS.map(k => [k, { type: k, lvl, cond: 100, size: BIKES[id].frame }])) })
export const ready = bike => !!(bike?.slots.engine && bike.slots.clutch)
export const currentBike = s => s.bikes.find(b => b.id == s.current)
export function fit(bike, p) {
  const frame = BIKES[bike.id].frame
  if (p.type == 'engine') {
    if (p.size < frame) return { ok: false, reason: `Động cơ ${SIZE[p.size]} quá nhỏ cho khung ${SIZE[frame]}` }
    if (p.size > frame + 1) return { ok: false, reason: 'Khung xe quá nhỏ cho động cơ này' }
    if (p.size > frame && !bike.kit) return { ok: false, needKit: true, reason: `Khung xe quá nhỏ, cần bộ gá ${KIT_PRICE} xu` }
    if (bike.slots.clutch && bike.slots.clutch.size != p.size) return { ok: true, detach: true, reason: `Bộ nồi ${SIZE[bike.slots.clutch.size]} không hợp, sẽ tháo về kho. Cần lắp bộ nồi ${SIZE[p.size]} thì xe mới chạy` }
  }
  if (p.type == 'clutch') {
    if (!bike.slots.engine) return { ok: false, reason: 'Phải lắp động cơ trước' }
    if (bike.slots.engine.size != p.size) return { ok: false, reason: `Bộ nồi ${SIZE[p.size]} không khớp động cơ ${SIZE[bike.slots.engine.size]} đang lắp` }
  }
  return { ok: true }
}
export function preview(bike, p) {
  const b = { ...bike, slots: { ...bike.slots } }
  if (fit(bike, p).detach) b.slots.clutch = null
  b.slots[p.type] = p
  return score(b)
}
export const brakeQuestDone = s => { const b = s.bikes.find(b => b.id == s.origin)?.slots.brake; return !!b && !b.old && partPoints(b) > 4 }
const sameWant = (w, p) => p.type == w.type && p.lvl == w.lvl && (w.size == null || p.size == w.size)
export const tinMatches = (s, p) => !!s.tin.want && sameWant(s.tin.want, p) && p.cond >= 70
// Máy tính bán xe mới: đủ mọi mẫu chưa có, món nào cũng 100%. Đặt xong thì xe tới khu nhận xe ở gara sau chuyến tìm đồ hoặc giải đua kế tiếp.
// Khu trưng bày bán xe cũ ngẫu nhiên: mua là dùng được ngay. Ba bục xếp theo giá, bục 1 đắt nhất, bục 3 rẻ nhất.
export const ordered = (s, id) => !!s.orders?.includes(id)
export const arrived = (s, id) => !!s.dock?.includes(id) // đã giao tới khu nhận xe, chờ người chơi ra nhận
export const newBikes = s => s.origin ? Object.keys(BIKES).filter(id => !s.bikes.some(b => b.id == id)).sort((a, b) => BIKES[a].price - BIKES[b].price) : []
// Nơi trưng bày xe của bạn: mỗi bục giữ id một xe hoặc null. Xe đang dùng nằm ở cầu nâng, xe không bày thì cất trong kho xe.
export const SHELF = 4
export const shelf = s => s.show ?? Array.from({ length: SHELF }, (_, i) => s.bikes.filter(b => b.id != s.current)[i]?.id ?? null)
export const forSale = s => s.sale ?? []
export const has150 = s => s.bikes.some(b => BIKES[b.id].cc >= 150 && BIKES[b.id].cc <= 200)
export const raceRivals = (s, id) => id == 'free' ? RACES.free.rivals.map(d => score(currentBike(s)) + d) : RACES[id].rivals
export const raceBlock = (s, id) => {
  const b = currentBike(s)
  if (!b) return 'Chưa có xe'
  if (!ready(b)) return 'Xe thiếu động cơ hoặc bộ nồi, chưa chạy được'
  if (id == 'c150') return BIKES[b.id].cc >= 150 && BIKES[b.id].cc <= 200 ? '' : 'Giải này chỉ cho xe 150 đến 200 cc. Mua một chiếc ở gara rồi quay lại đây'
  if (id == 'free') return ''
  if (s.current != s.origin) return `Giải này chạy bằng xe gốc ${BIKES[s.origin].name}`
  if (id == 'small' && !s.ticket) return 'Cần vé của bác Tư'
  return ''
}
// Việc nên làm tiếp theo, để giao diện chỉ đường.
export function objective(s) {
  const q = s.quests.brake
  if (!s.trial) return { to: 'tu', text: 'Đi gặp bác Tư để chạy thử xe' }
  if (q == 'new') return { to: 'tu', text: 'Nói chuyện với bác Tư' }
  if (q == 'active') {
    if (brakeQuestDone(s)) return { to: 'tu', text: 'Báo cho bác Tư: phanh đã thay xong' }
    if (s.store.some(p => p.type == 'brake' && !p.old && partPoints(p) > 4)) return { to: 'garage', text: 'Về gara, tới cầu nâng và lắp phanh mới' }
    return { to: 'yard', text: 'Vào Bãi Phế Liệu tìm bộ phanh tốt hơn' }
  }
  if (s.dock?.length) return { to: 'garage', text: `${BIKES[s.dock[0]].name} đã giao tới, về khu nhận xe ở gara để nhận` }
  if (s.rare) return { to: 'garage', text: 'Về gara nhận linh kiện Hiếm' }
  if (!s.races.small.runs) return { to: 'race', text: 'Có vé rồi, tới cổng Phố Đêm để dự giải nhỏ' }
  if (s.races.small.best != 1) return { to: score(s.bikes.find(b => b.id == s.origin)) >= 165 ? 'race' : 'yard', text: 'Độ xe gốc lên khoảng 170 điểm rồi về nhất giải Phố Đêm' }
  if (!has150(s) && s.orders?.length) return { to: 'yard', text: 'Xe mới đang được giao. Tìm đồ một chuyến hoặc đua một giải là xe về' }
  if (!has150(s)) return { to: s.xu >= BIKES.tiachop.price ? 'garage' : 'yard', text: 'Dành dụm mua một chiếc 150 cc ở gara, như Excalibro mới giá 1.000 xu' }
  if (s.races.c150.best != 1) return { to: 'race', text: 'Lái xe 150 cc thắng giải hạng 150 đến 200 cc' }
  return { to: 'yard', text: 'Bạn đã chơi hết bản thử. Cứ thoải mái độ xe và đua tiếp' }
}

// ---------- ngẫu nhiên có hạt giống, nằm trong trạng thái để kiểm tra lại được ----------
const rnd = s => { s.seed = (s.seed + 0x6D2B79F5) | 0; let t = Math.imul(s.seed ^ s.seed >>> 15, 1 | s.seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
const int = (s, a, b) => a + Math.floor(rnd(s) * (b - a + 1))
const pick = (s, a) => a[Math.floor(rnd(s) * a.length)]
const part = (s, type, lvl, cond, size = 0, rare = 0) => ({ uid: ++s.uid, type, lvl, cond, ...(PARTS[type].sized ? { size } : {}), ...(rare ? { rare } : {}) })
const LOOT = [['tire', 0, 22], ['brake', 0, 22], ['susp', 0, 22], ['clutch', 0, 12], ['engine', 0, 10], ['clutch', 1, 6], ['engine', 1, 6]]
const loot = s => { let r = rnd(s) * 100; const [t, z] = LOOT.find(l => (r -= l[2]) < 0) ?? LOOT[0]; return part(s, t, rnd(s) < .7 ? 1 : 2, int(s, 30, 80), z) }
const restock = s => { s.shop = Array.from({ length: 4 }, () => { const [t, z] = pick(s, LOOT); return part(s, t, rnd(s) < .7 ? 1 : 2, 100, z) }) }
const newOrder = s => { const type = pick(s, ['brake', 'tire', 'susp', 'clutch', 'engine']); s.tin = { st: 'new', want: { type, lvl: rnd(s) < .7 ? 1 : 2, ...(PARTS[type].sized ? { size: 0 } : {}) } } }

export const emptyState = () => ({ v: 1, started: false })
const LOOK = { hair: ['nhon', 'ngan', 'vuot', 'duoi', 'bob'], outfit: ['mu', 'thun', 'tho', 'khoac', 'giap'], helmet: ['nua', 'baphan', 'kin'], dang: ['nam', 'nu'] }
const cleanLook = l => {
  const o = { v: 2 } // 2 là nhân vật kiểu anime, bản lưu cũ chưa có số này
  for (const k in LOOK) o[k] = LOOK[k].includes(l?.[k]) ? l[k] : LOOK[k][0]
  for (const k of ['hairC', 'skin', 'top']) o[k] = Number.isInteger(l?.[k]) && l[k] >= 0 && l[k] <= 0xffffff ? l[k] : 0x2b7a9b
  return o
}
const take = (s, uid) => { const i = s.store.findIndex(p => p.uid == uid); need(i >= 0, 'Không thấy món này trong kho'); return s.store.splice(i, 1)[0] }
const bikeOf = (s, id) => s.bikes.find(b => b.id == id) ?? fail('Bạn chưa có xe này')
const pay = (s, n) => { need(s.xu >= n, `Thiếu ${n - s.xu} xu`); s.xu -= n }
const trip = s => s.trip ?? fail('Bạn không ở trong bãi')
const anyPart = (s, uid) => s.store.find(p => p.uid == uid) ?? s.bikes.flatMap(b => Object.values(b.slots)).find(p => p?.uid == uid) ?? fail('Không thấy món này')
const tick = (s, a) => { if (Number.isFinite(a.left)) s.trip.left = Math.max(0, Math.min(s.trip.left, a.left)) }

const ACTIONS = {
  newGame(s, a) {
    const name = String(a.name ?? '').trim().slice(0, 16) || 'Bạn'
    for (const k of Object.keys(s)) delete s[k]
    Object.assign(s, { v: 1, started: true, name, look: cleanLook(a.look), seed: a.seed | 0, uid: 0, xu: 200, origin: null, current: null, bikes: [], store: [], small: 0, good: 0, rod: 1,
      trips: 0, trip: null, trial: false, ticket: false, rare: 0, racing: null, gaveBrake: false, quests: { brake: 'new', lan: 'new' },
      races: { small: { runs: 0, best: 0, paid: [] }, c150: { runs: 0, best: 0, paid: [] } } })
    restock(s); newOrder(s)
  },
  chooseBike(s, a) {
    need(!s.origin, 'Bạn đã chọn xe gốc rồi'); need(STARTERS.includes(a.id), 'Xe này không nằm trong ba xe được tặng')
    const slots = {}; for (const k of SLOTS) slots[k] = { ...part(s, k, 1, 40), old: 1 }
    s.bikes.push({ id: a.id, slots, kit: false }); s.origin = s.current = a.id; s.show = Array(SHELF).fill(null); stockSale(s, 'tiachop')
  },
  decor(s, a) { if (s.decor && !(s.decorV > 3)) s.decorCu = s.decor; if (a.list == null) { delete s.decor; delete s.decorV; return } const one = new Set(); need(Array.isArray(a.list) && a.list.length <= DECOR_MAX, `Gara để được tối đa ${DECOR_MAX} món`); s.decor = a.list.map(cleanDecor); for (const o of s.decor) if (DECOR[o.t].one) { need(!one.has(o.t), `${DECOR[o.t].n} chỉ có một cái`); one.add(o.t) } s.decorV = 4 },
  setLook(s, a) { s.look = cleanLook(a.look) },
  setBike(s, a) {
    bikeOf(s, a.id); if (a.id == s.current) return; const was = s.current, i = s.show.indexOf(a.id); s.current = a.id
    if (i >= 0) s.show[i] = was; else toShelf(s, was)
  },
  showBike(s, a) {
    need(Number.isInteger(a.slot) && a.slot >= 0 && a.slot < SHELF, 'Không có bục này'); if (a.id == null) { s.show[a.slot] = null; return }
    bikeOf(s, a.id); need(a.id != s.current, 'Xe đang dùng nằm ở cầu nâng'); const i = s.show.indexOf(a.id); if (i >= 0) s.show[i] = s.show[a.slot]; s.show[a.slot] = a.id
  },
  acceptQuest(s, a) { need(a.id in s.quests && s.quests[a.id] == 'new', 'Nhiệm vụ này đã nhận'); if (a.id == 'brake') need(s.trial, 'Chạy thử trước đã'); s.quests[a.id] = 'active' },
  claimQuest(s, a, ev) {
    if (a.id == 'brake') { need(s.quests.brake == 'active' && brakeQuestDone(s), 'Xe gốc chưa lắp phanh tốt hơn'); s.quests.brake = 'done'; s.ticket = true; ev.push({ t: 'ticket' }) }
    else if (a.id == 'lan') { need(s.quests.lan == 'ready', 'Chưa đủ 3 món trong một chuyến'); s.quests.lan = 'done'; s.xu += 50; ev.push({ t: 'xu', n: 50 }) }
    else fail('Không có nhiệm vụ này')
  },
  acceptTin(s) { need(s.tin.st == 'new', 'Đơn này đã nhận'); s.tin.st = 'active' },
  dropTin(s) { newOrder(s) },
  deliverTin(s, a, ev) {
    need(s.tin.st == 'active', 'Chưa nhận đơn của Tín')
    const p = s.store.find(p => p.uid == a.uid) ?? fail('Không thấy món này trong kho')
    need(tinMatches(s, p), 'Tín cần đúng món và tình trạng từ 70%')
    const n = tinPrice(take(s, a.uid)); s.xu += n; s.tin.st = 'done'; ev.push({ t: 'xu', n })
  },

  install(s, a) {
    const b = bikeOf(s, a.bike), p = s.store.find(p => p.uid == a.uid) ?? fail('Không thấy món này trong kho'), f = fit(b, p)
    need(f.ok, f.reason); take(s, a.uid)
    if (f.detach) { s.store.push(b.slots.clutch); b.slots.clutch = null }
    if (b.slots[p.type]) s.store.push(b.slots[p.type])
    b.slots[p.type] = p
  },
  remove(s, a) { const b = bikeOf(s, a.bike); need(SLOTS.includes(a.slot) && b.slots[a.slot], 'Chỗ này đang trống'); s.store.push(b.slots[a.slot]); b.slots[a.slot] = null },
  buyKit(s, a) { const b = bikeOf(s, a.bike); need(!b.kit, 'Xe này đã có bộ gá'); pay(s, KIT_PRICE); b.kit = true },
  repair(s, a) { const p = anyPart(s, a.uid), max = repairMax(p), to = a.full ? max : Math.min(max, p.cond + 10); need(p.cond < max, p.old ? `Đồ cũ chỉ sửa được tới ${max}%` : 'Món này còn mới nguyên'); pay(s, repairCost(p, to)); p.cond = to },

  sell(s, a, ev) { const n = sellPrice(take(s, a.uid)); s.xu += n; ev.push({ t: 'xu', n }) },
  buy(s, a) { const i = s.shop.findIndex(p => p.uid == a.uid); need(i >= 0, 'Món này đã bán'); pay(s, partPrice(s.shop[i])); s.store.push(s.shop.splice(i, 1)[0]) },
  sellSmall(s, a, ev) { const n = s.small * 10 + s.good * 50; need(n, 'Chưa có đồ nhỏ nào'); s.small = s.good = 0; s.xu += n; ev.push({ t: 'xu', n }) },
  swapSmall(s, a) { need(['brake', 'susp'].includes(a.part), 'Chỉ đổi được phanh hoặc giảm xóc'); need(s.small >= 10, 'Cần 10 món đồ nhỏ'); s.small -= 10; s.store.push(part(s, a.part, 1, 100)) },
  buyRod(s) { const r = RODS[s.rod + 1]; need(r, 'Cần câu đã tốt nhất trong bản này'); pay(s, r.price); s.rod++ },
  buyBike(s, a) {
    const x = forSale(s).find(x => x.id == a.id) ?? fail('Xe này không có ở khu trưng bày'); pay(s, x.price); s.sale = s.sale.filter(y => y != x)
    s.bikes.push({ id: x.id, kit: false, paint: x.paint, slots: x.slots }); toShelf(s, x.id)
  },
  takeBike(s, a) { need(arrived(s, a.id), 'Xe này chưa được giao tới'); s.dock = s.dock.filter(id => id != a.id); addBike(s, a.id) },
  orderBike(s, a) {
    need(newBikes(s).includes(a.id), 'Không đặt được xe này'); need(!ordered(s, a.id), 'Xe này đặt rồi, đang giao'); need(!arrived(s, a.id), 'Xe này đã tới khu nhận xe'); pay(s, BIKES[a.id].price); (s.orders ??= []).push(a.id); s.sale = forSale(s).filter(x => x.id != a.id)
  },

  tripStart(s) {
    need(s.origin, 'Chọn xe trước đã'); need(!s.trip, 'Bạn đang ở trong bãi rồi')
    const at = Array.from({ length: CANDIDATES }, (_, i) => i); for (let i = at.length - 1; i > 0; i--) { const j = int(s, 0, i);[at[i], at[j]] = [at[j], at[i]] }
    s.trip = { left: TRIP_SECONDS, bag: [], small: 0, good: 0, found: 0, fish: null, spots: at.slice(0, SPOTS).map(at => ({ at, open: false, item: loot(s) })) }
  },
  tripSearch(s, a) {
    const t = trip(s), x = t.spots.find(x => x.at == a.at) ?? fail('Chỗ này không có gì'); tick(s, a); need(!x.open, 'Chỗ này lục rồi'); x.open = true; t.found++
    // Chuyến đầu chắc chắn có phanh cấp 1, tình trạng 80%, chậm nhất là ở chỗ lục thứ ba.
    if (!s.gaveBrake && (t.found >= 3 || rnd(s) < .35)) { x.item = part(s, 'brake', 1, 80); s.gaveBrake = true }
  },
  tripTake(s, a) {
    const t = trip(s), x = t.spots.find(x => x.at == a.at && x.open && x.item) ?? fail('Không có gì để lấy'); tick(s, a)
    need(bagUsed(t.bag) + PARTS[x.item.type].bag <= BAG, 'Balo hết chỗ, bỏ bớt món khác ra'); t.bag.push(x.item); x.item = null
  },
  bagDrop(s, a) { const t = trip(s), i = t.bag.findIndex(p => p.uid == a.uid); need(i >= 0, 'Không có món này trong balo'); t.bag.splice(i, 1) },
  fishCast(s, a, ev) {
    const t = trip(s), r = RODS[s.rod]; tick(s, a)
    // Thả sâu bớt 5% rác, thả nông thêm 5% rác: trung bình vẫn đúng bảng trong kịch bản.
    const junk = r.junk + (a.deep ? -5 : 5), x = rnd(s) * 100; let f
    if (x < junk) f = { kind: 'junk', name: pick(s, JUNK), heavy: 0 }
    else if (x >= 100 - r.good) f = r.parts ? { kind: 'part', good: true, item: fishPart(s, r, 2, 70, 90) } : { kind: 'good', name: 'Hộp ốc còn mới', heavy: 0 }
    else f = r.parts && rnd(s) < .5 ? { kind: 'part', item: fishPart(s, r, 1, 30, 80) } : { kind: 'small', name: pick(s, SMALL), heavy: 0 }
    if (f.item) f.heavy = f.item.type == 'engine' ? 2 : f.item.type == 'clutch' ? 1.5 : 1
    t.fish = f; ev.push({ t: 'bite', heavy: f.heavy })
  },
  fishLand(s, a, ev) {
    const t = trip(s), f = t.fish ?? fail('Chưa có gì cắn nam châm'); tick(s, a); t.fish = null
    if (!a.ok) return void ev.push({ t: 'lost' })
    if (f.kind == 'small') t.small++; if (f.kind == 'good') t.good++
    if (f.kind == 'part') {
      if (bagUsed(t.bag) + PARTS[f.item.type].bag > BAG) { t.spots.push({ at: 100 + t.spots.length, open: true, item: f.item }); ev.push({ t: 'full', at: 99 + t.spots.length, item: f.item }) }
      else { t.bag.push(f.item); ev.push({ t: 'fish', item: f.item, good: f.good }) }
    } else ev.push({ t: 'fish', name: f.name, kind: f.kind })
  },
  tripEnd(s, a, ev) {
    const t = trip(s), kept = a.timeout ? t.bag.filter(p => p.uid == a.keep).slice(0, 1) : t.bag
    if (a.timeout && t.bag.length) need(kept.length, 'Chọn một món để giữ lại')
    s.store.push(...kept); s.small += t.small; s.good += t.good; s.trip = null; s.trips++
    const q = s.quests; if (q.lan == 'active' && kept.length >= 3) { q.lan = 'ready'; ev.push({ t: 'quest', id: 'lan' }) } else if (q.lan == 'done') q.lan = 'new'
    if (s.tin.st != 'active') newOrder(s)
    restock(s); deliver(s, ev); const sale = s.trips % SALE_EVERY == 0; if (sale) stockSale(s); ev.push({ t: 'trip', n: kept.length, sale })
  },

  raceStart(s, a) { need(RACES[a.id], 'Không có giải này'); const r = raceBlock(s, a.id); need(!r, r); need(a.id != 'trial' || !s.trial, 'Đã chạy thử rồi'); s.racing = a.id },
  raceQuit(s) { s.racing = null },
  raceFinish(s, a, ev) {
    const id = s.racing ?? fail('Chưa vào giải nào'), rank = a.rank | 0; need(rank >= 1 && rank <= 4, 'Hạng không hợp lệ'); s.racing = null
    if (id == 'trial') { s.trial = true; return }
    const r = s.races[id] ??= { runs: 0, best: 0, paid: [] }, R = RACES[id]; let n = 0
    R.prize?.forEach((x, i) => { if (x && rank <= i + 1 && !r.paid.includes(i)) { n += x; r.paid.push(i) } })
    const first = rank == 1 && r.best != 1
    r.runs++; r.best = r.best ? Math.min(r.best, rank) : rank
    const again = !n; if (again) n = 20
    s.xu += n; ev.push({ t: 'prize', n, again }); deliver(s, ev)
    if (rank == 1 && id != 'free' && (first ? id == 'small' : rnd(s) < .1)) { s.rare++; ev.push({ t: 'rare' }) }
  },
  pickRare(s, a) { need(s.rare > 0, 'Chưa có linh kiện thưởng'); need(Object.hasOwn(PARTS, a.part ?? ''), 'Chọn một chỗ lắp'); s.rare--; s.store.push(part(s, a.part, 3, 100, 1, 1)) },
}
function addBike(s, id) { s.bikes.push({ id, kit: false, slots: Object.fromEntries(SLOTS.map(k => [k, part(s, k, 1, 100, BIKES[id].frame)])) }); s.sale = forSale(s).filter(x => x.id != id); toShelf(s, id) }
function toShelf(s, id) { const i = s.show.indexOf(null); if (i >= 0 && !s.show.includes(id)) s.show[i] = id }
const PAINT = [0xd8352a, 0xf4b52a, 0x3b9b7a, 0x2b7a9b, 0x7a5bb5, 0x3a3d48, 0xe77aa0]
function stockSale(s, sure) {
  const ids = newBikes(s).filter(id => !ordered(s, id) && !arrived(s, id)); for (let i = ids.length - 1; i > 0; i--) { const j = int(s, 0, i);[ids[i], ids[j]] = [ids[j], ids[i]] }
  if (ids.includes(sure)) ids.unshift(...ids.splice(ids.indexOf(sure), 1))
  s.sale = ids.slice(0, 3).map(id => {
    const slots = {}; for (const k of SLOTS) slots[k] = PARTS[k].sized || rnd(s) < .65 ? part(s, k, rnd(s) < .7 ? 1 : 2, int(s, 30, 80), BIKES[id].frame) : null
    const worth = Object.values(slots).reduce((n, p) => n + (p ? partPrice(p) * p.cond / 100 : 0), 0)
    return { id, paint: pick(s, PAINT), slots, price: Math.round(Math.min(BIKES[id].price * .8, BIKES[id].price * .45 + worth * .5) / 10) * 10 }
  }).sort((a, b) => b.price - a.price).map((x, i) => ({ ...x, rank: i + 1 }))
}
function deliver(s, ev) { for (const id of s.orders ?? []) { (s.dock ??= []).push(id); ev.push({ t: 'deliver', id }) } s.orders = [] }
function fishPart(s, r, lvl, a, b) { const type = pick(s, r.parts); return part(s, type, lvl, int(s, a, b), int(s, 0, 1)) }

export function apply(state, action) {
  const f = Object.hasOwn(ACTIONS, action?.type ?? '') ? ACTIONS[action.type] : fail('Lệnh không hợp lệ')
  const s = structuredClone(state), events = []
  need(s.started || action.type == 'newGame', 'Chưa bắt đầu trò chơi')
  if (s.origin && !s.show) s.show = shelf(s)
  if (s.origin && !s.sale) stockSale(s, 'tiachop') // bản lưu từ trước khi có khu trưng bày
  f(s, action, events)
  return { state: s, events }
}
// Thứ giao diện được thấy: giấu món chưa lục và món đang cắn nam châm.
export function view(state) {
  if (!state.trip) return state
  const { spots, fish, ...t } = state.trip
  return { ...state, trip: { ...t, fish: fish && { heavy: fish.heavy }, spots: spots.map(x => x.open ? x : { at: x.at, open: false }) } }
}
