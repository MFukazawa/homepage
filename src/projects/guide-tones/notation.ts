export function staff(
  tones: { name: string; step: number }[],
  target: string,
  beats: number,
  bassClef = false,
) {
  // C3 sits five diatonic steps above the bottom ledger line in bass clef.
  if (bassClef) tones = tones.map((t) => ({ ...t, step: t.step + 5 }));
  const top = 54 - 4 * tones[tones.length - 1].step;
  const bottom = 54 - 4 * tones[0].step;
  const columns: number[] = [];
  const notes = tones.map(({ name, step }, i) => {
    const y = 54 - 4 * step;
    const accidental = name.slice(1);
    let column = 0;
    if (accidental) {
      while (columns[column] !== undefined && columns[column] - y < 20)
        column++;
      columns[column] = y;
    }
    const displaced = i > 0 && step - tones[i - 1].step === 1;
    return { name, y, accidental, column, displaced };
  });
  const x = 73;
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
    shape('path', {
      d: 'M' + (x - 10) + ' ' + y + 'h21',
      stroke: 'currentColor',
      'stroke-width': 1.3,
    });
  }
  const up = (top + bottom) / 2 > 30;
  if (beats < 4) {
    shape('path', {
      d: up
        ? 'M' + (x + 5) + ' ' + bottom + 'V' + (top - 18)
        : 'M' + (x - 5) + ' ' + top + 'V' + (bottom + 18),
      stroke: 'currentColor',
      'stroke-width': 1.6,
    });
  }
  for (const { name, y, accidental, column, displaced } of notes) {
    const active = name === target;
    const color = active ? '#cc4505' : '#173c39';
    const cx = x + (displaced ? (up ? 10 : -10) : 0);
    if (accidental)
      shape('text', {
        x: x - 10 - column * 11 - (displaced && !up ? 7 : 0),
        y: y + (accidental.includes('♭') ? 3 : 6),
        'text-anchor': 'end',
        'font-size': 18,
        'font-family': 'serif',
        fill: color,
      }).textContent = accidental;
    if (active)
      shape('ellipse', {
        cx,
        cy: y,
        rx: 8,
        ry: 6,
        fill: 'none',
        stroke: color,
        'stroke-width': 1,
        class: 'target',
      });
    shape('ellipse', {
      cx,
      cy: y,
      rx: 5,
      ry: 3,
      transform: 'rotate(-14 ' + cx + ' ' + y + ')',
      stroke: color,
      'stroke-width': active ? 2.8 : 1.9,
      fill: beats === 1 ? color : 'var(--paper,white)',
    });
  }
  return svg;
}
