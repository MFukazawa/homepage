import { renderChart, recognize } from './image-chart';
import { draftChords } from './chart-text';
import { keys } from './music';
type Tune = {
  title: string;
  key: string | null;
  sections: { bars: string[][] }[];
  slug: string;
};
export function library(
  load: (text: string, key: number, title: string) => boolean,
) {
  const byId = (id: string) => document.getElementById(id)!;
  const list = byId('standards') as HTMLSelectElement;
  const search = byId('search-tunes') as HTMLInputElement;
  const searchFeedback = byId('tune-search-feedback');
  const url = byId('chart-url') as HTMLInputElement;
  const status = byId('import-status');
  const ja = document.documentElement.lang === 'ja';
  const review = byId('review') as HTMLTextAreaElement;
  const panel = byId('review-panel');
  const keyField = byId('import-key') as HTMLSelectElement;
  const preview = byId('chart-preview') as HTMLCanvasElement;
  const t = (en: string, jp: string) => (ja ? jp : en);
  const importedTitle = t('Imported chart', '読み込んだ曲');
  let title = importedTitle;
  const photo = byId('chart-photo') as HTMLInputElement;
  const scan = byId('scan-chart') as HTMLButtonElement;
  const apply = byId('use-chart') as HTMLButtonElement;
  let controller = new AbortController();
  function clearDraft() {
    controller.abort();
    controller = new AbortController();
    scan.disabled = apply.disabled = review.readOnly = false;
    photo.value = '';
    byId('scan-controls').hidden = true;
    panel.hidden = preview.hidden = true;
    preview.width = preview.height = 0;
    review.value = status.textContent = '';
    title = importedTitle;
    keyField.value = '0';
  }
  function show(name: string, key: number, text: string) {
    title = name;
    keyField.value = String(key);
    status.textContent =
      name + ' · ' + text.split('|').length + t(' bars', ' 小節');
    review.value = text;
    panel.hidden = false;
  }
  function draft(raw: string) {
    const result = draftChords(raw);
    review.value = result.text;
    panel.hidden = false;
    status.textContent = !result.text
      ? t(
          'No chords found. Enter the changes below.',
          'コードが見つかりません。下に入力してください。',
        )
      : result.inferred
        ? t(
            'Some bar lines were unclear. Check the draft, especially bars with multiple chords.',
            '区切りが不明な部分は1コード1小節としました。小節を確認してください。',
          )
        : t(
            'Check the key, accidentals and bar lines before playing.',
            'キー、♭や♯、小節の区切りを確認してください。',
          );
  }
  byId('paste-chords').onclick = () => {
    clearDraft();
    panel.hidden = false;
    review.focus();
  };
  review.onpaste = (event) => {
    const text = event.clipboardData?.getData('text/plain');
    if (!review.value && text) {
      event.preventDefault();
      draft(text);
      if (!review.value) review.value = text;
    }
  };
  byId('cancel-chart').onclick = clearDraft;
  const imageError = t(
    'Choose a readable image under 16 MB. If a link blocks access, save the image and choose it here.',
    '16 MB以下の画像を選んでください。リンクから読み込めないときは、画像を保存して選んでください。',
  );
  async function openImage(blob: Blob, signal: AbortSignal) {
    const canvas = document.createElement('canvas');
    await renderChart(blob, canvas);
    if (signal.aborted) return;
    preview.width = canvas.width;
    preview.height = canvas.height;
    preview.getContext('2d')!.drawImage(canvas, 0, 0);
    panel.hidden = preview.hidden = byId('scan-controls').hidden = false;
    status.textContent = t(
      'Check the photo, then tap Read chords from image.',
      '画像を確認して「画像からコードを読み取る」を押してください。',
    );
    scan.scrollIntoView({ block: 'nearest' });
  }
  photo.onchange = async () => {
    const file = photo.files?.[0];
    if (!file) return;
    clearDraft();
    const { signal } = controller;
    try {
      await openImage(file, signal);
    } catch {
      if (!signal.aborted) status.textContent = imageError;
    }
  };
  scan.onclick = async () => {
    const { signal } = controller;
    scan.disabled = apply.disabled = review.readOnly = true;
    status.textContent = t(
      'Reading chord symbols…',
      'コードを読み取っています…',
    );
    try {
      const raw = await recognize(preview, signal);
      if (signal.aborted) return;
      draft(raw);
      byId('scan-controls').hidden = !!review.value;
      review.scrollIntoView({ block: 'nearest' });
    } catch {
      if (!signal.aborted)
        status.textContent = t(
          'Could not read this image. Check your connection or enter chords below.',
          '読み取れませんでした。通信環境を確認するか、下にコードを入力してください。',
        );
    } finally {
      if (!signal.aborted)
        scan.disabled = apply.disabled = review.readOnly = false;
    }
  };
  let tunes: Tune[] = [];
  const placeholder = list.options[0].text;
  const normalizeTitle = (title: string) => title.normalize('NFKD')
    .replace(/\p{Diacritic}/gu, '').toLowerCase();
  function showTunes() {
    const words = normalizeTitle(search.value).trim().split(/\s+/).filter(Boolean);
    const matches = tunes.filter((tune) => {
      const title = normalizeTitle(tune.title);
      return words.every((word) => title.includes(word));
    });
    list.replaceChildren(
      new Option(placeholder, ''),
      ...matches.map((tune) => new Option(tune.title, tune.slug)),
    );
    list.disabled = matches.length === 0;
    searchFeedback.hidden = !words.length;
    searchFeedback.textContent = matches.length
      ? t(matches.length + ' matching tunes', matches.length + '件の曲が見つかりました')
      : t('No matching tunes. Try a different title.', '曲が見つかりません。別の曲名を試してください。');
  }
  search.oninput = showTunes;
  fetch('/data/chords-wjazzd.json')
    .then((r) => {
      if (!r.ok) throw Error('Library unavailable');
      return r.json();
    })
    .then((data) => {
      tunes = data.charts;
      search.disabled = false;
      showTunes();
    })
    .catch(() => {
      searchFeedback.hidden = false;
      searchFeedback.textContent = t('Library unavailable', '曲集を読み込めませんでした');
    });
  function chartFor(item: Tune) {
    const key = (item.key ?? 'D minor').split(' ')[0].replace('b', '♭');
    const text = item.sections
      .flatMap((section) => section.bars.map((bar) => bar.join(' ')))
      .join(' | ');
    return { title: item.title, key: keys.indexOf(key), text };
  }
  list.onchange = () => {
    const item = tunes.find((c) => c.slug === list.value);
    if (item) {
      const chart = chartFor(item);
      activate(chart.text, chart.key, chart.title);
    } else {
      clearDraft();
      status.textContent = '';
    }
  };
  const fetchButton = byId('fetch-chart') as HTMLButtonElement;
  fetchButton.onclick = async () => {
    clearDraft();
    const { signal } = controller;
    try {
      const link = new URL(url.value.trim());
      const slug = link.pathname.split('/').filter(Boolean).pop();
      const item = tunes.find((c) => c.slug === slug);
      if (
        item &&
        [
          'jazzstandardslibrary.com',
          'www.learnjazzstandards.com',
          'learnjazzstandards.com',
        ].includes(link.hostname)
      ) {
        const chart = chartFor(item);
        show(chart.title, chart.key, chart.text);
        status.textContent +=
          ' · ' + (ja ? '曲集のバージョン' : 'Library version');
        return;
      }
      if (link.protocol !== 'https:' && link.origin !== location.origin)
        throw Error();
      status.textContent = t('Opening image…', '画像を開いています…');
      const response = await fetch(link, {
        signal,
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
      });
      if (
        !response.ok ||
        !response.headers.get('content-type')?.startsWith('image/') ||
        Number(response.headers.get('content-length')) > 16 * 1024 * 1024
      )
        throw Error();
      await openImage(await response.blob(), signal);
    } catch {
      if (!signal.aborted) status.textContent = imageError;
    }
  };
  function activate(text: string, key: number, title: string) {
    if (load(text, key, title)) {
      clearDraft();
      status.textContent = '';
      list.value = '';
      url.value = '';
      byId('library').removeAttribute('open');
      byId('study').scrollIntoView();
    } else {
      status.textContent = byId('error').textContent;
      status.scrollIntoView({ block: 'nearest' });
    }
  }
  byId('use-chart').onclick = () =>
    activate(review.value, Number(keyField.value), title);
}
