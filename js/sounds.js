/**
 * 用 Web Audio 合成短音效（无外链音频，方便单机版打包）
 */
export function createSoundKit() {
  /** @type {AudioContext | null} */
  let ctx = null;

  function ensure() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!ctx) ctx = new AC();
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    return ctx;
  }

  function tone(freq, duration, type = "sine", peak = 0.07, slide = 0) {
    const c = ensure();
    if (!c) return;
    const t0 = c.currentTime;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.connect(g);
    g.connect(c.destination);
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slide !== 0) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t0 + duration);
    }
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(peak, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0008, t0 + duration);
    osc.start(t0);
    osc.stop(t0 + duration + 0.04);
  }

  return {
    unlock: ensure,

    exclude() {
      tone(680, 0.05, "sine", 0.055);
    },

    unexclude() {
      tone(420, 0.05, "sine", 0.04);
    },

    confirmOk() {
      const c = ensure();
      if (!c) return;
      const t0 = c.currentTime;
      [880, 1100].forEach((f, i) => {
        const osc = c.createOscillator();
        const g = c.createGain();
        osc.connect(g);
        g.connect(c.destination);
        osc.type = "sine";
        osc.frequency.setValueAtTime(f, t0 + i * 0.045);
        g.gain.setValueAtTime(0, t0 + i * 0.045);
        g.gain.linearRampToValueAtTime(0.06, t0 + i * 0.045 + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0008, t0 + i * 0.045 + 0.11);
        osc.start(t0 + i * 0.045);
        osc.stop(t0 + i * 0.045 + 0.14);
      });
    },

    wrong() {
      const c = ensure();
      if (!c) return;
      const t0 = c.currentTime;
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.connect(g);
      g.connect(c.destination);
      osc.type = "triangle";
      osc.frequency.setValueAtTime(220, t0);
      osc.frequency.exponentialRampToValueAtTime(90, t0 + 0.18);
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(0.09, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.2);
      osc.start(t0);
      osc.stop(t0 + 0.24);
    },

    win() {
      const c = ensure();
      if (!c) return;
      const seq = [523.25, 659.25, 783.99, 1046.5];
      seq.forEach((f, i) => {
        window.setTimeout(() => tone(f, 0.14, "sine", 0.065 + i * 0.01), i * 95);
      });
    },

    lifeReset() {
      tone(300, 0.08, "sine", 0.05, -80);
      window.setTimeout(() => tone(240, 0.1, "sine", 0.045, -40), 70);
    },

    reset() {
      tone(500, 0.06, "sine", 0.04);
      window.setTimeout(() => tone(360, 0.07, "sine", 0.035), 55);
    },
  };
}
