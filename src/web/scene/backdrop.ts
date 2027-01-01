import { ShaderMaterial, type IUniform } from 'three';
import type { Background } from './background.ts';

const colours: Record<Background, string> = {
  dark: `
    vec3 color = mix(vec3(0.247, 0.341, 0.384), vec3(0.047, 0.071, 0.098), smoothstep(0.0, 1.35, key));
    color += vec3(0.085, 0.048, 0.022) * warm;
  `,
  white: `
    vec3 color = mix(vec3(1.0), vec3(0.925, 0.932, 0.942), smoothstep(0.0, 1.5, key));
    color += vec3(0.02, 0.01, 0.0) * warm;
  `,
};

/** What is drawn on top of the backdrop colour, changing `color` and `alpha`. */
interface Overlay {
  uniforms: Record<string, IUniform>;
  declarations: string;
  body: string;
}

const plain: Overlay = { uniforms: {}, declarations: '', body: '' };

// Screen-space, so it stays put while the camera moves. Colours are written as sRGB directly. The
// noise hides banding in the ramp, which video compression would otherwise exaggerate; it depends
// only on the pixel, so frames repeat exactly.
export function backdropMaterial(background: Background, overlay = plain): ShaderMaterial {
  return new ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: overlay.uniforms,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      ${overlay.declarations}
      void main() {
        vec2 aspect = vec2(16.0 / 9.0, 1.0);
        float key = length((vUv - vec2(0.34, 0.78)) * aspect);
        float warm = 1.0 - smoothstep(0.0, 0.95, length((vUv - vec2(0.92, 0.04)) * aspect));
        ${colours[background]}
        float alpha = 1.0;
        ${overlay.body}
        float noise = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        gl_FragColor = vec4(color + (noise - 0.5) / 255.0, alpha);
      }
    `,
  });
}
