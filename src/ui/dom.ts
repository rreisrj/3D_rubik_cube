/** Cria um elemento com classe e texto opcionais. */
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

/** Botão real (`type="button"`) com rótulo visível. */
export function button(label: string, cls = '', onClick?: () => void, signal?: AbortSignal): HTMLButtonElement {
  const b = el('button', cls, label);
  b.type = 'button';
  if (onClick) b.addEventListener('click', onClick, { signal });
  return b;
}
