import {
  Color,
  PerspectiveCamera,
  PMREMGenerator,
  Raycaster,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
  DirectionalLight,
  HemisphereLight,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { Face, Move } from '../cube/notation';
import { applyMove, createSolved, type CubeState, type Vec3 } from '../cube/state';
import { CubeObject, cubieIndexAt, pickCell, turnAngle } from './cubeObject';
import { MoveQueue } from './moveQueue';
import { MoveListeners } from './moveListeners';

const easeInOut = (t: number): number => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

interface Running {
  move: Move;
  start: number;
  duration: number;
  done: () => void;
}

export class CubeView {
  readonly canvas: HTMLCanvasElement;
  onMoveDone: (m: Move) => void = () => {};

  private readonly container: HTMLElement;
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(38, 1, 0.1, 100);
  private readonly controls: OrbitControls;
  private readonly cube: CubeObject;
  private readonly raycaster = new Raycaster();
  private readonly queue: MoveQueue;
  private readonly listeners = new MoveListeners();
  private readonly durations = new Map<Move, number>();
  private readonly resizeObserver: ResizeObserver;
  private readonly onWindowResize = () => this.resize();
  private state: CubeState = createSolved();
  private speed = 280;
  private running: Running | null = null;
  private raf = 0;
  private envTarget: WebGLRenderTarget;

  constructor(container: HTMLElement) {
    this.container = container;
    this.renderer = new WebGLRenderer({ antialias: true });
    this.canvas = this.renderer.domElement;
    this.canvas.style.display = 'block';
    this.canvas.style.touchAction = 'none';
    container.appendChild(this.canvas);

    this.scene.background = new Color(0x0b1530);
    const pmrem = new PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    this.envTarget = pmrem.fromScene(room, 0.04);
    room.dispose();
    this.scene.environment = this.envTarget.texture;
    this.scene.environmentIntensity = 0.75;
    pmrem.dispose();
    this.scene.add(new HemisphereLight(0xffffff, 0x223355, 0.6));
    const key = new DirectionalLight(0xffffff, 1.4);
    key.position.set(4, 7, 5);
    this.scene.add(key);

    this.camera.position.set(4.6, 3.8, 5.6);
    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.enablePan = false;
    this.controls.enableDamping = true;
    this.controls.minDistance = 5;
    this.controls.maxDistance = 14;
    this.controls.rotateSpeed = 0.8;
    this.controls.saveState(); // vista padrão das aulas (resetCamera)

    this.cube = new CubeObject(this.state);
    this.scene.add(this.cube.root);

    this.queue = new MoveQueue(
      (m, done) => this.startMove(m, done),
      (m) => {
        this.onMoveDone(m);
        this.listeners.emit(m);
      },
    );

    window.addEventListener('resize', this.onWindowResize);
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();
    this.loop(performance.now());
  }

  /** Mostra o estado sem animação e descarta jogadas pendentes/em curso. */
  setState(s: CubeState): void {
    this.queue.reset();
    this.running = null;
    this.durations.clear();
    this.state = s;
    this.cube.sync(s);
  }

  /** Anima a jogada (180° e anti-horário são uma única volta). Ao fim chama `onMoveDone`. */
  enqueue(m: Move, opts?: { durationMs?: number }): void {
    // cópia: a mesma referência pode ser enfileirada mais de uma vez
    const copy: Move = { face: m.face, turns: m.turns };
    if (opts?.durationMs !== undefined) this.durations.set(copy, opts.durationMs);
    this.queue.enqueue(copy);
  }

  /** Ouvinte extra de jogadas concluídas (além de `onMoveDone`); devolve a função que o cancela. */
  addMoveListener(fn: (m: Move) => void): () => void {
    return this.listeners.add(fn);
  }

  setSpeed(ms: number): void {
    this.speed = Math.max(0, ms);
  }

  /** Acende a peça da célula (segundo o estado) ou apaga com null; com jogada em curso fica apagado. */
  setHover(cell: Vec3 | null): void {
    this.cube.setHighlight(cell && !this.running ? cubieIndexAt(this.state, cell) : null);
  }

  setOrbitEnabled(enabled: boolean): void {
    this.controls.enabled = enabled;
  }

  resize(): void {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (w === 0 || h === 0) return;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h, false);
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    this.camera.aspect = w / h;
    // em telas estreitas, afasta a câmera para o cubo caber
    // em telas baixas (tablet deitado/retrato curto), afasta também para o cubo ficar livre da barra
    this.camera.fov = w / h < 1 ? 38 / Math.max(w / h, 0.6) : 38 * Math.max(1, 680 / h);
    this.camera.updateProjectionMatrix();
  }

  /** Face e peça sob o ponteiro (coordenadas de tela), ou null se o ponteiro estiver no fundo. */
  pick(clientX: number, clientY: number): { face: Face; pos: Vec3; worldNormal: Vec3 } | null {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    const ndc = new Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.camera.updateMatrixWorld();
    this.raycaster.setFromCamera(ndc, this.camera);
    // caixa fixa, não as peças: um toque numa camada ainda girando (2º U de um U2, U logo após R) vale
    return pickCell(this.raycaster.ray);
  }

  /** Volta a câmera para a vista inicial (verde na frente, amarelo em cima), sem inércia residual. */
  resetCamera(): void {
    const damping = this.controls.enableDamping;
    this.controls.enableDamping = false;
    // o 1º reset ainda aplica (e zera) a inércia da órbita; o 2º fixa a pose exata
    this.controls.reset();
    this.controls.reset();
    this.controls.enableDamping = damping;
  }

  /** Direção em tela (px, y para baixo) de um vetor unitário do mundo, medida em torno do centro do cubo. */
  worldDirToScreen(dir: Vec3): [number, number] {
    const rect = this.canvas.getBoundingClientRect();
    this.camera.updateMatrixWorld();
    const proj = (v: Vector3): [number, number] => {
      const p = v.clone().project(this.camera);
      return [((p.x + 1) / 2) * rect.width, ((1 - p.y) / 2) * rect.height];
    };
    const a = proj(new Vector3(0, 0, 0));
    const b = proj(new Vector3(...dir));
    return [b[0] - a[0], b[1] - a[1]];
  }

  dispose(): void {
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.onWindowResize);
    this.resizeObserver.disconnect();
    this.controls.dispose();
    this.cube.dispose();
    this.envTarget.dispose();
    this.renderer.dispose();
    this.canvas.remove();
  }

  private startMove(m: Move, done: () => void): void {
    const duration = this.durations.get(m) ?? this.speed;
    this.durations.delete(m);
    this.cube.beginTurn(m, this.state);
    this.running = { move: m, start: performance.now(), duration, done };
    this.cube.setTurnAngle(0);
    if (duration <= 0) this.finishMove();
  }

  private finishMove(): void {
    const r = this.running;
    if (!r) return;
    this.running = null;
    // estado = fonte da verdade: fixa todas as peças a partir do novo CubeState
    this.state = applyMove(this.state, r.move);
    this.cube.sync(this.state);
    r.done(); // a fila chama onMoveDone (em ordem) e só então inicia a próxima
  }

  private loop = (now: number): void => {
    this.raf = requestAnimationFrame(this.loop);
    const r = this.running;
    if (r) {
      const t = Math.max(0, Math.min(1, (now - r.start) / r.duration));
      this.cube.setTurnAngle(turnAngle(r.move) * easeInOut(t));
      if (t >= 1) this.finishMove();
    }
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  };
}
