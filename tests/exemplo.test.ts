import { describe, it, expect } from 'vitest';
import { formatAlgorithm, parseAlgorithm } from '../src/cube/notation';
import { PREDICATES } from '../src/cube/predicates';
import { applyAlgorithm, createSolved } from '../src/cube/state';
import { FACIL } from '../src/methods/facil';
import { exemploDoPasso } from '../src/methods/exemplo';
import { tStep } from '../src/i18n/methods';
import { demoSteps } from '../src/practice/demo';

describe('exemploDoPasso (dados do "Ver exemplo")', () => {
  FACIL.passos.forEach((step, i) => {
    it(`passo ${i + 1} (${tStep(step, 'titulo')}): preparo deixa os anteriores prontos e este não; a solução o resolve`, () => {
      const { preparo, solucao } = exemploDoPasso(step);
      expect(solucao.length).toBeGreaterThan(0);
      const P = applyAlgorithm(createSolved(), preparo);
      expect(PREDICATES[step.verificador](P)).toBe(false);
      for (const prev of FACIL.passos.slice(0, i)) expect(PREDICATES[prev.verificador](P)).toBe(true);
      expect(PREDICATES[step.verificador](applyAlgorithm(P, solucao))).toBe(true);
    });
  });

  it('passo 1 (Cruz branca) usa o exemplo escrito à mão: 3 a 8 jogadas de face, fixado aqui', () => {
    const step = FACIL.passos[0];
    expect(step.algoritmos).toHaveLength(0);
    expect(step.exemplo).toEqual({ preparo: "R U F' L", solucao: "L' F R'" });
    const { preparo, solucao } = exemploDoPasso(step);
    expect(formatAlgorithm(preparo)).toBe("R U F' L");
    expect(formatAlgorithm(solucao)).toBe("L' F R'");
    for (const m of [...preparo, ...solucao]) expect('UDLRFB').toContain(m.face);
    expect(solucao.length).toBeGreaterThanOrEqual(3);
    expect(solucao.length).toBeLessThanOrEqual(8);
  });

  it('passo 7 (Orientar os cantos) tem exemplo escrito (o setup do algoritmo bagunça a camada de baixo): só o algoritmo ensinado e U', () => {
    const step = FACIL.passos[6];
    expect(step.exemplo).toBeDefined();
    const alg = formatAlgorithm(demoSteps({ ...step.algoritmos[0], repeticoes: 1 }));
    const { solucao } = exemploDoPasso(step);
    expect(formatAlgorithm(solucao)).toBe(`${alg} ${alg} U ${alg} ${alg} ${alg} ${alg} U'`);
  });

  it('sem exemplo escrito, deriva do primeiro algoritmo (setup e sequência com repetições)', () => {
    const step = FACIL.passos[1];
    expect(step.exemplo).toBeUndefined();
    const alg = step.algoritmos[0];
    const { preparo, solucao } = exemploDoPasso(step);
    expect(preparo).toEqual(parseAlgorithm(alg.setup));
    expect(solucao).toEqual(demoSteps(alg));
    expect(solucao).toHaveLength(12); // R U R' U' ×3
  });

  it('cada chamada devolve listas novas (quem toca pode mexer sem estragar os dados)', () => {
    const step = FACIL.passos[0];
    const a = exemploDoPasso(step);
    a.solucao.push({ face: 'U', turns: 1 });
    expect(exemploDoPasso(step).solucao).toHaveLength(3);
  });
});
