let lock: WakeLockSentinel | undefined;
let wanted = false;
let pending = false;
export async function screenLock(on: boolean) {
  wanted = on;
  if (!on) {
    await lock?.release();
    lock = undefined;
    return;
  }
  if (
    !navigator.wakeLock ||
    pending ||
    document.hidden ||
    (lock && !lock.released)
  )
    return;
  pending = true;
  try {
    lock = await navigator.wakeLock.request('screen');
    if (!wanted) await lock.release();
  } catch {
    const option = document.querySelector<HTMLInputElement>('#awake');
    if (option) option.checked = false;
    wanted = false;
  } finally {
    pending = false;
  }
}
document.addEventListener('visibilitychange', () => {
  if (wanted) void screenLock(true);
});

export async function installOffline() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  const ja = document.documentElement.lang === 'ja';
  const scope = (ja ? '/ja' : '') + '/projects/guide-tones/';
  const message = document.getElementById('offline-status')!;
  try {
    await navigator.serviceWorker.register(scope + 'sw.js', { scope });
    const registration = await navigator.serviceWorker.ready;
    const urls = performance
      .getEntriesByType('resource')
      .map((r) => new URL(r.name))
      .filter(
        (u) =>
          u.origin === location.origin &&
          u.pathname.startsWith('/_astro/') &&
          /\.(css|js)$/.test(u.pathname),
      )
      .map((u) => u.pathname);
    const channel = new MessageChannel();
    channel.port1.onmessage = (e) => {
      message.textContent = e.data
        ? ja
          ? 'オフラインで練習できます。'
          : 'Ready for offline practice.'
        : ja
          ? 'オフライン保存ができませんでした。'
          : 'Offline storage unavailable.';
      channel.port1.close();
    };
    registration.active?.postMessage({ urls, verifyOnly: !navigator.onLine }, [channel.port2]);
  } catch {
    message.textContent = ja
      ? 'オフライン保存は利用できません。'
      : 'Offline storage unavailable.';
  }
}
