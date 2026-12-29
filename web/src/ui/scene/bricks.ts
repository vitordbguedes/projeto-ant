import {
  type BufferGeometry,
  type Color,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshDepthMaterial,
  MeshStandardMaterial,
  RGBADepthPacking,
  type WebGLProgramParametersWithUniforms,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

export interface Brick {
  /** Centro em x e z, base em y. */
  x: number;
  y: number;
  z: number;
  width: number;
  height: number;
  depth: number;
  color: Color;
  /** Luz própria, de 0 a 1. */
  glow?: number;
  /** Segundos até começar a se mexer. É o que faz o atraso chegar em ondas. */
  wait?: number;
}

const FIELDS = 10;
/** Quanto do caminho falta depois de um segundo, em potência de e. */
const SPEED = 5.5;

/** O canto arredondado tem sempre o mesmo raio: só o miolo do bloco estica. */
const STRETCH = /* glsl */ `
  vec3 transformed = sign(position) * (0.5 * aSize - min(0.5 - abs(position), 0.25 * aSize));
`;

export const GRAIN = /* glsl */ `
  float speck(vec3 p) {
    p = fract(p * vec3(443.897, 441.423, 437.195));
    p += dot(p, p.yzx + 19.19);
    return fract((p.x + p.y) * p.z);
  }
  float grit(vec3 p) {
    vec3 cell = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    vec2 k = vec2(0.0, 1.0);
    float low = mix(mix(speck(cell), speck(cell + k.yxx), f.x), mix(speck(cell + k.xxy), speck(cell + k.yxy), f.x), f.z);
    float high = mix(mix(speck(cell + k.xyx), speck(cell + k.yyx), f.x), mix(speck(cell + k.xyy), speck(cell + k.yyy), f.x), f.z);
    return mix(low, high, f.y);
  }
`;

/** Um conjunto de blocos desenhado numa chamada só. Cada bloco anda do valor atual ao novo. */
export class Bricks {
  readonly mesh: InstancedMesh;
  /** Escurece o conjunto inteiro quando a atenção está em outro andar. */
  readonly dim = { value: 1 };
  private readonly capacity: number;
  private readonly now: Float32Array;
  private readonly goal: Float32Array;
  private readonly wait: Float32Array;
  private readonly size: InstancedBufferAttribute;
  private readonly tint: InstancedBufferAttribute;
  private readonly glow: InstancedBufferAttribute;
  private readonly index = new Map<string, number>();
  private readonly free: number[];
  private readonly matrix = new Matrix4();

  constructor(capacity: number, { radius = 0.05, roughness = 0.62, shadow = true, segments = 1 } = {}) {
    const geometry: BufferGeometry = new RoundedBoxGeometry(1, 1, 1, segments, radius);
    this.capacity = capacity;
    this.now = new Float32Array(capacity * FIELDS);
    this.goal = new Float32Array(capacity * FIELDS);
    this.wait = new Float32Array(capacity);
    this.size = new InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
    this.tint = new InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
    this.glow = new InstancedBufferAttribute(new Float32Array(capacity), 1);
    for (const attribute of [this.size, this.tint, this.glow]) attribute.setUsage(DynamicDrawUsage);
    geometry.setAttribute("aSize", this.size);
    geometry.setAttribute("aTint", this.tint);
    geometry.setAttribute("aGlow", this.glow);

    const material = new MeshStandardMaterial({ roughness, metalness: 0.05 });
    material.onBeforeCompile = (shader) => this.paint(shader);
    this.mesh = new InstancedMesh(geometry, material, capacity);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = shadow;
    this.mesh.receiveShadow = shadow;
    const depth = new MeshDepthMaterial({ depthPacking: RGBADepthPacking });
    depth.onBeforeCompile = (shader) => {
      shader.vertexShader = `attribute vec3 aSize;\n${shader.vertexShader}`.replace("#include <begin_vertex>", STRETCH);
    };
    this.mesh.customDepthMaterial = depth;
    this.free = Array.from({ length: capacity }, (_, i) => capacity - 1 - i);
  }

  private paint(shader: WebGLProgramParametersWithUniforms): void {
    shader.uniforms["uDim"] = this.dim;
    shader.vertexShader = `
      attribute vec3 aSize;
      attribute vec3 aTint;
      attribute float aGlow;
      varying vec3 vTint;
      varying vec3 vSpot;
      varying float vGlow;
      varying float vLift;
      ${shader.vertexShader}`.replace(
      "#include <begin_vertex>",
      `${STRETCH}
      vTint = aTint;
      vGlow = aGlow;
      vLift = transformed.y + 0.5 * aSize.y;
      vSpot = (instanceMatrix * vec4(transformed, 1.0)).xyz;`,
    );
    // Grão de material prensado, com veios ao longo do tempo, e base mais escura onde o bloco encosta no chão.
    shader.fragmentShader = `
      uniform float uDim;
      varying vec3 vTint;
      varying vec3 vSpot;
      varying float vGlow;
      varying float vLift;
      ${GRAIN}
      ${shader.fragmentShader}`
      .replace(
        "#include <color_fragment>",
        `float vein = grit(vSpot * vec3(3.0, 46.0, 46.0));
        float dust = grit(vSpot * 34.0);
        diffuseColor.rgb *= vTint * (0.8 + 0.22 * vein + 0.16 * dust);
        diffuseColor.rgb *= mix(0.55, 1.0, smoothstep(0.0, 0.5, vLift));`,
      )
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor *= 0.75 + 0.45 * vein;")
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += vTint * vGlow * (0.75 + 0.35 * dust);")
      .replace("#include <opaque_fragment>", "outgoingLight *= uDim;\n#include <opaque_fragment>");
  }

  /** Troca o conjunto inteiro. Quem já existia anda até o lugar novo, quem é novo nasce do chão e quem saiu afunda. */
  set(bricks: ReadonlyMap<string, Brick>, instant: boolean): void {
    for (const [key, slot] of this.index) {
      if (bricks.has(key)) continue;
      this.goal.set([0, 0, 0], slot * FIELDS + 3);
      this.now.fill(0, slot * FIELDS + 3, slot * FIELDS + 6);
      this.index.delete(key);
      this.free.push(slot);
    }
    for (const [key, brick] of bricks) {
      let slot = this.index.get(key);
      const born = slot === undefined;
      if (slot === undefined) {
        slot = this.free.pop();
        if (slot === undefined) throw new Error(`a cena passou de ${this.capacity} blocos`);
        this.index.set(key, slot);
      }
      const at = slot * FIELDS;
      const { x, y, z, width, height, depth, color, glow = 0, wait = 0 } = brick;
      const next = [x, y, z, width, height, depth, color.r, color.g, color.b, glow];
      const changed = next.some((value, i) => Math.abs((this.goal[at + i] ?? 0) - value) > 1e-4);
      if (!born && !changed) continue;
      this.goal.set(next, at);
      this.wait[slot] = instant ? 0 : wait;
      if (instant) this.now.set(next, at);
      else if (born) this.now.set([x, y, z, width, 0, depth, color.r, color.g, color.b, glow], at);
    }
    this.write();
  }

  /** Anda `seconds` e diz se ainda há bloco no caminho. */
  step(seconds: number): boolean {
    const share = 1 - Math.exp(-SPEED * seconds);
    let moving = false;
    for (const slot of this.index.values()) {
      const wait = this.wait[slot] ?? 0;
      if (wait > 0) {
        this.wait[slot] = wait - seconds;
        moving = true;
        continue;
      }
      for (let i = slot * FIELDS; i < (slot + 1) * FIELDS; i++) {
        const gap = (this.goal[i] ?? 0) - (this.now[i] ?? 0);
        if (Math.abs(gap) < 1e-3) this.now[i] = this.goal[i] ?? 0;
        else {
          this.now[i] = (this.now[i] ?? 0) + gap * share;
          moving = true;
        }
      }
    }
    if (moving) this.write();
    return moving;
  }

  private write(): void {
    // Só vai para a placa de vídeo o que está em uso.
    this.mesh.count = Math.max(-1, ...this.index.values()) + 1;
    for (let slot = 0; slot < this.mesh.count; slot++) {
      const at = slot * FIELDS;
      const [x = 0, y = 0, z = 0, width = 0, height = 0, depth = 0, r = 0, g = 0, b = 0, glow = 0] = this.now.subarray(
        at,
        at + FIELDS,
      );
      this.matrix.makeTranslation(x, y + height / 2, z);
      this.mesh.setMatrixAt(slot, this.matrix);
      this.size.setXYZ(slot, width, height, depth);
      this.tint.setXYZ(slot, r, g, b);
      this.glow.setX(slot, glow);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    for (const attribute of [this.size, this.tint, this.glow]) attribute.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as MeshStandardMaterial).dispose();
    this.mesh.customDepthMaterial?.dispose();
    this.mesh.dispose();
  }
}
