# Spec Delta: Video Background

Status: implemented

## Objective

The page must always stand out from the background in the video. A dark site such as `hunain.me` currently blends into the dark backdrop, so its edges are hard to see. It should float on white instead.

Implements the item deferred in [SPEC-living-camera.md](SPEC-living-camera.md): "Light background for dark websites".

## Current Behavior

- Every video has the same dark blue-grey backdrop.
- The page has a thin light edge and a dark shadow, both tuned for that backdrop.

## New Behavior

### B1. Two backgrounds

- **White:** near-white, with a very soft grey shading so that the scene keeps its depth. The page casts a soft grey shadow and has a thin grey edge.
- **Dark:** the current backdrop, unchanged.

### B2. The tool picks the right one

- After a capture, the tool measures how bright the outer edges of the page are.
- Dark page: White. Light page: Dark. A white site on white would have the same problem in reverse.
- The choice is made once per page, so the background never changes during a video.

### B3. The user can change it

- A **Background** control offers **White** and **Dark**, with the tool's pick already selected.
- The preview updates at once. The export uses the same background.
- A new capture picks again.

## Success Criteria

1. `hunain.me` gets White without the user doing anything, and the page's edges are clearly visible in the exported MP4.
2. A white fixture page gets Dark.
3. For a black and a white fixture page, the picked background has a contrast of at least 3:1 against the page's edge, measured in exported frames.
4. Changing the control changes both the preview and the exported video.
5. The website's own colours are the same on both backgrounds.
6. The white background shows no visible banding, and is not black in the user's own Chrome with Vulkan.
7. Two exports of the same sequence still have matching frames, and all existing tests pass.

## Boundaries

All boundaries in [SPEC.md](SPEC.md) apply. In addition:

- **Never:** change the colours of the captured website.
- **Ask first:** adding more backgrounds.

## Out of Scope (Deferred)

- The other backgrounds from SPEC.md, custom colours, gradients and images.
- A light theme for the demo-cr app itself.
- Changes to camera, zoom or animations.

## Open Questions

None. Sites that are already white get Dark.
