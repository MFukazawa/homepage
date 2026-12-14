export const keys = [
  'C',
  'D♭',
  'D',
  'E♭',
  'E',
  'F',
  'F♯',
  'G',
  'A♭',
  'A',
  'B♭',
  'B',
];
const letters = 'CDEFGAB';
const natural = [0, 2, 4, 5, 7, 9, 11];
const roman = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
const shapes = {
  '': [4, 7, 7],
  m: [3, 7, 7],
  aug: [4, 8, 8],
  '6': [4, 7, 9],
  m6: [3, 7, 9],
  '69': [4, 7, 9, 14],
  m11: [3, 7, 10, 14, 17],
  '7sus4': [5, 7, 10],
  '7alt': [4, 8, 10, 13],
  '7#9': [4, 7, 10, 15],
  '7#11': [4, 7, 10, 18],
  '13': [4, 7, 10, 21],
  mMaj7: [3, 7, 11],
  maj7: [4, 7, 11],
  m7: [3, 7, 10],
  '7': [4, 7, 10],
  m7b5: [3, 6, 10],
  dim7: [3, 6, 9],
  '9': [4, 7, 10, 14],
  m9: [3, 7, 10, 14],
  maj9: [4, 7, 11, 14],
  '7b9': [4, 7, 10, 13],
};
const mod = (x: number, n = 12) => ((x % n) + n) % n;
const distance = (x: number) => mod(x + 6) - 6;
const accidental = (x: number) => (x < 0 ? '♭'.repeat(-x) : '♯'.repeat(x));
function spell(degree: number, pitch: number, key: number) {
  const letter = mod(letters.indexOf(keys[key][0]) + degree, 7);
  return letters[letter] + accidental(distance(pitch - natural[letter]));
}

function pitchOf(name: string) {
  return (
    natural[letters.indexOf(name[0])] +
    (name.length - 1) * (name[1] === 'b' || name[1] === '♭' ? -1 : 1)
  );
}
export function parse(input: string, library = false) {
  const bars = input
    .trim()
    .replace(/^\||\|$/g, '')
    .split('|');
  if (bars.length > 64) throw Error('64');
  return bars.flatMap((bar, index) => {
    const tokens = bar.trim().split(/\s+/);
    if (!(library && tokens.length === 3) && ![1, 2, 4].includes(tokens.length))
      throw Error(String(index + 1));
    const lengths =
      tokens.length === 3 ? [2, 1, 1] : tokens.map(() => 4 / tokens.length);
    let elapsed = 0;
    return tokens.map((raw, position) => {
      const [token, slash, ...rest] = raw
        .replaceAll('♭', 'b')
        .replaceAll('♯', '#')
        .split('/');
      if (rest.length || (slash !== undefined && !/^[A-G][b#]?$/.test(slash)))
        throw Error(String(index + 1));
      const match = /^([A-Ga-g])([#b]?)(.*)$/.exec(
        token.replaceAll('♭', 'b').replaceAll('♯', '#').replace('ø7', 'm7b5'),
      );
      if (!match || !Object.hasOwn(shapes, match[3]))
        throw Error(String(index + 1));
      const degree = letters.indexOf(match[1].toUpperCase());
      const offset = match[2] === 'b' ? -1 : match[2] ? 1 : 0;
      const quality = match[3] as keyof typeof shapes;
      const offsetInBar = elapsed;
      elapsed += lengths[position];
      return {
        degree,
        offset,
        quality,
        bar: index + 1,
        offsetInBar,
        slash,
        beats: lengths[position],
      };
    });
  });
}

// Manual charts default to concert C. Only the written part gets the sax offset.
export function analyze(
  input: string,
  key: number,
  part: number,
  original = 0,
  library = false,
) {
  const written = mod(key + part);
  let previous: number[] = [];
  const tonic = letters.indexOf(keys[original][0]);
  return parse(input, library).map((event) => {
    const { quality, slash } = event;
    const degree = mod(event.degree - tonic, 7);
    const root =
      natural[event.degree] + event.offset + distance(key - original);
    const offset = distance(root - key - natural[degree]);
    const [third, fifth, seventh, ...extra] = shapes[quality];
    // Function belongs to the interval in the chord, even if its printed
    // name is simplified (for example, the diminished seventh of G is E).
    const guide = [
      { pitch: root + third, role: third === 5 ? 4 : 3 },
      {
        pitch: root + seventh,
        role: seventh === fifth ? 5 : quality.includes('6') ? 6 : 7,
      },
    ];
    // Choose the pairing with the least total movement, keeping both voices distinct.
    const cost = (pair: typeof guide) =>
      pair.reduce(
        (sum, g, i) => sum + Math.abs(distance(g.pitch - previous[i + 1])),
        0,
      );
    if (!previous.length || cost([...guide].reverse()) < cost(guide))
      guide.reverse();
    const voices = [{ pitch: root, role: 1 }, ...guide];
    const notes = voices.map(({ pitch }, i) => {
      const anchor = previous[i] ?? [55, 69, 62][i];
      return anchor + distance(pitch - anchor);
    });
    // Fold long sequences of fourths back into a singable register.
    notes.forEach((n, i) => {
      if (n < 46) notes[i] += 12;
      if (n > 76 - i * 2) notes[i] -= 12;
    });
    // Anchor the register at the tonic so ii–V–I always outlines +2, +7, 0.
    // Keep the tonic within A2–Ab3 for singing. Guide tones move independently.
    const tonicMidi = 45 + mod(key - 45);
    const rootMidi = tonicMidi + natural[degree] + offset;
    notes[0] = rootMidi;
    previous = notes;
    const numeral = third === 3 ? roman[degree].toLowerCase() : roman[degree];
    const suffix = quality
      .replace(/^m(?!aj)/, '')
      .replace('7b5', 'ø7')
      .replace('dim', '°');
    const bassPitch = slash ? pitchOf(slash) + key - original : root;
    const bass = slash ? 42 + mod(bassPitch - 42) : rootMidi - 12;
    // Keep extensions above the seventh and preserve diatonic spelling.
    const intervals = [0, third, fifth, seventh, ...extra];
    const degrees = [
      0,
      third === 5 ? 3 : 2,
      4,
      quality.includes('6') ? 5 : 6,
      ...extra.map((n) => (n <= 15 ? 8 : n <= 18 ? 10 : 12)),
    ];
    // Prefer the original scale degree, but compare enharmonic roots as
    // whole chords so a D♭m7 becomes C♯m7 with a correctly spelled third.
    const difficult = (name: string) =>
      name.length > 2 || ['F♭', 'C♭', 'B♯', 'E♯'].includes(name);
    const readable = (name: string) =>
      difficult(name) ? keys[mod(pitchOf(name))] : name;
    const rootPitch = mod(root + part);
    const candidates = [
      degree,
      degree - 1,
      degree + 1,
      letters.indexOf(keys[rootPitch][0]) - letters.indexOf(keys[written][0]),
    ]
      .map((d) =>
        intervals.map((n, i) =>
          spell(d + degrees[i], root + n + part, written),
        ),
      )
      .filter(
        ([name]) =>
          !difficult(name) && (rootPitch !== written || name === keys[written]),
      );
    // Ties retain the source spelling. Keep the tonic consistent with the key.
    const best = candidates.reduce((a, b) =>
      a.filter(difficult).length <= b.filter(difficult).length ? a : b,
    );
    const labels = best.map(readable);
    const names = voices.map((v) => labels[intervals.indexOf(v.pitch - root)]);
    const writtenMidi = rootMidi + (part === 9 ? -3 : part);
    // Position the displayed letter, including octave crossings after respelling.
    const stepAt = (name: string, midi: number) =>
      letters.indexOf(name[0]) +
      7 * Math.round((midi - 48 - pitchOf(name)) / 12);
    const tones = intervals.flatMap((interval, i) => {
      if (intervals.indexOf(interval) !== i) return [];
      const name = labels[i];
      return [{ name, step: stepAt(name, writtenMidi + interval) }];
    });
    let tail = '';
    if (slash) {
      const name =
        tones.find((t) => mod(pitchOf(t.name) - bassPitch - part) === 0)
          ?.name ??
        readable(
          spell(letters.indexOf(slash[0]) - tonic, bassPitch + part, written),
        );
      tail = '/' + name;
      const step = stepAt(name, writtenMidi - mod(root - bassPitch));
      if (!tones.some((t) => t.name === name)) tones.unshift({ name, step });
      else if (tones[0].name !== name) {
        tones.splice(
          tones.findIndex((t) => t.name === name),
          1,
        );
        tones.unshift({ name, step });
      }
    }
    const voicing = [...new Set([third, fifth, seventh, ...extra])].map(
      (n) => 55 + mod(root + n - 55),
    );
    return {
      ...event,
      tones,
      notes,
      roles: voices.map((v) => v.role),
      names,
      chord: names[0] + quality.replace('b', '♭').replace('#', '♯') + tail,
      numeral: accidental(offset) + numeral + suffix.replace('b', '♭'),
      bass,
      voicing,
    };
  });
}
export type Chart = ReturnType<typeof analyze>;

// Choose a single octave for the entire selected line. Other chord tones may
// invert to fit the staff, but never independently wrap the highlighted note.
export function writtenLine(
  chart: Chart,
  voice: number,
  part: number,
  bassClef = false,
) {
  const steps = chart.map((c) => {
    const name = c.names[voice];
    const midi = c.notes[voice] + part;
    return (
      letters.indexOf(name[0]) +
      7 * Math.round((midi - 60 - pitchOf(name)) / 12)
    );
  });
  const center = (Math.min(...steps) + Math.max(...steps)) / 2;
  const middle = bassClef ? 0 : 5;
  const shift = 7 * Math.round((middle - center) / 7);
  return chart.map((c, i) => {
    const target = steps[i] + shift;
    const occupied = new Set([target]);
    const result = [{ name: c.names[voice], step: target }];
    for (const tone of c.tones) {
      if (tone.name === c.names[voice]) continue;
      const choices = Array.from(
        { length: 5 },
        (_, j) => letters.indexOf(tone.name[0]) + 7 * (j - 2),
      );
      const score = (step: number) =>
        Math.abs(step - middle) +
        Math.abs(step - target) * 0.4 +
        (occupied.has(step - 1) || occupied.has(step + 1) ? 3 : 0);
      const step = choices
        .filter((s) => !occupied.has(s))
        .reduce((a, b) => (score(a) <= score(b) ? a : b));
      occupied.add(step);
      result.push({ name: tone.name, step });
    }
    return result.sort((a, b) => a.step - b.step);
  });
}

export const introChart = 'Dm7|G7';
