/**
 * Figura "como deve ficar" de cada passo: cubinho em perspectiva (SVG), gerado a partir
 * do modelo (estado resolvido + quais peças cada verificador exige). O resto fica cinza.
 * Orientação fixa do app: verde na frente (à esquerda na figura), vermelho à direita.
 */
import { FACE_COLOR, type Color } from '../cube/net';
import type { Face } from '../cube/notation';
import type { PredicateId } from '../cube/predicates';
import type { Vec3 } from '../cube/state';
import { t, type MessageKey } from '../i18n';
import { STICKER_HEX } from '../render/cubeObject';
import { el } from './dom';

export type FigureView = 'below' | 'above';
export interface FigureSticker {
  face: Face;
  /** Posição da peça (-1, 0, 1 em cada eixo; R=+x, U=+y, F=+z). */
  cell: Vec3;
  fill: Color | 'gray' | 'mark';
}

/** Peça pelo nº de coordenadas não nulas: 2 = aresta, 3 = canto; `y` é a camada. */
type Rule = (face: Face, kind: number, y: number) => boolean;
const firstCross: Rule = (_f, kind, y) => kind === 2 && y === -1;
const firstLayer: Rule = (_f, _kind, y) => y === -1;
const secondLayer: Rule = (f, kind, y) => firstLayer(f, kind, y) || (kind === 2 && y === 0);
const crossFormed: Rule = (f, kind, y) => secondLayer(f, kind, y) || (kind === 2 && f === 'U');
const crossAligned: Rule = (f, kind, y) => secondLayer(f, kind, y) || (kind === 2 && y === 1);

/** Por verificador: vista e quais adesivos (além dos centros) aparecem coloridos. */
const FIGURES: Record<PredicateId, { view: FigureView; colored: Rule; markTopCorners?: boolean }> = {
  firstCrossSolved: { view: 'below', colored: firstCross },
  firstLayerSolved: { view: 'below', colored: firstLayer },
  secondLayerSolved: { view: 'below', colored: secondLayer },
  lastCrossFormed: { view: 'above', colored: crossFormed },
  lastCrossAligned: { view: 'above', colored: crossAligned },
  // cantos no lugar, mas talvez virados: a cor de cada adesivo não é garantida
  lastCornersPositioned: { view: 'above', colored: crossAligned, markTopCorners: true },
  solvedState: { view: 'above', colored: () => true },
};

/** Normal da face e dois eixos do plano dela (u × v = normal, isto é, vistos de fora). */
const BASIS: Record<Face, { n: Vec3; u: Vec3; v: Vec3 }> = {
  F: { n: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0] },
  B: { n: [0, 0, -1], u: [-1, 0, 0], v: [0, 1, 0] },
  R: { n: [1, 0, 0], u: [0, 0, -1], v: [0, 1, 0] },
  L: { n: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0] },
  U: { n: [0, 1, 0], u: [1, 0, 0], v: [0, 0, -1] },
  D: { n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1] },
};

/** `p` deslocado de `a` ao longo de `u` e de `b` ao longo de `v`. */
const shift = (p: Vec3, u: Vec3, a: number, v: Vec3, b: number): Vec3 =>
  [0, 1, 2].map((i) => p[i] + u[i] * a + v[i] * b) as Vec3;

export function figureFor(verificador: PredicateId): { view: FigureView; stickers: FigureSticker[] } {
  const { view, colored, markTopCorners } = FIGURES[verificador];
  const faces: Face[] = ['F', 'R', view === 'below' ? 'D' : 'U'];
  const stickers: FigureSticker[] = [];
  for (const face of faces) {
    const { n, u, v } = BASIS[face];
    for (const a of [-1, 0, 1])
      for (const b of [-1, 0, 1]) {
        const cell = shift(n, u, a, v, b);
        const kind = cell.filter((c) => c !== 0).length;
        let fill: FigureSticker['fill'] = 'gray';
        if (kind === 1 || colored(face, kind, cell[1])) fill = FACE_COLOR[face];
        else if (markTopCorners && kind === 3 && cell[1] === 1) fill = 'mark';
        stickers.push({ face, cell, fill });
      }
  }
  return { view, stickers };
}

const SVG_NS = 'http://www.w3.org/2000/svg';
/** Serve às duas vistas: o cubo (faces em ±1,5) em perspectiva, mais o contorno, ocupa ±2,65 por ±3,03. */
const VIEW_BOX = '-2.7 -3.06 5.4 6.12';
/** Distância da câmera ao centro do cubo: um pouco menor que a da vista 3D do app (8,2), para a perspectiva aparecer no desenho pequeno. */
const CAMERA = 7;
const GRAY = '#626b82';
const MARK = '#b4bdd3';
const LINE = '#0a0f1e';
/** Plástico do cubo (como o do cubo 3D) e a borda clara que o destaca do fundo escuro do painel. */
const BODY = '#262a35';
const RIM = '#9aa3bd';
/** Sombra (preto translúcido) por face, para dar volume; a de cima/baixo fica sem sombra. */
const SHADE: Partial<Record<Face, number>> = { F: 0.08, R: 0.22, U: 0, D: 0 };

/**
 * Projeção de câmera (pinhole) para a tela (y para baixo), olhando o centro do cubo pela frente-direita,
 * por baixo ou por cima. O que está mais perto sai maior.
 */
function project(view: FigureView, [x, y, z]: Vec3): string {
  const s = view === 'below' ? -1 : 1; // câmera abaixo ou acima
  const right = (x - z) * Math.SQRT1_2;
  const up = (-s * x + 2 * y - s * z) / Math.sqrt(6);
  const depth = (x + s * y + z) / Math.sqrt(3); // positivo = na direção da câmera
  const k = CAMERA / (CAMERA - depth);
  return `${(right * k).toFixed(3)},${(-up * k).toFixed(3)}`;
}

const paint = (fill: FigureSticker['fill']): string =>
  fill === 'gray' ? GRAY : fill === 'mark' ? MARK : `#${STICKER_HEX[fill].toString(16).padStart(6, '0')}`;

function svgEl<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string>): SVGElementTagNameMap[K] {
  const e = document.createElementNS(SVG_NS, tag);
  for (const [k, val] of Object.entries(attrs)) e.setAttribute(k, val);
  return e;
}

/** Os 4 cantos do quadrado de lado `2h` no plano da face, em volta de `c`, já na tela. */
function quad(view: FigureView, face: Face, c: Vec3, h: number): string[] {
  const { u, v } = BASIS[face];
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => project(view, shift(c, u, a * h, v, b * h)));
}

/** Silhueta do cubo na tela (hexágono) e as três arestas que saem do canto mais próximo de quem olha. */
function outline(view: FigureView): { hexagon: string; ridges: string } {
  const near: Vec3 = [1.5, view === 'below' ? -1.5 : 1.5, 1.5];
  // vizinhos do canto próximo e vizinhos do canto oposto (os dois cantos caem no meio da figura)
  const flip = (p: Vec3, axis: number) => p.map((c, i) => (i === axis ? -c : c)) as Vec3;
  const far = near.map((c) => -c) as Vec3;
  const ends = [0, 1, 2].map((axis) => flip(near, axis));
  const corners = [...ends, ...[0, 1, 2].map((axis) => flip(far, axis))]
    .map((p) => project(view, p))
    .map((q) => ({ q, angle: Math.atan2(Number(q.split(',')[1]), Number(q.split(',')[0])) }))
    .sort((a, b) => a.angle - b.angle);
  return {
    hexagon: `M${corners.map((c) => c.q).join(' L')} Z`,
    ridges: ends.map((p) => `M${project(view, near)} L${project(view, p)}`).join(' '),
  };
}

/** Seta circular ("pode estar virado") deitada no plano do adesivo de centro `c`. */
function markPath(view: FigureView, face: Face, c: Vec3): SVGPathElement {
  const { u, v } = BASIS[face];
  const at = (radius: number, deg: number) => {
    const a = (deg * Math.PI) / 180;
    return project(view, shift(c, u, radius * Math.cos(a), v, radius * Math.sin(a)));
  };
  const R = 0.25;
  // sentido horário visto de fora, de 60° até -220°; a ponta fica no fim do arco
  const arc = Array.from({ length: 15 }, (_, i) => at(R, 60 - i * 20));
  const head = [at(R - 0.13, -204), at(R, -220), at(R + 0.13, -204)];
  return svgEl('path', {
    class: 'fig-mark',
    d: `M${arc.join(' L')} M${head.join(' L')}`,
    fill: 'none',
    stroke: LINE,
    'stroke-width': '0.09',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
  });
}

export function renderStepFigure(verificador: PredicateId): SVGSVGElement {
  const { view, stickers } = figureFor(verificador);
  const label = t(`figure.alt.${verificador}` satisfies MessageKey);
  const svg = svgEl('svg', { class: 'fig-cube', viewBox: VIEW_BOX, role: 'img', 'aria-label': label });
  const title = svgEl('title', {});
  title.textContent = label;
  svg.appendChild(title);
  const { hexagon, ridges } = outline(view);
  // corpo do cubo: o traço grosso com junção redonda arredonda os cantos; primeiro a borda clara
  for (const [color, width] of [[RIM, '0.46'], [BODY, '0.34']]) {
    svg.appendChild(
      svgEl('path', { class: 'fig-body', d: hexagon, fill: color, stroke: color, 'stroke-width': width, 'stroke-linejoin': 'round' }),
    );
  }
  for (const { face, cell, fill } of stickers) {
    // centro do adesivo: a peça, meio passo para fora (faces em ±1,5)
    const c = shift(cell, BASIS[face].n, 0.5, BASIS[face].n, 0);
    // adesivo menor que a casa, com o traço da própria cor e junção redonda: cantos arredondados
    svg.appendChild(
      svgEl('polygon', {
        points: quad(view, face, c, 0.38).join(' '),
        fill: paint(fill),
        stroke: paint(fill),
        'stroke-width': '0.06',
        'stroke-linejoin': 'round',
        'data-face': face,
        'data-cell': cell.join(','),
      }),
    );
    if (fill === 'mark') svg.appendChild(markPath(view, face, c));
  }
  // sombra por cima de adesivos e marcas: a cor base deles não muda
  for (const face of new Set(stickers.map((st) => st.face))) {
    const middle = BASIS[face].n.map((k) => k * 1.5) as Vec3;
    svg.appendChild(
      svgEl('path', {
        class: 'fig-shade',
        d: `M${quad(view, face, middle, 1.5).join(' L')} Z`,
        fill: '#000',
        'fill-opacity': String(SHADE[face]),
        'data-face': face,
      }),
    );
  }
  // arestas da frente iluminadas: o canto do meio "salta" para fora
  svg.appendChild(
    svgEl('path', {
      class: 'fig-ridge',
      d: ridges,
      fill: 'none',
      stroke: '#fff',
      'stroke-opacity': '0.55',
      'stroke-width': '0.11',
      'stroke-linecap': 'round',
    }),
  );
  return svg;
}

/** Figura com a legenda de onde se olha (e, quando há marca, o que ela quer dizer), para o cartão do passo. */
export function stepFigureBlock(verificador: PredicateId): HTMLElement {
  const { view, stickers } = figureFor(verificador);
  const box = el('figure', 'step-figure');
  const caption = el('figcaption');
  caption.appendChild(el('span', 'fig-view', t(view === 'below' ? 'figure.view.below' : 'figure.view.above')));
  if (stickers.some((s) => s.fill === 'mark')) caption.appendChild(el('span', 'fig-note', t('figure.mark')));
  box.append(renderStepFigure(verificador), caption);
  return box;
}
