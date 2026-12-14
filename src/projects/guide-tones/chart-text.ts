// Keep unknown symbols visible for correction. Never silently drop a bar.
function normalize(symbol: string) {
  return symbol
    .replace(/♭/g, 'b')
    .replace(/♯/g, '#')
    .replace(/[−–—-]/g, 'm')
    .replace(/[Δ△](7)?/g, 'maj7')
    .replace(/ø7?/g, 'm7b5')
    .replace(/°7?/g, 'dim7')
    .replace(/^(?:([A-G][b#]?))(?:Maj|MAJ|M)7/, '$1maj7')
    .replace(/^([A-G][b#]?)min/i, '$1m')
    .replace(/\(b5\)/g, 'b5');
}

export function draftChords(raw: string) {
  const bars: string[] = [];
  let inferred = false;
  for (const row of raw.normalize('NFKC').split(/\r?\n/)) {
    const line = row
      .trim()
      .replace(/[│┃¦]/g, '|')
      .replace(/(^|\s)[Il](?=\s|$)/g, '$1|')
      .replace(/\s*\/\s*/g, '/');
    if (!line) continue;
    const explicit = line.includes('|');
    if (!explicit && !/(?:^|\s)[A-G](?:[b♭♯#0-9mMΔ△ø°+−–—/\s-]|$)/.test(line))
      continue;
    if (!explicit) inferred = true;
    const cells = explicit
      ? line.replace(/^\|+|\|+$/g, '').split(/\|+/)
      : line.split(/\s+/);
    for (const cell of cells) {
      const text = cell.trim().split(/\s+/).map(normalize).join(' ');
      bars.push(
        text === '%' && bars.length ? bars[bars.length - 1] : text || '?',
      );
    }
  }
  return { text: bars.join(' | '), inferred };
}
