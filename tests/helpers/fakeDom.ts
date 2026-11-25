/**
 * DOM mínimo para testar a montagem de UI sem biblioteca de DOM (o projeto só tem `three` em runtime e
 * os testes rodam em Node). Cobre só o que o HUD usa: criar elementos, atributos, classes, texto, eventos.
 */
type Listener = (ev: unknown) => void;

export class FakeEl {
  tagName: string;
  children: FakeEl[] = [];
  parent: FakeEl | null = null;
  attrs = new Map<string, string>();
  props: Record<string, unknown> = {};
  style: Record<string, string> = {};
  private text = '';
  private listeners = new Map<string, Set<Listener>>();
  classList = {
    add: (...c: string[]) => this.setClasses([...this.classes(), ...c]),
    remove: (...c: string[]) => this.setClasses(this.classes().filter((x) => !c.includes(x))),
    contains: (c: string) => this.classes().includes(c),
    toggle: (c: string, force?: boolean) => {
      const on = force ?? !this.classes().includes(c);
      if (on) this.classList.add(c);
      else this.classList.remove(c);
      return on;
    },
  };

  constructor(tag: string) {
    this.tagName = tag.toLowerCase();
  }

  private classes(): string[] {
    return (this.attrs.get('class') ?? '').split(/\s+/).filter(Boolean);
  }
  private setClasses(c: string[]) {
    this.attrs.set('class', [...new Set(c)].join(' '));
  }
  get className() {
    return this.attrs.get('class') ?? '';
  }
  set className(v: string) {
    this.attrs.set('class', v);
  }
  get textContent(): string {
    return this.text + this.children.map((c) => c.textContent).join('');
  }
  set textContent(v: string) {
    this.children.forEach((c) => (c.parent = null));
    this.children = [];
    this.text = v;
  }
  get childElementCount() {
    return this.children.length;
  }
  get title() {
    return this.attrs.get('title') ?? '';
  }
  set title(v: string) {
    this.attrs.set('title', v);
  }
  get type() {
    return this.attrs.get('type') ?? '';
  }
  set type(v: string) {
    this.attrs.set('type', v);
  }
  get open() {
    return this.attrs.has('open');
  }
  set open(v: boolean) {
    this.toggleAttribute('open', v);
  }
  get disabled() {
    return this.attrs.has('disabled');
  }
  set disabled(v: boolean) {
    this.toggleAttribute('disabled', v);
  }
  get value(): string {
    return (this.props.value as string | undefined) ?? '';
  }
  set value(v: string) {
    this.props.value = v;
  }
  setAttribute(k: string, v: string) {
    this.attrs.set(k, String(v));
  }
  getAttribute(k: string) {
    return this.attrs.get(k) ?? null;
  }
  hasAttribute(k: string) {
    return this.attrs.has(k);
  }
  toggleAttribute(k: string, force?: boolean) {
    const on = force ?? !this.attrs.has(k);
    if (on) this.attrs.set(k, '');
    else this.attrs.delete(k);
    return on;
  }
  appendChild(c: FakeEl) {
    c.remove();
    c.parent = this;
    this.children.push(c);
    return c;
  }
  append(...cs: (FakeEl | string)[]) {
    for (const c of cs) {
      if (typeof c === 'string') {
        const s = new FakeEl('#text');
        s.text = c;
        this.appendChild(s);
      } else this.appendChild(c);
    }
  }
  replaceChildren() {
    this.textContent = '';
  }
  remove() {
    if (this.parent) this.parent.children = this.parent.children.filter((x) => x !== this);
    this.parent = null;
  }
  addEventListener(type: string, fn: Listener) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type)!.add(fn);
  }
  removeEventListener(type: string, fn: Listener) {
    this.listeners.get(type)?.delete(fn);
  }
  dispatch(type: string, ev: unknown = {}) {
    for (const fn of [...(this.listeners.get(type) ?? [])]) fn(ev);
  }
  click() {
    this.dispatch('click');
  }
  focused = 0;
  focus() {
    this.focused++;
  }
  /** O próprio nó ou um descendente. */
  contains(n: FakeEl | null): boolean {
    return n !== null && (n === this || this.all().includes(n));
  }
  /** Todos os descendentes (profundidade), sem incluir o próprio. */
  all(): FakeEl[] {
    return this.children.flatMap((c) => [c, ...c.all()]);
  }
  find(pred: (e: FakeEl) => boolean): FakeEl | undefined {
    return this.all().find(pred);
  }
  byClass(c: string): FakeEl[] {
    return this.all().filter((e) => e.classList.contains(c));
  }
  /** Texto visível + atributos de texto (title, aria-label, aria-description) de toda a árvore. */
  visibleStrings(): string[] {
    const out: string[] = [];
    for (const e of [this, ...this.all()]) {
      if (e.text) out.push(e.text);
      for (const k of ['title', 'aria-label', 'aria-description']) {
        const v = e.attrs.get(k);
        if (v) out.push(v);
      }
    }
    return out;
  }
}

/** Instala `document` falso no global; devolve a função que o remove. */
export function installFakeDom(): { doc: { documentElement: FakeEl; title: string; dispatch: (t: string, e?: unknown) => void }; restore: () => void } {
  const events = new FakeEl('events');
  const doc = {
    addEventListener: (t: string, fn: Listener) => events.addEventListener(t, fn),
    removeEventListener: (t: string, fn: Listener) => events.removeEventListener(t, fn),
    dispatch: (t: string, e?: unknown) => events.dispatch(t, e),
    documentElement: new FakeEl('html'),
    title: '',
    createElement: (tag: string) => new FakeEl(tag),
    createElementNS: (_ns: string, tag: string) => new FakeEl(tag),
  };
  (globalThis as { document?: unknown }).document = doc;
  return {
    doc,
    restore: () => {
      delete (globalThis as { document?: unknown }).document;
    },
  };
}
