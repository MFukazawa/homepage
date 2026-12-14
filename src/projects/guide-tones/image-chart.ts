export async function renderChart(file: Blob, preview: HTMLCanvasElement) {
  if (
    !/^image\/(png|jpe?g|webp|heic|heif|avif|gif|bmp)$/i.test(file.type) ||
    file.size > 16 * 1024 * 1024
  )
    throw Error();
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(2, 2400 / Math.max(bitmap.width, bitmap.height));
    preview.width = Math.max(1, Math.round(bitmap.width * scale));
    preview.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = preview.getContext('2d')!;
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, preview.width, preview.height);
    ctx.drawImage(bitmap, 0, 0, preview.width, preview.height);
  } finally {
    bitmap.close();
  }
}

export function recognize(canvas: HTMLCanvasElement, signal: AbortSignal) {
  const { width, height } = canvas;
  const { data } = canvas.getContext('2d')!.getImageData(0, 0, width, height);
  const pixels = new Uint8Array(width * height);
  for (let i = 0; i < pixels.length; i++) {
    const j = i * 4;
    pixels[i] = (data[j] + data[j + 1] * 2 + data[j + 2]) >> 2;
  }
  maskStaves(pixels, width, height);
  return new Promise<string>((resolve, reject) => {
    const worker = new Worker('/guide-ocr/read.js');
    const finish = (result?: string) => {
      clearTimeout(timeout);
      worker.terminate();
      if (typeof result === 'string') resolve(result);
      else reject(new Error('Image recognition unavailable'));
    };
    const timeout = window.setTimeout(() => finish(), 60000);
    signal.addEventListener('abort', () => finish(), { once: true });
    worker.onerror = () => finish();
    worker.onmessage = (event) => finish(event.data);
    worker.postMessage({ width, height, pixels }, [pixels.buffer]);
  });
}

// Suppress the notation band on straight, high-contrast lead sheets. Only
// touch the OCR copy, and only when five evenly spaced long lines agree.
export function maskStaves(pixels: Uint8Array, width: number, height: number) {
  const lines: number[] = [];
  let inLine = false;
  for (let y = 0; y < height; y++) {
    let dark = 0;
    for (let x = 0; x < width; x++) if (pixels[y * width + x] < 175) dark++;
    const line = dark > width * 0.55;
    if (line && !inLine) lines.push(y);
    inLine = line;
  }
  for (let i = 0; i + 4 < lines.length; i++) {
    const top = lines[i];
    const gap = (lines[i + 4] - top) / 4;
    if (gap < 4 || gap > width / 20) continue;
    if (
      ![1, 2, 3].every(
        (k) => Math.abs(lines[i + k] - top - k * gap) <= gap * 0.18,
      )
    )
      continue;
    const start = Math.max(0, Math.floor(top - gap));
    const end = Math.min(height, Math.ceil(top + gap * 5.5));
    pixels.fill(255, start * width, end * width);
    i += 4;
  }
}
