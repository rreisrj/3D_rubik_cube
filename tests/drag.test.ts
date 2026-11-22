import { describe, it, expect } from 'vitest';
import type { Face, Move } from '../src/cube/notation';
import { applyMove, createSolved, type Vec3 } from '../src/cube/state';
import { moveFromDrag, DRAG_MIN_WORLD } from '../src/render/drag';

const NORMAL: Record<Face, Vec3> = {
  U: [0, 1, 0],
  D: [0, -1, 0],
  R: [1, 0, 0],
  L: [-1, 0, 0],
  F: [0, 0, 1],
  B: [0, 0, -1],
};
const fmt = (m: Move | null) => (m ? m.face + (m.turns === 3 ? "'" : m.turns === 2 ? '2' : '') : null);
const big = 1; // arrasto bem acima do limiar

describe('moveFromDrag: casos de cubo real (escritos à mão)', () => {
  it('face F, linha de cima arrastada para a direita -> U\'', () => {
    expect(fmt(moveFromDrag('F', [0, 1, 1], [big, 0, 0]))).toBe("U'");
    expect(fmt(moveFromDrag('F', [-1, 1, 1], [big, 0, 0]))).toBe("U'");
  });
  it('face F, linha de cima arrastada para a esquerda -> U', () => {
    expect(fmt(moveFromDrag('F', [0, 1, 1], [-big, 0, 0]))).toBe('U');
  });
  it('face F, linha de baixo para a direita -> D; para a esquerda -> D\'', () => {
    expect(fmt(moveFromDrag('F', [0, -1, 1], [big, 0, 0]))).toBe('D');
    expect(fmt(moveFromDrag('F', [0, -1, 1], [-big, 0, 0]))).toBe("D'");
  });
  it('face F, coluna da direita para cima -> R; para baixo -> R\'', () => {
    expect(fmt(moveFromDrag('F', [1, 0, 1], [0, big, 0]))).toBe('R');
    expect(fmt(moveFromDrag('F', [1, 0, 1], [0, -big, 0]))).toBe("R'");
  });
  it('face F, coluna da esquerda para cima -> L\'; para baixo -> L', () => {
    expect(fmt(moveFromDrag('F', [-1, 0, 1], [0, big, 0]))).toBe("L'");
    expect(fmt(moveFromDrag('F', [-1, 0, 1], [0, -big, 0]))).toBe('L');
  });
  it('face U, fileira da frente para a direita -> F', () => {
    expect(fmt(moveFromDrag('U', [0, 1, 1], [big, 0, 0]))).toBe('F');
  });
  it('face R, coluna da frente (z=1) para cima -> F\'', () => {
    expect(fmt(moveFromDrag('R', [1, 0, 1], [0, big, 0]))).toBe("F'");
  });
  it('face R, linha de cima arrastada para frente (+z) -> U', () => {
    // U horário leva R -> F
    expect(fmt(moveFromDrag('R', [1, 1, 0], [0, 0, big]))).toBe('U');
  });
  it('face B, linha de cima arrastada para +x -> U (B -> R)', () => {
    expect(fmt(moveFromDrag('B', [0, 1, -1], [big, 0, 0]))).toBe('U');
  });
  it('face D, fileira da frente para a direita -> F\'', () => {
    expect(fmt(moveFromDrag('D', [0, -1, 1], [big, 0, 0]))).toBe("F'");
  });
  it('face L, coluna da frente para cima -> F', () => {
    expect(fmt(moveFromDrag('L', [-1, 0, 1], [0, big, 0]))).toBe('F');
  });
});

describe('moveFromDrag: todas as faces e direções (oráculo = applyMove)', () => {
  const tangents = (n: Vec3): Vec3[] => {
    const axes: Vec3[] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    return axes.filter((a) => a.some((v, i) => v !== 0 && n[i] === 0));
  };
  for (const face of Object.keys(NORMAL) as Face[]) {
    const n = NORMAL[face];
    const [t1, t2] = tangents(n);
    it(`face ${face}: a peça tocada anda no sentido do arrasto`, () => {
      for (const s1 of [-1, 1])
        for (const s2 of [-1, 1]) {
          const pos: Vec3 = [0, 1, 2].map((i) => n[i] + s1 * t1[i] + s2 * t2[i]) as Vec3;
          for (const t of [t1, t2])
            for (const sd of [-1, 1]) {
              const d: Vec3 = t.map((v) => v * sd * big) as Vec3;
              const mv = moveFromDrag(face, pos, d);
              expect(mv, `${face} ${pos} ${d}`).not.toBeNull();
              expect(mv!.turns === 1 || mv!.turns === 3).toBe(true);
              const after = applyMove(createSolved(), mv!).cubies.find(
                (c) => c.home.join() === pos.join(),
              )!;
              // posição do adesivo (centro da peça + meia normal girada pela peça)
              const stick = [0, 1, 2].map(
                (i) => after.pos[i] + 0.5 * (after.rot[i][0] * n[0] + after.rot[i][1] * n[1] + after.rot[i][2] * n[2]),
              );
              const disp = [0, 1, 2].map((i) => stick[i] - (pos[i] + 0.5 * n[i]));
              const along = disp[0] * d[0] + disp[1] * d[1] + disp[2] * d[2];
              expect(along, `${face} ${pos} ${d} -> ${fmt(mv)}`).toBeGreaterThan(0);
              // a camada girada contém a peça tocada e é perpendicular ao arrasto
              const lay = mv!.face;
              expect(NORMAL[lay].map((v, i) => v * pos[i]).reduce((a, b) => a + b)).toBe(1);
            }
        }
    });
  }
});

describe('moveFromDrag: limiar, ambiguidade e eixo dominante', () => {
  it('arrasto curto -> null', () => {
    expect(moveFromDrag('F', [0, 1, 1], [DRAG_MIN_WORLD / 2, 0, 0])).toBeNull();
    expect(moveFromDrag('F', [0, 1, 1], [0, 0, 0])).toBeNull();
  });
  it('só conta o componente no plano da face (profundidade ignorada)', () => {
    expect(moveFromDrag('F', [0, 1, 1], [0, 0, 5])).toBeNull();
  });
  it('centro da face -> null (camada do meio, sem fatias na v1)', () => {
    for (const d of [[big, 0, 0], [-big, 0, 0], [0, big, 0], [0, -big, 0]] as Vec3[])
      expect(moveFromDrag('F', [0, 0, 1], d)).toBeNull();
  });
  it('aresta: arrastar ao longo da camada do meio -> null', () => {
    // aresta F-U (0,1,1) arrastada para cima: camada x=0 -> fatia M
    expect(moveFromDrag('F', [0, 1, 1], [0, big, 0])).toBeNull();
    // aresta F-R (1,0,1) arrastada para a direita: camada y=0 -> fatia E
    expect(moveFromDrag('F', [1, 0, 1], [big, 0, 0])).toBeNull();
  });
  it('arrasto diagonal escolhe o eixo dominante', () => {
    expect(fmt(moveFromDrag('F', [1, 1, 1], [0.9, 0.3, 0]))).toBe("U'");
    expect(fmt(moveFromDrag('F', [1, 1, 1], [0.3, 0.9, 0]))).toBe('R');
    expect(fmt(moveFromDrag('F', [1, 1, 1], [-0.9, -0.3, 0]))).toBe('U');
    expect(fmt(moveFromDrag('F', [1, 1, 1], [-0.3, -0.9, 0]))).toBe("R'");
  });
});
