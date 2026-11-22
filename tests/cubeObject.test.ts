import { describe, it, expect } from 'vitest';
import { CubeObject, faceFromNormal, turnAngle } from '../src/render/cubeObject';
import { applyAlgorithm, applyMove, createSolved } from '../src/cube/state';
import { faceStickers, type Color } from '../src/cube/net';
import { parseAlgorithm } from '../src/cube/notation';
import type { Face } from '../src/cube/notation';
import type { Vec3 } from '../src/cube/state';

// Índice do adesivo na face (mesmo layout documentado em net.ts, reimplementado aqui de propósito).
function idx(face: Face, [x, y, z]: Vec3): number {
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

function sceneFaces(obj: CubeObject): Record<Face, Color[]> {
  const out = {} as Record<Face, Color[]>;
  for (const f of ['U', 'D', 'L', 'R', 'F', 'B'] as Face[]) out[f] = Array<Color>(9).fill('W');
  const seen = new Set<string>();
  for (const s of obj.readStickers()) {
    const f = faceFromNormal(s.normal)!;
    out[f][idx(f, s.pos)] = s.color;
    seen.add(f + idx(f, s.pos));
  }
  expect(seen.size).toBe(54); // 54 adesivos, nenhum sobreposto
  return out;
}

const ALGS = ["R U R' U'", "F2 L' B D2 U R2 F' B' L", "R U R' U' R' F R2 U' R' U' R U R' F'"];

describe('CubeObject', () => {
  it('estado resolvido: cores nos lugares certos (U amarelo, F verde, R vermelho)', () => {
    const obj = new CubeObject(createSolved());
    const f = sceneFaces(obj);
    expect(f.U.every((c) => c === 'Y')).toBe(true);
    expect(f.F.every((c) => c === 'G')).toBe(true);
    expect(f.R.every((c) => c === 'R')).toBe(true);
  });

  it.each(ALGS)('cena sincronizada com o estado bate com faceStickers (%s)', (alg) => {
    const s = applyAlgorithm(createSolved(), parseAlgorithm(alg));
    const obj = new CubeObject(createSolved());
    obj.sync(s);
    expect(sceneFaces(obj)).toEqual(faceStickers(s));
  });

  it('pose final da animação (ângulo exato) == pose do estado após applyMove, para todas as jogadas', () => {
    const base = applyAlgorithm(createSolved(), parseAlgorithm("R U F' L2 D B"));
    for (const face of ['U', 'D', 'L', 'R', 'F', 'B'] as Face[])
      for (const turns of [1, 2, 3] as const) {
        const m = { face, turns };
        const obj = new CubeObject(base);
        obj.beginTurn(face, base);
        obj.setTurnAngle(turnAngle(m));
        obj.endTurn();
        expect(sceneFaces(obj), `${face}${turns}`).toEqual(faceStickers(applyMove(base, m)));
      }
  });

  it('meio da animação: peças fora da camada não se mexem', () => {
    const s = createSolved();
    const obj = new CubeObject(s);
    obj.beginTurn('R', s);
    obj.setTurnAngle(turnAngle({ face: 'R', turns: 1 }) / 2);
    const left = obj.readStickers().filter((st) => st.pos[0] === -1 && st.normal[0] === -1);
    expect(left).toHaveLength(9);
    obj.endTurn();
  });

  it('turnAngle: 180 em uma volta só e -90 para o anti-horário', () => {
    expect(Math.abs(turnAngle({ face: 'U', turns: 2 }))).toBeCloseTo(Math.PI);
    expect(turnAngle({ face: 'U', turns: 3 })).toBeCloseTo(-turnAngle({ face: 'U', turns: 1 }));
  });
});
