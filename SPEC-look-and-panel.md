# Spec Delta: Website Colours, Page Dissolves and a Tidy Panel

Status: implemented

## Objective

The video should look made for the website it shows, never show an empty background between two pages, and be easy to make for someone who opens the tool for the first time.

Three parts, each useful by itself. Build order: L1, L2, L3. The cards of [SPEC-title-cards.md](SPEC-title-cards.md) were removed before this work started.

## Current Behavior

- The background is White or Dark, whatever the website looks like.
- The camera flies from page to page. Between them the background shows, and between pages far apart it can be all there is for up to about 1.5 seconds.
- The side panel shows every control at once.

## New Behavior

### L1. Backgrounds from the website's colours

**Suggestions**

- The tool reads the colours of the captured pages from the pictures it already has, and suggests 4 to 5 backgrounds that belong to them, such as a pale or a deep version of the site's accent colour.
- Only colours the page clearly stands out from are suggested: at least 3:1 against most of the outer edge of the pages.
- Suggestions differ visibly from each other. A website with few colours gets fewer of them, and a grey one gets soft neutrals.
- The same capture always gives the same suggestions. They are made by calculation, without AI.

**Choosing**

- The choices are shown as colour swatches: the suggestions, then **White**, **Dark** and **Custom**. Each has a name that can be read, not only a colour.
- **Custom** opens a colour picker and a field for a code such as `#1d3a5f`.
- When the page does not stand out from a custom colour (under 3:1), a short warning says so. The colour is still used.
- White or Dark is still picked automatically at first. The suggestions are offered, not applied.
- A colour the user chose stays when pages are added or removed. A new website capture starts again.

**In the video**

- A colour gets the same soft light and shading as White and Dark, without banding. Shadow and page edge suit how bright it is.

### L2. Pages dissolve into each other

- When the next shot is on another page, the first page fades out while the next one fades in at the same place, over about 0.8 seconds.
- Both cameras keep moving during the dissolve, so the picture never stops.
- The dissolve blends two finished pictures. The background therefore stays perfectly still, and is never all there is to see.
- The dissolve overlaps the end of one shot and the start of the next. Each shot keeps its 4 seconds, and a video gets 0.8 seconds shorter for each change of page.
- Within one page the camera flies between shots exactly as before.
- Replaced and removed: pages standing side by side, and the pull-back between tall and short pages.

### L3. A redesigned app with a tidy panel

The redesign covers the whole app: start screen, page choices, preview, shots, panel and export.

- The controls are grouped in the order of the work: **Pages**, **Shots**, **Look** (background) and **Export**.
- One group is open at a time. A closed group shows its state in a few words, such as "3 pages" or "White".
- After a capture, **Shots** opens by itself. Nothing else opens or closes without the user.
- Before the first capture only the link field is shown.
- Preview, Play and the shot list stay visible whichever group is open.
- Rarely needed explanations appear only where they matter, not permanently.
- Everything works with the keyboard and a screen reader, and fits a 1280 x 720 window without sideways scrolling.
- The app is designed with the `hallmark` skill only. It stays dark, so that the video is what stands out.
- Shots are shown as a timeline: each as long as its share of the video, with the playing position on it.

## Success Criteria

1. Fixture pages with a blue, an orange and a grey theme each get suggestions from their own colours, all at least 3:1 against the page edge, measured in exported frames.
2. A custom colour close to the page shows the warning and is still used in the preview and the MP4.
3. The website's own colours are the same on every background.
4. In a two-page MP4 of a very tall and a very short page, every frame of the change shows a page, and no two neighbouring frames jump.
5. Outside the page edges, the background does not change during a dissolve.
6. Videos with one page, White or Dark have the same frames as before this change.
7. Two full-size pages during a dissolve, with six pages loaded, need no more GPU memory than today's peak of about 1.2 GB.
8. From a pasted link, a video can be made with one group open at a time and using only the keyboard.
9. Two exports of the same sequence have matching frames. It is checked with `hunain.me` in the user's own Chrome, and nothing is black.

## Boundaries

All boundaries in [SPEC.md](SPEC.md) apply. In addition:

- **Always:** one background for the whole video.
- **Ask first:** a new dependency, for example for the colour picker. The browser's own picker is used.
- **Never:** change the colours of the captured website, or block a custom colour.

## Out of Scope (Deferred)

- Gradient and picture backgrounds, and a background per shot or per page.
- Other effects between pages, and a setting for how long a dissolve takes.
- Saving favourite colours between videos.
- A light theme for the app.

## Open Questions

None.
