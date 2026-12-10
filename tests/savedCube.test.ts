import { describe, it, expect } from 'vitest';
import { parseAlgorithm } from '../src/cube/notation';
import { applyAlgorithm, createSolved, statesEqual } from '../src/cube/state';
import { SavedCube, SAVE_KEY } from '../src/savedCube';

const mem = (init: Record<string, string> = {}) => {
  const data = new Map(Object.entries(init));
  return { data, getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
};
const state = applyAlgorithm(createSolved(), parseAlgorithm("R U F2 L' D B M x"));

describe('SavedCube', () => {
  it('começa vazio', () => {
    expect(new SavedCube(mem()).get()).toBeNull();
  });
  it('guarda uma posição em rubik-simulador:cubo:v1 como {v:1, state, moveCount} e a relê', () => {
    const storage = mem();
    new SavedCube(storage).save(state, 7);
    expect(SAVE_KEY).toBe('rubik-simulador:cubo:v1');
    expect(JSON.parse(storage.data.get(SAVE_KEY)!)).toEqual({ v: 1, state, moveCount: 7 });
    const got = new SavedCube(storage).get()!;
    expect(statesEqual(got.state, state)).toBe(true);
    expect(got.moveCount).toBe(7);
  });
  it('salvar de novo sobrescreve', () => {
    const storage = mem();
    const s = new SavedCube(storage);
    s.save(state, 7);
    s.save(createSolved(), 0);
    expect(statesEqual(new SavedCube(storage).get()!.state, createSolved())).toBe(true);
    expect(s.get()!.moveCount).toBe(0);
  });
  it('sem storage, ou com storage que lança, vale em memória na sessão', () => {
    const throwing = {
      getItem: (): string => {
        throw new Error('bloqueado');
      },
      setItem: () => {
        throw new Error('cheio');
      },
    };
    for (const storage of [undefined, throwing]) {
      const s = new SavedCube(storage ?? null);
      expect(s.get()).toBeNull();
      s.save(state, 3);
      expect(s.get()!.moveCount).toBe(3);
    }
  });
  it('ignora dados inválidos', () => {
    const good = () => JSON.parse(JSON.stringify({ v: 1, state, moveCount: 2 }));
    const bad: [string, (d: ReturnType<typeof good>) => unknown][] = [
      ['versão', (d) => ({ ...d, v: 2 })],
      ['contador negativo', (d) => ({ ...d, moveCount: -1 })],
      ['contador fracionário', (d) => ({ ...d, moveCount: 1.5 })],
      ['sem state', (d) => ({ v: d.v, moveCount: 1 })],
      ['25 peças', (d) => (d.state.cubies.pop(), d)],
      ['peça nula', (d) => ((d.state.cubies[3] = null), d)],
      ['pos fora da faixa', (d) => ((d.state.cubies[0].pos = [2, 0, 0]), d)],
      ['pos não inteira', (d) => ((d.state.cubies[0].pos = [0.5, 0, 1]), d)],
      ['pos curta', (d) => ((d.state.cubies[0].pos = [1, 1]), d)],
      ['posição repetida', (d) => ((d.state.cubies[1] = { ...d.state.cubies[1], pos: d.state.cubies[0].pos }), d)],
      ['home fora de ordem', (d) => (d.state.cubies.reverse(), d)],
      ['rot não é matriz', (d) => ((d.state.cubies[0].rot = [1, 0, 0]), d)],
      ['rot com zeros', (d) => ((d.state.cubies[0].rot = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]), d)],
      ['rot espelhada', (d) => ((d.state.cubies[0].rot = d.state.cubies[0].rot.map((r: number[]) => r.map((v) => -v))), d)],
      ['rot não bate com pos', (d) => {
        const c = d.state.cubies;
        [c[0].pos, c[2].pos] = [c[2].pos, c[0].pos];
        return d;
      }],
    ];
    for (const [name, f] of bad) {
      expect(new SavedCube(mem({ [SAVE_KEY]: JSON.stringify(f(good())) })).get(), name).toBeNull();
    }
    for (const raw of ['{', 'null', '"x"', '[]']) expect(new SavedCube(mem({ [SAVE_KEY]: raw })).get(), raw).toBeNull();
    expect(new SavedCube(mem({ [SAVE_KEY]: JSON.stringify(good()) })).get()).not.toBeNull();
  });
});
