import { describe, it, expect } from 'vitest';
import { formatAlgorithm, parseAlgorithm } from '../src/cube/notation';
import { PREDICATES } from '../src/cube/predicates';
import { applyAlgorithm, createSolved, isSolved } from '../src/cube/state';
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

  // o exemplo mostra SÓ a fase: ao terminar, o passo seguinte ainda está por fazer
  FACIL.passos.slice(0, -1).forEach((step, i) => {
    it(`passo ${i + 1}: o exemplo termina na fase, sem resolver o cubo inteiro`, () => {
      const { preparo, solucao } = exemploDoPasso(step);
      const fim = applyAlgorithm(applyAlgorithm(createSolved(), preparo), solucao);
      expect(PREDICATES[FACIL.passos[i + 1].verificador](fim)).toBe(false);
      expect(isSolved(fim)).toBe(false);
    });
  });

  it('passo 1 (Cruz branca) usa o exemplo escrito à mão: 3 a 8 jogadas de face, fixado aqui', () => {
    const step = FACIL.passos[0];
    expect(step.algoritmos).toHaveLength(0);
    expect(step.exemplo).toEqual({ preparo: 'F2 R2 U', solucao: "U' R2 F2" });
    const { preparo, solucao } = exemploDoPasso(step);
    expect(formatAlgorithm(preparo).endsWith('F2 R2 U')).toBe(true);
    expect(formatAlgorithm(solucao)).toBe("U' R2 F2");
    for (const m of [...preparo, ...solucao]) expect('UDLRFB').toContain(m.face);
    expect(solucao.length).toBeGreaterThanOrEqual(3);
    expect(solucao.length).toBeLessThanOrEqual(8);
  });

  it('passo 1 mostra a margarida da dica: arestas fora da cruz estão em cima com o branco para cima; a solução é U e meias-voltas', () => {
    const step = FACIL.passos[0];
    const { preparo, solucao } = exemploDoPasso(step);
    const P = applyAlgorithm(createSolved(), preparo);
    const white = P.cubies.filter((c) => c.home[1] === -1 && c.home.filter((v) => v !== 0).length === 2);
    const solved = (c: (typeof white)[number]) => c.pos.join() === c.home.join() && c.rot.every((r, i) => r.every((v, j) => v === (i === j ? 1 : 0)));
    const out = white.filter((c) => !solved(c));
    expect(out.length).toBeGreaterThan(0);
    // pétala: na camada de cima, com o adesivo branco (eixo y da peça) virado para cima
    for (const c of out) expect([c.pos[1], c.rot[1][1] * c.home[1]]).toEqual([1, 1]);
    // passo 2 da dica (girar U) e passo 3 (meia-volta da lateral): nenhum outro giro
    for (const m of solucao) expect(m.face === 'U' || (m.turns === 2 && 'FRBL'.includes(m.face))).toBe(true);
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
    const setup = parseAlgorithm(alg.setup);
    expect(preparo.slice(-setup.length)).toEqual(setup);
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
