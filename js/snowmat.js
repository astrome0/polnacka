// Materials for the snow's pits and banks (winter edition, see pits.js), shared by fx.js and terrain.js.
import * as THREE from 'three';
import { LIT, CLOUD } from './flora.js';

// the clouds' shade "here" (sky.js), which the ground divides by; main.js hands it over like terrain.cloudHere
const HOLD = { cloudHere: { value: 1 } };
export function setSnowCloudHere(u) { HOLD.cloudHere = u; }

// The sun on a pit's walls and a bank goes behind the same drifting clouds as on the ground round them
// (terrain.js does the same to the ground), or they'd shine out of the shade as bright strips.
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
    // the lid: no colour, only depth, at the snow's surface over a pit
    lid: new THREE.ShaderMaterial({
      colorWrite: false, depthWrite: true, depthTest: true, side: THREE.DoubleSide,
      vertexShader: 'void main(){ gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
      fragmentShader: 'void main(){ gl_FragColor = vec4(0.); }',
    }),
    // a pit's inside and the banks: snow, lit like the ground; the colours come with the vertices
    inner: underClouds(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, side: THREE.DoubleSide })),
    bank: underClouds(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, side: THREE.DoubleSide })),
  };
}
// drawing order: pit insides, then lids, then the ground (terrain.js, -3), then everything else (0)
export const ORDER_IN = -5, ORDER_LID = -4;
