import { extend } from '@react-three/fiber';
import type { Ref } from 'react';
import { Group, Mesh, PlaneGeometry, type ShaderMaterial } from 'three';
import { backdropMaterial, paintBackdrop } from './backdrop.ts';
import { isColour, type Background } from './background.ts';
import type { PageModel } from './page-model.ts';
import type { RegionStore } from './region-store.ts';

// Only <Canvas> registers three's classes as JSX elements, and the rig does not use it.
extend({ Group, Mesh });

// Shared by every canvas and never disposed by hand: each renderer frees its own GPU copy when it
// goes.
const backdropGeometry = new PlaneGeometry(2, 2);
const backdropMaterials: Record<'dark' | 'white' | 'colour', ShaderMaterial> = {
  dark: backdropMaterial('dark'),
  white: backdropMaterial('white'),
  colour: backdropMaterial('colour'),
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
  if (isColour(background)) paintBackdrop(backdropMaterials.colour, background);
  return (
    <>
      <mesh
        geometry={backdropGeometry}
        material={backdropMaterials[isColour(background) ? 'colour' : background]}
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
