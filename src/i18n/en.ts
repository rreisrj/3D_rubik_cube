import type { pt } from './pt';

/** Dicionário em inglês: o TypeScript exige exatamente as mesmas chaves de `pt`. */
export const en: Record<keyof typeof pt, string> = {
  'app.title': 'Magic Cube Simulator',
  'lang.label': 'Language',
};
