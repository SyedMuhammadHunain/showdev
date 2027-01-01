import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { SERVER_PORT } from '../shared/config.ts';
import { captureRoutes } from './capture/routes.ts';
import { exportRoutes } from './export/routes.ts';
import { localOnly } from './local-only.ts';

const app = new Hono();

app.use('*', localOnly);
// Answers once the server is up, for whoever started it and has to wait.
app.get('/api/health', (context) => context.text('ok'));
app.route('/api', captureRoutes);
app.route('/api', exportRoutes);
app.use('*', serveStatic({ root: './dist' }));

app.onError((error, context) => {
  console.error(error);
  return context.json({ error: { code: 'INTERNAL', message: 'Something went wrong.' } }, 500);
});

serve({ fetch: app.fetch, hostname: '127.0.0.1', port: SERVER_PORT }, () => {
  console.log(`show.dev server: http://127.0.0.1:${SERVER_PORT}`);
});
