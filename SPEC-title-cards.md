# Spec Delta: Opening and Closing Cards

Status: removed

The user saw the exported video and disliked the white card at its start and end, so the whole feature was taken out. The rest of this document is history.

## Objective

Someone who scrolls past the video should learn whose website it is and where to find it, with the sound off. This takes the "Title cards" item from the deferred list of [SPEC-multi-page.md](SPEC-multi-page.md).

## Current Behavior

The video starts on the first shot and ends on the last. Nothing in it names the website, its maker or its address, unless the page itself does.

## New Behavior

### C1. Writing the cards

- The side panel gets a **Cards** section with two cards, each with its own on/off switch:
  - **Opening:** a title and an optional second line, e.g. "My new portfolio" and "Hunain Rizwan".
  - **Closing:** a title and an optional link line, e.g. "Hunain Rizwan" and "hunain.me".
- Both are off to begin with, so a video without cards stays exactly as it is today.
- Switching a card on fills it in from the first page: the title is the page's title up to the first `|`, `-` or `:` that has spaces around it, and the closing link is the address without `https://`. The user can change everything. No AI writes text.
- A title holds up to 60 characters and a second line up to 80. A card whose title is empty is left out of the video.
- Text that the user changed stays when pages are added or removed. A new website capture fills it in again.

### C2. In the video

- The opening lasts 2 seconds and the closing 3, added before the first shot and after the last.
- A card is text in the middle of the same White or Dark background as the video: dark text on White, light text on Dark.
- The text comes in and goes out with a soft fade and a small upward move.
- The opening fades into the first shot and the last shot fades into the closing, over half a second and without a cut. The camera keeps moving slowly during both fades.
- The closing ends on the finished text, held for at least 1.5 seconds, so that it is also the last still picture of the video.
- Long text wraps to two lines, then gets smaller, and never leaves the middle 80% of the picture.

### C3. Preview

- Play shows the cards, and the total time includes them.
- Editing a card while paused shows that card in the preview.

## Success Criteria

1. With both cards off, the exported frames match those from before this change.
2. With both on, the video is exactly 5 seconds longer and the texts are visible in frames of the exported MP4.
3. Text has a contrast of at least 7:1 on White and on Dark.
4. Titles of 60 wide characters, emoji, Urdu (right to left) and a 80-character link all stay inside the middle 80%.
5. The picture never jumps between a card and a shot: no two neighbouring frames differ more than in the existing smoothness limits.
6. Two exports of the same sequence have matching frames, and it is checked in the user's own Chrome.

## Boundaries

All boundaries in [SPEC.md](SPEC.md) apply. In addition:

- **Always:** use the fonts already on the computer. Nothing is downloaded.
- **Ask first:** bundling a font, which would be a new dependency.
- **Never:** put demo-cr's own name or a watermark in the video.

## Out of Scope (Deferred)

- Logos, pictures, font and colour choices, and text over the shots.
- Cards between shots, and a changeable card length.
- Music and vertical format.

## Open Questions

None. The system font differs between computers, so the same video can look slightly different on another machine. This is accepted for now.
