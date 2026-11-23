import { describe, it, expect } from 'vitest';
import { Ray, Raycaster, Vector3 } from 'three';
import { CubeObject, faceFromNormal, pickCell, turnAngle } from '../src/render/cubeObject';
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

  describe('pickCell (caixa fixa, não as peças)', () => {
    const ray = (o: [number, number, number], d: [number, number, number]) =>
      new Ray(new Vector3(...o), new Vector3(...d).normalize());

    it('toque numa peça no meio de um giro (2º U de um U2) ainda dá face e célula', () => {
      const s = createSolved();
      const obj = new CubeObject(s);
      obj.beginTurn('U', s);
      obj.setTurnAngle(Math.PI / 4); // camada de cima a meio caminho
      obj.root.updateMatrixWorld(true);
      const r = ray([0.2, 1, 10], [0, 0, -1]);
      // a peça sob o raio está girando: o pick antigo (contra as peças) devolvia null aqui
      const hit = new Raycaster(r.origin, r.direction).intersectObjects(obj.pieces, true)[0];
      expect(hit).toBeDefined();
      expect(obj.isMoving(hit.object.parent!)).toBe(true);
      expect(pickCell(r)).toEqual({ face: 'F', pos: [0, 1, 1], worldNormal: [0, 0, 1] });
      obj.endTurn();
    });

    it('face e célula pela normal e pelo ponto de entrada; fundo -> null', () => {
      expect(pickCell(ray([10, 1.2, -1.3], [-1, 0, 0]))).toEqual({ face: 'R', pos: [1, 1, -1], worldNormal: [1, 0, 0] });
      expect(pickCell(ray([0.4, 10, -0.6], [0, -1, 0]))).toEqual({ face: 'U', pos: [0, 1, -1], worldNormal: [0, 1, 0] });
      expect(pickCell(ray([-1.4, -0.2, -10], [0, 0, 1]))).toEqual({ face: 'B', pos: [-1, 0, -1], worldNormal: [0, 0, -1] });
      expect(pickCell(ray([5, 5, 10], [0, 0, -1]))).toBeNull();
      // raio oblíquo vindo da câmera inicial: entra pela face da frente
      const cam = new Vector3(4.6, 3.8, 5.6);
      const target = new Vector3(-0.8, -0.8, 1.5);
      const hit = pickCell(new Ray(cam, target.clone().sub(cam).normalize()));
      expect(hit).toEqual({ face: 'F', pos: [-1, -1, 1], worldNormal: [0, 0, 1] });
    });
  });
});
