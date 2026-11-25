import { createSolved, isSolved, normalizeOrientation, type CubeState, type Cubie } from './state';

// Todas as verificações assumem a 1ª camada (branca) em D e a última em U.
// Convenção de coordenadas: R=+x, U=+y, F=+z; peça = cubie com `home` (slot de origem).
// Tipo da peça pelo nº de coordenadas não nulas em `home`: 1 = centro, 2 = aresta, 3 = canto.
// "Resolvida" = pos e rot iguais às do estado resolvido (identidade).

const SOLVED = createSolved();
const nonZero = (c: Cubie): number => c.home.filter((v) => v !== 0).length;
const isEdge = (c: Cubie): boolean => nonZero(c) === 2;
const isCorner = (c: Cubie): boolean => nonZero(c) === 3;

const sameVec = (a: number[], b: number[]): boolean => a.every((v, i) => v === b[i]);

// Peça no lugar certo e com a orientação certa, comparada com o estado resolvido.
function pieceSolved(c: Cubie): boolean {
  const ref = SOLVED.cubies.find((r) => sameVec(r.home, c.home));
  if (!ref) return false;
  if (nonZero(c) === 1) return sameVec(c.pos, ref.pos); // centro: o giro sobre o eixo não conta
  return sameVec(c.pos, ref.pos) && c.rot.every((row, i) => sameVec(row, ref.rot[i]));
}

const allSolved = (s: CubeState, pick: (c: Cubie) => boolean): boolean =>
  s.cubies.filter(pick).every(pieceSolved);

const dLayerEdge = (c: Cubie) => isEdge(c) && c.home[1] === -1;
const dLayerCorner = (c: Cubie) => isCorner(c) && c.home[1] === -1;
const middleEdge = (c: Cubie) => isEdge(c) && c.home[1] === 0;
const uLayerEdge = (c: Cubie) => isEdge(c) && c.home[1] === 1;
const uLayerCorner = (c: Cubie) => isCorner(c) && c.home[1] === 1;

/** Cruz da 1ª camada: as 4 arestas da camada D no lugar e orientadas. */
export const firstCrossSolved = (s: CubeState): boolean => allSolved(s, dLayerEdge);

/** 1ª camada: as 4 arestas D + os 4 cantos D no lugar e orientados. */
export const firstLayerSolved = (s: CubeState): boolean =>
  allSolved(s, (c) => dLayerEdge(c) || dLayerCorner(c));

/** 2ª camada: 1ª camada + as 4 arestas da camada do meio no lugar e orientadas. */
export const secondLayerSolved = (s: CubeState): boolean =>
  firstLayerSolved(s) && allSolved(s, middleEdge);

/**
 * Cruz da última camada formada: as 4 arestas da camada U (por `home`) estão com o adesivo
 * da cor de U virado para cima. Só orientação; a posição é livre.
 * O adesivo de U de uma aresta de home.y=+1 é o do eixo y: sua normal atual é rot[·][1]*home[1],
 * e ela aponta para +y quando rot[1][1] === 1.
 */
export const lastCrossFormed = (s: CubeState): boolean =>
  s.cubies.filter(uLayerEdge).every((c) => c.rot[1][1] * c.home[1] === 1);

/**
 * Cruz da última camada alinhada: as 4 arestas U nos lugares certos e orientadas
 * (cruz formada + alinhada com os centros laterais).
 */
export const lastCrossAligned = (s: CubeState): boolean => allSolved(s, uLayerEdge);

/** Cantos da última camada posicionados: os 4 cantos U nos lugares certos, orientação ignorada. */
export const lastCornersPositioned = (s: CubeState): boolean =>
  s.cubies.filter(uLayerCorner).every((c) => sameVec(c.pos, c.home));

/** Cubo todo resolvido (= isSolved). */
export const solvedState = (s: CubeState): boolean => isSolved(s);

export type PredicateId =
  | 'firstCrossSolved'
  | 'firstLayerSolved'
  | 'secondLayerSolved'
  | 'lastCrossFormed'
  | 'lastCrossAligned'
  | 'lastCornersPositioned'
  | 'solvedState';

const RAW: Record<PredicateId, (s: CubeState) => boolean> = {
  firstCrossSolved,
  firstLayerSolved,
  secondLayerSolved,
  lastCrossFormed,
  lastCrossAligned,
  lastCornersPositioned,
  solvedState,
};

// Cada verificador avalia o estado na orientação normalizada (giro do cubo não muda o resultado).
export const PREDICATES: Record<PredicateId, (s: CubeState) => boolean> = Object.fromEntries(
  (Object.keys(RAW) as PredicateId[]).map((id) => [id, (s: CubeState) => RAW[id](normalizeOrientation(s))]),
) as Record<PredicateId, (s: CubeState) => boolean>;
