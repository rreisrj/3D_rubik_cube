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

/**
 * Legenda recolhível da notação (`<details>`, fechada por padrão), para quem nunca viu "R U R'".
 * Aberta, vira um popover acima da barra (ver hud.css): fecha com Escape (o foco volta ao título) e com um
 * toque/clique fora dela. Devolve a função que remove os ouvintes do documento.
 */
export function renderLegend(root: HTMLElement, doc: Pick<Document, 'addEventListener' | 'removeEventListener'> = document): () => void {
  const details = el('details', 'legend');
  const summary = el('summary', '', t('legend.title'));
  details.appendChild(summary);
  const list = el('ul', 'legend-list');
  for (const item of LEGEND_ITEMS) {
    const row = el('li', 'legend-row');
    row.append(el('kbd', '', item.symbol), el('span', '', t(item.key)));
    list.appendChild(row);
  }
  details.appendChild(list);
  root.appendChild(details);

  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'Escape' || !details.open) return;
    details.open = false;
    summary.focus();
  };
  const onPointer = (e: PointerEvent) => {
    if (details.open && !details.contains(e.target as Node | null)) details.open = false;
  };
  doc.addEventListener('keydown', onKey);
  doc.addEventListener('pointerdown', onPointer);
  return () => {
    doc.removeEventListener('keydown', onKey);
    doc.removeEventListener('pointerdown', onPointer);
  };
}
