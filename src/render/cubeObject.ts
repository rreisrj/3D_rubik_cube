import {
  Box3,
  BufferGeometry,
  Color,
  Group,
  Matrix4,
  Mesh,
  Object3D,
  MeshPhysicalMaterial,
  Ray,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Shape,
  ShapeGeometry,
  Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Face, Move } from '../cube/notation';
import { FACE_COLOR, type Color as StickerColor } from '../cube/net';
import { layerOf, type CubeState, type Vec3 } from '../cube/state';

// Parte 3D sem DOM nem renderer: peças, adesivos e transformações a partir do CubeState.
const BODY = 0.97;
const STICKER = 0.8;
const STICKER_OFFSET = BODY / 2 + 0.004;
/** Sobreposição do destaque: caixa um pouco maior que os adesivos (que ficam a 0,489 do centro). */
const HIGHLIGHT_SIZE = 1.024;
const HIGHLIGHT_OPACITY = 0.34;

export const STICKER_HEX: Record<StickerColor, number> = {
  W: 0xf5f5f5,
  Y: 0xffd500,
  G: 0x009b48,
  R: 0xb71234,
  B: 0x0046ad,
  O: 0xff5800,
};

const FACE_NORMAL: Record<Face, Vec3> = {
  R: [1, 0, 0],
  L: [-1, 0, 0],
  U: [0, 1, 0],
  D: [0, -1, 0],
  F: [0, 0, 1],
  B: [0, 0, -1],
};

export function faceFromNormal(n: Vec3): Face | undefined {
  return (Object.keys(FACE_NORMAL) as Face[]).find((f) => FACE_NORMAL[f].every((v, i) => v === n[i]));
}

/** Caixa fixa do cubo inteiro (a raiz do cubo nunca gira; só as camadas). */
const PROXY_HALF = 1.5;
const PROXY_BOX = new Box3(new Vector3(-PROXY_HALF, -PROXY_HALF, -PROXY_HALF), new Vector3(PROXY_HALF, PROXY_HALF, PROXY_HALF));

export interface PickedCell {
  face: Face;
  pos: Vec3;
  worldNormal: Vec3;
}

/**
 * Face e célula (peça) sob o raio, contra a caixa fixa do cubo (±1,5), e não contra as peças:
 * assim um toque numa camada que ainda está girando não se perde (a célula é a da grade fixa).
 * A face vem da normal da caixa no ponto de entrada; a célula, do ponto arredondado e limitado a ±1.
 */
export function pickCell(ray: Ray): PickedCell | null {
  const hit = ray.intersectBox(PROXY_BOX, new Vector3());
  if (!hit) return null;
  const c = [hit.x, hit.y, hit.z];
  let axis = 0;
  for (let i = 1; i < 3; i++) if (Math.abs(c[i]) > Math.abs(c[axis])) axis = i;
  const worldNormal: Vec3 = [0, 0, 0];
  worldNormal[axis] = c[axis] >= 0 ? 1 : -1;
  const pos = c.map((v) => Math.max(-1, Math.min(1, Math.round(v))) + 0) as Vec3;
  pos[axis] = worldNormal[axis];
  const face = faceFromNormal(worldNormal);
  return face ? { face, pos, worldNormal } : null;
}

/** Ângulo (rad) em torno do eixo positivo da camada, no sentido do estado. 2 = 180°, 3 = -90° (uma só volta). */
export function turnAngle(m: Move): number {
  const { sign } = layerOf(m.face);
  const quarters = m.turns === 3 ? -1 : m.turns;
  return sign * quarters * (Math.PI / 2);
}

function roundedRect(size: number, r: number): Shape {
  const h = size / 2;
  const s = new Shape();
  s.moveTo(-h + r, -h);
  s.lineTo(h - r, -h);
  s.quadraticCurveTo(h, -h, h, -h + r);
  s.lineTo(h, h - r);
  s.quadraticCurveTo(h, h, h - r, h);
  s.lineTo(-h + r, h);
  s.quadraticCurveTo(-h, h, -h, h - r);
  s.lineTo(-h, -h + r);
  s.quadraticCurveTo(-h, -h, -h + r, -h);
  return s;
}

/** Índice do cubie cuja posição atual é a célula, ou null se nenhum (fora da grade ou centro oculto). */
export function cubieIndexAt(state: CubeState, cell: Vec3): number | null {
  const i = state.cubies.findIndex((c) => c.pos[0] === cell[0] && c.pos[1] === cell[1] && c.pos[2] === cell[2]);
  return i < 0 ? null : i;
}

export interface StickerInfo {
  pos: Vec3;
  normal: Vec3;
  color: StickerColor;
}

export class CubeObject {
  readonly root = new Group();
  /** Uma peça por cubie do estado, no mesmo índice de `state.cubies`. */
  readonly pieces: Group[] = [];
  readonly stickerMeshes: Mesh[] = [];
  readonly stickerSet = new Set<Object3D>();
  /** Uma sobreposição clara por peça (mesmo índice de `pieces`); só a da peça destacada fica visível. */
  readonly highlights: Mesh[] = [];
  private readonly pivot = new Group();
  private moving: Group[] = [];
  private readonly geoms: BufferGeometry[] = [];
  private readonly mats: Array<MeshStandardMaterial | MeshPhysicalMaterial | MeshBasicMaterial> = [];

  constructor(initial: CubeState) {
    const bodyGeo = new RoundedBoxGeometry(BODY, BODY, BODY, 3, 0.09);
    const stickerGeo = new ShapeGeometry(roundedRect(STICKER, 0.1), 6);
    const bodyMat = new MeshStandardMaterial({ color: 0x1b1e26, roughness: 0.55, metalness: 0.05 });
    const stickerMats = {} as Record<StickerColor, MeshPhysicalMaterial>;
    for (const c of Object.keys(STICKER_HEX) as StickerColor[]) {
      stickerMats[c] = new MeshPhysicalMaterial({
        color: new Color(STICKER_HEX[c]),
        roughness: 0.28,
        clearcoat: 1,
        clearcoatRoughness: 0.12,
      });
    }
    // destaque: material e geometria próprios (os das peças são compartilhados e não são tocados).
    // Branco translúcido sem iluminação: clareia o corpo escuro (contorno) e todo adesivo, até o branco.
    const hlGeo = new RoundedBoxGeometry(HIGHLIGHT_SIZE, HIGHLIGHT_SIZE, HIGHLIGHT_SIZE, 3, 0.1);
    const hlMat = new MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: HIGHLIGHT_OPACITY,
      depthWrite: false,
      toneMapped: false,
    });
    this.geoms.push(bodyGeo, stickerGeo, hlGeo);
    this.mats.push(bodyMat, ...Object.values(stickerMats), hlMat);

    this.root.add(this.pivot);
    for (const cubie of initial.cubies) {
      const piece = new Group();
      piece.add(new Mesh(bodyGeo, bodyMat));
      for (let axis = 0; axis < 3; axis++) {
        const s = cubie.home[axis];
        if (s === 0) continue;
        // face de origem da peça nesse eixo (as cores nunca mudam: só a pose)
        const face = (['R', 'U', 'F'] as const)[axis];
        const home = s > 0 ? face : ({ R: 'L', U: 'D', F: 'B' } as const)[face];
        const color = FACE_COLOR[home];
        const mesh = new Mesh(stickerGeo, stickerMats[color]);
        const n = new Vector3(...FACE_NORMAL[home]);
        mesh.position.copy(n).multiplyScalar(STICKER_OFFSET);
        mesh.lookAt(n.clone().multiplyScalar(2)); // normal do plano (+z) aponta para fora
        mesh.userData = { normal: FACE_NORMAL[home], color };
        piece.add(mesh);
        this.stickerMeshes.push(mesh);
        this.stickerSet.add(mesh);
      }
      const hl = new Mesh(hlGeo, hlMat);
      hl.visible = false;
      hl.renderOrder = 1;
      piece.add(hl);
      this.highlights.push(hl);
      this.pieces.push(piece);
      this.root.add(piece);
    }
    this.sync(initial);
  }

  /** Acende só a sobreposição da peça `index` (null ou fora da faixa: nenhuma). */
  setHighlight(index: number | null): void {
    this.highlights.forEach((h, i) => {
      h.visible = i === index;
    });
  }

  /** Posiciona todas as peças exatamente como o estado manda; cancela qualquer giro em curso. */
  sync(state: CubeState): void {
    this.endTurn();
    this.setHighlight(null);
    state.cubies.forEach((c, i) => {
      const p = this.pieces[i];
      p.position.set(...c.pos);
      // rot leva vetor local -> mundo (mesma convenção de mulVec em state.ts)
      const m = new Matrix4().set(
        c.rot[0][0], c.rot[0][1], c.rot[0][2], 0,
        c.rot[1][0], c.rot[1][1], c.rot[1][2], 0,
        c.rot[2][0], c.rot[2][1], c.rot[2][2], 0,
        0, 0, 0, 1,
      );
      p.quaternion.setFromRotationMatrix(m);
      p.updateMatrix();
    });
  }

  /** Agrupa as peças da camada da jogada (segundo o estado ANTES da jogada) num pivô na origem. */
  beginTurn(m: Move, before: CubeState): void {
    this.endTurn();
    this.setHighlight(null);
    const { axis, indices } = layerOf(m.face);
    this.pivot.rotation.set(0, 0, 0);
    before.cubies.forEach((c, i) => {
      if ((indices as number[]).includes(c.pos[axis])) {
        this.pivot.add(this.pieces[i]);
        this.moving.push(this.pieces[i]);
      }
    });
    this.pivotAxis = axis;
  }
  private pivotAxis = 0;

  isMoving(piece: Object3D): boolean {
    return this.moving.includes(piece as Group);
  }

  setTurnAngle(angle: number): void {
    const r = this.pivot.rotation;
    r.set(0, 0, 0);
    if (this.pivotAxis === 0) r.x = angle;
    else if (this.pivotAxis === 1) r.y = angle;
    else r.z = angle;
  }

  /** Devolve as peças ao root conservando a pose atual. */
  endTurn(): void {
    if (!this.moving.length) return;
    this.pivot.updateMatrixWorld(true);
    for (const p of this.moving) this.root.attach(p);
    this.moving = [];
    this.pivot.rotation.set(0, 0, 0);
  }

  /** Lê os adesivos como estão na cena (posição e normal em coordenadas de mundo do cubo). */
  readStickers(): StickerInfo[] {
    this.root.updateMatrixWorld(true);
    const v = new Vector3();
    return this.stickerMeshes.map((m) => {
      const piece = m.parent!;
      const wn = new Vector3(...(m.userData.normal as Vec3)).transformDirection(piece.matrixWorld);
      piece.getWorldPosition(v);
      return {
        pos: [Math.round(v.x), Math.round(v.y), Math.round(v.z)] as Vec3,
        normal: [Math.round(wn.x), Math.round(wn.y), Math.round(wn.z)] as Vec3,
        color: m.userData.color as StickerColor,
      };
    });
  }

  dispose(): void {
    this.geoms.forEach((g) => g.dispose());
    this.mats.forEach((m) => m.dispose());
  }
}
