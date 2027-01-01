import {
  FramebufferTexture,
  Mesh,
  PlaneGeometry,
  RGBFormat,
  ShaderMaterial,
  type WebGLRenderer,
} from 'three';
import { VIDEO_HEIGHT_PX, VIDEO_WIDTH_PX } from '../../shared/config.ts';

export interface DissolveLayer {
  /** Goes into the scene; lays the kept picture over what is drawn. */
  mesh: Mesh;
  /** Keeps the picture now on the canvas. */
  keep(renderer: WebGLRenderer): void;
  /** How much of the kept picture the next draw shows; null for none. */
  show(opacity: number | null): void;
  dispose(): void;
}

/**
 * Blends two finished pictures. The kept one is copied from the canvas and written back pixel for
 * pixel, so antialiasing, colours and the backdrop's noise are those of a direct draw, and a pixel
 * that is the same in both pictures stays exactly as it is.
 */
export function createDissolveLayer(): DissolveLayer {
  const picture = new FramebufferTexture(VIDEO_WIDTH_PX, VIDEO_HEIGHT_PX);
  // The canvas has no alpha to copy. Three would ask for an unsized format, which WebGL refuses.
  picture.format = RGBFormat;
  picture.internalFormat = 'RGB8';
  const material = new ShaderMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    uniforms: { picture: { value: picture }, amount: { value: 0 } },
    vertexShader: `
      void main() {
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D picture;
      uniform float amount;
      void main() {
        gl_FragColor = vec4(texelFetch(picture, ivec2(gl_FragCoord.xy), 0).rgb, amount);
      }
    `,
  });
  const geometry = new PlaneGeometry(2, 2);
  const mesh = new Mesh(geometry, material);
  // Over the page, its shadow and its animations.
  mesh.renderOrder = 10;
  mesh.frustumCulled = false;
  mesh.visible = false;

  return {
    mesh,
    keep: (renderer) => renderer.copyFramebufferToTexture(picture),
    show(opacity) {
      mesh.visible = opacity !== null;
      material.uniforms.amount!.value = opacity ?? 0;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      picture.dispose();
    },
  };
}
