import { describe, expect, it } from 'vitest';

/**
 * Varredura de FONTE: todo texto visível vem do dicionário (src/i18n). Nos arquivos de src/ui e
 * src/practice, nenhum literal (string ou template) pode ter letra acentuada nem palavra-guia
 * portuguesa. Comentários em português continuam permitidos: só os literais são examinados.
 */

const GUIDE = /\b(Embaralhar|Desfazer|Verificar|Voltar|Pausar|Demonstrar|Continuar|Parar|Repetir|Reiniciar|Pular|Praticar|Dica|Feito)\b/;
const ACCENT = /[À-ÖØ-öø-ÿ]/; // letras acentuadas (sem × nem ÷)

/** Literais fora do dicionário que não são texto de interface, com o motivo. Chave: `arquivo:trecho`. */
const WHITELIST: { file: string; contains: string; reason: string }[] = [
  {
    file: 'src/practice/decorar.ts',
    contains: 'deve ser um número finito',
    reason: 'mensagem de erro de programação (Error lançado a quem chama), nunca exibida na interface',
  },
];

export interface Literal {
  line: number;
  text: string;
}

/**
 * Extrai strings ('…', "…") e partes de texto de templates (`…`) de um fonte TS, ignorando comentários e regex.
 * Expressões dentro de `${…}` são lidas como código (com seus próprios literais, inclusive templates aninhados).
 */
export function literalsOf(src: string): Literal[] {
  const out: Literal[] = [];
  const n = src.length;
  let i = 0;
  let line = 1;
  let prevSig = ''; // último caractere significativo fora de comentário/literal (distingue regex de divisão)

  /** Lê código até o fim do arquivo ou, com `untilBrace`, até a `}` que fecha o `${`. */
  const code = (untilBrace: boolean): void => {
    let depth = 0;
    while (i < n) {
      const c = src[i];
      const d = src[i + 1];
      if (c === '\n') {
        line++;
        i++;
      } else if (c === '/' && d === '/') {
        while (i < n && src[i] !== '\n') i++;
      } else if (c === '/' && d === '*') {
        i += 2;
        while (i < n && !(src[i] === '*' && src[i + 1] === '/')) {
          if (src[i] === '\n') line++;
          i++;
        }
        i += 2;
      } else if (c === "'" || c === '"') {
        const startLine = line;
        let text = '';
        i++;
        while (i < n && src[i] !== c) {
          if (src[i] === '\\') {
            text += src[i] + (src[i + 1] ?? '');
            i += 2;
            continue;
          }
          text += src[i++];
        }
        i++;
        out.push({ line: startLine, text });
        prevSig = c;
      } else if (c === '`') {
        i++;
        template();
        prevSig = c;
      } else if (c === '/' && /[(,=:[!&|?{};]|^$/.test(prevSig)) {
        // literal de regex: até a próxima "/" fora de classe []
        i++;
        let inClass = false;
        while (i < n && (inClass || src[i] !== '/')) {
          if (src[i] === '\\') i++;
          else if (src[i] === '[') inClass = true;
          else if (src[i] === ']') inClass = false;
          i++;
        }
        i++;
        prevSig = '/';
      } else {
        if (untilBrace && c === '{') depth++;
        if (untilBrace && c === '}') {
          if (depth === 0) {
            i++;
            return;
          }
          depth--;
        }
        if (!/\s/.test(c)) prevSig = c;
        i++;
      }
    }
  };

  /** Lê o corpo de um template (já depois da crase de abertura), emitindo cada trecho de texto. */
  const template = (): void => {
    let startLine = line;
    let text = '';
    const flush = () => {
      if (text) out.push({ line: startLine, text });
      text = '';
    };
    while (i < n && src[i] !== '`') {
      if (src[i] === '\\') {
        text += src[i] + (src[i + 1] ?? '');
        i += 2;
      } else if (src[i] === '$' && src[i + 1] === '{') {
        flush();
        i += 2;
        code(true);
        startLine = line;
      } else {
        if (src[i] === '\n') line++;
        text += src[i++];
      }
    }
    i++;
    flush();
  };

  code(false);
  return out;
}

describe('literalsOf (o próprio detector)', () => {
  it('ignora comentários, pega strings e templates, devolve a linha', () => {
    const src = ["// comentário: ação", 'const a = "Notação"; /* nós */', "const b = `Voltar ${x}`;", "const c = 'ok';"].join('\n');
    expect(literalsOf(src)).toEqual([
      { line: 2, text: 'Notação' },
      { line: 3, text: 'Voltar ' },
      { line: 4, text: 'ok' },
    ]);
  });
  it('template aninhado e literais dentro de ${}', () => {
    const src = "const a = `x ${f ? 'sim' : `não ${y}`} z`;";
    expect(literalsOf(src).map((l) => l.text)).toEqual(['x ', 'sim', 'não ', ' z']);
  });
  it('regex com aspas não confunde o leitor', () => {
    const src = "const r = /['\"]+/g;\nconst s = 'ação';";
    expect(literalsOf(src)).toEqual([{ line: 2, text: 'ação' }]);
  });
});

// o fonte cru de cada arquivo (Vite `?raw`), sem depender de módulos do Node
const sources: Record<string, string> = {
  ...import.meta.glob<string>('../src/ui/*.ts', { query: '?raw', import: 'default', eager: true }),
  ...import.meta.glob<string>('../src/practice/*.ts', { query: '?raw', import: 'default', eager: true }),
  ...import.meta.glob<string>('../src/methods/*.ts', { query: '?raw', import: 'default', eager: true }),
  ...import.meta.glob<string>('../src/render/*.ts', { query: '?raw', import: 'default', eager: true }),
  ...import.meta.glob<string>('../src/audio/*.ts', { query: '?raw', import: 'default', eager: true }),
  ...import.meta.glob<string>('../src/main.ts', { query: '?raw', import: 'default', eager: true }),
};
const files = Object.keys(sources).map((k) => k.replace('../', ''));

describe('nenhum texto fixo em português em src/ui e src/practice', () => {
  it('varre os arquivos esperados', () => {
    expect(files).toContain('src/ui/panel.ts');
    expect(files).toContain('src/practice/decorarFlow.ts');
  });

  it('nenhum literal com letra acentuada ou palavra-guia', () => {
    const bad: string[] = [];
    for (const file of files) {
      for (const lit of literalsOf(sources[`../${file}`])) {
        if (!ACCENT.test(lit.text) && !GUIDE.test(lit.text)) continue;
        if (WHITELIST.some((w) => w.file === file && lit.text.includes(w.contains))) continue;
        bad.push(`${file}:${lit.line}  ${JSON.stringify(lit.text)}`);
      }
    }
    expect(bad, `literais fora do dicionário:\n${bad.join('\n')}`).toEqual([]);
  });
});
