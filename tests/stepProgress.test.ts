import { describe, it, expect } from 'vitest';
import { StepProgress, STEPS_KEY, verifyStep } from '../src/ui/stepProgress';
import { Controller } from '../src/controller';
import { createSolved } from '../src/cube/state';
import { parseAlgorithm } from '../src/cube/notation';
import { FACIL } from '../src/methods/facil';
import type { Storage } from '../src/practice/decorar';
import { initLang, setLang } from '../src/i18n';

class Mem implements Storage {
  m = new Map<string, string>();
  getItem(k: string) {
    return this.m.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.m.set(k, v);
  }
}

describe('StepProgress sem storage utilizável', () => {
  it('uma instância compartilhada entre duas montagens guarda as marcas em memória (troca de idioma)', () => {
    const broken: Storage = {
      getItem() {
        throw new Error('storage indisponível');
      },
      setItem() {
        throw new Error('storage indisponível');
      },
    };
    const shared = new StepProgress(broken);
    shared.setDone('facil', 'cruz-branca', true); // primeira montagem
    expect(shared.isDone('facil', 'cruz-branca')).toBe(true); // segunda montagem, mesma instância
    expect(new StepProgress(broken).isDone('facil', 'cruz-branca')).toBe(false); // uma instância nova perderia a marca
  });
});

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

  it('o texto vem do idioma ativo no momento da chamada (en)', () => {
    initLang({ storage: null, nav: { language: 'pt-BR' } });
    const c = new Controller(fakeView, () => 0);
    c.loadScrambled(parseAlgorithm('R'));
    setLang('en');
    try {
      expect(verifyStep(c, 'solvedState')).toEqual({ ok: false, text: 'Not yet' });
      c.enterLesson(createSolved());
      expect(verifyStep(c, 'solvedState')).toEqual({ ok: false, text: 'Not yet (on your cube)' });
      c.exitLesson();
      c.reset();
      expect(verifyStep(c, 'solvedState').text).toBe('Yes, this step is done');
      c.enterLesson(createSolved());
      expect(verifyStep(c, 'solvedState').text).toBe('Yes, this step is done (on your cube)');
      c.exitLesson();
    } finally {
      initLang({ storage: null, nav: { language: 'pt-BR' } });
    }
  });

  it('o cubo do usuário resolvido mas girado (x, y via jogadas) conta como pronto; com M não', () => {
    for (const rot of ['x', 'y', "x y'", 'z2']) {
      const c = new Controller(fakeView, () => 0);
      for (const m of parseAlgorithm(rot)) c.userMove(m);
      for (const s of FACIL.passos) expect(verifyStep(c, s.verificador).ok, `${rot} ${s.id}`).toBe(true);
    }
    const c = new Controller(fakeView, () => 0);
    c.userMove(parseAlgorithm('M')[0]);
    expect(verifyStep(c, 'solvedState').ok).toBe(false);
    expect(verifyStep(c, 'firstCrossSolved').ok).toBe(false);
  });
});

describe('Controller: resolver num referencial girado', () => {
  it('embaralhado, gira com x e resolve com as jogadas no referencial novo: resolvido, timer para, solved uma vez', () => {
    let t = 0;
    const c = new Controller({ enqueue() {}, setState() {}, setSpeed() {} }, () => t);
    const events: string[] = [];
    c.onEvent = (e) => events.push(e);
    c.loadScrambled(parseAlgorithm("R U F'"));
    t = 100;
    c.userMove(parseAlgorithm('x')[0]); // girar o cubo inteiro não inicia o cronômetro
    expect(c.timerRunning).toBe(false);
    // depois de x, a face de frente original está em cima: F vira U, U vira B, R continua R
    const [u, b, r] = parseAlgorithm("U B' R'");
    t = 200;
    c.userMove(u); // 1ª jogada de face: inicia o cronômetro
    t = 400;
    c.userMove(b);
    c.userMove(r);
    expect(c.isSolved).toBe(true);
    expect(c.timerRunning).toBe(false);
    expect(c.elapsedMs()).toBe(200);
    expect(events.filter((e) => e === 'solved')).toHaveLength(1);
    t = 900;
    expect(c.elapsedMs()).toBe(200);
  });
});
