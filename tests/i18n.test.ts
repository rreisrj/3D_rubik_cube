import { beforeEach, describe, expect, it, vi } from 'vitest';
import { pt } from '../src/i18n/pt';
import { en } from '../src/i18n/en';
import { LANG_KEY, detectLang, getLang, initLang, onLangChange, setLang, t, type MessageKey } from '../src/i18n';

function memStorage(initial?: string) {
  const data = new Map<string, string>();
  if (initial !== undefined) data.set(LANG_KEY, initial);
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  };
}

beforeEach(() => {
  initLang({ storage: null, nav: { language: 'pt-BR' } });
});

describe('t', () => {
  it('devolve o texto no idioma ativo', () => {
    expect(t('app.title')).toBe('Simulador de Cubo Mágico');
    setLang('en');
    expect(t('app.title')).toBe('Magic Cube Simulator');
  });

  it('substitui marcadores, converte número e mantém marcador ausente', () => {
    const k = 'app.title' as MessageKey;
    const orig = pt[k];
    (pt as Record<string, string>)[k] = 'a {n} b {nome} c {x}';
    try {
      expect(t(k, { n: 3, nome: 'Ana' })).toBe('a 3 b Ana c {x}');
    } finally {
      (pt as Record<string, string>)[k] = orig;
    }
  });

  it('cai no português se faltar no inglês, e na própria chave se faltar nos dois', () => {
    const k = 'lang.label' as MessageKey;
    const orig = en[k];
    delete (en as Record<string, string>)[k];
    try {
      setLang('en');
      expect(t(k)).toBe('Idioma');
      expect(t('nao.existe' as MessageKey)).toBe('nao.existe');
    } finally {
      (en as Record<string, string>)[k] = orig;
    }
  });
});

describe('t (robustez)', () => {
  it('marcador com nome herdado de Object.prototype fica como está', () => {
    const k = 'app.title' as MessageKey;
    const orig = pt[k];
    (pt as Record<string, string>)[k] = 'a {constructor} b {toString}';
    try {
      expect(t(k, { x: 1 })).toBe('a {constructor} b {toString}');
    } finally {
      (pt as Record<string, string>)[k] = orig;
    }
  });
  it('entrada vazia no inglês cai no português', () => {
    const k = 'lang.label' as MessageKey;
    const orig = en[k];
    (en as Record<string, string>)[k] = '';
    try {
      setLang('en');
      expect(t(k)).toBe('Idioma');
    } finally {
      (en as Record<string, string>)[k] = orig;
    }
  });
});

describe('detectLang', () => {
  it('language en* vira en; pt e outros viram pt', () => {
    expect(detectLang({ language: 'en-US' })).toBe('en');
    expect(detectLang({ language: 'pt-BR' })).toBe('pt');
    expect(detectLang({ language: 'fr' })).toBe('pt');
  });
  it('usa o primeiro de languages que seja en* ou pt*, senão pt', () => {
    expect(detectLang({ languages: ['de', 'en-GB'] })).toBe('en');
    expect(detectLang({ languages: ['de', 'pt-PT', 'en'] })).toBe('pt');
    expect(detectLang({ languages: ['de', 'fr'] })).toBe('pt');
    expect(detectLang({})).toBe('pt');
  });
});

describe('initLang', () => {
  it('lê a preferência salva e válida', () => {
    const s = memStorage('{"v":1,"lang":"en"}');
    expect(initLang({ storage: s, nav: { language: 'pt-BR' } })).toBe('en');
    expect(getLang()).toBe('en');
  });
  it('getItem que lança, JSON inválido, versão errada ou idioma inválido caem em detectLang', () => {
    const throwing = { getItem: () => { throw new Error('x'); }, setItem: () => {} };
    expect(initLang({ storage: throwing, nav: { language: 'en-US' } })).toBe('en');
    expect(initLang({ storage: memStorage('{nope'), nav: { language: 'en-US' } })).toBe('en');
    expect(initLang({ storage: memStorage('{"v":2,"lang":"pt"}'), nav: { language: 'en-US' } })).toBe('en');
    expect(initLang({ storage: memStorage('{"v":1,"lang":"fr"}'), nav: { language: 'en-US' } })).toBe('en');
    expect(initLang({ storage: null, nav: { language: 'en-US' } })).toBe('en');
  });
});

describe('setLang', () => {
  it('grava {"v":1,"lang":"en"} na chave versionada', () => {
    const s = memStorage();
    initLang({ storage: s, nav: { language: 'pt-BR' } });
    setLang('en');
    expect(LANG_KEY).toBe('rubik-simulador:lang:v1');
    expect(s.data.get('rubik-simulador:lang:v1')).toBe('{"v":1,"lang":"en"}');
  });
  it('é idempotente: assinante só dispara se mudou', () => {
    const fn = vi.fn();
    onLangChange(fn);
    setLang('en');
    setLang('en');
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenCalledWith('en');
  });
  it('persiste a escolha mesmo quando igual ao idioma atual, sem notificar', () => {
    const s = memStorage();
    initLang({ storage: s, nav: { language: 'pt-BR' } });
    const fn = vi.fn();
    onLangChange(fn);
    setLang('pt');
    expect(s.data.get(LANG_KEY)).toBe('{"v":1,"lang":"pt"}');
    expect(fn).not.toHaveBeenCalled();
  });
  it('assinante que lança não impede os outros nem derruba setLang', () => {
    const ok = vi.fn();
    onLangChange(() => { throw new Error('boom'); });
    onLangChange(ok);
    expect(() => setLang('en')).not.toThrow();
    expect(ok).toHaveBeenCalledWith('en');
  });
  it('setItem que lança não derruba', () => {
    initLang({ storage: { getItem: () => null, setItem: () => { throw new Error('cheio'); } }, nav: { language: 'pt-BR' } });
    expect(() => setLang('en')).not.toThrow();
    expect(getLang()).toBe('en');
  });
  it('onLangChange devolve função que cancela', () => {
    const fn = vi.fn();
    const off = onLangChange(fn);
    off();
    setLang('en');
    expect(fn).not.toHaveBeenCalled();
  });
  it('atualiza document.documentElement.lang só quando há document', () => {
    expect(typeof document).toBe('undefined');
    const el = { lang: '' };
    vi.stubGlobal('document', { documentElement: el });
    try {
      setLang('en');
      expect(el.lang).toBe('en');
      setLang('pt');
      expect(el.lang).toBe('pt-BR');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('rótulo do palco', () => {
  it('existe nos dois idiomas', () => {
    expect(t('stage.label')).toBe('Cubo 3D');
    setLang('en');
    expect(t('stage.label')).toBe('3D cube');
  });
});

describe('rótulo do painel', () => {
  it('existe nos dois idiomas', () => {
    expect(t('panel.label')).toBe('Método, passos e treino');
    setLang('en');
    expect(t('panel.label')).toBe('Method, steps and practice');
  });
});

describe('completude dos dicionários', () => {
  const markers = (s: string) => [...s.matchAll(/\{[^}]+\}/g)].map((m) => m[0]).sort();
  const enRec = en as Record<string, string>;

  it('en tem exatamente as mesmas chaves de pt', () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(pt).sort());
  });
  it('cada frase tem os mesmos marcadores nos dois idiomas', () => {
    for (const [k, v] of Object.entries(pt)) {
      expect(markers(enRec[k] ?? ''), `marcadores de ${k}`).toEqual(markers(v));
    }
  });
  it('nenhuma frase está vazia', () => {
    for (const [k, v] of Object.entries(pt)) {
      expect(v.trim(), `pt ${k}`).not.toBe('');
      expect((enRec[k] ?? '').trim(), `en ${k}`).not.toBe('');
    }
  });
});
