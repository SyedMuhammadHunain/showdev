# Spec Delta: MVP

Status: implemented

## Objective

Build the smallest version of [SPEC.md](SPEC.md) that proves the idea: paste a link, chain camera templates, download a video that looks good enough to post. The rest of V1 follows only after the user has seen real output.

## Current Behavior

Nothing is built. `SPEC.md` describes the full V1.

## New Behavior

| Area | MVP | Left for the rest of V1 |
|---|---|---|
| Capture (R1) | One full-page screenshot of the given link | Linked pages, up to 10 |
| Templates (R2) | 6: four corners, orbit, push-in. Text names | The other 6, animated thumbnails |
| Sequence (R3) | Add and remove shots, 4 seconds each, hard cut | Reorder, duplicate, custom duration |
| Preview (R4) | Play and pause the full sequence | Single-shot preview, scrubbing |
| Export (R5) | 1920x1080 MP4, 30 fps, silent, with progress | Square and vertical, cancel |
| Look (R6) | Floating page, shadow, rounded corners, one background | 6 backgrounds |

Kept from `SPEC.md` because changing them later is costly: tech stack, templates as plain data, animation as a pure function of time, frame-by-frame export, and tiling of tall pages.

## Success Criteria

1. From a link, the user adds "Top-left" then "Bottom-right", previews both, and downloads one MP4.
2. `ffprobe` reports 1920x1080, H.264, 30 fps and 8 seconds, within one frame, for that two-shot video.
3. All 6 templates keep the page in view for the whole shot.
4. An invalid or unreachable link, or missing FFmpeg, shows a clear message instead of a crash.
5. The user watches a video made from a real website and says whether the look is right. This decides whether the rest of V1 goes ahead as written.

## Testing

- Unit tests for the timeline, camera poses and link validation.
- One integration test for capture and one for encoding.
- One end-to-end test from fixture site to MP4.
- The 90% coverage target applies from full V1, not the MVP.

## Boundaries

All boundaries in `SPEC.md` apply. In addition, do not build anything from the right-hand column during the MVP.
