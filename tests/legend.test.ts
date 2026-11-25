import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LEGEND_ITEMS, renderLegend } from '../src/ui/legend';
import { initLang, setLang, t } from '../src/i18n';
import { pt } from '../src/i18n/pt';
import { en } from '../src/i18n/en';
import { FakeEl, installFakeDom } from './helpers/fakeDom';

let restore: () => void;
beforeEach(() => {
  restore = installFakeDom().restore;
  initLang({ storage: null, nav: { language: 'pt-BR' } });
});
afterEach(() => restore());

describe('LEGEND_ITEMS', () => {
  it('cobre exatamente os símbolos R L U D F B \' 2 M E S x y z', () => {
    const symbols = LEGEND_ITEMS.flatMap((i) => i.symbol.split(/\s+/)).sort();
    expect(symbols).toEqual(["'", '2', 'B', 'D', 'E', 'F', 'L', 'M', 'R', 'S', 'U', 'x', 'y', 'z'].sort());
  });
  it('toda chave existe nos dois idiomas', () => {
    for (const { key } of LEGEND_ITEMS) {
      expect((pt as Record<string, string>)[key], `pt ${key}`).toBeTruthy();
      expect((en as Record<string, string>)[key], `en ${key}`).toBeTruthy();
    }
    expect((pt as Record<string, string>)['legend.title']).toBeTruthy();
    expect((en as Record<string, string>)['legend.title']).toBeTruthy();
  });
});

describe('renderLegend', () => {
  it('cria um <details> recolhido, com título traduzido e uma linha por item', () => {
    const root = new FakeEl('div');
    renderLegend(root as unknown as HTMLElement);
    const details = root.find((e) => e.tagName === 'details')!;
    expect(details).toBeTruthy();
    expect(details.open).toBe(false);
    const summary = details.find((e) => e.tagName === 'summary')!;
    expect(summary.textContent).toBe(t('legend.title'));
    const rows = details.byClass('legend-row');
    expect(rows).toHaveLength(LEGEND_ITEMS.length);
    rows.forEach((r, i) => {
      expect(r.find((e) => e.tagName === 'kbd')!.textContent).toBe(LEGEND_ITEMS[i].symbol);
    });
  });

  it('Escape fecha a legenda aberta e devolve o foco ao título; um clique fora também fecha; dentro não', () => {
    const { doc } = installFakeDom();
    const root = new FakeEl('div');
    const dispose = renderLegend(root as unknown as HTMLElement);
    const details = root.find((e) => e.tagName === 'details')!;
    const summary = details.find((e) => e.tagName === 'summary')!;
    details.open = true;
    doc.dispatch('keydown', { key: 'a' });
    expect(details.open).toBe(true);
    doc.dispatch('pointerdown', { target: details.find((e) => e.tagName === 'kbd') });
    expect(details.open).toBe(true);
    doc.dispatch('keydown', { key: 'Escape' });
    expect(details.open).toBe(false);
    expect(summary.focused).toBe(1);
    details.open = true;
    doc.dispatch('pointerdown', { target: new FakeEl('div') });
    expect(details.open).toBe(false);
    dispose();
    details.open = true;
    doc.dispatch('keydown', { key: 'Escape' });
    expect(details.open).toBe(true); // sem ouvintes depois de desmontar
  });

  const rowText = (root: FakeEl, symbol: string) =>
    root.byClass('legend-row').find((r) => r.find((e) => e.tagName === 'kbd')!.textContent === symbol)!.textContent;

  it('M, E e S dizem a face que acompanham; x, y e z também (pt)', () => {
    const root = new FakeEl('div');
    renderLegend(root as unknown as HTMLElement);
    const slices = rowText(root, 'M E S');
    expect(slices).toMatch(/M acompanha o L/);
    expect(slices).toMatch(/E acompanha o D/);
    expect(slices).toMatch(/S acompanha o F/);
    const cube = rowText(root, 'x y z');
    expect(cube).toMatch(/x acompanha o R/);
    expect(cube).toMatch(/y acompanha o U/);
    expect(cube).toMatch(/z acompanha o F/);
  });

  it('o mesmo em inglês, e a primeira linha nomeia cada face', () => {
    setLang('en');
    const root = new FakeEl('div');
    renderLegend(root as unknown as HTMLElement);
    const slices = rowText(root, 'M E S');
    expect(slices).toMatch(/M follows L/);
    expect(slices).toMatch(/E follows D/);
    expect(slices).toMatch(/S follows F/);
    const cube = rowText(root, 'x y z');
    expect(cube).toMatch(/x follows R/);
    expect(cube).toMatch(/y follows U/);
    expect(cube).toMatch(/z follows F/);
    const faces = rowText(root, 'R L U D F B');
    expect(faces).toMatch(/clockwise/);
    for (const w of ['right', 'left', 'up', 'down', 'front', 'back']) expect(faces).toContain(w);
  });
});
