# Spec Delta: Whole Website

Status: implemented

## Objective

A video should show the whole website, not one page of it. Any link should work on the first try when the site is up, and the shot list should be simpler.

Three parts, each useful by itself. Build order: P1, P2, P3.

## Current Behavior

- One failed name lookup ends the capture with "Check the link", even when the link is fine. This happened with `afterus.30fps.studio`, whose name resolved again minutes later.
- `example.com`, `vercel.com`, `react.dev` and `tailwindcss.com` capture correctly, in 4 to 98 seconds when run side by side.
- A video shows a single page.
- Every shot has a Zoom in / Zoom out / No zoom menu.

## New Behavior

### P1. Links work reliably

- When a site's name cannot be found or the connection drops, the tool tries again for up to 20 seconds. The UI says it is trying again.
- A wrong link, an error page or a file is reported at once, without retrying.
- Messages name the real cause:
  - Name not found: "Could not find this website. Check the spelling, or your internet connection (DNS)."
  - No connection, refused, or a certificate problem: each has its own message.

### P2. No zoom menu

- The menu is removed from the shot list.
- Every shot moves gently closer, from 0.75 to 0.5 page widths. This is today's default.

### P3. Several pages in one video

**Choosing pages**

- After the link is entered, the tool opens it and lists the pages of the same website that it links to. Menu links come first.
- The entered page and the next 3 are ticked. The user changes the ticks and presses **Capture**. At most 6 pages.
- Links to other websites, files, sign-in and sign-out pages are left out. So are repeats that differ only by `#section` or query.
- **Add page** accepts a path such as `/pricing`, or a link to any website, for pages that are not linked.
- If there are no other pages, the list is skipped and the capture starts directly.

**Capturing**

- Pages are captured one after another. The UI says which one is running, for example "Page 2 of 4".
- A page that fails is skipped and named. The others are kept.
- Each page keeps what it has today: full height, its own animations, its own title.

**In the video**

- Each page floats as its own sheet, side by side in the same space.
- Every shot belongs to one page, shown in the shot list and changeable there. A new shot uses the page picked above the templates.
- When the next shot is on another page, the camera flies across to it without a cut, within the same 1 to 2.5 seconds.
- Between a tall page and a short one the camera pulls back and crosses near the top, so that a page stays in sight.
- One background is used for the whole video, picked from all its pages together.

## Success Criteria

1. A site whose name fails twice and then resolves is captured without the user doing anything. A name that never resolves gives the DNS message within 30 seconds.
2. The zoom menu is gone, and existing camera smoothness tests still pass.
3. On a fixture site with 5 linked pages, the list shows them, 4 are ticked, and a two-page video shows both pages in the exported MP4.
4. The flight between two pages passes the same smoothness limit as other transitions.
5. If one of three pages fails, the other two can still be used and the UI names the failed one.
6. A site without other pages works as it does today, with no extra step.
7. Six tall pages do not exhaust GPU memory: full-size pictures are loaded only for pages near the camera.
8. Two exports of the same sequence have matching frames, and it is checked in the user's own Chrome.

## Boundaries

All boundaries in [SPEC.md](SPEC.md) apply. In addition:

- **Always:** only open pages the user ticked, with a normal page visit.
- **Never:** click, submit or sign in to find pages.
- **Ask first:** raising the limit of 6 pages.

## Out of Scope (Deferred)

- Pages behind a login.
- Waiting for long loading screens, and recording sites that only move when scrolled. `afterus.30fps.studio` needs both: its video shows its loading screen.
- Flights across several pages from or to a tall one can still show only background for up to about 1.5 seconds.
- Crawling the whole site beyond links on the entered page.
- Showing a click that leads from one page to the next.
- Title cards, music, vertical format.

## Open Questions

None. **Add page** also accepts other websites, so that a portfolio video can include the projects it links to.
