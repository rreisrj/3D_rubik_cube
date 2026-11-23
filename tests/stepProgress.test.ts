import { describe, it, expect } from 'vitest';
import { StepProgress, STEPS_KEY, verifyStep } from '../src/ui/stepProgress';
import { Controller } from '../src/controller';
import { createSolved } from '../src/cube/state';
import { parseAlgorithm } from '../src/cube/notation';
import { FACIL } from '../src/methods/facil';
import type { Storage } from '../src/practice/decorar';

class Mem implements Storage {
  m = new Map<string, string>();
  getItem(k: string) {
    return this.m.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.m.set(k, v);
  }
}

describe('StepProgress (marca manual de "feito")', () => {
  it('nothing is done by default; the next step is the first', () => {
    const p = new StepProgress(new Mem());
    expect(p.isDone('facil', 'cruz-branca')).toBe(false);
    expect(p.nextStep(FACIL)).toBe('cruz-branca');
  });

  it('marks and unmarks per method/step; next step is the first not done', () => {
    const p = new StepProgress(new Mem());
    p.setDone('facil', 'cruz-branca', true);
    p.setDone('facil', 'segunda-camada', true);
    expect(p.isDone('facil', 'cruz-branca')).toBe(true);
    expect(p.isDone('medio', 'cruz-branca')).toBe(false);
    expect(p.nextStep(FACIL)).toBe('cantos-brancos');
    p.setDone('facil', 'cruz-branca', false);
    expect(p.nextStep(FACIL)).toBe('cruz-branca');
  });

  it('all done → no next step', () => {
    const p = new StepProgress(new Mem());
    for (const s of FACIL.passos) p.setDone('facil', s.id, true);
    expect(p.nextStep(FACIL)).toBeNull();
  });

  it('persists under a versioned key and reloads', () => {
    const mem = new Mem();
    new StepProgress(mem).setDone('facil', 'cruz-branca', true);
    expect(JSON.parse(mem.getItem(STEPS_KEY)!)).toEqual({ version: 1, done: ['facil/cruz-branca'] });
    expect(new StepProgress(mem).isDone('facil', 'cruz-branca')).toBe(true);
  });

  it('tolerates broken storage: bad JSON, wrong version, throwing get/set', () => {
    const bad = new Mem();
    bad.setItem(STEPS_KEY, '{nope');
    expect(new StepProgress(bad).isDone('facil', 'x')).toBe(false);
    const old = new Mem();
    old.setItem(STEPS_KEY, JSON.stringify({ version: 0, done: ['facil/x'] }));
    expect(new StepProgress(old).isDone('facil', 'x')).toBe(false);
    const junk = new Mem();
    junk.setItem(STEPS_KEY, JSON.stringify({ version: 1, done: ['facil/x', 3, null] }));
    expect(new StepProgress(junk).isDone('facil', 'x')).toBe(true);
    const throwing: Storage = {
      getItem: () => {
        throw new Error('privado');
      },
      setItem: () => {
        throw new Error('cota');
      },
    };
    const p = new StepProgress(throwing);
    p.setDone('facil', 'x', true); // não lança; fica em memória
    expect(p.isDone('facil', 'x')).toBe(true);
  });
});

describe('verifyStep ("Verificar passo")', () => {
  const fakeView = { enqueue() {}, setState() {}, setSpeed() {} };

  it('checks the learner\'s own cube, not the lesson cube, and says so during a lesson', () => {
    const c = new Controller(fakeView, () => 0);
    c.loadScrambled(parseAlgorithm('R'));
    expect(verifyStep(c, 'solvedState')).toEqual({ ok: false, text: 'Ainda não' });
    c.enterLesson(createSolved()); // o cubo da aula está resolvido; o do usuário não
    expect(verifyStep(c, 'solvedState')).toEqual({ ok: false, text: 'Ainda não (no seu cubo)' });
    c.exitLesson();
    c.reset();
    c.enterLesson(createSolved());
    expect(verifyStep(c, 'solvedState')).toEqual({ ok: true, text: 'Sim, este passo está pronto (no seu cubo)' });
    c.exitLesson();
    expect(verifyStep(c, 'solvedState').text).toBe('Sim, este passo está pronto');
  });
});
