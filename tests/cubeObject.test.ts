import { describe, it, expect } from 'vitest';
import { Ray, Raycaster, Vector3 } from 'three';
import { CubeObject, cubieIndexAt, faceFromNormal, pickCell, turnAngle } from '../src/render/cubeObject';
import { applyAlgorithm, applyMove, createSolved } from '../src/cube/state';
import { faceStickers, type Color } from '../src/cube/net';
import { parseAlgorithm } from '../src/cube/notation';
import type { Face, Move, MoveName } from '../src/cube/notation';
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
        obj.beginTurn(m, base);
        obj.setTurnAngle(turnAngle(m));
        obj.endTurn();
        expect(sceneFaces(obj), `${face}${turns}`).toEqual(faceStickers(applyMove(base, m)));
      }
  });

  it('meio da animação: peças fora da camada não se mexem', () => {
    const s = createSolved();
    const obj = new CubeObject(s);
    obj.beginTurn({ face: 'R', turns: 1 }, s);
    obj.setTurnAngle(turnAngle({ face: 'R', turns: 1 }) / 2);
    const left = obj.readStickers().filter((st) => st.pos[0] === -1 && st.normal[0] === -1);
    expect(left).toHaveLength(9);
    obj.endTurn();
  });

  it('turnAngle: 180 em uma volta só e -90 para o anti-horário', () => {
    expect(Math.abs(turnAngle({ face: 'U', turns: 2 }))).toBeCloseTo(Math.PI);
    expect(turnAngle({ face: 'U', turns: 3 })).toBeCloseTo(-turnAngle({ face: 'U', turns: 1 }));
  });

  describe('fatias e giros do cubo inteiro', () => {
    const key = (s: { pos: Vec3; normal: Vec3; color: Color }) => `${s.pos}|${s.normal}|${s.color}`;
    const asSet = (obj: CubeObject) => obj.readStickers().map(key).sort();
    const NAMES: MoveName[] = ['M', 'E', 'S', 'x', 'y', 'z', 'U', 'R', "F"];
    const base = applyAlgorithm(createSolved(), parseAlgorithm("R U F' L2 D B"));

    for (const face of NAMES)
      for (const turns of [1, 2, 3] as const)
        it(`pose final de ${face}${turns} == applyMove`, () => {
          const m: Move = { face, turns };
          const obj = new CubeObject(base);
          obj.beginTurn(m, base);
          obj.setTurnAngle(turnAngle(m));
          obj.endTurn();
          expect(asSet(obj)).toEqual(asSet(new CubeObject(applyMove(base, m))));
        });

    it('meio de M: só a fatia do meio gira; as camadas L e R ficam paradas', () => {
      const s = createSolved();
      const obj = new CubeObject(s);
      obj.beginTurn({ face: 'M', turns: 1 }, s);
      obj.setTurnAngle(turnAngle({ face: 'M', turns: 1 }) / 2);
      const still = obj.readStickers().filter((st) => st.pos[0] !== 0 && st.normal[0] !== 0 && st.pos[0] === st.normal[0]);
      expect(still).toHaveLength(18);
      obj.endTurn();
    });

    it('12 jogadas mistas + inversa voltam ao resolvido', () => {
      const seq: Move[] = [
        { face: 'M', turns: 1 }, { face: 'R', turns: 3 }, { face: 'x', turns: 2 }, { face: 'E', turns: 1 },
        { face: 'U', turns: 1 }, { face: 'z', turns: 3 }, { face: 'S', turns: 2 }, { face: 'y', turns: 1 },
        { face: 'F', turns: 2 }, { face: 'M', turns: 3 }, { face: 'L', turns: 1 }, { face: 'x', turns: 1 },
      ];
      const inv = [...seq].reverse().map((m) => ({ face: m.face, turns: (4 - m.turns) as 1 | 2 | 3 }));
      const solved = asSet(new CubeObject(createSolved()));
      let s = createSolved();
      const obj = new CubeObject(s);
      for (const m of [...seq, ...inv]) {
        obj.beginTurn(m, s);
        obj.setTurnAngle(turnAngle(m));
        obj.endTurn();
        s = applyMove(s, m);
        obj.sync(s);
      }
      expect(asSet(obj)).toEqual(solved);
      // sem sync entre as jogadas, só com endTurn: a pose animada também fecha
      const obj2 = new CubeObject(createSolved());
      s = createSolved();
      for (const m of [...seq, ...inv]) {
        obj2.beginTurn(m, s);
        obj2.setTurnAngle(turnAngle(m));
        obj2.endTurn();
        s = applyMove(s, m);
      }
      expect(asSet(obj2)).toEqual(solved);
    });
  });

  describe('pickCell (caixa fixa, não as peças)', () => {
    const ray = (o: [number, number, number], d: [number, number, number]) =>
      new Ray(new Vector3(...o), new Vector3(...d).normalize());

    it('toque numa peça no meio de um giro (2º U de um U2) ainda dá face e célula', () => {
      const s = createSolved();
      const obj = new CubeObject(s);
      obj.beginTurn({ face: 'U', turns: 1 }, s);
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

describe('cubieIndexAt', () => {
  it('acha a peça por posição nas 26 células e devolve null fora da grade', () => {
    const st = createSolved();
    const seen = new Set<number>();
    for (let x = -1; x <= 1; x++)
      for (let y = -1; y <= 1; y++)
        for (let z = -1; z <= 1; z++) {
          if (x === 0 && y === 0 && z === 0) {
            expect(cubieIndexAt(st, [0, 0, 0])).toBeNull();
            continue;
          }
          const i = cubieIndexAt(st, [x, y, z]);
          expect(i).not.toBeNull();
          expect(st.cubies[i!].pos).toEqual([x, y, z]);
          seen.add(i!);
        }
    expect(seen.size).toBe(26);
    expect(cubieIndexAt(st, [2, 0, 0])).toBeNull();
    expect(cubieIndexAt(st, [0, -2, 1])).toBeNull();
  });
  it('depois de um giro de camada o mesmo índice responde pela nova posição', () => {
    const solved = createSolved();
    const before = cubieIndexAt(solved, [1, 1, 1])!;
    const after = applyMove(solved, { face: 'R', turns: 1 });
    const now = after.cubies[before].pos;
    expect(now).not.toEqual([1, 1, 1]);
    expect(cubieIndexAt(after, now)).toBe(before);
    expect(cubieIndexAt(after, [1, 1, 1])).not.toBe(before);
  });
});

describe('CubeObject: destaque da peça', () => {
  const visible = (o: CubeObject) => o.highlights.filter((h) => h.visible).length;
  it('nasce desligado, com uma sobreposição por peça', () => {
    const o = new CubeObject(createSolved());
    expect(o.highlights).toHaveLength(26);
    expect(visible(o)).toBe(0);
    o.highlights.forEach((h, i) => expect(h.parent).toBe(o.pieces[i]));
  });
  it('setHighlight(i) deixa exatamente uma visível e null nenhuma', () => {
    const o = new CubeObject(createSolved());
    o.setHighlight(5);
    expect(visible(o)).toBe(1);
    expect(o.highlights[5].visible).toBe(true);
    o.setHighlight(9);
    expect(visible(o)).toBe(1);
    expect(o.highlights[9].visible).toBe(true);
    o.setHighlight(null);
    expect(visible(o)).toBe(0);
  });
  it('índice fora da faixa não acende nada', () => {
    const o = new CubeObject(createSolved());
    o.setHighlight(99);
    expect(visible(o)).toBe(0);
  });
  it('beginTurn e sync desligam o destaque', () => {
    const o = new CubeObject(createSolved());
    o.setHighlight(3);
    o.beginTurn({ face: 'R', turns: 1 }, createSolved());
    expect(visible(o)).toBe(0);
    o.setHighlight(3);
    o.sync(createSolved());
    expect(visible(o)).toBe(0);
  });
  it('a sobreposição não mexe nos materiais dos adesivos nem conta como adesivo', () => {
    const o = new CubeObject(createSolved());
    expect(o.stickerMeshes).toHaveLength(54);
    for (const h of o.highlights) expect(o.stickerSet.has(h)).toBe(false);
  });
});
