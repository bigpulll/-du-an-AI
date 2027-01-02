// Mọi thứ chữ và nút bấm trên màn hình. Nhận trạng thái từ G.state, gửi lệnh qua G.act.
import { SLOTS, PARTS, SIZE, BIKES, RACES, RODS, BAG, KIT_PRICE, SALE_EVERY, STARTERS, partName, partPoints, partPrice, sellPrice, tinPrice, repairCost, repairMax, tinMatches, stats, score, fit, preview, bagUsed, currentBike, forSale, newBikes, shelf, ordered, arrived, raceBlock, objective, ready, demoBike, DECOR, DECOR_MAX, decorOf } from '../backend/rules.js'
import { sfx, snd, mute, wake, rev } from './sound.js'
import { LEVEL, tier } from './world.js'
import { tune as power } from './physics.js'

export const $ = i => document.getElementById(i)
export function h(tag, p, ...kids) {
  const e = document.createElement(tag); for (const k in p ?? {}) { const v = p[k]; if (v == null || v === false) continue; if (k == 'on') e.addEventListener('click', v); else if (k == 'class') e.className = v; else if (k == 'css') e.style.cssText = v; else if (k in e && k != 'list') e[k] = v; else e.setAttribute(k, v) }
  e.append(...kids.flat(9).filter(x => x != null && x !== false)); return e
}
const xu = n => n.toLocaleString('vi-VN') + ' xu', hex = n => '#' + n.toString(16).padStart(6, '0'), pt = n => (Math.round(n * 10) / 10).toLocaleString('vi-VN')
const ICON = {
  engine: 'M4 9h3V6h7v3h3l3 3v6h-3v2H7v-3H4zM2 11v5M9 3h4', clutch: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 3v5M12 16v5M3 12h5M16 12h5', tire: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2',
  susp: 'M12 2v3M8 5h8M8 8l8 2M8 11l8 2M8 14l8 2M8 19h8M12 19v3', brake: 'M12 3a9 9 0 1 0 9 9M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM15 3l6 6-3 2-5-5zM6 12h.1M8 17h.1M14 18h.1', small: 'M8 3h8l4 7-4 7H8l-4-7zM12 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
}
export function icon(type, c = '#fff') { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'ic'); s.setAttribute('aria-hidden', 'true'); const p = document.createElementNS(s.namespaceURI, 'path'); p.setAttribute('d', ICON[type]); p.setAttribute('stroke', c); s.append(p); return s }
const partCard = (p, ...right) => h('div', { class: 'part' }, icon(p.type, hex(LEVEL[tier(p)])), h('div', { class: 'grow' }, h('b', null, partName(p)), h('div', { class: 'cond' }, h('i', { css: `width:${p.cond}%;background:${p.cond < 45 ? '#ff7a5c' : p.cond < 75 ? '#ffd23f' : '#6fdc8c'}` })), h('small', null, `${p.old ? `Đồ cũ, chỉ sửa được tới ${repairMax(p)}%. ` : ''}Tình trạng ${p.cond}%, cộng ${pt(partPoints(p))} điểm ${{ speed: 'Tốc độ', accel: 'Tăng tốc', grip: 'Bám đường', brake: 'Hãm xe' }[PARTS[p.type].stat]}`)), h('div', { class: 'acts' }, right))
const btn = (t, on, o = {}) => h('button', { ...o, on: e => { wake(); on(e) } }, t)
const NAMES = { speed: 'Tốc độ', accel: 'Tăng tốc', grip: 'Bám đường', brake: 'Hãm xe' }
const bars = (a, b) => h('div', { class: 'bars' }, Object.keys(NAMES).map(k => h('div', null, h('span', null, NAMES[k]), h('div', { class: 'bar' }, h('i', { css: `width:${Math.min(100, a[k] / 80 * 100)}%` }), b && b[k] != a[k] && h('i', { class: b[k] > a[k] ? 'up' : 'down', css: `left:${Math.min(a[k], b[k]) / 80 * 100}%;width:${Math.abs(b[k] - a[k]) / 80 * 100}%` })), h('b', null, pt(a[k])))))

const hear = id => btn([icon('engine'), 'Nghe tiếng máy'], () => { wake(); rev(id) }, { class: 'plain nghe' })
export class UI {
  constructor(G) { this.G = G; this.stack = null; this.key = null; this.dialog = null; $('menuBtn').addEventListener('click', () => { wake(); this.busy ? null : this.menu() }); $('editBtn').addEventListener('click', () => { wake(); this.busy || this.G.focus || this.edit() }); $('prompt').addEventListener('pointerdown', () => { wake(); G.input.e = true; G.pressE?.() }); addEventListener('pointerup', () => G.input.e = false) }
  get busy() { return !!(this.stack || this.dialog) }
  toast(t, kind = '') { const e = h('div', { class: 'toast ' + kind }, t); $('toasts').append(e); while ($('toasts').children.length > 3) $('toasts').firstChild.remove(); setTimeout(() => e.remove(), 3800) }
  big(t) { const e = $('big'); e.textContent = t; e.classList.remove('go'); void e.offsetWidth; e.classList.add('go') }

  // ----- bảng -----
  open(draw, { cls = '', focus, esc = true, title, onClose, out } = {}) {
    const old = this.stack; this.stack = { draw, cls, esc, title, onClose, out }; if (focus !== undefined) this.G.focus = focus; if (old) this.key = null; this.redraw(); const p = $('panel'); p.scrollTop = 0; document.exitPointerLock?.()
  }
  redraw() { const s = this.stack, p = $('panel'); if (!s) { p.hidden = true; p.replaceChildren(); return } const body = p.querySelector('.body'), top = body?.scrollTop ?? 0, fid = document.activeElement?.id; p.className = s.cls; p.hidden = false; p.replaceChildren(h('header', null, h('h2', null, typeof s.title == 'function' ? s.title() : s.title), s.esc && btn('Đóng', () => this.close(), { class: 'ghost', id: 'x-close', title: 'Phím Esc' }), s.out && btn('Thoát', s.out, { class: 'ghost', id: 'thoat' })), h('div', { class: 'body' }, s.draw())); p.querySelector('.body').scrollTop = top; if (fid) $(fid)?.focus({ preventScroll: true }) }
  close() { const s = this.stack; if (!s) return; this.stack = null; this.key = null; this.G.focus = null; this.redraw(); s.onClose?.(); this.G.hud() }
  async act(a, ok) { const r = await this.G.act(a); if (r) { ok?.(r); this.redraw() } return r }

  // ----- lời thoại -----
  ask(who, text, opts = [['ok', 'Tiếp']]) {
    return new Promise(done => {
      const end = v => { this.dialog = null; this.key = null; $('talk').hidden = true; sfx.tap(); done(v) }; this.dialog = end
      $('talk').hidden = false; $('talk').replaceChildren(h('b', { class: 'who' }, who), h('p', null, text), h('div', { class: 'row' }, opts.map(([v, t], i) => btn(opts.length > 1 ? `${i + 1}. ${t}` : t, () => end(v), { class: i ? 'plain' : 'main' }))))
      const t0 = performance.now(); this.key = c => { if (performance.now() - t0 < 250) return; const n = /^(Digit|Numpad)([1-9])$/.exec(c); if (n && opts[n[2] - 1]) end(opts[n[2] - 1][0]); else if (['KeyE', 'Enter', 'Space'].includes(c)) end(opts[0][0]); else if (c == 'Escape' && opts.length > 1) end(opts.at(-1)[0]) }
    })
  }

  // ----- thông tin khi chơi -----
  hud() {
    const s = this.G.state, d = this.G.demo, on = !!(d || s?.origin) && !this.G.focusHide; $('hud').hidden = !on; $('xu').hidden = !!d; if (!on) return
    if (d) { const b = currentBike(d); $('pts').textContent = `Lái thử ${BIKES[b.id].name}: ${score(b)} điểm`; for (const i of ['editBtn', 'goal', 'bag']) $(i).hidden = true; $('keys').textContent = `W ga, S phanh, A D lái, Space phanh gấp, R về giữa đường${this.G.scene?.free ? ', Q E đổi xe, C chọn xe' : ''}`; return }
    $('xu').textContent = xu(s.xu); const b = currentBike(s); $('pts').textContent = `${BIKES[b.id].name}: ${score(b)} điểm`; const race = this.G.where == 'race'
    $('editBtn').hidden = this.G.where != 'garage'; $('goal').hidden = race; $('goalText').textContent = this.G.where == 'yard' ? (s.quests.brake == 'active' && !s.trip?.bag.some(p => p.type == 'brake') ? 'Lục các chỗ có tia sáng vàng để tìm phanh' : 'Lục đồ rồi về cổng trước khi hết giờ') : objective(s).text
    const t = this.G.where == 'yard' && s.trip; $('bag').hidden = !t; if (t) { const cells = []; for (const p of t.bag) for (let i = 0; i < PARTS[p.type].bag; i++) cells.push(h('span', { class: 'cell full', css: `--c:${hex(LEVEL[tier(p)])}`, title: partName(p) }, i ? '' : icon(p.type, hex(LEVEL[tier(p)])))); while (cells.length < BAG) cells.push(h('span', { class: 'cell' })); $('cells').replaceChildren(...cells); $('small').textContent = t.small + t.good ? `Đồ nhỏ: ${t.small + t.good} món` : '' }
    $('keys').textContent = race ? 'W ga, S phanh, A D lái, Space phanh gấp, R về giữa đường' : this.G.where == 'garage' ? 'W A S D đi lại, E tương tác, B sửa gara, kéo chuột để xoay góc nhìn' : this.G.where == 'town' ? 'W A S D đi bộ, giữ Shift để chạy, E nói chuyện, kéo chuột để nhìn quanh' : 'W A S D đi lại, E tương tác, kéo chuột để nhìn quanh'
  }
  prompt(t, p = 0) { const e = $('prompt'); e.hidden = !t; if (t) { $('promptText').textContent = t; $('promptFill').style.width = p * 100 + '%' } }
  timer(left) { const e = $('timer'); e.hidden = left == null; if (left == null) return; const n = Math.ceil(left), t = `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`; if (e.textContent != t) e.textContent = t; e.classList.toggle('hot', left < 30) }
  raceHud(o) {
    $('raceHud').hidden = !o; if (!o) return; const f = o.free; $('rank').textContent = f ? `Vòng ${f.lap}` : `Hạng ${o.rank}/${o.n}`; $('lap').textContent = f ? f.time == null ? 'Qua vạch để bấm giờ' : fmt(f.time) : `Vòng ${o.lap}/${o.laps}`; $('speed').textContent = Math.round(o.v); $('clock').textContent = f ? f.best ? `Nhanh nhất ${fmt(f.best)}` : '' : fmt(o.time); $('wrong').hidden = !o.wrong
    const c = $('mini'), g = c.getContext('2d'), P = o.track.p, X = x => (x + 105) * c.width / 210, Z = z => (z + 95) * c.height / 166; g.clearRect(0, 0, c.width, c.height); g.lineJoin = 'round'; for (const [w, k] of [[11, '#0b2455'], [6, '#fff']]) { g.strokeStyle = k; g.lineWidth = w; g.beginPath(); P.forEach((q, i) => i % 3 || g.lineTo(X(q.x), Z(q.z))); g.closePath(); g.stroke() }
    const dot = (x, z, k, r) => { g.fillStyle = k; g.strokeStyle = '#0b2455'; g.lineWidth = 2; g.beginPath(); g.arc(X(x), Z(z), r, 0, 7); g.fill(); g.stroke() }; for (const r of o.rivals) { const q = o.track.at(r.s, r.lat); dot(q.x, q.z, '#ff7a5c', 5) } dot(o.me.x, o.me.z, '#ffd23f', 7)
  }

  // ----- màn hình mở đầu và lái thử -----
  start() {
    return new Promise(done => {
      const end = v => { this.stack = null; this.redraw(); this.G.focus = null; done(v) }, s = this.G.state
      this.open(() => [btn(s.origin ? 'Chơi tiếp' : 'Bắt đầu chơi', () => end('cont'), { class: 'main big', id: 'cont' }), h('p', { class: 'dim' }, s.origin ? `${BIKES[s.current].name}, ${xu(s.xu)}` : 'Nhận gara của chú Bảy, chọn xe gốc, tìm đồ rồi đi đua.'), btn(`Lái thử cả ${Object.keys(BIKES).length} xe`, () => end('thu'), { class: 'plain big', id: 'thu' }), h('p', { class: 'dim' }, 'Mọi xe mở sẵn, chọn chiếc nào chạy chiếc đó. Không đụng tới tiến trình đang chơi.')], { title: 'Hôm nay làm gì?', cls: 'low', esc: false, focus: 'start' })
    })
  }
  demoList() { return Object.keys(BIKES).sort((a, b) => BIKES[a].cc - BIKES[b].cc || BIKES[a].price - BIKES[b].price) }
  demo() {
    const G = this.G, pick = id => { sfx.tap(); G.setDemo(id); this.redraw() }; this.raceHud(null)
    this.open(() => {
      const d = G.demo, b = BIKES[d.current], q = currentBike(d), S = stats(q), best = G.laps[G.demoKey()]
      return [h('h3', { class: 'name' }, `${b.name}, ${b.cc} cc`), h('p', null, `${b.kind}. ${b.about}`), bars(S),
        h('p', null, `${score(q)} điểm, nhanh nhất khoảng ${Math.round(power(S).vmax * 3.6)} km/h${best ? `, vòng tốt nhất ${fmt(best)}` : ''}`), hear(d.current),
        h('div', { class: 'row three' }, ['Nguyên bản', 'Độ cấp 2', 'Độ cấp 3'].map((t, i) => btn(t, () => { sfx.bolt(); G.setDemo(d.current, i + 1); this.redraw() }, { 'aria-pressed': d.lvl == i + 1, id: 'cap-' + (i + 1) }))),
        h('h3', null, 'Chọn xe, hoặc bấm phím mũi tên trái phải'), h('div', { class: 'goods' }, this.demoList().map(id => btn([h('img', { src: G.thumb(id), alt: '' }), BIKES[id].name, h('small', null, `${BIKES[id].cc} cc`)], () => pick(id), { 'aria-pressed': id == d.current, id: 'xe-' + id }))),
        h('div', { class: 'foot' }, btn('Lái chiếc này', () => { this.close(); if (!G.scene.free) G.go('race', 'thu') }, { class: 'main big', id: 'lai' }), btn('Đua với 3 đối thủ', () => { this.close(); G.go('race', 'free') }, { class: 'plain big', id: 'dua' }))]
    }, { title: 'Lái thử mọi xe', cls: 'side', esc: false, focus: 'thu', out: () => G.endDemo() })
    this.key = c => { const d = { ArrowLeft: -1, KeyA: -1, KeyQ: -1, ArrowRight: 1, KeyD: 1, KeyE: 1 }[c]; if (d) { sfx.tap(); G.nextDemo(d); this.redraw(); $('xe-' + G.demo.current).scrollIntoView({ block: 'nearest' }) } else if (c == 'Enter' || c == 'KeyC' || c == 'Escape') $('lai').click() }
  }

  // ----- tạo nhân vật -----
  creator(look, redress, done, again) {
    let name = ''; const PRE = [['Dạ', { dang: 'nam', hair: 'nhon', hairC: 0x181d2e, skin: 0xf9cdb0, outfit: 'mu', top: 0x23252c }], ['Bụi', { dang: 'nam', hair: 'ngan', hairC: 0x2a1b17, skin: 0xf0bd8f, outfit: 'khoac', top: 0x2b7a9b }], ['Thợ', { dang: 'nam', hair: 'vuot', hairC: 0x6b3a1e, skin: 0xd49a68, outfit: 'tho', top: 0xf2efe6 }], ['Lửa', { dang: 'nu', hair: 'duoi', hairC: 0xc9432f, skin: 0xffdcc0, outfit: 'giap', top: 0xe8402c }], ['Nắng', { dang: 'nu', hair: 'bob', hairC: 0x2a1b17, skin: 0xa66c42, outfit: 'thun', top: 0xf4b52a }]]
    const OPT = [['Dáng người', 'dang', [['nam', 'Nam'], ['nu', 'Nữ']]], ['Tóc', 'hair', [['nhon', 'Dựng nhọn'], ['ngan', 'Ngắn'], ['vuot', 'Vuốt ngược'], ['duoi', 'Buộc đuôi'], ['bob', 'Ngang vai']]], ['Quần áo', 'outfit', [['mu', 'Áo khoác mũ trùm'], ['thun', 'Áo thun'], ['tho', 'Thợ máy'], ['khoac', 'Áo khoác'], ['giap', 'Đồ đua']]], ['Mũ bảo hiểm khi lái xe', 'helmet', [['nua', 'Nửa đầu'], ['baphan', 'Ba phần tư'], ['kin', 'Cả đầu']]]]
    const COL = [['Màu tóc', 'hairC', [[0x181d2e, 'Xanh đen'], [0x2a1b17, 'Đen nâu'], [0x6b3a1e, 'Nâu'], [0xd9a441, 'Vàng'], [0xc9432f, 'Đỏ'], [0x4a6fd8, 'Xanh']]], ['Màu da', 'skin', [[0xffdcc0, 'Rất sáng'], [0xf9cdb0, 'Hồng hào'], [0xf0bd8f, 'Sáng'], [0xd49a68, 'Ngăm'], [0xa66c42, 'Nâu'], [0x6e4429, 'Nâu đậm']]], ['Màu áo', 'top', [[0x23252c, 'Đen'], [0x2b7a9b, 'Xanh biển'], [0xe8402c, 'Đỏ'], [0xf4b52a, 'Vàng'], [0xf2efe6, 'Trắng'], [0x3a3d48, 'Xám đen'], [0xe77aa0, 'Hồng']]]]
    const set = o => { Object.assign(look, o); redress(); sfx.tap(); this.redraw() }
    this.open(() => [
      !again && h('label', { htmlFor: 'ten' }, 'Tên của bạn'), !again && h('input', { id: 'ten', maxLength: 16, value: name, placeholder: 'Nhập tên', autocomplete: 'off', oninput: e => name = e.target.value }),
      h('h3', null, 'Mẫu có sẵn'), h('div', { class: 'row' }, PRE.map(([n, o]) => btn(n, () => set(o), { 'aria-pressed': Object.keys(o).every(k => look[k] == o[k]) }))),
      OPT.map(([t, k, l]) => [h('h3', null, t), h('div', { class: 'row' }, l.map(([v, n]) => btn(n, () => set({ [k]: v }), { 'aria-pressed': look[k] == v })))]),
      COL.map(([t, k, l]) => [h('h3', null, t), h('div', { class: 'row sw' }, l.map(([v, n]) => btn('', () => set({ [k]: v }), { 'aria-pressed': look[k] == v, 'aria-label': n, title: n, css: `background:${hex(v)}` })))]),
      btn(again ? 'Xong' : 'Vào gara', () => { const s = this.stack; this.stack = null; this.redraw(); done(name.trim() || 'Bạn') }, { class: 'main big', id: 'start' })], { title: again ? 'Đổi nhân vật' : 'Tạo nhân vật', cls: 'side', esc: false, focus: 'look' })
  }
  choose(move, done) {
    this.open(() => { const id = STARTERS[this.G.pick], b = BIKES[id], [speed, accel, grip, brake] = b.base; return [h('p', { class: 'lead' }, 'Ba chiếc xe phủ bụi của chú Bảy. Chiếc bạn chọn là xe gốc, theo bạn suốt game.'), h('div', { class: 'row three' }, STARTERS.map((k, i) => btn(BIKES[k].name, () => { move(i); this.redraw() }, { 'aria-pressed': i == this.G.pick, id: 'pick-' + k }))), h('h3', { class: 'name' }, `${b.name}, ${b.cc} cc`), h('p', null, `${b.kind}. ${b.about}`), bars({ speed, accel, grip, brake }), btn(`Chọn ${b.name}`, () => done(id), { class: 'main big', id: 'take' })] }, { title: 'Chọn xe gốc', cls: 'side', esc: false, focus: 'choose' })
    this.key = c => { const d = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 }[c]; if (d) { move((this.G.pick + d + 3) % 3); this.redraw() } }
  }

  // ----- độ xe -----
  tune() {
    let slot = 'brake'; const s0 = this.G.state; if (s0.rare) slot = null
    this.open(() => {
      const s = this.G.state, b = currentBike(s), S = stats(b), cur = slot && b.slots[slot], list = s.store.filter(p => p.type == slot).sort((a, c) => partPoints(c) - partPoints(a))
      const act = (a, f = sfx.bolt) => this.act(a, () => { f(); this.G.scene.refresh() })
      return [
        s.rare > 0 && h('div', { class: 'gift' }, h('b', null, 'Bạn có 1 linh kiện Hiếm!'), h('p', null, 'Cấp 3, mới nguyên, cộng thêm 3 điểm. Chọn chỗ lắp. Động cơ và bộ nồi thưởng là cỡ Vừa, xe khung Nhỏ cần bộ gá.'), h('div', { class: 'row' }, SLOTS.map(k => btn([icon(k), PARTS[k].name], () => act({ type: 'pickRare', part: k }, () => { sfx.rare(); slot = k }))))),
        h('div', { class: 'total' }, h('b', null, Math.round(S.total)), h('span', null, `điểm, khung ${SIZE[BIKES[b.id].frame]}${b.kit ? ', đã có bộ gá' : ''}`)), bars(S), hear(b.id),
        !ready(b) && h('p', { class: 'warn' }, 'Xe chưa chạy được: cần đủ động cơ và bộ nồi cùng cỡ.'),
        h('div', { class: 'slots' }, SLOTS.map(k => { const p = b.slots[k], better = s.store.some(x => x.type == k && fit(b, x).ok && !fit(b, x).detach && preview(b, x) > score(b)); return btn([icon(k, p ? hex(LEVEL[tier(p)]) : '#6f8fc8'), h('span', null, PARTS[k].name), h('small', null, p ? `Cấp ${p.lvl}, ${p.cond}%` : 'Trống'), better && h('em', { title: 'Có món tốt hơn trong kho' }, 'Có đồ tốt hơn')], () => { slot = k; sfx.tap(); this.redraw() }, { 'aria-pressed': k == slot, id: 'slot-' + k }) })),
        slot && [h('h3', null, 'Đang lắp'), cur ? partCard(cur, this.repairs(cur), btn('Tháo', () => act({ type: 'remove', bike: b.id, slot }), { class: 'plain' })) : h('p', { class: 'dim' }, 'Chỗ này đang trống.'),
          h('h3', null, `${PARTS[slot].name} trong kho`), list.length ? list.map(p => { const f = fit(b, p), n = preview(b, p), o = score(b); return h('div', { class: 'fit' }, partCard(p, this.repairs(p), f.ok && btn('Lắp', () => act({ type: 'install', bike: b.id, uid: p.uid }), { class: 'main', id: 'lap-' + p.uid }), f.needKit && btn(`Mua bộ gá ${KIT_PRICE} xu`, () => act({ type: 'buyKit', bike: b.id }), { class: 'plain', disabled: s.xu < KIT_PRICE })), h('p', { class: f.ok && !f.detach ? 'delta ' + (n > o ? 'good' : n < o ? 'bad' : '') : 'warn' }, f.ok ? `Điểm xe: ${o} → ${n}. ${f.reason ?? ''}` : `Không lắp được: ${f.reason}`)) }) : h('p', { class: 'dim' }, 'Kho chưa có món này. Tìm ở Bãi Phế Liệu hoặc mua của cô Lan.')]]
    }, { title: () => `Độ xe: ${BIKES[this.G.state.current].name}`, cls: 'side', focus: 'tune' })
  }
  repairs(p) { const max = repairMax(p); if (p.cond >= max) return null; const s = this.G.state, c = repairCost(p, Math.min(max, p.cond + 10)), f = repairCost(p), run = a => this.act({ type: 'repair', uid: p.uid, ...a }, () => { sfx.bolt(); this.G.scene.refresh?.() }); return [btn(`Sửa +10%: ${c} xu`, () => run({}), { class: 'plain', disabled: s.xu < c }), p.cond < max - 10 && btn(`Sửa hết: ${f} xu`, () => run({ full: true }), { class: 'plain', disabled: s.xu < f })] }
  // Khu trưng bày: xe cũ ngẫu nhiên, mua là lấy được ngay.
  sale(first) {
    this.open(() => {
      const s = this.G.state, l = [...forSale(s)].sort((a, b) => (b.rank == first) - (a.rank == first) || a.rank - b.rank), next = SALE_EVERY - s.trips % SALE_EVERY
      return [h('p', { class: 'purse' }, `Bạn có ${xu(s.xu)}`), h('p', { class: 'lead' }, `Xe cũ, mua là dùng được ngay. Ba bục xếp theo giá: bục 1 cao nhất, bục 3 rẻ nhất. Thêm ${next} chuyến tìm đồ nữa là đổi xe khác.`), l.length ? l.map(q => {
        const b = BIKES[q.id], S = stats(q); return h('div', { class: 'card' }, h('img', { src: this.G.thumb(q.id, q.paint), alt: `Xe ${b.name}`, class: 'thumb' }), h('h3', null, `Bục ${q.rank}: ${b.name}, ${b.cc} cc`), h('p', null, b.about), h('p', { class: 'dim' }, SLOTS.map(k => q.slots[k] ? `${PARTS[k].name} cấp ${q.slots[k].lvl} (${q.slots[k].cond}%)` : `thiếu ${PARTS[k].name.toLowerCase()}`).join(', ') + '.'), bars(S), h('p', null, `${score(q)} điểm`), hear(q.id),
          btn(s.xu < q.price ? `Cần ${xu(q.price)}, còn thiếu ${xu(q.price - s.xu)}` : `Mua ${xu(q.price)}`, () => this.act({ type: 'buyBike', id: q.id }, async () => { sfx.win(); this.close(); this.G.scene.refresh(); if (await this.ask('Cô Lan', `${b.name} là của con rồi đó. Lấy ra dùng luôn không?`, [['yes', 'Dùng xe này luôn'], ['no', 'Để trong gara']]) == 'yes') this.G.swapBike(q.id) }), { class: 'main', disabled: s.xu < q.price }))
      }) : h('p', null, 'Ba bục đang trống. Đi tìm đồ thêm rồi quay lại nhé.')]
    }, { title: 'Khu trưng bày', cls: 'side', focus: 'sale' })
  }
  // Bục trưng bày xe của bạn: chọn xe nào đứng trên bục này.
  mine(slot) {
    this.open(() => {
      const s = this.G.state, show = shelf(s), on = show[slot], put = id => this.act({ type: 'showBike', slot, id }, () => { sfx.bolt(); this.G.scene.refresh() }), list = [...s.bikes].sort((a, b) => (b.id == on) - (a.id == on))
      return [h('p', { class: 'lead' }, on ? `Bục ${slot + 1} đang bày ${BIKES[on].name}.` : `Bục ${slot + 1} đang trống. Chọn một chiếc bạn muốn bày.`), list.map(b => {
        const B = BIKES[b.id], at = show.indexOf(b.id), cur = b.id == s.current; return h('div', { class: 'card' }, h('img', { src: this.G.thumb(b.id, b.paint), alt: `Xe ${B.name}`, class: 'thumb' }), h('h3', null, `${B.name}, ${B.cc} cc`), h('p', null, `${score(b)} điểm. ${cur ? 'Xe đang dùng, nằm ở bàn độ xe.' : at >= 0 ? `Đang ở bục ${at + 1}.` : 'Đang cất trong kho xe.'}`),
          hear(b.id), !cur && h('div', { class: 'row' }, at == slot ? btn('Cất vào kho xe', () => put(null), { class: 'plain' }) : btn('Bày ở bục này', () => put(b.id), { class: 'main' }), btn('Dùng xe này', () => { this.close(); this.G.swapBike(b.id) }, { class: 'plain' })))
      })]
    }, { title: 'Xe trưng bày của bạn', cls: 'side', focus: 'mine' })
  }
  // Sửa gara: bấm vào đồ để chọn, kéo để dời, thêm đồ từ danh mục. Mỗi thay đổi được lưu ngay.
  edit() {
    const G = this.G, S = G.scene, undo = [], groups = [...new Set(Object.values(DECOR).map(d => d.g))]; let tab = groups[0], typing = null
    const COLORS = [[0xd8352a, 'Đỏ'], [0xff6a1f, 'Cam'], [0xffd23f, 'Vàng'], [0x3b9b7a, 'Xanh lá'], [0x39c6ff, 'Xanh sáng'], [0x2456d6, 'Xanh dương'], [0x7a3fb0, 'Tím'], [0xff6fae, 'Hồng'], [0xf6efe0, 'Kem'], [0x2f3542, 'Xám đen']]
    const save = async (list, draw = true) => {
      clearTimeout(typing); typing = null; const was = JSON.stringify(decorOf(G.state)); if (JSON.stringify(list) == was) return; S.layout(list); if (draw) this.redraw(); const r = await G.act({ type: 'decor', list }); if (r) { undo.push(was); if (undo.length > 40) undo.shift() } else S.layout(decorOf(G.state))
      if (r && S.ghost && !this.warned) { this.warned = true; this.toast('Đồ đang chắn hết lối đi, nên tạm thời bạn đi xuyên qua đồ được.') } if (draw && this.stack) this.redraw()
    }
    const now = () => S.list.map(o => ({ ...o })), change = f => { const l = now(), o = l[S.sel]; if (!o) return; f(o, l); S.fit(o); save(l) }
    const turn = () => change(o => { if (DECOR[o.t].wall) return; o.r = (o.r + 1) % 8; sfx.tap() }), del = () => change((o, l) => { if (DECOR[o.t].one && o.t != 'colan' && !this.told) { this.told = true; this.toast('Đã xóa. Việc ở đây vẫn mở được từ nút Tạm dừng, hoặc thêm lại ở mục Chỗ chơi.') } l.splice(S.sel, 1); S.sel = -1; sfx.bolt() }), size = k => change(o => { o.s = Math.round(Math.max(.5, Math.min(2, (o.s ?? 1) + k)) * 100) / 100 })
    const back = async () => { if (!undo.length) return; const l = JSON.parse(undo.pop()); S.sel = -1; await save(l); undo.pop() }
    const add = (t, from) => {
      const l = now(); if (l.length >= DECOR_MAX) return this.toast(`Gara để được tối đa ${DECOR_MAX} món. Xóa bớt rồi thêm tiếp nhé.`, 'bad')
      if (DECOR[t].one && S.find(t)) { S.sel = S.list.findIndex(q => q.t == t); S.mark1(); return this.redraw() }
      const o = from ? { ...from } : { t, x: 0, z: 0, r: 0, s: 1 }; if (!from && DECOR[t].txt) o.txt = t == 'bang' ? 'CHỮ CỦA BẠN' : 'ĐỘ XE'; Object.assign(o, S.free(o)); l.push(o); S.sel = l.length - 1; sfx.found(); save(l)
    }
    this.moved = () => { sfx.tap(); save(now()) }; S.room = S.w.x > 8.5 ? 1 : 0; S.pan = null; S.sel = -1
    this.open(() => {
      const o = S.list[S.sel], D = o && DECOR[o.t], n = S.list.length
      return [
        h('div', { class: 'row three' }, ['Gara', 'Phòng làm việc'].map((t, i) => btn(t, () => { S.room = i; S.pan = null; S.sel = -1; S.mark1(); this.redraw() }, { 'aria-pressed': S.room == i, id: 'room-' + i }))),
        h('div', { class: 'row three' }, btn('Lại gần (+)', () => S.zoom(.72), { id: 'z-gan' }), btn('Ra xa (−)', () => S.zoom(1.39), { id: 'z-xa' }), btn('Cả phòng', () => { S.pan = null }, { id: 'z-het' })),
        o ? h('div', { class: 'card', id: 'picked' }, h('h3', null, D.n), h('p', { class: 'dim' }, D.wall ? 'Kéo trên tường để dời chỗ, cao thấp tùy ý.' : 'Kéo trên sàn để dời chỗ.' + (D.walk && !o.st ? ' Lúc chơi, cô đi dạo quanh chỗ này.' : '')),
          D.txt && [h('label', { htmlFor: 'chu' }, 'Chữ trên bảng'), h('input', { id: 'chu', maxLength: 24, value: o.txt ?? '', autocomplete: 'off', oninput: e => { const q = S.list[S.sel]; if (!q) return; q.txt = e.target.value; S.layout(S.list); clearTimeout(typing); typing = setTimeout(() => save(now(), false), 500) } })],
          h('div', { class: 'row' }, !D.wall && btn('Xoay (R)', turn, { id: 'd-xoay' }), D.walk && btn(o.st ? 'Cho đi lại' : 'Cho đứng yên', () => change(q => { q.st = q.st ? 0 : 1 }), { id: 'd-di' }), btn('To hơn', () => size(.1), { disabled: (o.s ?? 1) >= 2, id: 'd-to' }), btn('Nhỏ hơn', () => size(-.1), { disabled: (o.s ?? 1) <= .5, id: 'd-nho' }), !D.one && btn('Nhân đôi', () => add(o.t, o), { id: 'd-doi' }), btn('Xóa (Delete)', del, { class: 'danger', id: 'd-xoa' })),
          D.c != null && h('div', { class: 'row sw' }, COLORS.map(([c, t]) => btn('', () => change(q => { q.c = c }), { 'aria-pressed': (o.c ?? D.c) == c, 'aria-label': t, title: t, css: `background:${hex(c)}` }))))
          : h('p', { class: 'lead' }, 'Bấm vào một món trong gara để chọn, rồi kéo, xoay hoặc xóa. Kéo chỗ trống để xoay góc nhìn, lăn chuột để phóng to, W A S D để dời khung nhìn.'),
        h('div', { class: 'row' }, btn('Hoàn tác (Z)', back, { disabled: !undo.length, id: 'd-undo' }), btn('Xóa hết', () => { S.sel = -1; save([]); this.toast('Đã dọn trống. Bấm Hoàn tác nếu muốn lấy lại.') }, { disabled: !n, id: 'd-het' }), btn('Về như ban đầu', async () => { S.sel = -1; const was = JSON.stringify(decorOf(G.state)); if (await G.act({ type: 'decor', list: null })) { undo.push(was); S.layout(decorOf(G.state)); this.redraw() } }, { id: 'd-dau' })),
        h('h3', null, `Thêm đồ (${n}/${DECOR_MAX})`), h('div', { class: 'row tabs' }, groups.map((g, i) => btn(g, () => { tab = g; sfx.tap(); this.redraw() }, { 'aria-pressed': tab == g, id: 'nhom-' + i }))),
        h('div', { class: 'goods' }, Object.entries(DECOR).filter(([, d]) => d.g == tab).map(([t, d]) => btn([h('img', { src: G.decorThumb(t), alt: '' }), d.n, d.one && S.find(t) && h('small', null, 'Đang có')], () => add(t), { id: 'them-' + t }))),
        h('p', { class: 'dim' }, 'Mọi món đều miễn phí và xóa được. Xóa bục xe, bàn độ xe hay bàn máy tính thì xe và tiền của bạn vẫn còn nguyên, mở việc đó từ nút Tạm dừng.')]
    }, { title: 'Sửa gara', cls: 'side', focus: 'edit', onClose: () => { if (typing) save(now(), false); S.sel = -1; S.mark1(); this.moved = null } })
    this.key = c => { if (c == 'KeyR') turn(); if (c == 'Delete' || c == 'Backspace') del(); if (c == 'KeyZ') back(); if (c == 'KeyB') this.close(); if (c == 'Equal' || c == 'NumpadAdd') S.zoom(.72); if (c == 'Minus' || c == 'NumpadSubtract') S.zoom(1.39) }
  }
  // Máy tính: xe mới, đặt rồi chờ giao.
  store() {
    this.open(() => {
      const s = this.G.state, l = newBikes(s); return [h('p', { class: 'purse' }, `Bạn có ${xu(s.xu)}`), h('p', { class: 'lead' }, 'Xe mới tinh, đủ năm món cấp 1 còn 100%. Trả tiền khi đặt, xe tới khu nhận xe ở gara sau chuyến tìm đồ hoặc giải đua kế tiếp.'), l.length ? l.map(id => {
        const b = BIKES[id], here = arrived(s, id), wait = here || ordered(s, id), q = { id, slots: Object.fromEntries(SLOTS.map(k => [k, { type: k, lvl: 1, cond: 100, size: b.frame }])) }; return h('div', { class: 'card' }, h('img', { src: this.G.thumb(id), alt: `Xe ${b.name}`, class: 'thumb' }), h('h3', null, `${b.name}, ${b.cc} cc`), h('p', null, b.about), bars(stats(q)), h('p', null, `${score(q)} điểm`), hear(id),
          btn(here ? 'Đã tới, ra khu nhận xe để nhận' : wait ? 'Đã đặt, đang giao' : s.xu < b.price ? `Cần ${xu(b.price)}, còn thiếu ${xu(b.price - s.xu)}` : `Đặt mua ${xu(b.price)}`, () => this.act({ type: 'orderBike', id }, () => { sfx.win(); this.toast(`Đã đặt ${b.name}. Đi một chuyến tìm đồ hoặc đua một giải là xe tới khu nhận xe.`, 'good'); this.G.scene.refresh() }), { class: 'main', disabled: wait || s.xu < b.price }))
      }) : h('p', null, 'Bạn đã có đủ mọi mẫu xe.')]
    }, { title: 'Chợ xe online', cls: 'side', focus: 'pc' })
  }

  // ----- tiệm cô Lan -----
  shop(tab = 'ban') {
    this.open(() => {
      const s = this.G.state, n = s.small * 10 + s.good * 50, sel = (k, t) => btn(t, () => { tab = k; sfx.tap(); this.redraw() }, { 'aria-pressed': tab == k, id: 'tab-' + k }), paid = r => { sfx.coin(); const e = r.events.find(e => e.t == 'xu'); e && this.toast(`+${xu(e.n)}`, 'good') }
      return [h('div', { class: 'row tabs' }, sel('ban', 'Bán đồ'), sel('mua', 'Mua đồ'), sel('cau', 'Cần câu, đồ nhỏ')), h('p', { class: 'purse' }, `Bạn có ${xu(s.xu)}`),
      tab == 'ban' && [h('p', { class: 'lead' }, 'Cô trả nửa giá gốc, nhân với tình trạng. Sửa trước rồi bán thì được giá hơn.'), s.store.length ? s.store.map(p => partCard(p, this.repairs(p), btn(`Bán ${sellPrice(p)} xu`, async () => { if (p.rare && !this.sure) { this.sure = p.uid; this.toast('Đây là linh kiện Hiếm. Bấm Bán lần nữa nếu chắc chắn.'); return } this.sure = null; this.act({ type: 'sell', uid: p.uid }, paid) }, { class: 'main' }))) : h('p', { class: 'dim' }, 'Kho trống. Đồ đang lắp trên xe thì phải tháo ra trước.')],
      tab == 'mua' && [h('p', { class: 'lead' }, 'Hàng mới 100%. Đổi 4 món khác sau mỗi chuyến tìm đồ.'), s.shop.length ? s.shop.map(p => partCard(p, btn(`Mua ${xu(partPrice(p))}`, () => this.act({ type: 'buy', uid: p.uid }, () => sfx.coin()), { class: 'main', disabled: s.xu < partPrice(p) }))) : h('p', { class: 'dim' }, 'Hết hàng. Đi một chuyến tìm đồ rồi quay lại.')],
      tab == 'cau' && [h('div', { class: 'card' }, h('h3', null, `Cần câu nam châm cấp ${s.rod}`), h('p', null, s.rod == 1 ? 'Chỉ kéo được đồ nhỏ như đinh ốc, xích, lò xo.' : s.rod == 2 ? 'Kéo được thêm phanh và giảm xóc.' : 'Kéo được thêm bộ nồi và động cơ Nhỏ, Vừa.'), RODS[s.rod + 1] ? btn(`Nâng lên cấp ${s.rod + 1}: ${xu(RODS[s.rod + 1].price)}`, () => this.act({ type: 'buyRod' }, () => sfx.found()), { class: 'main', disabled: s.xu < RODS[s.rod + 1].price }) : h('p', { class: 'dim' }, 'Cấp cao nhất trong bản này.')),
      h('div', { class: 'card' }, h('h3', null, `Đồ nhỏ: ${s.small} món thường, ${s.good} món còn mới`), h('div', { class: 'row' }, btn(n ? `Bán hết: ${n} xu` : 'Chưa có gì để bán', () => this.act({ type: 'sellSmall' }, paid), { class: 'main', disabled: !n }), ['brake', 'susp'].map(k => btn(`Đổi 10 món lấy ${PARTS[k].name.toLowerCase()} cấp 1`, () => this.act({ type: 'swapSmall', part: k }, () => sfx.found()), { class: 'plain', disabled: s.small < 10 }))))]]
    }, { title: 'Phụ tùng cô Lan', cls: 'side', focus: 'lan' })
  }
  order() {
    this.open(() => { const s = this.G.state, w = s.tin.want, l = s.store.filter(p => p.type == w.type && p.lvl == w.lvl && (w.size == null || p.size == w.size)); return [h('p', { class: 'lead' }, `Tín cần: ${partName({ ...w, cond: 100 })}, tình trạng từ 70%. Trả 80% giá gốc, cao hơn cô Lan.`), h('p', { class: 'purse' }, `Bạn có ${xu(s.xu)}`), s.tin.st == 'active' && (l.length ? l.map(p => partCard(p, this.repairs(p), btn(tinMatches(s, p) ? `Giao, nhận ${tinPrice(p)} xu` : 'Chưa đủ 70%', async () => { const r = await this.G.act({ type: 'deliverTin', uid: p.uid }); if (r) { sfx.coin(); this.toast(`+${xu(r.events[0].n)}`, 'good'); this.close(); this.G.say('tin', 'Đúng món em cần. Đi tìm đồ chuyến nữa rồi ghé em, em có đơn mới.') } }, { class: 'main', disabled: !tinMatches(s, p) }))) : h('p', { class: 'dim' }, 'Kho của bạn chưa có món này.')), btn('Bỏ đơn này, lấy đơn khác', () => this.act({ type: 'dropTin' }, () => this.close()), { class: 'plain' })] }, { title: 'Đơn của Tín', cls: 'side', focus: 'tin' })
  }

  // ----- bãi phế liệu -----
  found(at, item) {
    sfx.found(); const take = async () => { const r = await this.act({ type: 'tripTake', at, left: this.G.left }); if (r) { this.close(); this.toast(`Đã bỏ vào balo: ${partName(item)}`, 'good') } }
    this.open(() => { const t = this.G.state.trip, free = BAG - bagUsed(t.bag), size = PARTS[item.type].bag, b = currentBike(this.G.state), f = fit(b, item), n = preview(b, item); return [partCard(item), h('p', null, `Chiếm ${size} ô balo. Bán cho cô Lan được ${sellPrice(item)} xu.`), h('p', { class: f.ok ? 'delta ' + (n > score(b) ? 'good' : '') : 'warn' }, f.ok ? `Lắp vào ${BIKES[b.id].name}: ${score(b)} → ${n} điểm. ${f.reason ?? ''}` : f.reason), h('div', { class: 'row' }, btn(size <= free ? 'Lấy (E)' : `Thiếu ${size - free} ô`, take, { class: 'main big', disabled: size > free, id: 'lay' }), btn('Để lại', () => this.close(), { class: 'plain big' })), t.bag.length > 0 && [h('h3', null, `Trong balo: ${bagUsed(t.bag)}/${BAG} ô`), t.bag.map(p => partCard(p, btn('Bỏ ra', () => this.act({ type: 'bagDrop', uid: p.uid }, () => this.G.hud()), { class: 'plain' })))]] }, { title: 'Tìm được đồ', cls: 'mid' }); this.key = c => { if (c == 'KeyE' || c == 'Enter') { const e = $('lay'); e && !e.disabled && take() } }
  }
  timeout() {
    return new Promise(done => { const t = this.G.state.trip; if (!t.bag.length) return done(null); let w = t.bag[0].uid; this.open(() => [h('p', { class: 'lead' }, 'Bãi đóng cửa. Bạn chỉ kịp ôm theo một món. Lần sau nhớ về cổng sớm hơn nhé.'), t.bag.map(p => partCard(p, btn(p.uid == w ? 'Giữ món này' : 'Chọn', () => { w = p.uid; this.redraw() }, { 'aria-pressed': p.uid == w }))), btn('Mang về', () => { this.stack = null; this.G.focus = null; this.redraw(); done(w) }, { class: 'main big' })], { title: 'Hết giờ', cls: 'mid', esc: false }) })
  }
  fishing() {
    const G = this.G, f = G.fish = { st: 'aim', pull: 0, bite: 0, ten: 0, pro: 0, hold: false }; let bar, prog
    const cast = async deep => { if (f.st != 'aim') return; f.st = 'cast'; const r = await G.act({ type: 'fishCast', deep, left: G.left }); if (!r || G.fish != f) { f.st = 'aim'; return } f.heavy = r.events[0].heavy; f.st = 'wait'; f.t = 1.6 + Math.random() * 1.8 + (deep ? 1.6 : 0); sfx.splash(); this.redraw() }
    const land = async ok => { f.st = 'end'; f.pull = f.bite = 0; const r = await G.act({ type: 'fishLand', ok, left: G.left }); if (G.fish != f) return; const e = r?.events[0]; f.msg = !e || e.t == 'lost' ? f.why : e.t == 'full' ? `Kéo được ${partName(e.item)} nhưng balo đầy. Món này mất nếu bạn không dọn chỗ.` : e.item ? `${e.good ? 'Linh kiện tốt! ' : ''}${partName(e.item)}, tình trạng ${e.item.cond}%` : e.kind == 'junk' ? `${e.name}. Rác thôi, vứt lại.` : e.kind == 'good' ? `${e.name}! Bán được 50 xu` : `${e.name}. Cất vào túi đồ nhỏ`; if (e?.t == 'full') { f.over = e } e && e.t != 'lost' && e.kind != 'junk' ? (e.good || e.kind == 'good' ? sfx.rare() : sfx.found()) : sfx.no(); this.redraw(); G.hud() }
    const again = () => { if (f.st != 'end') return; f.over = null; f.st = 'aim'; this.redraw() }
    const hit = () => { if (f.st == 'wait') { f.why = 'Kéo sớm quá, chưa có gì dính nam châm.'; land(false) } else if (f.st == 'bite') { f.st = 'reel'; f.ten = 25; f.pro = 0; f.bite = 0; sfx.bolt(); this.redraw() } else if (f.st == 'end') again() }
    G.fishTick = dt => {
      if (f.st == 'wait' && (f.t -= dt) < 0) { f.st = 'bite'; f.t = 1.3; f.bite = f.heavy ? 2 : 1; sfx.beep(); this.redraw() } else if (f.st == 'bite' && (f.t -= dt) < 0) { f.why = 'Chậm tay, món đồ tuột mất rồi.'; land(false) }
      else if (f.st == 'reel') { const H = f.heavy, hold = f.hold || G.input.space; f.j = (f.j ?? 0) - dt; if (f.j < 0) { f.j = .5 + Math.random() * .8; f.jerk = Math.random() * (10 + H * 14) } f.ten += (hold ? 34 + H * 13 + f.jerk : -62) * dt; f.pro += (hold ? 46 / (1 + H * .45) : -5) * dt; f.ten = Math.max(0, f.ten); f.pro = Math.max(0, f.pro); f.pull = hold ? 1 : .3; if (bar) { bar.style.width = Math.min(100, f.ten) + '%'; bar.className = f.ten > 75 ? 'hot' : ''; prog.style.width = Math.min(100, f.pro) + '%' } if (f.ten >= 100) { f.why = 'Dây đứt! Căng quá thì nhả nút ra một chút.'; sfx.snap(); land(false) } else if (f.pro >= 100) land(true) }
    }
    const hold = h('button', { class: 'main big' }, 'Giữ để kéo (Space)'); hold.addEventListener('pointerdown', () => f.hold = true); addEventListener('pointerup', () => f.hold = false)
    this.open(() => { bar = h('i'); prog = h('i'); return [
      f.st == 'aim' || f.st == 'cast' ? [h('p', { class: 'lead' }, 'Thả nam châm ở độ sâu nào?'), h('div', { class: 'row' }, btn('1. Nông: cắn nhanh', () => cast(false), { class: 'main big' }), btn('2. Sâu: chờ lâu, ít rác hơn', () => cast(true), { class: 'main big' }))] : null,
      f.st == 'wait' && [h('p', { class: 'huge' }, 'Chờ dây rung…'), h('p', { class: 'dim' }, 'Thấy dây rung thì bấm Space ngay.'), btn('Kéo', hit, { class: 'plain big' })],
      f.st == 'bite' && [h('p', { class: 'huge shake' }, f.heavy ? 'Rung mạnh! Đồ nặng' : 'Rung nhẹ!'), btn('Hít chặt (Space)', hit, { class: 'main big' })],
      f.st == 'reel' && [h('p', null, 'Kéo lên'), h('div', { class: 'gauge' }, prog), h('p', null, 'Độ căng dây, đầy là đứt'), h('div', { class: 'gauge ten' }, bar), hold],
      f.st == 'end' && [h('p', { class: 'huge' }, f.msg), h('div', { class: 'row' }, f.over && btn('Xem và dọn balo', () => { const o = f.over; this.close(); this.found(o.at, o.item) }, { class: 'main big' }), btn('Câu tiếp (Space)', again, { class: f.over ? 'plain big' : 'main big' }))]] }, { title: () => `Câu nam châm, cần cấp ${G.state.rod}`, cls: 'low', focus: 'fish', onClose: () => { G.fishTick = null; G.fish = null } })
    this.key = c => { if (f.st == 'aim') { if (c == 'Digit1' || c == 'Numpad1') cast(false); if (c == 'Digit2' || c == 'Numpad2') cast(true) } else if (c == 'Space' && f.st != 'reel') hit() }
  }

  // ----- đua -----
  races() {
    this.open(() => { const s = this.G.state; return ['small', 'c150', 'free'].map(id => { const R = RACES[id], why = raceBlock(s, id), r = s.races[id] ?? { best: 0 }; return h('div', { class: 'card' }, h('h3', null, R.name), h('p', null, `2 vòng, 4 xe, mặt đường nhựa. ${R.hint ? `Điểm gợi ý để về nhất: ${R.hint[0]}` : 'Xe nào cũng vào được, đối thủ ngang sức xe bạn đang dùng'}. Xe của bạn: ${score(currentBike(s))}.`), h('p', null, id == 'small' ? `Thưởng lần đầu: nhất ${xu(400)} và 1 linh kiện Hiếm, nhì ${xu(200)}, ba ${xu(100)}.` : id == 'free' ? `Mỗi lần về đích được ${xu(20)}.` : `Thưởng lần đầu về nhất: ${xu(400)}.`), h('p', { class: 'dim' }, r.best ? `Hạng cao nhất: ${r.best}. ${id == 'free' ? '' : 'Đua lại được 20 xu, về nhất có cơ hội rơi linh kiện Hiếm.'}` : 'Chưa đua lần nào.'), why ? h('p', { class: 'warn' }, why) : btn('Vào đua', () => this.G.startRace(id), { class: 'main big' })) }) }, { title: 'Phố Đêm', cls: 'mid' })
  }
  result(o) { return new Promise(done => { const end = v => { this.stack = null; this.key = null; this.redraw(); done(v) }; this.open(() => [h('p', { class: 'rank' }, `Hạng ${o.rank}`), h('p', null, `Thời gian ${fmt(o.time)}, xe ${o.pts} điểm.`), o.lines.map(l => h('p', { class: 'delta good' }, l)), h('p', { class: 'lead' }, o.tip), h('div', { class: 'row' }, btn(o.out ?? 'Về khu phố', () => end('town'), { class: 'main big' }), o.again && btn('Đua lại', () => end('again'), { class: 'plain big' }))], { title: o.title, cls: 'mid', esc: false }); const t = performance.now(); this.key = c => { if (performance.now() - t > 900 && (c == 'Enter' || c == 'KeyE')) end('town') } }) }

  // ----- tạm dừng -----
  menu() {
    let wipe = false; const G = this.G
    this.open(() => [
      btn('Chơi tiếp', () => this.close(), { class: 'main big' }),
      G.demo ? h('div', { class: 'row' }, btn('Chọn xe khác', async () => { this.close(); if (!G.scene.free) await G.go('race', 'thu'); this.demo() }, { class: 'plain big', id: 'm-chon' }), btn('Thoát lái thử', () => G.endDemo(), { class: 'plain big', id: 'm-thoat' })) : G.where != 'race' && btn(`Lái thử cả ${Object.keys(BIKES).length} xe`, () => G.tryOut(), { class: 'plain big', id: 'm-thu' }),
      !G.demo && G.where == 'garage' && G.state.origin && [h('h3', null, 'Mở nhanh'), h('div', { class: 'row' }, btn('Độ xe và kho đồ', () => this.tune(), { class: 'plain', id: 'm-do' }), btn('Mua xe mới', () => this.store(), { class: 'plain', id: 'm-moi' }), btn('Đổi nhân vật', () => G.redress(), { class: 'plain', id: 'm-nv' }), btn('Xe cũ đang bán', () => this.sale(1), { class: 'plain', id: 'm-cu' }), G.state.bikes.length > 1 && btn('Xe của bạn', () => this.mine(0), { class: 'plain', id: 'm-xe' }), (G.state.dock ?? []).map(id => btn(`Nhận ${BIKES[id].name}`, () => { this.close(); G.takeBike(id) }, { class: 'main', id: 'm-nhan' })))], !G.demo && G.where == 'race' && btn('Bỏ cuộc, về khu phố', () => G.quitRace(), { class: 'plain big' }),
      h('div', { class: 'row' }, btn(snd.on ? 'Âm thanh: bật' : 'Âm thanh: tắt', () => { mute(!snd.on); this.redraw() }, { class: 'plain' }), btn(G.pretty ? 'Hình ảnh: đẹp' : 'Hình ảnh: nhẹ máy', () => { G.setPretty(!G.pretty); this.redraw() }, { class: 'plain' })),
      h('h3', null, 'Phím'), h('dl', null, [['W A S D', 'Đi lại hoặc lái xe (phím mũi tên cũng được)'], ['E', 'Nói chuyện, lục đồ, mở bảng'], ['Shift', 'Giữ để chạy nhanh trong phố'], ['Space', 'Phanh gấp, kéo nam châm'], ['Kéo chuột', 'Nhìn quanh'], ['R', 'Về giữa đường khi đua'], ['Esc', 'Đóng bảng, tạm dừng']].map(([a, b]) => [h('dt', null, a), h('dd', null, b)])),
      h('p', { class: 'dim' }, `Game tự lưu trên ${G.saved}.`), !G.demo && G.state.started && btn(wipe ? 'Bấm lần nữa để xoá hết và chơi lại từ đầu' : 'Chơi lại từ đầu', () => { if (!wipe) { wipe = true; this.redraw() } else G.restart() }, { class: 'danger' })], { title: 'Tạm dừng', cls: 'mid' })
  }
}
export const fmt = t => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`
