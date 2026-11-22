import { describe, it, expect } from 'vitest';
import { formatTime } from '../src/ui/hud';

describe('formatTime', () => {
  it('formats mm:ss.t', () => {
    expect(formatTime(0)).toBe('00:00.0');
    expect(formatTime(59999)).toBe('00:59.9');
    expect(formatTime(600000)).toBe('10:00.0');
    expect(formatTime(-5)).toBe('00:00.0');
  });
});
