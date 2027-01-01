# Spec Delta: Living Camera

Status: implemented

## Objective

Make the video feel like one continuous camera move over a living website. It starts in close-up, glides between shots without cuts, covers the page down to its footer, and keeps the site's own animations running.

The user's site, `hunain.me`, is the first real test.

## Current Behavior

- Capture stops at 12,000 CSS px and says nothing. The user's site was cut there.
- Shots join with a hard cut.
- Several templates start or end wide.
- The page is a still image. Capture also asks sites to reduce motion.
- Export asks for 1920x1080 at 30 fps. This does not change.

## New Behavior

### N1. Whole page

- Capture runs from the top to the footer, up to 30,000 CSS px.
- If a page is longer, or keeps growing while scrolled, the UI says how far it was captured.
- Only tiles near the camera are kept in GPU memory, so a tall page does not exhaust it.

### N2. Smooth transitions

- Between two shots the camera flies from the end of one to the start of the next. There are no cuts or fades.
- A transition lasts 1 second, rising to at most 2.5 seconds when the two points are far apart on a tall page.
- Position, aim and roll have no sudden change in speed where a shot meets a transition.
- Transitions add to the length. Three shots with short transitions make 4 + 1 + 4 + 1 + 4 = 14 seconds.
- The shot list shows the true total.

### N3. Close-up and zoom

The zoom setting was removed later: every shot now uses **Zoom in**. See `SPEC-multi-page.md`.

- Each shot has a zoom setting: **Zoom in** (default), **Zoom out** or **No zoom**.
- Distances are in page widths. Closer than about 0.6, the 2x screenshot starts to be enlarged, so 0.5 is the limit.

| Zoom | Starts at | Ends at |
|---|---|---|
| Zoom in | 0.75 | 0.5 |
| Zoom out | 0.5 | 0.9 |
| No zoom | 0.6 | 0.6 |

- Templates keep their angles and path, and no longer set the distance.
- "Push in" is renamed "Straight on", since zoom is now a separate choice.

### N4. The site's own animations

- Whatever moves by itself keeps moving in the video: canvas and WebGL, CSS animations, GIFs and playing videos.
- The tool finds the moving areas, up to 4 per page, and records 6 seconds of each at 30 fps.
- Recording loops. The last half second blends into the first to soften the join. Animations without a natural loop may still show a slight change there.
- Preview and export show the same animation frame at the same timestamp.
- If an area cannot be recorded, the video uses its still image and the UI says so.
- Capture shows which step it is on, because it now takes longer.

## Technical Approach

- **Recording steps the page's clock** instead of filming in real time. The page's timers are paused, moved forward by one video frame, and photographed. Slow computers therefore still get smooth motion.
- **Measured on a local test page** with a WebGL canvas and a CSS animation: both advanced evenly, at about 200 ms per full-width 1440x900 frame at 2x. One such area takes about 36 seconds to record.
- **Not yet measured:** GIFs, `<video>`, and `hunain.me` itself, whose address would not resolve when this was written. The first task must try the real site before anything is built on this approach.
- **Export waits** until the tiles and animation frames for a timestamp are loaded, then draws. `renderAt` stays synchronous.

## Success Criteria

1. A capture of `hunain.me` includes its footer, and its 3D balls move in the exported video.
2. A fixture page 20,000 px tall is captured whole. One that never ends stops at the limit and shows the message.
3. In a three-shot sequence, no frame-to-frame camera step differs from the one before it by more than a set limit. The limit is chosen in the plan and enforced by a unit test.
4. Every shot starts no further than 0.75 page widths away, and no shot goes past 0.9.
5. A fixture with canvas, CSS, GIF and video animation shows all four moving in the exported MP4.
6. Two exports of the same sequence have matching frames.
7. Capture takes under 2 minutes for a page with one large moving area, on the development machine.
8. Preview and export are not black in the user's own Chrome, which has Vulkan enabled. This is checked there, not only in the test browser.
9. All existing tests pass, apart from those whose expected behaviour this spec changes.

## Boundaries

All boundaries in [SPEC.md](SPEC.md) apply, including never clicking or submitting anything on the captured site. In addition:

- **Ask first:** changing the 30,000 px limit, the 6-second recording or the zoom distances after the user has approved the look.
- **Never:** fail a whole capture because one animation could not be recorded.

## Out of Scope (Deferred)

- Animations started by scrolling, hovering or clicking.
- Visible mouse cursor.
- Vertical and square formats.
- Music.
- Custom shot or transition lengths.
- Light background for dark websites: done in `SPEC-background.md`.

## Open Questions

None blocking.
