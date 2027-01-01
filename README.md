# show.dev

Make your website showcase. Paste a link and get a 3D video of your website, ready to share.

[![A website floating in 3D while the camera moves across it](docs/demo.webp)](docs/demo.mp4)

Free, open source, no AI, no sign-up. It runs on your own computer, and nothing is uploaded.

![The editor: a preview, the shots on a timeline, and background colours taken from the website](docs/app.png)

## Install

You need [Node.js](https://nodejs.org) 22 or newer, [Git](https://git-scm.com), [Google Chrome](https://www.google.com/chrome/) and FFmpeg.

**1. FFmpeg and pnpm**

Windows, in Command Prompt. Open a new window afterwards, so that it finds FFmpeg:

```
winget install Gyan.FFmpeg
npm install -g pnpm
```

Linux (Ubuntu, Debian; on others use your own package manager):

```
sudo apt install ffmpeg
sudo npm install -g pnpm
```

**2. The app**, the same on both:

```
git clone https://github.com/SyedMuhammadHunain/showdev.git
cd showdev
pnpm install
pnpm build
pnpm start
```

Open http://127.0.0.1:4317

Every change is tested on Windows and Linux. macOS should work too (`brew install ffmpeg`), but is not tested.

## Make a video

1. Paste a link and press **Capture**. `localhost` links work too. A page with animations takes about a minute.
2. When the website links to other pages, a list of them appears. Tick the ones you want and press **Capture**.
3. The preview is on the left, with the timeline of your shots under it. The panel on the right has four groups, **Pages**, **Shots**, **Look** and **Export**; one is open at a time.
4. In **Shots**, which opens after a capture, click camera templates to add shots, 4 seconds each. The camera flies smoothly from one shot to the next, and one page dissolves into another.
5. In **Pages**, use **Add page** with a path such as `/pricing` or a link to any website, up to 6 pages. With several pages, pick the page for new shots in **Shots**, or change it on each shot in the timeline.
6. In **Look**, the background is picked to stand out from the page: white behind dark sites, dark behind light ones. You can take a colour suggested from the website, or any colour of your own.
7. Press **Play** to preview.
8. In **Export**, press **Export MP4** and keep the tab open until it finishes. The video downloads by itself, and **Download MP4** stays there.

Screenshots and videos are kept in `.demo-cr/`. Delete that folder to free up space.

## When something goes wrong

- **FFmpeg "was not found"**: install it as above, then open a new terminal and start the app again.
- **"No browser could be started"**: install Google Chrome, or run `pnpm exec playwright install chromium`.
- **Linux without Chrome**: `pnpm exec playwright install --with-deps chromium`.
- **"address already in use"**: the app is already running in another terminal. Close that one.
- **Capturing is slow**: animated pages are recorded frame by frame, which takes longer without a graphics card.

## Work on the code

See [CONTRIBUTING.md](CONTRIBUTING.md).

## Animations on the page

Whatever moves by itself on the page (3D scenes, CSS animations, GIFs, videos) keeps moving in your video. show.dev records up to 4 such areas for 6 seconds each and loops them. Animations that wait for a scroll, hover or click stay still.

## Limits

Up to 6 pages per video, 1920x1080, no sound. Only the first 30,000 pixels of very long pages are used. Pages behind a login are not supported, and cookie banners may appear in the screenshot.

## License

[MIT](LICENSE). The camera template icons are from [Tabler Icons](https://tabler.io/icons), also MIT, see `src/web/icons/LICENSE`.

The website in the demo is [Rustyard](https://rustyard.store), an [MIT-licensed project](https://github.com/rustyardorg/rustyard). show.dev is not affiliated with it.

Only make videos of websites that are yours, or that you may use.
