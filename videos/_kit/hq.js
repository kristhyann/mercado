// Pós-processamento de alta qualidade: oclusão de ambiente (GTAO), bloom, SMAA e gradação de cor.
// uso: import { hq } from '/_kit/hq.js'; const R = hq(renderer, scene, cam, { ao: .9, bloom: .35 }); ... R.render();
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Pass } from 'three/addons/postprocessing/Pass.js';
// sprites/etiquetas (camada 1) são desenhados depois da oclusão, para não escurecer
class LayerPass extends Pass { constructor(scene, cam, layer) { super(); this.scene = scene; this.cam = cam; this.layer = layer; this.needsSwap = false; }
  render(r, w, read) { const m = this.cam.layers.mask, ac = r.autoClear, bg = this.scene.background, fog = this.scene.fog; this.cam.layers.set(this.layer); this.scene.background = null; r.autoClear = false; r.setRenderTarget(read); r.clearDepth(); r.render(this.scene, this.cam); r.autoClear = ac; this.scene.background = bg; this.cam.layers.mask = m; } }
const Grade = { uniforms: { tDiffuse: { value: null }, vig: { value: .28 }, sat: { value: 1.08 }, con: { value: 1.05 }, warm: { value: .02 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float vig, sat, con, warm; varying vec2 vUv;
  void main(){ vec4 c = texture2D(tDiffuse, vUv); vec3 col = c.rgb; float l = dot(col, vec3(.299,.587,.114));
    col = mix(vec3(l), col, sat); col = (col - .5) * con + .5; col.r += warm; col.b -= warm * .6;
    vec2 d = vUv - .5; d.x *= .75; col *= 1.0 - vig * smoothstep(.25, .85, length(d) * 1.35);
    gl_FragColor = vec4(clamp(col, 0., 1.), c.a); }` };
export function hq(renderer, scene, cam, o = {}) {
  const W = renderer.domElement.width, H = renderer.domElement.height;
  window.__HQ = { scene, cam, THREE, renderer }; // para a checagem automática (render.js check)
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  scene.traverse(m => { if (m.isDirectionalLight && m.castShadow) { m.shadow.mapSize.set(4096, 4096); m.shadow.radius = 3; m.shadow.map && (m.shadow.map.dispose(), m.shadow.map = null); } });
  const comp = new EffectComposer(renderer, new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 0 }));
  comp.setPixelRatio(1); comp.setSize(W, H);
  comp.addPass(new RenderPass(scene, cam));
  let ao = null; if (o.ao !== 0) { ao = new GTAOPass(scene, cam, W, H); ao.blendIntensity = o.ao ?? .9; ao.updateGtaoMaterial({ radius: o.aoRadius ?? .6, distanceExponent: 1.5, thickness: 1, scale: 1, samples: 12 }); ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 }); comp.addPass(ao);
    // objetos sem profundidade real (brilhos aditivos, sprites, transparentes sem depthWrite) não entram no AO: senão viram quadrados escuros
    const aoR = ao.render.bind(ao); ao.render = (...a) => { const hid = []; scene.traverse(m => { if (m.visible && (m.isSprite || m.isPoints || (m.material && !Array.isArray(m.material) && m.material.transparent && m.material.depthWrite === false))) { m.visible = false; hid.push(m); } }); aoR(...a); hid.forEach(m => m.visible = true); }; }
  if (o.overlay !== false) { scene.traverse(m => { if (m.isSprite) m.layers.set(1); }); comp.addPass(new LayerPass(scene, cam, 1)); }
  let bloom = null; if (o.bloom !== 0) { bloom = new UnrealBloomPass(new THREE.Vector2(W / 2, H / 2), o.bloom ?? .35, .55, o.bloomTh ?? .82); comp.addPass(bloom); }
  comp.addPass(new OutputPass());
  const grade = new ShaderPass(Grade); Object.entries(o.grade || {}).forEach(([k, v]) => grade.uniforms[k].value = v); comp.addPass(grade);
  comp.addPass(new SMAAPass(W, H));
  // window.__NO_RENDER: usado pelo modo 'check' do render.js (varre todos os quadros sem desenhar)
  return { comp, ao, bloom, grade, render() { if (window.__NO_RENDER) return; comp.render(); } };
}
