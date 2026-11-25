import type { MessageKey } from '../i18n';
import { t } from '../i18n';
import { el } from './dom';

/** Uma linha da legenda por grupo de símbolos; o texto vem do dicionário (pt/en). */
export const LEGEND_ITEMS: { symbol: string; key: MessageKey }[] = [
  { symbol: 'R L U D F B', key: 'legend.faces' },
  { symbol: "'", key: 'legend.prime' },
  { symbol: '2', key: 'legend.double' },
  { symbol: 'M E S', key: 'legend.slices' },
  { symbol: 'x y z', key: 'legend.cube' },
];

/** Legenda recolhível da notação (`<details>`, fechada por padrão), para quem nunca viu "R U R'". */
export function renderLegend(root: HTMLElement): void {
  const details = el('details', 'legend');
  details.appendChild(el('summary', '', t('legend.title')));
  const list = el('ul', 'legend-list');
  for (const item of LEGEND_ITEMS) {
    const row = el('li', 'legend-row');
    row.append(el('kbd', '', item.symbol), el('span', '', t(item.key)));
    list.appendChild(row);
  }
  details.appendChild(list);
  root.appendChild(details);
}
