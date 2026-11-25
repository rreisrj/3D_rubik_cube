import { PREDICATES, type PredicateId } from '../cube/predicates';
import type { CubeState } from '../cube/state';
import type { MethodDef } from '../methods/types';
import type { Storage } from '../practice/decorar';
import { t } from '../i18n';

/**
 * "Verificar passo": confere SEMPRE o cubo do usuário (a partida livre), nunca o cubo de uma aula
 * (depois de um Praticar o cubo da aula cumpre o passo, mas o do usuário não). Durante uma aula a
 * mensagem diz "(no seu cubo)" (texto do dicionário, no idioma ativo).
 */
export function verifyStep(
  ctl: { session: { state: CubeState }; inLesson: boolean },
  verificador: PredicateId,
): { ok: boolean; text: string } {
  const ok = PREDICATES[verificador](ctl.session.state);
  const text = t(ok ? 'verify.yes' : 'verify.no');
  return { ok, text: ctl.inLesson ? t('verify.onYourCube', { text }) : text };
}

export const STEPS_KEY = 'rubik-simulador:passos:v1';
const VERSION = 1;

function defaultStorage(): Storage | undefined {
  try {
    return (globalThis as { localStorage?: Storage }).localStorage ?? undefined; // o acesso pode lançar
  } catch {
    return undefined;
  }
}

/**
 * Marca manual de "feito" por método/passo, guardada em `STEPS_KEY` como `{version, done: ["metodo/passo"]}`.
 * Falhas de storage (ausente, lança, JSON ruim, versão errada) caem para memória sem lançar.
 */
export class StepProgress {
  private readonly done: Set<string>;
  private readonly storage?: Storage;

  constructor(storage?: Storage) {
    this.storage = storage ?? defaultStorage();
    this.done = this.load();
  }

  isDone(method: string, step: string): boolean {
    return this.done.has(`${method}/${step}`);
  }

  setDone(method: string, step: string, done: boolean): void {
    const k = `${method}/${step}`;
    if (done) this.done.add(k);
    else this.done.delete(k);
    this.save();
  }

  /** Id do primeiro passo não feito do método, ou null se todos estão feitos. */
  nextStep(method: MethodDef): string | null {
    return method.passos.find((s) => !this.isDone(method.id, s.id))?.id ?? null;
  }

  private load(): Set<string> {
    try {
      const text = this.storage?.getItem(STEPS_KEY);
      if (!text) return new Set();
      const d = JSON.parse(text) as { version?: unknown; done?: unknown };
      if (!d || d.version !== VERSION || !Array.isArray(d.done)) return new Set();
      return new Set(d.done.filter((x): x is string => typeof x === 'string'));
    } catch {
      return new Set();
    }
  }

  private save(): void {
    try {
      this.storage?.setItem(STEPS_KEY, JSON.stringify({ version: VERSION, done: [...this.done] }));
    } catch {
      /* cota/privado: segue só em memória */
    }
  }
}
