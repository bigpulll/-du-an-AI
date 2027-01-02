// Âm thanh tạo bằng trình duyệt, không cần file ngoài. Chỉ bật sau khi người chơi bấm phím hoặc chuột.
let ac, master, eng, skid
export const snd = { on: true }
try { snd.on = localStorage.getItem('gara-am') != '0' } catch { }
export function wake() {
  if (ac) { if (ac.state == 'suspended') ac.resume().catch(() => { }); return }
  const C = self.AudioContext || self.webkitAudioContext; if (!C) return
  try {
    ac = new C(); master = ac.createGain(); master.gain.value = snd.on ? .5 : 0; master.connect(ac.destination)
    const o = ac.createOscillator(), o2 = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain(); o.type = 'sawtooth'; o2.type = 'square'; f.type = 'lowpass'; f.frequency.value = 500; g.gain.value = 0; o.connect(f); o2.connect(f); f.connect(g); g.connect(master); o.start(); o2.start(); eng = { o, o2, f, g }
    const b = ac.createBuffer(1, ac.sampleRate, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    const s = ac.createBufferSource(), sf = ac.createBiquadFilter(), sg = ac.createGain(); s.buffer = b; s.loop = true; sf.type = 'bandpass'; sf.frequency.value = 1500; sf.Q.value = 3; sg.gain.value = 0; s.connect(sf); sf.connect(sg); sg.connect(master); s.start(); skid = sg
  } catch { ac = null }
}
export function mute(on) { snd.on = on; try { localStorage.setItem('gara-am', on ? '1' : '0') } catch { } if (ac) master.gain.setTargetAtTime(on ? .5 : 0, ac.currentTime, .05) }
// v: tốc độ 0..1, gas 0..1, big: máy lớn nghe trầm hơn
export function engine(on, v = 0, gas = 0, big = 0) { if (!ac) return; const t = ac.currentTime, gear = v * 4 % 1, hz = (52 - big * 12) + (v * 55 + gear * 45) * (1 - big * .15) + gas * 12; eng.o.frequency.setTargetAtTime(hz, t, .05); eng.o2.frequency.setTargetAtTime(hz / 2, t, .05); eng.f.frequency.setTargetAtTime(300 + v * 900 + gas * 400, t, .08); eng.g.gain.setTargetAtTime(on ? .05 + gas * .06 : 0, t, .08) }
export function slide(a) { if (ac) skid.gain.setTargetAtTime(a * .12, ac.currentTime, .05) }
function note(f, at, len, type = 'triangle', vol = .2, to = f) { if (!ac) return; const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + len); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .01); g.gain.exponentialRampToValueAtTime(.001, t + len); o.connect(g); g.connect(master); o.start(t); o.stop(t + len + .05) }
export const sfx = {
  tap: () => note(620, 0, .06, 'triangle', .1), coin: () => { note(988, 0, .09, 'square', .09); note(1319, .08, .25, 'square', .09) }, found: () => [523, 659, 784].forEach((f, i) => note(f, i * .07, .16)),
  no: () => note(200, 0, .18, 'square', .1, 130), bolt: () => [0, .1, .2].forEach(t => note(1400, t, .04, 'square', .06, 900)), beep: () => note(440, 0, .18, 'square', .14), go: () => note(880, 0, .5, 'square', .14),
  win: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => note(f, i * .12, .24, 'triangle', .22)), splash: () => note(420, 0, .25, 'sine', .25, 90), bump: () => note(120, 0, .16, 'sawtooth', .2, 45), snap: () => note(1500, 0, .2, 'sawtooth', .15, 200), rare: () => [784, 988, 1175, 1568, 1976].forEach((f, i) => note(f, i * .09, .35, 'triangle', .18)),
}
