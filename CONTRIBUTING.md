# Contributing

Bug reports and pull requests are welcome. For a bug, say which system you use, the link you captured if it is public, and what you saw.

## Run it while you work

```
pnpm install
pnpm dev
```

Open http://127.0.0.1:5173. It reloads as you edit.

## Before a pull request

```
pnpm lint
pnpm build
pnpm test       # unit and integration
pnpm test:e2e   # full flow in Chrome, needs a graphics card
```

GitHub runs these on Windows and Linux too, except that it has no graphics card and so runs only one of the browser tests.

## Where things are

- `src/server/`: captures the website and writes the MP4. It only listens on your own computer.
- `src/web/`: the editor, the 3D scene and the export.
- `src/shared/`: camera templates and the timeline, used by both.
- `SPEC*.md`: what the app does, and why.

Animation is a pure function of time: nothing in the scene reads the clock, so two exports have the same frames. Please keep it that way.

## Add a camera template

Copy a file in `src/shared/templates/`, change its `id`, name and poses, and register it in `index.ts` there. Give it an icon in `src/web/panel/TemplateIcon.tsx`. The pose fields are explained in `src/shared/types.ts`.
