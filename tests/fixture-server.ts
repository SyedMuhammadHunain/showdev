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

const generatedPages: Record<string, string> = {
  '/tall': `<title>Tall</title><body style="margin:0;background:#00f">
    <div style="height:19800px"></div><footer style="height:200px;background:#0f0">Footer</footer>`,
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
