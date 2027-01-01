import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

const types: Record<string, string> = {
  '/index.html': 'text/html',
  '/lazy.svg': 'image/svg+xml',
  '/moving.html': 'text/html',
  '/hero.html': 'text/html',
  '/move.gif': 'image/gif',
  '/move.webm': 'video/webm',
};

const plainPage = (colour: string) =>
  `<title>Plain</title><body style="margin:0;height:3000px;background:${colour}">
    <div style="position:absolute;inset:200px 300px auto;height:1200px;background:#c86432"></div>`;

/** A small made-up website in one theme: a button in its accent, cards and text. */
const themedPage = (paper: string, ink: string, accent: string) =>
  `<title>Harbour Notes</title><body style="margin:0;background:${paper};color:${ink};font:28px sans-serif">
    <nav style="display:flex;justify-content:space-between;padding:32px 120px">
      <b>Harbour Notes</b><span>Journal &nbsp; Boats &nbsp; About</span></nav>
    <main style="padding:80px 120px">
      <h1 style="font-size:96px;margin:0 0 32px;max-width:900px">Every boat that came and went</h1>
      <p style="max-width:700px">A logbook of the small harbour, written down one evening at a time.</p>
      <a style="display:inline-block;margin-top:32px;padding:28px 72px;border-radius:12px;background:${accent};color:${paper}">Read the log</a>
      <div style="display:flex;gap:40px;margin-top:120px">
        ${['Tides', 'Weather', 'Arrivals']
          .map(
            (name) => `<section style="flex:1;height:420px;padding:40px;border-top:16px solid ${accent};border-radius:16px;box-shadow:0 0 0 2px ${ink}22">
              <h2 style="color:${accent}">${name}</h2><p>What the morning brought in.</p></section>`,
          )
          .join('')}
      </div>
      <div style="height:480px;margin-top:120px;border-radius:24px;background:${accent}"></div>
    </main>`;

const generatedPages: Record<string, string> = {
  '/theme-blue': themedPage('#ffffff', '#111827', '#2563eb'),
  '/theme-orange': themedPage('#fffaf5', '#1c1917', '#ea580c'),
  '/theme-grey': themedPage('#f4f4f5', '#18181b', '#71717a'),
  '/theme-night': themedPage('#0b1020', '#e5e7eb', '#f97316'),
  '/tall': `<title>Tall</title><body style="margin:0;background:#00f">
    <div style="height:19800px"></div><footer style="height:200px;background:#0f0">Footer</footer>`,
  // A small website: /hub links to five pages, one of which is broken, and to things to leave out.
  '/hub': `<title>Hub</title><body style="margin:0;height:2000px;background:#222">
    <main><a href="/hub/blog">Blog</a> <a href="#part">Section</a> <a href="/hub?from=here">Again</a></main>
    <nav><a href="/hub/pricing">Pricing</a> <a href="/hub/about">About us</a>
      <a href="/login">Account</a> <a href="/leave">Log out</a></nav>
    <footer><a href="/hub/work">Work</a> <a href="/hub/pricing#plans">Plans</a>
      <a href="/hub/broken">Careers</a> <a href="/lazy.svg">Logo</a> <a href="https://example.invalid/">Friend</a></footer>`,
  '/hub/pricing': `<title>Pricing</title><body style="margin:0;height:2000px;background:#1040d0">`,
  '/hub/about': `<title>About</title><body style="margin:0;height:2000px;background:#107030">`,
  '/hub/blog': `<title>Blog</title><body style="margin:0;height:2000px;background:#704010">`,
  '/hub/work': `<title>Work</title><body style="margin:0;height:2000px;background:#501060">`,
  '/short': `<title>Short</title><body style="margin:0;height:900px;background:#1040d0">
    <div style="height:300px;margin:0 120px;position:relative;top:300px;background:#e0a010"></div>`,
  '/black': plainPage('#000'),
  '/pricing': `<title>Pricing</title><body style="margin:0;height:3000px;background:#1040d0">`,
  '/white': plainPage('#fff'),
  '/endless': `<title>Endless</title><body style="margin:0"><script>
    const grow = () => { while (document.body.scrollHeight < scrollY + 3 * innerHeight)
      document.body.append(Object.assign(document.createElement('div'), { style: 'height:800px;border-bottom:1px solid' })); };
    addEventListener('scroll', grow); grow();</script>`,
};

/** Serves tests/fixtures/site on a free local port. */
export async function startFixtureSite(): Promise<{ url: string; stop: () => Promise<void> }> {
  const server = createServer(async (request, response) => {
    const generated = generatedPages[request.url ?? ''];
    if (generated) {
      response.writeHead(200, { 'content-type': 'text/html' }).end(generated);
      return;
    }
    const name = request.url === '/' ? '/index.html' : (request.url ?? '');
    const type = types[name];
    if (!type) {
      response.writeHead(404, { 'content-type': 'text/html' }).end('missing');
      return;
    }
    const body = await readFile(new URL(`./fixtures/site${name}`, import.meta.url));
    // Browsers can only seek in a video that is served in ranges.
    const range = /bytes=(\d+)-(\d*)/.exec(request.headers.range ?? '');
    if (range) {
      const start = Number(range[1]);
      const end = range[2] ? Number(range[2]) : body.length - 1;
      response
        .writeHead(206, {
          'content-type': type,
          'accept-ranges': 'bytes',
          'content-range': `bytes ${start}-${end}/${body.length}`,
        })
        .end(body.subarray(start, end + 1));
      return;
    }
    response.writeHead(200, { 'content-type': type, 'accept-ranges': 'bytes' }).end(body);
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${port}/`,
    stop: () =>
      new Promise((done) => {
        server.closeAllConnections();
        server.close(() => done());
      }),
  };
}
