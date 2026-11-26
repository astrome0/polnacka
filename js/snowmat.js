// Materials for the plough's banks along the roads (winter edition, see pits.js / worker.js), for terrain.js.
// (The grooves in the snow are no geometry any more: snowdeform.js, drawn by the ground's own shader.)
import * as THREE from 'three';
import { LIT, CLOUD } from './flora.js';

// the clouds' shade "here" (sky.js), which the ground divides by; main.js hands it over like terrain.cloudHere
const HOLD = { cloudHere: { value: 1 } };
export function setSnowCloudHere(u) { HOLD.cloudHere = u; }

// The sun on a bank goes behind the same drifting clouds as on the ground round it (terrain.js does the same to
// the ground), or it would shine out of the shade as a bright strip.
function underClouds(m) {
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uCloudTex: LIT.uCloudTex, uCloudAmt: LIT.uCloudAmt, uCloudP: LIT.uCloudP, uCloudHere: HOLD.cloudHere,
      uWxTex: LIT.uWxTex, uWxP: LIT.uWxP, uWxS: LIT.uWxS, uIceTex: LIT.uIceTex });
    sh.vertexShader = 'varying vec3 vW;\n' + sh.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\n vW = (modelMatrix * vec4(transformed, 1.)).xyz;');
    sh.fragmentShader = 'uniform sampler2D uCloudTex; uniform vec4 uCloudP; uniform float uCloudAmt, uCloudHere; varying vec3 vW;\n' + CLOUD + '\n' +
      sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        float cloudK = cloudShade(texture2D(uCloudTex, cloudUv(vW.xz)).r) * lidShade(vW.xz) / uCloudHere;
        reflectedLight.directDiffuse *= cloudK; reflectedLight.directSpecular *= cloudK;`);
  };
  return m;
}

let M = null;
export function snowMats() {
  return M ||= {
    // the banks: snow, lit like the ground; the colours come with the vertices
    bank: underClouds(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, side: THREE.DoubleSide })),
  };
}
