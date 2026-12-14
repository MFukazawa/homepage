// Single-use worker. Terminating it releases the model and image memory.
importScripts('./tesseract-core-lstm.js');
self.onmessage = async ({data: {width, height, pixels}}) => {
  try {
    const [core, response] = await Promise.all([TesseractCore(), fetch('./eng.bin')]);
    if (!response.ok) throw Error();
    const stream = response.body.pipeThrough(new DecompressionStream('gzip'));
    const data = new Uint8Array(await new Response(stream).arrayBuffer());
    core.FS.writeFile('/eng.traineddata', data);
    const api = new core.TessBaseAPI();
    if (api.Init('/', 'eng', 1)) throw Error();
    const ptr = core._malloc(pixels.length);
    core.HEAPU8.set(pixels, ptr);
    api.SetImage(ptr, width, height, 1, width);
    api.SetPageSegMode(6);
    self.postMessage(api.GetUTF8Text());
  } catch {
    self.postMessage(null);
  }
};
