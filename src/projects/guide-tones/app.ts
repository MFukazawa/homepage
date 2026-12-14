import { syllable, practiceModes } from './practice';
import { screenLock, installOffline } from './device';
import { beatClock, beatPlan, loopRange, readPractice } from './practice';
import { staff } from './notation';
import { library } from './library';
let original = 0,
  imported = false;
import { analyze, keys, writtenLine, introChart } from './music';
const el = (id: string) => document.getElementById(id)!;
const input = (id: string) => el(id) as HTMLInputElement;
const checked = (id: string) => input(id).checked;
const number = (id: string) => Number(input(id).value);
const t = (en: string, ja: string) =>
  document.documentElement.lang === 'ja' ? ja : en;
const tabs = document.querySelectorAll<HTMLButtonElement>('#study [data-line]');
let source = input('tune').value;
let chart = analyze(source, 0, 0);
let voice = matchMedia('(max-width: 740px)').matches ? 0 : 1,
  cursor = 0,
  playing = false;
let context: AudioContext | undefined,
  bus: GainNode | undefined,
  timer = 0,
  generation = 0;
const bars = () => chart[chart.length - 1].bar;
const first = () =>
  checked('loop') ? chart.findIndex((c) => c.bar === number('start')) : 0;
const last = () => (checked('loop') ? number('end') : bars());

function role(c: (typeof chart)[number], line = voice) {
  return [
    t('root', 'ルート'),
    '2',
    t('3rd', '3度'),
    t('4th', '4度'),
    t('5th', '5度'),
    t('6th', '6度'),
    t('7th', '7度'),
  ][c.roles[line] - 1];
}
function nextIndex(index: number) {
  if (chart[index + 1]?.bar <= last()) return index + 1;
  return checked('loop') ? first() : -1;
}
function mark(index: number) {
  const current = chart[index];
  el('current-chord').textContent = current.chord;
  const next = chart[nextIndex(index)];
  tabs.forEach((tab, i) => {
    if (checked('hide')) {
      tab.textContent =
        i === 0
          ? t('Root', 'ルート')
          : t(
              'From ' + role(chart[first()], i),
              role(chart[first()], i) + 'から',
            );
      return;
    }
    const path = (now: string, after?: string) =>
      after ? now + ' → ' + after : now;
    const heading = document.createElement('span');
    heading.textContent =
      i === 0
        ? t('Root', 'ルート')
        : path(role(current, i), next && role(next, i));
    const pitches = document.createElement('b');
    pitches.textContent = path(current.names[i], next?.names[i]);
    tab.replaceChildren(heading, pitches);
  });
  cursor = index;
  input('previous-chord').disabled = index === 0;
  input('next-chord').disabled = index === chart.length - 1;
  explain(index);
  const region = el('chart');
  region.querySelector('[aria-current]')?.removeAttribute('aria-current');
  const active = region.querySelectorAll('button')[index];
  region.querySelector('[tabindex="0"]')?.setAttribute('tabindex', '-1');
  if (active) active.tabIndex = 0;
  active?.setAttribute('aria-current', 'true');
  if (active) {
    const box = active.getBoundingClientRect(),
      frame = region.getBoundingClientRect();
    if (box.top < frame.top || box.bottom > frame.bottom)
      region.scrollTop += box.top - frame.top - 4;
  }
  el('position').textContent =
    t('Bar ', '小節 ') + chart[index].bar + ' / ' + bars();
}
function draw() {
  for (const lesson of document.querySelectorAll<HTMLElement>(
    '[data-lesson-part]',
  ))
    lesson.hidden = lesson.dataset.lessonPart !== input('part').value;
  const written = keys[(number('key') + number('part')) % 12];
  el('written').textContent =
    t('Written in ', '楽譜のキー ') + written + ' · 4/4';
  tabs.forEach((tab, i) =>
    tab.setAttribute('aria-pressed', String(i === voice)),
  );
  const region = el('chart');
  region.replaceChildren();
  const bassClef = input('instrument').value === 'euphonium';
  const writtenChords = writtenLine(chart, voice, number('part'), bassClef);
  let bar = document.createElement('div');
  chart.forEach((c, i) => {
    if (c.bar !== chart[i - 1]?.bar) {
      bar = document.createElement('div');
      bar.className = 'bar';
      bar.dataset.bar = String(c.bar);
      bar.style.flexBasis =
        chart.filter((v) => v.bar === c.bar).length * 124 + 'px';
      bar.classList.toggle(
        'selected',
        checked('loop') && c.bar >= number('start') && c.bar <= last(),
      );
      region.append(bar);
    }
    const button = document.createElement('button');
    const delta = i ? c.notes[voice] - chart[i - 1].notes[voice] : 0;
    const amount = Math.abs(delta);
    const movement =
      amount === 1
        ? t('half step', '半音')
        : amount === 2
          ? t('whole step', '全音')
          : amount === 5
            ? t('4th', '4度')
            : amount === 7
              ? t('5th', '5度')
              : amount + t(' st', '半音');
    const label = !i
      ? ''
      : delta === 0
        ? t('— hold', '— 保持')
        : (delta > 0 ? '↗ ' : '↘ ') + movement;
    const add = (tag: string, text: string) => {
      const node = document.createElement(tag);
      node.textContent = text;
      button.append(node);
      return node;
    };
    button.tabIndex = -1;
    button.dataset.index = String(i);
    button.setAttribute(
      'aria-label',
      t('Bar ', '小節 ') +
        c.bar +
        ', ' +
        c.chord +
        (checked('roman') ? ', ' + c.numeral : '') +
        (checked('hide')
          ? ''
          : ', ' +
            writtenChords[i].map((v) => v.name).join(' ') +
            t(', target ', '、目標音 ') +
            c.names[voice] +
            ' ' +
            label),
    );
    if (c.bar !== chart[i - 1]?.bar)
      add('small', String(c.bar).padStart(2, '0'));
    add('span', checked('roman') ? c.numeral : '');
    const pair = document.createElement('div');
    pair.className = 'chord-note';
    add('b', c.chord).classList.toggle('long', c.chord.length > 7);
    if (!checked('hide'))
      pair.append(staff(writtenChords[i], c.names[voice], c.beats, bassClef));
    button.append(pair);
    const labelNode = add('strong', checked('hide') ? '?' : c.names[voice]);
    if (checked('solfege') && !checked('hide')) {
      const kana = document.createElement('em');
      kana.textContent = syllable(
        c.names[voice],
        document.documentElement.lang === 'ja',
      );
      labelNode.append(kana);
    }
    add('span', checked('hide') ? '' : label).className =
      amount === 1 ? 'half' : '';
    button.onclick = (event) => {
      if (skipClick && event.detail) return;
      stop();
      mark(i);
      void listen(true);
    };
    bar.append(button);
  });
  mark(cursor);
  layout();
}
function explain(index: number) {
  const a = chart[index - 1],
    b = chart[index];
  const tip = el('tip');
  if (checked('hide')) {
    tip.textContent = t(
      'Sing the next note, then reveal the targets to check.',
      '次の音を歌ってから音名を表示して確認しよう。',
    );
    return;
  }
  const name = b.names[voice];
  if (!a) {
    tip.textContent = t(
      'Start on ' +
        name +
        ', the ' +
        role(b) +
        ' of ' +
        b.chord +
        '. Tap the next chord to see the change.',
      b.chord +
        'の' +
        role(b) +
        '（' +
        name +
        '）から。次のコードをタップして動きを確認。',
    );
    return;
  }
  const d = b.notes[voice] - a.notes[voice],
    n = Math.abs(d);
  const move =
    n === 1
      ? t('a half step', '半音')
      : n === 2
        ? t('a whole step', '全音')
        : n + t(' semitones', '半音');
  const action = d
    ? t(
        'Move ' +
          (d > 0 ? 'up ' : 'down ') +
          move +
          ' as ' +
          b.chord +
          ' begins.',
        b.chord + 'で' + move + (d > 0 ? '上がる。' : '下がる。'),
      )
    : t('Keep the same pitch.', '同じ高さを保つ。');
  tip.textContent =
    a.chord +
    ' (' +
    a.names[voice] +
    ' · ' +
    role(a) +
    ') → ' +
    b.chord +
    ' (' +
    name +
    ' · ' +
    role(b) +
    '). ' +
    action;
}
function layout() {
  const region = el('chart');
  region.querySelectorAll('.bridge').forEach((e) => e.remove());
  // Measure before writing so long charts need only one layout pass.
  const boxes = Array.from(region.querySelectorAll('button'), (btn) => ({
    btn,
    box: btn.getBoundingClientRect(),
    target: btn.querySelector('.target')?.getBoundingClientRect(),
  }));
  let previous: DOMRect | undefined,
    row = -1;
  for (const [i, { btn, box, target }] of boxes.entries()) {
    const start = box.top !== row;
    btn.classList.toggle('system', start);
    row = box.top;

    if (target && previous && !start && checked('connect')) {
      // Accidentals can change pitch without moving to another staff line.
      const delta = chart[i].notes[voice] - chart[i - 1].notes[voice];
      if (
        Math.sign(delta) !== Math.sign(Math.round(previous.top - target.top))
      ) {
        previous = target;
        continue;
      }
      const line = document.createElement('i');
      line.className = 'bridge';
      const dx = target.left - previous.right - 4,
        dy = target.top - previous.top;
      line.style.cssText =
        'top:' +
        (previous.top + previous.height / 2 - box.top) +
        'px;left:' +
        (previous.right + 2 - box.left) +
        'px;width:' +
        Math.hypot(dx, dy) +
        'px;transform:rotate(' +
        Math.atan2(dy, dx) +
        'rad)';
      btn.append(line);
    }
    previous = target;
  }
}
new ResizeObserver(layout).observe(el('chart'));
function refresh(reset = false) {
  stop();
  chart = analyze(source, number('key'), number('part'), original, imported);
  if (reset) {
    for (const id of ['start', 'end']) {
      el(id).replaceChildren(
        ...Array.from(
          { length: bars() },
          (_, i) => new Option(String(i + 1), String(i + 1)),
        ),
      );
    }
    input('end').value = String(bars());
    cursor = 0;
  }
  draw();
}
function load(text: string, key = original, fromLibrary = imported) {
  try {
    analyze(text, key, 0, key, fromLibrary);
  } catch (error) {
    el('error').textContent =
      t(
        'Check chord symbols and spacing in bar ',
        'コードと区切りを確認してください。小節 ',
      ) + (error as Error).message;
    return false;
  }
  original = key;
  imported = fromLibrary;
  el('original').textContent = ' · ' + keys[key];
  el('song-title').textContent = '';
  source = text;
  input('source').value = text;
  el('error').textContent = '';
  refresh(true);
  return true;
}
el('apply').onclick = () => {
  if (load(input('source').value)) input('tune').value = '';
};
el('tune').onchange = () => load(input('tune').value, 0, false);
tabs.forEach(
  (tab, i) =>
    (tab.onclick = () => {
      voice = i;
      refresh();
    }),
);
for (const id of ['key', 'part']) el(id).onchange = () => refresh();
for (const id of ['roman', 'hide', 'connect', 'solfege'])
  el(id).onchange = draw;

function stop() {
  generation++;
  clearTimeout(timer);
  bus?.disconnect();
  bus = undefined;
  playing = false;
  screenLock(false);
  el('pulse').textContent = '';
  el('play').textContent = t('▶ Play', '▶ 再生');
}
function tone(
  ctx: AudioContext,
  midi: number,
  time: number,
  duration: number,
  lead = false,
  click = false,
) {
  const oscillator = ctx.createOscillator(),
    gain = ctx.createGain();
  oscillator.frequency.value = 440 * 2 ** ((midi - 69) / 12);
  oscillator.type = lead ? 'triangle' : 'sine';
  const volume = click ? 0.13 : lead ? 0.15 : 0.062;
  gain.gain.setValueAtTime(0, time);
  gain.gain.linearRampToValueAtTime(volume, time + 0.018);
  // Keep the oscillator running through tempo changes. Only reschedule
  // its release, so sustained notes never acquire an extra attack.
  const release = (end: number) => {
    gain.gain.cancelScheduledValues(time + 0.019);
    gain.gain.exponentialRampToValueAtTime(
      volume * (lead ? 0.7 : 0.25),
      end - 0.04,
    );
    gain.gain.linearRampToValueAtTime(0, end);
    oscillator.stop(end);
  };
  oscillator
    .connect(gain)
    .connect(mix[click ? 'click' : lead ? 'melody' : 'harmony']);
  oscillator.start(time);
  release(time + duration);
  return release;
}
const mix: Record<string, GainNode> = {};
for (const id of ['click', 'melody', 'harmony'])
  el(id).oninput = () => {
    if (mix[id]) mix[id].gain.value = number(id) / 100;
  };
async function listen(preview = false, count = true) {
  const current = ++generation;
  try {
    const ctx = (context ??= new AudioContext());
    await ctx.resume();
    if (current !== generation) return;
    el('audio-error').textContent = '';
    bus = ctx.createGain();
    bus.connect(ctx.destination);
    for (const id of ['click', 'melody', 'harmony']) {
      mix[id] = ctx.createGain();
      mix[id].gain.value = number(id) / 100;
      mix[id].connect(bus);
    }
    playing = !preview;
    screenLock(playing && checked('awake'));
    if (playing) el('play').textContent = t('Ⅱ Pause', 'Ⅱ 一時停止');
    if (!preview && (cursor < first() || chart[cursor].bar > last()))
      mark(first());
    let index = cursor;
    const clock = beatClock(ctx.currentTime + 0.04);
    let intro = count && !preview && checked('count') ? 4 : 0;
    let withinChord = 0;
    let plannedEnd = 0;
    let releases: ReturnType<typeof tone>[] = [];
    const events: {
      time: number;
      beat: number;
      index?: number;
      intro?: boolean;
    }[] = [];
    function tick() {
      if (current !== generation) return;
      const now = ctx.currentTime;
      clock.resume(now);
      while (index >= 0 && clock.next < now + 0.08) {
        const bpm = number('tempo');
        const time = clock.advance(bpm);
        if (intro) {
          const beat = 5 - intro--;
          events.push({ time, beat, intro: true });
          tone(ctx, beat === 1 ? 92 : 86, time, 0.085, false, true);
          continue;
        }
        const c = chart[index];
        const duration = preview ? 1.4 : ((c.beats - withinChord) * 60) / bpm;
        if (!withinChord) {
          plannedEnd = time + duration;
          releases = [];
          if (checked('back') || preview) {
            if (!checked('rootless'))
              releases.push(tone(ctx, c.bass, time, duration));
            for (const n of c.voicing)
              releases.push(tone(ctx, n, time, duration));
          }
          if (checked('lead'))
            releases.push(tone(ctx, c.notes[voice], time, duration, true));
        } else if (Math.abs(time + duration - plannedEnd) > 0.001) {
          plannedEnd = time + duration;
          for (const release of releases) release(plannedEnd);
        }
        const step = beatPlan(
          1,
          c.offsetInBar + withinChord,
          preview ? 'off' : input('metro').value,
        )[0];
        if (step.click)
          tone(ctx, step.beat === 1 ? 92 : 86, time, 0.085, false, true);
        events.push({
          time,
          beat: step.beat,
          index: withinChord ? undefined : index,
        });
        if (preview || ++withinChord === c.beats) {
          withinChord = 0;
          index = preview ? -1 : nextIndex(index);
        }
      }
      while (events.length && events[0].time <= now) {
        const e = events.shift()!;
        if (e.index !== undefined) mark(e.index);
        if (!preview)
          el('pulse').textContent =
            (e.intro ? t('In ', '準備 ') : chart[cursor].bar + ' · ') + e.beat;
      }
      if (index < 0 && now >= plannedEnd) {
        stop();
        if (!preview) mark(first());
        return;
      }
      timer = window.setTimeout(tick, 25);
    }
    tick();
  } catch {
    stop();
    el('audio-error').textContent = t(
      'Playback unavailable. Check browser audio settings.',
      '再生できません。ブラウザの音声設定を確認してください。',
    );
  }
}
el('play').onclick = () => {
  const resume = !playing;
  stop();
  if (resume) {
    const region = el('chart');
    if (
      !phone.matches &&
      (region.getBoundingClientRect().bottom < 80 ||
        region.getBoundingClientRect().top > innerHeight - 250)
    )
      region.scrollIntoView({ block: 'center' });
    void listen();
  }
};
el('reset').onclick = () => {
  const resume = playing;
  stop();
  mark(first());
  if (resume) {
    const region = el('chart');
    if (
      !phone.matches &&
      (region.getBoundingClientRect().bottom < 80 ||
        region.getBoundingClientRect().top > innerHeight - 250)
    )
      region.scrollIntoView({ block: 'center' });
    void listen();
  }
};
for (const id of ['start', 'end', 'loop'])
  el(id).onchange = () => {
    if (id !== 'loop') input('loop').checked = true;
    if (number('start') > number('end'))
      input(id === 'start' ? 'end' : 'start').value = input(id).value;
    stop();
    cursor = first();
    draw();
  };
for (const id of ['back', 'lead', 'rootless'])
  el(id).onchange = () => {
    const muted = !checked('back') && !checked('lead');
    input('play').disabled = muted;
    const resume = playing && !muted;
    stop();
    if (resume) void listen(false, false);
  };
el('tempo').oninput = () => (el('speed').textContent = input('tempo').value);
window.addEventListener('pagehide', stop);
let skipClick = false;
refresh(true);

library((text, key, title) => {
  if (!load(text, key, true)) return false;
  input('key').value = String(key);
  input('tune').value = '';
  el('song-title').textContent = title;
  el('exercise').hidden = true;
  refresh(true);
  save();
  closePanel();
  syncPhone();
  return true;
});

const chartNode = el('chart');
let drag: { start: number; end: number; id: number } | undefined;
function barAt(x: number, y: number) {
  return Number(
    document.elementFromPoint(x, y)?.closest<HTMLElement>('.bar')?.dataset.bar,
  );
}
chartNode.onpointerdown = (e) => {
  skipClick = false;
  const start = barAt(e.clientX, e.clientY);
  if (start && e.button === 0) drag = { start, end: start, id: e.pointerId };
};
window.addEventListener('pointermove', (e) => {
  if (!drag || drag.id !== e.pointerId) return;
  const end = barAt(e.clientX, e.clientY);
  if (!end || end === drag.end) return;
  drag.end = end;
  const [a, b] = loopRange(drag.start, end, bars());
  for (const item of chartNode.querySelectorAll<HTMLElement>('.bar'))
    item.classList.toggle(
      'selecting',
      Number(item.dataset.bar) >= a && Number(item.dataset.bar) <= b,
    );
});
function finishDrag(cancel = false) {
  chartNode
    .querySelectorAll('.selecting')
    .forEach((e) => e.classList.remove('selecting'));
  if (!cancel && drag && drag.end !== drag.start) {
    skipClick = true;
    const [a, b] = loopRange(drag.start, drag.end, bars());
    input('start').value = String(a);
    input('end').value = String(b);
    el('start').dispatchEvent(new Event('change', { bubbles: true }));
  }
  drag = undefined;
}
window.addEventListener('pointerup', () => finishDrag());
window.addEventListener('pointercancel', () => finishDrag(true));
const flags = [
  'back',
  'lead',
  'rootless',
  'loop',
  'hide',
  'count',
  'roman',
  'connect',
  'solfege',
];
const values = [
  'key',
  'part',
  'tempo',
  'start',
  'end',
  'metro',
  'harmony',
  'click',
  'melody',
];
function snapshot() {
  const p = new URLSearchParams({
    chart: source
      .trim()
      .replace(/\s*\|\s*/g, '|')
      .replace(/\s+/g, ' '),
    title: el('song-title').textContent || '',
    original: String(original),
    voice: String(voice),
    instrument: input('instrument').value,
  });
  for (const id of flags) p.set(id, checked(id) ? '1' : '0');
  for (const id of values) p.set(id, input(id).value);
  return p.toString();
}
function save() {
  try {
    localStorage.setItem('guide-practice', snapshot());
    localStorage.setItem('guide-shortcuts', String(checked('shortcuts')));
  } catch {}
}
function restore() {
  let hash = location.hash;
  try {
    if (!hash) hash = localStorage.getItem('guide-practice') || '';
    input('shortcuts').checked =
      localStorage.getItem('guide-shortcuts') !== 'false';
  } catch {}
  if (!hash) return;
  applyPractice(hash);
}
function applyPractice(hash: string) {
  const state = readPractice(hash);
  if (!state || !load(state.chart, state.original, true)) {
    el('feedback').textContent = t(
      'Unable to open this practice link.',
      '練習リンクを読み込めません。',
    );
    return;
  }
  const { p } = state;
  const preset = Array.from((el('tune') as HTMLSelectElement).options).find(
    (o) => o.value.replace(/\s*\|\s*/g, '|') === state.chart,
  );
  input('tune').value = preset?.value ?? '';

  el('song-title').textContent =
    state.chart === introChart &&
    ['Two-bar lesson', '2小節の練習'].includes(state.title)
      ? t('Two-bar lesson', '2小節の練習')
      : state.title;
  voice = state.voice;
  for (const id of ['key', 'part', 'tempo'] as const)
    input(id).value = String(state[id]);
  for (const id of flags) if (p.has(id)) input(id).checked = p.get(id) === '1';
  for (const id of ['harmony', 'click', 'melody'])
    if (p.has(id)) input(id).value = p.get(id)!;
  if (!checked('lead') && !checked('back')) input('lead').checked = true;
  input('play').disabled = false;
  el('speed').textContent = input('tempo').value;
  input('metro').value = state.mode;
  selectInstrument(p.get('instrument') || input('instrument').value);
  const [a, b] = loopRange(state.start, state.end, bars());
  input('start').value = String(a);
  input('end').value = String(b);
  cursor = first();
  refresh();
}
const phone = matchMedia(
  '(max-width:740px), (max-height:500px) and (max-width:1024px)',
);
const panel = el('panel') as HTMLDialogElement;
const instrument = el('instrument') as HTMLSelectElement;
restore();
window.addEventListener('hashchange', () => {
  restore();
  syncPhone();
});
el('study').addEventListener('change', save);
el('study').addEventListener('click', (e) => {
  if ((e.target as Element).closest('[data-line],#apply,#use-chart')) save();
});
el('share').onclick = async () => {
  const link = new URL(location.href);
  link.search = '';
  link.hash = snapshot();
  input('fallback').hidden = true;
  try {
    await navigator.clipboard.writeText(link.href);
    el('feedback').textContent = t(
      'Practice link copied, including the chords.',
      'コードを含む練習リンクをコピーしました。',
    );
  } catch {
    input('fallback').hidden = false;
    input('fallback').value = link.href;
    input('fallback').select();
    el('feedback').textContent = t(
      'Copy the selected practice link.',
      '選択したリンクをコピーしてください。',
    );
  }
};
document.addEventListener('keydown', (e) => {
  if (
    (!checked('shortcuts') &&
      !(
        (e.target as HTMLElement).closest('#chart') &&
        ['ArrowLeft', 'ArrowRight'].includes(e.key)
      )) ||
    e.altKey ||
    e.ctrlKey ||
    e.metaKey ||
    e.isComposing ||
    e.repeat
  )
    return;
  if (panel.open) return;
  const target = e.target as HTMLElement;
  if (target.closest('input,select,textarea,[contenteditable]')) return;
  const key = e.key.toLowerCase();
  if (key === ' ' && target.closest('button,summary,a')) return;
  const actions: Record<string, () => void> = {
    ' ': () => el('play').click(),
    r: () => el('reset').click(),
    l: () => el('loop').click(),
    h: () => el('hide').click(),
    m: () => {
      input('metro').value = input('metro').value === 'off' ? 'swing' : 'off';
    },
    '1': () => tabs[0].click(),
    '2': () => tabs[1].click(),
    '3': () => tabs[2].click(),
    arrowleft: () => step(-1),
    arrowright: () => step(1),
  };
  function step(dir: number) {
    const button = chartNode.querySelectorAll('button')[cursor + dir];
    if (button) {
      button.focus({ preventScroll: true });
      button.click();
    }
  }
  if (Object.hasOwn(actions, key)) {
    e.preventDefault();
    actions[key]();
    save();
  }
});

let previousSetup = '';
el('try-guide').onclick = () => {
  if (el('exercise').hidden) previousSetup = snapshot();
  const chart = introChart;
  const setup = new URLSearchParams({
    instrument: input('instrument').value,
    chart,
    title: t('Two-bar lesson', '2小節の練習'),
    part: input('part').value,
    key: '0',
    voice: '0',
    tempo: '60',
    start: '1',
    end: '2',
    loop: '1',
    count: '1',
    back: '0',
    lead: '1',
    rootless: '0',
    hide: '0',
    roman: '1',
    connect: '1',
    metro: 'off',
  });
  for (const id of ['click', 'melody', 'harmony'])
    if (!number(id)) setup.set(id, '75');
  applyPractice(setup.toString());
  save();
  el('exercise').hidden = false;
  el('try-guide').closest('details')!.open = false;
  el('play').focus({ preventScroll: true });
  if (!phone.matches) el('exercise').scrollIntoView({ block: 'start' });
};
el('undo-guide').onclick = () => {
  applyPractice(previousSetup);
  save();
  el('exercise').hidden = true;
  el('tune').focus();
};
for (const id of ['apply', 'use-chart', 'tune']) {
  el(id).addEventListener(id === 'tune' ? 'change' : 'click', () => {
    if (!el('error').textContent) el('exercise').hidden = true;
  });
}

function selectInstrument(preferred: string) {
  const options = Array.from(instrument.options).filter(
    (o) => o.dataset.part === input('part').value,
  );
  instrument.value = (
    options.find((o) => o.value === preferred) ?? options[0]
  ).value;
}
instrument.onchange = () => {
  input('part').value = instrument.selectedOptions[0].dataset.part!;
  refresh();
};
const originalLabel = el('instrument-label');
const placeInstrument = () => {
  closePanel();
  (phone.matches ? el('instrument-slot') : originalLabel).append(instrument);
  requestAnimationFrame(() => {
    layout();
    mark(cursor);
  });
};
phone.addEventListener('change', placeInstrument);
const within = (selector: string) =>
  document.querySelector<HTMLElement>('#study ' + selector)!;
const panels: Record<string, string[]> = {
  help: ['.guide', '#undo-guide'],
  songs: [
    '.controls label:first-child',
    '#library',
    '.tools details:last-of-type',
    '#share',
    '#feedback',
    '#fallback',
  ],
  options: [
    '.controls label:nth-child(2)',
    '.notation-options',
    '.transport',
    '.extras',
    '#study-credits',
  ],
  repeat: ['.transport .strip:nth-child(2)'],
};
const moved: { node: HTMLElement; anchor: Comment; opened: boolean }[] = [];
function closePanel() {
  if (panel.open) panel.close();
  for (const { node, anchor, opened } of moved.splice(0)) {
    anchor.replaceWith(node);
    if (node instanceof HTMLDetailsElement) node.open = opened;
  }
}
panel.oncancel = (e) => {
  e.preventDefault();
  closePanel();
};
panel.onclick = (e) => {
  if (e.target === panel && e.clientY < panel.getBoundingClientRect().top)
    closePanel();
};
el('done').onclick = closePanel;
for (const trigger of document.querySelectorAll<HTMLButtonElement>(
  '[data-panel]',
)) {
  trigger.setAttribute('aria-haspopup', 'dialog');
  trigger.onclick = () => {
    const type = trigger.dataset.panel!;
    el('panel-title').textContent =
      type === 'songs' ? t('Choose a tune', '曲を選ぶ') : trigger.textContent;
    const nodes = panels[type].map(within);
    for (const node of nodes) {
      if (node.id === 'undo-guide' && el('exercise').hidden) continue;
      const anchor = document.createComment('home');
      moved.push({
        node,
        anchor,
        opened: node instanceof HTMLDetailsElement && node.open,
      });
      node.replaceWith(anchor);
      el('panel-body').append(node);
      if (node instanceof HTMLDetailsElement)
        node.open = node.id === 'library' || node.classList.contains('guide');
    }
    panel.showModal();
    panel.scrollTop = 0;
  };
}
function syncPhone() {
  const title =
    el('song-title').textContent ||
    (el('tune') as HTMLSelectElement).selectedOptions[0]?.textContent;
  el('playing-title').textContent = title || t('Custom', '自分の曲');
  const mode = Object.entries(practiceModes).find(([, prefs]) =>
    Object.entries(prefs).every(([key, v]) => checked(key) === v),
  )?.[0];
  const prompts: Record<string, string> = {
    listen: t(
      'Listen for the orange note as the chord changes.',
      'コードが変わるとき、オレンジの音を聴いてみよう。',
    ),
    sing: t(
      'After four clicks, sing along with the example.',
      '4拍数えたら、お手本と一緒に歌おう。',
    ),
    play: t(
      'After four clicks, play the orange notes with the chords.',
      '4拍数えたら、伴奏に合わせてオレンジの音を演奏しよう。',
    ),
  };
  el('prompt').textContent = checked('hide')
    ? t(
        'Sing from memory. Reveal the notes in Settings.',
        '耳を頼りに歌おう。答えは設定から表示できます。',
      )
    : prompts[mode || ''] ||
      t('Tap a chord to hear it.', 'コードをタップして音を聴こう。');
  document
    .querySelectorAll<HTMLElement>('[data-mode]')
    .forEach((b) =>
      b.setAttribute('aria-pressed', String(b.dataset.mode === mode)),
    );
  document
    .querySelectorAll<HTMLElement>('[data-toggle]')
    .forEach((b) =>
      b.setAttribute('aria-pressed', String(checked(b.dataset.toggle!))),
    );
  el('repeat').setAttribute('aria-pressed', String(checked('loop')));
  el('repeat').textContent = checked('loop')
    ? '↻ ' + number('start') + '–' + number('end')
    : t('Loop', 'くり返す');
}
document.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach(
  (b) =>
    (b.onclick = () => {
      stop();
      for (const [key, value] of Object.entries(
        practiceModes[b.dataset.mode as keyof typeof practiceModes],
      ))
        input(key).checked = value;
      input('hide').checked = false;
      input('play').disabled = false;
      draw();
      syncPhone();
      save();
    }),
);
document.querySelectorAll<HTMLButtonElement>('[data-toggle]').forEach(
  (b) =>
    (b.onclick = () => {
      const key = b.dataset.toggle!;
      const other = key === 'lead' ? 'back' : 'lead';
      if (checked(key) && !checked(other)) input(other).checked = true;
      input(key).click();
    }),
);
for (const [id, step] of [
  ['slower', -5],
  ['faster', 5],
] as const) {
  el(id).onclick = () => {
    input('tempo').value = String(number('tempo') + step);
    input('tempo').dispatchEvent(new Event('input'));
    save();
  };
}
el('study').addEventListener('change', syncPhone);
el('study').addEventListener('click', (e) => {
  if ((e.target as HTMLElement).closest('#try-guide,#undo-guide,#apply')) {
    if (!el('error').textContent) closePanel();
    syncPhone();
  }
});
el('tune').addEventListener('change', closePanel);
el('awake').onchange = () => screenLock(playing && checked('awake'));
el('wake-label').hidden = !('wakeLock' in navigator);
placeInstrument();
syncPhone();
installOffline();

for (const [id, dir] of [
  ['previous-chord', -1],
  ['next-chord', 1],
] as const) {
  el(id).onclick = () =>
    chartNode.querySelectorAll('button')[cursor + dir]?.click();
}
