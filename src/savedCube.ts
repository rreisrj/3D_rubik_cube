/** Uma posição salva do cubo do usuário, em `localStorage`. Sem storage (ou com storage que lança), vale na sessão. */
import { createSolved, type CubeState, type Cubie, type Vec3 } from './cube/state';

export const SAVE_KEY = 'rubik-simulador:cubo:v1';

export interface SavedPosition {
  state: CubeState;
  moveCount: number;
}

type Store = Pick<Storage, 'getItem' | 'setItem'>;

const defaultStorage = (): Store | null => {
  try {
    return (globalThis as { localStorage?: Storage }).localStorage ?? null; // o acesso pode lançar (modo privado)
  } catch {
    return null;
  }
};

const isVec = (v: unknown): v is Vec3 => Array.isArray(v) && v.length === 3 && v.every((n) => n === -1 || n === 0 || n === 1);

/** Rotação do cubo: três linhas unitárias, ortogonais entre si, determinante +1. */
function isRotation(m: unknown): m is number[][] {
  if (!Array.isArray(m) || m.length !== 3 || !m.every(isVec)) return false;
  const [a, b, c] = m as Vec3[];
  const dot = (p: Vec3, q: Vec3) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  const cross: Vec3 = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  return dot(a, a) === 1 && dot(b, b) === 1 && dot(a, b) === 0 && dot(c, cross) === 1 && dot(c, c) === 1;
}

/**
 * As 26 peças na ordem do cubo resolvido (a vista 3D depende dela), em posições únicas e coerentes com a
 * rotação (pos = rot·home).
 */
function parseState(raw: unknown): CubeState | null {
  const cubies = (raw as { cubies?: unknown } | null)?.cubies;
  const solved = createSolved().cubies;
  if (!Array.isArray(cubies) || cubies.length !== solved.length) return null;
  const seen = new Set<string>();
  const out: Cubie[] = [];
  for (const [i, c] of (cubies as (Partial<Cubie> | null)[]).entries()) {
    const home = solved[i].home;
    const { pos, rot } = c ?? {};
    if (!isVec(c?.home) || c.home.join() !== home.join() || !isVec(pos) || !isRotation(rot)) return null;
    if (pos.some((v, k) => v !== rot[k][0] * home[0] + rot[k][1] * home[1] + rot[k][2] * home[2])) return null;
    seen.add(pos.join());
    out.push({ home, pos, rot });
  }
  return seen.size === out.length ? { cubies: out } : null;
}

function parse(raw: string | null | undefined): SavedPosition | null {
  if (!raw) return null;
  const data = JSON.parse(raw) as { v?: unknown; state?: unknown; moveCount?: unknown } | null;
  if (data?.v !== 1) return null;
  const { moveCount } = data;
  const state = parseState(data.state);
  if (!state || typeof moveCount !== 'number' || !Number.isSafeInteger(moveCount) || moveCount < 0) return null;
  return { state, moveCount };
}

export class SavedCube {
  private position: SavedPosition | null = null;

  constructor(private readonly storage: Store | null = defaultStorage()) {
    try {
      this.position = parse(storage?.getItem(SAVE_KEY));
    } catch {
      // storage bloqueado ou texto que não é JSON: começa sem posição salva
    }
  }

  get(): SavedPosition | null {
    return this.position;
  }

  save(state: CubeState, moveCount: number): void {
    this.position = { state, moveCount };
    try {
      this.storage?.setItem(SAVE_KEY, JSON.stringify({ v: 1, state, moveCount }));
    } catch {
      // armazenamento cheio/bloqueado: vale só nesta sessão
    }
  }
}
