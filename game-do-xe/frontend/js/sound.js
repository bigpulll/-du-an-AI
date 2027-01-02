// Âm thanh tạo bằng trình duyệt, không cần file ngoài. Chỉ bật sau khi người chơi bấm phím hoặc chuột.
let ac, master, eng, skid
export const snd = { on: true }
try { snd.on = localStorage.getItem('gara-am') != '0' } catch { }
export function wake() {
  if (ac) { if (ac.state == 'suspended') ac.resume().catch(() => { }); return }
  const C = self.AudioContext || self.webkitAudioContext; if (!C) return
  try {
    ac = new C(); master = ac.createGain(); master.gain.value = snd.on ? .5 : 0; master.connect(ac.destination)
    eng = bench(ac, master)
    const b = ac.createBuffer(1, ac.sampleRate, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    const s = ac.createBufferSource(), sf = ac.createBiquadFilter(), sg = ac.createGain(); s.buffer = b; s.loop = true; sf.type = 'bandpass'; sf.frequency.value = 1500; sf.Q.value = 3; sg.gain.value = 0; s.connect(sf); sf.connect(sg); sg.connect(master); s.start(); skid = sg
  } catch { ac = null }
}
export function mute(on) { snd.on = on; try { localStorage.setItem('gara-am', on ? '1' : '0') } catch { } if (ac) master.gain.setTargetAtTime(on ? .5 : 0, ac.currentTime, .05) }
/* ---------- tiếng máy: mỗi xe một giọng ---------- */
// fire: góc nổ của từng xi lanh trong một chu kỳ 720 độ, hai thì nổ gấp đôi. idle, red: vòng tua không tải và tối đa. gear: số cấp.
// body, pipe: hai dải cộng hưởng của thân máy và ống pô (Hz). rasp: độ gằn. hiss: tiếng gió pô. whine: tiếng rít bánh răng. lope: nhịp bập bùng. vol: độ lớn.
export const VOICE = {
  bopho: { fire: [0], idle: 1500, red: 7000, gear: 3, body: 190, pipe: 620, rasp: .5, hiss: .1, whine: 0, lope: .1, vol: .8 },
  drimora: { fire: [0], idle: 1350, red: 6400, gear: 4, body: 150, pipe: 430, rasp: .25, hiss: .05, whine: .05, lope: .06, vol: .75 },
  mokko: { fire: [0], idle: 1900, red: 8600, gear: 4, body: 260, pipe: 980, rasp: 1.1, hiss: .18, whine: 0, lope: .22, vol: .8 },
  socl: { fire: [0], idle: 1600, red: 8800, gear: 4, body: 210, pipe: 760, rasp: 1.4, hiss: .14, whine: .04, lope: .08, vol: .85 },
  traucon: { fire: [0], idle: 1200, red: 6000, gear: 4, body: 120, pipe: 340, rasp: .7, hiss: .08, whine: 0, lope: .2, vol: .95 },
  tiachop: { fire: [0], idle: 1500, red: 10500, gear: 5, body: 180, pipe: 880, rasp: 2.2, hiss: .2, whine: .08, lope: .06, vol: .9 },
  rexaro: { fire: [0, 360], idle: 1700, red: 9500, gear: 5, body: 330, pipe: 1350, rasp: 2.6, hiss: .34, whine: 0, lope: .35, vol: .8, two: 1 },
  denui: { fire: [0], idle: 1400, red: 8200, gear: 5, body: 140, pipe: 560, rasp: 2.9, hiss: .24, whine: 0, lope: .16, vol: 1 },
  corvano: { fire: [0], idle: 1450, red: 9800, gear: 6, body: 130, pipe: 500, rasp: 1.2, hiss: .1, whine: .1, lope: .05, vol: .9 },
  xavior: { fire: [0], idle: 1250, red: 8600, gear: 6, body: 100, pipe: 290, rasp: 1.7, hiss: .12, whine: 0, lope: .14, vol: 1 },
  nomado: { fire: [0, 450], idle: 1000, red: 6400, gear: 5, body: 90, pipe: 240, rasp: 1.5, hiss: .1, whine: 0, lope: .2, vol: 1 },
  shinobyx: { fire: [0, 180], idle: 1400, red: 12000, gear: 6, body: 200, pipe: 820, rasp: 1.8, hiss: .16, whine: .25, lope: .03, vol: .85 },
  ronaro: { fire: [0, 180, 360, 540], idle: 1100, red: 9500, gear: 6, body: 160, pipe: 460, rasp: 1.2, hiss: .12, whine: .16, lope: .05, vol: .9 },
  zarok: { fire: [0, 180, 360, 540], idle: 1200, red: 11000, gear: 6, body: 220, pipe: 980, rasp: 2.4, hiss: .18, whine: .3, lope: .02, vol: .85 },
  rong: { fire: [0, 270, 450, 540], idle: 1250, red: 12500, gear: 6, body: 130, pipe: 640, rasp: 2.8, hiss: .2, whine: .22, lope: .04, vol: .9 },
  noxaris: { fire: [0, 90, 290, 380], idle: 1300, red: 13000, gear: 6, body: 110, pipe: 1150, rasp: 3.4, hiss: .26, whine: .4, lope: .03, vol: .9 },
  baronik: { fire: [0, 405], idle: 720, red: 4800, gear: 5, body: 65, pipe: 165, rasp: 2.2, hiss: .1, whine: 0, lope: .3, vol: 1.15 },
}
const CYCLES = 12, REF = 3000
// Một vòng lặp gồm nhiều chu kỳ nổ ở 3000 vòng/phút, mỗi nhát nổ mạnh nhẹ khác nhau một chút cho giống máy thật.
export function loop(id, rate) {
  const q = VOICE[id], n = Math.round(rate * 120 / REF), d = new Float32Array(n * CYCLES); let r = 7 + id.length * 13
  const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647, L = q.two ? .1 : .16
  for (let c = 0; c < CYCLES; c++) q.fire.forEach((a, i) => {
    const at = Math.round((c + a / 720) * n), amp = (1 - q.lope * rnd() * (c % 3 == 1 ? 2.2 : 1)) * (i % 2 ? .82 : 1), len = n * L
    for (let j = 0; j < len * 3; j++) { const t = j / len, k = (at + j) % d.length; d[k] += amp * (Math.min(1, t * 9) * Math.exp(-t * 5) - .32 * Math.exp(-((t - 1.15) ** 2) * 9) + q.hiss * (rnd() * 2 - 1) * Math.exp(-t * 2)) }
  })
  let m = 0, avg = 0; for (const v of d) avg += v; avg /= d.length; for (let i = 0; i < d.length; i++) { d[i] -= avg; m = Math.max(m, Math.abs(d[i])) } for (let i = 0; i < d.length; i++) d[i] /= m
  return d
}
// Vòng tua theo tốc độ 0..1: mỗi cấp số kéo từ giữa lên gần tối đa rồi tụt xuống khi sang số.
export function rpm(id, v, gas = 0) { const q = VOICE[id], x = Math.min(.999, Math.max(0, v)) * q.gear, g = Math.floor(x), f = x - g, top = q.red * (.93 + .07 * g / q.gear), low = g ? top * (.5 + .22 * g / q.gear) : q.idle; return Math.max(q.idle, low + (top - low) * f) + gas * (g ? .02 : .12) * q.red }
export function bench(C, out) {
  const body = C.createBiquadFilter(), pipe = C.createBiquadFilter(), sh = C.createWaveShaper(), lp = C.createBiquadFilter(), hp = C.createBiquadFilter(), g = C.createGain(), w = C.createOscillator(), wg = C.createGain()
  body.type = pipe.type = 'peaking'; body.Q.value = 1.3; body.gain.value = 9; pipe.Q.value = 1.8; pipe.gain.value = 20; hp.type = 'highpass'; hp.frequency.value = 75; lp.type = 'lowpass'; g.gain.value = 0; w.type = 'triangle'; wg.gain.value = 0
  body.connect(pipe); pipe.connect(sh); sh.connect(lp); lp.connect(hp); hp.connect(g); w.connect(wg); wg.connect(g); g.connect(out); w.start()
  const B = { C, id: '', g, all: [lp.frequency, w.frequency, wg.gain], set(id) {
    if (B.id == id) return; B.id = id; const q = VOICE[id], t = C.currentTime, d = loop(id, C.sampleRate), b = C.createBuffer(1, d.length, C.sampleRate); b.copyToChannel(d, 0); if (B.src) B.src.stop(); const s = B.src = C.createBufferSource(); s.buffer = b; s.loop = true; s.connect(body); s.start()
    body.frequency.setValueAtTime(q.body, t); pipe.frequency.setValueAtTime(q.pipe, t); const c = new Float32Array(513), k = 1.2 + q.rasp * 1.4; for (let i = 0; i < 513; i++) { const x = i / 256 - 1; c[i] = Math.tanh(x * k * 1.5) / Math.tanh(k * 1.5) } sh.curve = c
  }, run(n, gas, loud, t, lag = .05) { const q = VOICE[B.id]; B.src.playbackRate.setTargetAtTime(n / REF, t, lag); lp.frequency.setTargetAtTime(q.pipe * 2.2 + 700 + n * .2 + gas * (1200 + q.rasp * 700), t, lag); w.frequency.setTargetAtTime(n / 60 * 11, t, lag); wg.gain.setTargetAtTime(q.whine * .09 * n / q.red, t, lag); g.gain.setTargetAtTime(loud * q.vol * (.09 + gas * .08 + .05 * n / q.red), t, lag) } }
  return B
}
let demo = 0
const clear = (B, t) => { for (const p of [B.g.gain, B.src?.playbackRate, ...B.all]) p?.cancelScheduledValues(t) }
// v: tốc độ 0..1, gas 0..1, id: mẫu xe
export function engine(on, v = 0, gas = 0, id = 'bopho') { if (!ac) return; const t = ac.currentTime; if (demo > t) { clear(eng, t); demo = 0 } if (!on) { eng.g.gain.setTargetAtTime(0, t, .06); return } eng.set(id); eng.run(rpm(id, v, gas), gas, 1, t) }
// Nghe thử: nổ máy, để không tải, rồi lên ga hai lần.
export function rev(id, B = eng, t = B?.C.currentTime) {
  if (!B) return 0; const q = VOICE[id], at = (s, n, gas, lag = .09) => B.run(q.idle + (q.red - q.idle) * n, gas, 1.5, t + s, lag); clear(B, t); B.set(id); demo = B == eng ? t + 3.9 : 0
  at(.05, 0, .1, .04); at(.75, .5, .8, .12); at(1.15, .04, 0, .16); at(1.75, .92, 1, .2); at(2.5, .02, 0, .24); B.g.gain.setTargetAtTime(0, t + 3.35, .12); return 3.7
}
export function slide(a) { if (ac) skid.gain.setTargetAtTime(a * .12, ac.currentTime, .05) }
function note(f, at, len, type = 'triangle', vol = .2, to = f) { if (!ac) return; const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + len); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .01); g.gain.exponentialRampToValueAtTime(.001, t + len); o.connect(g); g.connect(master); o.start(t); o.stop(t + len + .05) }
export const sfx = {
  tap: () => note(620, 0, .06, 'triangle', .1), coin: () => { note(988, 0, .09, 'square', .09); note(1319, .08, .25, 'square', .09) }, found: () => [523, 659, 784].forEach((f, i) => note(f, i * .07, .16)),
  no: () => note(200, 0, .18, 'square', .1, 130), bolt: () => [0, .1, .2].forEach(t => note(1400, t, .04, 'square', .06, 900)), beep: () => note(440, 0, .18, 'square', .14), go: () => note(880, 0, .5, 'square', .14),
  win: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => note(f, i * .12, .24, 'triangle', .22)), splash: () => note(420, 0, .25, 'sine', .25, 90), bump: () => note(120, 0, .16, 'sawtooth', .2, 45), snap: () => note(1500, 0, .2, 'sawtooth', .15, 200), rare: () => [784, 988, 1175, 1568, 1976].forEach((f, i) => note(f, i * .09, .35, 'triangle', .18)),
}
