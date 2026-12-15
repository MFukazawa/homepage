import { soundBanks, soundDirectory, type Sample } from './sound-banks.ts';

export const chordSounds = ['piano', 'rhodes', 'organ'] as const;
export const targetSounds = ['sax', 'trumpet', 'piano'] as const;
export type ChordSound = (typeof chordSounds)[number];
export type TargetSound = (typeof targetSounds)[number];
type Bank = keyof typeof soundBanks;
type Instrument = Exclude<Bank, 'drums'>;

const decoded = new WeakMap<BaseAudioContext, Map<Bank, Promise<AudioBuffer>>>();

export async function loadSounds(ctx: AudioContext, names: readonly Bank[]) {
  let cache = decoded.get(ctx);
  if (!cache) {
    cache = new Map();
    decoded.set(ctx, cache);
  }
  const buffers = await Promise.all([...new Set(names)].map(async (name) => {
    let loading = cache.get(name);
    if (!loading) {
      loading = fetch(soundDirectory + name + '.mp3').then(async (response) => {
        if (!response.ok) throw new Error('Could not fetch instrument samples');
        return ctx.decodeAudioData(await response.arrayBuffer());
      });
      cache.set(name, loading);
    }
    try {
      return [name, await loading] as const;
    } catch (error) {
      if (cache.get(name) === loading) cache.delete(name);
      throw error;
    }
  }));
  return new Map(buffers);
}

export function nearestSample(name: Bank, midi: number): Sample {
  const samples: readonly Sample[] = soundBanks[name];
  return samples.reduce((best, sample) =>
    Math.abs(sample[0] - midi) < Math.abs(best[0] - midi) ? sample : best,
  );
}

// Give the guide tones and extensions room above a separately played bass.
export function spaceChordVoicing(voicing: readonly number[], root: number) {
  const isPerfectFifth = (pitch: number) => (pitch - root + 120) % 12 === 7;
  const pitches = voicing.length > 3 ? voicing.filter((pitch) => !isPerfectFifth(pitch)) : voicing;
  let best = [...pitches];
  let lowestCost = Infinity;

  function choose(index: number, notes: number[], cost: number) {
    if (cost >= lowestCost) return;
    if (index === pitches.length) {
      lowestCost = cost;
      best = [...notes];
      return;
    }
    for (const pitch of [pitches[index], pitches[index] - 12, pitches[index] + 12]) {
      if (pitch < 51 || pitch > 73) continue;
      let nextCost = cost + Math.abs(pitch - 61) + (pitch === pitches[index] ? 0 : 1);
      for (const note of notes) {
        const gap = Math.abs(pitch - note);
        if (gap < 3) nextCost += (3 - gap) * 12;
      }
      notes.push(pitch);
      choose(index + 1, notes, nextCost);
      notes.pop();
    }
  }

  choose(0, [], 0);
  return best.sort((a, b) => a - b);
}

function startSample(
  destination: AudioNode,
  buffer: AudioBuffer,
  sample: Sample,
  midi: number,
  time: number,
  volume: number,
) {
  const ctx = destination.context;
  const [anchor, offset, length, loopStart, loopEnd] = sample;
  const source = ctx.createBufferSource();
  const gain = ctx.createGain();
  source.buffer = buffer;
  source.playbackRate.value = 2 ** ((midi - anchor) / 12);
  gain.gain.value = volume;
  source.connect(gain).connect(destination);
  source.onended = () => {
    source.disconnect();
    gain.disconnect();
  };

  if (loopStart !== undefined && loopEnd !== undefined) {
    source.loop = true;
    source.loopStart = offset + loopStart;
    source.loopEnd = offset + loopEnd;
    source.start(time, offset);
  } else {
    source.start(time, offset, length);
  }
  return { source, gain };
}

export function playNote(
  destination: AudioNode,
  buffer: AudioBuffer,
  name: Instrument,
  midi: number,
  time: number,
  duration: number,
  target = false,
) {
  const ctx = destination.context;
  const volume = target ? .88 : name === 'bass' ? .42 : .45;
  const hold = target ? 1 : name === 'organ' ? .62 : name === 'bass' ? .55 : .74;
  const { source, gain } = startSample(destination, buffer, nearestSample(name, midi), midi, time, volume);

  // Reschedule the end of a held note when the tempo changes mid-chord.
  const release = (end: number) => {
    const now = Math.max(time, ctx.currentTime);
    const finish = Math.max(now + .005, time + (end - time) * hold);
    const fade = Math.max(now, finish - .085);
    const level = gain.gain.value;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(level, fade);
    gain.gain.linearRampToValueAtTime(0, finish);
    source.stop(finish);
  };
  release(time + duration);
  return release;
}

const drumNotes = { ride: 51, hat: 42, kick: 36 } as const;
type Drum = keyof typeof drumNotes;
export function swingDrumHits(beat: number): { drum: Drum; offset: number; accent: boolean }[] {
  const backbeat = beat % 2 === 0;
  return backbeat
    ? [{ drum: 'ride', offset: 0, accent: true },
       { drum: 'hat', offset: 0, accent: false },
       { drum: 'ride', offset: 2 / 3, accent: false }]
    : [{ drum: 'ride', offset: 0, accent: false },
       { drum: 'kick', offset: 0, accent: false }];
}

export function playDrum(destination: AudioNode, buffer: AudioBuffer, name: Drum, time: number, accent: boolean) {
  const midi = drumNotes[name];
  const level = name === 'ride' ? (accent ? .36 : .23) : name === 'hat' ? .22 : .24;
  startSample(destination, buffer, nearestSample('drums', midi), midi, time, level);
}

export function playClick(destination: AudioNode, time: number, accent: boolean) {
  const ctx = destination.context;
  const envelope = ctx.createGain();
  const oscillator = ctx.createOscillator();
  const end = time + .042;

  envelope.gain.setValueAtTime(accent ? .16 : .105, time);
  envelope.gain.exponentialRampToValueAtTime(.0001, end);
  oscillator.type = 'triangle';
  oscillator.frequency.setValueAtTime(accent ? 1330 : 940, time);
  oscillator.frequency.exponentialRampToValueAtTime(accent ? 1050 : 720, end);
  oscillator.connect(envelope).connect(destination);
  oscillator.onended = () => {
    oscillator.disconnect();
    envelope.disconnect();
  };
  oscillator.start(time);
  oscillator.stop(end);
}
