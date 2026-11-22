export type Stage = 'notacao' | 'nome' | 'memoria';
export interface Card {
  id: string;
  box: 1 | 2 | 3;
  hits: number;
  misses: number;
  lastSeen: number;
}
export interface Storage {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}

export const STORAGE_KEY = 'rubik-simulador:decorar:v1';
const VERSION = 1;

const STAGES: Record<1 | 2 | 3, Stage> = { 1: 'notacao', 2: 'nome', 3: 'memoria' };

/**
 * Intervalo de revisão por caixa (ms). Um cartão fica "atrasado" na proporção
 * max(0, now - lastSeen) / intervalo; `next` escolhe o mais atrasado. Assim a caixa 1 volta com
 * mais frequência que a 2, e a 2 mais que a 3, sem aleatoriedade (testável).
 */
export const BOX_INTERVAL_MS: Record<1 | 2 | 3, number> = {
  1: 30_000,
  2: 10 * 60_000,
  3: 24 * 3600_000,
};

/** Estágio de treino de uma caixa: 1 notação, 2 nome, 3 de memória. */
export const stageOf = (box: 1 | 2 | 3): Stage => STAGES[box];

const fresh = (id: string): Card => ({ id, box: 1, hits: 0, misses: 0, lastSeen: 0 });

const isCount = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0;

/** Valida um cartão lido do storage; qualquer valor inválido descarta o cartão inteiro (vira fresco). */
function sanitize(raw: unknown): Card | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== 'string' || r.id === '') return null;
  if (r.box !== 1 && r.box !== 2 && r.box !== 3) return null;
  if (!isCount(r.hits) || !isCount(r.misses)) return null;
  if (typeof r.lastSeen !== 'number' || !Number.isFinite(r.lastSeen) || r.lastSeen < 0) return null;
  return { id: r.id, box: r.box, hits: r.hits, misses: r.misses, lastSeen: r.lastSeen };
}

function assertNow(now: number): void {
  if (typeof now !== 'number' || !Number.isFinite(now)) throw new Error('Decorar: "now" deve ser um número finito (ms desde a época)');
}

function defaultStorage(): Storage | undefined {
  try {
    return (globalThis as { localStorage?: Storage }).localStorage ?? undefined; // o acesso pode lançar (modo privado)
  } catch {
    return undefined;
  }
}

/**
 * Repetição espaçada de 3 caixas. Estágio pela caixa: 1 notação, 2 nome, 3 de memória.
 * Persistência em `STORAGE_KEY` como `{version, cards}`; qualquer falha de leitura/escrita
 * (ausente, lança, JSON ruim, versão errada) cai para memória/cartões novos sem lançar.
 * CONTRATO DE RELÓGIO: `now` deve ser milissegundos reais (Date.now()); `next`/`answer` lançam Error se
 * `now` não for finito. `lastSeen === 0` significa "nunca visto" (esquema guardado; não mudar), então
 * um relógio sintético que passe 0 se confunde com isso. Relógio que volta (now < lastSeen) conta como "visto agora".
 * Novos (nunca vistos) são introduzidos antes de um cartão errado voltar, por escolha; esgotado o pool de novos,
 * o errado volta assim que seus 30 s vencem.
 * O storage é lido uma única vez no construtor; duas instâncias vivas sobre o mesmo storage são last-writer-wins.
 * Cartões de ids que saíram da lista ficam guardados (não são apagados ao gravar).
 */
export class Decorar {
  private readonly ids: string[];
  private readonly store: Map<string, Card>; // todos os cartões conhecidos, inclusive de ids fora da lista
  private readonly storage?: Storage;

  constructor(ids: string[], storage?: Storage) {
    this.storage = storage ?? defaultStorage();
    this.ids = [...new Set(ids)];
    this.store = this.load();
    for (const id of this.ids) if (!this.store.has(id)) this.store.set(id, fresh(id));
  }

  private load(): Map<string, Card> {
    const out = new Map<string, Card>();
    try {
      const text = this.storage?.getItem(STORAGE_KEY);
      if (!text) return out;
      const data: unknown = JSON.parse(text);
      if (typeof data !== 'object' || data === null) return out;
      const d = data as { version?: unknown; cards?: unknown };
      if (d.version !== VERSION || !Array.isArray(d.cards)) return out;
      for (const raw of d.cards) {
        const c = sanitize(raw);
        if (c && !out.has(c.id)) out.set(c.id, c);
      }
    } catch {
      out.clear();
    }
    return out;
  }

  private save(): void {
    try {
      this.storage?.setItem(STORAGE_KEY, JSON.stringify({ version: VERSION, cards: [...this.store.values()] }));
    } catch {
      /* cota/privado: segue só em memória */
    }
  }

  /**
   * Escolhe o cartão mais atrasado (maior (now-lastSeen)/intervalo da caixa); empate → caixa menor,
   * depois ordem da lista. Cartões nunca vistos (lastSeen 0) têm atraso enorme e saem primeiro.
   * Lança Error se a lista de ids está vazia. Não altera estado (chamar duas vezes dá o mesmo).
   */
  next(now: number): { card: Card; stage: Stage } {
    assertNow(now);
    let best: Card | undefined;
    let bestScore = -Infinity;
    for (const id of this.ids) {
      const c = this.store.get(id)!;
      const score = Math.max(0, now - c.lastSeen) / BOX_INTERVAL_MS[c.box];
      if (best === undefined || score > bestScore || (score === bestScore && c.box < best.box)) {
        best = c;
        bestScore = score;
      }
    }
    if (!best) throw new Error('Decorar: nenhum algoritmo para treinar (lista de ids vazia)');
    return { card: { ...best }, stage: STAGES[best.box] };
  }

  /** Acertou: caixa+1 (máx 3) e hits+1. Errou: volta à caixa 1 e misses+1. Id desconhecido é ignorado. */
  answer(id: string, correct: boolean, now: number): void {
    assertNow(now);
    const c = this.ids.includes(id) ? this.store.get(id) : undefined;
    if (!c) return;
    if (correct) {
      c.box = Math.min(3, c.box + 1) as 1 | 2 | 3;
      c.hits += 1;
    } else {
      c.box = 1;
      c.misses += 1;
    }
    c.lastSeen = now;
    this.save();
  }

  /** Cópias dos cartões dos ids atuais, na ordem da lista. */
  cards(): Card[] {
    return this.ids.map((id) => ({ ...this.store.get(id)! }));
  }
}
