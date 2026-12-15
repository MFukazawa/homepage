import { expect, test } from '@playwright/test';

const route = '/projects/guide-tones/';
const progression = '#chart=Dm7%7CG7%7CCmaj7%7CCmaj7';

test('Pause keeps the current beat and Restart counts in again', async ({ page }) => {
  await page.goto(route + progression + '&tempo=60&count=1&loop=1');
  await page.locator('#play').click();
  await expect(page.locator('#count-in')).toBeVisible();
  await expect(page.locator('#pulse')).toHaveText('1 · 2', { timeout: 10000 });
  await page.locator('#play').click();
  await expect(page.locator('#play')).toContainText('Resume');
  await page.locator('#play').click();
  await expect(page.locator('#pulse')).toHaveText('1 · 2');
  await expect(page.locator('#count-in')).toBeHidden();
  await page.getByRole('button', { name: 'Restart', exact: true }).click();
  await expect(page.locator('#count-in')).toBeVisible();
});

test('the Japanese lesson restores tempo, track choices, and target on exit', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 620 });
  await page.goto('/ja' + route + progression + '&tempo=107&voice=6&back=0&lead=1&loop=0');
  await page.getByRole('button', { name: '使い方', exact: true }).click();
  await page.getByRole('button', { name: '1分で練習', exact: true }).click();
  await expect(page.locator('#exercise')).toBeVisible();
  await expect(page.locator('#speed')).toHaveValue('60');
  await page.locator('#undo-guide').click();
  await expect(page.locator('#exercise')).toBeHidden();
  await expect(page.locator('#speed')).toHaveValue('107');
  await expect(page.locator('#target-voice')).toHaveValue('6');
  await expect(page.locator('[data-toggle="back"]')).toHaveAttribute('aria-pressed', 'false');
});

test('a narrow phone keeps the chart and playback controls in view', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 620 });
  await page.goto(route + progression + '&voice=3&back=1&lead=1&loop=1&backing=root&metro=all');
  await expect(page.locator('#progression-path')).toBeVisible();
  await expect(page.locator('#current-chord')).toBeHidden();
  await expect(page.locator('#written')).toBeHidden();
  expect(await page.locator('.quick button').evaluateAll((buttons) =>
    buttons.every((button) => button.scrollWidth <= button.clientWidth),
  )).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await page.locator('#interval-mode').click();
  await expect(page.locator('#backing')).toHaveValue('chords');
});

test('title search narrows the library and selecting a result loads it', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 720 });
  await page.goto('/ja' + route + progression);
  await page.locator('#pick-song').click();
  const search = page.getByRole('searchbox');
  await search.fill('no matching song');
  await expect(page.locator('#standards')).toBeDisabled();
  await search.fill('park west');
  await expect(page.locator('#standards option')).toHaveCount(2);
  await page.locator('#standards').selectOption({ label: 'Central Park West' });
  await expect(page.locator('#panel')).toBeHidden();
  await expect(page.locator('#pick-song')).toContainText('Central Park West');
});

test('a shared link restores its chart and practice settings', async ({ page }) => {
  await page.goto(route + '#chart=G7%7CCmaj7&key=0&part=9&instrument=alto&voice=6&tempo=123&backing=root&loop=1&start=2&end=2');
  await expect(page.locator('#instrument')).toHaveValue('alto');
  await expect(page.locator('#written-key')).toHaveValue('9');
  await expect(page.locator('#target-voice')).toHaveValue('6');
  await expect(page.locator('#speed')).toHaveValue('123');
  await expect(page.locator('#interval-mode')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#chart [aria-current]')).toContainText('Amaj7');
});

test('the practice shell and tune library reload offline', async ({ page, context }) => {
  await page.goto(route + progression);
  await expect(page.locator('#offline-status')).toHaveText('Ready for offline practice.');
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('#chart button')).toHaveCount(4);
  await expect(page.locator('#offline-status')).toHaveText('Ready for offline practice.');
  await page.getByText('Find a tune', { exact: true }).click();
  await expect(page.locator('#standards option')).toHaveCount(94);
});

test('hiding the page releases playback and returning waits for Resume', async ({ page }) => {
  await page.addInitScript(() => {
    const closeAudio = AudioContext.prototype.close;
    AudioContext.prototype.close = function () {
      document.documentElement.dataset.audioClosed = 'true';
      return closeAudio.call(this);
    };
  });
  await page.goto(route + progression + '&count=0&tempo=60&loop=1');
  await page.locator('#play').click();
  await expect(page.locator('#play')).toContainText('Pause');

  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(page.locator('html')).toHaveAttribute('data-audio-closed', 'true');
  await expect(page.locator('#play')).toContainText('Resume');
  await expect(page.locator('#pulse')).toBeEmpty();

  await page.evaluate(() => {
    Reflect.deleteProperty(document, 'hidden');
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(page.locator('#play')).toContainText('Resume');
  await page.locator('#play').click();
  await expect(page.locator('#play')).toContainText('Pause');
});

test('phone settings retain independent instruments and swing drums', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 720 });
  await page.goto('/ja' + route + progression);
  await page.getByRole('button', { name: '設定', exact: true }).click();
  await page.locator('#chord-sound').selectOption('organ');
  await page.locator('#target-sound').selectOption('trumpet');
  await page.locator('#swing-drums').check();
  await page.getByRole('button', { name: '閉じる', exact: true }).click();
  await page.locator('#play').click();
  await expect(page.locator('#play')).toContainText('一時停止');
  await expect(page.locator('#audio-error')).toBeEmpty();

  await page.goto('/ja' + route);
  await page.getByRole('button', { name: '設定', exact: true }).click();
  await expect(page.locator('#chord-sound')).toHaveValue('organ');
  await expect(page.locator('#target-sound')).toHaveValue('trumpet');
  await expect(page.locator('#swing-drums')).toBeChecked();
});
