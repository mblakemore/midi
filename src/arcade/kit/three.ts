/** A ready 3D stage: renderer, camera, bloom, resizing, quality steps and clean-up. Import only from 3D games. */
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { GameHost } from '../types';

export interface Stage3D {
  scene: THREE.Scene; camera: THREE.PerspectiveCamera; renderer: THREE.WebGLRenderer;
  /** Bloom strength; off at quality 0. */
  bloom(strength: number, radius?: number, threshold?: number): void;
  /** True when drawn by the processor: keep it simple. */
  readonly software: boolean;
  render(): void;
  resize(): void;
  /** Frees every geometry, material and texture in the scene, and the context. */
  dispose(): void;
}
export class NoWebGL extends Error { constructor() { super('This game needs 3D graphics, which this browser or computer has switched off. The 2D games all work.'); } }

export function createStage3D(host: GameHost, o: { fov?: number; near?: number; far?: number; background?: THREE.ColorRepresentation; bloom?: number } = {}): Stage3D {
  let renderer: THREE.WebGLRenderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: o.bloom === 0 && host.quality > 0, powerPreference: 'high-performance' }); } catch { throw new NoWebGL(); }
  const gl = renderer.getContext(), info = gl.getExtension('WEBGL_debug_renderer_info');
  const software = /swiftshader|llvmpipe|software/i.test(String(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : ''));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';
  host.stage.append(renderer.domElement);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(o.fov ?? 65, 1, o.near ?? 0.1, o.far ?? 2000);
  if (o.background !== undefined) scene.background = new THREE.Color(o.background);
  let strength = o.bloom ?? 0.7, radius = 0.6, threshold = 0.65, composer: EffectComposer | null = null, pass: UnrealBloomPass | null = null;
  const drop = () => { composer?.passes.forEach((p) => p.dispose()); composer?.dispose(); composer = null; pass = null; };
  const resize = () => {
    const { w, h, dpr } = host.size, ratio = software ? Math.min(0.6, dpr) : dpr;
    renderer.setPixelRatio(ratio); renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    drop();
    if (host.quality > 0 && !software && strength > 0) {
      composer = new EffectComposer(renderer);
      composer.setPixelRatio(ratio); composer.setSize(w, h);
      pass = new UnrealBloomPass(new THREE.Vector2(w / 2, h / 2), strength, radius, threshold);
      composer.addPass(new RenderPass(scene, camera)); composer.addPass(pass); composer.addPass(new OutputPass());
    }
  };
  resize();
  return {
    scene, camera, renderer, software, resize,
    bloom(s, r = radius, t = threshold) { strength = s; radius = r; threshold = t; if (pass) { pass.strength = s; pass.radius = r; pass.threshold = t; } },
    render() { if (composer) composer.render(); else renderer.render(scene, camera); },
    dispose() {
      drop();
      scene.traverse((x) => {
        const m = x as THREE.Mesh;
        m.geometry?.dispose();
        for (const mat of Array.isArray(m.material) ? m.material : m.material ? [m.material] : []) { for (const v of [...Object.values(mat), ...Object.values((mat as THREE.ShaderMaterial).uniforms ?? {}).map((u) => u.value as unknown)]) if (v instanceof THREE.Texture) v.dispose(); mat.dispose(); }
        if (x instanceof THREE.InstancedMesh) x.dispose();
      });
      renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove();
    },
  };
}
