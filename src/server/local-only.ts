import type { MiddlewareHandler } from 'hono';
import { SERVER_PORT, WEB_DEV_PORT } from '../shared/config.ts';

const allowedHosts = new Set(
  [SERVER_PORT, WEB_DEV_PORT].flatMap((port) => [`127.0.0.1:${port}`, `localhost:${port}`]),
);

/** Stops other websites open in the user's browser from driving this server. */
export const localOnly: MiddlewareHandler = async (context, next) => {
  const host = context.req.header('host');
  const origin = context.req.header('origin');
  const originAllowed =
    origin === undefined || [...allowedHosts].some((allowed) => origin === `http://${allowed}`);
  if (!host || !allowedHosts.has(host) || !originAllowed) {
    return context.json({ error: { code: 'FORBIDDEN', message: 'Request not allowed.' } }, 403);
  }
  await next();
};
