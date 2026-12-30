/**
 * Imperative Three.js controller for the 3D chess board.
 *
 * The original `test/3D-Chess-Game` demo is a page-wide script with global
 * mutable state. This port keeps the same asset pipeline (GLB + KTX2 + EXR)
 * and the same GSAP-driven feel, but owns everything inside a class tied to
 * one container, so React can mount/unmount it safely. It knows nothing of the
 * rules: `show()` gives it the view of `ChessMatch`, `onSquare` tells what was
 * touched.
 */

import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { EXRLoader } from "three/addons/loaders/EXRLoader.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { KTX2Loader } from "three/addons/loaders/KTX2Loader.js";
import gsap from "gsap";

import {
  fitCamera,
  pullOf,
  type FreeArea,
} from "@/components/game-frame/free-area";
import type { ChessView } from "../chess-match";
import type { ChessColor, ChessMoveRecord } from "../types";

export interface ChessSceneOptions {
  onProgress?: (progress: number) => void;
  onReady?: () => void;
  /** A square, or the piece on it, was touched. */
  onSquare?: (square: string) => void;
  /** The 3D cannot be shown, or the browser stopped it. */
  onError?: (error: unknown) => void;
}

type ColorName = "White" | "Black";

/** FEN piece letters → GLB node names (registered as `userData.Name`). */
const PIECE_NAMES: Record<string, string> = {
  p: "Pawn",
  n: "Knight",
  b: "Bishop",
  r: "Rook",
  q: "Queen",
  k: "King",
};

interface PieceUserData {
  NowAt: string;
  StartAt: string;
  color: ColorName;
  Name: string;
  MainPosition: THREE.Vector3;
  MainScale: THREE.Vector3;
  MainRotation: THREE.Euler;
}

type Piece3D = THREE.Object3D & { userData: PieceUserData };

const TEXTURES = {
  Floor: "/chess/textures/Background.ktx2",
  Black: "/chess/textures/BlackPiece.ktx2",
  Others: "/chess/textures/Others.ktx2",
  Square: "/chess/textures/TheSquares.ktx2",
  Tables: "/chess/textures/TheWoods.ktx2",
  White: "/chess/textures/WhitePicese.ktx2",
  TheFlowers: "/chess/textures/SideItemsGrass.ktx2",
  SideItems: "/chess/textures/NewSideItems.ktx2",
} as const;

const GLB_URL = "/chess/ChessGLB.glb";
const HDR_URL = "/chess/TheHdr.exr";

function squareSuffix(name: string): string | null {
  const match = /([a-h][1-8])$/.exec(name);
  return match ? match[1] : null;
}

function colorNameOf(color: ChessColor): ColorName {
  return color === "w" ? "White" : "Black";
}

function materialOf(object: THREE.Object3D): THREE.Material | null {
  const material = (object as THREE.Mesh).material;
  if (!material) return null;
  return Array.isArray(material) ? material[0] : material;
}

function colorMaterialOf(object: THREE.Object3D): THREE.MeshStandardMaterial | null {
  const material = materialOf(object);
  return material instanceof THREE.MeshStandardMaterial ? material : null;
}

function disposeMaterial(material: THREE.Material, disposedTextures: Set<THREE.Texture>): void {
  const record = material as THREE.Material & Record<string, unknown>;
  for (const value of Object.values(record)) {
    if (value instanceof THREE.Texture && !disposedTextures.has(value)) {
      disposedTextures.add(value);
      value.dispose();
    }
  }
  material.dispose();
}

/** Narrower than this, the camera steps back to keep the whole board. */
const MIN_ASPECT = 0.96;
const BOARD_CENTRE = [0, 0, 0] as const;
/** 62 degrees above the board. White pieces are at negative z in the model. */
const CAMERA = { y: 0.75, z: -0.4 };

/** Tints over the textures, and a light of their own: ivory, black, lighter squares. */
const PIECE_TINT: Record<ColorName, [number, number, number]> = {
  White: [2.9, 3.3, 4],
  Black: [1.3, 1.3, 1.4],
};
const PIECE_GLOW: Record<ColorName, number> = { White: 0x8a8272, Black: 0x14151a };
const LIGHT_SQUARE: [number, number, number] = [1.35, 1.85, 2.3];
const DARK_SQUARE: [number, number, number] = [1.7, 1.7, 1.7];
/** The board is a little larger than the room left by the frame, and higher on a wide screen. */
const ZOOM = 1.07;
const RAISED = 0.13;

const YELLOW = 0xffd54a;
const RED = 0xe23a2b;
const GREEN = 0x12a35a;

export class ChessScene {
  private readonly container: HTMLElement;
  private readonly options: ChessSceneOptions;

  private renderer: THREE.WebGLRenderer | null = null;
  private readonly scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera | null = null;
  private freeArea: FreeArea | null = null;
  private controls: OrbitControls | null = null;
  private model: THREE.Group | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private frameId: number | null = null;
  private disposed = false;
  private mounted = false;
  private ready = false;

  /** What the match wants, and what the board shows. */
  private wanted: ChessView | null = null;
  private shown: ChessView | null = null;
  private viewSide: ChessColor = "w";
  private lifted: Piece3D | null = null;
  private litSquares: THREE.Object3D[] = [];
  private marks: THREE.Object3D[] = [];

  private pieces: Piece3D[] = [];
  private originalPieces: Piece3D[] = [];
  private promotedPieces: Piece3D[] = [];
  private squares = new Map<string, THREE.Object3D>();
  private storages: Record<ColorName, THREE.Object3D[]> = { White: [], Black: [] };
  private storageCursor: Record<ColorName, number> = { White: 0, Black: 0 };
  private basePieces = new Map<string, Piece3D>();
  private pickables: THREE.Object3D[] = [];
  private turnIndicators: { w: THREE.Object3D | null; b: THREE.Object3D | null } = {
    w: null,
    b: null,
  };

  private tweens: gsap.core.Tween[] = [];
  private cameraTween: gsap.core.Timeline | null = null;
  /** The board, its pieces and what is laid beside it. The table does not turn. */
  private readonly board = new THREE.Group();
  private pointerDown: { x: number; y: number; time: number } | null = null;
  private hovered: THREE.Object3D | null = null;

  private envTarget: THREE.WebGLRenderTarget | null = null;
  private pmrem: THREE.PMREMGenerator | null = null;
  private dracoLoader: DRACOLoader | null = null;
  private ktx2Loader: KTX2Loader | null = null;
  private gltfLoader: GLTFLoader | null = null;
  private textureCache = new Map<string, THREE.Texture>();

  constructor(container: HTMLElement, options: ChessSceneOptions = {}) {
    this.container = container;
    this.options = options;
  }

  async mount(): Promise<void> {
    if (this.mounted || this.disposed) return;
    this.mounted = true;

    try {
      this.setupRenderer();
      this.setupScene();
      this.attachEvents();
      this.startLoop();

      await this.loadEnvironment();
      if (this.disposed) return;

      await this.loadModel();
      if (this.disposed) return;

      this.ready = true;
      this.options.onProgress?.(1);
      this.options.onReady?.();

      if (this.wanted) this.show(this.wanted);
    } catch (error) {
      if (this.disposed) return;
      this.options.onError?.(error);
    }
  }

  /**
   * Shows the match. One more ply is a move to animate; any other change of
   * position lays the board again.
   */
  show(view: ChessView): void {
    this.wanted = view;
    if (!this.ready || this.disposed) return;
    const old = this.shown;
    this.shown = view;

    const sameGame = old?.epoch === view.epoch;
    if (sameGame && view.plies === old.plies + 1 && view.snapshot.lastMove) {
      this.animateMove(view.snapshot.lastMove);
    } else if (!sameGame || view.plies !== old.plies) {
      this.layout(view);
    }

    this.light(view);
    if (!old || old.snapshot.turn !== view.snapshot.turn || !sameGame) {
      this.setTurnIndicator(view.snapshot.isGameOver ? null : view.snapshot.turn);
    }
    if (view.side !== this.viewSide) this.setView(view.side);
    if (view.ended && !(sameGame && old.ended)) this.celebrate(view.snapshot.winner);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.ready = false;

    this.stopLoop();

    this.killTweens();
    this.cameraTween?.kill();
    this.clearMarks();

    document.removeEventListener("visibilitychange", this.handleVisibilityChange);
    this.canvas?.removeEventListener("pointerdown", this.handlePointerDown);
    this.canvas?.removeEventListener("pointerup", this.handlePointerUp);
    this.canvas?.removeEventListener("pointermove", this.handlePointerMove);
    this.canvas?.removeEventListener("pointerleave", this.handlePointerLeave);
    this.canvas?.removeEventListener("contextmenu", this.handleContextMenu);
    this.canvas?.removeEventListener("webglcontextlost", this.handleContextLost);

    this.resizeObserver?.disconnect();
    this.resizeObserver = null;

    this.controls?.dispose();
    this.controls = null;

    if (this.canvas?.parentElement === this.container) {
      this.container.removeChild(this.canvas);
    }
    this.canvas = null;

    const disposedTextures = new Set<THREE.Texture>();
    this.scene.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.geometry?.dispose();
      const material = mesh.material;
      if (!material) return;
      if (Array.isArray(material)) {
        for (const item of material) disposeMaterial(item, disposedTextures);
      } else {
        disposeMaterial(material, disposedTextures);
      }
    });

    this.textureCache.forEach((texture) => texture.dispose());
    this.textureCache.clear();
    this.envTarget?.dispose();
    this.envTarget = null;
    this.pmrem?.dispose();
    this.pmrem = null;

    this.ktx2Loader?.dispose();
    this.ktx2Loader = null;
    this.dracoLoader?.dispose();
    this.dracoLoader = null;
    this.gltfLoader = null;

    this.renderer?.dispose();
    this.renderer?.forceContextLoss();
    this.renderer = null;

    this.scene.clear();
    this.pieces = [];
    this.originalPieces = [];
    this.promotedPieces = [];
    this.squares.clear();
    this.storages = { White: [], Black: [] };
    this.basePieces.clear();
    this.pickables = [];
  }

  // -------------------------------------------------------------------------
  // Setup
  // -------------------------------------------------------------------------

  private setupRenderer(): void {
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.toneMappingExposure = 2.5;
    renderer.domElement.style.display = "block";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.touchAction = "none";
    renderer.domElement.setAttribute("aria-label", "Échiquier 3D interactif");
    renderer.domElement.setAttribute("role", "img");

    this.container.appendChild(renderer.domElement);
    this.renderer = renderer;
    this.canvas = renderer.domElement;

    this.camera = new THREE.PerspectiveCamera(45, width / height, 0.02, 100);
    // The GLB contains a whole room: the board itself is only ~0.48 world
    // units wide. Framing it from the original demo's room-wide distance made
    // the board a miniature. Start close to the board, from the white side
    // (the model is rotated 180°, so White lives at negative z).
    this.camera.position.set(0, CAMERA.y, CAMERA.z);
    this.camera.lookAt(0, 0, 0);

    const controls = new OrbitControls(this.camera, renderer.domElement);
    controls.target.set(0, 0, 0);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.minPolarAngle = 0;
    controls.maxPolarAngle = Math.PI / 2 - 0.29;
    controls.minDistance = 0.35;
    // Room for the step back of a narrow screen.
    controls.maxDistance = 4;
    controls.zoomSpeed = 2;
    controls.update();
    this.controls = controls;

    this.resize();
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.container);
  }

  private setupScene(): void {
    this.scene.background = new THREE.Color(0x7692e7);

    const ambient = new THREE.AmbientLight(0xffe4b6, 0.5);
    this.scene.add(ambient);

    const directional = new THREE.DirectionalLight(0xffe4b6, 1);
    directional.position.set(18.13, 15.78, 17.95);
    this.scene.add(directional);
  }

  private attachEvents(): void {
    if (!this.canvas) return;
    this.canvas.addEventListener("pointerdown", this.handlePointerDown);
    this.canvas.addEventListener("pointerup", this.handlePointerUp);
    this.canvas.addEventListener("pointermove", this.handlePointerMove);
    this.canvas.addEventListener("pointerleave", this.handlePointerLeave);
    this.canvas.addEventListener("contextmenu", this.handleContextMenu);
    this.canvas.addEventListener("webglcontextlost", this.handleContextLost);
    document.addEventListener("visibilitychange", this.handleVisibilityChange);
  }

  private resize(): void {
    if (!this.renderer || !this.camera) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(width, height, false);
    if (this.freeArea) {
      const area = this.freeArea;
      const raised = area.width > area.height * MIN_ASPECT ? area.height * RAISED : 0;
      this.camera.zoom = ZOOM;
      fitCamera(
        this.camera,
        { ...area, top: area.top - raised },
        BOARD_CENTRE,
        MIN_ASPECT,
      );
      return;
    }
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  /** Where the frame of the page leaves room for the board. */
  setFreeArea(area: FreeArea): void {
    this.freeArea = area;
    this.resize();
  }

  private startLoop(): void {
    if (
      this.frameId !== null ||
      this.disposed ||
      document.hidden
    ) {
      return;
    }

    const loop = () => {
      this.frameId = null;
      if (this.disposed || document.hidden) return;
      this.frameId = requestAnimationFrame(loop);
      this.controls?.update();
      if (this.renderer && this.camera) {
        this.renderer.render(this.scene, this.camera);
      }
    };
    this.frameId = requestAnimationFrame(loop);
  }

  private stopLoop(): void {
    if (this.frameId !== null) {
      cancelAnimationFrame(this.frameId);
      this.frameId = null;
    }
  }

  private handleVisibilityChange = (): void => {
    if (document.hidden) this.stopLoop();
    else if (!this.disposed) this.startLoop();
  };

  // -------------------------------------------------------------------------
  // Loading
  // -------------------------------------------------------------------------

  private async loadEnvironment(): Promise<void> {
    if (!this.renderer) return;
    try {
      const texture = await new EXRLoader().loadAsync(HDR_URL);
      if (this.disposed) {
        texture.dispose();
        return;
      }
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const target = pmrem.fromEquirectangular(texture);
      this.scene.environment = target.texture;
      this.scene.background = target.texture;
      this.envTarget?.dispose();
      this.envTarget = target;
      this.pmrem?.dispose();
      this.pmrem = pmrem;
      texture.dispose();
    } catch (error) {
      console.warn("[chess] environment map unavailable", error);
    }
  }

  private async loadModel(): Promise<void> {
    if (!this.renderer) return;

    const manager = new THREE.LoadingManager();
    manager.onProgress = (_url, loaded, total) => {
      const ratio = total > 0 ? loaded / total : 0;
      this.options.onProgress?.(0.1 + ratio * 0.35);
    };

    this.dracoLoader = new DRACOLoader().setDecoderPath("/chess/draco/");
    this.ktx2Loader = new KTX2Loader()
      .setTranscoderPath("/chess/basis/")
      .detectSupport(this.renderer);

    this.gltfLoader = new GLTFLoader(manager).setDRACOLoader(this.dracoLoader);
    this.options.onProgress?.(0.08);

    const gltf = await this.gltfLoader.loadAsync(GLB_URL);
    if (this.disposed) {
      this.disposeLoadedObject(gltf.scene);
      return;
    }

    const model = gltf.scene;
    model.position.set(0, -1, 0);
    this.model = model;
    this.scene.add(model);
    this.board.add(
      ...model.children.filter(({ name }) => /^Chess|^[BW]Turn/.test(name)),
    );
    model.add(this.board);
    this.options.onProgress?.(0.45);

    const textureEntries: { mesh: THREE.Mesh; path: string }[] = [];

    model.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;

      const name = mesh.name;

      for (const [key, path] of Object.entries(TEXTURES)) {
        if (name.includes(key)) {
          textureEntries.push({ mesh, path });
          break;
        }
      }

      if (name.includes("BTurn") || name.includes("WTurn")) {
        this.saveTransform(mesh);
        const material = colorMaterialOf(mesh)?.clone();
        if (material) {
          material.color.setHex(0xefefef);
          mesh.material = material;
        }
        if (name.includes("WTurn")) this.turnIndicators.w = mesh;
        else this.turnIndicators.b = mesh;
        return;
      }

      if (name.includes("ChessBack")) {
        const material = colorMaterialOf(mesh)?.clone();
        if (material) {
          material.color.setHex(0x000000);
          mesh.material = material;
        }
        return;
      }

      if (name.includes("Piece")) {
        this.registerPiece(mesh);
        return;
      }

      if (name.includes("Square")) {
        this.registerSquare(mesh);
        return;
      }

      if (name.includes("BStorage") || name.includes("WStorage")) {
        const match = /^([BW])Storage(\d+)$/.exec(name);
        if (match) {
          const color = match[1] === "W" ? "White" : "Black";
          this.storages[color][Number(match[2])] = mesh;
        }
        return;
      }

      if (name.includes("Flower") || name.includes("vaze")) {
        this.saveTransform(mesh);
      }
    });

    await this.applyTextures(textureEntries);
    if (this.disposed) return;

    for (const piece of this.originalPieces) {
      const material = colorMaterialOf(piece);
      material?.color.setRGB(...PIECE_TINT[piece.userData.color]);
      material?.emissive.setHex(PIECE_GLOW[piece.userData.color]);
    }
    for (const [name, square] of this.squares) {
      const dark = (name.charCodeAt(0) + Number(name[1])) % 2 === 0;
      const material = colorMaterialOf(square);
      material?.color.setRGB(...(dark ? DARK_SQUARE : LIGHT_SQUARE));
      square.userData.originalColor = material?.color.clone();
    }

    this.pickables = [...this.squares.values(), ...this.pieces];
    this.setTurnIndicator("w", false);

    if (this.renderer && this.camera) {
      if (typeof this.renderer.compileAsync === "function") {
        await this.renderer.compileAsync(this.scene, this.camera);
      } else {
        this.renderer.compile(this.scene, this.camera);
      }
    }
    if (this.disposed) return;
    this.options.onProgress?.(1);
  }

  private async applyTextures(entries: { mesh: THREE.Mesh; path: string }[]): Promise<void> {
    if (!this.ktx2Loader || !this.renderer) return;

    const remaining = new Set(entries.map((entry) => entry.path));
    const total = Math.max(1, remaining.size);
    let done = 0;

    const loadOne = async (path: string) => {
      try {
        if (!this.textureCache.has(path)) {
          const texture = await this.ktx2Loader!.loadAsync(path);
          texture.colorSpace = THREE.SRGBColorSpace;
          texture.minFilter = THREE.LinearMipmapLinearFilter;
          texture.magFilter = THREE.LinearFilter;
          texture.anisotropy = Math.min(
            8,
            this.renderer?.capabilities.getMaxAnisotropy() ?? 1,
          );
          this.textureCache.set(path, texture);
        }
      } catch (error) {
        console.warn(`[chess] texture unavailable: ${path}`, error);
      } finally {
        done += 1;
        this.options.onProgress?.(0.45 + (done / total) * 0.5);
      }
    };

    await Promise.all([...remaining].map((path) => loadOne(path)));
    if (this.disposed) return;

    for (const { mesh, path } of entries) {
      const texture = this.textureCache.get(path);
      if (!texture) continue;
      this.applyMaterial(mesh, texture);
    }
  }

  private applyMaterial(mesh: THREE.Mesh, texture: THREE.Texture): void {
    const name = mesh.name;
    let roughness = 0.85;
    let metalness = 0;

    if (name.includes("Piece")) {
      roughness = 0.5;
    } else if (name.includes("Square")) {
      roughness = 0.95;
      metalness = 0;
    } else if (name.includes("Floor")) {
      roughness = 0.72;
      metalness = 0;
    } else if (name.includes("Tables") || name.includes("Table")) {
      roughness = 0.55;
      metalness = 0.05;
    }

    const material = new THREE.MeshStandardMaterial({
      map: texture,
      color: 0xffffff,
      roughness,
      metalness,
    });
    mesh.material = material;
    if (!mesh.geometry.attributes.normal) {
      mesh.geometry.computeVertexNormals();
    }
  }

  private registerPiece(mesh: THREE.Mesh): void {
    const name = mesh.name;
    const square = squareSuffix(name);
    const typeMatch = /Piece[_\s]([A-Za-z]+)[_\s]/.exec(name);
    if (!square || !typeMatch) return;

    const color: ColorName = name.startsWith("Black") ? "Black" : "White";
    const typeName = typeMatch[1];
    const piece = mesh as unknown as Piece3D;

    piece.userData.NowAt = square;
    piece.userData.StartAt = square;
    piece.userData.color = color;
    piece.userData.Name = typeName;
    this.saveTransform(piece);

    const key = `${color}_${typeName}`;
    if (!this.basePieces.has(key)) this.basePieces.set(key, piece);

    this.originalPieces.push(piece);
    this.pieces.push(piece);
    this.addPieceShadow(piece);
  }

  private registerSquare(mesh: THREE.Mesh): void {
    const square = squareSuffix(mesh.name);
    if (!square) return;

    this.saveTransform(mesh);
    const material = colorMaterialOf(mesh)?.clone();
    if (material) mesh.material = material;
    this.squares.set(square, mesh);
  }

  private addPieceShadow(piece: Piece3D): void {
    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uOpacity: { value: 1 },
        uColor: { value: new THREE.Color(0x000000) },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        uniform float uOpacity;
        uniform vec3 uColor;
        void main() {
          float dist = distance(vUv, vec2(0.5));
          float alpha = smoothstep(0.5, 0.0, dist);
          gl_FragColor = vec4(uColor, alpha * uOpacity);
        }
      `,
    });

    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(0.047, 0.047), material);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.001;
    shadow.name = "shadowPlane";
    piece.add(shadow);
  }

  private saveTransform(object: THREE.Object3D): void {
    object.userData.MainPosition = object.position.clone();
    object.userData.MainScale = object.scale.clone();
    object.userData.MainRotation = object.rotation.clone();
  }

  private disposeLoadedObject(root: THREE.Object3D): void {
    const textures = new Set<THREE.Texture>();
    root.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.geometry?.dispose();
      const material = mesh.material;
      if (!material) return;
      if (Array.isArray(material)) {
        for (const item of material) disposeMaterial(item, textures);
      } else {
        disposeMaterial(material, textures);
      }
    });
  }

  // -------------------------------------------------------------------------
  // Board state
  // -------------------------------------------------------------------------

  /** Every piece on its square at once, the taken ones beside the board. */
  private layout({ pieces, snapshot }: ChessView): void {
    this.killTweens();
    this.lifted = null;

    for (const clone of this.promotedPieces) {
      clone.parent?.remove(clone);
      // Clones own their material copies (including the shadow child), so
      // dispose every mesh material; geometries stay shared with the base.
      clone.traverse((child) => {
        const mesh = child as THREE.Mesh;
        if (!mesh.isMesh || !mesh.material) return;
        const materials = Array.isArray(mesh.material)
          ? mesh.material
          : [mesh.material];
        for (const material of materials) material.dispose();
      });
    }
    this.promotedPieces = [];
    this.pieces = [];
    this.storageCursor = { White: 0, Black: 0 };
    this.pickables = [...this.squares.values()];
    for (const piece of this.originalPieces) {
      piece.visible = false;
      piece.scale.copy(piece.userData.MainScale);
      piece.rotation.copy(piece.userData.MainRotation);
      piece.userData.NowAt = "";
    }

    /** An original not used yet, the one of this square first. */
    const free = (color: ColorName, name: string, square?: string) => {
      const left = this.originalPieces.filter(
        ({ visible, userData }) =>
          !visible && userData.color === color && userData.Name === name,
      );
      return left.find(({ userData }) => userData.StartAt === square) ?? left[0];
    };

    // Those at home take their own piece before the others choose.
    const home = (square: string, color: ColorName, name: string) =>
      this.originalPieces.some(
        ({ userData }) =>
          userData.StartAt === square &&
          userData.color === color &&
          userData.Name === name,
      )
        ? 0
        : 1;
    const wanted = pieces
      .map(({ square, color, type }) => ({
        square,
        color: colorNameOf(color),
        name: PIECE_NAMES[type],
      }))
      .sort(
        (a, b) =>
          home(a.square, a.color, a.name) - home(b.square, b.color, b.name),
      );

    for (const { square, color, name } of wanted) {
      const piece =
        free(color, name, square) ?? this.cloneBasePiece(color, name, square);
      const target = this.squares.get(square);
      if (!piece || !target) continue;
      piece.visible = true;
      piece.userData.NowAt = square;
      piece.position.copy(target.userData.MainPosition as THREE.Vector3);
      this.pieces.push(piece);
      this.addPickable(piece);
    }

    for (const side of ["w", "b"] as const) {
      const lost: ColorName = side === "w" ? "Black" : "White";
      for (const type of snapshot.capturedBy[side]) {
        // A promoted piece that was taken has no original: its pawn has one.
        const piece = free(lost, PIECE_NAMES[type]) ?? free(lost, "Pawn");
        if (piece) this.store(piece);
      }
    }
  }

  /** The next place beside the board. */
  private store(piece: Piece3D): void {
    const { color } = piece.userData;
    this.storageCursor[color] += 1;
    const slot = this.storages[color][this.storageCursor[color]];
    piece.visible = slot !== undefined;
    if (!slot) return;
    piece.position.copy(slot.position);
    piece.scale.set(0.7, 0.7, 0.7);
    piece.rotation.copy(slot.rotation);
  }

  private cloneBasePiece(
    color: ColorName,
    name: string,
    square: string,
  ): Piece3D | null {
    const base = this.basePieces.get(`${color}_${name}`);
    if (!base || !this.model) return null;

    const clone = base.clone(true) as Piece3D;
    clone.name = `${color}-Piece_${name}_${square}`;
    clone.visible = true;
    clone.scale.copy(base.userData.MainScale);
    clone.rotation.copy(base.userData.MainRotation);
    clone.userData.NowAt = square;
    clone.userData.StartAt = square;
    clone.userData.color = color;
    clone.userData.Name = name;
    clone.userData.MainPosition = base.userData.MainPosition.clone();
    clone.userData.MainScale = base.userData.MainScale.clone();
    clone.userData.MainRotation = base.userData.MainRotation.clone();

    // Clone materials so disposals never reach the pristine base piece.
    clone.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh) return;
      const standard = colorMaterialOf(mesh)?.clone();
      if (standard) {
        mesh.material = standard;
        return;
      }
      const generic = materialOf(mesh)?.clone();
      if (generic) mesh.material = generic;
    });

    (base.parent ?? this.model).add(clone);
    this.promotedPieces.push(clone);
    return clone;
  }

  private findPieceAt(square: string): Piece3D | null {
    return this.pieces.find((piece) => piece.userData.NowAt === square) ?? null;
  }

  // -------------------------------------------------------------------------
  // Interaction
  // -------------------------------------------------------------------------

  private handlePointerMove = (event: PointerEvent): void => {
    this.updatePointer(event);
    this.updateHover();
  };

  private handlePointerDown = (event: PointerEvent): void => {
    if (event.button !== 0) return;
    this.pointerDown = {
      x: event.clientX,
      y: event.clientY,
      time: performance.now(),
    };
  };

  private handlePointerUp = (event: PointerEvent): void => {
    const down = this.pointerDown;
    this.pointerDown = null;
    if (!down || event.button !== 0) return;

    const distance = Math.hypot(event.clientX - down.x, event.clientY - down.y);
    const duration = performance.now() - down.time;
    if (distance > 6 || duration > 700) return;

    this.updatePointer(event);
    const object = this.pick();
    const square = object && this.squareOf(object);
    if (square) this.options.onSquare?.(square);
  };

  private handlePointerLeave = (): void => {
    this.pointerDown = null;
    if (this.hovered) this.hovered = null;
    if (this.canvas) this.canvas.style.cursor = "grab";
  };

  private handleContextMenu = (event: MouseEvent): void => {
    event.preventDefault();
  };

  private handleContextLost = (event: Event): void => {
    event.preventDefault();
    this.stopLoop();
    this.options.onError?.("webglcontextlost");
  };

  private updatePointer(event: PointerEvent): void {
    if (!this.canvas) return;
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    this.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private pick(): THREE.Object3D | null {
    if (!this.camera || this.pickables.length === 0) return null;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.pickables, true);
    return hits.length > 0 ? hits[0].object : null;
  }

  /** Where a square is on the window, and its width there. */
  spotOf(square: string): { x: number; y: number; u: number } | null {
    const mesh = this.squares.get(square);
    if (!this.canvas || !this.camera || !this.ready || !mesh?.parent) return null;
    const { parent } = mesh;
    const { left, top, width, height } = this.canvas.getBoundingClientRect();
    const centre = mesh.userData.MainPosition as THREE.Vector3;
    const at = (shift: number) => {
      const point = centre.clone();
      point.x += shift;
      parent.localToWorld(point).project(this.camera!);
      return {
        x: left + ((point.x + 1) / 2) * width,
        y: top + ((1 - point.y) / 2) * height,
      };
    };
    const half = this.squareSize / 2;
    const [a, b] = [at(-half), at(half)];
    return { ...at(0), u: Math.hypot(b.x - a.x, b.y - a.y) };
  }

  private updateHover(): void {
    if (!this.canvas || !this.ready) return;
    const object = this.pick();
    this.hovered = object;
    this.canvas.style.cursor = object && this.shown?.canTouch ? "pointer" : "grab";
  }

  private squareOf(object: THREE.Object3D): string | null {
    let current: THREE.Object3D | null = object;
    while (current) {
      if (typeof current.userData.NowAt === "string" && current.userData.NowAt) {
        return current.userData.NowAt;
      }
      if (current.name.includes("Square")) {
        return squareSuffix(current.name);
      }
      current = current.parent;
    }
    return null;
  }

  /** The last move, the piece in hand, where it can go, the king in check. */
  private light(view: ChessView): void {
    for (const square of this.litSquares) {
      const material = colorMaterialOf(square);
      if (!material) continue;
      material.color.copy(square.userData.originalColor as THREE.Color);
      material.emissive.setHex(0x000000);
    }
    this.litSquares = [];
    this.clearMarks();

    const { lastMove, inCheck, turn } = view.snapshot;
    if (lastMove) {
      this.tint(lastMove.from, YELLOW, 0.45);
      this.tint(lastMove.to, YELLOW, 0.6);
    }
    const king = inCheck && view.pieces.find(({ color, type }) => type === "k" && color === turn);
    if (king) this.tint(king.square, RED, 1);
    if (view.refused) this.tint(view.refused, RED, 1);
    if (view.selected) this.tint(view.selected, YELLOW, 1);
    for (const { square, takes } of view.targets) {
      if (takes) this.tint(square, RED, 1);
      this.mark(square, takes);
    }

    const lifted = view.selected ? this.findPieceAt(view.selected) : null;
    if (lifted === this.lifted) return;
    for (const [piece, scale] of [
      [this.lifted, 1],
      [lifted, 1.12],
    ] as const) {
      if (!piece || !this.pieces.includes(piece)) continue;
      this.animate(piece.scale, {
        x: scale,
        y: scale,
        z: scale,
        duration: 0.18,
        ease: "power3.out",
      });
    }
    this.lifted = lifted;
  }

  private tint(square: string, color: number, strength: number): void {
    const mesh = this.squares.get(square);
    const material = mesh && colorMaterialOf(mesh);
    if (!material) return;
    material.color
      .copy(mesh.userData.originalColor as THREE.Color)
      .lerp(new THREE.Color(color), strength);
    // A dark wood would hide the colour without some light of its own.
    material.emissive.setHex(color);
    material.emissiveIntensity = 0.55 * strength;
    this.litSquares.push(mesh);
  }

  /** A green dot where the piece can go, a white ring around what it can take. */
  private mark(square: string, takes: boolean): void {
    const mesh = this.squares.get(square);
    if (!mesh?.parent) return;
    const position = mesh.userData.MainPosition as THREE.Vector3;
    const size = this.squareSize;
    const add = (geometry: THREE.BufferGeometry, color: number, y: number) => {
      const disc = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color }));
      disc.rotation.x = -Math.PI / 2;
      disc.position.set(position.x, position.y + y, position.z);
      mesh.parent!.add(disc);
      this.marks.push(disc);
    };
    if (takes) {
      add(new THREE.RingGeometry(size * 0.42, size * 0.46, 40), 0xffffff, 0.0012);
    } else {
      add(new THREE.CircleGeometry(size * 0.2, 32), 0xffffff, 0.0012);
      add(new THREE.CircleGeometry(size * 0.17, 32), GREEN, 0.0016);
    }
  }

  /** Read on the model: its scale is its own. */
  private get squareSize(): number {
    const at = (square: string) =>
      this.squares.get(square)?.userData.MainPosition as THREE.Vector3 | undefined;
    const [a, b] = [at("a1"), at("b1")];
    return a && b ? a.distanceTo(b) : 0;
  }

  private clearMarks(): void {
    for (const mark of this.marks) {
      mark.parent?.remove(mark);
      const { geometry, material } = mark as THREE.Mesh<
        THREE.BufferGeometry,
        THREE.Material
      >;
      geometry.dispose();
      material.dispose();
    }
    this.marks = [];
  }

  // -------------------------------------------------------------------------
  // Moves
  // -------------------------------------------------------------------------

  private animateMove({ from, to, san, captured, promotion }: ChessMoveRecord): void {
    const moving = this.findPieceAt(from);
    if (captured) {
      // Nobody on the square of arrival: taken en passant.
      const taken = this.findPieceAt(to) ?? this.findPieceAt(to[0] + from[1]);
      if (taken) this.capturePiece(taken);
    }
    if (!moving) return;

    const knight = moving.userData.Name === "Knight";
    const duration = knight ? 0.36 : 0.3;
    const target = this.slide(moving, to, duration);
    if (!target) return;
    this.animate(moving.position, {
      y: target.y + (knight ? 0.07 : 0.025),
      duration: duration / 2,
      yoyo: true,
      repeat: 1,
      ease: "power1.out",
    });
    if (promotion) this.promotePiece(moving, PIECE_NAMES[promotion], target, duration);

    if (san.startsWith("O-O")) {
      const [rookFrom, rookTo] = san.startsWith("O-O-O") ? ["a", "d"] : ["h", "f"];
      const rook = this.findPieceAt(rookFrom + from[1]);
      if (rook) this.slide(rook, rookTo + from[1], duration);
    }
  }

  private slide(piece: Piece3D, square: string, duration: number): THREE.Vector3 | null {
    const target = this.squares.get(square)?.userData.MainPosition as
      | THREE.Vector3
      | undefined;
    if (!target) return null;
    piece.userData.NowAt = square;
    this.animate(piece.position, {
      x: target.x,
      z: target.z,
      duration,
      ease: "power3.inOut",
    });
    return target;
  }

  private capturePiece(piece: Piece3D): void {
    this.removeFromPieces(piece);
    this.removePickable(piece);
    piece.userData.NowAt = "";
    this.animate(piece.scale, {
      x: 0,
      y: 0,
      z: 0,
      duration: 0.24,
      ease: "back.in",
      onComplete: () => this.store(piece),
    });
  }

  private promotePiece(
    pawn: Piece3D,
    name: string,
    target: THREE.Vector3,
    moveDuration: number,
  ): void {
    const { color, NowAt: square } = pawn.userData;
    const base = this.basePieces.get(`${color}_${name}`);
    if (!base || !this.model) return;

    const clone = base.clone(true) as Piece3D;
    clone.name = `${color}-Piece_${name}_${square}`;
    clone.position.copy(target);
    clone.scale.set(0, 0, 0);
    clone.visible = true;
    clone.userData.NowAt = square;
    clone.userData.StartAt = square;
    clone.userData.color = color;
    clone.userData.Name = name;
    clone.userData.MainPosition = target.clone();
    clone.userData.MainScale = new THREE.Vector3(1, 1, 1);
    clone.userData.MainRotation = new THREE.Euler(0, 0, 0);

    clone.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh) return;
      const standard = colorMaterialOf(mesh)?.clone();
      if (standard) {
        mesh.material = standard;
        return;
      }
      const generic = materialOf(mesh)?.clone();
      if (generic) mesh.material = generic;
    });

    // The pawn group (`Chess`) and the square group (`Chess.003`) carry the
    // same transform. Parent the clone to the pawn's parent so the square's
    // local position is valid; attaching it to the scene root would offset and
    // rescale it.
    (pawn.parent ?? this.model).add(clone);
    this.promotedPieces.push(clone);
    this.pieces.push(clone);
    this.addPickable(clone);

    // The clone is the piece on the board from now on. Detach the pawn
    // immediately so a capture in the next few hundred milliseconds targets
    // the promoted piece, not the shrinking pawn.
    pawn.userData.NowAt = "";
    this.removeFromPieces(pawn);
    this.removePickable(pawn);

    this.animate(clone.scale, {
      x: 1,
      y: 1,
      z: 1,
      delay: moveDuration + 0.05,
      duration: 0.28,
      ease: "back.out(1.8)",
    });

    this.animate(pawn.scale, {
      x: 0,
      y: 0,
      z: 0,
      delay: moveDuration + 0.05,
      duration: 0.2,
      ease: "back.in",
      onComplete: () => {
        pawn.visible = false;
      },
    });
  }

  // -------------------------------------------------------------------------
  // Visual state
  // -------------------------------------------------------------------------

  private setView(side: ChessColor): void {
    this.viewSide = side;
    if (!this.camera || !this.controls) return;

    // The board turns, not the camera: the logos stay the right way up.
    const pull = pullOf(this.camera);
    this.cameraTween?.kill();
    const move = { duration: 0.8, ease: "power2.inOut" };
    const aim = () => {
      this.camera?.lookAt(0, 0, 0);
      this.controls?.update();
    };
    this.cameraTween = gsap
      .timeline({ onUpdate: aim, onComplete: aim })
      .to(
        this.camera.position,
        { x: 0, y: CAMERA.y * pull, z: CAMERA.z * pull, ...move },
        0,
      )
      .to(this.board.rotation, { y: side === "w" ? 0 : Math.PI, ...move }, 0);
  }

  private setTurnIndicator(turn: ChessColor | null, animated = true): void {
    const entries: [ChessColor, THREE.Object3D | null][] = [
      ["w", this.turnIndicators.w],
      ["b", this.turnIndicators.b],
    ];

    for (const [side, indicator] of entries) {
      if (!indicator) continue;
      const base = indicator.userData.MainPosition as THREE.Vector3;
      const y = turn === side ? base.y + 0.01 : base.y;
      if (animated) {
        this.animate(indicator.position, {
          y,
          duration: 0.2,
          ease: "power2.inOut",
        });
      } else {
        indicator.position.y = y;
      }
    }
  }

  private celebrate(winner: ChessColor | null): void {
    if (!winner) return;

    const winnerColor = colorNameOf(winner);
    for (const piece of this.pieces) {
      if (piece.userData.color === winnerColor) continue;
      this.removePickable(piece);
      this.animate(piece.scale, {
        x: 0,
        y: 0,
        z: 0,
        duration: 0.6,
        ease: "back.in",
        onComplete: () => {
          piece.visible = false;
        },
      });
    }

    const king = this.pieces.find(
      (piece) => piece.userData.color === winnerColor && piece.userData.Name === "King",
    );
    if (!king) return;

    const base = king.userData.MainPosition.y;
    this.animate(king.position, {
      y: base + 0.03,
      duration: 1.4,
      yoyo: true,
      repeat: -1,
      ease: "sine.inOut",
    });
    this.animate(king.rotation, {
      y: "+=" + Math.PI * 2,
      duration: 3,
      repeat: -1,
      ease: "none",
    });
  }

  // -------------------------------------------------------------------------
  // Utilities
  // -------------------------------------------------------------------------

  private animate(target: object, vars: gsap.TweenVars): gsap.core.Tween {
    const tween = gsap.to(target, vars);
    this.tweens.push(tween);
    return tween;
  }

  private killTweens(): void {
    for (const tween of this.tweens) tween.kill();
    this.tweens = [];
  }

  private addPickable(object: THREE.Object3D): void {
    if (!this.pickables.includes(object)) this.pickables.push(object);
  }

  private removePickable(object: THREE.Object3D): void {
    const index = this.pickables.indexOf(object);
    if (index >= 0) this.pickables.splice(index, 1);
  }

  private removeFromPieces(piece: Piece3D): void {
    const index = this.pieces.indexOf(piece);
    if (index >= 0) this.pieces.splice(index, 1);
  }
}
