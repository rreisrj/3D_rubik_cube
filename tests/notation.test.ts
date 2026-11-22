import { describe, it, expect } from 'vitest';
import { parseAlgorithm, formatAlgorithm, invertAlgorithm } from '../src/cube/notation';

describe('notation', () => {
  it("parse R U R' U'", () => {
    const m = parseAlgorithm("R U R' U'");
    expect(m).toHaveLength(4);
    expect(m.map((x) => x.turns)).toEqual([1, 1, 3, 3]);
  });
  it('parse F2', () => {
    expect(parseAlgorithm('F2')).toEqual([{ face: 'F', turns: 2 }]);
  });
  it("rejeita U2'", () => {
    expect(() => parseAlgorithm("R U2'")).toThrow();
  });
  it('round trip', () => {
    const s = "R U R' U' F2";
    expect(formatAlgorithm(parseAlgorithm(s))).toBe(s);
  });
  it('invert', () => {
    expect(formatAlgorithm(invertAlgorithm(parseAlgorithm("R U2 F'")))).toBe("F U2 R'");
  });
  it('rejeita face desconhecida, minúscula e R3', () => {
    expect(() => parseAlgorithm('X')).toThrow();
    expect(() => parseAlgorithm('r')).toThrow();
    expect(() => parseAlgorithm('R3')).toThrow();
  });
  it('string vazia dá lista vazia', () => {
    expect(parseAlgorithm('')).toEqual([]);
  });
});
