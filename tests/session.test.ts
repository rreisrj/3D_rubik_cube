import { describe, it, expect } from 'vitest';
import { parseAlgorithm } from '../src/cube/notation';
import { isSolved, statesEqual, createSolved, applyAlgorithm } from '../src/cube/state';
import { Session } from '../src/session';

const alg = (t: string) => parseAlgorithm(t);

describe('Session', () => {
  it('apply increments moveCount and history', () => {
    const s = new Session();
    s.apply(alg('R')[0]);
    s.apply(alg("U'")[0]);
    expect(s.moveCount).toBe(2);
    expect(s.history).toHaveLength(2);
    expect(statesEqual(s.state, applyAlgorithm(createSolved(), alg("R U'")))).toBe(true);
  });

  it('undo restores previous state and decrements count', () => {
    const s = new Session();
    s.apply(alg('R')[0]);
    s.apply(alg('F2')[0]);
    const undone = s.undo();
    expect(undone).toEqual({ face: 'F', turns: 2 });
    expect(s.moveCount).toBe(1);
    expect(s.history).toHaveLength(1);
    expect(statesEqual(s.state, applyAlgorithm(createSolved(), alg('R')))).toBe(true);
    s.undo();
    expect(isSolved(s.state)).toBe(true);
    expect(s.moveCount).toBe(0);
  });

  it('undo on empty returns null', () => {
    const s = new Session();
    expect(s.undo()).toBeNull();
    expect(s.moveCount).toBe(0);
    expect(isSolved(s.state)).toBe(true);
  });

  it('reset returns to solved and zero count', () => {
    const s = new Session();
    s.apply(alg('R')[0]);
    s.reset();
    expect(isSolved(s.state)).toBe(true);
    expect(s.moveCount).toBe(0);
    expect(s.history).toEqual([]);
  });

  it('scramble(20) leaves state not solved and moveCount 0', () => {
    const s = new Session();
    s.apply(alg('R')[0]);
    const moves = s.scramble(20);
    expect(moves).toHaveLength(20);
    expect(isSolved(s.state)).toBe(false);
    expect(s.moveCount).toBe(0);
    expect(s.history).toEqual([]);
  });

  it('scramble defaults to 20 moves', () => {
    expect(new Session().scramble()).toHaveLength(20);
  });
});
