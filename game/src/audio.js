// All sound is synthesized with WebAudio: short oscillator and noise bursts, no
// audio files. The context is created lazily on the first user gesture (browsers
// block audio before one); screenshot staging never touches it.

function noiseBuffer(context) {
  const length = context.sampleRate * 0.25;
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
  return buffer;
}

export function createAudio() {
  let context = null;
  let noise = null;
  let muted = false;

  function ensure() {
    if (context) return context;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
      noise = noiseBuffer(context);
    } catch {
      context = null;
    }
    return context;
  }

  function tone(freq, endFreq, duration, type, gainValue, delay) {
    const ctx = ensure();
    if (!ctx || muted) return;
    const when = ctx.currentTime + (delay || 0);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, when);
    if (endFreq !== freq) osc.frequency.exponentialRampToValueAtTime(Math.max(endFreq, 1), when + duration);
    gain.gain.setValueAtTime(gainValue, when);
    gain.gain.exponentialRampToValueAtTime(0.001, when + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(when);
    osc.stop(when + duration + 0.02);
  }

  function burst(duration, filterFreq, gainValue, delay) {
    const ctx = ensure();
    if (!ctx || muted || !noise) return;
    const when = ctx.currentTime + (delay || 0);
    const source = ctx.createBufferSource();
    source.buffer = noise;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainValue, when);
    gain.gain.exponentialRampToValueAtTime(0.001, when + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start(when);
    source.stop(when + duration + 0.02);
  }

  return {
    /** Call from any key or pointer handler so later sounds are allowed. */
    unlock() {
      const ctx = ensure();
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    chop() {
      burst(0.09, 900, 0.25);
      tone(140, 70, 0.09, 'triangle', 0.18);
    },
    pickup() {
      tone(660, 990, 0.12, 'sine', 0.2);
    },
    eat() {
      tone(300, 180, 0.1, 'square', 0.1);
      tone(260, 150, 0.1, 'square', 0.1, 0.12);
    },
    build() {
      burst(0.14, 500, 0.3);
      tone(110, 70, 0.16, 'triangle', 0.22);
      tone(220, 330, 0.12, 'sine', 0.12, 0.1);
    },
    denied() {
      tone(180, 120, 0.16, 'square', 0.12);
    },
    swing() {
      burst(0.08, 2400, 0.12);
    },
    hit() {
      tone(200, 90, 0.14, 'sawtooth', 0.16);
      burst(0.08, 700, 0.2);
    },
    hurt() {
      tone(220, 90, 0.25, 'sawtooth', 0.22);
    },
    wolfDie() {
      tone(320, 60, 0.4, 'sawtooth', 0.16);
    },
    howl() {
      tone(420, 700, 0.9, 'sine', 0.07);
      tone(630, 880, 0.7, 'sine', 0.05, 0.15);
    },
    dawn() {
      tone(523, 523, 0.16, 'sine', 0.14);
      tone(659, 659, 0.16, 'sine', 0.14, 0.14);
      tone(784, 784, 0.3, 'sine', 0.14, 0.28);
    },
    gameOver() {
      tone(392, 392, 0.2, 'triangle', 0.16);
      tone(330, 330, 0.2, 'triangle', 0.16, 0.2);
      tone(262, 220, 0.5, 'triangle', 0.16, 0.4);
    },
  };
}
