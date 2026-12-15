import {langPaths} from '../../../../i18n/ui'
import worker from '../../../../projects/guide-tones/offline.js?raw'
export const getStaticPaths=langPaths
export function GET(){return new Response(worker,{headers:{'Content-Type':'text/javascript'}})}
