import type { Face } from './notation';
import type { CubeState, Vec3 } from './state';

export type Color = 'W' | 'Y' | 'G' | 'B' | 'R' | 'O';

export const FACE_COLOR: Record<Face, Color> = { U: 'Y', D: 'W', F: 'G', R: 'R', B: 'B', L: 'O' };

// Layout: 9 adesivos por face, linha a linha vista de fora, topo-esquerda primeiro.
// U: visto de cima, F embaixo (linha 0 = z=-1). D: visto de baixo, F em cima (linha 0 = z=+1).
// Laterais: U em cima. Índice = linha*3 + coluna, com (x,y,z) = pos da peça:
//   U row=z+1 col=x+1 | D row=1-z col=x+1 | F row=1-y col=x+1
//   B row=1-y col=1-x | R row=1-y col=1-z | L row=1-y col=z+1
function faceOfNormal(n: Vec3): Face {
  if (n[0] === 1) return 'R';
  if (n[0] === -1) return 'L';
  if (n[1] === 1) return 'U';
  if (n[1] === -1) return 'D';
  return n[2] === 1 ? 'F' : 'B';
}

function homeFace(axis: number, sign: number): Face {
  const pos = ['R', 'U', 'F'] as const;
  const neg = ['L', 'D', 'B'] as const;
  return sign > 0 ? pos[axis] : neg[axis];
}

function index(face: Face, [x, y, z]: Vec3): number {
  const [r, c] = {
    U: [z + 1, x + 1],
    D: [1 - z, x + 1],
    F: [1 - y, x + 1],
    B: [1 - y, 1 - x],
    R: [1 - y, 1 - z],
    L: [1 - y, z + 1],
  }[face];
  return r * 3 + c;
}

export function faceStickers(s: CubeState): Record<Face, Color[]> {
  const out = {} as Record<Face, Color[]>;
  for (const f of Object.keys(FACE_COLOR) as Face[]) out[f] = Array<Color>(9).fill('W');
  for (const c of s.cubies) {
    for (let axis = 0; axis < 3; axis++) {
      if (c.home[axis] === 0) continue;
      const n = [0, 1, 2].map((i) => c.rot[i][axis] * c.home[axis]) as Vec3;
      const face = faceOfNormal(n);
      out[face][index(face, c.pos)] = FACE_COLOR[homeFace(axis, c.home[axis])];
    }
  }
  return out;
}
