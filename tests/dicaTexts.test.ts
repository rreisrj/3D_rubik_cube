import { beforeEach, describe, expect, it } from 'vitest';
import { initLang, setLang, t, type Lang } from '../src/i18n';
import { tAlg, tStep } from '../src/i18n/methods';
import { METHODS } from '../src/methods';
import { LEGEND_ITEMS } from '../src/ui/legend';
import { dicaLines } from '../src/ui/panelText';

// Estrutura das dicas do método Fácil (spec v1.2, H4): três blocos rotulados, nesta ordem
// (o objetivo já aparece acima da dica), "O que fazer" com 2 a 5 passos numerados,
// "Pronto quando" citando o botão "Verificar passo", só notação explicada na legenda.

const facil = METHODS.find((m) => m.id === 'facil')!;
const LANGS: Lang[] = ['pt', 'en'];
const MAX = 650;

/** Símbolos da legenda (letras e modificadores). */
const LEGEND = new Set(LEGEND_ITEMS.flatMap((i) => i.symbol.split(/\s+/)));
/** Candidatos a sigla de notação: letra maiúscula isolada (ou x/y/z, ou letra com "w") com ' ou 2 opcionais. */
const TOKEN = /(?<![\p{L}\p{N}])([A-Z]w?|[a-z]w|[xyz])(['’]|2)?(?![\p{L}\p{N}])/gu;

const labels = () => [t('dica.label.hold'), t('dica.label.do'), t('dica.label.done')];

beforeEach(() => {
  initLang({ storage: null, nav: { language: 'pt-BR' } });
});

describe('dicaLines (blocos da dica para o painel)', () => {
  it('separa as linhas e destaca os rótulos dos blocos', () => {
    const [hold, doIt, done] = labels();
    const text = `${hold}: branco embaixo.\n${doIt}:\n1. Faça isto.\n2. Depois aquilo.\n${done}: confira.`;
    expect(dicaLines(text)).toEqual([
      { label: hold, text: 'branco embaixo.' },
      { label: doIt, text: '' },
      { label: null, text: '1. Faça isto.' },
      { label: null, text: '2. Depois aquilo.' },
      { label: done, text: 'confira.' },
    ]);
  });

  it('em inglês reconhece os rótulos em inglês', () => {
    setLang('en');
    expect(dicaLines('How to hold: white down.')).toEqual([{ label: 'How to hold', text: 'white down.' }]);
    expect(dicaLines('Como segurar: x')).toEqual([{ label: null, text: 'Como segurar: x' }]);
  });
});

for (const lang of LANGS) {
  describe(`dicas do método Fácil (${lang})`, () => {
    beforeEach(() => setLang(lang));

    for (const [i, step] of facil.passos.entries()) {
      describe(`passo ${i + 1} (${step.id})`, () => {
        it('título, objetivo e dica não vazios', () => {
          for (const f of ['titulo', 'objetivo', 'dica'] as const) expect(tStep(step, f).trim(), f).not.toBe('');
        });

        it('tem os três blocos rotulados, na ordem, cada um uma vez', () => {
          const lines = dicaLines(tStep(step, 'dica'));
          expect(lines.map((l) => l.label).filter(Boolean)).toEqual(labels());
          expect(lines[0].label).toBe(labels()[0]);
          for (const l of lines) expect((l.label ?? '') + l.text, 'linha vazia').not.toBe('');
        });

        it('"O que fazer" tem de 2 a 5 passos numerados em sequência', () => {
          const lines = dicaLines(tStep(step, 'dica'));
          const a = lines.findIndex((l) => l.label === labels()[1]);
          const b = lines.findIndex((l) => l.label === labels()[2]);
          const block = lines.slice(a + 1, b);
          expect(block.length).toBeGreaterThanOrEqual(2);
          expect(block.length).toBeLessThanOrEqual(5);
          block.forEach((l, k) => expect(l.text.startsWith(`${k + 1}. `), l.text).toBe(true));
        });

        it(`cabe no limite de ${MAX} caracteres`, () => {
          expect(tStep(step, 'dica').length).toBeLessThanOrEqual(MAX);
        });

        it('toda sigla de notação citada é um símbolo da legenda', () => {
          // os rótulos dos blocos ("O que fazer") não são notação
          const body = dicaLines(tStep(step, 'dica')).map((l) => l.text).join('\n');
          for (const text of [body, tStep(step, 'objetivo'), tStep(step, 'titulo')]) {
            for (const m of text.matchAll(TOKEN)) {
              expect(LEGEND.has(m[1]), `"${m[0]}" em: ${text}`).toBe(true);
              if (m[2]) expect(LEGEND.has(m[2] === '’' ? "'" : m[2]), m[0]).toBe(true);
            }
          }
        });

        it('"Pronto quando" cita o botão Verificar passo', () => {
          const done = dicaLines(tStep(step, 'dica')).find((l) => l.label === labels()[2])!;
          expect(done.text).toContain(t('step.verify'));
        });

        it('nomes de algoritmo não vazios', () => {
          for (const a of step.algoritmos) expect(tAlg(a).trim()).not.toBe('');
        });
      });
    }

    it('o passo 1 explica onde a notação está (Legenda da notação)', () => {
      expect(tStep(facil.passos[0], 'dica')).toContain(t('legend.title'));
    });

    it('o passo 3 cita os dois algoritmos pelo nome exibido no painel', () => {
      const s3 = facil.passos[2];
      for (const a of s3.algoritmos) expect(tStep(s3, 'dica')).toContain(tAlg(a));
    });
  });
}

describe('cruz branca: centro branco embaixo e cor lateral igual ao centro da lateral', () => {
  const s1 = facil.passos[0];
  it('pt', () => {
    const d = tStep(s1, 'dica');
    expect(d).toMatch(/centro branco[^.]*embaixo/);
    expect(d).toMatch(/verde-branca sob o (centro )?verde/);
    expect(tStep(s1, 'objetivo')).toMatch(/centro da lateral/);
  });
  it('en', () => {
    setLang('en');
    const d = tStep(s1, 'dica');
    expect(d).toMatch(/white center[^.]*bottom/);
    expect(d).toMatch(/green-white edge under the green center/);
    expect(tStep(s1, 'objetivo')).toMatch(/center of (its|the) side/);
  });
});

describe('rótulos dos blocos', () => {
  it('pt e en diferentes e não vazios', () => {
    const p = labels();
    setLang('en');
    const e = labels();
    p.forEach((x, i) => {
      expect(x.trim()).not.toBe('');
      expect(e[i]).not.toBe(x);
    });
  });
});
