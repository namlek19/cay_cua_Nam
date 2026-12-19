// Real Multi-Sampled Concert Harp Engine + Diffused Lakeside Reverb
// Uses open-source MusyngKite Concert Harp recordings (C2 -> C6, max ±1 semitone pitch shift)

const HARP_BASE_URL =
  "https://gleitz.github.io/midi-js-soundfonts/MusyngKite/orchestral_harp-mp3/";

const HARP_ANCHORS = [
  [36, "C2"], [39, "Eb2"], [42, "Gb2"], [45, "A2"],
  [48, "C3"], [51, "Eb3"], [54, "Gb3"], [57, "A3"],
  [60, "C4"], [63, "Eb4"], [66, "Gb4"], [69, "A4"],
  [72, "C5"], [75, "Eb5"], [78, "Gb5"], [81, "A5"], [84, "C6"],
];

let audioCtx = null;
let masterInput = null;
let masterVolume = 0.85;
const sampleMap = new Map();
let loadPromise = null;
const scheduledNodes = new Set();

export function setMasterVolume(vol) {
  masterVolume = Math.max(0, Math.min(1, Number(vol) || 0));
  if (masterInput && audioCtx) {
    masterInput.gain.setTargetAtTime(masterVolume * 0.85, audioCtx.currentTime, 0.03);
  }
}

export function stopScheduledNotes() {
  if (!audioCtx) {
    scheduledNodes.clear();
    return;
  }
  const now = audioCtx.currentTime;
  for (const item of scheduledNodes) {
    try {
      // Immediately cancel notes that haven't started yet; gently fade currently ringing ones
      if (item.startAt > now + 0.01) {
        item.src.stop(now);
      } else {
        item.gain.gain.cancelScheduledValues(now);
        item.gain.gain.setTargetAtTime(0.0001, now, 0.035);
        item.src.stop(now + 0.14);
      }
    } catch {
      // Already stopped
    }
  }
  scheduledNodes.clear();
}

function ensureAudioContext() {
  if (typeof window === "undefined") return null;
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    audioCtx = new Ctx();

    const compressor = audioCtx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-15, audioCtx.currentTime);
    compressor.knee.setValueAtTime(18, audioCtx.currentTime);
    compressor.ratio.setValueAtTime(3.5, audioCtx.currentTime);
    compressor.attack.setValueAtTime(0.005, audioCtx.currentTime);
    compressor.release.setValueAtTime(0.22, audioCtx.currentTime);

    masterInput = audioCtx.createGain();
    masterInput.gain.value = masterVolume * 0.85;

    // Warm diffused lakeside reverb impulse
    const rate = audioCtx.sampleRate;
    const len = Math.floor(rate * 2.5);
    const ir = audioCtx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = ir.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const decay = Math.pow(1 - i / len, 2.85);
        const white = Math.random() * 2 - 1;
        lp = lp * 0.72 + white * 0.28;
        data[i] = lp * decay * 0.42;
      }
    }
    const reverb = audioCtx.createConvolver();
    reverb.buffer = ir;

    const dryGain = audioCtx.createGain();
    dryGain.gain.value = 0.86;
    const wetGain = audioCtx.createGain();
    wetGain.gain.value = 0.42;

    masterInput.connect(compressor);
    compressor.connect(dryGain);
    dryGain.connect(audioCtx.destination);
    compressor.connect(reverb);
    reverb.connect(wetGain);
    wetGain.connect(audioCtx.destination);
  }
  if (audioCtx.state === "suspended") {
    audioCtx.resume();
  }
  return audioCtx;
}

export function isHarpLoaded() {
  return sampleMap.size >= 8;
}

export function preloadHarp() {
  if (isHarpLoaded()) return Promise.resolve(true);
  if (loadPromise) return loadPromise;

  const ctx = ensureAudioContext();
  if (!ctx) return Promise.resolve(false);

  loadPromise = Promise.allSettled(
    HARP_ANCHORS.map(async ([midi, fileName]) => {
      if (sampleMap.has(midi)) return;
      const res = await fetch(`${HARP_BASE_URL}${fileName}.mp3`, {
        mode: "cors",
        cache: "force-cache",
      });
      if (!res.ok) return;
      const arr = await res.arrayBuffer();
      const decoded = await ctx.decodeAudioData(arr);
      sampleMap.set(midi, decoded);
    })
  )
    .then(() => sampleMap.size > 0)
    .finally(() => {
      loadPromise = null;
    });

  return loadPromise;
}

export function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function playFallbackPluck(ctx, midi, velocity, sustain) {
  const now = ctx.currentTime;
  const freq = midiToFreq(midi);
  const decay = sustain ? 2.0 : 0.8;

  const osc = ctx.createOscillator();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(freq, now);

  const filt = ctx.createBiquadFilter();
  filt.type = "lowpass";
  filt.frequency.setValueAtTime(Math.min(2200, freq * 3.5), now);

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, now);
  env.gain.linearRampToValueAtTime(0.2 * velocity, now + 0.01);
  env.gain.exponentialRampToValueAtTime(0.0001, now + decay);

  osc.connect(filt);
  filt.connect(env);
  env.connect(masterInput);
  osc.start(now);
  osc.stop(now + decay + 0.04);
}

export function playPianoNote(
  midi,
  { velocity = 0.8, sustain = true, delaySec = 0, trackForStop = false } = {}
) {
  const ctx = ensureAudioContext();
  if (!ctx || !masterInput) return;

  if (sampleMap.size === 0) {
    preloadHarp();
    if (delaySec <= 0.05) playFallbackPluck(ctx, midi, velocity, sustain);
    return;
  }

  let bestMidi = null;
  let bestDist = Infinity;
  for (const anchorMidi of sampleMap.keys()) {
    const dist = Math.abs(midi - anchorMidi);
    if (dist < bestDist) {
      bestDist = dist;
      bestMidi = anchorMidi;
    }
  }

  const buffer = bestMidi !== null ? sampleMap.get(bestMidi) : null;
  if (!buffer) {
    if (delaySec <= 0.05) playFallbackPluck(ctx, midi, velocity, sustain);
    return;
  }

  const startAt = ctx.currentTime + Math.max(0, delaySec);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.playbackRate.setValueAtTime(Math.pow(2, (midi - bestMidi) / 12), startAt);

  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(5400, startAt);
  filter.Q.setValueAtTime(0.7, startAt);

  const gainNode = ctx.createGain();
  const targetGain = Math.min(1.05, 0.42 + velocity * 0.56);
  const duration = Math.min(
    buffer.duration / src.playbackRate.value,
    sustain ? 3.5 : 0.95
  );

  gainNode.gain.setValueAtTime(0.0001, startAt);
  gainNode.gain.linearRampToValueAtTime(targetGain, startAt + 0.006);

  if (sustain) {
    const fadeStart = Math.max(startAt + 0.35, startAt + duration - 0.6);
    gainNode.gain.setValueAtTime(targetGain, fadeStart);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);
  } else {
    gainNode.gain.setValueAtTime(targetGain, startAt + 0.14);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);
  }

  src.connect(filter);
  filter.connect(gainNode);
  gainNode.connect(masterInput);

  if (trackForStop) {
    const entry = { src, gain: gainNode, startAt };
    scheduledNodes.add(entry);
    src.onended = () => {
      scheduledNodes.delete(entry);
    };
  }

  src.start(startAt);
  src.stop(startAt + duration + 0.05);
}
