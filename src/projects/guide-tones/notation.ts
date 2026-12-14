type StaffTone = { name: string; step: number };

const staffX = 73;
const noteheadRadius = 5;
const secondOffset = 12;

export function layoutNoteheads(tones: StaffTone[], bassClef = false) {
  // C3 sits five diatonic steps above the bottom ledger line in bass clef.
  const clefOffset = bassClef ? 5 : 0;
  const notes = tones.map(({ name, step }) => ({
    name,
    y: 54 - 4 * (step + clefOffset),
    x: staffX,
  }));
  const top = notes[notes.length - 1].y;
  const bottom = notes[0].y;
  const up = (top + bottom) / 2 > 30;
  // Start on the stem side and alternate columns through each run of seconds.
  // A third or wider interval starts a fresh run.
  const ordered = up ? notes : [...notes].reverse();
  let previousY = Infinity;
  let displaced = false;
  for (const note of ordered) {
    displaced = Math.abs(note.y - previousY) === 4 && !displaced;
    if (displaced) note.x += up ? secondOffset : -secondOffset;
    previousY = note.y;
  }
  return { notes, top, bottom, up };
}

export function staff(
  tones: StaffTone[],
  target: string,
  beats: number,
  bassClef = false,
) {
  const { notes, top, bottom, up } = layoutNoteheads(tones, bassClef);
  const columns: number[] = [];
  const accidentalX = Math.min(...notes.map((note) => note.x)) - 10;
  const width = 104;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', [0, -18, width, 104].join(' '));
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', tones.map((t) => t.name).join(' '));
  function shape(tag: string, attrs: Record<string, string | number>) {
    const element = document.createElementNS(svg.namespaceURI, tag);
    for (const [k, v] of Object.entries(attrs))
      element.setAttribute(k, String(v));
    svg.append(element);
    return element;
  }
  if (bassClef) {
    shape('path', {
      d: 'M6 22 C6 11 23 10 23 22 C23 32 13 38 4 41 C12 36 19 31 19 21 C19 13 9 13 7 22Z',
      fill: 'currentColor',
    });
    shape('circle', { cx: 8, cy: 22, r: 3, fill: 'currentColor' });
    for (const cy of [18, 26])
      shape('circle', { cx: 27, cy, r: 1.6, fill: 'currentColor' });
    for (const child of svg.children) child.classList.add('clef');
  } else {
    shape('path', {
      d: 'M19 44 C6 39 15 26 24 33 C34 42 15 54 7 41 C-1 27 30 20 19 3 C7 13 25 48 21 55 C18 62 9 58 12 54',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': 2.4,
      'stroke-linecap': 'round',
    });
    shape('circle', { cx: 13, cy: 54, r: 2.7, fill: 'currentColor' });

    for (const child of svg.children) {
      child.classList.add('clef');
      child.setAttribute('transform', 'translate(-1 4) scale(.88)');
    }
  }
  for (let line = 54; line <= bottom; line += 8) ledger(line);
  for (let line = 6; line >= top; line -= 8) ledger(line);
  function ledger(y: number) {
    const reaching = notes.filter((note) => y >= 54 ? note.y >= y : note.y <= y);
    const left = Math.min(staffX, ...reaching.map((note) => note.x)) - 10;
    const right = Math.max(staffX, ...reaching.map((note) => note.x)) + 11;
    shape('path', {
      d: 'M' + left + ' ' + y + 'H' + right,
      stroke: 'currentColor',
      'stroke-width': 1.3,
    });
  }
  if (beats < 4) {
    shape('path', {
      d: up
        ? 'M' + (staffX + noteheadRadius) + ' ' + bottom + 'V' + (top - 18)
        : 'M' + (staffX - noteheadRadius) + ' ' + top + 'V' + (bottom + 18),
      stroke: 'currentColor',
      'stroke-width': 1.6,
    });
  }
  for (const { name, y, x: cx } of notes) {
    const active = name === target;
    const color = active ? '#cc4505' : '#173c39';
    const accidental = name.slice(1);
    if (accidental) {
      let column = 0;
      while (columns[column] !== undefined && columns[column] - y < 20)
        column++;
      columns[column] = y;
      shape('text', {
        x: accidentalX - column * 11,
        y: y + (accidental.includes('♭') ? 3 : 6),
        'text-anchor': 'end',
        'font-size': 18,
        'font-family': 'serif',
        fill: color,
      }).textContent = accidental;
    }
    const notehead = shape('ellipse', {
      cx,
      cy: y,
      rx: noteheadRadius,
      ry: 3,
      transform: 'rotate(-14 ' + cx + ' ' + y + ')',
      stroke: color,
      'stroke-width': 1.9,
      fill: beats === 1 ? color : 'var(--paper,white)',
    });
    if (active) notehead.classList.add('target');
  }
  return svg;
}
