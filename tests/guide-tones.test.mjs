import test from 'node:test';
import assert from 'node:assert/strict';
import { analyze, parse } from '../src/projects/guide-tones/music.ts';

const cadence = 'Dm7 | G7 | Cmaj7';
test('guide tones and roots resolve through a ii–V–I', () => {
  const chart = analyze(cadence, 0, 0);
  assert.deepEqual(
    chart.map((c) => c.names),
    [
      ['D', 'C', 'F'],
      ['G', 'B', 'F'],
      ['C', 'B', 'E'],
    ],
  );
  assert.deepEqual(
    chart.map((c) => c.notes[0]),
    [50, 55, 48],
  );
  assert.deepEqual(
    chart.map((c) => c.numeral),
    ['ii7', 'V7', 'Imaj7'],
  );
});
test('instrument parts transpose notation and preserve the audio in every key', () => {
  for (const [part, symbols] of [
    [7, ['Am7', 'D7', 'Gmaj7']],
    [9, ['Bm7', 'E7', 'Amaj7']],
    [2, ['Em7', 'A7', 'Dmaj7']],
  ]) {
    assert.deepEqual(
      analyze(cadence, 0, part).map((c) => c.chord),
      symbols,
    );
    for (let k = 0; k < 12; k++) {
      const audio = ({ notes, bass, voicing }) => [notes, bass, voicing];
      assert.deepEqual(
        analyze(cadence, k, part).map(audio),
        analyze(cadence, k, 0).map(audio),
      );
      assert.equal(analyze(cadence, k, part)[2].notes[0] % 12, k);
    }
  }
});
test('flat keys, diminished chords and accidentals', () => {
  assert.deepEqual(
    analyze(cadence, 3, 0).map((c) => c.chord),
    ['Fm7', 'B♭7', 'E♭maj7'],
  );
  assert.equal(analyze('Bø7', 0, 0)[0].numeral, 'viiø7');
  assert.deepEqual(analyze('Cdim7', 0, 0)[0].names, ['C', 'A', 'E♭']);
});
test('bar durations and invalid symbols', () => {
  assert.deepEqual(
    parse('| Dm7 G7 | Cmaj7 |').map((c) => c.beats),
    [2, 2, 4],
  );
  for (const text of [
    '',
    'Dm7 || G7',
    'C7 D7 E7',
    'Cconstructor',
    '<svg>',
    'C7 | '.repeat(65),
  ])
    assert.throws(() => parse(text));
});

import { readFileSync } from 'node:fs';
import { keys } from '../src/projects/guide-tones/music.ts';
import { draftChords } from '../src/projects/guide-tones/chart-text.ts';
test('all 93 library tunes retain bar count, duration and sounding pitch', () => {
  const data = JSON.parse(
    readFileSync(
      new URL('../public/data/chords-wjazzd.json', import.meta.url),
      'utf8',
    ),
  );
  assert.equal(data.charts.length, 93);
  for (const tune of data.charts) {
    const text = tune.sections
      .flatMap((s) => s.bars.map((b) => b.join(' ')))
      .join('|');
    const k = keys.indexOf(
      (tune.key ?? 'D minor').split(' ')[0].replace('b', '♭'),
    );
    assert.ok(k >= 0);
    const concert = analyze(text, k, 0, k, true);
    assert.equal(concert.at(-1).bar, tune.bars);
    assert.equal(
      concert.reduce((sum, c) => sum + c.beats, 0),
      4 * tune.bars,
    );
    for (const part of [2, 7, 9]) {
      const chart = analyze(text, k, part, k, true);
      chart.forEach((c, i) => {
        assert.deepEqual(c.notes, concert[i].notes);
        assert.ok(c.tones.every((t) => !/[FC]♭|[BE]♯|♭♭|♯♯/.test(t.name)));
        assert.ok(c.names.every((n) => c.tones.some((t) => t.name === n)));
        assert.ok([...c.notes, c.bass, ...c.voicing].every(Number.isFinite));
      });
    }
  }
});
test('chart draft preserves split bars, slash bass, repeats and uncertain symbols', () => {
  const draft = draftChords(
    'Title\n| D−7 G7 | CΔ7 / E | % |\nBø7 | E7 | A♭maj7 | ?',
  );
  assert.equal(
    draft.text,
    'Dm7 G7 | Cmaj7/E | Cmaj7/E | Bm7b5 | E7 | Abmaj7 | ?',
  );
  assert.equal(draft.inferred, false);
  assert.equal(draftChords('Dm7 G7 Cmaj7').inferred, true);
});
test('Stella changes transpose from B flat into alto notation', () => {
  assert.deepEqual(
    analyze('Em7b5 | A7b9 | Bbmaj7', 10, 9, 10).map((c) => c.chord),
    ['C♯m7♭5', 'F♯7♭9', 'Gmaj7'],
  );
});

test('complete written chord and target spelling', () => {
  const chart = analyze('Em7b5 | A7b9 | Ab7#11 | Gaug | Cmaj7/E', 10, 0, 10);
  assert.deepEqual(
    chart.map((c) => c.tones.map((t) => t.name)),
    [
      ['E', 'G', 'B♭', 'D'],
      ['A', 'C♯', 'E', 'G', 'B♭'],
      ['A♭', 'C', 'E♭', 'G♭', 'D'],
      ['G', 'B', 'D♯'],
      ['E', 'C', 'G', 'B'],
    ],
  );
  for (const part of [0, 2, 7, 9])
    for (const c of analyze('Dm7 | G7 | Cmaj7', 0, part))
      for (const name of c.names)
        assert.equal(c.tones.filter((t) => t.name === name).length, 1);
});

import {
  beatPlan,
  loopRange,
  readPractice,
} from '../src/projects/guide-tones/practice.ts';
test('click stays on beats 2 and 4 across split bars', () => {
  const clicks = [
    ...beatPlan(2, 0, 'swing'),
    ...beatPlan(1, 2, 'swing'),
    ...beatPlan(1, 3, 'swing'),
  ];
  assert.deepEqual(
    clicks.filter((b) => b.click).map((b) => b.beat),
    [2, 4],
  );
  assert.equal(
    beatPlan(4, 0, 'off').some((b) => b.click),
    false,
  );
  assert.equal(
    beatPlan(4, 0, 'all').every((b) => b.click),
    true,
  );
});
test('dragging backwards selects an inclusive range within the chart', () => {
  assert.deepEqual(loopRange(8, 3, 9), [3, 8]);
  assert.deepEqual(loopRange(0, 64, 4), [1, 4]);
});
test('practice fragment preserves sharps, plus signs, Japanese titles and sax settings', () => {
  const chart = 'C#7 | F♯maj7',
    title = '練習 + 1';
  const state = readPractice(
    '#' +
      new URLSearchParams({
        chart,
        title,
        part: '9',
        voice: '0',
        tempo: '137',
        start: '2',
        end: '3',
        metro: 'swing',
      }),
  );
  assert.deepEqual(
    [
      state.chart,
      state.title,
      state.part,
      state.voice,
      state.tempo,
      state.start,
      state.end,
      state.mode,
    ],
    [chart, title, 9, 0, 137, 2, 3, 'swing'],
  );
  assert.equal(readPractice('#chart=G7&tempo=9000&key=-2').tempo, 90);
  assert.equal(readPractice('#chart=' + 'x'.repeat(6001)), undefined);
});

test('the final root descends a fifth on the staff and in playback', () => {
  for (const part of [0, 2, 7, 9]) {
    const chart = analyze(cadence, 0, part);
    const [d, g, c] = chart.map((chord) => chord.tones[0].step);
    assert.deepEqual([g - d, c - g], [3, -4]);
    assert.equal(chart[2].notes[0] - chart[1].notes[0], -7);
    assert.equal(chart[2].bass - chart[1].bass, -7);
  }
});

test('I sits one whole step below ii across all keys and written parts', () => {
  for (let key = 0; key < 12; key++)
    for (const part of [0, 2, 7, 9]) {
      const [ii, v, i] = analyze(cadence, key, part);
      assert.equal(i.notes[0] - ii.notes[0], -2);
      assert.equal(i.bass - ii.bass, -2);
      assert.equal(v.notes[0] - ii.notes[0], 5);
      assert.equal(i.tones[0].step - ii.tones[0].step, -1);
      assert.equal(i.tones[0].step - v.tones[0].step, -4);
    }
});

import {
  syllable,
  practiceModes,
} from '../src/projects/guide-tones/practice.ts';
test('fixed do follows the written sax notes and keeps accidentals', () => {
  for (const [part, pair] of [
    [0, ['ド', 'シ']],
    [9, ['ラ', 'ソ♯']],
    [2, ['レ', 'ド♯']],
  ]) {
    assert.deepEqual(
      analyze('Dm7 | G7', 0, part).map((c) => syllable(c.names[1], true)),
      pair,
    );
  }
  assert.equal(syllable('B♭', true), 'シ♭');
});
test('listen, sing and play presets provide audible practice cues', () => {
  assert.deepEqual(practiceModes.listen, {
    back: true,
    lead: true,
    count: false,
  });
  assert.deepEqual(practiceModes.sing, {
    back: false,
    lead: true,
    count: true,
  });
  assert.deepEqual(practiceModes.play, {
    back: true,
    lead: false,
    count: true,
  });
});

test('French horn links preserve the F part', () => {
  assert.equal(readPractice('#chart=Cmaj7&part=7&instrument=horn').part, 7);
});

test('enharmonic spelling keeps the chord, bass, staff and guide tones together', () => {
  const [ii, v, dim] = analyze('Em7/G | A7 | Bbdim7', 11, 9, 11);
  assert.equal(ii.chord, 'C♯m7/E');
  assert.deepEqual(
    ii.tones.map((t) => t.name),
    ['E', 'C♯', 'G♯', 'B'],
  );
  assert.equal(v.chord, 'F♯7');
  assert.deepEqual(
    dim.tones.map((t) => t.name),
    ['G', 'B♭', 'D♭', 'E'],
  );
  assert.equal(dim.tones[3].step - dim.tones[0].step, 5);
  const roots = analyze('Fb | Cb | B# | E#', 0, 0);
  assert.deepEqual(
    roots.map((c) => c.chord),
    ['E', 'B', 'C', 'F'],
  );
});

import { writtenLine, introChart } from '../src/projects/guide-tones/music.ts';

test('role follows the chord interval through simplification and voice swaps', () => {
  const [dim] = analyze('Gdim7', 0, 0);
  assert.equal(dim.names[1], 'E');
  assert.equal(dim.roles[1], 7);
  assert.deepEqual(analyze('C6', 0, 0)[0].roles, [1, 6, 3]);
  assert.deepEqual(analyze('C7sus4', 0, 0)[0].roles, [1, 7, 4]);
  assert.deepEqual(analyze('C', 0, 0)[0].roles, [1, 5, 3]);
});

test('lesson has two playable paths in all instrument groups', () => {
  for (const [part, roots, moving, held] of [
    [0, ['D', 'G'], ['C', 'B'], 'F'],
    [2, ['E', 'A'], ['D', 'C♯'], 'G'],
    [9, ['B', 'E'], ['A', 'G♯'], 'D'],
    [7, ['A', 'D'], ['G', 'F♯'], 'C'],
  ]) {
    const pair = analyze(introChart, 0, part);
    assert.deepEqual(
      pair.map((c) => c.names[0]),
      roots,
    );
    assert.deepEqual(
      pair.map((c) => c.names[1]),
      moving,
    );
    assert.deepEqual(
      pair.map((c) => c.names[2]),
      [held, held],
    );
    assert.deepEqual(
      pair.map((c) => c.roles),
      [
        [1, 7, 3],
        [1, 3, 7],
      ],
    );
    assert.deepEqual(
      pair.map((c) => c.beats),
      [4, 4],
    );
    assert.deepEqual(
      pair[1].notes.map((n, i) => n - pair[0].notes[i]),
      [5, -1, 0],
    );
  }
});

test('every selected voice keeps its exact sounding intervals on the staff across all 93 tunes', () => {
  const { charts } = JSON.parse(
    readFileSync(new URL('../public/data/chords-wjazzd.json', import.meta.url)),
  );
  let transitions = 0;
  for (const tune of charts) {
    const text = tune.sections
      .flatMap((s) => s.bars.map((b) => b.join(' ')))
      .join('|');
    const key = keys.indexOf(
      (tune.key ?? 'D minor').split(' ')[0].replace('b', '♭'),
    );
    for (const part of [0, 2, 7, 9]) {
      const chart = analyze(text, key, part, key, true);
      for (const bass of part === 0 ? [true, false] : [false]) {
        for (const voice of [0, 1, 2]) {
          const line = writtenLine(chart, voice, part, bass);
          let reference;
          line.forEach((tones, i) => {
            const c = chart[i];
            assert.equal(tones.length, c.tones.length);
            const target = tones.find((t) => t.name === c.names[voice]);
            const { step, name } = target;
            const letter = ((step % 7) + 7) % 7;
            assert.equal('CDEFGAB'[letter], name[0]);
            const pitch =
              Math.floor(step / 7) * 12 +
              [0, 2, 4, 5, 7, 9, 11][letter] +
              (name[1] === '♭' ? -1 : name[1] === '♯' ? 1 : 0);
            const offset = pitch - c.notes[voice] - part;
            reference ??= offset;
            assert.equal(offset, reference, tune.title + ' bar ' + c.bar);
            assert.ok(offset % 12 === 0);
            if (i && voice && !part && !bass) transitions++;
          });
        }
      }
    }
  }
  assert.equal(transitions, 6898);
});

import { maskStaves } from '../src/projects/guide-tones/image-chart.ts';
test('OCR masks five staff lines without removing chord text or isolated rules', () => {
  const pixels = new Uint8Array(200 * 120).fill(255);
  for (const y of [10, 50, 60, 70, 80, 90])
    pixels.fill(0, y * 200, (y + 1) * 200);
  pixels[25 * 200 + 70] = 0;
  maskStaves(pixels, 200, 120);
  assert.equal(pixels[25 * 200 + 70], 0);
  assert.equal(pixels[10 * 200], 0);
  assert.ok(pixels.slice(50 * 200, 91 * 200).every((n) => n === 255));
});

import { beatClock } from '../src/projects/guide-tones/practice.ts';
test('Central Park West keeps 40 quarter beats including the six split bars', () => {
  const { charts } = JSON.parse(
    readFileSync(new URL('../public/data/chords-wjazzd.json', import.meta.url)),
  );
  const tune = charts.find((c) => c.slug === 'central-park-west');
  const chart = analyze(
    tune.sections.flatMap((s) => s.bars.map((b) => b.join(' '))).join('|'),
    11,
    0,
    11,
    true,
  );
  for (const bpm of [40, 60, 90, 120, 200]) {
    const clock = beatClock(0);
    const starts = [];
    for (const c of chart) {
      starts.push(clock.next);
      for (const { beat } of beatPlan(c.beats, c.offsetInBar, 'all')) {
        const actual = clock.advance(bpm);
        assert.ok(
          Math.abs(actual - (((c.bar - 1) * 4 + beat - 1) * 60) / bpm) < 1e-8,
        );
      }
    }
    assert.ok(Math.abs(clock.next - 2400 / bpm) < 1e-8);
    if (bpm === 120) assert.deepEqual(starts.slice(0, 4), [0, 1, 1.5, 2]);
  }
});
test('tempo changes within count-ins and sustained chords use the next beat', () => {
  const clock = beatClock(0);
  assert.deepEqual(
    [60, 120, 120, 60, 60, 120, 120, 120].map((n) => clock.advance(n)),
    [0, 1, 1.5, 2, 3, 4, 4.5, 5],
  );
  clock.resume(10);
  assert.equal(clock.advance(60), 10.01);
});
