/**
 * Internacionalização própria (sem biblioteca): dicionários tipados em `pt.ts`/`en.ts`, escolha
 * guardada em `localStorage` (spec v1.2, H3). Sem storage, ou com storage que lança, o app segue funcionando.
 */
import { pt } from './pt';
import { en } from './en';

export type Lang = 'pt' | 'en';
export type MessageKey = keyof typeof pt;

export const LANG_KEY = 'rubik-simulador:lang:v1';

type LangStorage = Pick<Storage, 'getItem' | 'setItem'>;
interface NavLike {
  language?: string;
  languages?: readonly string[];
}

const DICTS: Record<Lang, Record<string, string>> = { pt, en };

let current: Lang = 'pt';
let store: LangStorage | null = null;
const listeners = new Set<(l: Lang) => void>();

export function t(key: MessageKey, params?: Record<string, string | number>): string {
  const text = DICTS[current][key] || DICTS.pt[key] || key;
  if (!params) return text;
  return text.replace(/\{([^}]+)\}/g, (m, name: string) => (Object.hasOwn(params, name) ? String(params[name]) : m));
}

export function getLang(): Lang {
  return current;
}

export function setLang(l: Lang): void {
  const changed = l !== current;
  current = l;
  try {
    store?.setItem(LANG_KEY, JSON.stringify({ v: 1, lang: l }));
  } catch {
    // armazenamento cheio/bloqueado: a escolha vale só nesta sessão
  }
  if (typeof document !== 'undefined') document.documentElement.lang = l === 'en' ? 'en' : 'pt-BR';
  if (!changed) return;
  for (const fn of [...listeners]) {
    try {
      fn(l);
    } catch {
      // um assinante com defeito não impede os demais
    }
  }
}

export function onLangChange(fn: (l: Lang) => void): () => void {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}

function tag(code: string): Lang | null {
  const c = code.toLowerCase();
  if (c.startsWith('en')) return 'en';
  if (c.startsWith('pt')) return 'pt';
  return null;
}

/** `en*` → inglês; senão português. Com `languages`, vale o primeiro que seja `en*` ou `pt*`. */
export function detectLang(nav?: NavLike): Lang {
  const n = nav ?? (typeof navigator !== 'undefined' ? navigator : undefined);
  if (!n) return 'pt';
  for (const code of n.languages ?? []) {
    const l = tag(code);
    if (l) return l;
  }
  return (n.language && tag(n.language)) || 'pt';
}

function defaultStorage(): LangStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** Define o idioma inicial (preferência salva e válida, senão o do navegador) e o storage de `setLang`. */
export function initLang(deps?: { storage?: LangStorage | null; nav?: NavLike }): Lang {
  store = deps && 'storage' in deps ? (deps.storage ?? null) : defaultStorage();
  let lang: Lang | null = null;
  try {
    const raw = store?.getItem(LANG_KEY);
    if (raw) {
      const d = JSON.parse(raw) as { v?: unknown; lang?: unknown } | null;
      if (d && d.v === 1 && (d.lang === 'pt' || d.lang === 'en')) lang = d.lang;
    }
  } catch {
    // falha de armazenamento ou JSON inválido: usa o idioma do navegador
  }
  current = lang ?? detectLang(deps?.nav);
  if (typeof document !== 'undefined') document.documentElement.lang = current === 'en' ? 'en' : 'pt-BR';
  return current;
}
