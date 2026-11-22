import { describe, it, expect } from 'vitest';
import { parseAlgorithm } from '../src/cube/notation';
import { createSolved, applyAlgorithm } from '../src/cube/state';
import { faceStickers } from '../src/cube/net';
import { netGrid, NET_COLS, NET_ROWS } from '../src/render/netView';

describe('netGrid', () => {
  it('is a 9x12 cross with empty corners', () => {
    const g = netGrid(createSolved());
    expect(NET_ROWS).toBe(9);
    expect(NET_COLS).toBe(12);
    expect(g).toHaveLength(9);
    for (const row of g) expect(row).toHaveLength(12);
    // cantos vazios
    expect(g[0][0]).toBeNull();
    expect(g[0][6]).toBeNull();
    expect(g[8][11]).toBeNull();
    expect(g.flat().filter((c) => c !== null)).toHaveLength(54);
  });

  it('solved: U yellow above F green; L orange, R red, B blue; D white below', () => {
    const g = netGrid(createSolved());
    expect(g[1][4]).toBe('Y');
    expect(g[4][4]).toBe('G');
    expect(g[4][1]).toBe('O');
    expect(g[4][7]).toBe('R');
    expect(g[4][10]).toBe('B');
    expect(g[7][4]).toBe('W');
  });

  it('places faceStickers at the right grid cells', () => {
    const s = applyAlgorithm(createSolved(), parseAlgorithm("R U F' L2 D B"));
    const st = faceStickers(s);
    const g = netGrid(s);
    const at: Record<string, [number, number]> = { U: [0, 3], L: [3, 0], F: [3, 3], R: [3, 6], B: [3, 9], D: [6, 3] };
    for (const f of Object.keys(at) as (keyof typeof at)[]) {
      for (let i = 0; i < 9; i++) {
        expect(g[at[f][0] + Math.floor(i / 3)][at[f][1] + (i % 3)]).toBe(st[f as 'U'][i]);
      }
    }
  });
});
