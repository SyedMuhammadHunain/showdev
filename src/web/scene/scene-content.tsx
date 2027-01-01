import { extend } from '@react-three/fiber';
import type { Ref } from 'react';
import { Group, Mesh, PlaneGeometry, ShaderMaterial } from 'three';
import type { Background } from './background.ts';
import type { PageModel } from './page-model.ts';
import type { RegionStore } from './region-store.ts';

// Only <Canvas> registers three's classes as JSX elements, and the rig does not use it.
extend({ Group, Mesh });

// Screen-space, so it stays put while the camera moves. Shared by every canvas and never disposed
// by hand: each renderer frees its own GPU copy when it goes.
const backdropGeometry = new PlaneGeometry(2, 2);
// Colours are written as sRGB directly. The noise hides banding in the ramp, which video
// compression would otherwise exaggerate; it depends only on the pixel, so frames repeat exactly.
const backdropMaterial = (colours: string) =>
  new ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      void main() {
        vec2 aspect = vec2(16.0 / 9.0, 1.0);
        float key = length((vUv - vec2(0.34, 0.78)) * aspect);
        float warm = 1.0 - smoothstep(0.0, 0.95, length((vUv - vec2(0.92, 0.04)) * aspect));
        ${colours}
        float noise = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        gl_FragColor = vec4(color + (noise - 0.5) / 255.0, 1.0);
      }
    `,
  });

const backdropMaterials: Record<Background, ShaderMaterial> = {
  dark: backdropMaterial(`
    vec3 color = mix(vec3(0.247, 0.341, 0.384), vec3(0.047, 0.071, 0.098), smoothstep(0.0, 1.35, key));
    color += vec3(0.085, 0.048, 0.022) * warm;
  `),
  white: backdropMaterial(`
    vec3 color = mix(vec3(1.0), vec3(0.925, 0.932, 0.942), smoothstep(0.0, 1.5, key));
    color += vec3(0.02, 0.01, 0.0) * warm;
  `),
};

export interface PlacedPage {
  model: PageModel;
  regions: RegionStore;
  position: [number, number, number];
}

interface SceneContentProps {
  pages: readonly PlacedPage[];
  background: Background;
  pivotRef: Ref<Group>;
  contentRef: Ref<Group>;
}

export function SceneContent({ pages, background, pivotRef, contentRef }: SceneContentProps) {
  return (
    <>
      <mesh
        geometry={backdropGeometry}
        material={backdropMaterials[background]}
        renderOrder={-1}
        frustumCulled={false}
      />
      <group ref={pivotRef}>
        <group ref={contentRef}>
          {pages.map(({ model, regions, position }) => (
            <group key={model.page.id} position={position}>
              <mesh {...model.shadow} />
              <mesh geometry={model.edge.geometry} material={model.edge.material} />
              {model.tiles.map((tile, i) => (
                <mesh key={i} geometry={tile.geometry} material={tile.material} />
              ))}
              {regions.players.map((player, i) => (
                <mesh
                  key={`region-${i}`}
                  geometry={player.geometry}
                  material={player.material}
                  renderOrder={1}
                />
              ))}
            </group>
          ))}
        </group>
      </group>
    </>
  );
}
