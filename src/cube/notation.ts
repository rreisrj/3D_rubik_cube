export type Face = 'U' | 'D' | 'L' | 'R' | 'F' | 'B';
export interface Move {
  face: Face;
  turns: 1 | 2 | 3; // 3 = anti-horário (')
}

const FACES = 'UDLRFB';
const TOKEN = /^([UDLRFB])(2|')?$/;

export function parseAlgorithm(text: string): Move[] {
  const trimmed = text.trim();
  if (trimmed === '') return [];
  return trimmed.split(/\s+/).map((tok) => {
    const m = TOKEN.exec(tok);
    if (!m || !FACES.includes(m[1])) throw new Error(`Movimento inválido: "${tok}"`);
    const turns = m[2] === "'" ? 3 : m[2] === '2' ? 2 : 1;
    return { face: m[1] as Face, turns };
  });
}

export function formatAlgorithm(moves: Move[]): string {
  return moves
    .map((m) => m.face + (m.turns === 2 ? '2' : m.turns === 3 ? "'" : ''))
    .join(' ');
}

export function invertAlgorithm(moves: Move[]): Move[] {
  return [...moves].reverse().map((m) => ({
    face: m.face,
    turns: (m.turns === 2 ? 2 : m.turns === 1 ? 3 : 1) as 1 | 2 | 3,
  }));
}
