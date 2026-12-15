type Sample = readonly [pitch: number, offset: number, length: number, loopStart?: number, loopEnd?: number];
const earthbound = {
  bass: [
    [36, 0.06, 1.35],
    [42, 1.53, 1.35],
    [48, 3, 1.35],
    [54, 4.47, 1.35],
    [60, 5.94, 1.35],
  ],
  chord: [
    [48, 7.41, 2.5],
    [54, 10.03, 2.5],
    [60, 12.65, 2.5],
    [66, 15.27, 2.5],
    [72, 17.89, 2.5],
    [78, 20.51, 2.5],
  ],
  lead: [
    [48, 23.13, 1.25, 0.38, 0.928292],
    [54, 24.5, 1.25, 0.38, 0.913083],
    [60, 25.87, 1.25, 0.38, 0.916875],
    [66, 27.24, 1.25, 0.38, 0.921167],
    [72, 28.61, 1.25, 0.38, 0.922583],
    [78, 29.98, 1.25, 0.38, 0.925208],
    [84, 31.35, 1.25, 0.38, 0.922583],
  ],
} satisfies Record<string, readonly Sample[]>;

const gaia = {
  bass: [
    [36, 0.06, 1.35],
    [42, 1.53, 1.35],
    [48, 3, 1.35],
    [54, 4.47, 1.35],
    [60, 5.94, 1.35],
  ],
  chord: [
    [48, 7.41, 2.5],
    [54, 10.03, 2.5],
    [60, 12.65, 2.5],
    [66, 15.27, 2.5],
    [72, 17.89, 2.5],
    [78, 20.51, 2.5],
  ],
  lead: [
    [48, 23.13, 1.25, 0.38, 0.915125],
    [54, 24.5, 1.25, 0.38, 0.925958],
    [60, 25.87, 1.25, 0.38, 0.926583],
    [66, 27.24, 1.25, 0.38, 0.92325],
    [72, 28.61, 1.25, 0.38, 0.926583],
    [78, 29.98, 1.25, 0.38, 0.913792],
    [84, 31.35, 1.25, 0.38, 0.91225],
  ],
} satisfies Record<string, readonly Sample[]>;

// The Simian Strings samples include the filter sweep from the approved mix.
const banana = {
  bass: [
    [36, 0.06, 1.35],
    [42, 1.53, 1.35],
    [48, 3, 1.35],
    [54, 4.47, 1.35],
    [60, 5.94, 1.35],
  ],
  chord: [
    [48, 7.41, 2.5, 1.72, 2.232292],
    [54, 10.03, 2.5, 1.72, 2.239125],
    [60, 12.65, 2.5, 1.72, 2.2325],
    [66, 15.27, 2.5, 1.72, 2.235042],
    [72, 17.89, 2.5, 1.72, 2.2325],
    [78, 20.51, 2.5, 1.72, 2.23225],
  ],
  lead: [
    [48, 23.13, 1.25, 0.38, 0.915542],
    [54, 24.5, 1.25, 0.38, 0.915667],
    [60, 25.87, 1.25, 0.38, 0.927125],
    [66, 27.24, 1.25, 0.38, 0.915667],
    [72, 28.61, 1.25, 0.38, 0.91375],
    [78, 29.98, 1.25, 0.38, 0.915667],
    [84, 31.35, 1.25, 0.38, 0.928083],
  ],
} satisfies Record<string, readonly Sample[]>;

const banks = {
  earthbound: { url: '/guide-sounds/earthbound-v1.mp3', samples: earthbound },
  gaia: { url: '/guide-sounds/gaia-v1.mp3', samples: gaia },
  banana: { url: '/guide-sounds/banana-v1.mp3', samples: banana },
};
type Preset = keyof typeof banks;
type Part = keyof typeof earthbound;
export const sampledAudio = Object.values(banks).map(({ url }) => url);

export function playbackSound(value: string | null) {
  return value === 'earthbound' || value === 'gaia' || value === 'banana' ? value : 'classic';
}
const levels: Record<Part, number> = { bass: .22, chord: .17, lead: .36 };
const loaded = new WeakMap<AudioContext, Map<Preset, Promise<AudioBuffer>>>();

export async function loadSampledSound(context: AudioContext, preset: Preset) {
  let cache = loaded.get(context);
  if (!cache) {
    cache = new Map();
    loaded.set(context, cache);
  }
  const { url, samples } = banks[preset];
  let pending = cache.get(preset);
  if (!pending) {
    pending = fetch(url).then(async (response) => {
      if (!response.ok) throw new Error('Failed to fetch instrument samples');
      return context.decodeAudioData(await response.arrayBuffer());
    });
    cache.set(preset, pending);
  }
  try {
    return { audio: await pending, samples };
  } catch (error) {
    if (cache.get(preset) === pending) cache.delete(preset);
    throw error;
  }
}

type LoadedSound = Awaited<ReturnType<typeof loadSampledSound>>;

export function sampledNote(
  destination: GainNode,
  sound: LoadedSound,
  part: Part,
  pitch: number,
  time: number,
  duration: number,
) {
  const anchors: readonly Sample[] = sound.samples[part];
  const [root, offset, length, loopStart, loopEnd] = anchors.reduce((nearest, sample) =>
    Math.abs(sample[0] - pitch) < Math.abs(nearest[0] - pitch) ? sample : nearest,
  );
  const context = destination.context;
  const voice = context.createBufferSource();
  const gain = context.createGain();
  const level = levels[part];
  voice.buffer = sound.audio;
  voice.playbackRate.value = 2 ** ((pitch - root) / 12);
  gain.gain.value = level;
  voice.connect(gain).connect(destination);
  let ended = false;
  voice.onended = () => {
    ended = true;
    voice.disconnect();
    gain.disconnect();
  };
  if (loopStart !== undefined && loopEnd !== undefined) {
    voice.loop = true;
    voice.loopStart = offset + loopStart;
    voice.loopEnd = offset + loopEnd;
    voice.start(time, offset);
  } else {
    voice.start(time, offset, length);
  }
  const release = (end: number) => {
    if (ended) return;
    const now = Math.max(time, context.currentTime);
    const tail = part === 'lead' ? .10 : .13;
    const finish = Math.max(now + .005, end);
    gain.gain.cancelAndHoldAtTime(now);
    gain.gain.setValueAtTime(gain.gain.value, Math.max(now, finish - tail));
    gain.gain.linearRampToValueAtTime(0, finish);
    voice.stop(finish);
  };
  release(time + duration);
  return release;
}
