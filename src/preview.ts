import { preventBrowserPinch } from './pinch.ts';

if (
  typeof window !== 'undefined' &&
  new URLSearchParams(window.location.search).get('canvasEmbed') === 'true'
) {
  preventBrowserPinch(window.document);
}

export default {};
