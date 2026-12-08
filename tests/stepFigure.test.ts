import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FACE_COLOR, faceStickers, type Color } from '../src/cube/net';
import { parseAlgorithm, type Face } from '../src/cube/notation';
import { PREDICATES, type PredicateId } from '../src/cube/predicates';
import { applyAlgorithm, createSolved, type CubeState, type Vec3 } from '../src/cube/state';
import { initLang, setLang, t } from '../src/i18n';
import { exemploDoPasso } from '../src/methods/exemplo';
import { FACIL } from '../src/methods/facil';
import { STICKER_HEX } from '../src/render/cubeObject';
import { figureFor, renderStepFigure, stepFigureBlock, type FigureSticker } from '../src/ui/stepFigure';
import { installFakeDom, type FakeEl } from './helpers/fakeDom';

const IDS = FACIL.passos.map((p) => p.verificador);
const BELOW: PredicateId[] = ['firstCrossSolved', 'firstLayerSolved', 'secondLayerSolved'];

/** Índice do adesivo na face, pelo layout documentado em src/cube/net.ts. */
function indexOf(face: Face, [x, y, z]: Vec3): number {
  const rc: Partial<Record<Face, [number, number]>> = {
    U: [z + 1, x + 1],
    D: [1 - z, x + 1],
    F: [1 - y, x + 1],
    R: [1 - y, 1 - z],
  };
  const [r, c] = rc[face]!;
  return r * 3 + c;
}

const colored = (s: FigureSticker) => s.fill !== 'gray' && s.fill !== 'mark';
const kind = (s: FigureSticker) => s.cell.filter((v) => v !== 0).length; // 1 centro, 2 aresta, 3 canto
/** Índices (na face) dos adesivos com cor, em ordem. */
const lit = (id: PredicateId, face: Face) =>
  figureFor(id)
    .stickers.filter((s) => s.face === face && colored(s))
    .map((s) => indexOf(face, s.cell))
    .sort((a, b) => a - b);

function expectMatches(id: PredicateId, state: CubeState) {
  expect(PREDICATES[id](state)).toBe(true);
  const real = faceStickers(state);
  for (const s of figureFor(id).stickers.filter(colored)) {
    expect(s.fill, `${id} ${s.face} ${s.cell}`).toBe(real[s.face][indexOf(s.face, s.cell)]);
  }
}

describe('figureFor', () => {
  it('os 7 passos: 27 adesivos nas três faces da vista certa, centros coloridos', () => {
    expect(IDS).toHaveLength(7);
    for (const id of IDS) {
      const { view, stickers } = figureFor(id);
      expect(view).toBe(BELOW.includes(id) ? 'below' : 'above');
      expect(stickers).toHaveLength(27);
      const faces: Face[] = view === 'below' ? ['F', 'R', 'D'] : ['F', 'R', 'U'];
      for (const f of faces) {
        const own = stickers.filter((s) => s.face === f);
        expect(new Set(own.map((s) => indexOf(f, s.cell))).size).toBe(9);
        // o adesivo está mesmo nessa face
        const axis = { R: 0, U: 1, D: 1, F: 2 }[f as 'R' | 'U' | 'D' | 'F'];
        for (const s of own) expect(s.cell[axis]).toBe(f === 'D' ? -1 : 1);
        expect(own.find((s) => kind(s) === 1)!.fill).toBe(FACE_COLOR[f]);
      }
      for (const s of stickers.filter(colored)) expect(s.fill).toBe(FACE_COLOR[s.face]);
    }
  });

  it('passo 1: cruz embaixo; nas laterais só o centro e a aresta de baixo', () => {
    expect(lit('firstCrossSolved', 'D')).toEqual([1, 3, 4, 5, 7]);
    expect(lit('firstCrossSolved', 'F')).toEqual([4, 7]);
    expect(lit('firstCrossSolved', 'R')).toEqual([4, 7]);
  });

  it('passos 2 e 3: camada de baixo, depois as arestas do meio', () => {
    expect(lit('firstLayerSolved', 'D')).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    expect(lit('firstLayerSolved', 'F')).toEqual([4, 6, 7, 8]);
    expect(lit('firstLayerSolved', 'R')).toEqual([4, 6, 7, 8]);
    expect(lit('secondLayerSolved', 'F')).toEqual([3, 4, 5, 6, 7, 8]);
    expect(lit('secondLayerSolved', 'R')).toEqual([3, 4, 5, 6, 7, 8]);
  });

  it('passo 4: só o amarelo de cima das arestas; as laterais delas ficam cinza', () => {
    expect(lit('lastCrossFormed', 'U')).toEqual([1, 3, 4, 5, 7]);
    expect(lit('lastCrossFormed', 'F')).toEqual([3, 4, 5, 6, 7, 8]);
    expect(lit('lastCrossFormed', 'R')).toEqual([3, 4, 5, 6, 7, 8]);
    const sides = figureFor('lastCrossFormed').stickers.filter((s) => s.face !== 'U' && s.cell[1] === 1);
    expect(sides).toHaveLength(6);
    for (const s of sides) expect(s.fill).toBe('gray');
  });

  it('passo 5 acende as laterais das arestas; passo 6 marca os cantos; passo 7 tudo', () => {
    expect(lit('lastCrossAligned', 'U')).toEqual([1, 3, 4, 5, 7]);
    expect(lit('lastCrossAligned', 'F')).toEqual([1, 3, 4, 5, 6, 7, 8]);
    expect(lit('lastCrossAligned', 'R')).toEqual([1, 3, 4, 5, 6, 7, 8]);
    for (const f of ['U', 'F', 'R'] as const) expect(lit('lastCornersPositioned', f)).toEqual(lit('lastCrossAligned', f));
    expect(figureFor('solvedState').stickers.every(colored)).toBe(true);
  });

  it('marca só no passo 6, em todos os adesivos visíveis dos cantos de cima', () => {
    for (const id of IDS) {
      const marks = figureFor(id).stickers.filter((s) => s.fill === 'mark');
      // U mostra 4 cantos; F e R mostram 2 cada
      expect(marks).toHaveLength(id === 'lastCornersPositioned' ? 8 : 0);
      for (const s of marks) {
        expect(kind(s)).toBe(3);
        expect(s.cell[1]).toBe(1);
      }
    }
  });

  it('é coerente com o verificador no estado final do exemplo de cada passo', () => {
    for (const step of FACIL.passos) {
      const { preparo, solucao } = exemploDoPasso(step);
      expectMatches(step.verificador, applyAlgorithm(applyAlgorithm(createSolved(), preparo), solucao));
    }
  });

  it('continua batendo com a cruz amarela formada e desalinhada, e com cantos virados', () => {
    const misaligned = applyAlgorithm(createSolved(), parseAlgorithm('U'));
    expect(PREDICATES.lastCrossAligned(misaligned)).toBe(false);
    expectMatches('lastCrossFormed', misaligned);

    const { preparo } = exemploDoPasso(FACIL.passos[6]); // cantos no lugar, dois virados
    const twisted = applyAlgorithm(createSolved(), preparo);
    expect(PREDICATES.solvedState(twisted)).toBe(false);
    expectMatches('lastCornersPositioned', twisted);
  });
});

describe('renderStepFigure', () => {
  let restore: () => void;
  beforeEach(() => {
    restore = installFakeDom().restore;
    initLang({ storage: null, nav: { language: 'pt-BR' } });
  });
  afterEach(() => {
    setLang('pt');
    restore();
  });

  const render = (id: PredicateId) => renderStepFigure(id) as unknown as FakeEl;
  const polygons = (svg: FakeEl) => svg.all().filter((e) => e.tagName === 'polygon');
  const centreOf = (svg: FakeEl, face: Face) => {
    const cell = { F: '0,0,1', R: '1,0,0', U: '0,1,0', D: '0,-1,0' }[face as 'F' | 'R' | 'U' | 'D'];
    const p = polygons(svg).find((e) => e.getAttribute('data-face') === face && e.getAttribute('data-cell') === cell)!;
    const pts = p.getAttribute('points')!.split(' ').map((q) => q.split(',').map(Number));
    return { x: pts.reduce((a, q) => a + q[0], 0) / 4, y: pts.reduce((a, q) => a + q[1], 0) / 4, fill: p.getAttribute('fill') };
  };
  const hex = (c: Color) => `#${STICKER_HEX[c].toString(16).padStart(6, '0')}`;

  it('gera 27 polígonos dentro de um viewBox fixo, com as cores do app', () => {
    const boxes = new Set<string>();
    for (const id of IDS) {
      const svg = render(id);
      expect(svg.tagName).toBe('svg');
      expect(polygons(svg)).toHaveLength(27);
      const box = svg.getAttribute('viewBox')!;
      boxes.add(box);
      const [x, y, w, h] = box.split(' ').map(Number);
      for (const p of polygons(svg)) {
        for (const q of p.getAttribute('points')!.split(' ')) {
          const [px, py] = q.split(',').map(Number);
          expect(px).toBeGreaterThan(x);
          expect(px).toBeLessThan(x + w);
          expect(py).toBeGreaterThan(y);
          expect(py).toBeLessThan(y + h);
        }
      }
    }
    expect(boxes.size).toBe(1);
    const svg = render('solvedState');
    expect(centreOf(svg, 'F').fill).toBe(hex('G'));
    expect(centreOf(svg, 'R').fill).toBe(hex('R'));
    expect(centreOf(svg, 'U').fill).toBe(hex('Y'));
    expect(centreOf(render('firstCrossSolved'), 'D').fill).toBe(hex('W'));
  });

  it('vista por baixo: não espelhada (verde à esquerda, vermelho à direita, branco embaixo)', () => {
    const svg = render('firstCrossSolved');
    const [f, r, d] = [centreOf(svg, 'F'), centreOf(svg, 'R'), centreOf(svg, 'D')];
    expect(f.x).toBeLessThan(d.x);
    expect(r.x).toBeGreaterThan(d.x);
    expect(d.y).toBeGreaterThan(f.y);
    expect(d.y).toBeGreaterThan(r.y);
  });

  it('vista por cima: amarelo em cima, verde à esquerda e vermelho à direita', () => {
    const svg = render('lastCrossFormed');
    const [f, r, u] = [centreOf(svg, 'F'), centreOf(svg, 'R'), centreOf(svg, 'U')];
    expect(f.x).toBeLessThan(u.x);
    expect(r.x).toBeGreaterThan(u.x);
    expect(u.y).toBeLessThan(f.y);
    expect(u.y).toBeLessThan(r.y);
  });

  it('volume: cada face com um sombreado diferente, sem mudar a cor base dos adesivos', () => {
    for (const id of IDS) {
      const { view, stickers } = figureFor(id);
      const svg = render(id);
      const shades = svg.byClass('fig-shade');
      expect(shades.map((e) => e.getAttribute('data-face'))).toEqual(['F', 'R', view === 'below' ? 'D' : 'U']);
      const [f, r, cap] = shades.map((e) => Number(e.getAttribute('fill-opacity')));
      expect(cap).toBe(0); // a face de cima/baixo fica sem sombra
      expect(f).toBeGreaterThan(cap);
      expect(r).toBeGreaterThan(f);
      expect(r).toBeLessThanOrEqual(0.4); // as cores continuam reconhecíveis
      // a sombra fica por cima de adesivos e marcas
      const order = svg.all();
      const lastMarkOrSticker = Math.max(...order.map((e, i) => (e.tagName === 'polygon' || e.classList.contains('fig-mark') ? i : -1)));
      expect(order.indexOf(shades[0])).toBeGreaterThan(lastMarkOrSticker);
      // cor base: a mesma para o mesmo preenchimento em qualquer face
      const byFill = new Map<string, Set<string>>();
      for (const sticker of stickers) {
        const p = polygons(svg).find((e) => e.getAttribute('data-face') === sticker.face && e.getAttribute('data-cell') === sticker.cell.join(','))!;
        const painted = p.getAttribute('fill')!;
        if (sticker.fill !== 'gray' && sticker.fill !== 'mark') expect(painted).toBe(hex(sticker.fill));
        byFill.set(sticker.fill, (byFill.get(sticker.fill) ?? new Set()).add(painted));
      }
      for (const set of byFill.values()) expect(set.size).toBe(1);
    }
  });

  it('tem o corpo do cubo (contorno em hexágono) atrás dos adesivos e as três arestas da frente', () => {
    for (const id of IDS) {
      const svg = render(id);
      const order = svg.all();
      const body = svg.byClass('fig-body');
      expect(body.length).toBeGreaterThan(0);
      const hexagon = body[0].getAttribute('d')!;
      expect(hexagon.match(/-?[\d.]+,-?[\d.]+/g)).toHaveLength(6);
      expect(order.indexOf(body[body.length - 1])).toBeLessThan(order.findIndex((e) => e.tagName === 'polygon'));
      expect(svg.byClass('fig-ridge')[0].getAttribute('d')!.match(/M/g)).toHaveLength(3);
    }
  });

  it('perspectiva leve: em cada face, a borda de trás é mais curta que a da frente', () => {
    for (const id of ['firstCrossSolved', 'solvedState'] as const) {
      for (const shade of render(id).byClass('fig-shade')) {
        const pts = shade.getAttribute('d')!.match(/-?[\d.]+,-?[\d.]+/g)!.map((q) => q.split(',').map(Number));
        // o canto mais próximo de quem olha cai no meio da figura
        const i = pts.findIndex(([x, y]) => Math.hypot(x, y) < 0.001);
        expect(i).toBeGreaterThanOrEqual(0);
        const [near, a, far, b] = [0, 1, 2, 3].map((k) => pts[(i + k) % 4]);
        const len = (p: number[], q: number[]) => Math.hypot(p[0] - q[0], p[1] - q[1]);
        for (const [front, back] of [[len(near, a), len(b, far)], [len(near, b), len(a, far)]]) {
          expect(back / front).toBeLessThan(0.94); // convergência
          expect(back / front).toBeGreaterThan(0.75); // sem distorcer os adesivos de trás
        }
      }
      // o adesivo junto do canto da frente é bem maior que o do canto oposto da mesma face
      const svg = render(id);
      const area = (face: Face, cell: string) => {
        const p = polygons(svg).find((e) => e.getAttribute('data-face') === face && e.getAttribute('data-cell') === cell)!;
        const q = p.getAttribute('points')!.split(' ').map((v) => v.split(',').map(Number));
        return Math.abs(q.reduce((sum, [x, y], i) => sum + x * q[(i + 1) % 4][1] - q[(i + 1) % 4][0] * y, 0)) / 2;
      };
      const y = id === 'solvedState' ? 1 : -1; // camada da face U ou D
      expect(area('F', `1,${y},1`) / area('F', `-1,${-y},1`)).toBeGreaterThan(1.4);
      expect(area('R', `1,${y},1`) / area('R', `1,${-y},-1`)).toBeGreaterThan(1.4);
      expect(area(y === 1 ? 'U' : 'D', `1,${y},1`) / area(y === 1 ? 'U' : 'D', `-1,${y},-1`)).toBeGreaterThan(1.4);
    }
  });

  it('desenha um símbolo em cada adesivo marcado e só neles', () => {
    for (const id of IDS) {
      expect(render(id).byClass('fig-mark')).toHaveLength(id === 'lastCornersPositioned' ? 8 : 0);
    }
  });

  it('texto alternativo e <title> traduzidos, um por passo', () => {
    const labels = (lang: 'pt' | 'en') => {
      setLang(lang);
      return IDS.map((id) => {
        const svg = render(id);
        expect(svg.getAttribute('role')).toBe('img');
        const label = svg.getAttribute('aria-label')!;
        expect(label.length).toBeGreaterThan(0);
        expect(label).not.toContain('figure.');
        expect(svg.all().find((e) => e.tagName === 'title')!.textContent).toBe(label);
        return label;
      });
    };
    const ptLabels = labels('pt');
    const enLabels = labels('en');
    expect(new Set(ptLabels).size).toBe(7);
    expect(new Set(enLabels).size).toBe(7);
    ptLabels.forEach((l, i) => expect(l).not.toBe(enLabels[i]));
  });

  it('o bloco do cartão tem a figura, de onde se olha e, no passo 6, o que é a marca', () => {
    for (const lang of ['pt', 'en'] as const) {
      setLang(lang);
      for (const id of IDS) {
        const block = stepFigureBlock(id) as unknown as FakeEl;
        expect(block.tagName).toBe('figure');
        expect(block.find((e) => e.tagName === 'svg')).toBeDefined();
        const caption = block.find((e) => e.tagName === 'figcaption')!.textContent;
        expect(caption).toContain(t(BELOW.includes(id) ? 'figure.view.below' : 'figure.view.above'));
        expect(caption.includes(t('figure.mark'))).toBe(id === 'lastCornersPositioned');
      }
    }
  });
});
