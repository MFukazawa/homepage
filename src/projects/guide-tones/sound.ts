export const chordSounds = ['piano', 'rhodes', 'organ'] as const;
export const targetSounds = ['sax', 'trumpet', 'piano'] as const;
export type ChordSound = (typeof chordSounds)[number];
export type TargetSound = (typeof targetSounds)[number];
type Instrument = ChordSound | TargetSound | 'bass';

const instruments = {
  piano:   { harmonics: [1, .44, .24, .19, .11, .07, .05], attack: .004, decay: .24, sustain: .26 },
  rhodes:  { harmonics: [1, .13, .34, .06, .11, .035, .02], attack: .007, decay: .32, sustain: .38 },
  organ:   { harmonics: [1, .52, .27, .29, .06, .15], attack: .014, decay: .14, sustain: .87 },
  sax:     { harmonics: [1, .38, .29, .21, .15, .12, .07], attack: .036, decay: .21, sustain: .77 },
  trumpet: { harmonics: [1, .72, .59, .47, .34, .25, .16, .09, .04], attack: .024, decay: .13, sustain: .69 },
  bass:    { harmonics: [1, .62, .23, .12, .06], attack: .006, decay: .18, sustain: .27 },
} satisfies Record<Instrument, { harmonics: number[]; attack: number; decay: number; sustain: number }>;

const waveCache = new WeakMap<BaseAudioContext, Map<Instrument, PeriodicWave>>();
function instrumentWave(ctx: BaseAudioContext, name: Instrument) {
  let waves = waveCache.get(ctx);
  if (!waves) waveCache.set(ctx, waves = new Map());
  let wave = waves.get(name);
  if (!wave) {
    const harmonics = instruments[name].harmonics;
    wave = ctx.createPeriodicWave(
      new Float32Array(harmonics.length + 1),
      Float32Array.from([0, ...harmonics]),
    );
    waves.set(name, wave);
  }
  return wave;
}

export function playNote(
  destination: GainNode,
  name: Instrument,
  midi: number,
  time: number,
  duration: number,
  target = false,
) {
  const ctx = destination.context;
  const oscillator = ctx.createOscillator();
  const envelope = ctx.createGain();
  const gate = ctx.createGain();
  const profile = instruments[name];
  const volume = target ? .14 : name === 'bass' ? .105 : .055;
  oscillator.setPeriodicWave(instrumentWave(ctx, name));
  oscillator.frequency.value = 440 * 2 ** ((midi - 69) / 12);
  envelope.gain.setValueAtTime(0, time);
  envelope.gain.linearRampToValueAtTime(volume, time + profile.attack);
  envelope.gain.setTargetAtTime(volume * profile.sustain, time + profile.attack, profile.decay);
  oscillator.connect(envelope).connect(gate).connect(destination);
  oscillator.onended = () => {
    oscillator.disconnect();
    envelope.disconnect();
    gate.disconnect();
  };
  oscillator.start(time);

  // Adjust the release independently of the attack when the tempo changes.
  const release = (end: number) => {
    const now = ctx.currentTime;
    const fade = Math.max(time, now, end - .04);
    gate.gain.cancelScheduledValues(Math.max(time, now));
    gate.gain.setValueAtTime(1, fade);
    gate.gain.linearRampToValueAtTime(0, Math.max(fade + .005, end));
    oscillator.stop(Math.max(fade + .005, end));
  };
  release(time + duration);
  return release;
}

type Drum = 'ride' | 'hat' | 'kick';
export function swingDrumHits(beat: number): { drum: Drum; offset: number; accent: boolean }[] {
  const backbeat = beat % 2 === 0;
  return backbeat
    ? [{ drum: 'ride', offset: 0, accent: true },
       { drum: 'hat', offset: 0, accent: false },
       { drum: 'ride', offset: 2 / 3, accent: false }]
    : [{ drum: 'ride', offset: 0, accent: false },
       { drum: 'kick', offset: 0, accent: false }];
}

const noiseCache = new WeakMap<BaseAudioContext, AudioBuffer>();
function noiseBuffer(ctx: BaseAudioContext) {
  let noise = noiseCache.get(ctx);
  if (!noise) {
    noise = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * .3), ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    noiseCache.set(ctx, noise);
  }
  return noise;
}

export function playPercussion(
  destination: GainNode,
  name: Drum | 'click',
  time: number,
  accent = false,
) {
  const ctx = destination.context;
  const envelope = ctx.createGain();
  envelope.connect(destination);
  const length = name === 'ride' ? .24 : name === 'hat' ? .055 : name === 'kick' ? .14 : .042;
  const level = name === 'click' ? (accent ? .16 : .105)
    : name === 'ride' ? (accent ? .085 : .052) : name === 'kick' ? .065 : .055;
  envelope.gain.setValueAtTime(level, time);
  envelope.gain.exponentialRampToValueAtTime(.0001, time + length);
  if (name === 'ride' || name === 'hat') {
    const source = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    filter.type = name === 'ride' ? 'bandpass' : 'highpass';
    filter.frequency.value = name === 'ride' ? 6400 : 8200;
    filter.Q.value = .8;
    source.buffer = noiseBuffer(ctx);
    source.connect(filter).connect(envelope);
    source.onended = () => {
      source.disconnect();
      filter.disconnect();
      envelope.disconnect();
    };
    source.start(time, accent ? 0 : .025, length);
  } else {
    const oscillator = ctx.createOscillator();
    oscillator.type = name === 'kick' ? 'sine' : 'triangle';
    oscillator.frequency.setValueAtTime(name === 'kick' ? 105 : accent ? 1330 : 940, time);
    oscillator.frequency.exponentialRampToValueAtTime(name === 'kick' ? 49 : accent ? 1050 : 720, time + length);
    oscillator.connect(envelope);
    oscillator.onended = () => {
      oscillator.disconnect();
      envelope.disconnect();
    };
    oscillator.start(time);
    oscillator.stop(time + length);
  }
}
