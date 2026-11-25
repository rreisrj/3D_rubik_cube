import type { Face, Move, MoveName } from './notation';

export type Vec3 = [number, number, number];
export interface Cubie {
  home: Vec3;
  pos: Vec3;
  rot: number[][]; // matriz 3x3 inteira
}
export interface CubeState {
  cubies: Cubie[]; // 26 peças, sem o núcleo
}

// Convenção: R=+x, U=+y, F=+z; giro horário visto de fora da face.
// sign = sentido do ângulo (±90°) em torno do eixo positivo.
type Layer = { axis: 0 | 1 | 2; indices: (-1 | 0 | 1)[]; sign: 1 | -1 };
const ALL: (-1 | 0 | 1)[] = [-1, 0, 1];
const LAYERS: Record<MoveName, Layer> = {
  R: { axis: 0, indices: [1], sign: -1 },
  L: { axis: 0, indices: [-1], sign: 1 },
  U: { axis: 1, indices: [1], sign: -1 },
  D: { axis: 1, indices: [-1], sign: 1 },
  F: { axis: 2, indices: [1], sign: -1 },
  B: { axis: 2, indices: [-1], sign: 1 },
  // fatias centrais: M gira como L, E como D, S como F
  M: { axis: 0, indices: [0], sign: 1 },
  E: { axis: 1, indices: [0], sign: 1 },
  S: { axis: 2, indices: [0], sign: -1 },
  // giros do cubo inteiro: x como R, y como U, z como F
  x: { axis: 0, indices: ALL, sign: -1 },
  y: { axis: 1, indices: ALL, sign: -1 },
  z: { axis: 2, indices: ALL, sign: -1 },
};

export function layerOf(name: MoveName): Layer {
  const l = LAYERS[name];
  return { ...l, indices: [...l.indices] };
}

const identity = (): number[][] => [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
];

// +0 em vez de -0
const norm = (n: number): number => n + 0;

function rotationMatrix(axis: 0 | 1 | 2, sign: 1 | -1): number[][] {
  const a = (axis + 1) % 3;
  const b = (axis + 2) % 3;
  const m = identity();
  // rotação de sign*90° no plano (a, b): a' = -sign*b ; b' = sign*a
  m[a][a] = 0;
  m[b][b] = 0;
  m[a][b] = -sign;
  m[b][a] = sign;
  return m;
}

function mulVec(m: number[][], v: Vec3): Vec3 {
  return [0, 1, 2].map((i) => norm(m[i][0] * v[0] + m[i][1] * v[1] + m[i][2] * v[2])) as Vec3;
}

function mulMat(m: number[][], r: number[][]): number[][] {
  return [0, 1, 2].map((i) =>
    [0, 1, 2].map((j) => norm(m[i][0] * r[0][j] + m[i][1] * r[1][j] + m[i][2] * r[2][j])),
  );
}

export function createSolved(): CubeState {
  const cubies: Cubie[] = [];
  for (const x of [-1, 0, 1])
    for (const y of [-1, 0, 1])
      for (const z of [-1, 0, 1]) {
        if (x === 0 && y === 0 && z === 0) continue;
        cubies.push({ home: [x, y, z], pos: [x, y, z], rot: identity() });
      }
  return { cubies };
}

function quarter(s: CubeState, face: MoveName): CubeState {
  const { axis, indices, sign } = LAYERS[face];
  const m = rotationMatrix(axis, sign);
  return {
    cubies: s.cubies.map((c) =>
      (indices as number[]).includes(c.pos[axis])
        ? { home: c.home, pos: mulVec(m, c.pos), rot: mulMat(m, c.rot) }
        : { home: c.home, pos: [...c.pos] as Vec3, rot: c.rot.map((r) => [...r]) },
    ),
  };
}

export function applyMove(s: CubeState, m: Move): CubeState {
  let out = s;
  for (let i = 0; i < m.turns; i++) out = quarter(out, m.face);
  return out;
}

export function applyAlgorithm(s: CubeState, moves: Move[]): CubeState {
  return moves.reduce(applyMove, s);
}

const sameVec = (a: number[], b: number[]) => a.every((v, i) => v === b[i]);

export function statesEqual(a: CubeState, b: CubeState): boolean {
  if (a.cubies.length !== b.cubies.length) return false;
  return a.cubies.every((c, i) => {
    const d = b.cubies[i];
    return sameVec(c.pos, d.pos) && c.rot.every((row, r) => sameVec(row, d.rot[r]));
  });
}

const isCentre = (c: Cubie): boolean => c.home.filter((v) => v !== 0).length === 1;

// As 24 rotações do cubo inteiro, geradas por composição de giros de 90° em x e y.
function allRotations(): number[][][] {
  const gens = [rotationMatrix(0, -1), rotationMatrix(1, -1)];
  const key = (m: number[][]) => m.flat().join(',');
  const seen = new Map<string, number[][]>([[key(identity()), identity()]]);
  const queue = [identity()];
  while (queue.length) {
    const cur = queue.pop()!;
    for (const g of gens) {
      const next = mulMat(g, cur);
      if (!seen.has(key(next))) {
        seen.set(key(next), next);
        queue.push(next);
      }
    }
  }
  return [...seen.values()];
}
const ROTATIONS = allRotations();

/**
 * Orientação normalizada: acha a única rotação do cubo inteiro que leva cada centro de volta
 * à posição de origem e a aplica a pos e rot de todas as peças. Se nenhuma serve (centros
 * trocados por fatias), devolve o próprio estado.
 */
export function normalizeOrientation(s: CubeState): CubeState {
  const centres = s.cubies.filter(isCentre);
  const m = ROTATIONS.find((r) => centres.every((c) => sameVec(mulVec(r, c.pos), c.home)));
  if (!m) return s;
  return {
    cubies: s.cubies.map((c) => ({ home: c.home, pos: mulVec(m, c.pos), rot: mulMat(m, c.rot) })),
  };
}

// Resolvido na orientação normalizada; o giro de um centro sobre o próprio eixo é ignorado.
export function isSolved(s: CubeState): boolean {
  return normalizeOrientation(s).cubies.every(
    (c) =>
      sameVec(c.pos, c.home) &&
      (isCentre(c) || c.rot.every((row, r) => sameVec(row, identity()[r]))),
  );
}

const SCRAMBLE_FACES: Face[] = ['U', 'D', 'L', 'R', 'F', 'B'];

// Sequência aleatória sem duas jogadas seguidas na mesma face.
export function scramble(length: number, rng: () => number = Math.random): Move[] {
  const out: Move[] = [];
  for (let i = 0; i < length; i++) {
    const prev = out.length ? out[out.length - 1].face : null;
    const pool = SCRAMBLE_FACES.filter((f) => f !== prev);
    const face = pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))];
    const turns = (1 + Math.min(2, Math.floor(rng() * 3))) as 1 | 2 | 3;
    out.push({ face, turns });
  }
  return out;
}
