import { syllable, toggleTrack, type BackingMode } from './practice';
import { screenLock, installOffline } from './device';
import { beatClock, beatPlan, loopRange, maxTempo, minTempo, practicePitches, readPractice } from './practice';
import {
  loadSounds, playClick, playDrum, playNote, spaceChordVoicing, swingDrumHits,
  type ChordSound, type TargetSound,
} from './sound';
import { staff } from './notation';
import { library } from './library';
let original = 0,
  imported = false;
import { analyze, keys, writtenLine, introChart, practiceChart } from './music';
const el = (id: string) => document.getElementById(id)!;
const input = (id: string) => el(id) as HTMLInputElement;
const checked = (id: string) => input(id).checked;
const number = (id: string) => Number(input(id).value);
const t = (en: string, ja: string) =>
  document.documentElement.lang === 'ja' ? ja : en;
let previousSetup = '';
let exerciseHeard = false;
const targetMenu = el('target-voice') as HTMLSelectElement;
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
  const degree = c.roles[line];
  if (degree >= 9) {
    const extension = c.practiceExtensions[line - 6];
    return extension.alteration + t(degree + 'th', degree + '度');
  }
  return [
    t('root', 'ルート'),
    '2',
    t('3rd', '3度'),
    t('4th', '4度'),
    t('5th', '5度'),
    t('6th', '6度'),
    t('7th', '7度'),
  ][degree - 1];
}
function nextIndex(index: number) {
  if (chart[index + 1]?.bar <= last()) return index + 1;
  return checked('loop') ? first() : -1;
}
function mark(index: number) {
  const current = chart[index];
  el('current-chord').textContent = current.chord;
  const next = chart[nextIndex(index)];
  const path = (now: string, after?: string) =>
    after ? now + ' → ' + after : now;
  const preview = el('path-preview');
  preview.replaceChildren();
  if (!checked('hide')) {
    const heading = document.createElement('span');
    heading.textContent = path(role(current), next && role(next));
    const pitches = document.createElement('b');
    pitches.textContent = path(
      current.names[voice] || '—',
      next && (next.names[voice] || '—'),
    );
    preview.append(heading, pitches);
  } else preview.textContent = t('Hidden', '非表示');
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
  const barPosition = t('Bar ', '小節 ') + chart[index].bar + ' / ' + bars();
  el('position').textContent = barPosition;
  el('overview-position').textContent = barPosition;
  const pathStart = chart.length <= 4 ? 0 : Math.max(0, Math.min(index - 1, chart.length - 3));
  const pathEnd = Math.min(chart.length, pathStart + (chart.length <= 4 ? 4 : 3));
  const pathItems: HTMLLIElement[] = [];
  for (let step = pathStart; step < pathEnd; step++) {
    const symbol = chart[step].chord;
    let item = pathItems.at(-1);
    if (!item || item.textContent !== symbol) {
      item = document.createElement('li');
      item.textContent = item.title = symbol;
      pathItems.push(item);
    }
    if (step === index) item.setAttribute('aria-current', 'step');
  }
  el('progression-path').replaceChildren(...pathItems);
}
function draw() {
  for (const lesson of document.querySelectorAll<HTMLElement>(
    '[data-lesson-part]',
  ))
    lesson.hidden = lesson.dataset.lessonPart !== input('part').value;
  const concert = number('key');
  const part = number('part');
  const written = (concert + part) % keys.length;
  input('written-key').value = String(written);
  const hint = el('concert-key-hint');
  hint.hidden = part === 0;
  hint.textContent = part === 0 ? '' : t('Concert ', '実音 ') + keys[concert];
  el('written').textContent =
    t('Written in ', '楽譜のキー ') + keys[written] + ' · 4/4';
  const start = chart[first()];
  for (const [position, line] of [1, 2]
    .sort((a, b) => start.roles[a] - start.roles[b])
    .entries()) {
    const option = targetMenu.options[4 + position];
    option.value = String(line);
    const pitch = checked('hide') ? '' : ' · ' + start.names[line];
    option.textContent =
      t(
        'Voice leading from ' + role(start, line),
        role(start, line) + 'からつなぐ',
      ) + pitch;
  }
  targetMenu.value = String(voice);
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
    const rest = !c.names[voice];
    const movementLabel = rest
      ? t('Rest', '休み')
      : !i || !chart[i - 1].names[voice]
        ? ''
        : delta === 0
          ? t('— hold', '— 保持')
          : (delta > 0 ? '↗ ' : '↘ ') + movement;
    const added = c.practiceExtensions[voice - 6]?.added;
    const label = added
      ? [movementLabel, t('Optional', '追加音')].filter(Boolean).join(' · ')
      : movementLabel;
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
    const labelNode = add(
      'strong',
      checked('hide') ? '?' : c.names[voice] || '—',
    );
    if (!rest && checked('solfege') && !checked('hide')) {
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
  if (!name) {
    tip.textContent = t(
      b.chord + ' has no ' + role(b) + '. Rest here.',
      b.chord + 'には' + role(b) + 'がないので、ここは休みです。',
    );
    return;
  }
  if (b.practiceExtensions[voice - 6]?.added) {
    tip.textContent = t(
      name + ' is an optional ' + role(b) + ' over ' + b.chord + '. The backing chord stays the same.',
      name + 'は' + b.chord + 'に重ねる' + role(b) + 'の練習音です。伴奏のコードはそのままです。',
    );
    return;
  }
  if (!a?.names[voice]) {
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
  chart = practiceChart(
    analyze(source, number('key'), number('part'), original, imported),
  );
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
function load(text: string, key = original, fromLibrary = imported, leaveLesson = false) {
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
  if (leaveLesson) finishGuidedPractice();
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
  if (load(input('source').value, original, imported, true)) input('tune').value = '';
};
el('tune').onchange = () => {
  const preset = input('tune').value;
  if (load(preset, 0, false, true)) input('tune').value = preset;
};
targetMenu.onchange = () => {
  voice = Number(targetMenu.value);
  refresh();
};
el('written-key').onchange = () => {
  const concert = (number('written-key') - number('part') + keys.length) % keys.length;
  input('key').value = String(concert);
  refresh();
};
for (const id of ['roman', 'hide', 'connect', 'solfege'])
  el(id).onchange = draw;

type PlaybackPosition = { index: number; offset: number; countIn: number };
let playhead: PlaybackPosition | undefined;
let pausedAt: PlaybackPosition | undefined;

function stop() {
  playhead = pausedAt = undefined;
  generation++;
  clearTimeout(timer);
  bus?.disconnect();
  bus = undefined;
  playing = false;
  screenLock(false);
  el('pulse').textContent = '';
  showCountIn();
  el('play-label').textContent = t('▶ Play', '▶ 再生');
  syncExerciseInstruction();
}
function rememberPause(position: PlaybackPosition | undefined) {
  pausedAt = position;
  if (position)
    el('play-label').textContent = t('▶ Resume', '▶ 続ける');
}
function showCountIn(beat?: number) {
  const count = el('count-in');
  count.hidden = beat === undefined;
  count.textContent = beat === undefined ? '' : t('In ', '準備 ') + beat;
}
const volumeControls = ['click', 'melody', 'harmony', 'drum-volume'] as const;
const mix: Partial<Record<(typeof volumeControls)[number], GainNode>> = {};
for (const id of volumeControls)
  el(id).oninput = () => {
    const channel = mix[id];
    if (channel) channel.gain.value = number(id) / 100;
  };
async function listen(preview = false, count = true, resumeFrom?: PlaybackPosition) {
  if (document.hidden) return;
  const current = ++generation;
  // iOS treats Web Audio as ambient by default, which Silent Mode can mute.
  // Set the session on the playback gesture, before activating Web Audio.
  try {
    const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
    if (session && session.type !== 'playback') session.type = 'playback';
  } catch {
    // Some browsers expose the API without allowing the session type to change.
  }
  let loadingSounds = false;
  try {
    const ctx = (context ??= new AudioContext());
    await ctx.resume();
    if (current !== generation) return;
    if (document.hidden) {
      stopForPageExit();
      return;
    }
    el('audio-error').textContent = '';
    const mode = input('backing').value as BackingMode;
    const chordSound = input('chord-sound').value as ChordSound;
    const targetSound = input('target-sound').value as TargetSound;
    const back = checked('back') || preview;
    const lead = checked('lead');
    const drums = !preview && checked('swing-drums');
    const banks = [
      ...(back && mode !== 'rootless' ? ['bass' as const] : []),
      ...(back && mode !== 'root' ? [chordSound] : []),
      ...(lead ? [targetSound] : []),
      ...(drums ? ['drums' as const] : []),
    ];
    loadingSounds = true;
    if (!preview) {
      playing = true;
      playhead = resumeFrom;
      if (banks.length)
        el('play-label').textContent = t('Loading sounds…', '音色を読み込み中…');
    }
    const buffers = await loadSounds(ctx, banks);
    loadingSounds = false;
    if (current !== generation) return;
    if (document.hidden) {
      stopForPageExit();
      return;
    }
    const bassBuffer = buffers.get('bass');
    const harmonyBuffer = buffers.get(chordSound);
    const targetBuffer = buffers.get(targetSound);
    const drumBuffer = buffers.get('drums');
    bus = ctx.createGain();
    bus.connect(ctx.destination);
    const channels = {
      harmony: ctx.createGain(),
      melody: ctx.createGain(),
      click: ctx.createGain(),
      'drum-volume': ctx.createGain(),
    };
    for (const id of volumeControls) {
      const channel = channels[id];
      channel.gain.value = number(id) / 100;
      channel.connect(bus);
      mix[id] = channel;
    }
    const body = ctx.createBiquadFilter();
    body.type = 'lowshelf';
    body.frequency.value = 360;
    body.gain.value = -1.8;
    const upper = ctx.createBiquadFilter();
    upper.type = 'highpass';
    upper.frequency.value = 110;
    upper.Q.value = .5;
    upper.connect(body).connect(channels.harmony);
    playing = !preview;
    screenLock(playing && checked('awake'));
    if (playing) {
      el('play-label').textContent = t('Ⅱ Pause', 'Ⅱ 一時停止');
      syncExerciseInstruction();
    }
    if (!preview && (cursor < first() || chart[cursor].bar > last()))
      mark(first());
    let index = resumeFrom?.index ?? cursor;
    const clock = beatClock(ctx.currentTime + 0.04);
    let intro = resumeFrom?.countIn ?? (count && !preview && checked('count') ? 4 : 0);
    let withinChord = resumeFrom?.offset ?? 0;
    let needsAttack = true;
    if (!preview) playhead = { index, offset: withinChord, countIn: intro };
    let lastPlayed = -1;
    let plannedEnd = 0;
    let releases: ReturnType<typeof playNote>[] = [];
    const events: {
      time: number;
      beat: number;
      position: PlaybackPosition;
    }[] = [];
    function tick() {
      if (current !== generation) return;
      const now = ctx.currentTime;
      clock.resume(now);
      while (index >= 0 && clock.next < now + 0.08) {
        const bpm = number('tempo');
        const time = clock.advance(bpm);
        if (intro) {
          const beat = 5 - intro;
          events.push({ time, beat, position: { index, offset: withinChord, countIn: intro } });
          intro--;
          playClick(channels.click, time, beat === 1);
          continue;
        }
        const c = chart[index];
        const duration = preview ? 1.4 : ((c.beats - withinChord) * 60) / bpm;
        if (needsAttack || !withinChord) {
          needsAttack = false;
          plannedEnd = time + duration;
          releases = [];
          const { backing, target } = practicePitches(c, voice, mode, back, lead);
          const bass = mode === 'rootless' ? undefined : backing[0];
          if (bass !== undefined && bassBuffer)
            releases.push(playNote(channels.harmony, bassBuffer, 'bass', bass, time, duration));
          if (harmonyBuffer) {
            const pitches = mode === 'rootless' ? backing : backing.slice(1);
            for (const pitch of spaceChordVoicing(pitches, c.notes[0]))
              releases.push(playNote(upper, harmonyBuffer, chordSound, pitch, time, duration));
          }
          if (target !== undefined && targetBuffer)
            releases.push(playNote(channels.melody, targetBuffer, targetSound, target, time, duration, true));
        } else if (Math.abs(time + duration - plannedEnd) > 0.001) {
          plannedEnd = time + duration;
          for (const release of releases) release(plannedEnd);
        }
        const step = beatPlan(
          1,
          c.offsetInBar + withinChord,
          preview ? 'off' : input('metro').value,
        )[0];
        if (step.click) playClick(channels.click, time, step.beat === 1);
        if (drums && drumBuffer) {
          for (const hit of swingDrumHits(step.beat))
            playDrum(channels['drum-volume'], drumBuffer, hit.drum, time + hit.offset * 60 / bpm, hit.accent);
        }
        events.push({
          time,
          beat: step.beat,
          position: { index, offset: withinChord, countIn: 0 },
        });
        if (preview || ++withinChord === c.beats) {
          withinChord = 0;
          index = preview ? -1 : nextIndex(index);
        }
      }
      while (events.length && events[0].time <= now) {
        const e = events.shift()!;
        const { index: chordIndex, offset, countIn } = e.position;
        if (!preview) playhead = e.position;
        if (!countIn && (offset === 0 || chordIndex !== cursor)) {
          if (previousSetup && !exerciseHeard && chordIndex === 0 && lastPlayed === chart.length - 1) {
            exerciseHeard = true;
            syncExerciseInstruction();
          }
          lastPlayed = chordIndex;
          mark(chordIndex);
        }
        if (!preview) {
          showCountIn(countIn ? e.beat : undefined);
          el('pulse').textContent =
            (countIn ? t('In ', '準備 ') : chart[cursor].bar + ' · ') + e.beat;
        }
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
    if (current !== generation) return;
    stop();
    el('audio-error').textContent = loadingSounds ? t(
      'Could not load instrument sounds. Check your connection and try again.',
      '音色を読み込めませんでした。通信環境を確認してもう一度お試しください。',
    ) : t(
      'Playback unavailable. Check browser audio settings.',
      '再生できません。ブラウザの音声設定を確認してください。',
    );
  }
}
el('play').onclick = () => {
  if (playing) {
    const position = playhead;
    stop();
    rememberPause(position);
  } else {
    const position = pausedAt;
    stop();
    const region = el('chart');
    if (
      !phone.matches &&
      (region.getBoundingClientRect().bottom < 80 ||
        region.getBoundingClientRect().top > innerHeight - 250)
    )
      region.scrollIntoView({ block: 'center' });
    void listen(false, true, position);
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
let regularBacking: Exclude<BackingMode, 'root'> = 'chords';
for (const id of ['back', 'lead', 'backing', 'chord-sound', 'target-sound', 'swing-drums'])
  el(id).onchange = () => {
    if (id === 'backing') {
      const mode = input('backing').value as BackingMode;
      if (mode === 'root') {
        input('back').checked = true;
        input('lead').checked = true;
      } else {
        regularBacking = mode;
      }
    }
    const muted = !checked('back') && !checked('lead') && !checked('swing-drums');
    input('play').disabled = muted;
    const resume = playing && !muted;
    const position = playhead ?? pausedAt;
    stop();
    if (resume) void listen(false, false, position);
    else rememberPause(position);
  };
const intervalMode = el('interval-mode');
intervalMode.onclick = () => {
  const backing = el('backing') as HTMLSelectElement;
  backing.value = backing.value === 'root' ? regularBacking : 'root';
  backing.dispatchEvent(new Event('change', { bubbles: true }));
};
const speed = input('speed');
const tempo = input('tempo');
tempo.oninput = () => {
  speed.value = tempo.value;
};
speed.onfocus = () => speed.select();
speed.oninput = () => {
  speed.value = speed.value.normalize('NFKC').replace(/\D/g, '');
  if (+speed.value >= minTempo && +speed.value <= maxTempo) tempo.value = speed.value;
};
speed.onblur = () => {
  if (speed.value) tempo.value = speed.value;
  speed.value = tempo.value;
  save();
};
speed.onkeydown = (event) => {
  if (event.key === 'Enter') speed.blur();
};
function stopForPageExit() {
  const position = playhead ?? pausedAt;
  const exitingContext = context;
  context = undefined;
  stop();
  rememberPause(position);
  for (const id of volumeControls) delete mix[id];
  // Release the media audio session and any queued notes before iOS backgrounds the page.
  if (exitingContext && exitingContext.state !== 'closed')
    void exitingContext.close().catch(() => {});
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) stopForPageExit();
});
window.addEventListener('pagehide', stopForPageExit);
let skipClick = false;
refresh(true);

library((text, key, title) => {
  if (!load(text, key, true, true)) return false;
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
  'loop',
  'hide',
  'count',
  'roman',
  'connect',
  'solfege',
  'swing-drums',
];
const values = [
  'backing',
  'key',
  'part',
  'tempo',
  'start',
  'end',
  'metro',
  'chord-sound',
  'target-sound',
  ...volumeControls,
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
    localStorage.setItem('guide-practice', previousSetup || snapshot());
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
  for (const id of volumeControls)
    if (p.has(id)) input(id).value = p.get(id)!;
  input('chord-sound').value = state.chordSound;
  input('target-sound').value = state.targetSound;
  input('swing-drums').checked = state.swingDrums;
  if (!checked('lead') && !checked('back') && !state.swingDrums) input('lead').checked = true;
  input('play').disabled = false;
  input('speed').value = input('tempo').value;
  input('backing').value = state.backing;
  if (state.backing !== 'root') regularBacking = state.backing;
  input('metro').value = state.mode;
  syncMetronome();
  selectInstrument(p.get('instrument') || input('instrument').value);
  const [a, b] = loopRange(state.start, state.end, bars());
  input('start').value = String(a);
  input('end').value = String(b);
  cursor = first();
  refresh();
}
const metro = el('metro') as HTMLSelectElement;
const metroTrigger = el('metro-trigger');
const metroMenu = el('metro-menu');
const metroChoices = metroMenu.querySelectorAll<HTMLButtonElement>('[data-metro]');

function syncMetronome() {
  el('metro-value').textContent = metro.selectedOptions[0]?.textContent ?? '';
  for (const choice of metroChoices) {
    choice.setAttribute('aria-pressed', String(choice.dataset.metro === metro.value));
  }
}

if (typeof metroMenu.showPopover === 'function') {
  metro.hidden = true;
  metroMenu.hidden = false;
  metroTrigger.hidden = false;
  metroMenu.addEventListener('beforetoggle', (event) => {
    if ((event as ToggleEvent).newState !== 'open') return;
    const rect = metroTrigger.getBoundingClientRect();
    metroMenu.style.setProperty('--metro-left', `${rect.left}px`);
    metroMenu.style.setProperty('--metro-bottom', `${window.innerHeight - rect.top + 8}px`);
  });
  metroMenu.addEventListener('toggle', () => {
    if (metroMenu.matches(':popover-open')) {
      metroMenu.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus({ preventScroll: true });
    }
  });
  window.addEventListener('resize', () => {
    if (metroMenu.matches(':popover-open')) metroMenu.hidePopover();
  });
  for (const choice of metroChoices) {
    choice.onclick = () => {
      metro.value = choice.dataset.metro!;
      metro.dispatchEvent(new Event('change', { bubbles: true }));
      metroMenu.hidePopover();
      metroTrigger.focus({ preventScroll: true });
    };
  }
}
metro.onchange = syncMetronome;
syncMetronome();

const phone = matchMedia(
  '(max-width:740px), (max-height:500px) and (max-width:1024px)',
);
const panel = el('panel') as HTMLDialogElement;
const instrument = el('instrument') as HTMLSelectElement;
restore();
window.addEventListener('hashchange', () => {
  finishGuidedPractice();
  restore();
  syncPhone();
});
el('study').addEventListener('change', save);
el('study').addEventListener('click', (e) => {
  if ((e.target as Element).closest('#apply,#use-chart')) save();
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
      metro.value = metro.value === 'off' ? 'swing' : 'off';
      syncMetronome();
    },
    ...Object.fromEntries(
      Array.from(targetMenu.options, (_, i) => [
        String(i + 1),
        () => {
          targetMenu.selectedIndex = i;
          targetMenu.dispatchEvent(new Event('change', { bubbles: true }));
        },
      ]),
    ),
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

function syncExerciseInstruction() {
  if (!previousSetup) return;
  let instruction = playing
    ? t('Listen to the orange notes.', 'オレンジの音を聴こう。')
    : t('Press Play and listen to the orange notes.', '「再生」でオレンジの音を聴こう。');
  if (!checked('lead') && checked('back')) {
    instruction = t('Sing or play the orange notes with the chords.', '伴奏に合わせて、オレンジの音を歌うか吹いてみよう。');
  } else if (exerciseHeard) {
    instruction = t('Leave Chords on. Turn off Example and try it yourself.', '伴奏を残して、お手本をオフに。自分で歌うか吹いてみよう。');
  }
  const status = el('exercise-instruction');
  if (status.textContent !== instruction) status.textContent = instruction;
}
function finishGuidedPractice() {
  if (!previousSetup) return;
  const setup = previousSetup;
  previousSetup = '';
  el('exercise').hidden = true;
  applyPractice(setup);
}
el('try-guide').onclick = () => {
  if (!previousSetup) previousSetup = snapshot();
  exerciseHeard = false;
  const setup = new URLSearchParams({
    instrument: input('instrument').value,
    chart: introChart,
    title: t('Two-bar lesson', '2小節の練習'),
    part: input('part').value,
    key: '0',
    voice: '0',
    tempo: '60',
    start: '1',
    end: '2',
    loop: '1',
    count: '1',
    back: '1',
    lead: '1',
    backing: 'chords',
    'chord-sound': input('chord-sound').value,
    'target-sound': input('target-sound').value,
    hide: '0',
    roman: '1',
    connect: '1',
    metro: 'off',
  });
  for (const id of ['click', 'melody', 'harmony'])
    if (!number(id)) setup.set(id, '75');
  applyPractice(setup.toString());
  el('exercise').hidden = false;
  syncExerciseInstruction();
  el('try-guide').closest('details')!.open = false;
  closePanel();
  el('play').focus({ preventScroll: true });
  if (!phone.matches) el('exercise').scrollIntoView({ block: 'start' });
};
el('undo-guide').onclick = () => {
  finishGuidedPractice();
  save();
  el('play').focus({ preventScroll: true });
};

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
const instrumentLabel = el('instrument-label');
const writtenKeyLabel = el('written-key-label');
const keyControl = el('key-control');
const placeSelectors = () => {
  closePanel();
  (phone.matches ? el('instrument-slot') : instrumentLabel).append(instrument);
  (phone.matches ? el('written-key-slot') : writtenKeyLabel).append(keyControl);
  (phone.matches ? el('repeat') : within('.tempo-control')).before(intervalMode);
  requestAnimationFrame(() => {
    layout();
    mark(cursor);
  });
};
phone.addEventListener('change', placeSelectors);
const within = (selector: string) =>
  document.querySelector<HTMLElement>('#study ' + selector)!;
const panels: Record<string, string[]> = {
  help: ['.guide'],
  songs: [
    '.controls label:first-child',
    '#library',
    '.tools details:last-of-type',
    '#share',
    '#feedback',
    '#fallback',
  ],
  options: [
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
      type === 'songs' ? t('Practice patterns & tunes', '練習パターンと曲') : trigger.textContent;
    const nodes = panels[type].map(within);
    for (const node of nodes) {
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
  const preset = (el('tune') as HTMLSelectElement).selectedOptions[0];
  const title = el('song-title').textContent || preset?.dataset.title || preset?.textContent;
  syncExerciseInstruction();
  const displayTitle = title || t('Custom', '自分の曲');
  el('pick-song').setAttribute('aria-label', displayTitle);
  el('playing-title').textContent = displayTitle;
  el('playing-title-compact').textContent = previousSetup
    ? t('Lesson', '入門')
    : preset?.dataset.shortTitle || displayTitle;
  document
    .querySelectorAll<HTMLElement>('[data-toggle]')
    .forEach((b) =>
      b.setAttribute('aria-pressed', String(checked(b.dataset.toggle!))),
    );
  const intervalActive = input('backing').value === 'root';
  intervalMode.setAttribute('aria-pressed', String(intervalActive));
  const backingLabel = intervalActive ? t('Root', 'ルート') : t('Chords', '伴奏');
  el('back-label').textContent = backingLabel;
  within('[data-toggle="back"]').textContent = backingLabel;
  el('repeat').setAttribute('aria-pressed', String(checked('loop')));
  el('repeat').textContent = checked('loop')
    ? '↻ ' + number('start') + '–' + number('end')
    : t('Loop', 'くり返す');
}
document.querySelectorAll<HTMLButtonElement>('[data-toggle]').forEach(
  (b) =>
    (b.onclick = () => {
      const key = b.dataset.toggle === 'back' ? 'back' : 'lead';
      const tracks = toggleTrack(checked('back'), checked('lead'), key);
      input('back').checked = tracks.back;
      input('lead').checked = tracks.lead;
      input(key).dispatchEvent(new Event('change', { bubbles: true }));
    }),
);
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
placeSelectors();
syncPhone();
installOffline();

for (const [id, dir] of [
  ['previous-chord', -1],
  ['next-chord', 1],
] as const) {
  el(id).onclick = () =>
    chartNode.querySelectorAll('button')[cursor + dir]?.click();
}
