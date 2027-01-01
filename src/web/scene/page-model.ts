import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  MeshBasicMaterial,
  PlaneGeometry,
  ShaderMaterial,
  Vector2,
  type Material,
} from 'three';
import type { CapturedPage } from '../../shared/types.ts';
import { isLight, type Background } from './background.ts';
import { halfWidthAt, roundedOutline, type OutlinePoint } from './page-outline.ts';

const CORNER_RADIUS = 0.018;
const THICKNESS = 0.008;
const SHADOW_SPREAD = 0.16;
const SHADOW_DROP = 0.035;
const SHADOW_DEPTH = 0.07;

export interface Part {
  geometry: BufferGeometry;
  material: Material;
}

export interface PageModel {
  page: CapturedPage;
  heightUnits: number;
  tiles: Part[];
  edge: Part;
  shadow: Part & { material: ShaderMaterial; position: [number, number, number] };
  /** Tunes the rim and shadow to what is behind the page. */
  setBackground(background: Background): void;
  dispose(): void;
}

/** One tile as a horizontal strip of the rounded page, so corners work however the page is cut. */
function tileGeometry(
  outline: readonly OutlinePoint[],
  top: number,
  bottom: number,
): BufferGeometry {
  const inner = outline.map((p) => p.y).filter((y) => y < top && y > bottom);
  const rows = [top, ...inner, bottom];
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  rows.forEach((y, row) => {
    const half = halfWidthAt(outline, y);
    const v = (y - bottom) / (top - bottom);
    positions.push(-half, y, 0, half, y, 0);
    uvs.push(0.5 - half, v, 0.5 + half, v);
    if (row > 0) {
      const left = row * 2;
      indices.push(left - 2, left, left - 1, left - 1, left, left + 1);
    }
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  return geometry;
}

function edgeGeometry(outline: readonly OutlinePoint[]): BufferGeometry {
  const right = outline.map((p) => ({ x: p.halfWidth, y: p.y, ny: p.normalY }));
  const left = [...outline].reverse().map((p) => ({ x: -p.halfWidth, y: p.y, ny: p.normalY }));
  const loop = [...right, ...left];
  // Baked shading: lit from above, so the slab reads as solid without scene lights.
  const low = new Color('#8b929b');
  const high = new Color('#f4f6f8');
  const shade = new Color();
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  loop.forEach((point, i) => {
    shade.lerpColors(low, high, (point.ny + 1) / 2);
    positions.push(point.x, point.y, 0, point.x, point.y, -THICKNESS);
    colors.push(shade.r, shade.g, shade.b, shade.r * 0.7, shade.g * 0.7, shade.b * 0.7);
    const a = i * 2;
    const b = ((i + 1) % loop.length) * 2;
    indices.push(a, a + 1, b, b, a + 1, b + 1);
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  return geometry;
}

function shadowPart(heightUnits: number): PageModel['shadow'] {
  return {
    geometry: new PlaneGeometry(1 + SHADOW_SPREAD * 2, heightUnits + SHADOW_SPREAD * 2),
    material: new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        halfSize: { value: new Vector2(0.5, heightUnits / 2) },
        spread: { value: SHADOW_SPREAD },
        strength: { value: 1 },
      },
      vertexShader: `
        varying vec2 vPoint;
        void main() {
          vPoint = position.xy;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      // A wide ambient layer plus a tighter one reads softer than a single blur.
      fragmentShader: `
        uniform vec2 halfSize;
        uniform float spread;
        uniform float strength;
        varying vec2 vPoint;
        void main() {
          vec2 q = abs(vPoint) - halfSize + 0.04;
          float edge = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.04;
          float wide = 1.0 - smoothstep(-spread, spread, edge);
          float contact = 1.0 - smoothstep(-0.035, 0.045, edge);
          gl_FragColor = vec4(0.0, 0.01, 0.02, (wide * 0.5 + contact * 0.22) * strength);
        }
      `,
    }),
    position: [0, -SHADOW_DROP, -SHADOW_DEPTH],
  };
}

/** `materials` has one entry per tile and stays owned by the caller. */
export function buildPageModel(
  page: CapturedPage,
  materials: readonly Material[],
): PageModel {
  const heightUnits = page.heightPx / page.widthPx;
  const outline = roundedOutline(1, heightUnits, CORNER_RADIUS);
  const toUnits = (px: number) => heightUnits / 2 - px / page.widthPx;
  const tiles = page.tiles.map((tile, i) => ({
    geometry: tileGeometry(outline, toUnits(tile.topPx), toUnits(tile.topPx + tile.heightPx)),
    material: materials[i]!,
  }));
  const edge = {
    geometry: edgeGeometry(outline),
    material: new MeshBasicMaterial({ vertexColors: true, toneMapped: false, side: DoubleSide }),
  };
  const shadow = shadowPart(heightUnits);
  return {
    page,
    heightUnits,
    tiles,
    edge,
    shadow,
    setBackground(background) {
      // The edge is a light rim, which only shows against dark; on light it needs to be grey.
      edge.material.color.set(isLight(background) ? '#9ba1a9' : '#ffffff');
      shadow.material.uniforms.strength!.value = isLight(background) ? 0.32 : 1;
    },
    dispose() {
      for (const part of [...tiles, edge, shadow]) part.geometry.dispose();
      edge.material.dispose();
      shadow.material.dispose();
    },
  };
}
