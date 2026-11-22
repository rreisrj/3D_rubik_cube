import type { Face } from '../cube/notation';
import type { CubeState } from '../cube/state';
import { faceStickers, type Color } from '../cube/net';

export const NET_ROWS = 9;
export const NET_COLS = 12;

// Origem (linha, coluna) de cada face na cruz: U em cima, L F R B numa linha, D embaixo.
const ORIGIN: Record<Face, [number, number]> = {
  U: [0, 3],
  L: [3, 0],
  F: [3, 3],
  R: [3, 6],
  B: [3, 9],
  D: [6, 3],
};

/** Parte pura: grade 9 linhas x 12 colunas; null = célula vazia fora da cruz. */
export function netGrid(s: CubeState): (Color | null)[][] {
  const grid: (Color | null)[][] = Array.from({ length: NET_ROWS }, () => Array<Color | null>(NET_COLS).fill(null));
  const st = faceStickers(s);
  for (const f of Object.keys(ORIGIN) as Face[]) {
    const [r0, c0] = ORIGIN[f];
    st[f].forEach((color, i) => {
      grid[r0 + Math.floor(i / 3)][c0 + (i % 3)] = color;
    });
  }
  return grid;
}

// Mesmas cores do cubo 3D (cubeObject.ts).
export const COLOR_HEX: Record<Color, string> = {
  W: '#f5f5f5',
  Y: '#ffd500',
  G: '#009b48',
  R: '#b71234',
  B: '#0046ad',
  O: '#ff5800',
};

/** Somente exibição: desenha a planificação em cruz dentro de `container`. */
export function renderNet(container: HTMLElement, s: CubeState): void {
  const grid = netGrid(s);
  if (container.childElementCount !== NET_ROWS * NET_COLS) {
    container.replaceChildren();
    container.classList.add('net-grid');
    for (let i = 0; i < NET_ROWS * NET_COLS; i++) container.appendChild(document.createElement('div'));
  }
  const cells = container.children;
  grid.forEach((row, r) =>
    row.forEach((color, c) => {
      const el = cells[r * NET_COLS + c] as HTMLElement;
      if (color === null) {
        el.className = 'net-cell net-empty';
        el.style.background = '';
      } else {
        el.className = 'net-cell';
        el.style.background = COLOR_HEX[color];
      }
    }),
  );
}
