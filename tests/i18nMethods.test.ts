import { beforeEach, describe, expect, it } from 'vitest';
import { pt } from '../src/i18n/pt';
import { en } from '../src/i18n/en';
import { initLang, setLang } from '../src/i18n';
import { tAlg, tLevel, tMethod, tStep } from '../src/i18n/methods';
import { METHODS } from '../src/methods';

const ptRec = pt as Record<string, string>;
const enRec = en as Record<string, string>;
// textos que podem ser iguais nos dois idiomas (nomes próprios/cognatos)
const SAME_OK = new Set<string>(['method.medio.nome', 'level.medio']);

beforeEach(() => {
  initLang({ storage: null, nav: { language: 'pt-BR' } });
});

describe('textos do método no dicionário', () => {
  const keys: string[] = [];
  for (const m of METHODS) {
    keys.push(`method.${m.id}.nome`);
    for (const s of m.passos) {
      for (const f of ['titulo', 'objetivo', 'dica']) keys.push(`step.${s.id}.${f}`);
      for (const a of s.algoritmos) keys.push(`alg.${a.id}.nome`);
    }
  }
  for (const l of ['facil', 'medio', 'dificil']) keys.push(`level.${l}`);

  it('cada passo, algoritmo, método e nível tem chave não vazia nos dois idiomas', () => {
    expect(keys.length).toBeGreaterThan(30);
    for (const k of keys) {
      expect((ptRec[k] ?? '').trim(), `pt ${k}`).not.toBe('');
      expect((enRec[k] ?? '').trim(), `en ${k}`).not.toBe('');
    }
  });

  it('o inglês difere do português (exceto a lista de nomes iguais)', () => {
    for (const k of keys) {
      if (SAME_OK.has(k)) continue;
      expect(enRec[k], k).not.toBe(ptRec[k]);
    }
  });
});

describe('tStep / tAlg / tMethod / tLevel', () => {
  const facil = METHODS.find((m) => m.id === 'facil')!;
  const step = facil.passos[0];
  const alg = facil.passos[1].algoritmos[0];

  it('leem as chaves certas e trocam com setLang', () => {
    expect(tStep(step, 'titulo')).toBe('Cruz branca');
    expect(tAlg(alg)).toBe('Encaixar canto branco');
    expect(tMethod(facil)).toBe('Fácil');
    expect(tLevel('dificil')).toBe('Difícil');
    setLang('en');
    expect(tStep(step, 'titulo')).toBe('White cross');
    expect(tAlg(alg)).toBe('Insert white corner');
    expect(tMethod(facil)).toBe('Easy');
    expect(tLevel('dificil')).toBe('Hard');
    setLang('pt');
    expect(tStep(step, 'titulo')).toBe('Cruz branca');
  });

  it('o inglês preserva a notação citada nas dicas', () => {
    setLang('en');
    expect(tStep(facil.passos[1], 'dica')).toMatch(/algorithm/i);
  });
});
