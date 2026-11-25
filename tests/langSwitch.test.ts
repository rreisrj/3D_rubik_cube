import { describe, expect, it, vi } from 'vitest';
import { switchLanguage } from '../src/ui/langSwitch';

describe('switchLanguage', () => {
  it('encerra a aula, descarta, atualiza textos, monta de novo e foca, nessa ordem', () => {
    const calls: string[] = [];
    const newDispose = vi.fn();
    const dispose = switchLanguage({
      exitLesson: () => calls.push('exitLesson'),
      disposeApp: () => calls.push('disposeApp'),
      applyStaticText: () => calls.push('applyStaticText'),
      mountApp: () => (calls.push('mountApp'), newDispose),
      focusActiveLangButton: () => calls.push('focus'),
    });
    expect(calls).toEqual(['exitLesson', 'disposeApp', 'applyStaticText', 'mountApp', 'focus']);
    expect(dispose).toBe(newDispose);
  });
});
