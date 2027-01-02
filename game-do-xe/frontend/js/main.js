// Ghép mọi phần: vòng lặp hình, phím bấm, chuyển cảnh, cốt truyện.
import { T, makeBike } from './models.js'
import { lights } from './world.js'
import { makeDecor, setCamera } from './decor.js'
import { connect, RuleError } from './api.js'
import { UI, $, fmt } from './ui.js'
import { Garage, Town, Yard, Race, CAST } from './scenes.js'
import { STARTERS, BIKES, brakeQuestDone, currentBike, partName, score, ready, demoBike } from '../backend/rules.js'
import { sfx, wake, rev } from './sound.js'

const re = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); re.shadowMap.enabled = true; re.shadowMap.type = T.PCFSoftShadowMap
$('stage').prepend(re.domElement); re.domElement.setAttribute('aria-label', 'Cảnh game 3D')
const cam = new T.PerspectiveCamera(50, 1, .1, 320), KIND = { garage: Garage, town: Town, yard: Yard, race: Race }, made = {}
const keys = new Set(), input = { x: 0, y: 0, brake: 0, e: false, space: false, drag: false, dx: 0, dy: 0 }
const DEFAULT = { hair: 'nhon', hairC: 0x181d2e, skin: 0xf9cdb0, outfit: 'mu', top: 0x23252c, helmet: 'kin', dang: 'nam' }

const G = self.GARA = {
  re,   state: null, input, focus: null, where: '', scene: null, pick: 0, left: null, holding: 0, saved: '', pretty: true, fish: null, fishTick: null,
  async act(a) {
    if (G.waiting) await G.waiting
    const job = (async () => { try { const r = await G.back.act(a); G.state = r.state; G.hud(); return r } catch (e) { sfx.no(); G.ui.toast(e instanceof RuleError ? e.message : 'Chưa lưu được. Kiểm tra cửa sổ máy chủ game còn mở không.', 'bad'); return null } })()
    G.waiting = job; const r = await job; if (G.waiting == job) G.waiting = null; return r
  },
  hud() { G.ui.hud() },
  // Ảnh nhỏ của xe cho cửa hàng, mỗi màu xe chụp một lần rồi giữ lại.
  thumb(id, paint) {
    const key = id + (paint ?? ''); G.thumbs ??= {}; if (G.thumbs[key]) return G.thumbs[key]
    if (!G.photo) { G.photo = new T.WebGLRenderer({ antialias: true, alpha: true }); G.photo.setSize(440, 220, false); G.photo.outputEncoding = re.outputEncoding }
    const c = new T.PerspectiveCamera(26, 2, .1, 50), sc = new T.Scene(), g = makeBike(id, paint); lights(sc, { a: .6, s: .65, dir: [6, 12, 14] }); sc.add(g); const m = new T.Box3().setFromObject(g).getCenter(new T.Vector3()); c.position.set(m.x + 1, m.y + .5, m.z + 3.5); c.lookAt(m); G.photo.render(sc, c)
    return G.thumbs[key] = G.photo.domElement.toDataURL()
  },
  // Ảnh nhỏ của một món trang trí, dùng chung máy chụp với ảnh xe.
  decorThumb(t) {
    const key = 'd-' + t; G.thumbs ??= {}; if (G.thumbs[key]) return G.thumbs[key]; G.photo || G.thumb('bopho')
    const c = new T.PerspectiveCamera(26, 2, .1, 80), sc = new T.Scene(), g = makeDecor({ t, x: 0, z: 0, r: 0 }); lights(sc, { a: .6, s: .65, dir: [6, 12, 14] }); sc.add(g); const b = new T.Box3().setFromObject(g), m = b.getCenter(new T.Vector3()), q = b.getSize(new T.Vector3()), d = Math.max(q.y, q.x / 1.9, q.z / 1.5) * 2.3 + q.z / 2 + .5; c.position.set(m.x + d * .32, m.y + d * (q.y < .2 ? .9 : .28), m.z + d * .93); c.lookAt(m); G.photo.render(sc, c)
    return G.thumbs[key] = G.photo.domElement.toDataURL()
  },
  setPretty(p) { G.pretty = p; try { localStorage.setItem('gara-hinh', p ? '1' : '0') } catch { } size() },
  async go(name, ...more) {
    if (G.moving) return; G.moving = true; const from = G.where; $('fade').classList.add('on'); $('fadeText').textContent = { garage: 'Gara chú Bảy', town: 'Khu phố', yard: 'Bãi Phế Liệu', race: 'Phố Đêm' }[name]
    await pause(made[name] ? 260 : 380); G.scene?.exit(); G.ui.raceHud(null); G.ui.timer(null); made[name] ??= new KIND[name](G); cam.clearViewOffset(); G.where = name; G.scene = made[name]; G.focus = null; G.scene.shot = false; cam.fov = name == 'garage' ? 42 : 52; cam.updateProjectionMatrix(); G.scene.enter(from, ...more); G.hud(); G.moving = false; $('fade').classList.remove('on')
  },

  // ----- bắt đầu -----
  async intro() {
    const look = { ...DEFAULT }; G.state = { ...G.state, look, bikes: [], origin: null, trips: 0 }; await G.go('garage'); const dress = () => { G.state.look = look; const o = G.scene.w, p = { x: o.x, z: o.z, h: o.h }; G.scene.enter(); Object.assign(G.scene.w, p) }
    Object.assign(G.scene.w, { x: .2, z: 2.2, h: Math.PI / 2 - .1 }); $('title').hidden = false
    G.ui.creator(look, dress, async name => {
      $('title').hidden = true; if (!await G.act({ type: 'newGame', name, look })) return; G.scene.enter(); G.focus = 'intro'
      await G.ui.ask('Cô Lan', `${name} đó hả? Chú Bảy đi mấy tháng nay không tin tức gì. Chú dặn cô giao lại cho con cái gara này, với 200 xu để xoay xở.`)
      await G.ui.ask('Mảnh giấy của chú Bảy', '“Xe nào cũng cứu được, miễn là còn người chịu đi tìm đồ.”')
      await G.ui.ask('Cô Lan', 'Chú để lại ba chiếc. Cũ thiệt, mà máy còn nổ. Con chọn một chiếc đi, hai chiếc kia cô giữ giùm.')
      G.pick = 0; G.ui.choose(i => { G.pick = i; sfx.tap() }, async id => { if (!await G.act({ type: 'chooseBike', id })) return; G.ui.close(); G.scene.refresh(); sfx.win(); G.ui.toast(`${BIKES[id].name} là xe gốc của bạn`, 'good'); G.focus = 'intro'; await G.ui.ask('Cô Lan', 'Xe này mà lên đồ thì khỏi chê. Ra phố kiếm bác Tư đi, bác đang tìm người đua đó. Tới chữ RA PHỐ rồi bấm E nghen.'); G.focus = null; G.hud() })
    })
  },
  // đổi dáng nhân vật giữa chừng, chỉ trong gara
  redress() {
    const look = { ...G.state.look }, w = G.scene.w, old = { x: w.x, z: w.z, h: w.h }, put = o => { G.state.look = look; G.scene.enter(); Object.assign(G.scene.w, o) }; G.ui.close(); put({ x: .2, z: 2.2, h: Math.PI / 2 - .1 })
    G.ui.creator(look, () => put({ x: .2, z: 2.2, h: Math.PI / 2 - .1 }), async () => { await G.act({ type: 'setLook', look }); put(old); G.focus = null; G.hud() }, true)
  },
  restart() { G.ui.close(); G.back.act({ type: 'newGame', name: 'Bạn', look: DEFAULT }).then(r => { G.state = { ...r.state, started: false }; for (const k in made) delete made[k]; G.intro() }) },
  swapBike(id) { G.act({ type: 'setBike', id }).then(r => { if (r) { rev(id); G.scene.refresh(); G.ui.toast(`Đang dùng ${BIKES[id].name}`) } }) },
  async takeBike(id) {
    if (!await G.act({ type: 'takeBike', id })) return; sfx.win(); G.scene.refresh()
    if (await G.ui.ask('Anh giao xe', `${BIKES[id].name} mới tinh của bạn đây. Lấy ra dùng luôn không?`, [['yes', 'Dùng xe này luôn'], ['no', 'Để trong gara']]) == 'yes') G.swapBike(id)
  },
  leaveGarage() { if (!ready(currentBike(G.state))) G.ui.toast('Xe thiếu động cơ hoặc bộ nồi, chưa đua được.'); G.go('town') },

  // ----- lái thử: mở sẵn mọi xe, không đụng tới tiến trình đang chơi -----
  demo: null, laps: {}, demoKey: () => G.demo && G.demo.current + G.demo.lvl,
  async start() {                                         // màn hình chọn lúc mở game
    if (!G.state.origin) Object.assign(G.scene.w, { x: .2, z: 2.2, h: Math.PI / 2 - .1 }); $('title').hidden = false; $('hud').hidden = true; const v = await G.ui.start(); $('title').hidden = true; if (v == 'thu') return G.tryOut(); if (!G.state.origin) return G.intro(); G.hud()
  },
  async tryOut() { if (G.moving) return; G.ui.close(); G.demo = { look: G.state.look ?? { ...DEFAULT }, from: G.where, lvl: 1 }; G.setDemo('noxaris'); await G.go('race', 'thu'); G.ui.demo() },
  setDemo(id, lvl = G.demo.lvl) { const d = G.demo; Object.assign(d, { current: id, lvl, bikes: [demoBike(id, lvl)] }); if (G.where == 'race') G.scene.swap(); G.hud() },
  nextDemo(d) { const l = G.ui.demoList(), id = l[(l.indexOf(G.demo.current) + d + l.length) % l.length]; G.setDemo(id); return id },
  lapDone(t) { const k = G.demoKey(), b = G.laps[k]; if (!b || t < b) { G.laps[k] = t; G.ui.toast(`${b ? 'Kỷ lục mới' : 'Vòng đầu tiên'} của ${BIKES[G.demo.current].name}: ${fmt(t)}`, 'good') } else G.ui.toast(`Xong một vòng: ${fmt(t)}`) },
  async endDemo() { const to = G.demo.from; G.ui.close(); G.demo = null; await G.go(to); if (!G.state.origin) G.start() },

  // ----- nhân vật -----
  async say(id, ...lines) { G.focus = id; for (const l of lines) await G.ui.ask(CAST[id].name, l); G.focus = null },
  async talk(id) {
    const s = G.state, q = s.quests, ask = (t, o) => G.ui.ask(CAST[id].name, t, o); G.focus = id; sfx.tap(); const bye = () => { G.focus = null; G.hud() }
    if (id == 'tu') {
      if (!s.trial) { if (!ready(currentBike(s))) { await ask('Xe chưa nổ máy được thì đua gì con. Về lắp đủ động cơ với bộ nồi rồi ra đây.'); return bye() } await ask('Muốn vào giải hả? Cho bác thấy cái xe chạy nổi đã.'); if (await ask('Chạy thử một vòng Phố Đêm với mấy đứa kia. Về hạng mấy cũng được, miễn là về tới.', [['go', 'Chạy thử luôn'], ['no', 'Để lát nữa']]) == 'go') return G.startRace('trial'); return bye() }
      if (q.brake == 'new') { await ask('Xe chạy được, mà phanh cùi quá con ơi. Vào cua là thấy run rồi.'); if (await ask('Vô Bãi Phế Liệu ở cuối đường kiếm bộ phanh tốt hơn, lắp vào rồi quay lại. Bác cho vé giải Phố Đêm.', [['yes', 'Con đi liền'], ['no', 'Để con nghĩ']]) == 'yes') { await G.act({ type: 'acceptQuest', id: 'brake' }); G.ui.toast('Nhiệm vụ mới: tìm phanh tốt hơn', 'good') } return bye() }
      if (q.brake == 'active') { if (brakeQuestDone(s)) { await G.act({ type: 'claimQuest', id: 'brake' }); sfx.win(); await ask('Đó, phanh vầy mới gọi là phanh! Cầm lấy vé giải nhỏ Phố Đêm nè.'); await ask('Cổng đua ở cuối ngõ bên cạnh bác. Trong ba hạng đầu là có xu.'); G.ui.toast('Nhận vé giải nhỏ Phố Đêm', 'good') } else await ask(s.store.some(p => p.type == 'brake') ? 'Có phanh trong kho rồi thì về gara, tới bàn độ xe mà lắp vô.' : 'Bãi Phế Liệu ở cuối đường phía đông. Lục mấy chỗ có tia sáng vàng đó.'); return bye() }
      const b = s.races.small.best; await ask(!b ? 'Có vé rồi thì vô cổng Phố Đêm đi, còn chờ gì nữa.' : b > 1 ? `Hạng ${b} là khá rồi. Muốn về nhất thì độ xe lên cỡ 170 điểm nghen.` : 'Nhất Phố Đêm rồi ha! Giải vừa ở Bến Cảng bác đang chuẩn bị, bản sau sẽ mở.'); return bye()
    }
    if (id == 'lan') {
      if (q.lan == 'ready') { await G.act({ type: 'claimQuest', id: 'lan' }); sfx.coin(); G.ui.toast('+50 xu', 'good'); await ask('Ba món luôn hả, giỏi quá! Cô gửi 50 xu nè.') }
      hello = s.trips ? 'Ba chiếc trên bục ở gara là cô dắt tới đó, cứ vài bữa cô đổi xe khác. Muốn xe mới thì đặt trên máy tính.' : 'Cần mua bán gì con? Tìm được đồ thì đem đây cô coi.'
      const v = await ask(hello, [['shop', 'Mua bán'], ...(G.state.quests.lan == 'new' ? [['q', 'Cô có việc gì không?']] : []), ['no', 'Con chào cô']]); if (v == 'shop') return G.ui.shop(G.state.store.length ? 'ban' : 'mua')
      if (v == 'q' && await ask('Con mang về 3 món bất kỳ trong một chuyến, cô thưởng 50 xu.', [['yes', 'Con nhận'], ['no', 'Để sau']]) == 'yes') { await G.act({ type: 'acceptQuest', id: 'lan' }); G.ui.toast('Nhận việc: mang về 3 món trong một chuyến', 'good') } return bye()
    }
    if (id == 'tin') {
      const t = s.tin, w = partName({ ...t.want, cond: 100 }); if (t.st == 'done') { await ask('Em đủ đồ rồi. Anh đi tìm đồ chuyến nữa rồi ghé, em có đơn mới.'.replace('Anh đi', 'Đi')); return bye() }
      if (t.st == 'new') { if (await ask(`Em cần ${w.toLowerCase()}, tình trạng từ 70%. Em trả cao hơn cô Lan nhiều.`, [['yes', 'Nhận đơn'], ['no', 'Để sau']]) != 'yes') return bye(); await G.act({ type: 'acceptTin' }) } return G.ui.order()
    }
    const r = s.races.small.best; await ask(!r ? 'Xe đó mà chạy được một vòng là mừng rồi.' : r > 1 ? `Hạng ${r} hả? Chưa đủ làm tôi lo đâu.` : 'Nhất giải nhỏ rồi à? Được đấy. Nhưng đường Đồi Đất là chuyện khác.'); await ask('Tôi cũng đang tìm chú Bảy. Có tin gì thì báo tôi một tiếng.'); bye()
  },

  // ----- bãi phế liệu -----
  async enterYard() { if (!G.state.trial) return G.ui.toast('Gặp bác Tư chạy thử xe trước đã.'); if (!G.state.trip && !await G.act({ type: 'tripStart' })) return; G.left = G.state.trip.left; await G.go('yard'); if (!G.state.trips) G.ui.toast('Bạn có 5 phút. Tới chỗ có tia sáng vàng, giữ E để lục.') },
  async search(at) { const r = await G.act({ type: 'tripSearch', at, left: G.left }); if (r) G.ui.found(at, r.state.trip.spots.find(x => x.at == at).item) },
  async endTrip(timeout) { if (G.ending) return; G.ending = true; try { let keep; if (timeout) { G.ui.close(); keep = await G.ui.timeout() } const r = await G.act({ type: 'tripEnd', timeout: !!timeout, keep }); if (!r) return; G.left = null; const e = r.events.find(e => e.t == 'trip'); await G.go('town'); G.ui.toast(e.n ? `Mang về ${e.n} món. Đồ đã vào kho ở gara.` : 'Chuyến này về tay không.', e.n ? 'good' : ''); if (r.events.some(e => e.t == 'quest')) G.ui.toast('Đủ 3 món rồi, gặp cô Lan nhận 50 xu', 'good'); for (const d of r.events) if (d.t == 'deliver') G.ui.toast(`${BIKES[d.id].name} đã giao tới khu nhận xe ở gara`, 'good'); if (e.sale) G.ui.toast('Khu trưng bày ở gara vừa đổi ba chiếc xe khác', 'good') } finally { G.ending = false } },

  // ----- đua -----
  async startRace(id) { const r = await G.act({ type: 'raceStart', id }); if (!r) return; G.raceId = id; G.ui.close(); G.focus = null; await G.go('race', id) },
  quitRace() { G.ui.close(); G.act({ type: 'raceQuit' }); G.go('town') },
  async finish(rank, time) {
    if (G.demo) { G.ui.big(`Hạng ${rank}`); await pause(1900); $('raceHud').hidden = true; const v = await G.ui.result({ rank, time, pts: score(currentBike(G.demo)), lines: [], tip: 'Đua thử không cộng xu và không làm mòn xe của bạn.', title: 'Đua thử xong', again: true, out: 'Chọn xe khác' }); await G.go('race', v == 'again' ? 'free' : 'thu'); if (v != 'again') G.ui.demo(); return }
    const id = G.raceId, pts = score(currentBike(G.state)); G.ui.big(`Hạng ${rank}`); const r = await G.act({ type: 'raceFinish', rank }); await pause(1900); const ev = r?.events ?? [], lines = ev.map(e => e.t == 'prize' ? `+${e.n} xu${e.again ? ' tiền đua lại' : ''}` : e.t == 'rare' ? 'Nhận 1 linh kiện Hiếm! Về gara để chọn.' : e.t == 'deliver' ? `${BIKES[e.id].name} đã giao tới khu nhận xe ở gara` : '').filter(Boolean); if (lines.length) ev.some(e => e.t == 'rare') ? sfx.rare() : sfx.coin(); $('raceHud').hidden = true
    const tip = id == 'trial' ? 'Chạy tới đích là được rồi. Về gặp bác Tư nhé.' : rank == 1 ? id == 'small' ? 'Phố Đêm là của bạn! Lắp thử linh kiện Hiếm rồi đua tiếp xem xe khác thế nào.' : 'Bạn đã thắng mọi giải trong bản chơi thử này.' : 'Vào cua nhớ nhả ga sớm. Độ thêm điểm thì xe chạy nhanh hơn thấy rõ.'
    const v = await G.ui.result({ rank, time, pts, lines, tip, title: id == 'trial' ? 'Chạy thử xong' : 'Kết quả', again: id != 'trial' }); if (v == 'again') return G.startRace(id); G.go('town')
  },
  pressE() { const s = G.near; if (!s || G.ui.busy || G.focus || G.moving || s.hold) return; G.ui.prompt(null); wake(); s.run() },
}
G.ui = new UI(G)
// Chụp xe nền trong suốt để in lên poster: 0 nhìn hơi chéo, 1 nhìn ngang.
setCamera((id, side) => { G.photo || G.thumb(id); const r = G.photo, c = new T.PerspectiveCamera(26, 1.5, .1, 50), sc = new T.Scene(), g = makeBike(id); lights(sc, { a: .6, s: .65, dir: [6, 12, 14] }); sc.add(g); const m = new T.Box3().setFromObject(g).getCenter(new T.Vector3()); c.position.set(m.x + (side ? .5 : 1.5), m.y + (side ? .35 : .55), m.z + (side ? 3.9 : 3.6)); c.lookAt(m); r.setSize(720, 480, false); r.render(sc, c); const q = document.createElement('canvas'); q.width = 720; q.height = 480; q.getContext('2d').drawImage(r.domElement, 0, 0); r.setSize(440, 220, false); return q })
const pause = ms => new Promise(r => setTimeout(r, ms))

// ----- phím và chuột -----
const axis = () => { const k = (...c) => c.some(c => keys.has(c)) ? 1 : 0; input.y = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown'); input.x = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft'); input.brake = input.space = k('Space'); input.run = k('ShiftLeft', 'ShiftRight') }
addEventListener('keydown', e => {
  if (e.target.matches?.('input')) { if (e.code == 'Enter') $('start')?.click(); return } if (e.ctrlKey || e.metaKey || e.altKey) return; wake()
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) { if (!(G.ui.stack && e.target.matches?.('button') && e.code == 'Space' && G.focus != 'fish')) e.preventDefault() }
  if (e.repeat) return; keys.add(e.code); axis(); if (e.code == 'KeyE') input.e = true
  if (G.moving) return
  if (G.ui.key) { if (e.code == 'Enter' && e.target.matches?.('button')) { if (!G.ui.dialog) return } e.preventDefault(); const before = G.ui.key; before(e.code); if (G.ui.dialog || e.code != 'Escape') return }
  if (e.code == 'Escape') { if (G.ui.stack) { if (G.ui.stack.esc) G.ui.close() } else if (!G.focus && (G.state?.origin || G.demo)) G.ui.menu(); return }
  if (G.ui.busy || G.focus) return; if (G.demo && G.scene.free) { const d = { KeyQ: -1, KeyE: 1 }[e.code]; if (d) { const b = BIKES[G.nextDemo(d)]; sfx.tap(); G.ui.toast(`${b.name}, ${b.cc} cc`) } if (e.code == 'KeyC') G.ui.demo() }
  if (e.code == 'KeyE') G.pressE(); if (e.code == 'KeyB' && G.where == 'garage' && G.state.origin) G.ui.edit(); if (e.code == 'KeyR' && G.where == 'race' && G.scene.time > 0 && !G.scene.done) G.scene.reset()
})
addEventListener('keyup', e => { keys.delete(e.code); axis(); if (e.code == 'KeyE') input.e = false })
addEventListener('blur', () => { keys.clear(); axis(); input.e = false; input.drag = false; if (G.where == 'race' && !G.ui.busy && !G.moving && !G.scene.done) G.ui.menu() })
const grab = (kind, e) => G.focus == 'edit' && G.scene.pointer(kind, e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2, cam)
re.domElement.addEventListener('pointerdown', e => { wake(); document.activeElement?.blur?.(); input.held = grab('down', e); if (G.focus == 'edit') G.ui.redraw(); input.drag = !input.held; re.domElement.setPointerCapture(e.pointerId); document.activeElement?.blur?.() }); re.domElement.addEventListener('pointermove', e => { if (input.held) grab('move', e); else if (input.drag) { input.dx += e.movementX; input.dy += e.movementY } }); re.domElement.addEventListener('wheel', e => { if (G.focus == 'edit') { e.preventDefault(); input.zoom = (input.zoom ?? 0) + e.deltaY * (e.deltaMode ? 33 : 1); input.mx = e.clientX / innerWidth * 2 - 1; input.my = 1 - e.clientY / innerHeight * 2 } }, { passive: false }); for (const t of ['pointerup', 'pointercancel']) re.domElement.addEventListener(t, e => { input.drag = false; if (input.held && grab('up', e)) G.ui.moved?.(); input.held = false })

// ----- vòng lặp -----
let scale = 1; function size() { const w = innerWidth, h = innerHeight; if (!w || !h) return; re.setPixelRatio((G.pretty ? Math.min(devicePixelRatio, 2) : 1) * (G.pretty ? scale : .8)); re.shadowMap.enabled = G.pretty; re.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix() }
addEventListener('resize', size); try { G.pretty = localStorage.getItem('gara-hinh') != '0' } catch { } size()
let last = 0, slow = 0, frames = 0
function frame(ms) {
  const raw = (ms - last) / 1000, dt = Math.min(.1, Math.max(.001, raw)); last = ms; if (!G.scene || G.moving) return
  // Máy chậm thì tự giảm độ nét, không giảm tốc độ game.
  if (raw < .5 && !document.hidden) { frames++; slow += raw; if (frames == 90) { if (slow / frames > .03 && scale > .55 && G.pretty) { scale -= .15; size() } frames = slow = 0 } }
  G.fishTick?.(dt); const me = G.scene.update(dt, cam, input); input.dx = input.dy = input.zoom = 0
  if (G.where == 'yard' && G.state.trip && !G.ending) { if (!G.ui.busy || G.focus == 'fish') G.left -= dt; G.ui.timer(Math.max(0, G.left)); if (G.left <= 0) G.endTrip(true) }
  const s = G.near = G.ui.busy || G.focus || G.ending || !G.state.origin ? null : G.scene.nearest(me); if (s?.hold) { if (input.e && !G.held) { G.holding = Math.min(1, G.holding + dt / s.hold); if (G.holding >= 1) { G.holding = 0; G.held = true; s.run() } } else { G.holding = 0; if (!input.e) G.held = false } } else { G.holding = 0; if (!input.e) G.held = false }
  $('keys').hidden = G.ui.busy || !!G.focus; G.ui.prompt(s?.label, G.holding); pointer(me); re.render(G.scene.sc, cam)
}
const v3 = new T.Vector3(); function pointer(me) {                     // mũi tên ở mép màn hình chỉ về chỗ cần tới
  const e = $('arrow'), a = G.scene.aim; if (!a || G.ui.busy || G.focus) { e.hidden = true; return } const d = Math.hypot(a.x - me.x, a.z - me.z); v3.set(a.x, 2.2, a.z).project(cam); const back = v3.z > 1, W = innerWidth, H = innerHeight; let x = v3.x, y = v3.y; if (back) { x = -x; y = -Math.abs(y) - 1 } const off = back || Math.abs(x) > .92 || Math.abs(y) > .85; e.hidden = !off || d < 5; if (e.hidden) return; const m = Math.max(Math.abs(x) / .88, Math.abs(y) / .72); x /= m; y /= m; e.style.transform = `translate(${(x + 1) / 2 * W}px,${(1 - y) / 2 * H}px)`; $('arrowI').style.transform = `rotate(${Math.atan2(-y * H, x * W)}rad)`; $('arrowT').textContent = Math.round(d) + ' m'
}

async function boot() {
  await Promise.race([document.fonts?.load('800 40px "Baloo 2"', 'GARA ĐỒ ĐUA PHỐ ĐÊM') ?? 0, pause(2500)]).catch(() => { }); G.back = await connect(); G.state = G.back.state; G.saved = G.back.where
  const cu = G.state.started && G.state.origin && !G.state.look?.v; if (cu) await G.act({ type: 'setLook', look: { ...DEFAULT, helmet: G.state.look?.helmet } }) // bản lưu từ trước khi đổi nhân vật
  const moi = !G.state.started || !G.state.origin; if (moi) { G.state = { ...G.state, look: { ...DEFAULT }, bikes: [], origin: null, trips: 0 }; await G.go('garage') } else if (G.state.trip) { G.left = G.state.trip.left; await G.go('yard') } else { if (!G.state.sale || !G.state.show) await G.act({ type: 'setLook', look: G.state.look }); await G.go('garage') }
  $('boot').remove(); re.setAnimationLoop(frame); G.start(); if (cu) G.ui.toast('Nhân vật đã đổi sang kiểu mới. Muốn chỉnh thì bấm Tạm dừng, Đổi nhân vật.')
}
boot().catch(e => { console.error(e); $('bootText').textContent = 'Máy này chưa mở được game. Hãy thử trình duyệt Chrome hoặc Edge bản mới.' })
