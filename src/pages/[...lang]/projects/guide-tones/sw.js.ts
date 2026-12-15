import {langPaths} from '../../../../i18n/ui'
import worker from '../../../../projects/guide-tones/offline.js?raw'
import {soundFiles} from '../../../../projects/guide-tones/sound-banks'
export const getStaticPaths=langPaths
export function GET(){return new Response('const soundFiles = ' + JSON.stringify(soundFiles) + ';\n' + worker,{headers:{'Content-Type':'text/javascript'}})}
