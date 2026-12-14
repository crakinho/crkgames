// Sons sintetizados (Web Audio), sem arquivos: jato, motor, portão, buzina, moeda,
// latido, bolas de sinuca, espuma e um radinho AM tocando um samba de fundo.
import { events } from '../core/events.js';

let ctx = null, master = null, muted = false;
try { muted = localStorage.getItem('lt-mute') === '1'; } catch {}

function ensure() {
  if (ctx) return ctx;
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = muted ? 0 : 0.8; master.connect(ctx.destination);
  } catch { ctx = null; }
  if (ctx) preload();
  return ctx;
}
// sons gravados (gerados com chirp em audio-src/); enquanto não carregam, cai no sintetizador
const SONS = ['click', 'coin', 'caixa', 'horn', 'bark', 'scrape', 'prop_hit', 'ball', 'pocket', 'cheer', 'bad', 'print', 'ring', 'glass', 'gate', 'vinheta_bom', 'vinheta_ruim', 'engasgo', 'pano', 'torcer', 'tema', 'radio_samba', 'bar_baiao'];
const bufs = {}; let preloaded = false;
function preload() {
  if (preloaded) return; preloaded = true;
  for (const n of SONS) fetch(`audio/${n}.mp3`).then((r) => r.arrayBuffer()).then((a) => ctx.decodeAudioData(a)).then((b) => { bufs[n] = b; for (const f of (waiting[n] || [])) f(); delete waiting[n]; }).catch(() => {});
}
const waiting = {};
function play(name, { vol = 1, rate = 1, at = 0 } = {}) {
  if (!ensure() || !bufs[name]) return false;
  const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = bufs[name]; s.playbackRate.value = rate; g.gain.value = vol;
  s.connect(g).connect(master); s.start(ctx.currentTime + at); return true;
}
// trilha em loop: um bus por música, liga/desliga com fade
const tracks = {}, want = {};
function music(name, on, vol) {
  want[name] = on;
  if (!ensure()) return false;
  let t = tracks[name];
  if (!t) {
    if (!bufs[name]) { if (on) (waiting[name] ||= []).push(() => { if (want[name]) music(name, true, vol); }); return false; }
    const g = ctx.createGain(); g.gain.value = 0; g.connect(master);
    const s = ctx.createBufferSource(); s.buffer = bufs[name]; s.loop = true; s.connect(g); s.start();
    t = tracks[name] = { g, want: on };
  }
  t.want = on; t.g.gain.setTargetAtTime(on ? vol : 0, ctx.currentTime, on ? 0.5 : 0.35);
  return true;
}
// o navegador só libera áudio depois de um toque
addEventListener('pointerdown', () => { ensure(); ctx?.resume?.(); }, { capture: true });

let noiseBuf = null;
function noise() {
  if (!noiseBuf) {
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
  return s;
}
function env(g, t, a, peak, dur) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
}
function tone(freq, dur, { type = 'sine', vol = 0.2, at = 0, slide = 0 } = {}) {
  if (!ensure()) return;
  const t = ctx.currentTime + at;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  env(g, t, 0.01, vol, dur);
  o.connect(g).connect(master); o.start(t); o.stop(t + dur + 0.05);
}
function burst(dur, { freq = 1200, q = 1, vol = 0.3, type = 'bandpass', at = 0 } = {}) {
  if (!ensure()) return;
  const t = ctx.currentTime + at;
  const s = noise(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  f.type = type; f.frequency.value = freq; f.Q.value = q;
  env(g, t, 0.005, vol, dur);
  s.connect(f).connect(g).connect(master); s.start(t); s.stop(t + dur + 0.05);
}

export const sfx = {
  pause(on) { if (!ctx) return; on ? ctx.suspend?.() : ctx.resume?.(); },
  click: () => play('click') || tone(900, 0.05, { type: 'square', vol: 0.05 }),
  coin: () => { if (play('caixa')) return; tone(1320, 0.12, { vol: 0.15 }); tone(1760, 0.25, { vol: 0.15, at: 0.08 }); },
  horn: () => { if (play('horn')) return; tone(420, 0.14, { type: 'square', vol: 0.07 }); tone(420, 0.2, { type: 'square', vol: 0.07, at: 0.2 }); },
  bark: () => { if (play('bark', { rate: 0.94 + Math.random() * 0.12 })) return; for (const at of [0, 0.22]) { burst(0.12, { freq: 700, q: 3, vol: 0.4, at }); tone(320, 0.1, { type: 'sawtooth', vol: 0.06, at, slide: -120 }); } },
  scrape: () => { if (play('scrape')) return; burst(0.25, { freq: 2500, q: 0.7, vol: 0.25 }); tone(90, 0.2, { type: 'triangle', vol: 0.3, slide: -40 }); },
  gate: () => { if (!ensure() || play('gate', { vol: 0.8 })) return; const t = ctx.currentTime; const o = ctx.createOscillator(), g = ctx.createGain(), lfo = ctx.createOscillator(), lg = ctx.createGain();
    o.type = 'sawtooth'; o.frequency.value = 340; lfo.frequency.value = 23; lg.gain.value = 60; lfo.connect(lg).connect(o.frequency);
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 4;
    env(g, t, 0.05, 0.05, 0.7); o.connect(f).connect(g).connect(master); o.start(t); lfo.start(t); o.stop(t + 0.8); lfo.stop(t + 0.8); },
  ball: (v = 1) => play('ball', { vol: Math.min(1, v), rate: 0.95 + Math.random() * 0.1 }) || burst(0.03, { freq: 3000, q: 2, vol: 0.15 * Math.min(1, v) }),
  pocket: () => play('pocket') || tone(140, 0.18, { type: 'triangle', vol: 0.3, slide: -60 }),
  cheer: () => { if (play('cheer')) return; tone(660, 0.1, { vol: 0.1 }); tone(880, 0.1, { vol: 0.1, at: 0.1 }); tone(1100, 0.25, { vol: 0.1, at: 0.2 }); },
  bad: () => play('bad') || tone(220, 0.35, { type: 'square', vol: 0.06, slide: -80 }),
  print: () => play('print', { rate: 0.95 + Math.random() * 0.1 }) || burst(0.05, { freq: 2600, q: 3, vol: 0.12 }),
  ring: () => { if (play('ring')) return; for (const at of [0, 0.12, 0.6, 0.72]) tone(1400, 0.08, { type: 'square', vol: 0.05, at }); },
  glass: () => { if (play('glass')) return; tone(2600, 0.25, { vol: 0.06 }); tone(3300, 0.3, { vol: 0.04, at: 0.02 }); },

  // contínuos: jato e motor
  loops: {},
  spray(on) {
    if (!ensure()) return;
    let l = this.loops.spray;
    if (!l) {
      const s = noise(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      f.type = 'highpass'; f.frequency.value = 1500; g.gain.value = 0;
      s.connect(f).connect(g).connect(master); s.start();
      l = this.loops.spray = g;
    }
    l.gain.setTargetAtTime(on ? 0.18 : 0, ctx.currentTime, 0.05);
  },
  engine(speed) {
    if (!ctx) return;
    let l = this.loops.engine;
    if (!l) {
      const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      o.type = 'sawtooth'; f.type = 'lowpass'; f.frequency.value = 300; g.gain.value = 0;
      o.connect(f).connect(g).connect(master); o.start();
      l = this.loops.engine = { o, g };
    }
    const s = Math.min(1, Math.abs(speed) / 220);
    l.o.frequency.setTargetAtTime(45 + s * 70, ctx.currentTime, 0.1);
    l.g.gain.setTargetAtTime(s > 0.02 ? 0.035 + s * 0.05 : 0, ctx.currentTime, 0.15);
  },

  // radinho AM: samba simples (surdo, pandeiro, tamborim) passando por filtro de rádio
  radio: null,
  setRadio(on) {
    if (!ensure()) return;
    if (music('radio_samba', on, 0.32) || (!bufs.radio_samba && preloaded)) return;
    if (!this.radio) {
      const bus = ctx.createGain(), bp = ctx.createBiquadFilter();
      bp.type = 'bandpass'; bp.frequency.value = 1100; bp.Q.value = 0.8;
      bus.gain.value = 0; bus.connect(bp).connect(master);
      const hiss = noise(), hg = ctx.createGain(); hg.gain.value = 0.015; hiss.connect(hg).connect(bus); hiss.start();
      this.radio = { bus, step: 0, next: ctx.currentTime };
      const BPM = 100, step = 60 / BPM / 4;
      const pat = { surdo: [1,0,0,0, 0,0,0,0, 1,0,0,1, 0,0,0,0], pand: [1,1,0,1, 1,0,1,1, 1,1,0,1, 1,0,1,1], tamb: [1,0,1,1, 0,1,1,0, 1,0,1,1, 0,1,0,1] };
      const hit = (t, fn) => fn(t);
      const r = this.radio;
      setInterval(() => {
        if (!ctx || r.bus.gain.value < 0.001) { r.next = ctx.currentTime; return; }
        while (r.next < ctx.currentTime + 0.2) {
          const i = r.step % 16, t = r.next;
          if (pat.surdo[i]) hit(t, (t) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(50, t + 0.25); env(g, t, 0.005, 0.5, 0.3); o.connect(g).connect(r.bus); o.start(t); o.stop(t + 0.35); });
          if (pat.pand[i]) hit(t, (t) => { const s = noise(), f = ctx.createBiquadFilter(), g = ctx.createGain(); f.type = 'highpass'; f.frequency.value = 5000; env(g, t, 0.002, i % 4 === 0 ? 0.18 : 0.08, 0.05); s.connect(f).connect(g).connect(r.bus); s.start(t); s.stop(t + 0.08); });
          if (pat.tamb[i]) hit(t, (t) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'triangle'; o.frequency.value = 880; env(g, t, 0.002, 0.08, 0.06); o.connect(g).connect(r.bus); o.start(t); o.stop(t + 0.08); });
          r.next += step; r.step++;
        }
      }, 50);
    }
    this.radio.bus.gain.setTargetAtTime(on ? 0.35 : 0, ctx.currentTime, 0.4);
  },

  // Naldo's Bar: baião de sanfona, pé-de-serra (melodia original). 92 bpm, sem pressa: dá pra ouvir a noite toda.
  // Sanfona = duas palhetas desafinadas + uma oitava abaixo, com fole (tremolo leve) e ataque macio.
  // Mão esquerda da sanfona: baixo no 1 e no 3, acorde no contratempo. Zabumba no baião, triângulo baixinho.
  bar: null,
  setBarMusic(on) {
    if (!ensure()) return;
    if (music('bar_baiao', on, 0.55) || (!bufs.bar_baiao && preloaded)) return;
    if (!this.bar) {
      const bus = ctx.createGain(), lp = ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 4200; bus.gain.value = 0; bus.connect(lp).connect(master);
      const BPM = 92, st = 60 / BPM / 4;
      const N = (n) => 440 * Math.pow(2, (n - 69) / 12);
      // Sol mixolídio (o Fá natural é o tempero nordestino): G G F G | C C D G
      const roots = [43, 43, 41, 43, 48, 48, 50, 43];
      const chords = [[59, 62, 67], [59, 62, 67], [57, 60, 65], [59, 62, 67], [60, 64, 67], [60, 64, 67], [57, 62, 66], [59, 62, 67]];
      const L = [
        71,0,0,72, 74,0,72,0, 71,0,69,0, 67,0,0,0,
        67,0,69,0, 71,0,0,69, 71,0,74,0, 72,0,0,0,
        77,0,0,76, 74,0,72,0, 74,0,0,72, 71,0,0,0,
        69,0,71,0, 72,0,71,0, 69,0,0,0, 67,0,-1,0,
        74,0,0,0, 79,0,0,77, 76,0,74,0, 72,0,0,0,
        72,0,74,0, 76,0,0,74, 72,0,71,0, 69,0,0,0,
        71,0,0,72, 74,0,0,72, 71,0,69,0, 66,0,0,0,
        67,0,0,0, 0,0,0,0, -1,0,0,0, 0,0,0,0,
      ];
      // a sanfona (sempre ligada; as notas mudam de altura, o fole respira)
      const sanf = ctx.createGain(); sanf.gain.value = 0;
      const bp = ctx.createBiquadFilter(); bp.type = 'lowpass'; bp.frequency.value = 2300; bp.Q.value = 0.7;
      const reeds = [[0, 'sawtooth', 0.4], [7, 'sawtooth', 0.4], [-1200, 'square', 0.14]].map(([det, type, vol]) => {
        const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.detune.value = det; g.gain.value = vol; o.connect(g).connect(bp); o.start(); return o;
      });
      const fole = ctx.createOscillator(), fg = ctx.createGain(), trem = ctx.createGain(); fole.frequency.value = 4.6; fg.gain.value = 0.18; trem.gain.value = 1;
      fole.connect(fg).connect(trem.gain); fole.start();
      bp.connect(trem).connect(sanf).connect(bus);
      const r = this.bar = { bus, step: 0, next: ctx.currentTime };
      const tone = (t, type, f, dur, vol, a = 0.006) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = f; env(g, t, a, vol, dur); o.connect(g).connect(bus); o.start(t); o.stop(t + dur + 0.05); };
      const thump = (t, vol) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(105, t); o.frequency.exponentialRampToValueAtTime(52, t + 0.18); env(g, t, 0.004, vol, 0.28); o.connect(g).connect(bus); o.start(t); o.stop(t + 0.35); };
      const tri = (t, open) => { const sN = noise(), f = ctx.createBiquadFilter(), g = ctx.createGain(); f.type = 'highpass'; f.frequency.value = 7500; env(g, t, 0.001, open ? 0.045 : 0.018, open ? 0.22 : 0.04); sN.connect(f).connect(g).connect(bus); sN.start(t); sN.stop(t + 0.3); };
      setInterval(() => {
        if (!ctx || r.bus.gain.value < 0.001) { r.next = ctx.currentTime; return; }
        while (r.next < ctx.currentTime + 0.3) {
          const t = r.next, i = r.step % 16, bar = Math.floor(r.step / 16) % 8, k = r.step % L.length;
          // zabumba de baião: 1 forte, "e" do 2 e o 4 (resposta)
          if (i === 0) thump(t, 0.5); if (i === 6) thump(t, 0.3); if (i === 8) thump(t, 0.35);
          if (i === 4 || i === 12) { const sN = noise(), f = ctx.createBiquadFilter(), g = ctx.createGain(); f.type = 'bandpass'; f.frequency.value = 2200; env(g, t, 0.001, 0.05, 0.05); sN.connect(f).connect(g).connect(bus); sN.start(t); sN.stop(t + 0.08); } // bacalhau
          if (i % 2 === 0) tri(t, i % 4 === 2);
          // mão esquerda: baixo (tônica/quinta) no 1 e 3, acorde curto no contratempo
          if (i === 0) tone(t, 'triangle', N(roots[bar] - 12), 0.3, 0.2);
          if (i === 8) tone(t, 'triangle', N(roots[bar] - 5), 0.3, 0.16);
          if (i === 4 || i === 12) for (const n of chords[bar]) tone(t, 'sawtooth', N(n - 12), 0.14, 0.022, 0.01);
          // mão direita: melodia na sanfona, com leve "puxada" de fole no começo de cada nota
          const n = L[k];
          if (n > 0) { for (const o of reeds) o.frequency.setTargetAtTime(N(n), t, 0.012); sanf.gain.setTargetAtTime(0.05, t, 0.01); sanf.gain.setTargetAtTime(0.085, t + 0.03, 0.05); }
          else if (n < 0) sanf.gain.setTargetAtTime(0, t, 0.06);
          r.next += st; r.step++;
        }
      }, 50);
    }
    this.bar.bus.gain.setTargetAtTime(on ? 0.5 : 0, ctx.currentTime, 0.6);
  },

  engasgo: () => play('engasgo'),
  pano: () => play('pano', { rate: 0.9 + Math.random() * 0.2, vol: 0.8 }),
  torcer: () => play('torcer'),
  setTheme(on) { music('tema', on, 0.5); },
  jingle(bom) { play(bom ? 'vinheta_bom' : 'vinheta_ruim'); },
  coinSmall: () => play('coin') || tone(1320, 0.1, { vol: 0.12 }),
  // teste: grava a saída de áudio (usado pra gerar prévia da música)
  tap() { if (!ensure()) return null; const d = ctx.createMediaStreamDestination(); master.connect(d); return d.stream; },
  get muted() { return muted; },
  toggleMute() {
    muted = !muted;
    try { localStorage.setItem('lt-mute', muted ? '1' : '0'); } catch {}
    ensure();
    if (master) master.gain.setTargetAtTime(muted ? 0 : 0.8, ctx.currentTime, 0.05);
    return muted;
  },
};

// eventos do jogo → sons
events.on('money:earned', sfx.coin);
events.on('dog:bark', sfx.bark);
events.on('car:scrape', sfx.scrape);
events.on('customer:entering', sfx.horn);
events.on('gate:moving', sfx.gate);
events.on('wash:graded', ({ quality }) => (quality >= 0.6 ? sfx.cheer() : sfx.bad()));
events.on('customer:left', sfx.bad);
events.on('prop:hit', () => play('prop_hit') || burst(0.08, { freq: 600, q: 1, vol: 0.2 }));
