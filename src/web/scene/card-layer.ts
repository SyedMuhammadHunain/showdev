import { CanvasTexture, LinearFilter, Mesh, PlaneGeometry } from 'three';
import { VIDEO_HEIGHT_PX, VIDEO_WIDTH_PX } from '../../shared/config.ts';
import type { CardState, CardText } from '../../shared/timeline/cards.ts';
import { backdropMaterial } from './backdrop.ts';
import type { Background } from './background.ts';
import { drawCard } from './card-text.ts';

export interface CardLayer {
  /** Goes into the scene; drawn over everything while a card is on. */
  mesh: Mesh;
  /** Sets the layer up for the next render. */
  show(state: CardState | null, text: CardText | null, background: Background): void;
  dispose(): void;
}

export function createCardLayer(): CardLayer {
  const canvas = document.createElement('canvas');
  canvas.width = VIDEO_WIDTH_PX;
  canvas.height = VIDEO_HEIGHT_PX;
  // Drawn in software: the same words then give the same pixels in every export.
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  const texture = new CanvasTexture(canvas);
  texture.generateMipmaps = false;
  texture.minFilter = LinearFilter;
  texture.premultiplyAlpha = true;

  const uniforms = {
    words: { value: texture },
    cardOpacity: { value: 1 },
    textOpacity: { value: 1 },
    shift: { value: 0 },
  };
  const material = (background: Background) => {
    const card = backdropMaterial(background, {
      uniforms,
      declarations: `
        uniform sampler2D words;
        uniform float cardOpacity;
        uniform float textOpacity;
        uniform float shift;
      `,
      body: `
        vec4 ink = texture2D(words, vUv + vec2(0.0, shift)) * textOpacity;
        color = color * (1.0 - ink.a) + ink.rgb;
        alpha = cardOpacity;
      `,
    });
    card.transparent = true;
    return card;
  };
  const materials = { dark: material('dark'), white: material('white') };
  const geometry = new PlaneGeometry(2, 2);
  const mesh = new Mesh(geometry, materials.dark);
  mesh.renderOrder = 10;
  mesh.frustumCulled = false;
  mesh.visible = false;
  let drawn = '';

  return {
    mesh,
    show(state, text, background) {
      mesh.visible = state !== null && text !== null;
      if (!state || !text) return;
      const key = JSON.stringify([text.title, text.line, background]);
      if (key !== drawn) {
        drawCard(context, text, background);
        texture.needsUpdate = true;
        drawn = key;
      }
      mesh.material = materials[background];
      uniforms.cardOpacity.value = state.opacity;
      uniforms.textOpacity.value = state.textOpacity;
      uniforms.shift.value = state.shiftPx / VIDEO_HEIGHT_PX;
    },
    dispose() {
      geometry.dispose();
      materials.dark.dispose();
      materials.white.dispose();
      texture.dispose();
    },
  };
}
