import { chordSounds, targetSounds } from './sound.ts';

export const minTempo = 40;
export const maxTempo = 300;

export function beatPlan(beats: number, offset: number, mode: string) {
  return Array.from({ length: beats }, (_, i) => ({
    beat: offset + i + 1,
    click: mode === 'all' || (mode === 'swing' && (offset + i) % 2 === 1),
  }));
}
export function loopRange(a: number, b: number, bars: number) {
  const bound = (n: number) => Math.max(1, Math.min(bars, Math.trunc(n) || 1));
  return [bound(Math.min(a, b)), bound(Math.max(a, b))];
}
export type BackingMode = 'chords' | 'root' | 'rootless';

export function practicePitches(
  chord: { notes: number[]; names: string[]; bass: number; voicing: number[] },
  voice: number,
  mode: BackingMode,
  back: boolean,
  lead: boolean,
) {
  let backing: number[] = [];
  if (back) {
    if (mode === 'root') backing = [chord.notes[0]];
    else if (mode === 'rootless') backing = chord.voicing;
    else backing = [chord.bass, ...chord.voicing];
  }
  const pitch = chord.notes[voice];
  // The root and target can be the same note in interval practice.
  const unison = mode === 'root' && backing.includes(pitch);
  const target = lead && chord.names[voice] && !unison ? pitch : undefined;
  return { backing, target };
}

export function readPractice(hash: string) {
  const p = new URLSearchParams(hash.replace(/^#/, ''));
  const int = (key: string, min: number, max: number, fallback: number) => {
    const n = Number(p.get(key));
    return p.has(key) && Number.isInteger(n) && n >= min && n <= max
      ? n
      : fallback;
  };
  const chart = p.get('chart') || '';
  if (!chart || chart.length > 6000) return;
  const backing = p.get('backing');
  const backingMode: BackingMode = backing === 'root' || backing === 'rootless' || backing === 'chords'
    ? backing
    : p.get('rootless') === '1' ? 'rootless' : 'chords';
  return {
    chart,
    backing: backingMode,
    chordSound: chordSounds.find((name) => name === p.get('chord-sound')) ?? 'rhodes',
    targetSound: targetSounds.find((name) => name === p.get('target-sound')) ?? 'trumpet',
    swingDrums: p.get('swing-drums') === '1',
    title: (p.get('title') || '').slice(0, 120),
    original: int('original', 0, 11, 0),
    voice: int('voice', 0, 8, 1),
    key: int('key', 0, 11, 0),
    part: [0, 2, 7, 9].includes(Number(p.get('part')))
      ? Number(p.get('part'))
      : 0,
    tempo: int('tempo', minTempo, maxTempo, 90),
    start: int('start', 1, 64, 1),
    end: int('end', 1, 64, 64),
    mode: ['all', 'swing'].includes(p.get('metro') || '')
      ? p.get('metro')!
      : 'off',
    p,
  };
}

// Use the written part, including accidentals, for fixed-do syllables.
export function syllable(note: string, ja: boolean) {
  const names = ja
    ? ['ド', 'レ', 'ミ', 'ファ', 'ソ', 'ラ', 'シ']
    : ['Do', 'Re', 'Mi', 'Fa', 'Sol', 'La', 'Ti'];
  return names['CDEFGAB'.indexOf(note[0])] + note.slice(1);
}
// The phone always keeps at least one practice track audible.
export function toggleTrack(
  back: boolean,
  lead: boolean,
  track: 'back' | 'lead',
) {
  return track === 'back'
    ? { back: !back, lead: lead || back }
    : { back: back || lead, lead: !lead };
}

// One interval at a time, so live BPM edits apply at the next beat boundary.
export function beatClock(start: number) {
  let next = start;
  return {
    get next() {
      return next;
    },
    resume(now: number) {
      if (next < now) next = now + 0.01;
    },
    advance(bpm: number) {
      const time = next;
      next += 60 / bpm;
      return time;
    },
  };
}
