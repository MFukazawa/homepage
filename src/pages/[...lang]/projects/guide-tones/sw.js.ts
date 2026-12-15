import { langPaths } from '../../../../i18n/ui';
import { sampledAudio } from '../../../../projects/guide-tones/sampled-sound';
import worker from '../../../../projects/guide-tones/offline.js?raw';

export const getStaticPaths = langPaths;
export function GET() {
  return new Response('const sampledAudio = ' + JSON.stringify(sampledAudio) + ';\n' + worker, {
    headers: { 'Content-Type': 'text/javascript' },
  });
}
