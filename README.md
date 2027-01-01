# show.dev

Turn a website link into a cinematic 3D showcase video. Free, open source, no AI, and it runs on your own computer.

> Early MVP.

## You need

- Node.js 22 or newer, and pnpm
- FFmpeg
- Google Chrome, or run `pnpm exec playwright install chromium`

## Run

```
pnpm install
pnpm dev
```

Open http://127.0.0.1:5173

1. Paste a link and press **Capture**. `localhost` links work too. A page with animations takes about a minute.
2. When the website links to other pages, a list of them appears. Tick the ones you want and press **Capture**.
3. The preview is on the left, with the timeline of your shots under it. The panel on the right has four groups, **Pages**, **Shots**, **Look** and **Export**; one is open at a time.
4. In **Shots**, which opens after a capture, click camera templates to add shots, 4 seconds each. The camera flies smoothly from one shot to the next, and one page dissolves into another.
5. In **Pages**, use **Add page** with a path such as `/pricing` or a link to any website, up to 6 pages. With several pages, pick the page for new shots in **Shots**, or change it on each shot in the timeline.
6. In **Look**, the background is picked to stand out from the page: white behind dark sites, dark behind light ones. You can take a colour suggested from the website, or any colour of your own.
7. Press **Play** to preview.
8. In **Export**, press **Export MP4** and keep the tab open until it finishes. The video downloads by itself, and **Download MP4** stays there.

Without the dev server: `pnpm build && pnpm start`, then open http://127.0.0.1:4317

Screenshots and videos are kept in `.demo-cr/`. Delete that folder to free up space.

## Tests

```
pnpm test       # unit and integration
pnpm test:e2e   # full flow in Chrome
```

## Add a camera template

Copy a file in `src/shared/templates/`, change its `id`, name and poses, and register it in `index.ts` there. Give it an icon in `src/web/panel/TemplateIcon.tsx`. The pose fields are explained in `src/shared/types.ts`.

## Animations on the page

Whatever moves by itself on the page (3D scenes, CSS animations, GIFs, videos) keeps moving in your video. show.dev records up to 4 such areas for 6 seconds each and loops them. Animations that wait for a scroll, hover or click stay still.

## Limits

Up to 6 pages per video, 1920x1080, no sound. Only the first 30,000 pixels of very long pages are used. Pages behind a login are not supported, and cookie banners may appear in the screenshot.

## License

MIT. The camera template icons are from [Tabler Icons](https://tabler.io/icons), also MIT, see `src/web/icons/LICENSE`.
