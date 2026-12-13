// Bellwardens of the Ninth Sky — WebAudio synth: every sound is generated,
// no audio files. Audio starts on the first user gesture (browser policy).

export class Sfx {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.musicTimer = null;
    this.step = 0;
  }

  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
      if (!this.muted) this.startMusic();
    } catch { this.ctx = null; }
  }

  tone(freq, dur = 0.15, type = 'sine', vol = 0.2, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain); gain.connect(this.master);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }

  noise(dur = 0.18, vol = 0.16, freq = 900, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass'; filter.frequency.value = freq; filter.Q.value = 0.8;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter); filter.connect(gain); gain.connect(this.master);
    src.start(t0);
  }

  bell(freq = 660, vol = 0.16, delay = 0) {
    // Inharmonic partials, like a real cast bell.
    this.tone(freq, 1.4, 'sine', vol, null, delay);
    this.tone(freq * 2.74, 0.7, 'sine', vol * 0.45, null, delay);
    this.tone(freq * 5.43, 0.32, 'sine', vol * 0.18, null, delay);
  }

  play(name) {
    if (!this.ctx || this.muted) return;
    switch (name) {
      case 'click': this.tone(720, 0.06, 'triangle', 0.12); break;
      case 'select': this.tone(520, 0.09, 'triangle', 0.12, 780); break;
      case 'deny': this.tone(180, 0.14, 'square', 0.07, 130); break;
      case 'step': this.noise(0.07, 0.05, 500); this.noise(0.07, 0.04, 420, 0.14); break;
      case 'swing': this.noise(0.14, 0.1, 1600); break;
      case 'shoot': this.noise(0.1, 0.09, 2400); this.tone(900, 0.12, 'sawtooth', 0.04, 300); break;
      case 'hit': this.noise(0.13, 0.18, 700); this.tone(150, 0.14, 'triangle', 0.2, 80); break;
      case 'crit': this.noise(0.2, 0.22, 1100); this.tone(1180, 0.22, 'square', 0.09, 620); this.bell(880, 0.1); break;
      case 'miss': this.noise(0.16, 0.07, 2000); break;
      case 'fire': this.noise(0.4, 0.13, 600); this.tone(220, 0.4, 'sawtooth', 0.05, 90); break;
      case 'boom': this.noise(0.45, 0.26, 240); this.tone(90, 0.45, 'sine', 0.3, 42); break;
      case 'heal': this.bell(990, 0.1); this.tone(1320, 0.5, 'sine', 0.07, null, 0.1); break;
      case 'death': this.tone(320, 0.5, 'triangle', 0.16, 60); this.noise(0.3, 0.1, 400); break;
      case 'level': [660, 880, 1100, 1320].forEach((f, i) => this.bell(f, 0.09, i * 0.09)); break;
      case 'bell': this.bell(494, 0.18); break;
      case 'victory': [523, 659, 784, 1047].forEach((f, i) => this.bell(f, 0.14, i * 0.16)); break;
      case 'defeat': [392, 330, 262].forEach((f, i) => this.bell(f, 0.13, i * 0.24)); break;
    }
  }

  startMusic() {
    if (!this.ctx || this.musicTimer || this.muted) return;
    // Slow bell arpeggio over a low drone — the shrine at dusk.
    const scale = [262, 330, 392, 494, 587, 494, 392, 330];
    const tick = () => {
      if (this.muted || !this.ctx) return;
      const f = scale[this.step % scale.length];
      this.bell(f, 0.045);
      if (this.step % 8 === 0) this.tone(131, 3.6, 'sine', 0.05);
      if (this.step % 8 === 4) this.tone(196, 3.6, 'sine', 0.035);
      this.step++;
    };
    tick();
    this.musicTimer = setInterval(tick, 1150);
  }

  stopMusic() {
    if (this.musicTimer) { clearInterval(this.musicTimer); this.musicTimer = null; }
  }
}
