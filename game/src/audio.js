// Every sound is synthesised with WebAudio: no samples, no files. A filtered-noise wind bed
// runs under the game, mining ticks get brighter with hard stone, placing gives a wooden
// thock, and the gravity flip is a rising whoosh answered by a two-note chime.
export function createAudio() {
  let ctx = null;
  let master = null;
  let windGain = null;
  let noise = null;

  function noiseBuffer() {
    if (noise) return noise;
    const length = ctx.sampleRate * 2;
    noise = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = noise.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.2 + white * 0.18;
    }
    return noise;
  }

  function wind() {
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer();
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 380;
    filter.Q.value = 0.6;
    windGain = ctx.createGain();
    windGain.gain.value = 0.0001;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 170;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    source.connect(filter);
    filter.connect(windGain);
    windGain.connect(master);
    source.start();
    lfo.start();
    windGain.gain.setTargetAtTime(0.055, ctx.currentTime, 2.2);
  }

  function ensure() {
    if (ctx) return ctx;
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
    master = ctx.createGain();
    master.gain.value = 0.55;
    master.connect(ctx.destination);
    wind();
    return ctx;
  }

  function resume() {
    const context = ensure();
    if (context && context.state === 'suspended') context.resume();
  }

  function noiseBurst({ duration = 0.12, frequency = 900, q = 1.2, volume = 0.3, type = 'bandpass', sweepTo = 0, delay = 0 }) {
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer();
    source.playbackRate.value = 0.8 + Math.random() * 0.4;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(frequency, t0);
    if (sweepTo) filter.frequency.exponentialRampToValueAtTime(sweepTo, t0 + duration);
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(volume, t0 + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(t0);
    source.stop(t0 + duration + 0.03);
  }

  function tone({ frequency = 440, to = 0, duration = 0.3, volume = 0.2, type = 'sine', delay = 0 }) {
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, t0);
    if (to) osc.frequency.exponentialRampToValueAtTime(to, t0 + duration);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(volume, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + duration + 0.05);
  }

  /** A soft tick while a block is being mined; harder blocks ring slightly higher. */
  function dig(hardness) {
    if (!ctx) return;
    const pitch = 620 + Math.min(1, hardness / 0.9) * 700;
    noiseBurst({ duration: 0.07, frequency: pitch, q: 2.4, volume: 0.14 });
    tone({ frequency: 130 + Math.random() * 30, to: 70, duration: 0.07, volume: 0.05, type: 'triangle' });
  }

  function breakBlock(hardness) {
    if (!ctx) return;
    noiseBurst({ duration: 0.24, frequency: 520, sweepTo: 220, q: 1.1, volume: 0.28 });
    tone({ frequency: 170, to: 62, duration: 0.18, volume: 0.12, type: 'triangle' });
    if (hardness > 0.7) noiseBurst({ duration: 0.16, frequency: 1800, q: 3, volume: 0.1, delay: 0.02 });
  }

  function place() {
    if (!ctx) return;
    tone({ frequency: 210, to: 88, duration: 0.13, volume: 0.24, type: 'triangle' });
    noiseBurst({ duration: 0.05, frequency: 1400, q: 1.6, volume: 0.1 });
  }

  function flip() {
    if (!ctx) return;
    noiseBurst({ duration: 0.6, frequency: 280, sweepTo: 2600, q: 0.9, volume: 0.3, type: 'bandpass' });
    noiseBurst({ duration: 0.9, frequency: 180, sweepTo: 900, q: 0.6, volume: 0.12, type: 'lowpass', delay: 0.05 });
    tone({ frequency: 523.25, duration: 1.5, volume: 0.11, delay: 0.18 });
    tone({ frequency: 783.99, duration: 1.5, volume: 0.09, delay: 0.3 });
    tone({ frequency: 1046.5, duration: 1.2, volume: 0.05, delay: 0.42 });
  }

  function shard() {
    if (!ctx) return;
    [880, 1108.7, 1318.5, 1760].forEach((freq, i) => {
      tone({ frequency: freq, duration: 0.5, volume: 0.14, delay: i * 0.07 });
    });
    noiseBurst({ duration: 0.5, frequency: 3200, q: 5, volume: 0.06, delay: 0.02 });
  }

  function win() {
    if (!ctx) return;
    [392, 493.9, 587.3, 784].forEach((freq, i) => {
      tone({ frequency: freq, duration: 2.6, volume: 0.12, delay: i * 0.12, type: 'triangle' });
    });
    noiseBurst({ duration: 1.6, frequency: 2400, q: 0.8, volume: 0.1, delay: 0.1 });
  }

  function lose() {
    if (!ctx) return;
    tone({ frequency: 220, to: 70, duration: 1.1, volume: 0.18, type: 'triangle' });
    tone({ frequency: 164.8, to: 55, duration: 1.4, volume: 0.12, type: 'sine', delay: 0.15 });
    noiseBurst({ duration: 0.7, frequency: 260, q: 0.7, volume: 0.1 });
  }

  function step() {
    if (!ctx) return;
    noiseBurst({ duration: 0.07, frequency: 300, q: 0.8, volume: 0.04, type: 'lowpass' });
  }

  function splash() {
    if (!ctx) return;
    noiseBurst({ duration: 0.45, frequency: 900, sweepTo: 300, q: 0.6, volume: 0.18, type: 'lowpass' });
  }

  return { resume, dig, breakBlock, place, flip, shard, win, lose, step, splash };
}
