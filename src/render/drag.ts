import type { Face, Move, MoveName } from '../cube/notation';
import type { Vec3 } from '../cube/state';

/** Parte da CubeView usada pelo arrasto (permite testar com um falso). */
export interface DragView {
  canvas: HTMLCanvasElement;
  pick(x: number, y: number): { face: Face; pos: Vec3; worldNormal: Vec3 } | null;
  setOrbitEnabled(enabled: boolean): void;
  worldDirToScreen(dir: Vec3): [number, number];
  /** Destaque da peça na célula (null apaga). Opcional: falsos de teste podem omitir. */
  setHover?(cell: Vec3 | null): void;
}

/** Arrasto mínimo (em unidades do mundo; uma peça mede 1) para valer como jogada. */
export const DRAG_MIN_WORLD = 0.2;
/** Arrasto mínimo em pixels antes de decidir a jogada. */
const DRAG_MIN_PX = 12;

const NORMALS: Record<Face, Vec3> = {
  U: [0, 1, 0],
  D: [0, -1, 0],
  R: [1, 0, 0],
  L: [-1, 0, 0],
  F: [0, 0, 1],
  B: [0, 0, -1],
};
/** Fatia de cada eixo de giro (0=x -> M, 1=y -> E, 2=z -> S) e o sinal do eixo em que ela é horária. */
const SLICE_OF_AXIS: Record<number, MoveName> = { 0: 'M', 1: 'E', 2: 'S' };
const SLICE_SIGN: Record<string, number> = { M: 1, E: 1, S: -1 };
const FACE_OF_AXIS: Record<number, [Face, Face]> = { 0: ['L', 'R'], 1: ['D', 'U'], 2: ['B', 'F'] };

/**
 * Lógica pura. `face` = face tocada, `hitCubiePos` = posição da peça tocada,
 * `dragDir` = arrasto em coordenadas do mundo. Só conta o componente no plano
 * da face; o eixo dominante escolhe a direção. Camada do meio -> fatia M/E/S;
 * arrasto curto ou fora da face -> null.
 */
export function moveFromDrag(
  face: Face,
  hitCubiePos: Vec3,
  dragDir: Vec3,
  minWorld: number = DRAG_MIN_WORLD,
): Move | null {
  const n = NORMALS[face];
  const nAxis = n[0] !== 0 ? 0 : n[1] !== 0 ? 1 : 2;
  // projeta no plano da face e escolhe o eixo dominante
  let dAxis = -1;
  let best = 0;
  for (let i = 0; i < 3; i++) {
    if (i === nAxis) continue;
    if (Math.abs(dragDir[i]) > best) {
      best = Math.abs(dragDir[i]);
      dAxis = i;
    }
  }
  if (dAxis < 0 || best <= 0 || best < minWorld) return null;
  const d: Vec3 = [0, 0, 0];
  d[dAxis] = Math.sign(dragDir[dAxis]);
  // eixo de rotação k = n x d (movimento da peça tocada = k x n = d)
  const k: Vec3 = [
    n[1] * d[2] - n[2] * d[1],
    n[2] * d[0] - n[0] * d[2],
    n[0] * d[1] - n[1] * d[0],
  ];
  const kAxis = k[0] !== 0 ? 0 : k[1] !== 0 ? 1 : 2;
  const layer = hitCubiePos[kAxis];
  const kSign = k[kAxis];
  if (layer === 0) {
    const name = SLICE_OF_AXIS[kAxis];
    return { face: name, turns: kSign === SLICE_SIGN[name] ? 1 : 3 };
  }
  if (layer !== 1 && layer !== -1) return null;
  // horário visto de fora = rotação à direita em torno de -normal da camada
  const clockwise = kSign === -layer;
  return { face: FACE_OF_AXIS[kAxis][layer === 1 ? 1 : 0], turns: clockwise ? 1 : 3 };
}

/**
 * Liga o arrasto (mouse/toque) sobre o cubo; arrastar o fundo continua girando a câmera.
 * `cubeTap` devolvendo uma função (cubo travado no "Ver exemplo"): o arrasto que começa no cubo também gira a
 * câmera, e apertar e soltar no cubo sem passar do limiar chama essa função.
 */
export function attachDrag(
  view: DragView,
  onMove: (m: Move) => void,
  isLocked: () => boolean = () => false,
  cubeTap: () => (() => void) | null = () => null,
): () => void {
  const canvas = view.canvas;
  const prevTouchAction = canvas.style.touchAction;
  canvas.style.touchAction = 'none';
  let active: {
    id: number;
    x: number;
    y: number;
    face: Face;
    pos: Vec3;
    normal: Vec3;
    consumed: boolean;
  } | null = null;
  /** Possível toque no cubo (modo `cubeTap`); a órbita segue ligada. */
  let tapping: { id: number; x: number; y: number; fn: () => void; moved: boolean } | null = null;

  const trackTap = (e: PointerEvent): void => {
    if (tapping && e.pointerId === tapping.id && Math.hypot(e.clientX - tapping.x, e.clientY - tapping.y) >= DRAG_MIN_PX)
      tapping.moved = true;
  };

  // entrada travada (aula em demonstração): o destaque sugeriria uma interação que a jogada rejeitaria
  const hover = (cell: Vec3 | null) => view.setHover?.(cell && isLocked() ? null : cell);

  const finish = () => {
    active = null;
    tapping = null;
    hover(null);
    view.setOrbitEnabled(true);
  };

  const onDown = (e: PointerEvent) => {
    if (tapping) {
      if (e.pointerId !== tapping.id) tapping.moved = true; // segundo dedo: é zoom, não toque
      return;
    }
    if (active || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const hit = view.pick(e.clientX, e.clientY);
    if (!hit) {
      hover(null); // fundo: órbita da câmera
      return;
    }
    const fn = cubeTap();
    if (fn) {
      hover(null);
      tapping = { id: e.pointerId, x: e.clientX, y: e.clientY, fn, moved: false };
      return;
    }
    hover(hit.pos); // a peça agarrada fica acesa durante o arrasto
    active = { id: e.pointerId, x: e.clientX, y: e.clientY, face: hit.face, pos: hit.pos, normal: hit.worldNormal, consumed: false };
    view.setOrbitEnabled(false);
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      /* ponteiro sintético sem captura */
    }
  };

  const decide = (e: PointerEvent): void => {
    if (!active || active.consumed) return;
    const dx = e.clientX - active.x;
    const dy = e.clientY - active.y;
    if (Math.hypot(dx, dy) < DRAG_MIN_PX) return;
    const n = active.normal;
    const tangents = ([[1, 0, 0], [0, 1, 0], [0, 0, 1]] as Vec3[]).filter(
      (a) => a[0] * n[0] + a[1] * n[1] + a[2] * n[2] === 0,
    );
    const [t1, t2] = tangents;
    const s1 = view.worldDirToScreen(t1);
    const s2 = view.worldDirToScreen(t2);
    // resolve (dx,dy) = c1*s1 + c2*s2
    const det = s1[0] * s2[1] - s1[1] * s2[0];
    if (Math.abs(det) < 1e-3) return;
    const c1 = (dx * s2[1] - dy * s2[0]) / det;
    const c2 = (s1[0] * dy - s1[1] * dx) / det;
    const world: Vec3 = [0, 1, 2].map((i) => c1 * t1[i] + c2 * t2[i]) as Vec3;
    const { face, pos } = active;
    // gesto consumido; a órbita só volta quando soltar/cancelar
    active.consumed = true;
    hover(null); // a camada vai girar: apaga antes da jogada
    const m = moveFromDrag(face, pos, world, 0); // limiar já aplicado em pixels
    if (m) onMove(m);
  };

  const onMovePtr = (e: PointerEvent) => {
    if (tapping) {
      trackTap(e);
      return;
    }
    if (active) {
      if (e.pointerId === active.id) decide(e);
      return;
    }
    // sem gesto em curso: só o mouse tem "passar por cima" (no toque, só durante o toque)
    // com um botão apertado sobre o fundo o usuário está orbitando a câmera: sem destaque
    if (e.pointerType === 'mouse' && !e.buttons) hover(view.pick(e.clientX, e.clientY)?.pos ?? null);
  };
  const onLeave = (e: PointerEvent) => {
    // outro dedo saindo não apaga a peça agarrada pelo dedo ativo
    if (active && e.pointerId !== active.id) return;
    hover(null);
  };
  const onUp = (e: PointerEvent) => {
    if (tapping) {
      if (e.pointerId !== tapping.id) return;
      trackTap(e);
      const { fn, moved } = tapping;
      tapping = null;
      // a aula pode ter mudado entre apertar e soltar: só vale o toque da mesma aula, solto sobre o cubo
      if (!moved && cubeTap() === fn && view.pick(e.clientX, e.clientY)) fn();
      return;
    }
    if (!active || e.pointerId !== active.id) return;
    decide(e);
    finish(); // solto sem arrasto suficiente: nada gira
  };
  const onCancel = (e: PointerEvent) => {
    if (tapping && e.pointerId === tapping.id) tapping = null;
    if (active && e.pointerId === active.id) finish();
  };

  // captura: roda antes do OrbitControls (que lê `enabled` no pointerdown do mesmo canvas)
  canvas.addEventListener('pointerdown', onDown, { capture: true });
  canvas.addEventListener('pointermove', onMovePtr);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onCancel);
  canvas.addEventListener('lostpointercapture', onCancel);
  canvas.addEventListener('pointerleave', onLeave);
  return () => {
    canvas.removeEventListener('pointerdown', onDown, { capture: true });
    canvas.removeEventListener('pointermove', onMovePtr);
    canvas.removeEventListener('pointerup', onUp);
    canvas.removeEventListener('pointercancel', onCancel);
    canvas.removeEventListener('lostpointercapture', onCancel);
    canvas.removeEventListener('pointerleave', onLeave);
    finish();
    canvas.style.touchAction = prevTouchAction;
  };
}

const KEY_MOVES = 'rludfbmesxyz';

/** Tecla -> jogada (Shift = anti-horário). Ctrl/Meta/Alt, repetição e outras teclas -> null. */
export function moveFromKey(e: {
  key: string;
  shiftKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  repeat?: boolean;
}): Move | null {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return null;
  if (e.key.length !== 1) return null;
  const k = e.key.toLowerCase();
  if (!KEY_MOVES.includes(k)) return null;
  const name = ('xyz'.includes(k) ? k : k.toUpperCase()) as MoveName;
  return { face: name, turns: e.shiftKey ? 3 : 1 };
}

interface KeyTargetLike {
  tagName?: string;
  isContentEditable?: boolean;
  type?: string;
}

const NON_TEXT_INPUTS = ['checkbox', 'radio', 'button', 'range'];

/** Liga o teclado; ignora o que é digitado em campos de formulário. Devolve o descarte. */
export function attachKeys(target: Document | HTMLElement, onMove: (m: Move) => void): () => void {
  const handler = (ev: Event) => {
    const e = ev as KeyboardEvent;
    const t = e.target as KeyTargetLike | null;
    const tag = t?.tagName?.toUpperCase();
    if (tag === 'TEXTAREA' || t?.isContentEditable) return;
    if (tag === 'INPUT' && !NON_TEXT_INPUTS.includes((t?.type ?? 'text').toLowerCase())) return;
    const m = moveFromKey(e);
    if (!m) return;
    e.preventDefault();
    onMove(m);
  };
  target.addEventListener('keydown', handler);
  return () => target.removeEventListener('keydown', handler);
}
