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
  '11': [4, 7, 10, 14, 17],
  m11: [3, 7, 10, 14, 17],
  maj11: [4, 7, 11, 14, 17],
  m13: [3, 7, 10, 14, 17, 21],
  maj13: [4, 7, 11, 14, 21],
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
export const extensionDegrees = [9, 11, 13] as const;
const naturalExtensions = { 9: 14, 11: 17, 13: 21 };
const extensionDegree = (interval: number) => interval <= 15 ? 9 : interval <= 18 ? 11 : 13;
const baseQualities = (Object.keys(shapes) as (keyof typeof shapes)[])
  .sort((a, b) => b.length - a.length);

function chordShape(quality: string) {
  for (const base of baseQualities) {
    if (!quality.startsWith(base)) continue;
    const suffix = quality.slice(base.length);
    if (!/^(?:(?:add|[b#])(?:9|11|13))*$/.test(suffix)) continue;
    const [third, fifth, seventh, ...extra] = shapes[base];
    const extensions = new Map(extra.map((interval) => [extensionDegree(interval), interval]));
    for (const [, modifier, degree] of suffix.matchAll(/(add|[b#])(9|11|13)/g)) {
      const role = Number(degree) as keyof typeof naturalExtensions;
      extensions.set(role, naturalExtensions[role] + (modifier === 'b' ? -1 : modifier === '#' ? 1 : 0));
    }
    return { third, fifth, seventh, sixth: base.includes('6'), extensions };
  }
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
        token.replace('ø7', 'm7b5'),
      );
      const quality = match?.[3].replace(/\(((?:(?:add|[b#])(?:9|11|13))+)\)/g, '$1');
      const shape = quality === undefined ? undefined : chordShape(quality);
      if (!match || quality === undefined || !shape) throw Error(String(index + 1));
      const degree = letters.indexOf(match[1].toUpperCase());
      const offset = match[2] === 'b' ? -1 : match[2] ? 1 : 0;
      const offsetInBar = elapsed;
      elapsed += lengths[position];
      return {
        degree,
        offset,
        quality,
        shape,
        bar: index + 1,
        offsetInBar,
        slash,
        beats: lengths[position],
      };
    });
  });
}

// Manual charts default to concert C. Only the written part gets the sax offset.
const chromaticRoots = 'C Db D Eb E F Gb G Ab A Bb B C'.split(' ');
function chromatic(quality: 'maj7' | 'm7', descending = false) {
  const roots = descending ? [...chromaticRoots].reverse() : chromaticRoots;
  return roots.map(root => root + quality).join('|');
}

export const drills = {
  coltrane: 'Cmaj7 Eb7|Abmaj7 B7|Emaj7 G7|Cmaj7',
  up: chromatic('maj7'),
  down: chromatic('maj7', true),
  minorUp: chromatic('m7'),
  minorDown: chromatic('m7', true),
};

export function analyze(
  input: string,
  key: number,
  part: number,
  original = 0,
  library = false,
) {
  const written = mod(key + part);
  const compact = input.replace(/\s*\|\s*/g, '|').trim();
  const direction =
    compact === drills.up || compact === drills.minorUp
      ? 1
      : compact === drills.down || compact === drills.minorDown
        ? -1
        : 0;
  const coltrane = original === 0 && compact === drills.coltrane;
  let previous: number[] = [];
  const tonic = letters.indexOf(keys[original][0]);
  return parse(input, library).map((event, index) => {
    const { quality, slash } = event;
    // Each pair after the opening tonic is V–I in a key a major third lower.
    const centerOffset = -4 * Math.ceil(index / 2);
    const localKey = coltrane ? mod(written + centerOffset) : undefined;
    const localDegree = index % 2 === 1 ? 4 : 0;
    const degree = mod(event.degree - tonic, 7);
    const root =
      natural[event.degree] + event.offset + distance(key - original);
    const offset = distance(root - key - natural[degree]);
    const { third, fifth, seventh, sixth, extensions } = event.shape;
    const extra = [...extensions.values()];
    // Function belongs to the interval in the chord, even if its printed
    // name is simplified (for example, the diminished seventh of G is E).
    const guide = [
      { pitch: root + third, role: third === 5 ? 4 : 3 },
      {
        pitch: root + seventh,
        role: seventh === fifth ? 5 : sixth ? 6 : 7,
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
    const rootMidi = direction
      ? tonicMidi + (direction < 0 ? 12 : 0) + direction * (event.bar - 1)
      : coltrane
        ? tonicMidi + 12 + centerOffset + natural[localDegree]
        : tonicMidi + natural[degree] + offset;
    if (direction) {
      notes[1] = rootMidi + seventh;
      notes[2] = rootMidi + third;
    }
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
      sixth ? 5 : 6,
      ...Array.from(extensions.keys(), (degree) => degree - 1),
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
    const labels = localKey === undefined
      ? best.map(readable)
      : intervals.map((interval, i) =>
        spell(localDegree + degrees[i], root + part + interval, localKey),
      );
    const writtenRootLetter = letters.indexOf(labels[0][0]) - letters.indexOf(keys[written][0]);
    const practiceExtensions = extensionDegrees.map((role) => {
      const specified = extensions.get(role);
      const natural = naturalExtensions[role];
      // An unqualified altered dominant leaves a choice of tensions.
      const interval = specified ?? natural + (quality.startsWith('7alt') ? (role === 11 ? 1 : -1) : 0);
      return {
        name: specified === undefined
          ? readable(spell(writtenRootLetter + role - 1, root + part + interval, written))
          : labels[intervals.indexOf(specified)],
        midi: rootMidi + interval,
        added: specified === undefined,
        alteration: accidental(interval - natural),
      };
    });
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
      practiceExtensions,
      fixed: [
        third === 5 ? null : { name: labels[1], midi: rootMidi + third },
        { name: labels[2], midi: rootMidi + fifth },
        seventh === fifth || sixth
          ? null
          : { name: labels[3], midi: rootMidi + seventh },
      ],
      roles: voices.map((v) => v.role),
      names,
      chord: names[0] + quality.replaceAll('b', '♭').replaceAll('#', '♯') + tail,
      numeral: localKey === undefined
        ? accidental(offset) + numeral + suffix.replaceAll('b', '♭').replaceAll('#', '♯')
        : roman[localDegree] + suffix + ' · ' + keys[localKey],
      bass,
      voicing,
    };
  });
}
export type Chart = ReturnType<typeof analyze>;

// Preserve the original root and two guide indices in saved links.
// An empty name denotes a rest. Added extensions only sound in the target line.
export function practiceChart(chart: Chart): Chart {
  return chart.map((c) => ({
    ...c,
    names: [...c.names, ...c.fixed.map((t) => t?.name ?? ''), ...c.practiceExtensions.map((t) => t.name)],
    notes: [...c.notes, ...c.fixed.map((t) => t?.midi ?? 0), ...c.practiceExtensions.map((t) => t.midi)],
    roles: [...c.roles, 3, 5, 7, ...extensionDegrees],
  }));
}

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
    if (!name) return null;
    const midi = c.notes[voice] + part;
    return (
      letters.indexOf(name[0]) +
      7 * Math.round((midi - 60 - pitchOf(name)) / 12)
    );
  });
  const sounding = steps.filter((step): step is number => step !== null);
  const center = sounding.length
    ? (Math.min(...sounding) + Math.max(...sounding)) / 2
    : 0;
  const middle = bassClef ? 0 : 5;
  const shift = 7 * Math.round((middle - center) / 7);
  return chart.map((c, i) => {
    const step = steps[i];
    if (step === null) return c.tones;
    const target = step + shift;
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
