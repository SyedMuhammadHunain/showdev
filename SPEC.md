# Spec: demo-cr (working name) — V1

Status: draft, awaiting approval

## Objective

A free, open-source tool that turns a website link into a cinematic 3D showcase video. It runs on the user's own computer and uses no AI.

**User:** founders and developers who built a website and want to showcase it on LinkedIn, Instagram and Facebook without posting plain screenshots, buying a paid tool or learning video editing.

**Main flow:**

1. The user pastes a link.
2. The tool opens the site and takes screenshots of its pages.
3. The user picks a page and a camera template from the side panel, e.g. "Top-left start". The page floats in 3D and the camera moves around it.
4. When that shot ends, the user adds another, e.g. "Bottom-right start", on the same page or a different one.
5. The user previews the whole sequence and exports one MP4.

### Requirements

**R1. Capture**
- Accepts `http` and `https` links, including `localhost`, so unreleased sites work.
- Captures the given page plus same-origin pages linked from it, up to 6 pages in total, and pages of other websites the user adds. See `SPEC-multi-page.md`.
- Takes full-page screenshots at a 1440px viewport and 2x scale. Scrolls through first so lazy-loaded content appears.
- Very tall pages are split into tiles to stay within GPU texture limits.
- One failed page does not stop the others. The UI names the page and the reason.

**R2. Camera templates**
- V1 ships 12 templates: a start from each of the 4 corners, 4 edges, plus orbit left, orbit right, slow push-in and pull-back.
- Each template is plain data: start and end camera pose, start and end focus point on the page, duration and easing.
- The panel shows a live or pre-rendered thumbnail of each template's movement.

**R3. Sequence**
- The user can add, remove, reorder and duplicate shots.
- Each shot has a page, a template and a duration from 2 to 10 seconds (default 4).
- Total length is the shots, plus the camera flights between shots on the same page (1 to 2.5 seconds each), minus 0.8 seconds for each dissolve to another page. See `SPEC-living-camera.md` and `SPEC-look-and-panel.md`.

**R4. Preview**
- Plays one shot or the full sequence, with play, pause and scrubbing.
- Preview and export use the same scene and timing code.

**R5. Export**
- MP4 (H.264, yuv420p), 30 fps, no audio.
- Formats: 16:9 (1920x1080), 1:1 (1080x1080) and 9:16 (1080x1920).
- Renders frame by frame, so a slow computer takes longer but drops no frames.
- Shows progress and can be cancelled. Cancelling leaves no partial file.

**R6. Look**
- The page floats with a subtle drift, rounded corners and a soft shadow.
- The background is White, Dark, a colour suggested from the website, or any colour of the user's own. See `SPEC-background.md` and `SPEC-look-and-panel.md`.

## Tech Stack

| Area | Choice |
|---|---|
| Language | TypeScript, `strict` |
| UI | React + Vite |
| 3D | Three.js + React Three Fiber |
| UI state | Zustand |
| Capture | Playwright (Chromium) |
| Local server | Node.js 22+ with Hono |
| Encoding | System FFmpeg, run as a child process |
| Tests | Vitest, Playwright Test |
| Lint and format | ESLint, Prettier |
| Package manager | pnpm |

Use the latest stable versions at scaffold time, pinned by the lockfile.

**Key decisions**
- **Export renders in the user's open browser tab**, which can use their GPU, and streams frames to the local server, which pipes them to FFmpeg. The tab must stay open during export.
- **Animation is a pure function of time.** No scene code reads the clock, so frame N is always the same picture.
- **No Remotion**, because its license is not open source for all users.

## Commands

These are the scripts to create during scaffolding.

```
Install:    pnpm install && pnpm exec playwright install chromium
Dev:        pnpm dev
Build:      pnpm build
Start:      pnpm start
Unit tests: pnpm test
Coverage:   pnpm test --coverage
E2E tests:  pnpm test:e2e
Lint:       pnpm lint
Types:      pnpm typecheck
Format:     pnpm format
```

## Project Structure

```
src/
  shared/        Types and pure logic used by both sides
    templates/   Camera templates (data) and their schema
    timeline/    Time to shot and camera pose
  server/        Hono server, bound to 127.0.0.1
    capture/     Playwright screenshots and link discovery
    export/      FFmpeg process and frame intake
  web/           React app
    scene/       3D page, camera, lighting, backgrounds
    panel/       Link input, page list, template picker
    sequence/    Shot list and playback controls
    export/      Frame-by-frame render loop
tests/
  fixtures/site/ Small static website used by tests
  e2e/           Full-flow tests
docs/            How to add a template
```

Unit tests sit beside the code as `*.test.ts`. Captures and exports go to `.demo-cr/`, which is git-ignored.

## Code Style

```ts
export interface CameraTemplate {
  id: string;
  name: string;
  durationSeconds: number;
  easing: EasingName;
  from: CameraPose;
  to: CameraPose;
}

/** Camera pose at `seconds` into a shot. Pure: same input, same frame. */
export function poseAt(template: CameraTemplate, seconds: number): CameraPose {
  const progress = clamp(seconds / template.durationSeconds, 0, 1);
  return interpolatePose(template.from, template.to, ease(template.easing, progress));
}
```

- Named exports, no default exports unless a tool requires one.
- Files in `kebab-case`, components in `PascalCase`, functions in `camelCase`.
- Units in names: `durationSeconds`, `widthPx`.
- No `any`. Validate everything that crosses the HTTP boundary.
- Comments explain why, not what.

## Testing Strategy

- **Unit (Vitest):** timeline, pose interpolation, template schema, link filtering, FFmpeg arguments. At least 90% line coverage in `src/shared`.
- **Integration (Vitest):** capture against the fixture site, including a tall page, a lazy-loaded image and a broken page. Encode synthetic frames and check the result with `ffprobe`.
- **E2E (Playwright Test):** link to downloaded MP4 on the fixture site.
- **Human review:** the look of all 12 templates, because tests cannot judge whether a video looks professional.
- Tests never depend on live websites.

## Boundaries

**Always**
- Run lint, typecheck and unit tests before each commit.
- Bind the server to `127.0.0.1` and reject requests with a foreign `Host` or `Origin`.
- Pass FFmpeg arguments as an array, never through a shell string.
- Only read the site during capture: open pages and scroll.
- Show a clear message if FFmpeg or Chromium is missing.

**Ask first**
- Adding a runtime dependency beyond the stack above.
- Changing the template data format after the first release.
- Adding anything listed under Out of Scope.
- Publishing to npm or GitHub.

**Never**
- Upload the user's links, screenshots or videos, or add telemetry.
- Click buttons or submit forms on the captured site.
- Require an account, API key or paid service.
- Add dependencies whose license conflicts with open-source distribution.
- Remove or skip a failing test without approval.

## Success Criteria

1. From a link to the fixture site, a user can build a two-shot video (top-left, then bottom-right) and download an MP4 without touching a config file.
2. The MP4 has the chosen resolution, 30 fps, and a duration within one frame of the sequence total, confirmed by `ffprobe`.
3. All 12 templates work in all 3 formats, with the page in view for the whole shot.
4. Preview and export show the same camera pose at the same timestamp.
5. A 30-second 1080p export finishes in under 3 minutes on the development machine. This is a target, not yet measured.
6. During use, the only outside network traffic is Chromium loading the captured site.
7. Someone can add a template by adding one data file and registering it, following `docs/`.

## Out of Scope (Deferred)

- **Screen recording, clicks and visible cursor:** V1 uses screenshots only. Strongest V2 candidate, since the user described it earlier.
- **Mobile apps:** cannot be opened from a link. Uploading screenshots is a possible first step.
- **Pages behind a login:** needs a safe way to handle the user's session.
- **Cookie banner removal:** banners may appear in V1 screenshots.
- **Music, voiceover and text captions:** V1 video is silent. Opening and closing cards were tried and removed, see `SPEC-title-cards.md`.
- **Saved projects:** V1 keeps the sequence only while the app is open.
- **Desktop installer and hosted version:** V1 needs Node.js and FFmpeg.
- **AI features:** excluded by choice.

## Open Questions

1. **Shot joins:** answered, the camera glides from one shot to the next.
2. **Name:** `demo-cr` is only the folder name. What should the tool be called?
3. **License:** MIT is proposed because it is simple and permissive. Agreed?
