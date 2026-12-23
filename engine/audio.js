// TerraPal v3.0 — 경량 Web Audio API 효과음 합성기
export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) {
      try { this.ctx = new AC(); } catch { this.ctx = null; }
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  _beep(freq, endFreq, dur, type = 'sine', vol = 0.08) {
    if (this.muted || !this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq && endFreq !== freq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + dur);
      }
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.01);
    } catch { /* ignore */ }
  }

  hit() { this._beep(220, 95, 0.11, 'triangle', 0.1); }
  gather() { this._beep(420, 620, 0.09, 'sine', 0.07); }
  throwSphere() { this._beep(320, 740, 0.14, 'sine', 0.08); }
  catchOk() {
    this._beep(523, 659, 0.12, 'triangle', 0.09);
    setTimeout(() => this._beep(784, 1046, 0.22, 'sine', 0.1), 110);
  }
  catchFail() { this._beep(240, 140, 0.18, 'sawtooth', 0.06); }
  build() {
    this._beep(180, 260, 0.1, 'square', 0.05);
    setTimeout(() => this._beep(360, 520, 0.12, 'triangle', 0.07), 90);
  }
  bossAlert() {
    this._beep(160, 120, 0.25, 'sawtooth', 0.09);
    setTimeout(() => this._beep(120, 88, 0.35, 'sawtooth', 0.09), 220);
  }
  levelUp() {
    [440, 554, 659, 880].forEach((f, i) => {
      setTimeout(() => this._beep(f, f * 1.04, 0.14, 'triangle', 0.08), i * 80);
    });
  }
}
