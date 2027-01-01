import { ShaderMaterial, Vector3 } from 'three';
import { backdropShades, WARMTH, type Colour, type Rgb } from './background.ts';

const colours = {
  dark: `
    vec3 color = mix(vec3(0.247, 0.341, 0.384), vec3(0.047, 0.071, 0.098), smoothstep(0.0, 1.35, key));
    color += vec3(0.085, 0.048, 0.022) * warm;
  `,
  white: `
    vec3 color = mix(vec3(1.0), vec3(0.925, 0.932, 0.942), smoothstep(0.0, 1.5, key));
    color += vec3(0.02, 0.01, 0.0) * warm;
  `,
  colour: `
    vec3 color = mix(high, low, smoothstep(0.0, 1.4, key));
    color += vec3(${WARMTH.map((value) => value.toFixed(3)).join(', ')}) * warm;
  `,
};

// Screen-space, so it stays put while the camera moves. Colours are written as sRGB directly. The
// noise hides banding in the ramp, which video compression would otherwise exaggerate; it depends
// only on the pixel, so frames repeat exactly.
export function backdropMaterial(kind: keyof typeof colours): ShaderMaterial {
  return new ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    // Only the 'colour' kind reads these.
    uniforms: { low: { value: new Vector3() }, high: { value: new Vector3() } },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      uniform vec3 low;
      uniform vec3 high;
      void main() {
        vec2 aspect = vec2(16.0 / 9.0, 1.0);
        float key = length((vUv - vec2(0.34, 0.78)) * aspect);
        float warm = 1.0 - smoothstep(0.0, 0.95, length((vUv - vec2(0.92, 0.04)) * aspect));
        ${colours[kind]}
        float noise = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        gl_FragColor = vec4(color + (noise - 0.5) / 255.0, 1.0);
      }
    `,
  });
}

/** Gives a material of the 'colour' kind its colour. */
export function paintBackdrop(material: ShaderMaterial, colour: Colour): void {
  const { low, high } = backdropShades(colour);
  const set = (name: string, [r, g, b]: Rgb) =>
    (material.uniforms[name]!.value as Vector3).set(r / 255, g / 255, b / 255);
  set('low', low);
  set('high', high);
}
