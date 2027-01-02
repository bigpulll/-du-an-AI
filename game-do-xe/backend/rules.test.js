import test from 'node:test'
import assert from 'node:assert/strict'
import { apply, view, emptyState, stats, score, fit, objective, raceBlock, BIKES, SLOTS, STARTERS, bagUsed, BAG, OLD_REPAIR_MAX, ready, brakeQuestDone, RODS, repairCost, sellPrice, tinPrice, RuleError, newBikes, forSale, raceRivals, decorOf, DECOR, DECOR_START, demoBike } from './rules.js'

const run = (s, ...list) => list.reduce((s, a) => apply(s, a).state, s)
const start = (id = 'bopho', seed = 7) => run(emptyState(), { type: 'newGame', name: 'Thử', seed }, { type: 'chooseBike', id })
const P = (o) => ({ uid: 900 + Math.floor(Math.random() * 1e6), lvl: 1, cond: 100, ...o })

test('ba xe khởi đầu đều 146 điểm, thay phanh cấp 1 tình trạng 80% lên 150', () => {
  for (const id of STARTERS) {
    let s = start(id); assert.equal(score(s.bikes[0]), 146); assert.equal(s.xu, 200)
    const p = P({ type: 'brake', cond: 80 }); s.store.push(p)
    s = run(s, { type: 'install', bike: id, uid: p.uid }); assert.equal(score(s.bikes[0]), 150); assert.equal(s.store.length, 1)
  }
})
test('ví dụ giá trong kịch bản: phanh cấp 2 tình trạng 50%', () => {
  const p = P({ type: 'brake', lvl: 2, cond: 50 })
  assert.equal(sellPrice(p), 75); assert.equal(repairCost(p), 60); assert.equal(tinPrice({ ...p, cond: 100 }), 240)
})
test('quy tắc lắp động cơ, bộ gá, bộ nồi', () => {
  let s = start(); s.xu = 400
  const e1 = P({ type: 'engine', size: 1 }), e2 = P({ type: 'engine', size: 2 }), c1 = P({ type: 'clutch', size: 1 }); s.store.push(e1, e2, c1)
  assert.match(fit(s.bikes[0], e2).reason, /Khung xe quá nhỏ/); assert.ok(fit(s.bikes[0], e1).needKit)
  assert.throws(() => run(s, { type: 'install', bike: 'bopho', uid: e1.uid }), RuleError)
  assert.throws(() => run(s, { type: 'install', bike: 'bopho', uid: c1.uid }), /không khớp/)
  s = run(s, { type: 'buyKit', bike: 'bopho' }, { type: 'install', bike: 'bopho', uid: e1.uid })
  assert.equal(s.xu, 0); assert.equal(s.bikes[0].slots.clutch, null)
  assert.match(raceBlock(s, 'trial'), /thiếu/)
  s = run(s, { type: 'install', bike: 'bopho', uid: c1.uid }); assert.equal(raceBlock(s, 'trial'), '')
  assert.match(fit({ id: 'tiachop', slots: {} }, P({ type: 'engine', size: 0 })).reason, /quá nhỏ/)
})
test('15 phút đầu: chạy thử, tìm phanh, nhận vé, vào giải', () => {
  for (let seed = 1; seed < 60; seed++) {
    let s = start('traucon', seed)
    assert.match(raceBlock(s, 'small'), /vé/)
    s = run(s, { type: 'raceStart', id: 'trial' }, { type: 'raceFinish', rank: 4 }, { type: 'acceptQuest', id: 'brake' }, { type: 'tripStart' })
    assert.equal(s.trip.spots.length, 10); assert.equal(new Set(s.trip.spots.map(x => x.at)).size, 10)
    assert.ok(view(s).trip.spots.every(x => !x.item), 'không lộ món chưa lục')
    let got
    for (const x of s.trip.spots.slice(0, 3)) { s = run(s, { type: 'tripSearch', at: x.at }); const it = s.trip.spots.find(y => y.at == x.at).item; if (!got && it.type == 'brake' && it.cond == 80 && it.lvl == 1) { got = it; s = run(s, { type: 'tripTake', at: x.at }) } }
    assert.ok(got); s = run(s, { type: 'tripEnd' }); assert.equal(objective(s).to, 'garage')
    s = run(s, { type: 'install', bike: 'traucon', uid: got.uid }, { type: 'claimQuest', id: 'brake' }); assert.equal(raceBlock(s, 'small'), '')
    s = run(s, { type: 'raceStart', id: 'small' }, { type: 'raceFinish', rank: 3 }); assert.equal(s.xu, 300)
    s = run(s, { type: 'raceStart', id: 'small' }, { type: 'raceFinish', rank: 1 }); assert.equal(s.xu, 900); assert.equal(s.rare, 1)
    s = run(s, { type: 'pickRare', part: 'brake' }); const r = s.store.at(-1)
    s = run(s, { type: 'install', bike: 'traucon', uid: r.uid }); assert.equal(stats(s.bikes[0]).brake, 35 + 23)
  }
})
test('balo không vượt 6 ô, hết giờ chỉ giữ một món', () => {
  let s = run(start(), { type: 'tripStart' })
  for (const x of s.trip.spots) { s = run(s, { type: 'tripSearch', at: x.at }); try { s = run(s, { type: 'tripTake', at: x.at }) } catch (e) { assert.match(e.message, /Balo/) } }
  assert.ok(bagUsed(s.trip.bag) <= BAG && s.trip.bag.length)
  assert.throws(() => run(s, { type: 'tripEnd', timeout: true }), /Chọn một món/)
  const keep = s.trip.bag[0].uid; s = run(s, { type: 'tripEnd', timeout: true, keep }); assert.deepEqual(s.store.map(p => p.uid), [keep])
})
test('tỷ lệ câu đúng bảng', () => {
  for (const rod of [1, 2, 3]) {
    let s = run(start(), { type: 'tripStart' }); s.rod = rod; const n = { junk: 0, small: 0, good: 0, normal: 0, goodPart: 0 }, N = 8000
    for (let i = 0; i < N; i++) { s.trip.bag = []; s = apply(s, { type: 'fishCast', deep: i % 2 }).state; const f = s.trip.fish; n[f.kind == 'part' ? f.good ? 'goodPart' : 'normal' : f.kind]++
      if (f.item) assert.ok(f.good ? f.item.lvl == 2 && f.item.cond >= 70 : f.item.lvl == 1) ; s.trip.fish = null }
    assert.ok(Math.abs(n.junk / N * 100 - RODS[rod].junk) < 2.5); assert.ok(Math.abs((n.good + n.goodPart) / N * 100 - RODS[rod].good) < 2)
    if (rod == 1) assert.equal(n.normal, 0)
  }
})
test('khu trưng bày: ba xe cũ ngẫu nhiên xếp theo giá, mua là dùng được ngay, đổi xe sau 3 chuyến', () => {
  const seen = new Set(), cheap = []
  for (let seed = 1; seed < 60; seed++) {
    let s = start('bopho', seed); const L = forSale(s); assert.equal(L.length, 3); assert.ok(L.some(x => x.id == 'tiachop')); assert.ok(!L.some(x => x.id == s.origin)); assert.deepEqual(L.map(x => x.rank), [1, 2, 3]); seen.add(L.map(x => x.id).join())
    assert.ok(L[0].price >= L[1].price && L[1].price >= L[2].price); for (const x of L) { assert.ok(x.price < BIKES[x.id].price); cheap.push(x.price) }
    const x = L[2]; assert.throws(() => run({ ...s, xu: x.price - 1 }, { type: 'buyBike', id: x.id }), /Thiếu 1 xu/)
    s.xu = x.price; s = run(s, { type: 'buyBike', id: x.id }, { type: 'setBike', id: x.id }); assert.equal(s.xu, 0); assert.ok(ready(s.bikes[1])); assert.equal(raceBlock(s, 'free'), ''); assert.equal(forSale(s).length, 2)
    assert.throws(() => run(s, { type: 'buyBike', id: x.id })); const left = JSON.stringify(forSale(s))
    for (let i = 1; i <= 3; i++) { s = run(s, { type: 'tripStart' }, { type: 'tripEnd' }); if (i < 3) assert.equal(JSON.stringify(forSale(s)), left) }
    assert.equal(forSale(s).length, 3); assert.ok(!forSale(s).some(y => y.id == x.id))
  }
  assert.ok(seen.size > 8)
})
test('máy tính bán xe mới: đủ mẫu, đồ 100%, trả tiền trước, xe về sau một chuyến hoặc một giải', () => {
  let s = start(); assert.equal(newBikes(s).length, Object.keys(BIKES).length - 1); assert.throws(() => run(s, { type: 'orderBike', id: 'tiachop' }), /Thiếu 800 xu/); s.xu = 2500
  assert.throws(() => run(s, { type: 'orderBike', id: s.origin })); assert.throws(() => run(s, { type: 'orderBike', id: 'constructor' }))
  delete s.orders; delete s.sale; s = run(s, { type: 'orderBike', id: 'tiachop' }); assert.equal(s.xu, 1500); assert.equal(s.bikes.length, 1); assert.ok(!forSale(s).some(x => x.id == 'tiachop'))
  assert.throws(() => run(s, { type: 'orderBike', id: 'tiachop' }), /đang giao/); assert.throws(() => run(s, { type: 'setBike', id: 'tiachop' }))
  const r = apply(run(s, { type: 'tripStart' }), { type: 'tripEnd' }); assert.ok(r.events.some(e => e.t == 'deliver' && e.id == 'tiachop')); s = r.state
  assert.equal(s.bikes.length, 1); assert.match(objective({ ...s, trial: true, quests: { brake: 'done' } }).text, /Excalibro đã giao tới/); assert.throws(() => run(s, { type: 'orderBike', id: 'tiachop' }), /khu nhận xe/); assert.throws(() => run(s, { type: 'takeBike', id: 'rong' }))
  s = run(s, { type: 'takeBike', id: 'tiachop' }); assert.deepEqual(s.dock, []); assert.throws(() => run(s, { type: 'takeBike', id: 'tiachop' }))
  assert.ok(SLOTS.every(k => s.bikes[1].slots[k].cond == 100)); assert.deepEqual(s.orders, []); assert.equal(raceBlock(run(s, { type: 'setBike', id: 'tiachop' }), 'c150'), '')
  const o = newBikes(s)[0]; s.ticket = true; s = run(s, { type: 'orderBike', id: o }, { type: 'raceStart', id: 'small' }, { type: 'raceFinish', rank: 4 }, { type: 'takeBike', id: o }); assert.ok(s.bikes.some(b => b.id == o))
})
test('nơi trưng bày xe của bạn: tự bày xe mới, đổi chỗ, cất đi, xe đang dùng không nằm trên bục', () => {
  let s = start(); s.xu = 200000; assert.deepEqual(s.show, [null, null, null, null]); delete s.show
  for (const id of newBikes(s)) s = run(s, { type: 'orderBike', id }); s = run(s, { type: 'tripStart' }, { type: 'tripEnd' }); for (const id of [...s.dock]) s = run(s, { type: 'takeBike', id })
  assert.equal(s.bikes.length, Object.keys(BIKES).length); assert.equal(new Set(s.show).size, 4); assert.ok(!s.show.includes(s.current) && !s.show.includes(null)); const [a, b] = s.show, was = s.current
  s = run(s, { type: 'setBike', id: a }); assert.equal(s.show[0], was); s = run(s, { type: 'setBike', id: a }); assert.equal(s.show[0], was); assert.throws(() => run(s, { type: 'showBike', slot: 0, id: a }), /cầu nâng/)
  s = run(s, { type: 'showBike', slot: 0, id: b }); assert.deepEqual(s.show.slice(0, 2), [b, was]); s = run(s, { type: 'showBike', slot: 0, id: null }); assert.equal(s.show[0], null)
  const hid = s.bikes.find(x => x.id != s.current && !s.show.includes(x.id)).id; s = run(s, { type: 'showBike', slot: 0, id: hid }); assert.equal(s.show[0], hid)
  for (const bad of [{ slot: 4, id: b }, { slot: -1, id: b }, { slot: 0, id: 'constructor' }, { slot: '0', id: b }]) assert.throws(() => run(s, { type: 'showBike', ...bad }))
})
test('đua tự do: xe nào cũng chạy được, đối thủ ngang sức, thưởng 20 xu, không có đồ hiếm', () => {
  let s = start(); delete s.races.free; const me = score(s.bikes[0]), x = s.xu; assert.deepEqual(raceRivals(s, 'free'), [me + 2, me - 10, me - 20])
  for (let i = 0; i < 40; i++) s = run(s, { type: 'raceStart', id: 'free' }, { type: 'raceFinish', rank: 1 }); assert.equal(s.xu, x + 800); assert.equal(s.rare, 0)
})
test('nhiệm vụ của cô Lan và đơn của Tín', () => {
  let s = run(start(), { type: 'acceptQuest', id: 'lan' }, { type: 'tripStart' })
  s.trip.bag.push(P({ type: 'brake' }), P({ type: 'tire' }), P({ type: 'susp' })); s = run(s, { type: 'tripEnd' }, { type: 'claimQuest', id: 'lan' }); assert.equal(s.xu, 250)
  s = run(s, { type: 'acceptTin' }); const w = { ...s.tin.want }, bad = P({ ...w, cond: 69 }), ok = P({ ...w, cond: 70 }); s.store.push(bad, ok)
  assert.throws(() => run(s, { type: 'deliverTin', uid: bad.uid })); const x = s.xu; s = run(s, { type: 'deliverTin', uid: ok.uid }); assert.equal(s.xu, x + tinPrice(ok))
})
test('lệnh lạ, thiếu tiền, và trạng thái không đổi khi sai luật', () => {
  const s = start(), before = JSON.stringify(s)
  for (const a of [null, {}, { type: 'constructor' }, { type: 'toString' }, { type: 'buyRod' }, { type: 'raceFinish', rank: 1 }, { type: 'chooseBike', id: 'socl' }, { type: 'sell', uid: -1 }, { type: 'pickRare', part: 'brake' }]) assert.throws(() => apply(s, a), RuleError)
  assert.equal(JSON.stringify(s), before); assert.equal(SLOTS.length, 5); assert.ok(BIKES.tiachop)
})
test('đồ cũ trên xe gốc chỉ sửa tới mức giới hạn và không thay cho phanh mới', () => {
  let s = start(); for (const k of SLOTS) s = run(s, { type: 'repair', uid: s.bikes[0].slots[k].uid, full: true })
  assert.ok(SLOTS.every(k => s.bikes[0].slots[k].cond == OLD_REPAIR_MAX)); assert.equal(s.xu, 200 - 64); assert.equal(score(s.bikes[0]), 154); assert.equal(brakeQuestDone(s), false)
  assert.throws(() => run(s, { type: 'repair', uid: s.bikes[0].slots.brake.uid }), /Đồ cũ/)
  const p = P({ type: 'brake', cond: 80 }); s.store.push(p); s = run(s, { type: 'repair', uid: p.uid, full: true }, { type: 'install', bike: 'bopho', uid: p.uid }); assert.equal(s.bikes[0].slots.brake.cond, 100); assert.equal(brakeQuestDone(s), true)
})

test('sửa gara: thêm, xóa, về như ban đầu, chặn dữ liệu sai', () => {
  let s = start(); const put = l => { s = apply(s, { type: 'decor', list: l }).state }
  assert.equal(decorOf(s), DECOR_START); assert.ok(DECOR_START.every(o => DECOR[o.t]))
  put([...DECOR_START, { t: 'cottron', x: 1, z: 2, r: 3, c: 0xff0000 }, { t: 'neon', x: 99, z: 0, r: 0, txt: '  xin   chào '.repeat(9) }]); const n = decorOf(s).at(-1); assert.equal(decorOf(s).length, DECOR_START.length + 2); assert.ok(n.x <= 18.5 && n.txt.length <= 24)
  for (const bad of [[{ t: 'constructor', x: 0, z: 0, r: 0 }], [{ t: 'cay', x: NaN, z: 0, r: 0 }], [{ t: 'cay', x: 0, z: 0, r: 9 }], [{ t: 'buc1', x: 0, z: 0, r: 0 }, { t: 'buc1', x: 3, z: 0, r: 0 }], Array(161).fill({ t: 'cay', x: 0, z: 0, r: 0 }), 'x']) assert.throws(() => put(bad), RuleError)
  put([]); assert.equal(decorOf(s).length, 0); put(null); assert.equal(decorOf(s), DECOR_START)
  // bản lưu từ trước khi gara đổi kiểu: bày theo kiểu mới, giữ món tự thêm, bỏ món cũ bày sẵn, không mất bản cũ
  for (const v of [undefined, 2, 3]) { s.decor = [{ t: 'cay', x: -3, z: 4.4, r: 0 }, { t: 'ke', x: 0, z: -5.2, r: 0 }, { t: 'banxe', x: 1, z: 1, r: 2 }, { t: 'poster', x: 2, y: 2.4, z: -5.44, r: 0 }, { t: 'coc', x: .7, z: -2.5, r: 0 }]; s.decorV = v; const l = decorOf(s); assert.ok(l.some(o => o.t == 'gaclung') && l.some(o => o.t == 'cay' && o.z == 4.4) && !l.some(o => o.t == 'ke' || o.t == 'coc')); assert.equal(l.filter(o => o.t == 'banxe').length, 1); assert.equal(l.find(o => o.t == 'poster').y, 1.9) }
  const old = decorOf(s)
  put(old.filter(o => o.t != 'banxe')); assert.ok(!decorOf(s).some(o => o.t == 'banxe')); assert.equal(s.bikes.length, 1); assert.equal(s.decorCu.length, 5)
})
test('lái thử: xe nào cũng nổ máy được ở cả ba mức, mức cao hơn thì nhiều điểm hơn', () => {
  for (const id in BIKES) { const [a, b, c] = [1, 2, 3].map(l => demoBike(id, l)); assert.ok(ready(a) && ready(c)); assert.ok(score(a) < score(b) && score(b) < score(c), id); for (const k of SLOTS) assert.ok(fit({ ...a, slots: { ...a.slots, [k]: null } }, a.slots[k]).ok, id + k) }
})
